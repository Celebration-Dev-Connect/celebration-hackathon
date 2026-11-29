"use client";
// Scoring close (FR-010): set the close time (today, local), close now, or reopen. Closing and
// reopening are confirmed because they change what hosts can award.

import { useState } from "react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { api, ApiError } from "@/lib/api";
import type { StateView } from "@/lib/types";
import styles from "../admin.module.css";

function toTimeInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export function ScoringClose({
  settings,
  now,
  onMessage,
}: {
  settings: StateView["settings"];
  now: number;
  onMessage: (m: { text: string; error?: boolean }) => void;
}) {
  const [time, setTime] = useState(() => toTimeInput(settings.scoringClosesAt) || "15:55");
  const [confirming, setConfirming] = useState<"close" | "reopen">();
  const closed =
    !settings.scoringOpen ||
    (settings.scoringClosesAt !== null && Date.parse(settings.scoringClosesAt) <= now);

  async function patch(body: object, text: string) {
    try {
      await api("PATCH", "/api/admin/settings", body);
      onMessage({ text });
    } catch (err) {
      onMessage({
        text: err instanceof ApiError ? err.message : "Couldn't save that.",
        error: true,
      });
    }
  }

  function setCloseTime() {
    const [h, m] = time.split(":").map(Number);
    const at = new Date();
    at.setHours(h ?? 15, m ?? 55, 0, 0);
    void patch(
      { scoringClosesAt: at.toISOString() },
      `Scoring closes at ${at.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}.`,
    );
  }

  return (
    <section className={`${styles.card} ${styles.stack}`}>
      <strong>Scoring close {closed ? "· closed" : ""}</strong>
      <div className={styles.row}>
        <input
          className={styles.input}
          type="time"
          value={time}
          onChange={(e) => setTime(e.target.value)}
          aria-label="Scoring closes at"
        />
        <button className={`${styles.button} ${styles.secondary}`} onClick={setCloseTime}>
          Set time
        </button>
      </div>
      <div className={styles.row}>
        {closed ? (
          <button className={styles.button} onClick={() => setConfirming("reopen")}>
            Reopen scoring
          </button>
        ) : (
          <button
            className={`${styles.button} ${styles.danger}`}
            onClick={() => setConfirming("close")}
          >
            Close scoring now
          </button>
        )}
        {settings.scoringClosesAt && (
          <button
            className={styles.chip}
            style={{ minHeight: 44 }}
            onClick={() => void patch({ scoringClosesAt: null }, "Close time cleared.")}
          >
            Clear time
          </button>
        )}
      </div>
      <ConfirmDialog
        open={!!confirming}
        title={confirming === "close" ? "Close scoring now?" : "Reopen scoring?"}
        body={
          confirming === "close"
            ? "No more awards until you reopen. The projector shows scoring closed."
            : "Hosts can award points again."
        }
        confirmLabel={confirming === "close" ? "Close it" : "Reopen"}
        danger={confirming === "close"}
        onConfirm={() => {
          const action = confirming;
          setConfirming(undefined);
          if (action === "close") void patch({ scoringOpen: false }, "Scoring is closed.");
          if (action === "reopen") void patch({ scoringOpen: true }, "Scoring is open again.");
        }}
        onCancel={() => setConfirming(undefined)}
      />
    </section>
  );
}
