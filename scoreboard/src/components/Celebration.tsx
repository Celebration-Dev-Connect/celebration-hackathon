"use client";
// One celebration (FR-017): full-screen for 1st (grander for big milestones), a banner for 2nd, a
// corner toast otherwise. Wording and particles come from the theme; reduced motion shows a static
// card (FR-019).

import { useMemo } from "react";
import { t, type ThemeInfo } from "@/lib/theme";
import type { CelebrationEvent } from "@/lib/types";
import { CelebrationSprite, Village, villageStage } from "./ProjectorScenery";
import styles from "./Celebration.module.css";

function Particles({ kind, count }: { kind: string; count: number }) {
  const bits = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        left: (i * 37.3) % 100,
        delay: ((i * 0.173) % 2.5).toFixed(2),
        duration: (3 + ((i * 0.41) % 3)).toFixed(2),
        size: 0.6 + ((i * 7) % 10) / 10,
        hue: (i * 47) % 360,
      })),
    [count],
  );
  if (kind === "none") return null;
  return (
    <div className={styles.particles} aria-hidden>
      {bits.map((b, i) => (
        <span
          key={i}
          className={
            kind === "snow" ? styles.snow : kind === "stars" ? styles.star : styles.confetti
          }
          style={
            {
              left: `${b.left}%`,
              animationDelay: `${b.delay}s`,
              animationDuration: `${b.duration}s`,
              "--size": b.size,
              "--hue": b.hue,
            } as React.CSSProperties
          }
        >
          {kind === "stars" ? "✦" : ""}
        </span>
      ))}
    </div>
  );
}

export function Celebration({
  event,
  theme,
  reducedMotion,
  villageLights,
  particlesOnly = false,
}: {
  event: CelebrationEvent;
  theme: ThemeInfo | undefined;
  reducedMotion: boolean;
  villageLights: boolean;
  /** Just the particle effect (the ceremony draws its own card). */
  particlesOnly?: boolean;
}) {
  if (particlesOnly) {
    return reducedMotion ? null : (
      <div className={styles.particlesLayer} aria-hidden>
        <Particles kind={theme?.art.particle ?? "confetti"} count={160} />
      </div>
    );
  }
  const motion = reducedMotion ? styles.still : "";
  const village = theme?.art.scene === "winter-village";

  if (event.level === "announcement" && event.announcement) {
    const { emoji, title, subtitle, presetId } = event.announcement;
    const stage = village ? villageStage(presetId) : 0;
    return (
      <div className={`${styles.full} ${styles.announcement} ${motion}`} role="status">
        {!reducedMotion && <Particles kind={theme?.art.particle ?? "confetti"} count={120} />}
        {stage > 0 && <Village stage={stage} still={reducedMotion} villageLights={villageLights} />}
        {village && !reducedMotion && presetId === "lunch" && <CelebrationSprite kind="pizza" />}
        <div className={styles.card}>
          <div className={styles.kicker}>{t(theme, "announcementKicker", "ANNOUNCEMENT")}</div>
          <div className={styles.emoji}>{emoji}</div>
          <div className={styles.team}>{title}</div>
          {subtitle && <div className={styles.announcementSubtitle}>{subtitle}</div>}
        </div>
      </div>
    );
  }

  const points = `${event.points >= 0 ? "+" : ""}${event.points}`;
  const style = { "--team": event.team.color } as React.CSSProperties;

  if (event.level === "toast") {
    return (
      <div className={`${styles.toast} ${motion}`} style={style} role="status">
        <span className={styles.toastEmoji}>{event.team.emoji}</span>
        <div>
          <strong>{event.team.name}</strong>
          <div>{event.label}</div>
        </div>
        <span className={styles.toastPoints}>{points}</span>
      </div>
    );
  }

  if (event.level === "banner") {
    return (
      <div className={`${styles.banner} ${motion}`} style={style} role="status">
        <span className={styles.bannerTag}>{t(theme, "second", "SECOND!")}</span>
        <span>
          {event.team.emoji} <strong>{event.team.name}</strong> · {event.label}
        </span>
        <span className={styles.bannerPoints}>{points}</span>
      </div>
    );
  }

  const grand = event.level === "grand";
  return (
    <div
      className={`${styles.full} ${grand ? styles.grand : ""} ${motion}`}
      style={style}
      role="status"
    >
      {!reducedMotion && (
        <Particles kind={theme?.art.particle ?? "confetti"} count={grand ? 140 : 80} />
      )}
      {village &&
        !reducedMotion &&
        event.firstPlace?.kind === "milestone" &&
        event.firstPlace.presetId === "first-live-url" && <CelebrationSprite kind="guidingStar" />}
      <div className={styles.card}>
        <div className={styles.kicker}>{t(theme, "first", "FIRST!")}</div>
        <div className={styles.emoji}>{event.team.emoji}</div>
        <div className={styles.team}>{event.team.name}</div>
        <div className={styles.label}>{event.label}</div>
        <div className={styles.points}>{points}</div>
      </div>
    </div>
  );
}
