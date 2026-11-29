"use client";
// Polls a JSON endpoint that understands `?rev=N` (research R2): the server answers
// `{unchanged: true}` until something changes, so polling every second stays cheap. Backs off on
// errors (≤ 20 s), pauses while the tab is hidden, and reports `reconnecting` so screens can say so.

import { useCallback, useEffect, useRef, useState } from "react";

export const PROJECTOR_POLL_MS = 1000;
export const HOST_POLL_MS = 2000;
export const PHONE_POLL_MS = 5000;
const MAX_BACKOFF_MS = 20_000;

export interface PollResult<T> {
  data: T | undefined;
  reconnecting: boolean;
  refresh: () => void;
}

export function usePoll<T extends { rev?: number }>(
  url: string | null,
  intervalMs: number,
): PollResult<T> {
  const [data, setData] = useState<T>();
  const [reconnecting, setReconnecting] = useState(false);
  const rev = useRef<number | undefined>(undefined);
  const failures = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const tick = useRef<() => void>(() => {});

  useEffect(() => {
    rev.current = undefined;
    failures.current = 0;
    if (!url) return;
    let stopped = false;

    const schedule = () => {
      if (stopped) return;
      const delay = failures.current
        ? Math.min(MAX_BACKOFF_MS, intervalMs * 2 ** failures.current)
        : intervalMs;
      timer.current = setTimeout(run, delay);
    };

    const run = async () => {
      clearTimeout(timer.current);
      if (stopped) return;
      if (typeof document !== "undefined" && document.hidden) return; // resumes on visibility
      try {
        const sep = url.includes("?") ? "&" : "?";
        const full = rev.current === undefined ? url : `${url}${sep}rev=${rev.current}`;
        const res = await fetch(full, { credentials: "same-origin", cache: "no-store" });
        if (!res.ok) throw new Error(String(res.status));
        const body = (await res.json()) as T & { unchanged?: boolean };
        if (!body.unchanged) {
          rev.current = body.rev;
          setData(body);
        }
        failures.current = 0;
        setReconnecting(false);
      } catch {
        failures.current += 1;
        if (failures.current >= 2) setReconnecting(true);
      }
      schedule();
    };

    tick.current = () => void run();
    const onVisible = () => {
      if (!document.hidden) void run();
    };
    document.addEventListener("visibilitychange", onVisible);
    void run();
    return () => {
      stopped = true;
      clearTimeout(timer.current);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [url, intervalMs]);

  const refresh = useCallback(() => tick.current(), []);
  return { data, reconnecting, refresh };
}
