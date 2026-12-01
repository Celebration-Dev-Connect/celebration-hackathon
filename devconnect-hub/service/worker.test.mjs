import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { get } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createInvitationServer, openInvitationStore } from "./server.mjs";
import { sessionCookie, sessionName } from "./session.mjs";
import worker from "./worker.mjs";

const publicOrigin = "https://join.example.test";
const pagesUrl = "https://pages.example.test/join/";
const pagesOrigin = new URL(pagesUrl).origin;
const owner = { id: 1, login: "owner" };
const newcomer = { id: 2, login: "newcomer" };

function setup(context, path = ":memory:") {
  const DB = openInvitationStore(path);
  context.after(DB.close);
  return {
    DB,
    PUBLIC_ORIGIN: publicOrigin,
    PAGES_URL: pagesUrl,
    INVITES_ENABLED: "true",
    GITHUB_ORG: "Celebration-Dev-Connect",
    SESSION_SECRET: "local-rehearsal-secret-long-enough-for-test",
    HOST_IDS: String(owner.id),
    INVITE_APP_ID: "100",
    INVITE_INSTALLATION_ID: "200",
  };
}

function request(env, path, init) {
  return worker.fetch(new Request(publicOrigin + path, init), env);
}

const cookie = async (env, user) => (await sessionCookie(env, sessionName, user, 60)).split(";")[0];

test("GitHub authorization binds state and enables signup for newcomers", async (context) => {
  const env = setup(context);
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
  const env = setup(context);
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
});

test("alerts organizers once per new pending request and keeps requests if Discord fails", async (context) => {
  const env = setup(context);
  env.PUBLIC_BASE_PATH = "/hackathon";
  env.INVITE_DISCORD_WEBHOOK_URL = "https://discord.com/api/webhooks/123/test-token";
  const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  env.INVITE_APP_PRIVATE_KEY = privateKey.export({ format: "pem", type: "pkcs8" });
  const alerts = [];
  let discordStatus = 200;
  const warning = context.mock.method(globalThis.console, "warn", () => {});
  context.mock.method(globalThis, "fetch", async (url, options) => {
    const endpoint = new URL(url);
    if (endpoint.origin === "https://discord.com") {
      const { results } = await env.DB.prepare(
        "SELECT github_id FROM invitations WHERE status = 'pending' ORDER BY github_id",
      ).all();
      alerts.push({ url: endpoint.href, body: JSON.parse(options.body), pending: results.length });
      return new Response(null, { status: discordStatus });
    }
    if (endpoint.pathname.endsWith("/access_tokens")) return Response.json({ token: "mock" });
    if (endpoint.pathname.endsWith("/memberships/owner"))
      return Response.json({ user: owner, state: "active", role: "admin" });
    if (endpoint.pathname.includes("/memberships/")) return new Response(null, { status: 404 });
    if (endpoint.pathname.endsWith("/invitations")) return Response.json([]);
    throw Error("Unexpected GitHub mock route");
  });

  const submit = async (user) =>
    request(env, "/hackathon/join", {
      method: "POST",
      headers: { Cookie: await cookie(env, user), Origin: publicOrigin },
    });
  assert.equal((await submit(owner)).status, 303);
  assert.equal(alerts.length, 0);

  const [first, second] = await Promise.all([submit(newcomer), submit(newcomer)]);
  assert.equal(first.status, 303);
  assert.equal(second.status, 303);
  assert.deepEqual(alerts, [
    {
      url: `${env.INVITE_DISCORD_WEBHOOK_URL}?wait=true`,
      body: {
        content: `New GitHub organization invite request is waiting for approval. [Open the organizer dashboard](${publicOrigin}/hackathon/host)`,
        allowed_mentions: { parse: [] },
      },
      pending: 1,
    },
  ]);

  discordStatus = 503;
  const another = { id: 3, login: "another" };
  assert.equal((await submit(another)).status, 303);
  assert.equal((await submit(another)).status, 303);
  assert.equal(alerts.length, 2);
  assert.equal(warning.mock.callCount(), 1);
  assert.equal(
    (await env.DB.prepare("SELECT status FROM invitations WHERE github_id = ?").bind(3).first())
      .status,
    "pending",
  );
});

