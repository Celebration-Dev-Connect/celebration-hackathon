"use client";
// People: add RSVPs and walk-ins, check people in at the door, track GitHub status (US2, FR-000).

import { useEffect, useState } from "react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { api, ApiError } from "@/lib/api";
import styles from "../admin.module.css";

interface Person {
  id: string;
  displayName: string;
  githubUsername?: string;
  githubStatus: "none" | "entered" | "invited" | "in-org" | "not-found";
  checkedIn: boolean;
  teamId?: string;
}

interface Rsvp {
  personId: string;
  dietary: string | null;
}

const FILTERS = [
  { id: "", label: "Everyone" },
  { id: "not-checked-in", label: "Not here yet" },
  { id: "needs-username", label: "Needs GitHub" },
  { id: "no-team", label: "No team" },
] as const;

const STATUS_LABEL: Record<Person["githubStatus"], string> = {
  none: "no GitHub",
  entered: "GitHub entered",
  invited: "invited",
  "in-org": "in org ✓",
  "not-found": "GitHub name not found",
};

export default function PeoplePage() {
  const [people, setPeople] = useState<Person[]>([]);
  const [rsvps, setRsvps] = useState<Rsvp[]>([]);
  const [rsvpError, setRsvpError] = useState(false);
  const [clearDietary, setClearDietary] = useState(false);
  const [filter, setFilter] = useState("");
  const [q, setQ] = useState("");
  const [name, setName] = useState("");
  const [github, setGithub] = useState("");
  const [error, setError] = useState<string>();

  const [reload, setReload] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams();
    if (filter) params.set("filter", filter);
    if (q.trim()) params.set("q", q.trim());
    void api<Person[]>("GET", `/api/admin/people?${params}`).then((rows) => {
      if (!cancelled) setPeople(rows);
    });
    return () => {
      cancelled = true;
    };
  }, [filter, q, reload]);

  useEffect(() => {
    let cancelled = false;
    void api<Rsvp[]>("GET", "/api/admin/rsvps").then(
      (rows) => {
        if (cancelled) return;
        setRsvps(rows);
        setRsvpError(false);
      },
      () => {
        if (cancelled) return;
        setRsvps([]);
        setRsvpError(true);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [reload]);

  async function run(action: () => Promise<unknown>) {
    setError(undefined);
    try {
      await action();
      setReload((n) => n + 1);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't save that.");
    }
  }

  async function addWalkIn(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    await run(() =>
      api("POST", "/api/admin/people", {
        displayName: name,
        githubUsername: github,
        checkedIn: true,
      }),
    );
    setName("");
    setGithub("");
  }

  const here = people.filter((p) => p.checkedIn).length;
  const rsvpByPerson = new Map(rsvps.map((rsvp) => [rsvp.personId, rsvp]));

  return (
    <div className={styles.stack}>
      <h1>People</h1>
      <form className={`${styles.card} ${styles.stack}`} onSubmit={addWalkIn}>
        <strong>Add a person (checked in now)</strong>
        <input
          className={styles.input}
          placeholder="Display name"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <input
          className={styles.input}
          placeholder="GitHub username (optional)"
          autoCapitalize="none"
          autoCorrect="off"
          value={github}
          onChange={(e) => setGithub(e.target.value)}
        />
        <button className={styles.button} disabled={!name.trim()}>
          Add and check in
        </button>
      </form>

      {error && <p className={styles.error}>{error}</p>}
      {rsvpError && <p className={styles.error}>Could not load the hackathon RSVP details.</p>}

      <input
        className={styles.input}
        placeholder="Search by name"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      <div className={`${styles.row} ${styles.wrap}`}>
        {FILTERS.map((f) => (
          <button
            key={f.id}
            className={`${styles.chip} ${filter === f.id ? styles.chipOn : ""}`}
            onClick={() => setFilter(f.id)}
          >
            {f.label}
          </button>
        ))}
      </div>
      <p className={styles.muted}>
        {people.length} shown · {here} checked in
        {rsvps.length > 0 && ` · ${rsvps.length} online RSVP(s)`}
      </p>

      <ul className={styles.list}>
        {people.map((p) => (
          <li key={p.id} className={`${styles.card} ${styles.row}`}>
            <div className={styles.grow}>
              <div>
                <strong>{p.displayName}</strong>{" "}
                {rsvpByPerson.has(p.id) && <span className={styles.muted}>· RSVP </span>}
                {p.teamId && <span className={styles.muted}>· on a team</span>}
              </div>
              {rsvpByPerson.get(p.id)?.dietary && (
                <div className={styles.dietary}>
                  Dietary restrictions: {rsvpByPerson.get(p.id)?.dietary}
                </div>
              )}
              <div
                className={
                  p.githubStatus === "none" || p.githubStatus === "not-found"
                    ? styles.flag
                    : styles.muted
                }
              >
                {p.githubUsername ? `@${p.githubUsername} · ` : ""}
                {STATUS_LABEL[p.githubStatus]}
              </div>
            </div>
            <button
              className={`${styles.button} ${p.checkedIn ? styles.secondary : ""}`}
              onClick={() =>
                void run(() =>
                  api("PATCH", `/api/admin/people/${p.id}`, { checkedIn: !p.checkedIn }),
                )
              }
            >
              {p.checkedIn ? "Here ✓" : "Check in"}
            </button>
          </li>
        ))}
      </ul>
      {rsvps.some((rsvp) => rsvp.dietary) && (
        <button
          className={`${styles.button} ${styles.secondary}`}
          onClick={() => setClearDietary(true)}
        >
          Clear dietary notes
        </button>
      )}
      <ConfirmDialog
        open={clearDietary}
        title="Clear all dietary notes?"
        body="Attendance records and check-ins will stay in People."
        confirmLabel="Clear dietary notes"
        danger
        onConfirm={() => {
          setClearDietary(false);
          void run(() => api("DELETE", "/api/admin/rsvps/dietary"));
        }}
        onCancel={() => setClearDietary(false)}
      />
    </div>
  );
}
