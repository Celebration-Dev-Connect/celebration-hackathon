"use client";
// Challenges: post a surprise challenge from a theme preset (or custom) with a timer, award teams
// as they finish, and end it (US5, FR-008).

import { useEffect, useState } from "react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { api, ApiError } from "@/lib/api";
import { t, useTheme } from "@/lib/theme";
import type { StateView } from "@/lib/types";
import { HOST_POLL_MS, usePoll } from "@/lib/usePoll";
import styles from "../admin.module.css";

interface Preset {
  id: string;
  title: string;
  description: string;
  basePoints: number;
}
interface Challenge {
  id: string;
  title: string;
  description: string;
  basePoints: number;
  active: boolean;
  endsAt: string;
  doneByTeamIds: string[];
}

const DURATIONS = [10, 15, 20, 25, 30];

function remaining(endsAt: string, now: number) {
  const ms = Date.parse(endsAt) - now;
  if (ms <= 0) return "time's up";
  const m = Math.floor(ms / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  return `${m}:${String(s).padStart(2, "0")} left`;
}

export default function ChallengesPage() {
  const theme = useTheme();
  const { data: state } = usePoll<StateView>("/api/state", HOST_POLL_MS);
  const [presets, setPresets] = useState<Preset[]>([]);
  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const [presetId, setPresetId] = useState<string>("custom");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [points, setPoints] = useState(25);
  const [duration, setDuration] = useState(20);
  const [message, setMessage] = useState<{ text: string; error?: boolean }>();
  const [ending, setEnding] = useState<Challenge>();
  const [now, setNow] = useState(() => Date.now());
  const rev = state?.rev;

  useEffect(() => {
    let cancelled = false;
    void api<{ presets: Preset[]; challenges: Challenge[] }>("GET", "/api/admin/challenges").then(
      (r) => {
        if (cancelled) return;
        setPresets(r.presets);
        setChallenges(r.challenges);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [rev]);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const active = challenges.find((c) => c.active);

  async function run(action: () => Promise<unknown>, ok?: string) {
    setMessage(undefined);
    try {
      await action();
      if (ok) setMessage({ text: ok });
    } catch (err) {
      setMessage({
        text: err instanceof ApiError ? err.message : "Couldn't save that.",
        error: true,
      });
    }
  }

  function post(e: React.FormEvent) {
    e.preventDefault();
    const body =
      presetId === "custom"
        ? { title, description, basePoints: points, durationMin: duration }
        : { presetId, durationMin: duration };
    void run(
      () => api("POST", "/api/admin/challenges", body),
      "Challenge posted to the projector.",
    );
  }

  return (
    <div className={styles.stack}>
      <h1>{t(theme, "challenge", "Surprise challenge")}</h1>
      {message && <p className={message.error ? styles.error : styles.muted}>{message.text}</p>}

      {active ? (
        <section className={`${styles.card} ${styles.stack}`}>
          <div className={styles.row}>
            <strong className={styles.grow}>{active.title}</strong>
            <span className={styles.flag}>{remaining(active.endsAt, now)}</span>
          </div>
          <div className={styles.muted}>
            {active.description} · {active.basePoints} pts (1st ×1.5, 2nd ×1.25)
          </div>
          <div className={styles.list}>
            {state?.teams.map((team) => {
              const done = active.doneByTeamIds.includes(team.id);
              return (
                <button
                  key={team.id}
                  disabled={done}
                  className={`${styles.button} ${done ? styles.secondary : ""}`}
                  style={{ borderLeft: `6px solid ${team.color}`, textAlign: "left" }}
                  onClick={() =>
                    void run(
                      () =>
                        api("POST", `/api/admin/challenges/${active.id}/awards`, {
                          teamId: team.id,
                        }),
                      `${team.name} completed it.`,
                    )
                  }
                >
                  {team.emoji} {team.name} {done ? "✓ done" : "→ completed"}
                </button>
              );
            })}
          </div>
          <button className={`${styles.button} ${styles.danger}`} onClick={() => setEnding(active)}>
            End challenge
          </button>
        </section>
      ) : (
        <form className={`${styles.card} ${styles.stack}`} onSubmit={post}>
          <strong>Post a challenge</strong>
          <div className={styles.list}>
            {presets.map((p) => (
              <button
                type="button"
                key={p.id}
                aria-pressed={presetId === p.id}
                className={`${styles.card} ${presetId === p.id ? styles.chipOn : ""}`}
                style={{ textAlign: "left", border: 0, color: "inherit", minHeight: 48 }}
                onClick={() => setPresetId(p.id)}
              >
                <div className={styles.row}>
                  <strong className={styles.grow}>{p.title}</strong>
                  <span>{p.basePoints}</span>
                </div>
                <div className={styles.muted}>{p.description}</div>
              </button>
            ))}
            <button
              type="button"
              aria-pressed={presetId === "custom"}
              className={`${styles.card} ${presetId === "custom" ? styles.chipOn : ""}`}
              style={{ textAlign: "left", border: 0, color: "inherit", minHeight: 48 }}
              onClick={() => setPresetId("custom")}
            >
              <strong>Custom…</strong>
            </button>
          </div>
          {presetId === "custom" && (
            <>
              <input
                className={styles.input}
                placeholder="Title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
              <input
                className={styles.input}
                placeholder="What teams need to do"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
              <label className={styles.row}>
                <span className={styles.grow}>Points</span>
                <input
                  className={styles.input}
                  style={{ width: "6rem" }}
                  type="number"
                  min={1}
                  max={500}
                  value={points}
                  onChange={(e) => setPoints(Number(e.target.value))}
                />
              </label>
            </>
          )}
          <div className={`${styles.row} ${styles.wrap}`} aria-label="Timer">
            {DURATIONS.map((d) => (
              <button
                type="button"
                key={d}
                aria-pressed={duration === d}
                className={`${styles.chip} ${duration === d ? styles.chipOn : ""}`}
                style={{ minHeight: 44, minWidth: 52 }}
                onClick={() => setDuration(d)}
              >
                {d} min
              </button>
            ))}
          </div>
          <button
            className={styles.button}
            disabled={presetId === "custom" && (!title.trim() || points < 1)}
          >
            Post to the projector
          </button>
        </form>
      )}

      <ConfirmDialog
        open={!!ending}
        title="End this challenge?"
        body="It leaves the projector and no more teams can complete it."
        confirmLabel="End it"
        danger
        onConfirm={() => {
          const c = ending;
          setEnding(undefined);
          if (c)
            void run(() => api("POST", `/api/admin/challenges/${c.id}/end`), "Challenge ended.");
        }}
        onCancel={() => setEnding(undefined)}
      />
    </div>
  );
}
