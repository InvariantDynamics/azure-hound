import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
// @ts-expect-error local runtime helper is plain ESM
import { loadWorkspaceEnv } from "../../../scripts/load-env.mjs";
import { getPool, withTransaction } from "./db.js";
import { seedPortalRegistryEntries } from "./seed.js";

loadWorkspaceEnv(import.meta.url);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function runMigrations(): Promise<void> {
  const pool = getPool();
  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  const migrationsDir = path.resolve(__dirname, "../migrations");
  const files = (await readdir(migrationsDir)).filter((file) => file.endsWith(".sql")).sort();

  for (const file of files) {
    const version = file.replace(/\.sql$/, "");
    const alreadyApplied = await pool.query("SELECT 1 FROM schema_migrations WHERE version = $1", [version]);

    if (alreadyApplied.rowCount) {
      continue;
    }

    const sql = await readFile(path.join(migrationsDir, file), "utf-8");
    await pool.query("BEGIN");
    try {
      await pool.query(sql);
      await pool.query("INSERT INTO schema_migrations(version) VALUES($1)", [version]);
      await pool.query("COMMIT");
    } catch (error) {
      await pool.query("ROLLBACK");
      throw error;
    }
  }

  await withTransaction(async (client) => {
    await seedPortalRegistryEntries(client);
  });

  await pool.end();
}

runMigrations().catch((error) => {
  console.error("Migration failed", error);
  process.exit(1);
});
