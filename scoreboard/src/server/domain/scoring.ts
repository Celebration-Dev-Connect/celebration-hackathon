// The scoring engine (research R3). Pure: award facts in, orders/points/totals/ranks out.
// Points are never stored, so undo and recalculation can't drift (FR-004, FR-005, FR-007).

export interface Multipliers {
  first: number;
  second: number;
  rest: number;
}

export interface ScoringAward {
  id: number;
  teamId: string;
  kind: "milestone" | "challenge" | "bonus";
  milestoneId: string | null;
  challengeId: string | null;
  bonusPoints: number | null;
  createdAt: Date;
  undoneAt: Date | null;
}

export interface ScoredAward {
  /** 1-based completion order among non-undone awards of the same milestone/challenge; null for bonuses and undone awards. */
  order: number | null;
  points: number;
}

export interface TeamScore {
  teamId: string;
  total: number;
  /** Milestones completed (not challenges or bonuses). */
  completed: number;
  /** When the team reached its current total: its newest counting award (rank tie-break). */
  reachedAt: number;
  rank: number;
}

export interface ScoringInput {
  teamIds: string[];
  milestonePoints: ReadonlyMap<string, number>;
  challengePoints: ReadonlyMap<string, number>;
  awards: readonly ScoringAward[];
  multipliers: Multipliers;
}

export interface ScoringResult {
  awards: Map<number, ScoredAward>;
  teams: TeamScore[]; // sorted by rank
}

export function multiplierFor(order: number, m: Multipliers): number {
  return order === 1 ? m.first : order === 2 ? m.second : m.rest;
}

const byTimeThenId = (a: ScoringAward, b: ScoringAward) =>
  a.createdAt.getTime() - b.createdAt.getTime() || a.id - b.id;

export function score(input: ScoringInput): ScoringResult {
  const awards = new Map<number, ScoredAward>();
  const live = input.awards.filter((a) => a.undoneAt === null);
  for (const a of input.awards)
    if (a.undoneAt !== null) awards.set(a.id, { order: null, points: 0 });

  // Completion order per milestone / per challenge, by (createdAt, id): ids break same-time races.
  const groups = new Map<string, ScoringAward[]>();
  for (const a of live) {
    if (a.kind === "bonus") {
      awards.set(a.id, { order: null, points: a.bonusPoints ?? 0 });
      continue;
    }
    const key = a.kind === "milestone" ? `m:${a.milestoneId}` : `c:${a.challengeId}`;
    const list = groups.get(key) ?? [];
    list.push(a);
    groups.set(key, list);
  }
  for (const [key, list] of groups) {
    list.sort(byTimeThenId);
    const base =
      (key.startsWith("m:")
        ? input.milestonePoints.get(key.slice(2))
        : input.challengePoints.get(key.slice(2))) ?? 0;
    list.forEach((a, i) => {
      const order = i + 1;
      awards.set(a.id, {
        order,
        points: Math.round(base * multiplierFor(order, input.multipliers)),
      });
    });
  }

  const teams = new Map<string, TeamScore>(
    input.teamIds.map((teamId) => [
      teamId,
      { teamId, total: 0, completed: 0, reachedAt: 0, rank: 0 },
    ]),
  );
  for (const a of live) {
    const t = teams.get(a.teamId);
    if (!t) continue;
    t.total += awards.get(a.id)!.points;
    if (a.kind === "milestone") t.completed += 1;
    t.reachedAt = Math.max(t.reachedAt, a.createdAt.getTime());
  }

  // Highest total first; ties go to whoever reached that total first; equal totals share a rank.
  const sorted = [...teams.values()].sort(
    (a, b) =>
      b.total - a.total ||
      a.reachedAt - b.reachedAt ||
      input.teamIds.indexOf(a.teamId) - input.teamIds.indexOf(b.teamId),
  );
  sorted.forEach((t, i) => {
    t.rank = i > 0 && sorted[i - 1]!.total === t.total ? sorted[i - 1]!.rank : i + 1;
  });
  return { awards, teams: sorted };
}
