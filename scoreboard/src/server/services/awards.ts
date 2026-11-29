// Awarding (US1): hosts record what happened; the scoring engine derives points (research R3).
// Each award also writes a celebration event, and bumps the revision, in one transaction.

import { and, desc, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import type { Db, DbOrTx } from "../db/client";
import { award, challenge, event, milestone, settings, team } from "../db/schema";
import { AppError } from "../middleware/errors";
import type { LoadedTheme } from "../theme/load";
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

export const bonusInput = z.object({
  teamId: z.string().uuid(),
  bonusTypeId: z.string().min(1),
  points: z.number().int().min(-500).max(500).optional(),
  reason: z.string().trim().min(1, "A reason is required.").max(200),
});

/**
 * A fellowship bonus or a correction (FR-006): no multiplier, a required reason, and points that
 * default to the theme's amount for that bonus type. Negative bonuses never celebrate.
 */
export async function awardBonus(db: Db, theme: LoadedTheme, input: z.input<typeof bonusInput>) {
  const data = bonusInput.parse(input);
  const type = theme.theme.bonusTypes.find((b) => b.id === data.bonusTypeId);
  if (!type) throw new AppError(400, "That bonus type isn't in the theme.");
  const points = data.points ?? type.points;
  if (points === 0) throw new AppError(400, "Bonus points can't be zero.");
  return db.transaction(async (tx) => {
    await assertScoringOpen(tx);
    const [t] = await tx.select({ id: team.id }).from(team).where(eq(team.id, data.teamId));
    if (!t) throw new AppError(404, "That team doesn't exist.");
    const [row] = await tx
      .insert(award)
      .values({
        teamId: data.teamId,
        kind: "bonus",
        bonusTypeId: type.id,
        bonusPoints: points,
        reason: data.reason,
      })
      .returning();
    if (points > 0) await tx.insert(event).values({ awardId: row!.id });
    await bump(tx);
    return row!;
  });
}

export const challengeAwardInput = z.object({
  teamId: z.string().uuid(),
  challengeId: z.string().uuid(),
});

/** A surprise-challenge completion: multipliers apply; allowed after time's up until it's ended. */
export async function awardChallenge(db: Db, input: z.input<typeof challengeAwardInput>) {
  const { teamId, challengeId } = challengeAwardInput.parse(input);
  try {
    return await db.transaction(async (tx) => {
      await assertScoringOpen(tx);
      const [c] = await tx.select().from(challenge).where(eq(challenge.id, challengeId));
      if (!c) throw new AppError(404, "That challenge doesn't exist.");
      if (!c.active) throw new AppError(409, "That challenge has ended.");
      const [t] = await tx.select({ id: team.id }).from(team).where(eq(team.id, teamId));
      if (!t) throw new AppError(404, "That team doesn't exist.");
      const [row] = await tx
        .insert(award)
        .values({ teamId, kind: "challenge", challengeId })
        .returning();
      await tx.insert(event).values({ awardId: row!.id });
      await bump(tx);
      return row!;
    });
  } catch (error) {
    if (uniqueViolation(error))
      throw new AppError(409, "That team already completed this challenge.");
    throw error;
  }
}
