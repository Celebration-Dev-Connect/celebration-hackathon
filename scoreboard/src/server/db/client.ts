// Database access. Services take a `Db` so they run the same against Postgres (app) and PGlite (tests).

import { drizzle } from "drizzle-orm/node-postgres";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import pg from "pg";
import * as schema from "./schema";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
export type DbOrTx = Db | Tx;

/** A pool for DATABASE_URL. The Launchpad's database requires TLS; its certificate isn't in Node's
 *  default list and the connection stays inside AWS, so encrypt without verifying (as the starters do). */
export function createPool(databaseUrl: string): pg.Pool {
  const url = new URL(databaseUrl);
  const tls = url.searchParams.get("sslmode") === "require";
  url.searchParams.delete("sslmode");
  return new pg.Pool({
    connectionString: url.toString(),
    ssl: tls ? { rejectUnauthorized: false } : undefined,
    max: 10,
  });
}

export function createDb(pool: pg.Pool): Db {
  return drizzle(pool, { schema }) as unknown as Db;
}
