"use client";
// Plays award celebrations one at a time, in id order (FR-018; research R4). Starts at the current
// newest event, so a reload never replays history (FR-020). Hosts can skip or replay (FR-019).

import { useEffect, useRef, useState } from "react";
import type { CelebrationEvent, CelebrationLevel, ProjectorFeed } from "@/lib/types";
import type { ThemeInfo } from "@/lib/theme";
import type { ProjectorAudio } from "@/lib/projector-audio";
import { eventCue, type TeamVoices } from "@/lib/projector-audio-pack";
import { Celebration } from "./Celebration";

export const DURATION_MS: Record<CelebrationLevel, number> = {
  grand: 8000,
  full: 6000,
  announcement: 8000,
  banner: 2800,
  toast: 3500,
};
const POLL_MS = 1000;

type QueuedCelebration = CelebrationEvent & { replay?: true };

export function CelebrationQueue(props: {
  theme: ThemeInfo | undefined;
  reducedMotion: boolean;
  villageLights: boolean;
  audio: ProjectorAudio;
  teamVoices: TeamVoices;
  onPlaybackChange: (event: CelebrationEvent | undefined) => void;
  onMilestoneClaim: (id: number) => void;
}) {
  const [queue, setQueue] = useState<QueuedCelebration[]>([]);
  const [current, setCurrent] = useState<QueuedCelebration>();
  const cursor = useRef<{ lastId: number; lastCommand: number } | null>(null);
  const assets = useRef({ teamVoices: props.teamVoices, theme: props.theme });
  useEffect(() => {
    assets.current = { teamVoices: props.teamVoices, theme: props.theme };
  }, [props.teamVoices, props.theme]);

  // Poll the feed. The first response only sets the starting point (no replays on load).
  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    async function tick() {
      try {
        const after = cursor.current?.lastId ?? 0;
        const res = await fetch(`/api/projector/events?after=${after}`, { cache: "no-store" });
        if (!res.ok) throw new Error(String(res.status));
        const feed = (await res.json()) as ProjectorFeed;
        // A response from an effect that was already cleaned up (or a stale request) must not
        // queue anything: only events newer than the cursor ever play.
        if (stopped) return;
        const newestCommand = feed.commands.at(-1)?.id ?? 0;
        if (!cursor.current) {
          cursor.current = { lastId: feed.maxId, lastCommand: newestCommand };
        } else {
          const freshCommands = feed.commands.filter((c) => c.id > cursor.current!.lastCommand);
          const seenUpTo = cursor.current.lastId;
          cursor.current = {
            lastId: Math.max(cursor.current.lastId, feed.maxId),
            lastCommand: Math.max(cursor.current.lastCommand, newestCommand),
          };
          const fresh = feed.events.filter((e) => e.id > seenUpTo);
          const undone = new Set(feed.undone);
          setQueue((q) => {
            const queued = new Set(q.map((e) => e.id));
            let next: QueuedCelebration[] = [
              ...q,
              ...fresh.filter((e) => !queued.has(e.id)),
            ].filter((e) => !undone.has(e.id));
            for (const c of freshCommands) {
              if (c.action === "replay" && c.event) next = [...next, { ...c.event, replay: true }];
              if (c.action === "announce" && c.announcement) {
                next = [
                  ...next,
                  {
                    id: -c.id,
                    level: "announcement",
                    team: { name: "", color: "", emoji: c.announcement.emoji },
                    label: c.announcement.title,
                    points: 0,
                    order: null,
                    announcement: c.announcement,
                  },
                ];
              }
            }
            return next;
          });
          if (freshCommands.some((c) => c.action === "skip")) setCurrent(undefined);
          setCurrent((cur) => (cur && undone.has(cur.id) ? undefined : cur));
        }
      } catch {
        // The leaderboard shows "reconnecting…"; the queue just catches up from lastId later.
      }
      if (!stopped) timer = setTimeout(tick, POLL_MS);
    }
    void tick();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, []);

  // Start the next one when nothing is playing.
  useEffect(() => {
    if (current || queue.length === 0) return;
    const [next, ...rest] = queue;
    const start = setTimeout(() => {
      setQueue(rest);
      setCurrent(next);
    }, 150);
    return () => clearTimeout(start);
  }, [current, queue]);

  // End the current one after its duration.
  const { audio, onPlaybackChange, onMilestoneClaim } = props;
  useEffect(() => {
    if (!current) return;
    const { theme, teamVoices } = assets.current;
    onPlaybackChange(current);
    const cue = eventCue(current, theme, teamVoices);
    const stop = audio.play(cue);
    const audioMs = cue.reduce((sum, clip) => sum + clip.seconds + (clip.gap ?? 0), 0) * 1000;
    const visualMs = current.announcement?.stuffer
      ? theme?.art.scene && current.announcement.challengeId
        ? 1800
        : 0
      : DURATION_MS[current.level];
    const end = setTimeout(
      () => {
        if (current.firstPlace?.kind === "milestone" && !current.replay)
          onMilestoneClaim(current.id);
        setCurrent(undefined);
      },
      Math.max(visualMs, audioMs + 120),
    );
    return () => {
      clearTimeout(end);
      stop?.();
      onPlaybackChange(undefined);
    };
  }, [current, audio, onPlaybackChange, onMilestoneClaim]);

  if (!current || current.announcement?.stuffer) return null;
  return (
    <Celebration
      key={`${current.id}-${current.level}`}
      event={current}
      theme={props.theme}
      reducedMotion={props.reducedMotion}
      villageLights={props.villageLights}
    />
  );
}
