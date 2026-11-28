import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.ts";
import { theme } from "../src/theme.ts";

describe("starter app", () => {
  it("serves the hello page at / (the Launchpad health check)", async () => {
    const res = await request(createApp()).get("/");
    expect(res.status).toBe(200);
    expect(res.text).toContain("Your app is live!");
    expect(res.text).toContain(theme.eventName);
  });

  it("serves JSON at /api/hello", async () => {
    const res = await request(createApp()).get("/api/hello");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ message: theme.greeting });
  });
});
