"use client";
// The projector leaderboard (FR-014). Sized for the back row: names and totals ≥ 5% of the screen
// height (SC-005); long names are shortened with an ellipsis (full names are in host admin).

import { useLayoutEffect, useRef } from "react";
import type { TeamView } from "@/lib/types";
import styles from "./Leaderboard.module.css";

/** FLIP: rows slide from their old position to the new one when ranks change (FR-014). */
function useFlip(order: string, reducedMotion: boolean) {
  const rows = useRef(new Map<string, HTMLLIElement>());
  const last = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const next = new Map<string, number>();
    for (const [id, el] of rows.current) {
      const top = el.getBoundingClientRect().top;
      next.set(id, top);
      const before = last.current.get(id);
      if (before === undefined || before === top || reducedMotion || prefersReduced) continue;
      el.animate([{ transform: `translateY(${before - top}px)` }, { transform: "translateY(0)" }], {
        duration: 700,
        easing: "cubic-bezier(.2,.8,.2,1)",
      });
    }
    last.current = next;
  }, [order, reducedMotion]);
  return (id: string) => (el: HTMLLIElement | null) => {
    if (el) rows.current.set(id, el);
    else rows.current.delete(id);
  };
}

export function Leaderboard({
  teams,
  reducedMotion = false,
  emptyText,
}: {
  teams: TeamView[];
  reducedMotion?: boolean;
  emptyText: string;
}) {
  const ref = useFlip(teams.map((t) => t.id).join(","), reducedMotion);
  if (teams.length === 0) {
    return <p className={styles.empty}>{emptyText}</p>;
  }
  return (
    <ol className={styles.board}>
      {teams.map((t) => (
        <li
          key={t.id}
          ref={ref(t.id)}
          className={styles.row}
          style={{ "--team": t.color } as React.CSSProperties}
        >
          <span className={styles.rank}>{t.rank}</span>
          <span className={styles.emoji} aria-hidden>
            {t.emoji}
          </span>
          <span className={styles.name} title={t.name}>
            {t.name}
          </span>
          <span className={styles.completed}>{t.completed} ✓</span>
          <span className={styles.total}>{t.total}</span>
        </li>
      ))}
    </ol>
  );
}
