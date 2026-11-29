"use client";
// The projector (US1/US2): live standings, polled every second (FR-016). Celebrations, countdowns,
// ticker, and the reveal are added by later stories.

import { Leaderboard } from "@/components/Leaderboard";
import { Ticker } from "@/components/Ticker";
import { t, useTheme } from "@/lib/theme";
import type { StateView } from "@/lib/types";
import { PROJECTOR_POLL_MS, usePoll } from "@/lib/usePoll";
import styles from "./screen.module.css";

export default function Screen() {
  const theme = useTheme();
  const { data, reconnecting } = usePoll<StateView>("/api/state", PROJECTOR_POLL_MS);

  return (
    <main className={styles.screen}>
      <header className={styles.header}>
        <h1 className={styles.title}>{theme?.appName ?? "Scoreboard"}</h1>
        <span className={styles.event}>{theme?.eventName}</span>
      </header>
      <section className={styles.board}>
        {data && (
          <Leaderboard
            teams={data.teams}
            reducedMotion={data.settings.reducedMotion}
            emptyText={t(theme, "noTeams", "Teams appear here once they are formed.")}
          />
        )}
      </section>
      {data && <Ticker items={data.ticker} />}
      {reconnecting && (
        <div className={styles.reconnecting}>{t(theme, "reconnecting", "reconnecting…")}</div>
      )}
    </main>
  );
}
