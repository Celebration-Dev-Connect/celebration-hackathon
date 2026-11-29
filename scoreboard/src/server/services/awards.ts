// Awarding (US1): hosts record what happened; the scoring engine derives points (research R3).
// Each award also writes a celebration event, and bumps the revision, in one transaction.

import { and, desc, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import type { Db, DbOrTx } from "../db/client";
import { award, event, milestone, settings, team } from "../db/schema";
import { AppError } from "../middleware/errors";
import { bump } from "./revision";

export const milestoneAwardInput = z.object({
  teamId: z.string().uuid(),
  milestoneId: z.string().min(1),
});

function uniqueViolation(error: unknown): boolean {
  const e = error as { code?: string; cause?: { code?: string } };
  return e?.code === "23505" || e?.cause?.code === "23505";
}

/** Refuses writes once scoring has closed, by switch or by time (FR-010). */
export async function assertScoringOpen(tx: DbOrTx, now = new Date()): Promise<void> {
  const [s] = await tx.select().from(settings).where(eq(settings.id, 1));
  const closedByTime = s?.scoringClosesAt ? s.scoringClosesAt.getTime() <= now.getTime() : false;
  if (!s?.scoringOpen || closedByTime)
    throw new AppError(423, "Scoring is closed. Reopen it to award points.");
}

export async function awardMilestone(db: Db, input: z.input<typeof milestoneAwardInput>) {
  const { teamId, milestoneId } = milestoneAwardInput.parse(input);
  try {
    return await db.transaction(async (tx) => {
      await assertScoringOpen(tx);
      const [t] = await tx.select({ id: team.id }).from(team).where(eq(team.id, teamId));
      if (!t) throw new AppError(404, "That team doesn't exist.");
      const [m] = await tx.select().from(milestone).where(eq(milestone.id, milestoneId));
      if (!m) throw new AppError(404, "That milestone isn't in the catalog.");
      if (!m.visible) throw new AppError(409, "That milestone is hidden.");
      const [row] = await tx
        .insert(award)
        .values({ teamId, kind: "milestone", milestoneId })
        .returning();
      await tx.insert(event).values({ awardId: row!.id });
      await bump(tx);
      return row!;
    });
  } catch (error) {
    if (uniqueViolation(error)) throw new AppError(409, "That team already has this milestone.");
    throw error;
  }
}

export async function undoAward(db: Db, awardId: number) {
  return db.transaction(async (tx) => {
    const [row] = await tx
      .update(award)
      .set({ undoneAt: new Date() })
      .where(and(eq(award.id, awardId), isNull(award.undoneAt)))
      .returning();
    if (!row) throw new AppError(404, "That award doesn't exist or was already undone.");
    await bump(tx);
    return row;
  });
}

export async function awardHistory(db: Db, teamId?: string) {
  return db
    .select()
    .from(award)
    .where(teamId ? eq(award.teamId, teamId) : undefined)
    .orderBy(desc(award.createdAt), desc(award.id));
}
