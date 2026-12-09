"use client";
// Projector controls on the host phone (FR-019): mute, reduced motion, skip, and timed
// full-screen announcements (theme presets + custom message).

import { useState } from "react";
import { api, ApiError } from "@/lib/api";
import type { AnnouncementPresetInfo, ThemeInfo } from "@/lib/theme";
import type { StateView } from "@/lib/types";
import styles from "../admin.module.css";

export function ProjectorControls({
  settings,
  theme,
  onMessage,
}: {
  settings: StateView["settings"];
  theme: ThemeInfo | undefined;
  onMessage: (message: { text: string; error?: boolean }) => void;
}) {
  const [emoji, setEmoji] = useState("");
  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [busy, setBusy] = useState(false);

  const run = (p: Promise<unknown>, okText?: string) =>
    void p
      .then(() => {
        if (okText) onMessage({ text: okText });
      })
      .catch((err) =>
        onMessage({
          text: err instanceof ApiError ? err.message : "Couldn't reach the scoreboard.",
          error: true,
        }),
      );

  async function sendPreset(preset: AnnouncementPresetInfo) {
    setBusy(true);
    try {
      await api("POST", "/api/admin/projector", { action: "announce", presetId: preset.id });
      onMessage({ text: `Announced "${preset.title}" on the projector.` });
    } catch (err) {
      onMessage({
        text: err instanceof ApiError ? err.message : "Couldn't send announcement.",
        error: true,
      });
    } finally {
      setBusy(false);
    }
  }

  async function sendCustom(e: React.FormEvent) {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) return;
    setBusy(true);
    try {
      await api("POST", "/api/admin/projector", {
        action: "announce",
        title: cleanTitle,
        subtitle: subtitle.trim() || undefined,
        emoji: emoji.trim() || undefined,
      });
      onMessage({ text: `Announced "${cleanTitle}" on the projector.` });
      setTitle("");
      setSubtitle("");
      setEmoji("");
    } catch (err) {
      onMessage({
        text: err instanceof ApiError ? err.message : "Couldn't send announcement.",
        error: true,
      });
    } finally {
      setBusy(false);
    }
  }

  const presets = theme?.announcements ?? [];

  return (
    <section className={`${styles.card} ${styles.stack}`}>
      <strong>Projector</strong>
      <div className={`${styles.row} ${styles.wrap}`}>
        <button
          type="button"
          className={`${styles.button} ${styles.secondary}`}
          onClick={() => run(api("POST", "/api/admin/projector", { action: "skip" }))}
        >
          ⏭ Skip celebration
        </button>
        <button
          type="button"
          aria-pressed={settings.muted}
          className={`${styles.chip} ${settings.muted ? styles.chipOn : ""}`}
          style={{ minHeight: 44 }}
          onClick={() => run(api("PATCH", "/api/admin/settings", { muted: !settings.muted }))}
        >
          {settings.muted ? "🔇 Muted" : "🔊 Sound on"}
        </button>
        {theme?.art.scene === "winter-village" && (
          <button
            type="button"
            aria-label="Twinkling lights"
            aria-pressed={settings.villageLights}
            className={`${styles.chip} ${settings.villageLights ? styles.chipOn : ""}`}
            style={{ minHeight: 44 }}
            onClick={() =>
              run(api("PATCH", "/api/admin/settings", { villageLights: !settings.villageLights }))
            }
          >
            Twinkling lights {settings.villageLights ? "on" : "off"}
          </button>
        )}
        <button
          type="button"
          aria-pressed={settings.reducedMotion}
          className={`${styles.chip} ${settings.reducedMotion ? styles.chipOn : ""}`}
          style={{ minHeight: 44 }}
          onClick={() =>
            run(api("PATCH", "/api/admin/settings", { reducedMotion: !settings.reducedMotion }))
          }
        >
          {settings.reducedMotion ? "Reduced motion" : "Full motion"}
        </button>
      </div>

      <div className={styles.stack}>
        <strong style={{ fontSize: "0.95rem" }}>Announcements (8 s full-screen burst)</strong>
        {presets.length > 0 && (
          <div className={`${styles.row} ${styles.wrap}`}>
            {presets.map((preset) => (
              <button
                key={preset.id}
                type="button"
                disabled={busy}
                className={`${styles.button} ${styles.secondary}`}
                title={preset.subtitle || preset.title}
                onClick={() => void sendPreset(preset)}
              >
                {preset.emoji} {preset.title}
              </button>
            ))}
          </div>
        )}
        <form className={styles.stack} onSubmit={(e) => void sendCustom(e)}>
          <div className={styles.row}>
            <input
              aria-label="Announcement emoji"
              className={styles.input}
              style={{ width: 64, flex: "none", textAlign: "center" }}
              maxLength={8}
              placeholder="📣"
              value={emoji}
              onChange={(e) => setEmoji(e.target.value)}
            />
            <input
              aria-label="Announcement title"
              className={`${styles.input} ${styles.grow}`}
              maxLength={80}
              placeholder="Custom announcement title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          <div className={styles.row}>
            <input
              aria-label="Announcement subtitle"
              className={`${styles.input} ${styles.grow}`}
              maxLength={160}
              placeholder="Optional subtitle"
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
            />
            <button type="submit" className={styles.button} disabled={busy || !title.trim()}>
              📣 Announce
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
