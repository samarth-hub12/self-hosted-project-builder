import Database from "better-sqlite3";
import { randomBytes, randomUUID, scryptSync } from "node:crypto";
import { homedir } from "node:os";
import { resolve } from "node:path";

const databasePath = process.env["LOCAL_LOOP_DB_PATH"]
  ? resolve(process.env["LOCAL_LOOP_DB_PATH"])
  : resolve(homedir(), ".local/share/local-loop/local-loop.sqlite");
const email = process.env["LOCAL_LOOP_ADMIN_EMAIL"]?.trim().toLowerCase();
const password = process.env["LOCAL_LOOP_ADMIN_PASSWORD"];
const fullName = process.env["LOCAL_LOOP_ADMIN_NAME"]?.trim() || "Marketplace administrator";

if (!email || !password || password.length < 12) {
  console.error("Set LOCAL_LOOP_ADMIN_EMAIL and LOCAL_LOOP_ADMIN_PASSWORD (at least 12 characters). No account was created.");
  process.exitCode = 1;
} else {
  const db = new Database(databasePath);
  const adminCount = db.prepare("SELECT COUNT(*) AS count FROM user_roles WHERE role = 'admin'").get();
  if (Number(adminCount?.count ?? 0) > 0) {
    console.error("An administrator already exists. No account was created.");
    process.exitCode = 1;
  } else {
    const salt = randomBytes(16).toString("hex");
    const passwordHash = `${salt}:${scryptSync(password, salt, 64).toString("hex")}`;
    const userId = randomUUID();
    const now = new Date().toISOString();
    const createAdmin = db.transaction(() => {
      db.prepare("INSERT INTO users (id, full_name, email, password_hash, created_at) VALUES (?, ?, ?, ?, ?)")
        .run(userId, fullName, email, passwordHash, now);
      db.prepare("INSERT INTO user_roles (id, user_id, role, created_at) VALUES (?, ?, 'admin', ?)")
        .run(randomUUID(), userId, now);
    });
    try {
      createAdmin();
      console.log(`Administrator account created for ${email}.`);
    } catch (error) {
      console.error(error instanceof Error ? error.message : "Could not create the administrator account.");
      process.exitCode = 1;
    }
  }
  db.close();
}