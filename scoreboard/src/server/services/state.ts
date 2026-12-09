// Builds the public view every screen polls (contracts/http-api.md). Unrevealed winners are never
// included (FR-022).

import type { StateView } from "@/lib/types";
import type { Db } from "../db/client";
import type { LoadedTheme } from "../theme/load";
import { awardLabel, loadScores, openFirsts } from "./scores";
import { publicCeremony } from "./winners";

const TICKER_SIZE = 8;

export async function buildState(db: Db, theme: LoadedTheme): Promise<StateView> {
  const scores = await loadScores(db);
  const { settings: s, result } = scores;
  const teamById = new Map(scores.teams.map((t) => [t.id, t]));

  const ticker = scores.awards
    .filter((a) => a.undoneAt === null)
    .slice(-TICKER_SIZE)
    .reverse()
    .map((a) => {
      const t = teamById.get(a.teamId)!;
      const scored = result.awards.get(a.id)!;
      return {
        awardId: a.id,
        teamName: t.name,
        teamColor: t.color,
        label: awardLabel(scores, theme, a),
        points: scored.points,
        order: scored.order,
        at: a.createdAt.toISOString(),
      };
    });

  const active = scores.challenges.find((c) => c.active);

  return {
    rev: s.revision,
    settings: {
      scoringOpen: s.scoringOpen,
      scoringClosesAt: s.scoringClosesAt?.toISOString() ?? null,
      muted: s.muted,
      villageLights: s.villageLights,
      reducedMotion: s.reducedMotion,
    },
    teams: result.teams.map((ts) => {
      const t = teamById.get(ts.teamId)!;
      return {
        id: t.id,
        name: t.name,
        slug: t.slug,
        color: t.color,
        emoji: t.emoji,
        total: ts.total,
        completed: ts.completed,
        rank: ts.rank,
        appUrl: t.appUrl,
        repoUrl: t.repoUrl,
      };
    }),
    ticker,
    openFirsts: openFirsts(scores, theme).map(({ completions: _c, ...o }) => o),
    challenge: active
      ? {
          id: active.id,
          title: active.title,
          description: active.description,
          basePoints: active.basePoints,
          endsAt: new Date(active.startedAt.getTime() + active.durationMin * 60_000).toISOString(),
        }
      : null,
    ceremony: await publicCeremony(db, theme, scores),
  };
}
