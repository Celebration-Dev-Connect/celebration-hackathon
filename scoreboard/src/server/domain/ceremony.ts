// The awards ceremony as a pure state machine (FR-023). Steps follow the theme's award order; each
// award gets a build-up step then a reveal step; Most Points is always last and computed from the
// scores. Side prizes already revealed during the day are skipped.

export type AwardType = "most-points" | "judged" | "side-prize";
export type Phase = "buildup" | "revealed";

export interface CeremonyCategory {
  id: string;
  type: AwardType;
  name: string;
}

export interface CeremonyStep {
  categoryId: string;
  phase: Phase;
}

export type CeremonyAction = "start" | "next" | "back" | "reset";

/**
 * The step list. `hasWinner` says which judged/side-prize categories have a winner entered (others
 * are skipped); `revealedEarly` lists side prizes already revealed during the day.
 */
export function buildSteps(
  categories: readonly CeremonyCategory[],
  hasWinner: ReadonlySet<string>,
  revealedEarly: ReadonlySet<string>,
): CeremonyStep[] {
  const included = categories.filter((c) =>
    c.type === "most-points" ? true : hasWinner.has(c.id) && !revealedEarly.has(c.id),
  );
  // Most Points last, whatever order the theme lists it in (the theme schema also enforces this).
  const ordered = [
    ...included.filter((c) => c.type !== "most-points"),
    ...included.filter((c) => c.type === "most-points"),
  ];
  return ordered.flatMap((c) => [
    { categoryId: c.id, phase: "buildup" as const },
    { categoryId: c.id, phase: "revealed" as const },
  ]);
}

/** The next step index (null = not started). Clamped to the list; reset returns to not started. */
export function applyAction(
  step: number | null,
  action: CeremonyAction,
  total: number,
): number | null {
  if (action === "reset" || total === 0) return null;
  if (action === "start") return step ?? 0;
  if (step === null) return null;
  if (action === "next") return Math.min(step + 1, total - 1);
  return Math.max(step - 1, 0);
}

/** Categories whose reveal step is at or before `step`: revealed in the ceremony so far. */
export function revealedSoFar(steps: readonly CeremonyStep[], step: number | null): string[] {
  if (step === null) return [];
  return steps
    .slice(0, step + 1)
    .filter((s) => s.phase === "revealed")
    .map((s) => s.categoryId);
}

export interface RankedTeam {
  teamId: string;
  total: number;
  rank: number;
}

/**
 * Most Points: the leaderboard leader. A shared top total is flagged as a tie; the leader is then
 * the team that reached that total first (the scoring engine's order), so the note can say why.
 */
export function mostPoints(ranked: readonly RankedTeam[]): {
  teamId: string | null;
  tie: boolean;
  tiedWith: string[];
} {
  const leader = ranked[0];
  if (!leader) return { teamId: null, tie: false, tiedWith: [] };
  const tiedWith = ranked
    .slice(1)
    .filter((t) => t.total === leader.total)
    .map((t) => t.teamId);
  return { teamId: leader.teamId, tie: tiedWith.length > 0, tiedWith };
}
