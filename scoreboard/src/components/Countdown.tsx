"use client";
// Scoring-close countdown (FR-009): prominent in the last 10 minutes, a themed label once closed.

import { t, type ThemeInfo } from "@/lib/theme";
import { formatRemaining } from "@/lib/useServerClock";
import styles from "./Panels.module.css";

export function Countdown(props: {
  closesAt: string | null;
  scoringOpen: boolean;
  now: number;
  theme: ThemeInfo | undefined;
}) {
  const closedByTime = props.closesAt ? Date.parse(props.closesAt) <= props.now : false;
  if (!props.scoringOpen || closedByTime) {
    return (
      <div className={`${styles.panel} ${styles.closed}`}>
        {t(props.theme, "scoringClosed", "Scoring closed")}
      </div>
    );
  }
  if (!props.closesAt) return null;
  const left = Date.parse(props.closesAt) - props.now;
  const urgent = left <= 10 * 60_000;
  return (
    <div className={`${styles.panel} ${urgent ? styles.urgent : ""}`}>
      <div className={styles.panelLabel}>
        {t(props.theme, "countdownLabel", "Scoring closes in")}
      </div>
      <div className={styles.clock}>{formatRemaining(left)}</div>
    </div>
  );
}
