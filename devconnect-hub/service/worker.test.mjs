import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { generateKeyPairSync } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { sessionCookie, sessionName } from "./session.mjs";
import worker from "./worker.mjs";

const publicOrigin = "https://join.example.test";
const pagesUrl = "https://pages.example.test/join/";
const pagesOrigin = new URL(pagesUrl).origin;
const schema = readFileSync(new URL("./migrations/0001_signup.sql", import.meta.url), "utf-8");
const owner = { id: 1, login: "owner" };
const newcomer = { id: 2, login: "newcomer" };

function setup() {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec(schema);
  return {
    DB: {
      prepare(sql) {
        const statement = sqlite.prepare(sql);
        function bind(...values) {
          return {
            async first() {
              return statement.get(...values) ?? null;
            },
            async run() {
              return statement.run(...values);
            },
            async all() {
              return { results: statement.all(...values) };
            },
          };
        }
        return { ...bind(), bind };
      },
    },
    PUBLIC_ORIGIN: publicOrigin,
    PAGES_URL: pagesUrl,
    RSVP_ENABLED: "true",
    RSVP_CLOSE_AT: "2099-01-01",
    INVITES_ENABLED: "true",
    GITHUB_ORG: "Celebration-Dev-Connect",
    SESSION_SECRET: "local-rehearsal-secret-long-enough-for-test",
    HOST_IDS: String(owner.id),
    FORM_LIMIT: { limit: async () => ({ success: true }) },
    INVITE_APP_ID: "100",
    INVITE_INSTALLATION_ID: "200",
  };
}

function request(env, path, init) {
  return worker.fetch(new Request(publicOrigin + path, init), env);
}

const cookie = async (env, user) => (await sessionCookie(env, sessionName, user, 60)).split(";")[0];

test("RSVP is private, independently available, and safe to retry", async () => {
  const env = setup();
  const id = crypto.randomUUID();
  const submit = (body, origin = pagesOrigin) =>
    request(env, "/rsvp", {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  assert.equal(
    (await submit({ requestId: id, displayName: "Guest" }, "https://other.example")).status,
    403,
  );
  assert.equal((await submit({ requestId: id, displayName: " " })).status, 400);
  const result = await submit({ requestId: id, displayName: " Guest " });
  assert.equal(result.status, 201);
  assert.equal(result.headers.get("Access-Control-Allow-Origin"), pagesOrigin);
  assert.equal((await submit({ requestId: id, displayName: "Guest" })).status, 201);
  assert.equal((await submit({ requestId: id, displayName: "Changed" })).status, 409);
  const { results } = await env.DB.prepare("SELECT name, dietary FROM rsvps").all();
  assert.deepEqual(
    results.map((row) => [row.name, row.dietary]),
    [["Guest", null]],
  );
  assert.equal(
    (await request(env, "/host/rsvps", { headers: { Cookie: await cookie(env, newcomer) } }))
      .status,
    403,
  );
  assert.equal((await request(env, "/host/rsvps/clear-dietary", { method: "POST" })).status, 401);
  env.RSVP_ENABLED = "false";
  assert.equal(
    (await submit({ requestId: crypto.randomUUID(), displayName: "Guest" })).status,
    503,
  );
});

test("GitHub authorization binds state and enables signup for newcomers", async () => {
  const env = setup();
  env.OAUTH_CLIENT_ID = "test-id";
  const begin = await request(env, "/auth/start");
  const location = new URL(begin.headers.get("Location"));
  assert.equal(location.searchParams.get("allow_signup"), "true");
  assert.equal(location.searchParams.get("code_challenge_method"), "S256");
  const bad = await request(env, "/auth/callback?state=bad&code=test", {
    headers: { Cookie: begin.headers.getSetCookie()[0].split(";")[0] },
  });
  assert.equal(bad.headers.get("Location"), "/join?retry=1");
  assert.match(bad.headers.getSetCookie()[0], /Max-Age=0/);
});

test("only an active owner can approve, and concurrent clicks send one invitation", async (context) => {
  const env = setup();
  const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  env.INVITE_APP_PRIVATE_KEY = privateKey.export({ format: "pem", type: "pkcs8" });
  await env.DB.prepare("INSERT INTO invitations VALUES (?, ?, 'pending', ?)")
    .bind(newcomer.id, newcomer.login, Date.now())
    .run();
  let sends = 0;
  let role = "member";
  context.mock.method(globalThis, "fetch", async (url, options) => {
    const path = new URL(url).pathname;
    if (path.endsWith("/access_tokens")) return Response.json({ token: "mock" });
    if (path.endsWith("/memberships/owner"))
      return Response.json({ user: owner, state: "active", role });
    if (path.endsWith("/memberships/newcomer")) return new Response(null, { status: 404 });
    if (path === "/user/2") return Response.json(newcomer);
    if (path.endsWith("/invitations") && options.method === "GET") return Response.json([]);
    if (path.endsWith("/invitations") && options.method === "POST") {
      sends += 1;
      assert.deepEqual(JSON.parse(options.body), {
        invitee_id: newcomer.id,
        role: "direct_member",
      });
      return Response.json({ id: 4 });
    }
    throw Error("Unexpected GitHub mock route");
  });
  const headers = { Cookie: await cookie(env, owner), Origin: publicOrigin };
  const approve = (input = headers) =>
    request(env, "/host/invitations/2", { method: "POST", headers: input });
  assert.equal((await approve()).status, 403);
  role = "admin";
  assert.equal((await approve({ ...headers, Origin: pagesOrigin })).status, 403);
  const outcomes = await Promise.all([approve(), approve()]);
  assert.deepEqual(
    outcomes.map((outcome) => outcome.status),
    [303, 303],
  );
  assert.equal(sends, 1);
  assert.equal((await env.DB.prepare("SELECT status FROM invitations").first()).status, "invited");

  await env.DB.prepare("INSERT INTO rsvps VALUES ('example', 'Guest', ?, ?)")
    .bind("<script>", Date.now())
    .run();
  const rsvps = await request(env, "/host/rsvps", { headers });
  assert.match(await rsvps.text(), /&lt;script&gt;/);
  assert.equal(
    (await request(env, "/host/rsvps/clear-dietary", { method: "POST", headers })).status,
    303,
  );
  assert.equal((await env.DB.prepare("SELECT dietary FROM rsvps").first()).dietary, null);
});
