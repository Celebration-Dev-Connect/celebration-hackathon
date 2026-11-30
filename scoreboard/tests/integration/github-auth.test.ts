import { createHash, randomUUID } from "node:crypto";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "@/server/app";
import { parseConfig } from "@/server/config";
import { person, team } from "@/server/db/schema";
import { GITHUB_SESSION_MS } from "@/server/middleware/githubSession";
import { Launchpad } from "@/server/services/launchpad";
import { loadTheme } from "@/server/theme/load";
import { testDb } from "../helpers/db";

const BASE = "https://scoreboard.example";
const AUTH = "/api/auth/github";
const LOGS = "/api/teams/wise-men/logs";
const SYNC_TOKEN = "launchpad-test-token-with-at-least-32-characters";
const env = {
  NODE_ENV: "test",
  DATABASE_URL: "pglite://memory",
  SCOREBOARD_AUTH_MODE: "hosted",
  SCOREBOARD_PASSCODE: "old-passcode",
  GITHUB_APP_CLIENT_ID: "test-github-client",
  GITHUB_APP_CLIENT_SECRET: "test-github-secret",
  GITHUB_ORG: "Celebration-Dev-Connect",
  GITHUB_CALLBACK_URL: `${BASE}${AUTH}/callback`,
  GITHUB_HOST_IDS: "101,202",
  GITHUB_SESSION_SECRET: "github-session-key-with-at-least-32-characters",
  LAUNCHPAD_SYNC_TOKEN: SYNC_TOKEN,
};
const orgMember = { state: "active", role: "member", user: { id: 303 } };
const owner = { state: "active", role: "admin", user: { id: 101 } };
const cookies = (response: request.Response): string[] =>
  (response.headers["set-cookie"] as string[] | undefined) ?? [];
const cookie = (response: request.Response, name: string): string =>
  cookies(response)
    .find((value) => value.startsWith(`${name}=`))
    ?.split(";", 1)[0] ?? "";

let db: Awaited<ReturnType<typeof testDb>>;
let app: ReturnType<typeof createApp>;
let teamId: string;
let personId: string;
let launchpad: Launchpad;

beforeEach(async () => {
  db = await testDb();
  const [teamRow] = await db.db
    .insert(team)
    .values({
      name: "Wise Men",
      slug: "wise-men",
      color: "#123456",
      emoji: "⭐",
    })
    .returning({ id: team.id });
  teamId = teamRow!.id;
  const [personRow] = await db.db
    .insert(person)
    .values({
      displayName: "Ana",
      teamId,
      githubUsername: "org-member",
    })
    .returning({ id: person.id });
  personId = personRow!.id;
  launchpad = new Launchpad(
    db.db,
    { prefix: "test", cluster: "test", region: "ca-central-1" },
    {
      ecs: { send: vi.fn() },
      ssm: { send: vi.fn() },
      logs: {
        send: vi.fn().mockResolvedValue({
          events: [{ message: "connecting to postgresql://u:p@h/db" }],
        }),
      },
    },
  );
  vi.spyOn(launchpad, "app").mockRejectedValue(new Error("No app yet"));
  vi.spyOn(launchpad, "logs");
  app = createApp({ db: db.db, theme: loadTheme("default"), config: parseConfig(env), launchpad });
});

afterEach(async () => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  await db?.close();
});

function gitHub(result: object | number) {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ access_token: "test-token" }))
    .mockResolvedValueOnce(
      typeof result === "number" ? new Response(null, { status: result }) : Response.json(result),
    );
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

async function start(purpose: "logs" | "host") {
  const query = purpose === "logs" ? "team=wise-men" : "purpose=host";
  const result = await request(app).get(`${AUTH}/start?${query}`).expect(302);
  const redirect = new URL(result.headers.location!);
  expect(redirect.host).toBe("github.com");
  expect(redirect.searchParams.get("redirect_uri")).toBe(env.GITHUB_CALLBACK_URL);
  expect(redirect.searchParams.get("code_challenge_method")).toBe("S256");
  expect(cookies(result)[0]).toMatch(/HttpOnly; Secure; SameSite=Lax/);
  return { redirect, attempt: cookie(result, "github_attempt") };
}

