import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { testApp } from "../helpers/app";

let ctx: Awaited<ReturnType<typeof testApp>>;
let teams: string[];

beforeEach(async () => {
  ctx = await testApp();
  teams = [];
  for (const name of ["Alpha", "Beta", "Gamma"]) {
    const p = await ctx.host.post("/api/admin/people").send({ displayName: name, checkedIn: true });
    const t = await ctx.host
      .post("/api/admin/teams")
      .send({ name, color: "#123456", emoji: "⭐", memberIds: [p.body.id] });
    teams.push(t.body.id);
  }
});
afterEach(async () => {
  await ctx.close();
});

const total = async (name: string) =>
  (await request(ctx.app).get("/api/state")).body.teams.find(
    (t: { name: string }) => t.name === name,
  ).total;
const feed = async () => (await request(ctx.app).get("/api/projector/events?after=0")).body;

describe("bonuses (FR-006)", () => {
  it("need a reason, use the theme's points, and get no multiplier", async () => {
    await ctx.host
      .post("/api/admin/awards/bonus")
      .send({ teamId: teams[0], bonusTypeId: "helping-hand" })
      .expect(400);
    await ctx.host
      .post("/api/admin/awards/bonus")
      .send({ teamId: teams[0], bonusTypeId: "helping-hand", reason: "Fixed Beta's Dockerfile" })
      .expect(201);
    await ctx.host
      .post("/api/admin/awards/bonus")
      .send({ teamId: teams[1], bonusTypeId: "helping-hand", reason: "Helped Gamma" })
      .expect(201);
    expect(await total("Alpha")).toBe(25);
    expect(await total("Beta")).toBe(25);
    const state = (await request(ctx.app).get("/api/state")).body;
    expect(state.ticker[0].label).toBe("Helped another team: Helped Gamma");
  });

  it("allows negative corrections that never celebrate", async () => {
    await ctx.host
      .post("/api/admin/awards/bonus")
      .send({ teamId: teams[0], bonusTypeId: "correction", points: -15, reason: "Double-counted" })
      .expect(201);
    expect(await total("Alpha")).toBe(-15);
    expect((await feed()).events).toEqual([]);
  });

  it("refuses unknown types, zero, and out-of-range points", async () => {
    const send = (body: object) =>
      ctx.host.post("/api/admin/awards/bonus").send({ teamId: teams[0], reason: "x", ...body });
    await send({ bonusTypeId: "nope" }).expect(400);
    await send({ bonusTypeId: "helping-hand", points: 0 }).expect(400);
    await send({ bonusTypeId: "helping-hand", points: 900 }).expect(400);
  });
});

describe("surprise challenges (FR-008)", () => {
  it("score 1st/2nd with multipliers, once per team, with only one active", async () => {
    const c = await ctx.host
      .post("/api/admin/challenges")
      .send({ presetId: "dark-mode", durationMin: 20 })
      .expect(201);
    await ctx.host
      .post("/api/admin/challenges")
      .send({ presetId: "custom-404", durationMin: 20 })
      .expect(409);
    const award = (i: number) =>
      ctx.host.post(`/api/admin/challenges/${c.body.id}/awards`).send({ teamId: teams[i] });
    expect((await award(0).expect(201)).body.points).toBe(38);
    expect((await award(1).expect(201)).body.points).toBe(31);
    expect((await award(2).expect(201)).body.points).toBe(25);
    await award(0).expect(409);

    const state = (await request(ctx.app).get("/api/state")).body;
    expect(state.challenge).toMatchObject({ title: "Dark mode", basePoints: 25 });
    expect((await feed()).events.map((e: { level: string }) => e.level)).toEqual([
      "full",
      "banner",
      "toast",
    ]);

    await ctx.host.post(`/api/admin/challenges/${c.body.id}/end`).expect(200);
    expect((await request(ctx.app).get("/api/state")).body.challenge).toBeNull();
    await ctx.host
      .post(`/api/admin/challenges/${c.body.id}/awards`)
      .send({ teamId: teams[1] })
      .expect(409);
    // A new one can start once the last has ended.
    await ctx.host
      .post("/api/admin/challenges")
      .send({ title: "Custom", basePoints: 15, durationMin: 5 })
      .expect(201);
  });

  it("validates custom challenges and durations", async () => {
    await ctx.host
      .post("/api/admin/challenges")
      .send({ title: "No points", durationMin: 10 })
      .expect(400);
    await ctx.host
      .post("/api/admin/challenges")
      .send({ presetId: "dark-mode", durationMin: 2 })
      .expect(400);
    await ctx.host
      .post("/api/admin/challenges")
      .send({ presetId: "dark-mode", durationMin: 121 })
      .expect(400);
  });
});
