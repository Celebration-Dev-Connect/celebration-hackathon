import request from "supertest";
import { afterEach, describe, expect, it } from "vitest";
import { bump } from "@/server/services/revision";
import { PASSCODE, testApp } from "../helpers/app";

let ctx: Awaited<ReturnType<typeof testApp>>;
afterEach(async () => {
  await ctx?.close();
});

describe("foundation (Phase 2)", () => {
  it("answers the health check", async () => {
    ctx = await testApp();
    await request(ctx.app).get("/healthz").expect(200, "ok");
  });

  it("keeps host routes behind the passcode: cookie or X-Host-Passcode", async () => {
    ctx = await testApp();
    await request(ctx.app).get("/api/admin/anything").expect(401);
    await request(ctx.app).get("/api/admin/anything").set("x-host-passcode", "wrong").expect(401);
    // Past the gate, an unknown admin route is a 404, not a 401.
    await request(ctx.app).get("/api/admin/anything").set("x-host-passcode", PASSCODE).expect(404);
    await ctx.host.get("/api/admin/anything").expect(404);
  });

  it("rate-limits passcode guesses", async () => {
    ctx = await testApp();
    const agent = request(ctx.app);
    for (let i = 0; i < 9; i++)
      await agent.post("/api/host/session").send({ passcode: "nope" }).expect(401);
    await agent.post("/api/host/session").send({ passcode: "nope" }).expect(429);
  });

  it("short-circuits the state poll until the revision moves", async () => {
    ctx = await testApp();
    const first = await request(ctx.app).get("/api/state").expect(200);
    expect(first.body.rev).toBe(0);
    expect(first.body.teams).toEqual([]);
    await request(ctx.app).get("/api/state?rev=0").expect(200, { unchanged: true, rev: 0 });
    await bump(ctx.db);
    const after = await request(ctx.app).get("/api/state?rev=0").expect(200);
    expect(after.body.rev).toBe(1);
    expect(after.body.unchanged).toBeUndefined();
  });

  it("serves the active theme", async () => {
    ctx = await testApp();
    const res = await request(ctx.app).get("/theme").expect(200);
    expect(res.body).toMatchObject({ id: "default", appName: "Scoreboard" });
  });
});
