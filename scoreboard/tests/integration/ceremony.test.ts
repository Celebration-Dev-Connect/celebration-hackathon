import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { testApp } from "../helpers/app";

let ctx: Awaited<ReturnType<typeof testApp>>;
let teams: string[];
let people: { id: string; displayName: string }[];

beforeEach(async () => {
  ctx = await testApp();
  teams = [];
  people = [];
  for (const name of ["Alpha", "Beta"]) {
    const p = await ctx.host
      .post("/api/admin/people")
      .send({ displayName: `${name} Person`, checkedIn: true });
    people.push(p.body);
    const t = await ctx.host
      .post("/api/admin/teams")
      .send({ name, color: "#123456", emoji: "⭐", memberIds: [p.body.id] });
    teams.push(t.body.id);
  }
  // Someone not checked in: never drawn.
  await ctx.host.post("/api/admin/people").send({ displayName: "Not Here" });
  await ctx.host
    .post("/api/admin/awards")
    .send({ teamId: teams[1], milestoneId: "first-push" })
    .expect(201);
});
afterEach(async () => {
  await ctx.close();
});

const state = async () => (await request(ctx.app).get("/api/state").expect(200)).body;
const ceremony = (action: string) =>
  ctx.host.post("/api/admin/ceremony").send({ action }).expect(200);

describe("winners and the ceremony (FR-021–023)", () => {
  it("keeps winners hidden until revealed and never changes points", async () => {
    await ctx.host
      .put("/api/admin/winners/judges-pick")
      .send({ teamId: teams[0], note: "Lovely demo" })
      .expect(200);
    await ctx.host.put("/api/admin/winners/newcomer").send({ personId: people[0]!.id }).expect(200);
    const before = await state();
    expect(JSON.stringify(before)).not.toContain("Lovely demo");
    expect(before.ceremony).toEqual({ step: null, revealed: [] });
    expect(before.teams.map((t: { total: number }) => t.total)).toEqual([30, 0]);

    // Steps: newcomer (2), judges-pick (2), most-points (2).
    await ceremony("start");
    let s = await state();
    expect(s.ceremony.step).toMatchObject({
      index: 0,
      total: 6,
      categoryId: "newcomer",
      phase: "buildup",
    });
    expect(s.ceremony.current).toBeUndefined();
    await ceremony("next");
    s = await state();
    expect(s.ceremony.current).toMatchObject({
      categoryId: "newcomer",
      person: { displayName: "Alpha Person", teamName: "Alpha" },
    });
    await ceremony("next");
    await ceremony("next");
    s = await state();
    expect(s.ceremony.current).toMatchObject({
      categoryId: "judges-pick",
      team: { name: "Alpha" },
      note: "Lovely demo",
    });
    await ceremony("next");
    await ceremony("next");
    s = await state();
    expect(s.ceremony.current).toMatchObject({
      categoryId: "most-points",
      team: { name: "Beta" },
      tie: false,
    });
    expect(s.ceremony.revealed.map((r: { categoryId: string }) => r.categoryId)).toEqual([
      "newcomer",
      "judges-pick",
      "most-points",
    ]);
    expect(s.teams.map((t: { total: number }) => t.total)).toEqual([30, 0]);

    // Winners can't change mid-ceremony; reset hides everything again.
    await ctx.host.put("/api/admin/winners/judges-pick").send({ teamId: teams[1] }).expect(409);
    await ceremony("reset");
    expect((await state()).ceremony).toEqual({ step: null, revealed: [] });
  });

  it("draws only checked-in people and reveals a side prize on its own", async () => {
    const seen = new Set<string>();
    for (let i = 0; i < 12; i++) {
      const r = await ctx.host.post("/api/admin/winners/door-prize/draw").expect(200);
      seen.add(r.body.personId);
    }
    expect([...seen].every((id) => people.some((p) => p.id === id))).toBe(true);

    await ctx.host.post("/api/admin/winners/newcomer/reveal").expect(409); // no winner yet
    await ctx.host.post("/api/admin/winners/judges-pick/reveal").expect(400); // not a side prize
    await ctx.host.post("/api/admin/winners/door-prize/reveal").expect(200);
    const s = await state();
    expect(s.ceremony.spotlight).toMatchObject({ categoryId: "door-prize", type: "side-prize" });
    expect(s.ceremony.spotlight.drawPool.sort()).toEqual(["Alpha Person", "Beta Person"]);
    await ctx.host.post("/api/admin/winners/door-prize/draw").expect(409); // already revealed

    // The ceremony skips it.
    await ceremony("start");
    expect((await state()).ceremony.step).toMatchObject({ categoryId: "most-points", total: 2 });
  });

  it("refuses the wrong kind of winner", async () => {
    await ctx.host
      .put("/api/admin/winners/judges-pick")
      .send({ personId: people[0]!.id })
      .expect(400);
    await ctx.host.put("/api/admin/winners/newcomer").send({ teamId: teams[0] }).expect(400);
    await ctx.host.put("/api/admin/winners/most-points").send({ teamId: teams[0] }).expect(400);
    await ctx.host.post("/api/admin/winners/newcomer/draw").expect(400);
  });
});
