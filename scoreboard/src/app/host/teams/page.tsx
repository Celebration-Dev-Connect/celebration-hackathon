"use client";
// Teams: formed from checked-in people at team formation (US2, FR-001). 1–4 members, no GitHub needed.

import { useEffect, useState } from "react";
import { api, ApiError } from "@/lib/api";
import styles from "../admin.module.css";

interface Person {
  id: string;
  displayName: string;
  githubUsername?: string;
  checkedIn: boolean;
  teamId?: string;
}
interface Team {
  id: string;
  slug: string;
  name: string;
  color: string;
  emoji: string;
  memberIds: string[];
  repoUrl?: string;
}

const COLORS = [
  "#e11d48",
  "#f97316",
  "#eab308",
  "#22c55e",
  "#14b8a6",
  "#3b82f6",
  "#8b5cf6",
  "#ec4899",
];
const EMOJI = ["⭐", "🐑", "🕯️", "🎁", "🔔", "🎄", "👑", "🐫", "🕊️", "❄️", "🚀", "💡"];

export default function TeamsPage() {
  const [people, setPeople] = useState<Person[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [reload, setReload] = useState(0);
  const [name, setName] = useState("");
  const [color, setColor] = useState(COLORS[0]!);
  const [emoji, setEmoji] = useState(EMOJI[0]!);
  const [picked, setPicked] = useState<string[]>([]);
  const [error, setError] = useState<string>();

  useEffect(() => {
    let cancelled = false;
    void Promise.all([
      api<Person[]>("GET", "/api/admin/people"),
      api<Team[]>("GET", "/api/admin/teams"),
    ]).then(([p, t]) => {
      if (cancelled) return;
      setPeople(p);
      setTeams(t);
    });
    return () => {
      cancelled = true;
    };
  }, [reload]);

  const available = people.filter((p) => p.checkedIn && !p.teamId);
  const byId = new Map(people.map((p) => [p.id, p]));

  async function run(action: () => Promise<unknown>) {
    setError(undefined);
    try {
      await action();
      setReload((n) => n + 1);
      return true;
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't save that.");
      return false;
    }
  }

  async function create(e: React.FormEvent) {
    e.preventDefault();
    const ok = await run(() =>
      api("POST", "/api/admin/teams", { name, color, emoji, memberIds: picked }),
    );
    if (ok) {
      setName("");
      setPicked([]);
    }
  }

  function toggle(id: string) {
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length < 4 ? [...p, id] : p));
  }

  async function remove(team: Team) {
    if (!window.confirm(`Delete ${team.name}? Members go back to "no team".`)) return;
    try {
      await api("DELETE", `/api/admin/teams/${team.id}`, {});
      setReload((n) => n + 1);
    } catch (err) {
      if (
        err instanceof ApiError &&
        err.status === 409 &&
        window.confirm(`${err.message} Delete anyway?`)
      ) {
        await run(() => api("DELETE", `/api/admin/teams/${team.id}`, { confirm: true }));
      } else if (err instanceof ApiError) setError(err.message);
    }
  }

  return (
    <div className={styles.stack}>
      <h1>Teams</h1>
      <form className={`${styles.card} ${styles.stack}`} onSubmit={create}>
        <strong>New team</strong>
        <input
          className={styles.input}
          placeholder="Team name"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <div className={`${styles.row} ${styles.wrap}`} role="radiogroup" aria-label="Team color">
          {COLORS.map((c) => (
            <button
              type="button"
              key={c}
              aria-label={c}
              aria-pressed={color === c}
              className={`${styles.swatch} ${color === c ? styles.swatchOn : ""}`}
              style={{ background: c }}
              onClick={() => setColor(c)}
            />
          ))}
        </div>
        <div className={`${styles.row} ${styles.wrap}`} role="radiogroup" aria-label="Team emoji">
          {EMOJI.map((e) => (
            <button
              type="button"
              key={e}
              aria-pressed={emoji === e}
              className={`${styles.chip} ${emoji === e ? styles.chipOn : ""}`}
              style={{ fontSize: "1.3rem", minWidth: 44, minHeight: 44 }}
              onClick={() => setEmoji(e)}
            >
              {e}
            </button>
          ))}
        </div>
        <div>
          <div className={styles.muted}>
            Members ({picked.length}/4) from {available.length} checked-in people without a team
          </div>
          <div className={`${styles.row} ${styles.wrap}`} style={{ marginTop: 6 }}>
            {available.map((p) => (
              <button
                type="button"
                key={p.id}
                className={`${styles.chip} ${picked.includes(p.id) ? styles.chipOn : ""}`}
                style={{ minHeight: 44 }}
                onClick={() => toggle(p.id)}
              >
                {p.displayName}
                {!p.githubUsername && " · no GitHub"}
              </button>
            ))}
          </div>
        </div>
        <button className={styles.button} disabled={!name.trim() || picked.length === 0}>
          Create team
        </button>
      </form>

      {error && <p className={styles.error}>{error}</p>}

      <h2 className={styles.h2}>{teams.length} teams</h2>
      <ul className={styles.list}>
        {teams.map((t) => (
          <li
            key={t.id}
            className={`${styles.card} ${styles.row}`}
            style={{ borderLeft: `6px solid ${t.color}` }}
          >
            <span style={{ fontSize: "1.6rem" }}>{t.emoji}</span>
            <div className={styles.grow}>
              <strong>{t.name}</strong> <span className={styles.muted}>({t.slug})</span>
              <div className={styles.muted}>
                {t.memberIds.map((id) => byId.get(id)?.displayName ?? "?").join(", ")}
              </div>
            </div>
            <button
              className={`${styles.button} ${styles.secondary}`}
              onClick={() => void remove(t)}
            >
              Delete
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
