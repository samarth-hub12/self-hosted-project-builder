import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, resolve } from "node:path";

let connection: Database.Database | undefined;

export function getDatabase(): Database.Database {
  if (connection) return connection;

  const configuredPath = process.env["LOCAL_LOOP_DB_PATH"];
  const databasePath = configuredPath
    ? resolve(configuredPath)
    : resolve(homedir(), ".local/share/local-loop/local-loop.sqlite");
  mkdirSync(dirname(databasePath), { recursive: true });
  connection = new Database(databasePath);
  connection.pragma("journal_mode = WAL");
  connection.pragma("foreign_keys = ON");
  return connection;
}