import { describe, expect, it } from "vitest";
import {
  appSecretEnvName,
  assertSlug,
  isValidAppSecretName,
  isValidSlug,
  names,
  NamingError,
  slugFromRepo,
  slugify,
} from "../src/lib/naming.ts";

describe("team slugs", () => {
  it.each(["a", "wise-men", "team-1", "a".repeat(40)])("accepts %s", (slug) => {
    expect(isValidSlug(slug)).toBe(true);
  });

  it.each(["", "-lead", "trail-", "UPPER", "under_score", "a".repeat(41), "has space"])(
    "rejects %j",
    (slug) => {
      expect(isValidSlug(slug)).toBe(false);
    },
  );

  it("reserves test-* for the smoke test unless allowed", () => {
    expect(() => assertSlug("test-abc123")).toThrow(NamingError);
    expect(() => assertSlug("test-abc123")).toThrow(/demo-/);
    expect(assertSlug("test-abc123", { allowTest: true })).toBe("test-abc123");
    expect(assertSlug("demo-mvp")).toBe("demo-mvp");
  });

  it("slugifies team names", () => {
    expect(slugify("The Wise Men!")).toBe("the-wise-men");
    expect(slugify("  Café   Crew ")).toBe("cafe-crew");
    expect(isValidSlug(slugify("x".repeat(60)))).toBe(true);
  });
});

describe("derived names", () => {
  it("derives every resource name from prefix + slug", () => {
    expect(names("xmas26", "wise-men")).toEqual({
      repo: "xmas26-wise-men",
      service: "xmas26-wise-men",
      ecrRepo: "xmas26/wise-men",
      database: "xmas26_wise_men",
      logGroup: "/launchpad/xmas26/wise-men",
      databaseSecret: "launchpad/xmas26/wise-men/database-url",
      heldParam: "/launchpad/xmas26/wise-men/held",
      lastImageParam: "/launchpad/xmas26/wise-men/last-image",
    });
  });

  it("finds the slug in a team repo name", () => {
    expect(slugFromRepo("xmas26", "xmas26-wise-men")).toBe("wise-men");
    expect(slugFromRepo("xmas26", "celebration-hackathon")).toBeUndefined();
    expect(slugFromRepo("xmas26", "xmas26-")).toBeUndefined();
  });
});

describe("APP_* secrets", () => {
  it("accepts APP_ names and strips the prefix", () => {
    expect(isValidAppSecretName("APP_OPENAI_API_KEY")).toBe(true);
    expect(appSecretEnvName("APP_OPENAI_API_KEY")).toBe("OPENAI_API_KEY");
  });

  it.each([
    "APP_DATABASE_URL",
    "APP_PORT",
    "OPENAI_API_KEY",
    "APP_",
    "app_lower",
    `APP_${"X".repeat(61)}`,
  ])("rejects %s", (name) => {
    expect(isValidAppSecretName(name)).toBe(false);
  });
});

describe("smoke-test team names", () => {
  it("are reserved test-* slugs", async () => {
    const { testSlug } = await import("../src/commands/smoke-test.ts");
    const { isValidSlug } = await import("../src/lib/naming.ts");
    const slug = testSlug();
    expect(slug).toMatch(/^test-[a-z0-9]{6}$/);
    expect(isValidSlug(slug)).toBe(true);
  });
});
