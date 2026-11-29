"use client";
// Milestones whose 1st or 2nd bonus is still unclaimed (FR-014): a nudge to go for them.

import { t, type ThemeInfo } from "@/lib/theme";
import type { OpenFirst } from "@/lib/types";
import styles from "./Panels.module.css";

const SHOW = 9;

export function OpenFirsts({ items, theme }: { items: OpenFirst[]; theme: ThemeInfo | undefined }) {
  if (items.length === 0) return null;
  const firsts = items.filter((i) => i.firstOpen);
  const list = [...firsts, ...items.filter((i) => !i.firstOpen)].slice(0, SHOW);
  return (
    <div className={styles.panel}>
      <div className={styles.panelLabel}>
        {t(theme, "openFirsts", "Firsts still up for grabs")} · {firsts.length}
      </div>
      <ul className={styles.openList}>
        {list.map((i) => (
          <li key={i.milestoneId}>
            <span className={i.firstOpen ? styles.badgeFirst : styles.badgeSecond}>
              {i.firstOpen ? "1st" : "2nd"}
            </span>{" "}
            {i.label}
          </li>
        ))}
      </ul>
      {items.length > SHOW && <div className={styles.more}>+{items.length - SHOW} more</div>}
    </div>
  );
}
