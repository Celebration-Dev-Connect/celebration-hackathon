// Event settings hosts change during the day: projector mute / reduced motion (FR-019), the
// scoring-close time and switch (FR-010), and the multipliers (FR-004).

import { eq } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "../db/client";
import { settings } from "../db/schema";
import { bump } from "./revision";

const multiplier = z.number().min(1).max(3);

export const settingsPatch = z
  .object({
    muted: z.boolean(),
    villageLights: z.boolean(),
    reducedMotion: z.boolean(),
    scoringOpen: z.boolean(),
    scoringClosesAt: z.iso.datetime({ offset: true }).nullable(),
    multipliers: z.object({ first: multiplier, second: multiplier, rest: multiplier }),
  })
  .partial();

export async function getSettings(db: Db) {
  const [s] = await db.select().from(settings).where(eq(settings.id, 1));
  return s!;
}

export async function updateSettings(db: Db, input: unknown) {
  const data = settingsPatch.parse(input);
  return db.transaction(async (tx) => {
    const patch: Partial<typeof settings.$inferInsert> = {};
    if (data.muted !== undefined) patch.muted = data.muted;
    if (data.villageLights !== undefined) patch.villageLights = data.villageLights;
    if (data.reducedMotion !== undefined) patch.reducedMotion = data.reducedMotion;
    if (data.scoringOpen !== undefined) patch.scoringOpen = data.scoringOpen;
    if (data.scoringClosesAt !== undefined) {
      patch.scoringClosesAt = data.scoringClosesAt ? new Date(data.scoringClosesAt) : null;
    }
    // Reopening clears a close time that has already passed, so scoring really reopens.
    if (data.scoringOpen === true && data.scoringClosesAt === undefined) {
      const [s] = await tx.select().from(settings).where(eq(settings.id, 1));
      if (s?.scoringClosesAt && s.scoringClosesAt.getTime() <= Date.now())
        patch.scoringClosesAt = null;
    }
    if (data.multipliers) {
      patch.multiplierFirst = data.multipliers.first;
      patch.multiplierSecond = data.multipliers.second;
      patch.multiplierRest = data.multipliers.rest;
    }
    const [row] = Object.keys(patch).length
      ? await tx.update(settings).set(patch).where(eq(settings.id, 1)).returning()
      : await tx.select().from(settings).where(eq(settings.id, 1));
    await bump(tx);
    return row!;
  });
}
