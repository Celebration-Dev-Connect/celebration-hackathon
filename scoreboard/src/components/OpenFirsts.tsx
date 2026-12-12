"use client";
// Milestones whose 1st or 2nd bonus is still unclaimed (FR-014): a nudge to go for them.

import { useLayoutEffect, useRef, useState } from "react";
import { t, type ThemeInfo } from "@/lib/theme";
import type { OpenFirst } from "@/lib/types";
import { PanelSprite } from "./ProjectorScenery";
import styles from "./Panels.module.css";

const SHOW = 9;

export function OpenFirsts({
  items,
  theme,
  claimed,
}: {
  items: OpenFirst[];
  theme: ThemeInfo | undefined;
  claimed?: number;
}) {
  const listRef = useRef<HTMLUListElement>(null);
  const firsts = items.filter((i) => i.firstOpen);
  const list = [...firsts, ...items.filter((i) => !i.firstOpen)].slice(0, SHOW);
  // The side column has a fixed height so the QR code always fits: show only the rows that
  // fit in the space left over, and count the rest in "+N more".
  const [fit, setFit] = useState(list.length);
  const key = list.map((i) => i.milestoneId).join();
  useLayoutEffect(() => {
    const ul = listRef.current;
    if (!ul) return;
    const measure = () => {
      let n = 0;
      for (const li of Array.from(ul.children) as HTMLElement[]) {
        if (li.offsetTop - ul.offsetTop + li.offsetHeight > ul.clientHeight + 1) break;
        n += 1;
      }
      setFit(n);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(ul);
    return () => observer.disconnect();
  }, [key]);

  if (items.length === 0 && claimed === undefined) return null;
  const shown = Math.min(fit, list.length);
  return (
    <div className={`${styles.panel} ${styles.shrinkPanel}`}>
      {claimed !== undefined && <PanelSprite key={claimed} kind="ornament" />}
      <div className={styles.panelLabel}>
        {t(theme, "openFirsts", "Firsts still up for grabs")} · {firsts.length}
      </div>
      <ul className={styles.openList} ref={listRef}>
        {list.map((i, index) => (
          <li key={i.milestoneId} style={index >= shown ? { visibility: "hidden" } : undefined}>
            <span className={i.firstOpen ? styles.badgeFirst : styles.badgeSecond}>
              {i.firstOpen ? "1st" : "2nd"}
            </span>{" "}
            {i.label}
          </li>
        ))}
      </ul>
      {items.length > shown && <div className={styles.more}>+{items.length - shown} more</div>}
    </div>
  );
}
