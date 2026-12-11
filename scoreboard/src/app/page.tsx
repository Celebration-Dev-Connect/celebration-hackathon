"use client";
// Attendee phone view (US9): live standings, polled every 5 s. Tap a team for what's left to earn.
// Read-only: no celebrations, no sound, never unrevealed winners (FR-020a/b).

import Link from "next/link";
import { FestiveBackdrop } from "@/components/FestiveBackdrop";
import { t, useTheme } from "@/lib/theme";
import type { StateView } from "@/lib/types";
import { PHONE_POLL_MS, usePoll } from "@/lib/usePoll";
import styles from "./attendee.module.css";

export default function Home() {
  const theme = useTheme();
  const { data, reconnecting } = usePoll<StateView>("/api/state", PHONE_POLL_MS);
  return (
    <>
      <FestiveBackdrop theme={theme} />
      <main className={styles.page}>
        <p className={styles.kicker}>{theme?.eventName}</p>
        <h1 className={styles.title}>{theme?.appName ?? "Scoreboard"}</h1>
        <p className={styles.muted}>
          {t(theme, "attendeeIntro", "Live standings. Tap your team to see what's left to earn.")}
          {reconnecting ? ` · ${t(theme, "reconnecting", "reconnecting…")}` : ""}
        </p>
        {data?.challenge && (
          <p>
            <strong>{t(theme, "challenge", "Surprise challenge")}:</strong> {data.challenge.title} (
            {data.challenge.basePoints} pts)
          </p>
        )}
        <ol className={styles.list}>
          {data?.teams.map((team) => (
            <li key={team.id}>
              <Link
                href={`/teams/${team.slug}`}
                className={styles.row}
                style={{ "--team": team.color } as React.CSSProperties}
              >
                <span className={styles.rank} data-rank={team.rank}>
                  {team.rank}
                </span>
                <span aria-hidden>{team.emoji}</span>
                <span className={styles.name}>{team.name}</span>
                <span className={styles.total}>{team.total}</span>
              </Link>
            </li>
          ))}
        </ol>
        {data && data.teams.length === 0 && (
          <p className={styles.muted}>
            {t(theme, "noTeams", "Teams appear here once they are formed.")}
          </p>
        )}
        {data && data.ceremony.revealed.length > 0 && (
          <section className={styles.section}>
            <h2>{t(theme, "ceremonyTitle", "Awards")}</h2>
            <ul className={styles.list}>
              {data.ceremony.revealed.map((w) => (
                <li key={w.categoryId} className={styles.row}>
                  <span className={styles.name}>{w.name}</span>
                  <span>
                    {w.team ? `${w.team.emoji} ${w.team.name}` : (w.person?.displayName ?? "")}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
        <p className={styles.muted} style={{ marginTop: "2rem" }}>
          Hosts: <Link href="/host">sign in</Link>
        </p>
      </main>
    </>
  );
}
