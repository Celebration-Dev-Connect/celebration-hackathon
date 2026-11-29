"use client";
// A ticking "now" on the server's clock (adapted from RIZN's useServerClock): one /api/time call
// measures the offset, corrected for half the round trip, then a local interval ticks.

import { useEffect, useState } from "react";

export function useServerNow(tickMs = 1000): number {
  const [offset, setOffset] = useState(0);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let cancelled = false;
    const sent = Date.now();
    void fetch("/api/time", { cache: "no-store" })
      .then((r) => r.json() as Promise<{ now: number }>)
      .then(({ now: server }) => {
        const received = Date.now();
        if (!cancelled) setOffset(server - (sent + received) / 2);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), tickMs);
    return () => clearInterval(id);
  }, [tickMs]);

  return now + offset;
}

export function formatRemaining(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0
    ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
    : `${m}:${String(s).padStart(2, "0")}`;
}
