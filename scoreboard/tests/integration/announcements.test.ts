import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { settings } from "@/server/db/schema";
import { testApp } from "../helpers/app";

let ctx: Awaited<ReturnType<typeof testApp>>;

beforeEach(async () => {
  ctx = await testApp("christmas-2026");
});

afterEach(async () => {
  await ctx.close();
});

describe("projector announcements", () => {
  it("exposes themed announcement presets on /theme", async () => {
    const res = await request(ctx.app).get("/theme").expect(200);
    const ids = res.body.announcements.map((a: { id: string }) => a.id);
    expect(ids).toEqual(
      expect.arrayContaining(["lunch", "two-hours", "one-hour", "thirty-minutes"]),
    );
    expect(res.body.announcements.find((a: { id: string }) => a.id === "lunch")).toMatchObject({
      emoji: "🍕",
      title: "Huzzah the Za!",
      sound: "first",
    });
  });

  it("delivers preset announcements to the projector feed", async () => {
    await ctx.host
      .post("/api/admin/projector")
      .send({ action: "announce", presetId: "lunch" })
      .expect(204);
    await ctx.host
      .post("/api/admin/projector")
      .send({ action: "announce", presetId: "thirty-minutes" })
      .expect(204);

    const feed = await request(ctx.app).get("/api/projector/events?after=0").expect(200);
    expect(feed.body.commands).toHaveLength(2);
    expect(feed.body.commands[0]).toMatchObject({
      action: "announce",
      announcement: {
        emoji: "🍕",
        title: "Huzzah the Za!",
        sound: "first",
      },
    });
    expect(feed.body.commands[1]).toMatchObject({
      action: "announce",
      announcement: {
        emoji: "🔥",
        title: "Last 30 Minutes!",
        sound: "countdown",
      },
    });
  });

  it("supports custom announcements with sensible defaults and works after scoring closes", async () => {
    await ctx.db.update(settings).set({ scoringOpen: false });
    await ctx.host
      .post("/api/admin/projector")
      .send({ action: "announce", title: "Demo order is posted", subtitle: "Check Discord" })
      .expect(204);

    const feed = await request(ctx.app).get("/api/projector/events?after=0").expect(200);
    expect(feed.body.commands[0]).toMatchObject({
      action: "announce",
      announcement: {
        emoji: "📣",
        title: "Demo order is posted",
        subtitle: "Check Discord",
        sound: "first",
      },
    });
  });

  it("rejects unknown presets, empty titles, and unauthenticated callers", async () => {
    await request(ctx.app)
      .post("/api/admin/projector")
      .send({ action: "announce", presetId: "lunch" })
      .expect(401);
    await ctx.host
      .post("/api/admin/projector")
      .send({ action: "announce", presetId: "no-such-preset" })
      .expect(404);
    await ctx.host
      .post("/api/admin/projector")
      .send({ action: "announce", title: "   " })
      .expect(400);
  });
});
