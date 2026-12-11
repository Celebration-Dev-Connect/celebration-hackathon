"use client";
// One team on an attendee's phone (US9): done and to-do milestones (with open 1st/2nd), the app
// link and status, and logs for signed-in organization members.

import Link from "next/link";
import { use, useCallback, useEffect, useRef, useState } from "react";
import { FestiveBackdrop } from "@/components/FestiveBackdrop";
import { t, useTheme } from "@/lib/theme";
import { PHONE_POLL_MS, usePoll } from "@/lib/usePoll";
import styles from "../../attendee.module.css";

interface TeamDetail {
  rev?: number;
  name: string;
  slug: string;
  color: string;
  emoji: string;
  total: number;
  rank: number;
  appUrl: string | null;
  members: string[];
  app: { status: string; lastDeployAt: string | null } | null;
  milestones: {
    id: string;
    label: string;
    categoryLabel: string;
    basePoints: number;
    hint: string;
    done: boolean;
    points: number | null;
    open: "1st" | "2nd" | null;
  }[];
}

const STATUS: Record<string, string> = {
  up: "✓ up",
  starting: "… starting",
  down: "✗ down",
  offline: "paused by the hosts",
  "not deployed": "not deployed yet",
};

export default function TeamPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const theme = useTheme();
  const { data } = usePoll<TeamDetail>(`/api/teams/${slug}`, PHONE_POLL_MS);
  const [logs, setLogs] = useState<string>();
  const [showLogs, setShowLogs] = useState(false);
  const [logNotice, setLogNotice] = useState<string>();
  const [signInRequired, setSignInRequired] = useState(false);
  const pendingLogs = useRef<AbortController>(null);

  const loadLogs = useCallback(async () => {
    pendingLogs.current?.abort();
    const controller = new AbortController();
    pendingLogs.current = controller;
    try {
      const response = await fetch(`/api/teams/${slug}/logs?lines=200`, {
        cache: "no-store",
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      if (response.status === 401) {
        setLogs(undefined);
        setShowLogs(false);
        setSignInRequired(true);
        setLogNotice("Sign in as an active DevConnect member to view logs.");
        return;
      }
      const body = await response.text();
      if (controller.signal.aborted) return;
      setLogs(response.ok ? body || "No log entries yet." : undefined);
      if (response.ok) {
        setLogNotice(undefined);
      } else {
        setShowLogs(false);
        setLogNotice(response.status === 404 ? "No logs yet." : "Logs are unavailable right now.");
      }
    } catch {
      if (!controller.signal.aborted) setLogNotice("Couldn't load logs. Try refreshing.");
    }
  }, [slug]);

  useEffect(() => {
    const url = new URL(window.location.href);
    const status = url.searchParams.get("github");
    if (!status) return;
    const timer = setTimeout(() => {
      url.searchParams.delete("github");
      window.history.replaceState(null, "", url);
      if (status === "ok") {
        setShowLogs(true);
      } else {
        setSignInRequired(true);
        setLogNotice(
          status === "denied"
            ? "View logs with a GitHub account that has accepted its DevConnect org invitation."
            : "GitHub sign-in didn't finish. Try again.",
        );
      }
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!showLogs) return;
    const first = setTimeout(loadLogs, 0);
    const id = setInterval(loadLogs, 10_000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
      pendingLogs.current?.abort();
    };
  }, [showLogs, loadLogs]);

  if (!data) return <main className={styles.page} />;
  const todo = data.milestones.filter((m) => !m.done);
  const done = data.milestones.filter((m) => m.done);

  return (
    <>
      <FestiveBackdrop theme={theme} />
      <main className={styles.page} style={{ "--team": data.color } as React.CSSProperties}>
        <p>
          <Link href="/">← Standings</Link>
        </p>
        <h1 className={styles.title}>
          {data.emoji} {data.name}
        </h1>
        <p className={styles.muted}>
          #{data.rank} · {data.total} points · {data.members.join(", ")}
        </p>
        <p>
          {data.appUrl ? (
            <a href={data.appUrl} target="_blank" rel="noreferrer">
              Open the app ↗
            </a>
          ) : (
            <span className={styles.muted}>No app link yet.</span>
          )}
          {data.app && (
            <span className={styles.muted}> · {STATUS[data.app.status] ?? data.app.status}</span>
          )}
        </p>

        <section className={styles.section}>
          <h2>Still to earn ({todo.length})</h2>
          {todo.map((m) => (
            <div key={m.id} className={styles.milestone}>
              <span className={styles.check}>○</span>
              <div>
                <div>
                  {m.label} · {m.basePoints}
                  {m.open && <span className={styles.badge}>{m.open} open</span>}
                </div>
                <div className={styles.muted}>
                  {m.categoryLabel}
                  {m.hint ? ` · ${m.hint}` : ""}
                </div>
              </div>
            </div>
          ))}
        </section>

        <section className={styles.section}>
          <h2>Done ({done.length})</h2>
          {done.map((m) => (
            <div key={m.id} className={styles.milestone}>
              <span className={`${styles.check} ${styles.checkDone}`}>✓</span>
              <div>
                {m.label} · +{m.points}
              </div>
            </div>
          ))}
        </section>

        <section className={styles.section}>
          <h2>Logs</h2>
          <p className={styles.muted}>
            {t(
              theme,
              "logsNote",
              "DevConnect members can view logs. Keep secrets and personal data out of logs.",
            )}
          </p>
          {logNotice && <p role="status">{logNotice}</p>}
          <div style={{ display: "flex", gap: 8 }}>
            {signInRequired ? (
              <a
                className={styles.button}
                href={`/api/auth/github/start?team=${encodeURIComponent(slug)}`}
              >
                Sign in with GitHub
              </a>
            ) : (
              <button className={styles.button} onClick={() => setShowLogs((v) => !v)}>
                {showLogs ? "Hide logs" : "Show logs"}
              </button>
            )}
            {showLogs && (
              <button className={styles.button} onClick={loadLogs}>
                Refresh
              </button>
            )}
          </div>
          {showLogs && <pre className={styles.logs}>{logs ?? "Loading…"}</pre>}
        </section>
      </main>
    </>
  );
}
