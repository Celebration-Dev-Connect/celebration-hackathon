// Applies migrations and makes sure the single settings row exists. Safe to run on every boot.

import path from "node:path";
import { fileURLToPath } from "node:url";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { createDb, createPool, type Db } from "./client";
import { settings } from "./schema";

export const MIGRATIONS_FOLDER = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../drizzle",
);

export async function ensureSettings(db: Db, themeId: string): Promise<void> {
  await db.insert(settings).values({ id: 1, themeId }).onConflictDoNothing();
}

export async function runMigrations(db: Db, themeId: string): Promise<void> {
  await migrate(db as unknown as NodePgDatabase, { migrationsFolder: MIGRATIONS_FOLDER });
  await ensureSettings(db, themeId);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const pool = createPool(process.env.DATABASE_URL ?? "");
  runMigrations(createDb(pool), process.env.THEME ?? "default")
    .then(() => console.log("migrations applied"))
    .catch((error: unknown) => {
      console.error(error);
      process.exitCode = 1;
    })
    .finally(() => pool.end());
}
