"use client";
// The projector reveal (FR-023, adapted from RIZN's Reveal): build-up with a drum roll, then the
// winner. Most Points gets the champion celebration. Side prizes show the person and their team,
// with a name-shuffling draw for random-draw prizes, in the ceremony and when revealed alone.

import { useEffect, useRef, useState } from "react";
import { t, type ThemeInfo } from "@/lib/theme";
import type { CeremonyView, RevealedWinner } from "@/lib/types";
import type { ProjectorAudio } from "@/lib/projector-audio";
import { soundCue } from "@/lib/projector-audio-pack";
import { Celebration } from "./Celebration";
import { Village } from "./ProjectorScenery";
import styles from "./Reveal.module.css";

const DRAW_MS = 3200;

/** Shuffles through checked-in names, slowing down, then lands on the winner. */
function DrawName({ pool, winner, still }: { pool: string[]; winner: string; still: boolean }) {
  const [shown, setShown] = useState(still || pool.length < 2 ? winner : pool[0]!);
  const [done, setDone] = useState(still || pool.length < 2);
  useEffect(() => {
    if (done) return;
    let i = 0;
    let delay = 60;
    let timer: ReturnType<typeof setTimeout>;
    const started = Date.now();
    const tick = () => {
      if (Date.now() - started >= DRAW_MS) {
        setShown(winner);
        setDone(true);
        return;
      }
      i = (i + 1) % pool.length;
      setShown(pool[i]!);
      delay = Math.min(delay * 1.12, 380);
      timer = setTimeout(tick, delay);
    };
    timer = setTimeout(tick, delay);
    return () => clearTimeout(timer);
  }, [done, pool, winner]);
  return (
    <div className={`${styles.person} ${done ? styles.landed : styles.shuffling}`}>{shown}</div>
  );
}

function WinnerCard({
  w,
  theme,
  reducedMotion,
}: {
  w: RevealedWinner;
  theme: ThemeInfo | undefined;
  reducedMotion: boolean;
}) {
  const style = { "--team": w.team?.color ?? "var(--accent)" } as React.CSSProperties;
  return (
    <div className={styles.card} style={style}>
      <div className={styles.award}>{w.name}</div>
      {w.team && (
        <>
          <div className={styles.emoji}>{w.team.emoji}</div>
          <div className={styles.team}>{w.team.name}</div>
        </>
      )}
      {w.person && (
        <>
          {w.drawPool ? (
            <DrawName pool={w.drawPool} winner={w.person.displayName} still={reducedMotion} />
          ) : (
            <div className={`${styles.person} ${styles.landed}`}>{w.person.displayName}</div>
          )}
          {w.person.teamName && <div className={styles.sub}>{w.person.teamName}</div>}
        </>
      )}
      {!w.team && !w.person && <div className={styles.sub}>—</div>}
      {w.note && <div className={styles.note}>{w.note}</div>}
      {w.tie && (
        <div className={styles.note}>
          {t(theme, "tieNote", "Tied on points: first to reach it wins")}
        </div>
      )}
    </div>
  );
}

export function Reveal({
  ceremony,
  now,
  theme,
  reducedMotion,
  villageLights,
  audio,
}: {
  ceremony: CeremonyView;
  now: number;
  theme: ThemeInfo | undefined;
  reducedMotion: boolean;
  villageLights: boolean;
  audio: ProjectorAudio;
}) {
  const step = ceremony.step;
  const spotlight =
    !step &&
    ceremony.spotlight?.revealedAt &&
    now - Date.parse(ceremony.spotlight.revealedAt) < 20_000
      ? ceremony.spotlight
      : undefined;
  const key = step
    ? `${step.index}:${step.phase}`
    : spotlight
      ? `spot:${spotlight.categoryId}`
      : "";
  const champion = step?.phase === "revealed" && step.type === "most-points";
  const village = step && theme?.art.scene === "winter-village" && (
    <Village stage={4} still={reducedMotion} villageLights={villageLights} />
  );
  const themeRef = useRef(theme);
  useEffect(() => {
    themeRef.current = theme;
  }, [theme]);

  useEffect(() => {
    if (!key) return;
    const cue =
      key.startsWith("spot:") || key.endsWith(":buildup")
        ? "reveal"
        : champion
          ? "champion"
          : "first";
    return audio.play(soundCue(themeRef.current, cue), 1);
  }, [audio, key, champion]);

  if (!step && !spotlight) return null;

  if (step?.phase === "buildup") {
    return (
      <div className={styles.overlay}>
        {village}
        <div className={styles.buildup}>
          <div className={styles.kicker}>{t(theme, "ceremonyTitle", "Awards")}</div>
          <div className={styles.award}>{step.name}</div>
          <div className={`${styles.dots} ${reducedMotion ? styles.still : ""}`} aria-hidden>
            <span>●</span>
            <span>●</span>
            <span>●</span>
          </div>
        </div>
      </div>
    );
  }

  const winner = step ? ceremony.current : spotlight;
  return (
    <div className={`${styles.overlay} ${champion ? styles.championBg : ""}`}>
      {village}
      {champion && winner?.team && !reducedMotion && (
        <Celebration
          event={{
            id: -1,
            level: "grand",
            team: winner.team,
            label: winner.name,
            points: 0,
            order: 1,
          }}
          theme={theme}
          reducedMotion={reducedMotion}
          villageLights={villageLights}
          particlesOnly
        />
      )}
      {winner && <WinnerCard w={winner} theme={theme} reducedMotion={reducedMotion} />}
    </div>
  );
}
