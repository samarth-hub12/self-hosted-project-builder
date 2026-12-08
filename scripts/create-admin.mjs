import { createClient } from "@supabase/supabase-js";
import { randomBytes, randomUUID, scryptSync } from "node:crypto";

for (const file of [".env.local", ".env"]) {
  try { process.loadEnvFile(file); } catch { /* optional */ }
}

const url = process.env["SUPABASE_URL"];
const key = process.env["SUPABASE_SERVICE_ROLE_KEY"];
const email = process.env["LOCAL_LOOP_ADMIN_EMAIL"]?.trim().toLowerCase();
const password = process.env["LOCAL_LOOP_ADMIN_PASSWORD"];
const fullName = process.env["LOCAL_LOOP_ADMIN_NAME"]?.trim() || "Marketplace administrator";

async function main() {
  if (!url || !key) throw new Error("Add SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY to .env.local.");
  if (!email || !password || password.length < 12) {
    throw new Error("Set LOCAL_LOOP_ADMIN_EMAIL and LOCAL_LOOP_ADMIN_PASSWORD (at least 12 characters) in .env.local.");
  }
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const admins = await db.from("user_roles").select("id").eq("role", "admin");
  if (admins.error) throw new Error(admins.error.message);
  if (admins.data.length > 0) throw new Error("An administrator already exists. No account was created.");

  const salt = randomBytes(16).toString("hex");
  const id = randomUUID();
  const user = await db.from("users").insert({
    id, full_name: fullName, email, password_hash: `${salt}:${scryptSync(password, salt, 64).toString("hex")}`,
  });
  if (user.error) throw new Error(user.error.message);
  const role = await db.from("user_roles").insert({ id: randomUUID(), user_id: id, role: "admin" });
  if (role.error) {
    await db.from("users").delete().eq("id", id);
    throw new Error(role.error.message);
  }
  console.log(`Administrator account created for ${email}.`);
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