async function signIn(purpose: "logs" | "host", member: object | number, outcome = "ok") {
  const { redirect, attempt } = await start(purpose);
  const fetch = gitHub(member);
  const result = await request(app)
    .get(`${AUTH}/callback`)
    .query({ code: "test-code", state: redirect.searchParams.get("state") })
    .set("Cookie", attempt)
    .expect(302);
  const destination = purpose === "host" ? "/host" : "/teams/wise-men";
  expect(result.headers.location).toBe(`${destination}?github=${outcome}`);
  const exchange = fetch.mock.calls[0]?.[1].body as URLSearchParams;
  expect(createHash("sha256").update(exchange.get("code_verifier")!).digest("base64url")).toBe(
    redirect.searchParams.get("code_challenge"),
  );
  expect(fetch.mock.calls[1]?.[0]).toBe(
    `https://api.github.com/user/memberships/orgs/${env.GITHUB_ORG}`,
  );
  expect(cookies(result).join(" ")).not.toMatch(/test-token|test-github-secret/);
  return cookie(result, `github_${purpose}`);
}

describe("GitHub team logs", () => {
  it("keeps team pages public and checks the session before every log read", async () => {
    await request(app).get("/api/teams/wise-men").expect(200);
    await request(app).get(LOGS).expect(401).expect("Cache-Control", "no-store");
    expect(launchpad.logs).not.toHaveBeenCalled();
    // The authenticated membership endpoint also returns private memberships.
    const session = await signIn("logs", orgMember);
    await request(app)
      .get(`${LOGS}?lines=501`)
      .set("Cookie", session)
      .expect(200, " connecting to postgresql://***@h/db\n")
      .expect("Cache-Control", "no-store");
    expect(launchpad.logs).toHaveBeenCalledWith("wise-men", 500);
    await request(app).get(`${LOGS}?lines=501`).expect(401);
    await request(app).get("/api/teams/scoreboard/logs").set("Cookie", session).expect(404);
    await request(app).get("/api/admin/launchpad/wise-men/logs").set("Cookie", session).expect(401);
    vi.spyOn(Date, "now").mockReturnValue(Date.now() + GITHUB_SESSION_MS + 1);
    await request(app).get(LOGS).set("Cookie", session).expect(401);
  });

  it.each([{ ...orgMember, state: "pending" }, 404])(
    "refuses membership result %j",
    async (member) => {
      expect(await signIn("logs", member, "denied")).toBe("");
      await request(app).get(LOGS).expect(401);
    },
  );

  it("returns a safe unavailable status on an upstream outage", async () => {
    expect(await signIn("logs", 503, "unavailable")).toBe("");
  });

  it("rejects mismatched and cancelled callbacks before contacting GitHub", async () => {
    for (const query of [{ code: "test-code", state: "wrong" }, { error: "access_denied" }]) {
      const { attempt } = await start("logs");
      const fetch = vi.fn();
      vi.stubGlobal("fetch", fetch);
      const response = await request(app)
        .get(`${AUTH}/callback`)
        .set("Cookie", attempt)
        .query(query)
        .expect(302);
      expect(response.headers.location).toBe("/teams/wise-men?github=retry");
      expect(fetch).not.toHaveBeenCalled();
    }
  });

  it("fails closed when GitHub configuration is incomplete", async () => {
    const config = parseConfig({ ...env, GITHUB_APP_CLIENT_SECRET: undefined });
    const unconfigured = createApp({ db: db.db, theme: loadTheme("default"), config });
    await request(unconfigured).get(LOGS).expect(503);
    await request(unconfigured).get(`${AUTH}/start?team=wise-men`).expect(503);
    await request(unconfigured).get("/api/teams/wise-men").expect(200);
    await request(unconfigured)
      .post("/api/host/session")
      .send({ passcode: env.SCOREBOARD_PASSCODE })
      .expect(403);
  });
});

