"use client";
// Projector controls on the host phone (FR-019): mute, reduced motion, skip the current celebration.

import { api } from "@/lib/api";
import type { StateView } from "@/lib/types";
import styles from "../admin.module.css";

export function ProjectorControls({
  settings,
  onError,
}: {
  settings: StateView["settings"];
  onError: (message: string) => void;
}) {
  const run = (p: Promise<unknown>) =>
    void p.catch(() => onError("Couldn't reach the scoreboard."));
  return (
    <section className={`${styles.card} ${styles.stack}`}>
      <strong>Projector</strong>
      <div className={`${styles.row} ${styles.wrap}`}>
        <button
          className={`${styles.button} ${styles.secondary}`}
          onClick={() => run(api("POST", "/api/admin/projector", { action: "skip" }))}
        >
          ⏭ Skip celebration
        </button>
        <button
          aria-pressed={settings.muted}
          className={`${styles.chip} ${settings.muted ? styles.chipOn : ""}`}
          style={{ minHeight: 44 }}
          onClick={() => run(api("PATCH", "/api/admin/settings", { muted: !settings.muted }))}
        >
          {settings.muted ? "🔇 Muted" : "🔊 Sound on"}
        </button>
        <button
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
    </section>
  );
}
