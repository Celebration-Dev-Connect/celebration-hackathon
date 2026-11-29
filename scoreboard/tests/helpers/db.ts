// A fresh in-memory Postgres (PGlite) with migrations applied, for integration tests. Same schema
// and SQL semantics as the real database, no Docker needed (research R10).

import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import type { Db } from "@/server/db/client";
import { ensureSettings, MIGRATIONS_FOLDER } from "@/server/db/migrate";
import * as schema from "@/server/db/schema";

export async function testDb(themeId = "default"): Promise<{ db: Db; close: () => Promise<void> }> {
  const client = new PGlite();
  const pglite = drizzle(client, { schema });
  await migrate(pglite, { migrationsFolder: MIGRATIONS_FOLDER });
  const db = pglite as unknown as Db;
  await ensureSettings(db, themeId);
  return { db, close: () => client.close() };
}
