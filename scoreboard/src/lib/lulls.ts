// Idle projector scenes ("lulls") and how the next one is chosen.

export const lulls = [
  { id: "shepherd", duration: 9000 },
  { id: "camels", duration: 14000 },
  { id: "meteor", duration: 2800 },
  { id: "sleigh", duration: 7500 },
] as const;

export type Lull = (typeof lulls)[number];

/** A random lull index, never the same scene twice in a row. */
export function pickLull(previous: number | undefined, random = Math.random): number {
  if (previous === undefined) return Math.floor(random() * lulls.length);
  return (previous + 1 + Math.floor(random() * (lulls.length - 1))) % lulls.length;
}
