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

const give = (i: number, milestoneId = "first-push") =>
  ctx.host.post("/api/admin/awards").send({ teamId: teams[i], milestoneId });
const settings = (body: object) => ctx.host.patch("/api/admin/settings").send(body);

describe("scoring close (FR-010)", () => {
  it("refuses every kind of award once closed by the switch, until reopened", async () => {
    await settings({ scoringOpen: false }).expect(200);
    await give(0).expect(423);
    await ctx.host
      .post("/api/admin/awards/bonus")
      .send({ teamId: teams[0], bonusTypeId: "helping-hand", reason: "x" })
      .expect(423);
    const state = (await request(ctx.app).get("/api/state")).body;
    expect(state.settings.scoringOpen).toBe(false);
    await settings({ scoringOpen: true }).expect(200);
    await give(0).expect(201);
  });

  it("closes by time, and reopening clears a passed close time", async () => {
    await settings({ scoringClosesAt: new Date(Date.now() - 1000).toISOString() }).expect(200);
    await give(0).expect(423);
    const s = await settings({ scoringOpen: true }).expect(200);
    expect(s.body.scoringClosesAt).toBeNull();
    await give(0).expect(201);
  });

  it("keeps scoring open before a future close time", async () => {
    const at = new Date(Date.now() + 3_600_000).toISOString();
    const s = await settings({ scoringClosesAt: at }).expect(200);
    expect(Date.parse(s.body.scoringClosesAt)).toBe(Date.parse(at));
    await give(0).expect(201);
  });

  it("validates multipliers (1.0–3.0) and applies them to scoring", async () => {
    await settings({ multipliers: { first: 4, second: 1.25, rest: 1 } }).expect(400);
    await settings({ multipliers: { first: 2, second: 1.5, rest: 1 } }).expect(200);
    expect((await give(0).expect(201)).body.points).toBe(40);
    expect((await give(1).expect(201)).body.points).toBe(30);
  });
});

describe("open firsts (FR-014)", () => {
  const entry = async (id: string) =>
    (await request(ctx.app).get("/api/state")).body.openFirsts.find(
      (o: { milestoneId: string }) => o.milestoneId === id,
    );

  it("shows 1st open, then only 2nd, then drops the milestone", async () => {
    expect(await entry("first-push")).toMatchObject({ firstOpen: true });
    await give(0).expect(201);
    expect(await entry("first-push")).toMatchObject({ firstOpen: false });
    await give(1).expect(201);
    expect(await entry("first-push")).toBeUndefined();
  });
});