describe("GitHub host authorization", () => {
  it("accepts public RSVPs and exposes their private notes only to a signed-in host", async () => {
    const origin = "https://celebration-dev-connect.github.io";
    const config = parseConfig({
      ...env,
      RSVP_ORIGIN: origin,
      RSVP_CLOSES_AT: "2099-12-12T16:00:00Z",
    });
    app = createApp({ db: db.db, theme: loadTheme("default"), config, launchpad });
    const requestId = randomUUID();
    await request(app)
      .post("/api/rsvp")
      .set("Origin", origin)
      .send({ requestId, displayName: "RSVP guest", dietary: "Test dietary note" })
      .expect(201);
    await request(app).get("/api/admin/rsvps").expect(401);
    await request(app)
      .get("/api/admin/rsvps")
      .set("x-launchpad-sync-token", SYNC_TOKEN)
      .expect(401);
    const memberSession = await signIn("logs", orgMember);
    await request(app).get("/api/admin/rsvps").set("Cookie", memberSession).expect(401);
    const hostSession = await signIn("host", owner);
    const notes = await request(app).get("/api/admin/rsvps").set("Cookie", hostSession).expect(200);
    expect(notes.body).toEqual([{ personId: requestId, dietary: "Test dietary note" }]);
  });

  it("accepts both designated owners and enforces expiry on the server", async () => {
    for (const id of [101, 202]) {
      const session = await signIn("host", { ...owner, user: { id } });
      await request(app)
        .get("/api/admin/launchpad/wise-men/logs")
        .set("Cookie", session)
        .expect(200);
      await request(app)
        .patch("/api/admin/settings")
        .set("Cookie", session)
        .set("Origin", "https://other.example")
        .send({ muted: true })
        .expect(403);
      await request(app)
        .patch("/api/admin/settings")
        .set("Cookie", session)
        .set("Origin", BASE)
        .send({ muted: true })
        .expect(200);
      const now = Date.now();
      const clock = vi.spyOn(Date, "now").mockReturnValue(now + GITHUB_SESSION_MS + 1);
      await request(app).get("/api/admin/people").set("Cookie", session).expect(401);
      clock.mockRestore();
    }
  });

  it.each([orgMember, { ...owner, role: "member" }, { ...owner, user: { id: 303 } }])(
    "refuses an ineligible host %j",
    async (member) => {
      expect(await signIn("host", member, "denied")).toBe("");
      await request(app).get("/api/admin/people").expect(401);
    },
  );

  it("limits the organizer credential to people and team sync", async () => {
    const headers = { "x-launchpad-sync-token": SYNC_TOKEN };
    await request(app).get("/api/admin/people").set(headers).expect(200);
    await request(app).get("/api/admin/teams").set(headers).expect(200);
    await request(app)
      .patch(`/api/admin/people/${personId}/github-status`)
      .set(headers)
      .send({ githubStatus: "invited" })
      .expect(204);
    await request(app)
      .patch(`/api/admin/teams/${teamId}/launchpad`)
      .set(headers)
      .send({ repoUrl: "https://github.com/Org/xmas26-wise-men" })
      .expect(204);
    await request(app).patch("/api/admin/settings").set(headers).send({ muted: true }).expect(401);
    await request(app).get("/api/admin/launchpad/wise-men/logs").set(headers).expect(401);
    await request(app)
      .get("/api/admin/people")
      .set("x-host-passcode", env.SCOREBOARD_PASSCODE)
      .expect(401);
    await request(app)
      .post("/api/host/session")
      .set(headers)
      .send({ passcode: env.SCOREBOARD_PASSCODE })
      .expect(403);
  });
});