test("serves the prefixed flow over HTTP and keeps both callback cookies", async (context) => {
  const env = setup(context);
  env.PUBLIC_BASE_PATH = "/hackathon";
  env.OAUTH_CLIENT_ID = "test-id";
  context.mock.method(globalThis, "fetch", async (url, options) => {
    if (new URL(url).pathname === "/login/oauth/access_token") {
      assert.equal(options.body.get("redirect_uri"), `${publicOrigin}/hackathon/auth/callback`);
      return Response.json({ access_token: "mock" });
    }
    return Response.json(newcomer);
  });

  const server = createInvitationServer(env).listen(0, "127.0.0.1");
  await once(server, "listening");
  context.after(() => new Promise((resolve) => server.close(resolve)));
  const call = (path, headers) =>
    new Promise((resolve, reject) => {
      get({ hostname: "127.0.0.1", port: server.address().port, path, headers }, (response) => {
        response.setEncoding("utf8");
        let body = "";
        response.on("data", (chunk) => {
          body += chunk;
        });
        response.on("end", () =>
          resolve({ ...response.headers, status: response.statusCode, body }),
        );
      }).on("error", reject);
    });

  assert.equal((await call("/healthz")).status, 404);
  assert.equal((await call("/hackathon/healthz")).body, "ok");
  assert.match((await call("/hackathon/")).body, /href="\/hackathon\/auth\/start"/);
  const start = await call("/hackathon/auth/start");
  const flowCookie = start["set-cookie"][0];
  assert.match(flowCookie, /^__Secure-devconnect-flow=.*Path=\/hackathon\//);
  const location = new URL(start.location);
  assert.equal(
    location.searchParams.get("redirect_uri"),
    `${publicOrigin}/hackathon/auth/callback`,
  );
  const callback = await call(
    `/hackathon/auth/callback?state=${location.searchParams.get("state")}&code=test`,
    { Cookie: flowCookie.split(";")[0] },
  );
  assert.equal(callback.location, "/hackathon/join");
  assert.equal(callback["set-cookie"].length, 2);
  assert.match(callback["set-cookie"][0], /Max-Age=0; Path=\/hackathon\//);
  assert.match(callback["set-cookie"][1], /^__Secure-devconnect-session=.*Path=\/hackathon\//);
  const headers = { Cookie: callback["set-cookie"][1].split(";")[0] };
  const beforeRequest = await call("/hackathon/join", headers);
  assert.match(beforeRequest.body, /action="\/hackathon\/join"/);
  assert.doesNotMatch(beforeRequest.body, /invitation expires/);

  await env.DB.prepare("INSERT INTO invitations VALUES (?, ?, 'pending', ?)")
    .bind(newcomer.id, newcomer.login, Date.now())
    .run();
  const pending = await call("/hackathon/join", headers);
  assert.match(pending.body, /awaiting organizer approval\.<\/p><p>Once an organizer approves/);
  assert.match(pending.body, /email and GitHub notifications/);
  assert.match(pending.body, /invitation expires 7 days after GitHub sends it/);
});

test("keeps invitation requests across SQLite restarts", async () => {
  const directory = await mkdtemp(join(tmpdir(), "devconnect-invitations-"));
  try {
    const path = join(directory, "invitations.sqlite");
    const first = openInvitationStore(path);
    first
      .prepare("INSERT INTO invitations VALUES (?, ?, 'pending', ?)")
      .bind(newcomer.id, newcomer.login, Date.now())
      .run();
    first.close();
    const reopened = openInvitationStore(path);
    assert.equal(reopened.prepare("SELECT status FROM invitations").first().status, "pending");
    reopened.close();
  } finally {
    await rm(directory, { recursive: true });
  }
});
