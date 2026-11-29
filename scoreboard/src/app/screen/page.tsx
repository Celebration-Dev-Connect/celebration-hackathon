"use client";
// The projector: live standings polled every second (FR-016), celebrations (US4), the ticker, and
// (in later stories) countdowns, open firsts, challenges, and the reveal.

import { useRef, useState } from "react";
import { CelebrationQueue, type Sounds } from "@/components/CelebrationQueue";
import { ChallengeCard } from "@/components/ChallengeCard";
import { Countdown } from "@/components/Countdown";
import { Leaderboard } from "@/components/Leaderboard";
import { OpenFirsts } from "@/components/OpenFirsts";
import { QrCode } from "@/components/QrCode";
import { Reveal } from "@/components/Reveal";
import { Ticker } from "@/components/Ticker";
import { t, useTheme } from "@/lib/theme";
import type { StateView } from "@/lib/types";
import { useServerNow } from "@/lib/useServerClock";
import { PROJECTOR_POLL_MS, usePoll } from "@/lib/usePoll";
import styles from "./screen.module.css";

export default function Screen() {
  const theme = useTheme();
  const { data, reconnecting } = usePoll<StateView>("/api/state", PROJECTOR_POLL_MS);
  const [started, setStarted] = useState(false);
  const sounds = useRef<Sounds>({});
  const now = useServerNow();

  // One click unlocks audio for the session (browsers block unprompted sound; research R5).
  function start() {
    for (const key of ["first", "second", "toast", "countdown", "reveal", "champion"] as const) {
      const src = theme?.sounds[key];
      if (!src) continue;
      const audio = new Audio(src);
      audio.preload = "auto";
      audio.muted = true;
      void audio
        .play()
        .then(() => {
          audio.pause();
          audio.muted = false;
          audio.currentTime = 0;
        })
        .catch(() => {
          audio.muted = false;
        });
      sounds.current[key] = audio;
    }
    setStarted(true);
    void document.documentElement.requestFullscreen?.().catch(() => undefined);
  }

  return (
    <main className={styles.screen}>
      <header className={styles.header}>
        <h1 className={styles.title}>{theme?.appName ?? "Scoreboard"}</h1>
        <span className={styles.event}>{theme?.eventName}</span>
      </header>
      <div className={styles.layout}>
        <section className={styles.board}>
          {data && (
            <Leaderboard
              teams={data.teams}
              reducedMotion={data.settings.reducedMotion}
              emptyText={t(theme, "noTeams", "Teams appear here once they are formed.")}
            />
          )}
        </section>
        {data && (
          <aside className={styles.side}>
            <Countdown
              closesAt={data.settings.scoringClosesAt}
              scoringOpen={data.settings.scoringOpen}
              now={now}
              theme={theme}
            />
            {data.challenge && <ChallengeCard challenge={data.challenge} now={now} theme={theme} />}
            <OpenFirsts items={data.openFirsts} theme={theme} />
            <QrCode label={t(theme, "scanToFollow", "Scan for live standings")} />
          </aside>
        )}
      </div>
      {data && <Ticker items={data.ticker} />}
      {data && (
        <CelebrationQueue
          theme={theme}
          muted={data.settings.muted || !started}
          reducedMotion={data.settings.reducedMotion}
          sounds={sounds}
        />
      )}
      {data && (
        <Reveal
          ceremony={data.ceremony}
          now={now}
          theme={theme}
          muted={data.settings.muted || !started}
          reducedMotion={data.settings.reducedMotion}
          sounds={sounds}
        />
      )}
      {reconnecting && (
        <div className={styles.reconnecting}>{t(theme, "reconnecting", "reconnecting…")}</div>
      )}
      {!started && (
        <button className={styles.start} onClick={start}>
          {t(theme, "tapToStart", "Tap to start the show")}
        </button>
      )}
    </main>
  );
}
