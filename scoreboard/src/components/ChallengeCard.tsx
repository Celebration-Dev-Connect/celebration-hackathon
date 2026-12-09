"use client";
// The active surprise challenge with its countdown (FR-008); a themed "time's up" when it expires.

import { t, type ThemeInfo } from "@/lib/theme";
import type { StateView } from "@/lib/types";
import { formatRemaining } from "@/lib/useServerClock";
import { PanelSprite } from "./ProjectorScenery";
import styles from "./Panels.module.css";

export function ChallengeCard(props: {
  challenge: NonNullable<StateView["challenge"]>;
  now: number;
  theme: ThemeInfo | undefined;
  delivering?: boolean;
}) {
  const left = Date.parse(props.challenge.endsAt) - props.now;
  return (
    <div className={`${styles.panel} ${styles.challenge}`}>
      {props.delivering && <PanelSprite kind="stocking" />}
      <div className={styles.panelLabel}>{t(props.theme, "challenge", "Surprise challenge")}</div>
      <div className={styles.challengeTitle}>{props.challenge.title}</div>
      <div className={styles.challengeText}>{props.challenge.description}</div>
      <div className={styles.row}>
        <span className={styles.challengePoints}>{props.challenge.basePoints} pts</span>
        <span className={left <= 0 ? styles.timesUp : styles.clockSmall}>
          {left <= 0 ? t(props.theme, "timesUp", "Time's up!") : formatRemaining(left)}
        </span>
      </div>
    </div>
  );
}
