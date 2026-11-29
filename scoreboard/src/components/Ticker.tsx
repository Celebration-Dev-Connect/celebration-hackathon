"use client";
// Recent awards along the bottom of the projector (FR-014): newest first, last 8.

import type { TickerItem } from "@/lib/types";
import styles from "./Ticker.module.css";

const ORDER_LABEL: Record<number, string> = { 1: "1st", 2: "2nd" };

export function Ticker({ items }: { items: TickerItem[] }) {
  if (items.length === 0) return null;
  return (
    <ul className={styles.ticker} aria-label="Recent awards">
      {items.map((i) => (
        <li
          key={i.awardId}
          className={styles.item}
          style={{ "--team": i.teamColor } as React.CSSProperties}
        >
          <strong>{i.teamName}</strong> {i.label}{" "}
          <span className={styles.points}>
            {i.points >= 0 ? "+" : ""}
            {i.points}
          </span>
          {i.order && ORDER_LABEL[i.order] && (
            <span className={styles.badge}>{ORDER_LABEL[i.order]}</span>
          )}
        </li>
      ))}
    </ul>
  );
}
