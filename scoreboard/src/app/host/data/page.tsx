"use client";
// Data: export a backup, import one (e.g. AWS → backup laptop), and reset after rehearsal
// (US8, FR-027–029).

import { useState } from "react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { api, ApiError } from "@/lib/api";
import styles from "../admin.module.css";

export default function DataPage() {
  const [message, setMessage] = useState<{ text: string; error?: boolean }>();
  const [pending, setPending] = useState<{ name: string; data: unknown }>();
  const [resetText, setResetText] = useState("");

  async function pickFile(file: File | undefined) {
    if (!file) return;
    try {
      setPending({ name: file.name, data: JSON.parse(await file.text()) });
    } catch {
      setMessage({ text: "That file isn't a scoreboard export (not JSON).", error: true });
    }
  }

  async function doImport() {
    const p = pending;
    setPending(undefined);
    if (!p) return;
    try {
      const r = await api<{ teams: number; people: number; awards: number }>(
        "POST",
        "/api/admin/import",
        p.data,
      );
      setMessage({ text: `Imported ${r.teams} teams, ${r.people} people, ${r.awards} awards.` });
    } catch (err) {
      setMessage({ text: err instanceof ApiError ? err.message : "Import failed.", error: true });
    }
  }

  async function doReset() {
    try {
      await api("POST", "/api/admin/reset", { confirm: resetText });
      setResetText("");
      setMessage({ text: "Reset done. The catalog, theme, and settings were kept." });
    } catch (err) {
      setMessage({ text: err instanceof ApiError ? err.message : "Reset failed.", error: true });
    }
  }

  return (
    <div className={styles.stack}>
      <h1>Data</h1>
      {message && <p className={message.error ? styles.error : styles.muted}>{message.text}</p>}

      <section className={`${styles.card} ${styles.stack}`}>
        <strong>Export a backup</strong>
        <span className={styles.muted}>
          Everything: people, teams, awards, challenges, winners, settings. Export every half hour
          on event day, and before switching to the backup laptop.
        </span>
        <a
          className={styles.button}
          style={{ textAlign: "center", textDecoration: "none" }}
          href="/api/admin/export"
          download
        >
          ⬇ Download export
        </a>
      </section>

      <section className={`${styles.card} ${styles.stack}`}>
        <strong>Import</strong>
        <span className={styles.muted}>
          Replaces all event data here with the file&apos;s. The catalog is kept.
        </span>
        <input
          className={styles.input}
          type="file"
          aria-label="Export file to import"
          accept="application/json,.json"
          onChange={(e) => void pickFile(e.target.files?.[0])}
        />
      </section>

      <section className={`${styles.card} ${styles.stack}`}>
        <strong>Reset after rehearsal</strong>
        <span className={styles.muted}>
          Clears people, teams, awards, challenges, and winners. Export first if you might want
          them.
        </span>
        <input
          className={styles.input}
          placeholder="Type RESET"
          aria-label="Type RESET to confirm"
          autoCapitalize="characters"
          value={resetText}
          onChange={(e) => setResetText(e.target.value)}
        />
        <button
          className={`${styles.button} ${styles.danger}`}
          disabled={resetText !== "RESET"}
          onClick={() => void doReset()}
        >
          Reset event data
        </button>
      </section>

      <ConfirmDialog
        open={!!pending}
        title="Replace everything with this file?"
        body={
          pending
            ? `${pending.name} replaces all people, teams, awards, and winners here.`
            : undefined
        }
        confirmLabel="Import"
        danger
        onConfirm={() => void doImport()}
        onCancel={() => setPending(undefined)}
      />
    </div>
  );
}
