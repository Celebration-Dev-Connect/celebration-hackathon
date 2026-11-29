// Loads award facts and runs the scoring engine. Shared by the public state, the host screens,
// and award responses, so every view shows the same numbers.

import { asc, eq } from "drizzle-orm";
import type { DbOrTx } from "../db/client";
import { award, challenge, milestone, settings, team } from "../db/schema";
import { score, type ScoringResult } from "../domain/scoring";
import { display, type LoadedTheme } from "../theme/load";

export async function loadScores(db: DbOrTx) {
  const [s] = await db.select().from(settings).where(eq(settings.id, 1));
  const teams = await db.select().from(team).orderBy(asc(team.createdAt), asc(team.name));
  const milestones = await db
    .select()
    .from(milestone)
    .orderBy(asc(milestone.sort), asc(milestone.id));
  const challenges = await db.select().from(challenge);
  const awards = await db.select().from(award).orderBy(asc(award.createdAt), asc(award.id));
  const result: ScoringResult = score({
    teamIds: teams.map((t) => t.id),
    milestonePoints: new Map(milestones.map((m) => [m.id, m.basePoints])),
    challengePoints: new Map(challenges.map((c) => [c.id, c.basePoints])),
    awards,
    multipliers: {
      first: s!.multiplierFirst,
      second: s!.multiplierSecond,
      rest: s!.multiplierRest,
    },
  });
  return { settings: s!, teams, milestones, challenges, awards, result };
}

export type Scores = Awaited<ReturnType<typeof loadScores>>;

/** Themed label for an award: milestone display name, challenge title, or bonus type + reason. */
export function awardLabel(
  scores: Scores,
  theme: LoadedTheme,
  a: Scores["awards"][number],
): string {
  if (a.kind === "milestone") {
    const m = scores.milestones.find((x) => x.id === a.milestoneId);
    if (m?.edited) return m.name;
    return display(theme.theme, "milestone", a.milestoneId!, m?.name ?? a.milestoneId!);
  }
  if (a.kind === "challenge") {
    return scores.challenges.find((c) => c.id === a.challengeId)?.title ?? "Challenge";
  }
  const type = theme.theme.bonusTypes.find((b) => b.id === a.bonusTypeId);
  const name = type?.name ?? a.bonusTypeId ?? "Bonus";
  return a.reason ? `${name}: ${a.reason}` : name;
}

/** Milestones whose 1st or 2nd bonus is still unclaimed (FR-014 "open firsts"). */
export function openFirsts(scores: Scores, theme: LoadedTheme) {
  const counts = new Map<string, number>();
  for (const a of scores.awards) {
    if (a.kind === "milestone" && a.undoneAt === null) {
      counts.set(a.milestoneId!, (counts.get(a.milestoneId!) ?? 0) + 1);
    }
  }
  return scores.milestones
    .filter((m) => m.visible && (counts.get(m.id) ?? 0) < 2)
    .map((m) => ({
      milestoneId: m.id,
      label: m.edited ? m.name : display(theme.theme, "milestone", m.id, m.name),
      categoryLabel: display(theme.theme, "category", m.categoryId, m.categoryId),
      firstOpen: (counts.get(m.id) ?? 0) === 0,
      completions: counts.get(m.id) ?? 0,
    }));
}
