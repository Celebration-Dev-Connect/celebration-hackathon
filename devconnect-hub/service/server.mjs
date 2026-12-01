import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { DatabaseSync } from "node:sqlite";
import worker from "./worker.mjs";

const schema = readFileSync(new URL("./migrations/0001_signup.sql", import.meta.url), "utf8");

export function openInvitationStore(path) {
  const database = new DatabaseSync(path, { timeout: 5_000 });
  database.exec("BEGIN IMMEDIATE");
  try {
    if (database.prepare("PRAGMA user_version").get().user_version === 0) {
      database.exec(schema);
      database.exec("PRAGMA user_version = 1");
    }
    database.exec("COMMIT");
  } catch (error) {
    database.exec("ROLLBACK");
    database.close();
    throw error;
  }

  return {
    close: () => database.close(),
    prepare(sql) {
      const statement = database.prepare(sql);
      function bind(...values) {
        return {
          first: () => statement.get(...values) ?? null,
          run: () => statement.run(...values),
          all: () => ({ results: statement.all(...values) }),
        };
      }
      return { ...bind(), bind };
    },
  };
}

export function createInvitationServer(env) {
  const origin = new URL(env.PUBLIC_ORIGIN);
  if (origin.protocol !== "https:" || origin.origin !== env.PUBLIC_ORIGIN)
    throw new Error("PUBLIC_ORIGIN must be an HTTPS origin without a path.");
  if (env.PUBLIC_BASE_PATH && !/^(\/[a-z0-9-]+)+$/.test(env.PUBLIC_BASE_PATH))
    throw new Error("PUBLIC_BASE_PATH must be a lowercase URL path without a trailing slash.");

  return createServer(async (request, response) => {
    // The invitation forms have no inputs. Drain the body without storing it.
    request.resume();
    try {
      const result = await worker.fetch(
        new Request(new URL(request.url, origin), {
          method: request.method,
          headers: request.headers,
        }),
        env,
      );
      const headers = Object.fromEntries(result.headers);
      const cookies = result.headers.getSetCookie();
      if (cookies.length) headers["set-cookie"] = cookies;
      const body = Buffer.from(await result.arrayBuffer());
      response.writeHead(result.status, headers).end(body);
    } catch {
      response.writeHead(503, { "Cache-Control": "no-store" }).end("Service unavailable.");
    }
  });
}

if (import.meta.main) {
  const env = { ...process.env };
  if (env.INVITE_APP_PRIVATE_KEY_FILE) {
    env.INVITE_APP_PRIVATE_KEY = readFileSync(env.INVITE_APP_PRIVATE_KEY_FILE, "utf8");
  }
  if (env.INVITE_DISCORD_WEBHOOK_URL_FILE) {
    env.INVITE_DISCORD_WEBHOOK_URL = readFileSync(
      env.INVITE_DISCORD_WEBHOOK_URL_FILE,
      "utf8",
    ).trim();
  }
  if (env.INVITES_ENABLED === "true") {
    for (const name of [
      "OAUTH_CLIENT_ID",
      "OAUTH_CLIENT_SECRET",
      "INVITE_APP_ID",
      "INVITE_INSTALLATION_ID",
      "INVITE_APP_PRIVATE_KEY",
      "GITHUB_ORG",
      "HOST_IDS",
      "PAGES_URL",
    ]) {
      if (!env[name]) throw new Error(`Missing ${name}.`);
    }
    if ((env.SESSION_SECRET?.length ?? 0) < 32)
      throw new Error("SESSION_SECRET must be at least 32 characters.");
  }
  env.DB = openInvitationStore(env.DATABASE_PATH ?? "/data/invitations.sqlite");
  createInvitationServer(env).listen(8080, "0.0.0.0");
}
