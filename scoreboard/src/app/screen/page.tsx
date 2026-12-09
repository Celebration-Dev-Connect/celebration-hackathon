"use client";
// The projector: live standings polled every second (FR-016), celebrations (US4), the ticker, and
// (in later stories) countdowns, open firsts, challenges, and the reveal.

import { useCallback, useEffect, useLayoutEffect, useState, useSyncExternalStore } from "react";
import { CelebrationQueue } from "@/components/CelebrationQueue";
import { ChallengeCard } from "@/components/ChallengeCard";
import { Countdown } from "@/components/Countdown";
import { Leaderboard } from "@/components/Leaderboard";
import { OpenFirsts } from "@/components/OpenFirsts";
import { ProjectorScenery, villageStage } from "@/components/ProjectorScenery";
import { QrCode } from "@/components/QrCode";
import { Reveal } from "@/components/Reveal";
import { Ticker } from "@/components/Ticker";
import { t, useTheme } from "@/lib/theme";
import { ProjectorAudio } from "@/lib/projector-audio";
import {
  readTeamVoice,
  restoreTeamVoices,
  saveTeamVoices,
  type TeamVoices,
} from "@/lib/projector-audio-pack";
import type { CelebrationEvent, StateView } from "@/lib/types";
import { useServerNow } from "@/lib/useServerClock";
import { PROJECTOR_POLL_MS, usePoll } from "@/lib/usePoll";
import styles from "./screen.module.css";

const motionQuery = "(prefers-reduced-motion: reduce)";

function subscribeMotion(change: () => void) {
  const preference = matchMedia(motionQuery);
  preference.addEventListener("change", change);
  return () => preference.removeEventListener("change", change);
}

function subscribeVisibility(change: () => void) {
  document.addEventListener("visibilitychange", change);
  return () => document.removeEventListener("visibilitychange", change);
}

export default function Screen() {
  const theme = useTheme();
  const { data, reconnecting } = usePoll<StateView>("/api/state", PROJECTOR_POLL_MS);
  const [started, setStarted] = useState(false);
  const [audio] = useState(() => new ProjectorAudio());
  const [teamVoices, setTeamVoices] = useState<TeamVoices>({});
  const [loadedTheme, setLoadedTheme] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [selectedTeam, setSelectedTeam] = useState("");
  const [playing, setPlaying] = useState<CelebrationEvent>();
  const [claimedMilestone, setClaimedMilestone] = useState<number>();
  const [stage, setStage] = useState(0);
  const systemStill = useSyncExternalStore(
    subscribeMotion,
    () => matchMedia(motionQuery).matches,
    () => false,
  );
  const visible = useSyncExternalStore(
    subscribeVisibility,
    () => !document.hidden,
    () => false,
  );
  const reducedMotion = data?.settings.reducedMotion === true || systemStill;
  const villageLights = data?.settings.villageLights ?? true;
  const village = theme?.art.scene === "winter-village";
  const team = data?.teams.find((row) => row.id === selectedTeam);
  const audioThemeId = theme?.projectorAudio?.themeId;
  const now = useServerNow();
  const spotlight = data?.ceremony.spotlight?.revealedAt;
  const inCeremony = !!data?.ceremony.step || (!!spotlight && now - Date.parse(spotlight) < 20_000);
  const delivery = playing?.announcement?.challengeId;

  const trackPlayback = useCallback((event: CelebrationEvent | undefined) => {
    setPlaying(event);
    const announcement = event?.announcement;
    const next = announcement?.stuffer ? 0 : villageStage(announcement?.presetId);
    if (next) setStage((current) => Math.max(current, next));
  }, []);

  useEffect(() => {
    if (claimedMilestone === undefined) return;
    const timer = setTimeout(() => setClaimedMilestone(undefined), 1700);
    return () => clearTimeout(timer);
  }, [claimedMilestone]);

  useEffect(() => {
    const id = audioThemeId;
    if (!id) return;
    let cancelled = false;
    void restoreTeamVoices(id)
      .then((saved) => {
        if (!cancelled) setTeamVoices(saved);
      })
      .catch(() => {
        if (!cancelled) setMessage("Saved team names could not be restored in this browser.");
      })
      .finally(() => {
        if (!cancelled) setLoadedTheme(id);
      });
    return () => {
      cancelled = true;
    };
  }, [audioThemeId]);

  const muted = !started || data?.settings.muted === true;
  useLayoutEffect(() => {
    audio.setMuted(muted);
  }, [audio, muted]);

  async function importName(file: File) {
    if (!audioThemeId || !team) return;
    setBusy(true);
    try {
      const voice = await readTeamVoice(file, team.name);
      const next = { ...teamVoices, [team.id]: voice };
      setTeamVoices(next);
      const success = `Voice loaded for ${team.name}.`;
      try {
        await saveTeamVoices(audioThemeId, next);
        setMessage(success);
      } catch {
        setMessage(`${success} Browser storage is unavailable, so reload clears it.`);
      }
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
      {village && (
        <ProjectorScenery
          stage={stage}
          still={reducedMotion}
          villageLights={villageLights}
          idle={started && visible && !!data && !reconnecting && !playing && !inCeremony}
          audio={audio}
          ambient={theme.projectorAudio?.ambient}
        />
      )}
      <header className={styles.header}>
        <h1 className={styles.title}>{theme?.appName ?? "Scoreboard"}</h1>
        <span className={styles.event}>{theme?.eventName}</span>
      </header>
      <div className={styles.layout}>
        <section className={styles.board}>
          {data && (
            <Leaderboard
              teams={data.teams}
              reducedMotion={reducedMotion}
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
            {data.challenge && (
              <ChallengeCard
                challenge={data.challenge}
                now={now}
                theme={theme}
                delivering={village && !reducedMotion && data.challenge.id === delivery}
              />
            )}
            <OpenFirsts
              items={data.openFirsts}
              theme={theme}
              claimed={village && !reducedMotion ? claimedMilestone : undefined}
            />
            <QrCode label={t(theme, "scanToFollow", "Scan for live standings")} />
          </aside>
        )}
      </div>
      {data && <Ticker items={data.ticker} />}
      {data && (
        <CelebrationQueue
          theme={theme}
          reducedMotion={reducedMotion}
          villageLights={villageLights}
          audio={audio}
          teamVoices={teamVoices}
          onPlaybackChange={trackPlayback}
          onMilestoneClaim={setClaimedMilestone}
        />
      )}
      {data && (
        <Reveal
          ceremony={data.ceremony}
          now={now}
          theme={theme}
          reducedMotion={reducedMotion}
          villageLights={villageLights}
          audio={audio}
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
              disabled={!theme || (!!audioThemeId && audioThemeId !== loadedTheme) || busy}
              onClick={start}
            >
              {t(theme, "tapToStart", "Tap to start the show")}
            </button>
            {audioThemeId && loadedTheme === audioThemeId && !!data?.teams.length && (
              <details>
                <summary>Team name voices (optional)</summary>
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
                        {teamVoices[row.id]?.name === row.name ? " (voice loaded)" : ""}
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
              </details>
            )}
            {message && <p role="status">{message}</p>}
          </div>
        </section>
      )}
    </main>
  );
}
