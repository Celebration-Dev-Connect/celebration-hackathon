"use client";
// Ceremony: enter winners (judged → team, side prize → person or random draw), reveal a side prize
// right away (e.g. the door prize at lunch), then step through the ceremony (US7, FR-021–023).

import { useEffect, useState } from "react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { api, ApiError } from "@/lib/api";
import { t, useTheme } from "@/lib/theme";
import type { RevealedWinner, StateView } from "@/lib/types";
import { HOST_POLL_MS, usePoll } from "@/lib/usePoll";
import styles from "../admin.module.css";

interface Category {
  id: string;
  type: "most-points" | "judged" | "side-prize";
  name: string;
  randomDraw?: boolean;
  hint?: string;
  prize?: string;
  teamId: string | null;
  personId: string | null;
  note: string | null;
  revealedAt: string | null;
  preview: RevealedWinner;
}
interface HostCeremony {
  categories: Category[];
  step: number | null;
  steps: { categoryId: string; phase: "buildup" | "revealed"; name: string }[];
}
interface Person {
  id: string;
  displayName: string;
  checkedIn: boolean;
}

function describe(step: HostCeremony["steps"][number] | undefined) {
  if (!step) return "the end";
  return `${step.name}: ${step.phase === "buildup" ? "build-up" : "reveal"}`;
}

