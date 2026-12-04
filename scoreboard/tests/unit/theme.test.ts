import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { display, loadTheme, THEMES_DIR } from "@/server/theme/load";

const defaultTheme = JSON.parse(
  readFileSync(path.join(THEMES_DIR, "default", "theme.json"), "utf8"),
);
const defaultCatalog = readFileSync(path.join(THEMES_DIR, "default", "catalog.json"), "utf8");

function themeDir(theme: unknown, catalog = defaultCatalog): string {
  const root = mkdtempSync(path.join(tmpdir(), "theme-"));
  mkdirSync(path.join(root, "t"));
  writeFileSync(path.join(root, "t", "theme.json"), JSON.stringify(theme));
  writeFileSync(path.join(root, "t", "catalog.json"), catalog);
  return root;
}

describe("theme packs (contracts/theme-pack.md)", () => {
  it("loads the shipped default theme", () => {
    const { theme, catalog } = loadTheme("default");
    expect(theme.appName).toBe("Scoreboard");
    expect(catalog).toHaveLength(23);
  });

  it("falls back to the neutral name when a display string is missing (FR-013)", () => {
    const { theme } = loadTheme("default");
    expect(display(theme, "milestone", "first-live-url", "First live URL")).toBe("First live URL");
    expect(display(theme, "category", "deploy", "deploy")).toBe("Deployment");
    expect(display(theme, "string", "no-such-key", "Fallback")).toBe("Fallback");
  });

  it("names the bad field when a theme is invalid", () => {
    const root = themeDir({
      ...defaultTheme,
      palette: { ...defaultTheme.palette, accent: "blue" },
    });
    expect(() => loadTheme("t", root)).toThrow(/palette\.accent: must be a #rrggbb color/);
  });

  it("requires exactly one most-points category, last (FR-023)", () => {
    const cats = defaultTheme.awardCategories.filter(
      (c: { type: string }) => c.type !== "most-points",
    );
    expect(() => loadTheme("t", themeDir({ ...defaultTheme, awardCategories: cats }))).toThrow(
      /exactly one most-points/,
    );
  });

  it("rejects duplicate milestone ids", () => {
    const catalog = JSON.stringify([
      { id: "a", name: "A", category: "setup", basePoints: 10 },
      { id: "a", name: "A2", category: "setup", basePoints: 10 },
    ]);
    expect(() => loadTheme("t", themeDir(defaultTheme, catalog))).toThrow(/duplicate id a/);
  });

  it("explains a missing theme", () => {
    expect(() => loadTheme("nope")).toThrow(/Theme "nope" not found/);
  });

  it("loads announcement presets in both shipped themes", () => {
    const def = loadTheme("default").theme.announcements.map((a) => a.id);
    const xmas = loadTheme("christmas-2026").theme.announcements;
    expect(def).toEqual(
      expect.arrayContaining(["lunch", "two-hours", "one-hour", "thirty-minutes"]),
    );
    expect(xmas.map((a) => a.id)).toEqual(def);
    expect(xmas.find((a) => a.id === "lunch")).toMatchObject({
      emoji: "🍕",
      title: "Huzzah the Za!",
    });
  });
});
