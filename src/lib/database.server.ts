import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | undefined;

function loadEnvFiles(): void {
  // Values that are already set are kept, so .env.local wins over .env.
  for (const file of [".env.local", ".env"]) {
    try {
      process.loadEnvFile(file);
    } catch {
      // The file is optional.
    }
  }
}

export function getDatabase(): SupabaseClient {
  if (client) return client;
  loadEnvFiles();
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"];
  if (!url || !key) throw new Error("Add SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY to .env.local.");
  client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return client;
}

/** Returns the data of a Supabase request, or throws so failed saves are never silent. */
export function check<T>(result: { data: T; error: { message: string; code?: string } | null }): T {
  if (result.error) {
    console.error("[Supabase]", result.error);
    if (result.error.code === "23505") throw new Error("That email or name is already in use.");
    throw new Error(`Database error: ${result.error.message}`);
  }
  return result.data;
}