export default function CeremonyPage() {
  const theme = useTheme();
  const { data: state } = usePoll<StateView>("/api/state", HOST_POLL_MS);
  const [data, setData] = useState<HostCeremony>();
  const [people, setPeople] = useState<Person[]>([]);
  const [message, setMessage] = useState<{ text: string; error?: boolean }>();
  const [confirmReset, setConfirmReset] = useState(false);
  const rev = state?.rev;

  useEffect(() => {
    let cancelled = false;
    void Promise.all([
      api<HostCeremony>("GET", "/api/admin/winners"),
      api<Person[]>("GET", "/api/admin/people"),
    ]).then(([c, p]) => {
      if (cancelled) return;
      setData(c);
      setPeople(p);
    });
    return () => {
      cancelled = true;
    };
  }, [rev]);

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

  const running = data?.step !== null && data?.step !== undefined;
  const checkedIn = people.filter((p) => p.checkedIn);

  return (
    <div className={styles.stack}>
      <h1>{t(theme, "ceremonyTitle", "Awards")}</h1>
      {message && <p className={message.error ? styles.error : styles.muted}>{message.text}</p>}

      <section className={`${styles.card} ${styles.stack}`}>
        <strong>Ceremony</strong>
        {data && (
          <>
            <div>
              {running
                ? `Step ${data.step! + 1} of ${data.steps.length} · on screen: ${describe(data.steps[data.step!])}`
                : `Not started · ${data.steps.length / 2} awards to reveal`}
            </div>
            <div className={styles.muted}>
              Next: {describe(running ? data.steps[data.step! + 1] : data.steps[0])}
            </div>
          </>
        )}
        <div className={`${styles.row} ${styles.wrap}`}>
          {!running ? (
            <button
              className={styles.button}
              onClick={() =>
                void run(() => api("POST", "/api/admin/ceremony", { action: "start" }))
              }
            >
              Start ceremony
            </button>
          ) : (
            <>
              <button
                className={`${styles.button} ${styles.secondary}`}
                onClick={() =>
                  void run(() => api("POST", "/api/admin/ceremony", { action: "back" }))
                }
              >
                ◀ Back
              </button>
              <button
                className={styles.button}
                style={{ flex: 1 }}
                onClick={() =>
                  void run(() => api("POST", "/api/admin/ceremony", { action: "next" }))
                }
              >
                Next ▶
              </button>
              <button
                className={`${styles.button} ${styles.danger}`}
                onClick={() => setConfirmReset(true)}
              >
                Reset
              </button>
            </>
          )}
        </div>
        {running && (
          <span className={styles.muted}>Winners are locked while the ceremony runs.</span>
        )}
      </section>

      <h2 className={styles.h2}>Winners</h2>
      <ul className={styles.list}>
        {data?.categories.map((c) => (
          <li key={c.id} className={`${styles.card} ${styles.stack}`}>
            <div className={styles.row}>
              <strong className={styles.grow}>{c.name}</strong>
              <span className={styles.muted}>
                {c.type === "most-points" ? "computed" : c.type === "judged" ? "team" : "person"}
              </span>
            </div>
            {c.hint && <div className={styles.muted}>{c.hint}</div>}
            {c.prize && <div className={styles.prize}>Prize: {c.prize}</div>}

            {c.type === "most-points" && (
              <div className={styles.muted}>
                Leader now:{" "}
                {c.preview.team ? `${c.preview.team.emoji} ${c.preview.team.name}` : "nobody yet"}
                {c.preview.tie ? " (tied: whoever reached it first leads)" : ""}
              </div>
            )}

            {c.type === "judged" && (
              <div className={`${styles.row} ${styles.wrap}`}>
                {state?.teams.map((team) => (
                  <button
                    key={team.id}
                    disabled={running}
                    aria-pressed={c.teamId === team.id}
                    className={`${styles.chip} ${c.teamId === team.id ? styles.chipOn : ""}`}
                    style={{ minHeight: 44 }}
                    onClick={() =>
                      void run(() =>
                        api("PUT", `/api/admin/winners/${c.id}`, { teamId: team.id, note: c.note }),
                      )
                    }
                  >
                    {team.emoji} {team.name}
                  </button>
                ))}
              </div>
            )}

            {c.type === "side-prize" && (
              <>
                <div className={styles.row}>
                  <select
                    className={styles.input}
                    disabled={running || !!c.revealedAt}
                    value={c.personId ?? ""}
                    onChange={(e) =>
                      void run(() =>
                        api("PUT", `/api/admin/winners/${c.id}`, {
                          personId: e.target.value || null,
                        }),
                      )
                    }
                    aria-label={`Winner of ${c.name}`}
                  >
                    <option value="">Pick a person…</option>
                    {checkedIn.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.displayName}
                      </option>
                    ))}
                  </select>
                  {c.randomDraw && (
                    <button
                      className={`${styles.button} ${styles.secondary}`}
                      disabled={running || !!c.revealedAt}
                      onClick={() =>
                        void run(
                          () => api("POST", `/api/admin/winners/${c.id}/draw`),
                          "Drawn: check the name, then reveal.",
                        )
                      }
                    >
                      🎲 Draw
                    </button>
                  )}
                </div>
                {c.revealedAt ? (
                  <div className={styles.row}>
                    <span className={styles.grow}>
                      Revealed ✓ {c.preview.person ? `(${c.preview.person.displayName})` : ""}
                    </span>
                    <button
                      className={styles.chip}
                      style={{ minHeight: 44 }}
                      onClick={() =>
                        void run(() => api("POST", `/api/admin/winners/${c.id}/unreveal`))
                      }
                    >
                      Undo reveal
                    </button>
                  </div>
                ) : (
                  <button
                    className={styles.button}
                    disabled={running || !c.personId}
                    onClick={() =>
                      void run(
                        () => api("POST", `/api/admin/winners/${c.id}/reveal`),
                        "Revealed on the projector.",
                      )
                    }
                  >
                    Reveal now on the projector
                  </button>
                )}
              </>
            )}
          </li>
        ))}
      </ul>

      <ConfirmDialog
        open={confirmReset}
        title="Reset the ceremony?"
        body="The projector goes back to the leaderboard and ceremony reveals are hidden again."
        confirmLabel="Reset"
        danger
        onConfirm={() => {
          setConfirmReset(false);
          void run(() => api("POST", "/api/admin/ceremony", { action: "reset" }));
        }}
        onCancel={() => setConfirmReset(false)}
      />
    </div>
  );
}
