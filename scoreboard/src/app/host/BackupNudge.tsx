"use client";
// A nudge on every host screen when there's event data and no export in the last 30 minutes, so a
// recent backup is always on hand (spec edge case: the AWS copy goes away).

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

const STALE_MS = 30 * 60_000;
const CHECK_MS = 60_000;

export function BackupNudge() {
  const [stale, setStale] = useState(false);
  useEffect(() => {
    let cancelled = false;
    async function check() {
      try {
        const [s, teams] = await Promise.all([
          api<{ lastExportAt: string | null }>("GET", "/api/admin/settings"),
          api<unknown[]>("GET", "/api/admin/teams"),
        ]);
        const old = !s.lastExportAt || Date.now() - Date.parse(s.lastExportAt) > STALE_MS;
        if (!cancelled) setStale(teams.length > 0 && old);
      } catch {
        // Offline for a moment: keep the last answer.
      }
    }
    void check();
    const id = setInterval(() => void check(), CHECK_MS);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, []);
  if (!stale) return null;
  return (
    <Link
      href="/host/data"
      style={{
        display: "block",
        margin: "0 1rem 0.75rem",
        padding: "0.6rem 0.8rem",
        borderRadius: "var(--radius)",
        background: "rgb(251 191 36 / 0.15)",
        color: "#fbbf24",
        textDecoration: "none",
      }}
    >
      No export in the last 30 minutes. Tap to download a backup.
    </Link>
  );
}
