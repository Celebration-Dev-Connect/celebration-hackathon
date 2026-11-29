// Loads and validates a theme pack folder at startup. An invalid theme stops the app with a message
// naming the bad field; a missing display string falls back to the neutral name (FR-013).

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { z } from "zod";
import { catalogSchema, themeSchema, type Catalog, type Theme } from "./schema";

export const THEMES_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../themes",
);

export interface LoadedTheme {
  theme: Theme;
  catalog: Catalog;
  dir: string;
}

function parse<T>(schema: z.ZodType<T>, file: string): T {
  if (!existsSync(file)) throw new Error(`Theme file missing: ${file}`);
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    throw new Error(
      `Theme file isn't valid JSON: ${file} (${error instanceof Error ? error.message : error})`,
    );
  }
  const result = schema.safeParse(raw);
  if (!result.success) {
    const problems = result.error.issues
      .map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`)
      .join("; ");
    throw new Error(`Theme file is invalid: ${file}: ${problems}`);
  }
  return result.data;
}

export function loadTheme(themeId: string, themesDir = THEMES_DIR): LoadedTheme {
  const dir = path.join(themesDir, themeId);
  if (!existsSync(dir)) throw new Error(`Theme "${themeId}" not found in ${themesDir}`);
  const theme = parse(themeSchema, path.join(dir, "theme.json"));
  const catalog = parse(catalogSchema, path.join(dir, "catalog.json"));
  return { theme, catalog, dir };
}

export type DisplayKind = "string" | "category" | "milestone" | "milestoneFlavor";

/** Themed display text for a neutral id, or the neutral fallback (FR-013). */
export function display(theme: Theme, kind: DisplayKind, id: string, neutral: string): string {
  switch (kind) {
    case "string":
      return theme.strings[id] ?? neutral;
    case "category":
      return theme.categories[id] ?? neutral;
    case "milestone":
      return theme.milestones[id]?.name ?? neutral;
    case "milestoneFlavor":
      return theme.milestones[id]?.flavor ?? neutral;
  }
}
