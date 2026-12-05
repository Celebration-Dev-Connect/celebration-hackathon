"use client";
// The projector: live standings polled every second (FR-016), celebrations (US4), the ticker, and
// (in later stories) countdowns, open firsts, challenges, and the reveal.

import { useEffect, useLayoutEffect, useState } from "react";
import { CelebrationQueue } from "@/components/CelebrationQueue";
import { ChallengeCard } from "@/components/ChallengeCard";
import { Countdown } from "@/components/Countdown";
import { Leaderboard } from "@/components/Leaderboard";
import { OpenFirsts } from "@/components/OpenFirsts";
import { QrCode } from "@/components/QrCode";
import { Reveal } from "@/components/Reveal";
import { Ticker } from "@/components/Ticker";
import { t, useTheme } from "@/lib/theme";
import { ProjectorAudio } from "@/lib/projector-audio";
import {
  readAudioPack,
  readTeamVoice,
  restoreAudioPack,
  saveAudioPack,
  type AudioPack,
} from "@/lib/projector-audio-pack";
import type { StateView } from "@/lib/types";
import { useServerNow } from "@/lib/useServerClock";
import { PROJECTOR_POLL_MS, usePoll } from "@/lib/usePoll";
import styles from "./screen.module.css";

export default function Screen() {
  const theme = useTheme();
  const { data, reconnecting } = usePoll<StateView>("/api/state", PROJECTOR_POLL_MS);
  const [started, setStarted] = useState(false);
  const [audio] = useState(() => new ProjectorAudio());
  const [storedPack, setStoredPack] = useState<AudioPack>();
  const [loadedTheme, setLoadedTheme] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [selectedTeam, setSelectedTeam] = useState("");
  const team = data?.teams.find((row) => row.id === selectedTeam);
  const pack = storedPack?.manifest.themeId === theme?.id ? storedPack : undefined;
  const now = useServerNow();

  useEffect(() => {
    const id = theme?.id;
    if (!id) return;
    let cancelled = false;
    void restoreAudioPack(id)
      .then((saved) => {
        if (!cancelled) setStoredPack(saved);
      })
      .catch(() => {
        if (!cancelled) setMessage("Saved audio could not be restored in this browser.");
      })
      .finally(() => {
        if (!cancelled) setLoadedTheme(id);
      });
    return () => {
      cancelled = true;
    };
  }, [theme?.id]);

  const muted = !started || data?.settings.muted === true;
  useLayoutEffect(() => {
    audio.setMuted(muted);
  }, [audio, muted]);

  async function store(next: AudioPack, success: string) {
    setStoredPack(next);
    audio.resetCache();
    try {
      await saveAudioPack(next);
      setMessage(success);
    } catch {
      setMessage(`${success} Browser storage is unavailable, so reload clears it.`);
    }
  }

  async function importPack(files: FileList) {
    if (!theme) return;
    setBusy(true);
    try {
      const next = await readAudioPack(files, theme.id);
      await store({ ...next, teamVoices: pack?.teamVoices ?? {} }, "Audio pack loaded.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The audio pack could not be loaded.");
    } finally {
      setBusy(false);
    }
  }

  async function importName(file: File) {
    if (!pack || !team) return;
    setBusy(true);
    try {
      const voice = await readTeamVoice(file, team.name);
      await store(
        { ...pack, teamVoices: { ...pack.teamVoices, [team.id]: voice } },
        `Voice loaded for ${team.name}.`,
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The name clip could not be loaded.");
    } finally {
      setBusy(false);
    }
  }

  // Unlock the browser audio context during the same gesture as fullscreen.
  function start() {
    void audio
      .unlock()
      .then(() => setStarted(true))
      .catch(() => {
        setMessage("Audio could not start. Try again.");
      });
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
          reducedMotion={data.settings.reducedMotion}
          audio={audio}
          pack={pack}
        />
      )}
      {data && (
        <Reveal
          ceremony={data.ceremony}
          now={now}
          theme={theme}
          reducedMotion={data.settings.reducedMotion}
          audio={audio}
          pack={pack}
        />
      )}
      {reconnecting && (
        <div className={styles.reconnecting}>{t(theme, "reconnecting", "reconnecting…")}</div>
      )}
      {!started && (
        <section className={styles.setup} aria-label="Projector audio setup">
          <div className={styles.setupPanel}>
            <button
              className={styles.start}
              disabled={!theme || theme.id !== loadedTheme || busy}
              onClick={start}
            >
              {t(theme, "tapToStart", "Tap to start the show")}
            </button>
            <label>
              Audio pack folder
              <input
                type="file"
                webkitdirectory=""
                disabled={!theme || theme.id !== loadedTheme || busy}
                onChange={(event) => {
                  const files = event.currentTarget.files;
                  if (files?.length) void importPack(files);
                  event.currentTarget.value = "";
                }}
              />
            </label>
            {pack && <p>Event audio pack loaded</p>}
            {pack && !!data?.teams.length && (
              <>
                <label>
                  Team for name clip
                  <select
                    value={selectedTeam}
                    disabled={busy}
                    onChange={(event) => setSelectedTeam(event.target.value)}
                  >
                    <option value="">Select a team</option>
                    {data.teams.map((row) => (
                      <option key={row.id} value={row.id}>
                        {row.name}
                        {pack.teamVoices[row.id]?.name === row.name ? " (voice loaded)" : ""}
                      </option>
                    ))}
                  </select>
                </label>
                {team && (
                  <label>
                    Team name audio
                    <input
                      type="file"
                      accept=".wav,.mp3,.m4a"
                      disabled={busy}
                      onChange={(event) => {
                        const file = event.currentTarget.files?.[0];
                        if (file) void importName(file);
                        event.currentTarget.value = "";
                      }}
                    />
                  </label>
                )}
              </>
            )}
            {message && <p role="status">{message}</p>}
          </div>
        </section>
      )}
    </main>
  );
}
