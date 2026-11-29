// Builds the public view every screen polls. Later stories fill in scoring, ticker, challenge, and
// ceremony; for now teams show with zero totals.

import { asc, eq } from "drizzle-orm";
import type { StateView } from "@/lib/types";
import type { Db } from "../db/client";
import { settings, team } from "../db/schema";
import type { LoadedTheme } from "../theme/load";

export async function buildState(db: Db, _theme: LoadedTheme): Promise<StateView> {
  const [s] = await db.select().from(settings).where(eq(settings.id, 1));
  const teams = await db.select().from(team).orderBy(asc(team.createdAt), asc(team.name));
  return {
    rev: s!.revision,
    settings: {
      scoringOpen: s!.scoringOpen,
      scoringClosesAt: s!.scoringClosesAt?.toISOString() ?? null,
      muted: s!.muted,
      reducedMotion: s!.reducedMotion,
    },
    teams: teams.map((t, i) => ({
      id: t.id,
      name: t.name,
      slug: t.slug,
      color: t.color,
      emoji: t.emoji,
      total: 0,
      completed: 0,
      rank: i + 1,
      appUrl: t.appUrl,
      repoUrl: t.repoUrl,
    })),
    ticker: [],
    openFirsts: [],
    challenge: null,
    ceremony: { step: s!.ceremonyStep, revealed: [] },
  };
}
