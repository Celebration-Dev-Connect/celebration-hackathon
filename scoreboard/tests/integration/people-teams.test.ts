import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { PASSCODE, testApp } from "../helpers/app";

let ctx: Awaited<ReturnType<typeof testApp>>;
beforeEach(async () => {
  ctx = await testApp();
});
afterEach(async () => {
  await ctx.close();
});

const addPerson = (body: object) => ctx.host.post("/api/admin/people").send(body);

describe("people (FR-000)", () => {
  it("validates names and GitHub usernames", async () => {
    await addPerson({ displayName: "" }).expect(400);
    await addPerson({ displayName: "x".repeat(61) }).expect(400);
    await addPerson({ displayName: "Ana", githubUsername: "not valid!" }).expect(400);
    const ok = await addPerson({ displayName: "Ana", githubUsername: "@Ana-Dev" }).expect(201);
    expect(ok.body).toMatchObject({ githubUsername: "Ana-Dev", githubStatus: "entered" });
  });

  it("refuses a duplicate GitHub username (case-insensitive)", async () => {
    await addPerson({ displayName: "Ana", githubUsername: "anadev" }).expect(201);
    await addPerson({ displayName: "Ana 2", githubUsername: "AnaDev" }).expect(409);
  });

  it("adds and checks in a walk-in in one call, and filters the list", async () => {
    await addPerson({ displayName: "Walk-in Wes", checkedIn: true }).expect(201);
    await addPerson({ displayName: "Bo", githubUsername: "bo" }).expect(201);
    const needs = await ctx.host.get("/api/admin/people?filter=needs-username").expect(200);
    expect(needs.body.map((p: { displayName: string }) => p.displayName)).toEqual(["Walk-in Wes"]);
    const notIn = await ctx.host.get("/api/admin/people?filter=not-checked-in").expect(200);
    expect(notIn.body.map((p: { displayName: string }) => p.displayName)).toEqual(["Bo"]);
    const search = await ctx.host.get("/api/admin/people?q=wes").expect(200);
    expect(search.body).toHaveLength(1);
  });
});

describe("teams (FR-001)", () => {
  async function people(n: number, withGithub = true) {
    const ids: string[] = [];
    for (let i = 0; i < n; i++) {
      const res = await addPerson({
        displayName: `P${i}`,
        githubUsername: withGithub
          ? `user${i}${Math.random().toString(36).slice(2, 6)}`
          : undefined,
        checkedIn: true,
      }).expect(201);
      ids.push(res.body.id);
    }
    return ids;
  }

  it("forms a team from people, including someone with no GitHub", async () => {
    const [a] = await people(1);
    const [b] = await people(1, false);
    const res = await ctx.host
      .post("/api/admin/teams")
      .send({ name: "The Wise Men!", color: "#F6C945", emoji: "⭐", memberIds: [a, b] })
      .expect(201);
    expect(res.body).toMatchObject({ slug: "the-wise-men", color: "#f6c945" });
    const state = await request(ctx.app).get("/api/state").expect(200);
    expect(state.body.teams).toHaveLength(1);
    expect(state.body.teams[0]).toMatchObject({ name: "The Wise Men!", total: 0 });
  });

  it("enforces 1–4 members, one team per person, unique names, and no test-* slugs", async () => {
    const ids = await people(6);
    const body = (name: string, memberIds: string[]) => ({
      name,
      color: "#000000",
      emoji: "🐑",
      memberIds,
    });
    await ctx.host.post("/api/admin/teams").send(body("Empty", [])).expect(400);
    await ctx.host
      .post("/api/admin/teams")
      .send(body("Five", ids.slice(0, 5)))
      .expect(400);
    await ctx.host
      .post("/api/admin/teams")
      .send(body("Alpha", ids.slice(0, 2)))
      .expect(201);
    await ctx.host
      .post("/api/admin/teams")
      .send(body("Beta", [ids[1]!]))
      .expect(409);
    await ctx.host
      .post("/api/admin/teams")
      .send(body("Alpha", [ids[2]!]))
      .expect(409);
    await ctx.host
      .post("/api/admin/teams")
      .send(body("Test Kitchen", [ids[3]!]))
      .expect(400);
    await ctx.host
      .post("/api/admin/teams")
      .send({ ...body("Gamma", [ids[4]!]), emoji: "ab" })
      .expect(400);
  });
});

describe("launchpad-admin routes (spec 002 contract §1)", () => {
  it("lists people and teams and accepts write-backs with X-Host-Passcode", async () => {
    const p = await addPerson({
      displayName: "Ana",
      githubUsername: "ana-x",
      checkedIn: true,
    }).expect(201);
    const t = await ctx.host
      .post("/api/admin/teams")
      .send({ name: "Shepherds", color: "#336699", emoji: "🐑", memberIds: [p.body.id] })
      .expect(201);

    const machine = request(ctx.app);
    const auth = { "x-host-passcode": PASSCODE };
    const people = await machine.get("/api/admin/people").set(auth).expect(200);
    expect(people.body[0]).toEqual({
      id: p.body.id,
      displayName: "Ana",
      githubUsername: "ana-x",
      githubStatus: "entered",
      checkedIn: true,
      teamId: t.body.id,
    });
    const teams = await machine.get("/api/admin/teams").set(auth).expect(200);
    expect(teams.body[0]).toMatchObject({ slug: "shepherds", memberIds: [p.body.id] });

    await machine
      .patch(`/api/admin/people/${p.body.id}/github-status`)
      .set(auth)
      .send({ githubStatus: "invited" })
      .expect(204);
    await machine
      .patch(`/api/admin/teams/${t.body.id}/launchpad`)
      .set(auth)
      .send({ repoUrl: "https://github.com/Org/xmas26-shepherds" })
      .expect(204);
    const after = await machine.get("/api/admin/teams").set(auth).expect(200);
    expect(after.body[0].repoUrl).toBe("https://github.com/Org/xmas26-shepherds");
  });
});
