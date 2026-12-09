// Loads and validates a theme pack folder at startup. An invalid theme stops the app with a message
// naming the bad field; a missing display string falls back to the neutral name (FR-013).

import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { z } from "zod";
import {
  catalogSchema,
  projectorAudioSchema,
  soundKeySchema,
  themeSchema,
  type Catalog,
  type ProjectorAudioManifest,
  type Theme,
} from "./schema";

export const THEMES_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../themes",
);

export interface LoadedTheme {
  theme: Theme;
  catalog: Catalog;
  dir: string;
  projectorAudio?: ProjectorAudioManifest;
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
  const manifestPath = path.join(dir, "projector-audio.json");
  const projectorAudio = existsSync(manifestPath)
    ? parse(projectorAudioSchema, manifestPath)
    : undefined;
  if (projectorAudio) {
    if (projectorAudio.themeId !== theme.id) {
      throw new Error(`Projector audio in ${manifestPath} is for a different theme.`);
    }
    const clips = [
      projectorAudio.effects,
      projectorAudio.announcements,
      projectorAudio.stufferIntros,
      projectorAudio.milestoneFirsts,
      projectorAudio.stufferFirsts,
      projectorAudio.ambient ?? {},
    ].flatMap((group) => Object.values(group));
    for (const clip of clips) {
      const file = statSync(path.join(dir, clip.file), { throwIfNoEntry: false });
      if (!file?.isFile() || file.size === 0 || file.size > 200_000) {
        throw new Error(`Missing or invalid projector audio clip: ${clip.file} in ${dir}`);
      }
    }
    for (const key of soundKeySchema.options) theme.sounds[key] = projectorAudio.effects[key].file;
  }
  return { theme, catalog, dir, projectorAudio };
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
