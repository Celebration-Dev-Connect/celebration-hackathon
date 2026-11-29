// SC-007: swapping themes changes words, never numbers.
import request from "supertest";
import { afterEach, describe, expect, it } from "vitest";
import { testApp } from "../helpers/app";

let ctxs: Awaited<ReturnType<typeof testApp>>[] = [];
afterEach(async () => {
  await Promise.all(ctxs.map((c) => c.close()));
  ctxs = [];
});

async function play(themeId: string) {
  const ctx = await testApp(themeId);
  ctxs.push(ctx);
  const teams: string[] = [];
  for (const name of ["Alpha", "Beta"]) {
    const p = await ctx.host.post("/api/admin/people").send({ displayName: name, checkedIn: true });
    const t = await ctx.host
      .post("/api/admin/teams")
      .send({ name, color: "#123456", emoji: "⭐", memberIds: [p.body.id] });
    teams.push(t.body.id);
  }
  for (const [team, milestoneId] of [
    [0, "first-live-url"],
    [1, "first-live-url"],
    [1, "first-push"],
    [0, "tests-gate-deploy"],
  ] as const) {
    await ctx.host.post("/api/admin/awards").send({ teamId: teams[team], milestoneId }).expect(201);
  }
  return (await request(ctx.app).get("/api/state").expect(200)).body;
}

describe("theme swap (SC-007)", () => {
  it("gives identical totals and ranks under both themes, with different wording", async () => {
    const neutral = await play("default");
    const xmas = await play("christmas-2026");
    const numbers = (s: { teams: { name: string; total: number; rank: number }[] }) =>
      s.teams.map((t) => [t.name, t.total, t.rank]);
    expect(numbers(xmas)).toEqual(numbers(neutral));
    expect(xmas.ticker[0].label).toBe("Gold");
    expect(neutral.ticker[0].label).toBe("Tests guard the deploy");
  });

  it("reloads the catalog from the theme but keeps host edits unless told otherwise", async () => {
    const ctx = await testApp();
    ctxs.push(ctx);
    await ctx.host.patch("/api/admin/milestones/first-push").send({ basePoints: 99 }).expect(200);
    await ctx.host.post("/api/admin/milestones/reload-from-theme").send({}).expect(400);
    const kept = await ctx.host
      .post("/api/admin/milestones/reload-from-theme")
      .send({ confirm: true })
      .expect(200);
    expect(kept.body.keptEdited).toEqual(["first-push"]);
    let list = await ctx.host.get("/api/admin/milestones").expect(200);
    expect(list.body.find((m: { id: string }) => m.id === "first-push").basePoints).toBe(99);
    await ctx.host
      .post("/api/admin/milestones/reload-from-theme")
      .send({ confirm: true, overwriteEdited: true })
      .expect(200);
    list = await ctx.host.get("/api/admin/milestones").expect(200);
    expect(list.body.find((m: { id: string }) => m.id === "first-push")).toMatchObject({
      basePoints: 20,
      edited: false,
    });
  });
});
