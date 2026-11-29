"use client";
// The projector leaderboard (FR-014). Sized for the back row: names and totals ≥ 5% of the screen
// height (SC-005); long names are shortened with an ellipsis (full names are in host admin).

import type { TeamView } from "@/lib/types";
import styles from "./Leaderboard.module.css";

export function Leaderboard({ teams }: { teams: TeamView[] }) {
  if (teams.length === 0) {
    return <p className={styles.empty}>Teams appear here once they&apos;re formed.</p>;
  }
  return (
    <ol className={styles.board}>
      {teams.map((t) => (
        <li key={t.id} className={styles.row} style={{ "--team": t.color } as React.CSSProperties}>
          <span className={styles.rank}>{t.rank}</span>
          <span className={styles.emoji} aria-hidden>
            {t.emoji}
          </span>
          <span className={styles.name} title={t.name}>
            {t.name}
          </span>
          <span className={styles.completed}>{t.completed} ✓</span>
          <span className={styles.total}>{t.total}</span>
        </li>
      ))}
    </ol>
  );
}
