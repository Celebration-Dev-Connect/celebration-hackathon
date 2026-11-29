"use client";
// Score: team → milestone → Award, three taps (US1, SC-001). Recent awards below with Undo.

import { useEffect, useMemo, useState } from "react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { api, ApiError } from "@/lib/api";
import { t, useTheme } from "@/lib/theme";
import type { StateView } from "@/lib/types";
import { useServerNow } from "@/lib/useServerClock";
import { HOST_POLL_MS, usePoll } from "@/lib/usePoll";
import styles from "../admin.module.css";
import { BonusPanel } from "./BonusPanel";
import { ProjectorControls } from "./ProjectorControls";
import { ScoringClose } from "./ScoringClose";

interface Milestone {
  id: string;
  label: string;
  categoryId: string;
  categoryLabel: string;
  basePoints: number;
  hint: string | null;
  visible: boolean;
  firstOpen: boolean;
  secondOpen: boolean;
  doneByTeamIds: string[];
}
interface AwardRow {
  id: number;
  teamName: string;
  label: string;
  points: number;
  order: number | null;
  undone: boolean;
  createdAt: string;
}

export default function ScorePage() {
  const theme = useTheme();
  const now = useServerNow(5000);
  const { data: state } = usePoll<StateView>("/api/state", HOST_POLL_MS);
  const [milestones, setMilestones] = useState<Milestone[]>([]);
  const [awards, setAwards] = useState<AwardRow[]>([]);
  const [teamId, setTeamId] = useState<string>();
  const [milestoneId, setMilestoneId] = useState<string>();
  const [message, setMessage] = useState<{ text: string; error?: boolean }>();
  const [undoing, setUndoing] = useState<AwardRow>();
  const rev = state?.rev;

  useEffect(() => {
    let cancelled = false;
    void Promise.all([
      api<Milestone[]>("GET", "/api/admin/milestones"),
      api<AwardRow[]>("GET", "/api/admin/awards"),
    ]).then(([m, a]) => {
      if (cancelled) return;
      setMilestones(m);
      setAwards(a.slice(0, 15));
    });
    return () => {
      cancelled = true;
    };
  }, [rev]);

  const groups = useMemo(() => {
    const map = new Map<string, Milestone[]>();
    for (const m of milestones.filter((x) => x.visible)) {
      map.set(m.categoryLabel, [...(map.get(m.categoryLabel) ?? []), m]);
    }
    return [...map];
  }, [milestones]);

  async function giveAward() {
    if (!teamId || !milestoneId) return;
    try {
      const r = await api<{ points: number; order: number }>("POST", "/api/admin/awards", {
        teamId,
        milestoneId,
      });
      const team = state?.teams.find((t) => t.id === teamId)?.name;
      const ord = r.order === 1 ? " — FIRST!" : r.order === 2 ? " — second!" : "";
      setMessage({ text: `${team} +${r.points}${ord}` });
      setMilestoneId(undefined);
    } catch (err) {
      setMessage({
        text: err instanceof ApiError ? err.message : "Couldn't award that.",
        error: true,
      });
    }
  }

  async function replay(a: AwardRow) {
    try {
      await api("POST", "/api/admin/projector", { action: "replay", awardId: a.id });
      setMessage({ text: `Replaying ${a.label} for ${a.teamName}.` });
    } catch (err) {
      setMessage({
        text: err instanceof ApiError ? err.message : "Couldn't replay that.",
        error: true,
      });
    }
  }

  async function confirmUndo() {
    const a = undoing;
    setUndoing(undefined);
    if (!a) return;
    try {
      await api("POST", `/api/admin/awards/${a.id}/undo`);
      setMessage({ text: `Undid ${a.label} for ${a.teamName}.` });
    } catch (err) {
      setMessage({
        text: err instanceof ApiError ? err.message : "Couldn't undo that.",
        error: true,
      });
    }
  }

  const closed = state && !state.settings.scoringOpen;

  return (
    <div className={styles.stack}>
      <h1>Score</h1>
      {closed && <p className={styles.flag}>Scoring is closed.</p>}

      <div className={`${styles.row} ${styles.wrap}`} role="radiogroup" aria-label="Team">
        {state?.teams.map((t) => (
          <button
            key={t.id}
            aria-pressed={teamId === t.id}
            className={`${styles.chip} ${teamId === t.id ? styles.chipOn : ""}`}
            style={{ minHeight: 48, fontSize: "1rem", borderLeft: `5px solid ${t.color}` }}
            onClick={() => setTeamId(t.id)}
          >
            {t.emoji} {t.name} · {t.total}
          </button>
        ))}
        {state?.teams.length === 0 && <p className={styles.muted}>Form teams first.</p>}
      </div>

      {teamId && (
        <div className={styles.stack}>
          {groups.map(([category, list]) => (
            <section key={category}>
              <h2 className={styles.h2}>{category}</h2>
              <div className={styles.list}>
                {list.map((m) => {
                  const done = m.doneByTeamIds.includes(teamId);
                  const picked = milestoneId === m.id;
                  return (
                    <button
                      key={m.id}
                      disabled={done}
                      aria-pressed={picked}
                      className={`${styles.card} ${picked ? styles.chipOn : ""}`}
                      style={{
                        textAlign: "left",
                        border: 0,
                        color: "inherit",
                        opacity: done ? 0.4 : 1,
                        minHeight: 48,
                      }}
                      onClick={() => setMilestoneId(m.id)}
                    >
                      <div className={styles.row}>
                        <strong className={styles.grow}>{m.label}</strong>
                        <span>{m.basePoints}</span>
                      </div>
                      <div className={styles.muted}>
                        {done
                          ? "already done"
                          : m.firstOpen
                            ? "1st still open ×1.5"
                            : m.secondOpen
                              ? "2nd still open ×1.25"
                              : ""}
                        {m.hint && !done ? ` · ${m.hint}` : ""}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      <div style={{ position: "sticky", bottom: "4.5rem", display: "grid", gap: 6 }}>
        {message && <p className={message.error ? styles.error : styles.muted}>{message.text}</p>}
        <button
          className={styles.button}
          disabled={!teamId || !milestoneId || closed}
          onClick={() => void giveAward()}
        >
          Award
        </button>
      </div>

      <BonusPanel
        teamId={teamId}
        title={`${t(theme, "bonusTitle", "Bonus points")} (no multiplier)`}
        onDone={setMessage}
      />

      {state && <ScoringClose settings={state.settings} now={now} onMessage={setMessage} />}

      {state && (
        <ProjectorControls
          settings={state.settings}
          onError={(text) => setMessage({ text, error: true })}
        />
      )}

      <h2 className={styles.h2}>Recent awards</h2>
      <ul className={styles.list}>
        {awards.map((a) => (
          <li
            key={a.id}
            className={`${styles.card} ${styles.row}`}
            style={{ opacity: a.undone ? 0.45 : 1 }}
          >
            <div className={styles.grow}>
              <strong>{a.teamName}</strong> · {a.label}
              <div className={styles.muted}>
                {a.undone ? "undone" : `+${a.points}${a.order ? ` (#${a.order})` : ""}`}
              </div>
            </div>
            {!a.undone && (
              <button
                className={styles.chip}
                style={{ minHeight: 44, minWidth: 44 }}
                aria-label={`Replay ${a.label} for ${a.teamName}`}
                onClick={() => void replay(a)}
              >
                ↻
              </button>
            )}
            {!a.undone && (
              <button
                className={`${styles.button} ${styles.secondary}`}
                onClick={() => setUndoing(a)}
              >
                Undo
              </button>
            )}
          </li>
        ))}
      </ul>

      <ConfirmDialog
        open={!!undoing}
        title="Undo this award?"
        body={
          undoing
            ? `${undoing.teamName}: ${undoing.label}. Points for later teams are recalculated.`
            : undefined
        }
        confirmLabel="Undo"
        danger
        onConfirm={() => void confirmUndo()}
        onCancel={() => setUndoing(undefined)}
      />
    </div>
  );
}
