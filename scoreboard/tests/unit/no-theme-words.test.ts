// FR-012: holiday wording lives only in theme packs. Fails if any Christmas display string (that the
// neutral default theme doesn't also use) appears anywhere in src/.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadTheme } from "@/server/theme/load";

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? files(p) : [p];
  });
}

function displayStrings(themeId: string): Set<string> {
  const { theme } = loadTheme(themeId);
  return new Set(
    [
      theme.appName,
      theme.eventName,
      ...Object.values(theme.strings),
      ...Object.values(theme.categories),
      ...Object.values(theme.milestones).flatMap((m) => [m.name, m.flavor]),
      ...theme.bonusTypes.map((b) => b.name),
      ...theme.challengePresets.flatMap((c) => [c.title, c.description]),
      ...theme.announcements.flatMap((a) => [a.title, a.subtitle]),
      ...theme.awardCategories.map((a) => a.name),
    ].filter((s): s is string => !!s),
  );
}

describe("theme separation (FR-012)", () => {
  it("keeps Christmas wording out of src/", () => {
    const neutral = displayStrings("default");
    const holiday = [...displayStrings("christmas-2026")].filter(
      (s) => s.length >= 5 && !neutral.has(s),
    );
    expect(holiday.length).toBeGreaterThan(40);
    const offenders: string[] = [];
    for (const file of files(join(__dirname, "../../src"))) {
      const text = readFileSync(file, "utf8");
      for (const phrase of holiday)
        if (text.includes(phrase)) offenders.push(`${file}: "${phrase}"`);
    }
    expect(offenders).toEqual([]);
  });

  it("uses the same milestone ids and points in both themes", () => {
    const strip = (id: string) =>
      loadTheme(id).catalog.map((m) => [m.id, m.basePoints, m.category]);
    expect(strip("christmas-2026")).toEqual(strip("default"));
  });
});
