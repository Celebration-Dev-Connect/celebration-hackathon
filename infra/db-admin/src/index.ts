// db-admin: one-off ECS task that manages team databases from inside the VPC (the database is never
// reachable from the internet). Usage: create|reset|drop|size <slug> | check-isolation <a> <b>
// Env: PREFIX, DB_HOST, MASTER_SECRET_ARN, EVENT_TAG_KEY, EVENT_TAG_VALUE, AWS_REGION.

import { randomBytes } from "node:crypto";
import {
  CreateSecretCommand,
  DeleteSecretCommand,
  GetSecretValueCommand,
  PutSecretValueCommand,
  ResourceNotFoundException,
  SecretsManagerClient,
} from "@aws-sdk/client-secrets-manager";
import pg from "pg";
import {
  connectionString,
  createDatabaseSql,
  createRoleSql,
  DATABASE_EXISTS_SQL,
  DATABASE_SIZE_SQL,
  DbAdminError,
  dbName,
  dropDatabaseSql,
  dropRoleSql,
  generatePassword,
  SCOREBOARD_SLUG,
  secretName,
  statsGrantSql,
} from "./sql.ts";

function env(name: string): string {
  const value = process.env[name];
  if (!value) throw new DbAdminError(`Missing environment variable ${name}`);
  return value;
}

const prefix = env("PREFIX");
const host = env("DB_HOST");
const secrets = new SecretsManagerClient({});
const tags = [{ Key: env("EVENT_TAG_KEY"), Value: env("EVENT_TAG_VALUE") }];

async function getSecret(id: string): Promise<string | undefined> {
  try {
    const out = await secrets.send(new GetSecretValueCommand({ SecretId: id }));
    return out.SecretString;
  } catch (error) {
    if (error instanceof ResourceNotFoundException) return undefined;
    throw error;
  }
}

async function master(database = "postgres"): Promise<pg.Client> {
  const raw = await getSecret(env("MASTER_SECRET_ARN"));
  if (!raw) throw new DbAdminError("Can't read the master database secret");
  const { username, password } = JSON.parse(raw) as { username: string; password: string };
  const client = new pg.Client({
    host,
    user: username,
    password,
    database,
    ssl: { rejectUnauthorized: false },
  });
  await client.connect();
  return client;
}

async function databaseExists(client: pg.Client, name: string): Promise<boolean> {
  return (await client.query(DATABASE_EXISTS_SQL, [name])).rowCount === 1;
}

async function createDatabase(client: pg.Client, name: string) {
  for (const sql of createDatabaseSql(name)) await client.query(sql);
}

async function create(slug: string) {
  const name = dbName(prefix, slug);
  const id = secretName(prefix, slug);
  const client = await master();
  try {
    const existingUrl = await getSecret(id);
    if (existingUrl && (await databaseExists(client, name))) {
      if (slug === SCOREBOARD_SLUG) await client.query(statsGrantSql(name));
      console.log(`– ${name} already exists`);
      return;
    }
    const password = generatePassword((n) => randomBytes(n));
    for (const sql of createRoleSql(name, password)) await client.query(sql);
    if (!(await databaseExists(client, name))) await createDatabase(client, name);
    if (slug === SCOREBOARD_SLUG) await client.query(statsGrantSql(name));
    const url = connectionString(name, password, host);
    if (existingUrl === undefined) {
      await secrets.send(new CreateSecretCommand({ Name: id, SecretString: url, Tags: tags }));
    } else {
      await secrets.send(new PutSecretValueCommand({ SecretId: id, SecretString: url }));
    }
    console.log(`✓ created ${name} and its connection secret`);
  } finally {
    await client.end();
  }
}

async function reset(slug: string) {
  const name = dbName(prefix, slug);
  const client = await master();
  try {
    await client.query(dropDatabaseSql(name));
    await createDatabase(client, name);
    console.log(`✓ reset ${name} (empty again; same connection string)`);
  } finally {
    await client.end();
  }
}

async function drop(slug: string) {
  const name = dbName(prefix, slug);
  const client = await master();
  try {
    await client.query(dropDatabaseSql(name));
    await client.query(dropRoleSql(name));
  } finally {
    await client.end();
  }
  try {
    await secrets.send(
      new DeleteSecretCommand({
        SecretId: secretName(prefix, slug),
        ForceDeleteWithoutRecovery: true,
      }),
    );
  } catch (error) {
    if (!(error instanceof ResourceNotFoundException)) throw error;
  }
  console.log(`✓ dropped ${name}`);
}

async function size(slug: string) {
  const name = dbName(prefix, slug);
  const client = await master();
  try {
    if (!(await databaseExists(client, name))) throw new DbAdminError(`${name} doesn't exist`);
    const { rows } = await client.query<{ bytes: string }>(DATABASE_SIZE_SQL, [name]);
    console.log(JSON.stringify({ slug, database: name, bytes: Number(rows[0]?.bytes ?? 0) }));
  } finally {
    await client.end();
  }
}

/** Connect as team A's login and try team B's database. Passes only if it's refused. */
async function checkIsolation(a: string, b: string) {
  const url = await getSecret(secretName(prefix, a));
  if (!url) throw new DbAdminError(`No connection secret for ${a}`);
  const target = new URL(url);
  target.pathname = `/${dbName(prefix, b)}`;
  target.searchParams.delete("sslmode");
  const client = new pg.Client({
    connectionString: target.toString(),
    ssl: { rejectUnauthorized: false },
  });
  try {
    await client.connect();
  } catch (error) {
    console.log(
      `✓ ${a} can't open ${b}'s database (${error instanceof Error ? error.message : error})`,
    );
    return;
  }
  await client.end();
  throw new DbAdminError(`✗ ${a} CAN open ${b}'s database: isolation is broken`);
}

async function main(argv: string[]) {
  const [command, first, second] = argv;
  switch (command) {
    case "create":
      return create(first!);
    case "reset":
      return reset(first!);
    case "drop":
      return drop(first!);
    case "size":
      return size(first!);
    case "check-isolation":
      return checkIsolation(first!, second!);
    default:
      throw new DbAdminError("Usage: create|reset|drop|size <slug> | check-isolation <a> <b>");
  }
}

main(process.argv.slice(2)).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
