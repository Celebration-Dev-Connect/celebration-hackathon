"use client";
// Phone and host pages: a themed garland across the top and a few slow particles behind the content.
// Purely decorative (aria-hidden), no interaction, and still when the viewer prefers reduced motion.
// The projector has its own scenery and doesn't use this.

import type { ThemeInfo } from "@/lib/theme";
import styles from "./FestiveBackdrop.module.css";

const FLAKES = Array.from({ length: 18 }, (_, i) => ({
  left: (i * 37) % 100,
  delay: -((i * 1.7) % 14),
  duration: 11 + ((i * 3) % 9),
  size: 0.55 + ((i * 7) % 5) * 0.12,
}));

export function FestiveBackdrop({ theme }: { theme: ThemeInfo | undefined }) {
  if (!theme) return null;
  const particle = theme.art.particle;
  const glyph = particle === "snow" ? "❄" : particle === "stars" ? "✦" : undefined;
  return (
    <>
      <div className={styles.garland} aria-hidden />
      {glyph && (
        <div className={styles.sky} aria-hidden>
          {FLAKES.map((f, i) => (
            <span
              key={i}
              className={styles.flake}
              style={{
                left: `${f.left}%`,
                animationDelay: `${f.delay}s`,
                animationDuration: `${f.duration}s`,
                fontSize: `${f.size}rem`,
              }}
            >
              {glyph}
            </span>
          ))}
        </div>
      )}
    </>
  );
}
