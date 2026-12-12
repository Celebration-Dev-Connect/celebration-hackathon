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
  it("updates village lights for projectors polling the current settings revision", async () => {
    const { body: before } = await request(ctx.app).get("/api/state").expect(200);
    expect(before.settings.villageLights).toBe(true);
    await request(ctx.app).patch("/api/admin/settings").send({ villageLights: false }).expect(401);
    const { body: saved } = await ctx.host
      .patch("/api/admin/settings")
      .send({ villageLights: false })
      .expect(200);
    expect(saved.villageLights).toBe(false);
    const { body: after } = await request(ctx.app).get(`/api/state?rev=${before.rev}`).expect(200);
    expect(after.rev).toBeGreaterThan(before.rev);
    expect(after.settings).toMatchObject({ villageLights: false, muted: before.settings.muted });
  });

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

  it("serves voice and effect files from the Christmas theme", async () => {
    const { body } = await request(ctx.app).get("/theme").expect(200);
    const audio = body.projectorAudio;
    expect(body.art.scene).toBe("winter-village");
    expect(audio.themeId).toBe("christmas-2026");
    expect(Object.keys(audio.announcements)).toHaveLength(6);
    expect(Object.keys(audio.stufferIntros)).toHaveLength(6);
    expect(Object.keys(audio.milestoneFirsts)).toHaveLength(22);
    expect(Object.keys(audio.stufferFirsts)).toHaveLength(6);
    expect(audio.announcements.lunch).toMatchObject({ label: "Huzzah the Za!", seconds: 7.095 });
    expect(body.sounds.champion).toBe(`/theme/${audio.effects.champion.file}`);
    await request(ctx.app)
      .get(`/theme/${audio.announcements.lunch.file}`)
      .expect("Content-Type", /audio\//)
      .expect(200);
    await request(ctx.app)
      .get(body.sounds.champion)
      .expect("Content-Type", /audio\//)
      .expect(200);
    await request(ctx.app).get("/theme/assets/champion.wav").expect(404);
    const { flock, straggler, camels, star, sleigh } = audio.ambient!;
    for (const clip of [flock, straggler, camels, star, sleigh]) {
      expect(clip).toBeDefined();
      const { file } = clip!;
      await request(ctx.app)
        .get(`/theme/${file}`)
        .expect("Content-Type", /audio\//)
        .expect(200);
    }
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
        presetId: "lunch",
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

  it("identifies preset launches and first-place results without assigning voices to custom challenges", async () => {
    const member = await ctx.host
      .post("/api/admin/people")
      .send({ displayName: "Elf", checkedIn: true })
      .expect(201);
    const team = await ctx.host
      .post("/api/admin/teams")
      .send({ name: "The Elves", color: "#123456", emoji: "⭐", memberIds: [member.body.id] })
      .expect(201);
    const preset = await ctx.host
      .post("/api/admin/challenges")
      .send({ presetId: "no-room", durationMin: 5 })
      .expect(201);
    await ctx.host
      .post(`/api/admin/challenges/${preset.body.id}/awards`)
      .send({ teamId: team.body.id })
      .expect(201);
    await ctx.host.post(`/api/admin/challenges/${preset.body.id}/end`).expect(200);
    const custom = await ctx.host
      .post("/api/admin/challenges")
      .send({ title: "Host challenge", durationMin: 5, basePoints: 10 })
      .expect(201);
    await ctx.host
      .post(`/api/admin/challenges/${custom.body.id}/awards`)
      .send({ teamId: team.body.id })
      .expect(201);
    await ctx.host
      .post("/api/admin/awards")
      .send({ teamId: team.body.id, milestoneId: "first-push" })
      .expect(201);

    const { body } = await request(ctx.app).get("/api/projector/events?after=0").expect(200);
    expect(body.commands[0].announcement).toMatchObject({
      presetId: "no-room",
      stuffer: true,
      challengeId: preset.body.id,
      title: "No Room at the Inn",
    });
    expect(body.commands[1].announcement).toMatchObject({
      stuffer: true,
      challengeId: custom.body.id,
      title: "Host challenge",
    });
    expect(body.commands[1].announcement).not.toHaveProperty("presetId");
    expect(body.events[0]).toMatchObject({
      team: { id: team.body.id },
      firstPlace: { kind: "stuffer", presetId: "no-room" },
    });
    expect(body.events[1].firstPlace).toEqual({ kind: "stuffer" });
    expect(body.events[2].firstPlace).toEqual({ kind: "milestone", presetId: "first-push" });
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
