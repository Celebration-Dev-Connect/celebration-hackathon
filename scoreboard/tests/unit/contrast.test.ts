// WCAG AA contrast for every theme's text pairs (T078): 4.5:1 for normal text.
import { describe, expect, it } from "vitest";
import { loadTheme } from "@/server/theme/load";

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r!) + 0.7152 * lin(g!) + 0.0722 * lin(b!);
}
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

describe.each(["default", "christmas-2026"])("theme %s contrast (WCAG AA)", (id) => {
  const { palette } = loadTheme(id).theme;
  it.each([
    ["text on background", palette.text, palette.background],
    ["muted on background", palette.muted, palette.background],
    ["accent on background", palette.accent, palette.background],
    ["button text (background) on accent", palette.background, palette.accent],
  ])("%s ≥ 4.5:1", (_name, fg, bg) => {
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });
});
