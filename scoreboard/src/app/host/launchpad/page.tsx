"use client";
// Launchpad: every team app at a glance, with Restart, Take offline / Bring back, and Reset
// database, polled every 15 s (US10, FR-030–032).

import { useCallback, useEffect, useState } from "react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { api, ApiError } from "@/lib/api";
import styles from "../admin.module.css";

interface App {
  slug: string;
  teamName: string | null;
  url: string | null;
  status: "up" | "starting" | "down" | "offline" | "not deployed";
  running: number;
  desired: number;
  lastDeployAt: string | null;
  held: boolean;
  databaseBytes: number | null;
  busy: string | null;
}
interface Panel {
  available: boolean;
  apps: App[];
  recent: { teamName: string | null; action: string; result: string; at: string }[];
}

const POLL_MS = 15_000;
const STATUS: Record<App["status"], string> = {
  up: "✓ up",
  starting: "… starting",
  down: "✗ down",
  offline: "⏸ offline",
  "not deployed": "not deployed",
};

function size(bytes: number | null) {
  if (bytes === null) return "?";
  return bytes < 1024 * 1024
    ? `${Math.round(bytes / 1024)} KB`
    : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function ago(iso: string | null) {
  if (!iso) return "never";
  const min = Math.round((Date.now() - Date.parse(iso)) / 60000);
  return min < 1 ? "just now" : min < 60 ? `${min} min ago` : `${Math.round(min / 60)} h ago`;
}

export default function LaunchpadPage() {
  const [panel, setPanel] = useState<Panel>();
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean }>();
  const [confirm, setConfirm] = useState<{ app: App; action: "take-offline" | "restart" }>();
  const [resetting, setResetting] = useState<App>();
  const [typed, setTyped] = useState("");
  const [logsFor, setLogsFor] = useState<string>();
  const [logs, setLogs] = useState<string>();

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      setPanel(await api<Panel>("GET", "/api/admin/launchpad"));
    } catch (err) {
      setMessage({
        text: err instanceof ApiError ? err.message : "Couldn't reach AWS.",
        error: true,
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const first = setTimeout(() => void refresh(), 0);
    const id = setInterval(() => void refresh(), POLL_MS);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [refresh]);

  async function act(app: App, action: string, body?: object) {
    setMessage(undefined);
    try {
      await api("POST", `/api/admin/launchpad/${app.slug}/${action}`, body);
      setMessage({
        text: `${action.replace("-", " ")} started for ${app.slug}. Status updates in a minute or two.`,
      });
      void refresh();
    } catch (err) {
      setMessage({
        text: err instanceof ApiError ? err.message : "That didn't work.",
        error: true,
      });
    }
  }

  async function openLogs(slug: string) {
    setLogsFor(slug);
    setLogs(undefined);
    try {
      const res = await fetch(`/api/admin/launchpad/${slug}/logs?lines=200`, { cache: "no-store" });
      setLogs(res.ok ? await res.text() : `(${res.status}) ${await res.text()}`);
    } catch {
      setLogs("Couldn't load logs.");
    }
  }

  if (panel && !panel.available) {
    return (
      <div className={styles.stack}>
        <h1>Launchpad</h1>
        <p className={styles.muted}>
          Launchpad status unavailable here. The panel works when the scoreboard runs on AWS (it
          uses the scoreboard&apos;s own permissions).
        </p>
      </div>
    );
  }

  return (
    <div className={styles.stack}>
      <div className={styles.row}>
        <h1 className={styles.grow}>Launchpad</h1>
        <button
          className={`${styles.button} ${styles.secondary}`}
          onClick={() => void refresh()}
          disabled={loading}
        >
          {loading ? "…" : "↻ Refresh"}
        </button>
      </div>
      {message && <p className={message.error ? styles.error : styles.muted}>{message.text}</p>}
      {panel?.apps.length === 0 && <p className={styles.muted}>No team apps deployed yet.</p>}

      <ul className={styles.list}>
        {panel?.apps.map((app) => (
          <li key={app.slug} className={`${styles.card} ${styles.stack}`}>
            <div className={styles.row}>
              <strong className={styles.grow}>{app.teamName ?? app.slug}</strong>
              <span className={app.status === "up" ? styles.muted : styles.flag}>
                {STATUS[app.status]}
              </span>
            </div>
            <div className={styles.muted}>
              {app.url ? (
                <a href={app.url} target="_blank" rel="noreferrer">
                  {app.url.replace(/^https:\/\//, "").replace(/\/$/, "")}
                </a>
              ) : (
                "no URL yet"
              )}
              {" · "}deployed {ago(app.lastDeployAt)} · db {size(app.databaseBytes)}
              {app.busy ? ` · working: ${app.busy}` : ""}
            </div>
            <div className={`${styles.row} ${styles.wrap}`}>
              <button
                className={`${styles.button} ${styles.secondary}`}
                disabled={!!app.busy || app.status === "not deployed"}
                onClick={() => setConfirm({ app, action: "restart" })}
              >
                Restart
              </button>
              {app.held ? (
                <button
                  className={styles.button}
                  disabled={!!app.busy}
                  onClick={() => void act(app, "bring-back")}
                >
                  Bring back
                </button>
              ) : (
                <button
                  className={`${styles.button} ${styles.secondary}`}
                  disabled={!!app.busy || app.status === "not deployed"}
                  onClick={() => setConfirm({ app, action: "take-offline" })}
                >
                  Take offline
                </button>
              )}
              <button
                className={`${styles.button} ${styles.danger}`}
                disabled={!!app.busy}
                onClick={() => {
                  setTyped("");
                  setResetting(app);
                }}
              >
                Reset database
              </button>
              <button
                className={styles.chip}
                style={{ minHeight: 44 }}
                onClick={() => void openLogs(app.slug)}
              >
                Logs
              </button>
            </div>
          </li>
        ))}
      </ul>

      {logsFor && (
        <section className={`${styles.card} ${styles.stack}`}>
          <div className={styles.row}>
            <strong className={styles.grow}>Logs: {logsFor}</strong>
            <button
              className={styles.chip}
              style={{ minHeight: 44 }}
              onClick={() => void openLogs(logsFor)}
            >
              ↻
            </button>
            <button
              className={styles.chip}
              style={{ minHeight: 44 }}
              onClick={() => setLogsFor(undefined)}
            >
              ✕
            </button>
          </div>
          <pre
            style={{
              margin: 0,
              maxHeight: "50vh",
              overflow: "auto",
              fontSize: "0.75rem",
              whiteSpace: "pre-wrap",
              wordBreak: "break-word",
            }}
          >
            {logs ?? "Loading…"}
          </pre>
        </section>
      )}

      {panel && panel.recent.length > 0 && (
        <>
          <h2 className={styles.h2}>Recent actions</h2>
          <ul className={styles.list}>
            {panel.recent.map((r, i) => (
              <li key={i} className={styles.muted}>
                {r.teamName ?? "?"} · {r.action} · {r.result === "ok" ? "✓" : `✗ ${r.result}`} ·{" "}
                {ago(r.at)}
              </li>
            ))}
          </ul>
        </>
      )}

      <ConfirmDialog
        open={!!confirm}
        title={
          confirm?.action === "restart"
            ? `Restart ${confirm?.app.slug}?`
            : `Take ${confirm?.app.slug} offline?`
        }
        body={
          confirm?.action === "restart"
            ? "The app restarts with the same version. It's unreachable for a minute or two."
            : 'Visitors see a "paused by the hosts" page and the team can\'t deploy until you bring it back.'
        }
        confirmLabel={confirm?.action === "restart" ? "Restart" : "Take offline"}
        danger={confirm?.action === "take-offline"}
        onConfirm={() => {
          const c = confirm;
          setConfirm(undefined);
          if (c) void act(c.app, c.action);
        }}
        onCancel={() => setConfirm(undefined)}
      />

      {resetting && (
        <section
          className={`${styles.card} ${styles.stack}`}
          style={{ border: "2px solid #b91c1c" }}
        >
          <strong>Reset {resetting.slug}&apos;s database?</strong>
          <span className={styles.muted}>
            Deletes all of this team&apos;s saved data and restarts the app. Type the team&apos;s
            slug to confirm.
          </span>
          <input
            className={styles.input}
            autoCapitalize="none"
            placeholder={resetting.slug}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
          />
          <div className={styles.row}>
            <button
              className={`${styles.button} ${styles.secondary}`}
              onClick={() => setResetting(undefined)}
            >
              Cancel
            </button>
            <button
              className={`${styles.button} ${styles.danger}`}
              disabled={typed !== resetting.slug}
              onClick={() => {
                const app = resetting;
                setResetting(undefined);
                void act(app, "reset-database", { confirm: typed });
              }}
            >
              Reset database
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
