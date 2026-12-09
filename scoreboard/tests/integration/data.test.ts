import request from "supertest";
import { afterEach, describe, expect, it } from "vitest";
import { testApp } from "../helpers/app";

let ctxs: Awaited<ReturnType<typeof testApp>>[] = [];
afterEach(async () => {
  await Promise.all(ctxs.map((c) => c.close()));
  ctxs = [];
});

async function seeded() {
  const ctx = await testApp();
  ctxs.push(ctx);
  const teams: string[] = [];
  for (const name of ["Alpha", "Beta"]) {
    const p = await ctx.host.post("/api/admin/people").send({ displayName: name, checkedIn: true });
    const t = await ctx.host
      .post("/api/admin/teams")
      .send({ name, color: "#123456", emoji: "⭐", memberIds: [p.body.id] });
    teams.push(t.body.id);
  }
  await ctx.host
    .post("/api/admin/awards")
    .send({ teamId: teams[0], milestoneId: "first-live-url" });
  const second = await ctx.host
    .post("/api/admin/awards")
    .send({ teamId: teams[1], milestoneId: "first-live-url" });
  await ctx.host.post("/api/admin/awards").send({ teamId: teams[1], milestoneId: "first-push" });
  await ctx.host.post(`/api/admin/awards/${second.body.id}/undo`);
  await ctx.host
    .post("/api/admin/awards/bonus")
    .send({ teamId: teams[1], bonusTypeId: "helping-hand", reason: "Helped Alpha" });
  const c = await ctx.host
    .post("/api/admin/challenges")
    .send({ presetId: "dark-mode", durationMin: 20 });
  await ctx.host.post(`/api/admin/challenges/${c.body.id}/awards`).send({ teamId: teams[0] });
  await ctx.host.put("/api/admin/winners/judges-pick").send({ teamId: teams[1], note: "Great" });
  await ctx.host.patch("/api/admin/milestones/redeploy").send({ basePoints: 33 });
  return { ctx, teams };
}

const standings = async (app: Parameters<typeof request>[0]) =>
  (await request(app).get("/api/state")).body.teams.map(
    (t: { name: string; total: number; rank: number }) => [t.name, t.total, t.rank],
  );

describe("export, reset, import (FR-027–029)", () => {
  it("round-trips: export → reset → import gives identical standings", async () => {
    const { ctx } = await seeded();
    const before = await standings(ctx.app);
    expect(before).toEqual([
      ["Alpha", 98, 1],
      ["Beta", 55, 2],
    ]);
    const file = (await ctx.host.get("/api/admin/export").expect(200)).body;
    expect(file.schemaVersion).toBe(1);

    await ctx.host.post("/api/admin/reset").send({ confirm: "reset" }).expect(400);
    await ctx.host.post("/api/admin/reset").send({ confirm: "RESET" }).expect(204);
    expect(await standings(ctx.app)).toEqual([]);
    // Reset keeps the catalog (including host edits).
    const catalog = (await ctx.host.get("/api/admin/milestones")).body;
    expect(catalog).toHaveLength(23);
    expect(catalog.find((m: { id: string }) => m.id === "redeploy").basePoints).toBe(33);

    await ctx.host.post("/api/admin/import").send(file).expect(200);
    expect(await standings(ctx.app)).toEqual(before);
    // New awards still get fresh ids after the import.
    const teams = (await request(ctx.app).get("/api/state")).body.teams;
    await ctx.host
      .post("/api/admin/awards")
      .send({ teamId: teams[0].id, milestoneId: "repo-ready" })
      .expect(201);
  });

  it("moves the event to another machine (a fresh database)", async () => {
    const { ctx } = await seeded();
    await ctx.host.patch("/api/admin/settings").send({ villageLights: false }).expect(200);
    const file = (await ctx.host.get("/api/admin/export")).body;
    expect(file.settings.villageLights).toBe(false);
    const laptop = await testApp();
    ctxs.push(laptop);
    await laptop.host.post("/api/admin/import").send(file).expect(200);
    expect(await standings(laptop.app)).toEqual(await standings(ctx.app));
    const host = (await laptop.host.get("/api/admin/winners")).body;
    expect(host.categories.find((c: { id: string }) => c.id === "judges-pick").note).toBe("Great");
    const { body: restored } = await laptop.host.get("/api/admin/settings").expect(200);
    expect(restored.villageLights).toBe(false);

    delete file.settings.villageLights;
    await laptop.host.post("/api/admin/import").send(file).expect(200);
    const { body: legacy } = await laptop.host.get("/api/admin/settings").expect(200);
    expect(legacy.villageLights).toBe(false);
  });

  it("refuses another schema version and records the last export", async () => {
    const { ctx } = await seeded();
    const file = (await ctx.host.get("/api/admin/export")).body;
    await ctx.host
      .post("/api/admin/import")
      .send({ ...file, schemaVersion: 2 })
      .expect(400);
    const s = (await ctx.host.get("/api/admin/settings")).body;
    expect(s.lastExportAt).not.toBeNull();
  });
});
