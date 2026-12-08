import Database from "better-sqlite3";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const packageScripts = JSON.parse(
  readFileSync(join(process.cwd(), "package.json"), "utf8"),
) as {
  scripts: {
    dev: string;
    preview: string;
    start: string;
    "admin:create": string;
  };
};

describe("self-hosted database startup", () => {
  it.each(["dev", "preview", "start", "admin:create"] as const)(
    "%s prepares the database before use",
    (script) => {
      expect(packageScripts.scripts[script]).toContain("node scripts/setup-db.mjs");
    },
  );

  it("creates categories before a first administrator on a fresh database", () => {
    const directory = mkdtempSync(join(tmpdir(), "local-loop-startup-"));
    const databasePath = join(directory, "marketplace.sqlite");

    try {
      execFileSync("npm", ["run", "admin:create"], {
        cwd: process.cwd(),
        env: {
          ...process.env,
          LOCAL_LOOP_DB_PATH: databasePath,
          LOCAL_LOOP_ADMIN_EMAIL: "startup-check@example.invalid",
          LOCAL_LOOP_ADMIN_PASSWORD: "test-only-password-123",
        },
        stdio: "pipe",
      });

      const database = new Database(databasePath);
      try {
        const categories = database.prepare("SELECT COUNT(*) AS count FROM categories").get() as { count: number };
        const admins = database.prepare("SELECT COUNT(*) AS count FROM user_roles WHERE role = 'admin'").get() as { count: number };
        expect(categories.count).toBe(7);
        expect(admins.count).toBe(1);
      } finally {
        database.close();
      }
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });
});