import { randomUUID } from "node:crypto";
import request from "supertest";
import { describe, expect, test } from "vitest";
import { testApp } from "../helpers/app";

const origin = "https://celebration-dev-connect.github.io";

describe("scoreboard registration", () => {
  test("adds a person awaiting check-in and keeps dietary notes private", async () => {
    const { app, host, close } = await testApp("default", {
      RSVP_ORIGIN: origin,
      RSVP_CLOSES_AT: "2099-12-12T17:00:00Z",
    });
    const guest = request(app);
    const body = {
      requestId: randomUUID(),
      displayName: "Example guest",
      dietary: "Private example",
    };
    try {
      await guest
        .options("/api/rsvp")
        .set("Origin", origin)
        .expect("Access-Control-Allow-Origin", origin)
        .expect(204);
      await guest.post("/api/rsvp").set("Origin", "https://other.example").send(body).expect(403);
      for (const _attempt of [1, 2]) {
        await guest.post("/api/rsvp").set("Origin", origin).send(body).expect(201);
      }
      const people = await host.get("/api/admin/people?filter=not-checked-in").expect(200);
      expect(people.body).toEqual([
        expect.objectContaining({
          id: body.requestId,
          displayName: body.displayName,
          checkedIn: false,
        }),
      ]);
      expect(people.text).not.toContain(body.dietary);

      await guest.get("/api/admin/rsvps").expect(401);
      await guest.delete("/api/admin/rsvps/dietary").expect(401);
      const rsvps = await host
        .get("/api/admin/rsvps")
        .expect("Cache-Control", "private, no-store")
        .expect(200);
      expect(rsvps.body).toEqual([{ personId: body.requestId, dietary: body.dietary }]);
      const exported = await host.get("/api/admin/export").expect(200);
      expect(exported.text).not.toContain(body.dietary);

      await host.patch(`/api/admin/people/${body.requestId}`).send({ checkedIn: true }).expect(200);
      await host.delete("/api/admin/rsvps/dietary").expect(204);
      const cleared = await host.get("/api/admin/rsvps").expect(200);
      expect(cleared.body).toEqual([{ personId: body.requestId, dietary: null }]);
      const checkedIn = await host.get("/api/admin/people").expect(200);
      expect(checkedIn.body[0].checkedIn).toBe(true);
    } finally {
      await close();
    }
  });

  test("disables public signup unless explicitly configured", async () => {
    const { app, close } = await testApp();
    try {
      await request(app)
        .post("/api/rsvp")
        .set("Origin", origin)
        .send({ requestId: randomUUID(), displayName: "Example guest" })
        .expect(503);
    } finally {
      await close();
    }
  });
});
