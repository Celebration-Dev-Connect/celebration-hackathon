import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { testApp } from "../helpers/app";

let ctx: Awaited<ReturnType<typeof testApp>>;
beforeEach(async () => {
  ctx = await testApp();
  const p = await ctx.host
    .post("/api/admin/people")
    .send({ displayName: "Ana", githubUsername: "ana-secret-handle", checkedIn: true });
  const t = await ctx.host
    .post("/api/admin/teams")
    .send({ name: "Wise Men", color: "#123456", emoji: "⭐", memberIds: [p.body.id] });
  await ctx.host.post("/api/admin/awards").send({ teamId: t.body.id, milestoneId: "first-push" });
});
afterEach(async () => {
  await ctx.close();
});

describe("attendee team view (US9)", () => {
  it("shows members' names, done and to-do milestones with open markers, and no private details", async () => {
    const res = await request(ctx.app).get("/api/teams/wise-men").expect(200);
    expect(res.body).toMatchObject({
      name: "Wise Men",
      total: 30,
      rank: 1,
      members: ["Ana"],
      app: null,
    });
    const firstPush = res.body.milestones.find((m: { id: string }) => m.id === "first-push");
    expect(firstPush).toMatchObject({ done: true, points: 30, open: "2nd" });
    const live = res.body.milestones.find((m: { id: string }) => m.id === "first-live-url");
    expect(live).toMatchObject({ done: false, open: "1st" });
    expect(JSON.stringify(res.body)).not.toContain("ana-secret-handle");
  });

  it("404s unknown teams and closes attendee logs in offline mode", async () => {
    await request(ctx.app).get("/api/teams/nope").expect(404);
    const logs = await request(ctx.app).get("/api/teams/wise-men/logs").expect(503);
    expect(logs.body.error).toMatch(/GitHub sign-in for team logs is unavailable/);
  });
});
