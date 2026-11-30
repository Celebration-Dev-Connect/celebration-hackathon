// Pure SQL builders for team databases. Every identifier comes from a validated slug and is quoted
// anyway; passwords are generated alphanumerics. Kept separate so they're unit-testable (T038).

export const SLUG_PATTERN = /^[a-z0-9]([a-z0-9-]{0,38}[a-z0-9])?$/;

export class DbAdminError extends Error {}

export function assertSlug(slug: string | undefined): string {
  if (!slug || !SLUG_PATTERN.test(slug)) {
    throw new DbAdminError(`"${slug ?? ""}" isn't a valid team slug`);
  }
  return slug;
}

/** Team "wise-men" in event "xmas26" → database and login "xmas26_wise_men". */
export function dbName(prefix: string, slug: string): string {
  return `${prefix}_${assertSlug(slug).replaceAll("-", "_")}`;
}

export function quoteIdent(name: string): string {
  return `"${name.replaceAll('"', '""')}"`;
}

export function quoteLiteral(value: string): string {
  return `'${value.replaceAll("'", "''")}'`;
}

export function secretName(prefix: string, slug: string): string {
  return `launchpad/${prefix}/${assertSlug(slug)}/database-url`;
}

export function connectionString(name: string, password: string, host: string): string {
  return `postgres://${encodeURIComponent(name)}:${encodeURIComponent(password)}@${host}:5432/${encodeURIComponent(name)}?sslmode=require`;
}

/** Create the login (if missing) with this password. Runs against the postgres database. */
export function createRoleSql(name: string, password: string): string[] {
  const role = quoteIdent(name);
  return [
    `DO $$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = ${quoteLiteral(name)}) THEN
    CREATE ROLE ${role} LOGIN PASSWORD ${quoteLiteral(password)};
  ELSE
    ALTER ROLE ${role} WITH LOGIN PASSWORD ${quoteLiteral(password)};
  END IF;
END $$;`,
    // RDS's master must be a member to make the role a database owner (Postgres 16+).
    `GRANT ${role} TO CURRENT_USER;`,
  ];
}

/** Create the team's database owned by its login, closed to everyone else. CREATE DATABASE
 *  can't run inside a DO block, so the caller checks existence first. */
export function createDatabaseSql(name: string): string[] {
  const id = quoteIdent(name);
  return [
    `CREATE DATABASE ${id} OWNER ${id};`,
    `REVOKE ALL ON DATABASE ${id} FROM PUBLIC;`,
    `GRANT CONNECT, TEMPORARY ON DATABASE ${id} TO ${id};`,
  ];
}

/** The scoreboard reads every team database's size for the Launchpad panel without being able to
 *  connect to them (isolation stays intact): pg_database_size works with this role. */
export const SCOREBOARD_SLUG = "scoreboard";

export function statsGrantSql(name: string): string {
  return `GRANT pg_read_all_stats TO ${quoteIdent(name)};`;
}

export function dropDatabaseSql(name: string): string {
  return `DROP DATABASE IF EXISTS ${quoteIdent(name)} WITH (FORCE);`;
}

export function dropRoleSql(name: string): string {
  return `DROP ROLE IF EXISTS ${quoteIdent(name)};`;
}

export const DATABASE_EXISTS_SQL = "SELECT 1 FROM pg_database WHERE datname = $1";
export const DATABASE_SIZE_SQL = "SELECT pg_database_size($1)::bigint AS bytes";

const ALPHANUMERIC = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";

export function generatePassword(randomBytes: (n: number) => Uint8Array, length = 32): string {
  const bytes = randomBytes(length);
  let out = "";
  for (const b of bytes) out += ALPHANUMERIC[b % ALPHANUMERIC.length];
  return out;
}

// `provision`: strict create-only, run by the db-provisioner on a team's first deploy
// (contracts/db-provisioner.md). Unlike `create` it never repairs: a database without its secret
// waits for a host, because making a new secret would mean changing the login's password.

export type ProvisionAction = "exists" | "create-all" | "create-database" | "needs-host" | "refuse";

export interface ProvisionPlan {
  action: ProvisionAction;
  /** 0 created or exists, 2 refused, 3 needs a host. */
  exitCode: 0 | 2 | 3;
}

export function provisionPlan(state: {
  slug: string;
  databaseExists: boolean;
  secretExists: boolean;
}): ProvisionPlan {
  const { slug, databaseExists, secretExists } = state;
  if (!SLUG_PATTERN.test(slug) || slug === SCOREBOARD_SLUG)
    return { action: "refuse", exitCode: 2 };
  if (databaseExists && secretExists) return { action: "exists", exitCode: 0 };
  if (databaseExists) return { action: "needs-host", exitCode: 3 };
  if (secretExists) return { action: "create-database", exitCode: 0 };
  return { action: "create-all", exitCode: 0 };
}

/** The statements a plan runs against the postgres database. `provision` creates the secret
 *  between the two groups, so a failure after the login exists still leaves a secret that matches
 *  it, and the next run only has to create the database. */
export function provisionSql(
  action: ProvisionAction,
  name: string,
  password: string,
): { login: string[]; database: string[] } {
  switch (action) {
    case "create-all":
      // The password is only set here, where the database (and so any data) doesn't exist yet.
      return { login: createRoleSql(name, password), database: createDatabaseSql(name) };
    case "create-database":
      // The login and its secret already match; only the database is missing.
      return {
        login: [`GRANT ${quoteIdent(name)} TO CURRENT_USER;`],
        database: createDatabaseSql(name),
      };
    default:
      return { login: [], database: [] };
  }
}

/** Serialises provisioning per team, so two simultaneous first deploys make one database. */
export const ADVISORY_LOCK_SQL = "SELECT pg_advisory_lock(hashtext($1))";
export const ADVISORY_UNLOCK_SQL = "SELECT pg_advisory_unlock(hashtext($1))";
