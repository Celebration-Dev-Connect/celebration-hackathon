import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { award, settings } from "@/server/db/schema";
import { testApp } from "../helpers/app";

let ctx: Awaited<ReturnType<typeof testApp>>;
let teams: string[];

beforeEach(async () => {
  ctx = await testApp();
  teams = [];
  for (const name of ["Alpha", "Beta", "Gamma"]) {
    const p = await ctx.host
      .post("/api/admin/people")
      .send({ displayName: `${name} P`, checkedIn: true })
      .expect(201);
    const t = await ctx.host
      .post("/api/admin/teams")
      .send({ name, color: "#123456", emoji: "⭐", memberIds: [p.body.id] })
      .expect(201);
    teams.push(t.body.id);
  }
});
afterEach(async () => {
  await ctx.close();
});

const give = (teamId: string, milestoneId = "first-live-url") =>
  ctx.host.post("/api/admin/awards").send({ teamId, milestoneId });

describe("awarding milestones (US1)", () => {
  it("scores 60 / 50 / 40 for a 40-point milestone through the API", async () => {
    const pts = [];
    for (const t of teams) pts.push((await give(t).expect(201)).body.points);
    expect(pts).toEqual([60, 50, 40]);
    const state = await request(ctx.app).get("/api/state").expect(200);
    expect(state.body.teams.map((t: { name: string; total: number }) => [t.name, t.total])).toEqual(
      [
        ["Alpha", 60],
        ["Beta", 50],
        ["Gamma", 40],
      ],
    );
    expect(state.body.ticker[0]).toMatchObject({ teamName: "Gamma", points: 40, order: 3 });
    expect(
      state.body.openFirsts.find(
        (o: { milestoneId: string }) => o.milestoneId === "first-live-url",
      ),
    ).toBeUndefined();
  });

  it("refuses a duplicate milestone for the same team", async () => {
    await give(teams[0]!).expect(201);
    await give(teams[0]!).expect(409);
  });

  it("recalculates after undo and the state shows it", async () => {
    const first = await give(teams[0]!).expect(201);
    await give(teams[1]!).expect(201);
    await ctx.host.post(`/api/admin/awards/${first.body.id}/undo`).expect(204);
    await ctx.host.post(`/api/admin/awards/${first.body.id}/undo`).expect(404);
    const state = await request(ctx.app).get("/api/state").expect(200);
    const beta = state.body.teams.find((t: { name: string }) => t.name === "Beta");
    expect(beta).toMatchObject({ total: 60, rank: 1 });
    // An undone milestone can be awarded again.
    await give(teams[0]!).expect(201);
  });

  it("orders same-instant awards by id", async () => {
    const at = new Date("2026-12-12T12:00:00Z");
    await ctx.db.insert(award).values([
      { teamId: teams[1]!, kind: "milestone", milestoneId: "first-push", createdAt: at },
      { teamId: teams[0]!, kind: "milestone", milestoneId: "first-push", createdAt: at },
    ]);
    const list = await ctx.host.get("/api/admin/awards").expect(200);
    const byTeam = Object.fromEntries(
      list.body.map((a: { teamName: string; order: number }) => [a.teamName, a.order]),
    );
    expect(byTeam).toEqual({ Beta: 1, Alpha: 2 });
  });

  it("refuses awards once scoring is closed", async () => {
    await ctx.db.update(settings).set({ scoringOpen: false });
    await give(teams[0]!).expect(423);
  });

  it("lists the milestone picker with open-first flags", async () => {
    await give(teams[0]!).expect(201);
    const res = await ctx.host.get("/api/admin/milestones").expect(200);
    const m = res.body.find((x: { id: string }) => x.id === "first-live-url");
    expect(m).toMatchObject({ firstOpen: false, secondOpen: true, doneByTeamIds: [teams[0]] });
  });
});
