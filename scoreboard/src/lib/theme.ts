"use client";
// Fetches the active theme once and applies its palette as CSS variables (FR-011).

import { useEffect, useState } from "react";

import type { ProjectorAudioManifest } from "@/server/theme/schema";
import type { SoundKey } from "./types";

export interface AnnouncementPresetInfo {
  id: string;
  emoji: string;
  title: string;
  subtitle: string;
  sound?: SoundKey;
}

export interface ThemeInfo {
  id: string;
  appName: string;
  eventName: string;
  palette: {
    background: string;
    text: string;
    accent: string;
    muted: string;
    secondary?: string;
    tertiary?: string;
  };
  fonts: { display?: string; body?: string };
  art: {
    background?: string;
    particle: "snow" | "confetti" | "stars" | "none";
    scene?: "winter-village";
  };
  sounds: Partial<Record<SoundKey, string>>;
  projectorAudio?: ProjectorAudioManifest;
  strings: Record<string, string>;
  categories: Record<string, string>;
  announcements: AnnouncementPresetInfo[];
}

let cached: Promise<ThemeInfo> | undefined;

export function useTheme(): ThemeInfo | undefined {
  const [theme, setTheme] = useState<ThemeInfo>();
  useEffect(() => {
    cached ??= fetch("/theme").then((r) => r.json() as Promise<ThemeInfo>);
    void cached.then((t) => {
      const root = document.documentElement.style;
      root.setProperty("--bg", t.palette.background);
      root.setProperty("--text", t.palette.text);
      root.setProperty("--accent", t.palette.accent);
      root.setProperty("--muted", t.palette.muted);
      if (t.palette.secondary) root.setProperty("--secondary", t.palette.secondary);
      if (t.palette.tertiary) root.setProperty("--tertiary", t.palette.tertiary);
      if (t.fonts?.display) root.setProperty("--font-display", t.fonts.display);
      if (t.fonts?.body) root.setProperty("--font-body", t.fonts.body);
      document.title = t.appName;
      if (t.art.background) root.setProperty("--bg-image", `url(/theme/${t.art.background})`);
      setTheme(t);
    });
  }, []);
  return theme;
}

/** Themed wording with a neutral fallback (FR-013). */
export function t(theme: ThemeInfo | undefined, key: string, fallback: string): string {
  return theme?.strings[key] ?? fallback;
}
