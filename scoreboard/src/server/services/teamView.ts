// The attendee view of one team (US9): members' display names, done and not-done milestones with
// open 1st/2nd markers, and the app's link and status. No GitHub usernames or other details.

import { asc, eq } from "drizzle-orm";
import type { Db } from "../db/client";
import { person, team } from "../db/schema";
import { AppError } from "../middleware/errors";
import { display, type LoadedTheme } from "../theme/load";
import { loadScores, openFirsts } from "./scores";

export async function teamView(db: Db, theme: LoadedTheme, slug: string) {
  const [t] = await db.select().from(team).where(eq(team.slug, slug));
  if (!t) throw new AppError(404, "No team with that name.");
  const members = await db
    .select({ displayName: person.displayName })
    .from(person)
    .where(eq(person.teamId, t.id))
    .orderBy(asc(person.displayName));
  const scores = await loadScores(db);
  const open = new Map(openFirsts(scores, theme).map((o) => [o.milestoneId, o]));
  const mine = scores.awards.filter((a) => a.teamId === t.id && a.undoneAt === null);
  const done = new Map(mine.filter((a) => a.kind === "milestone").map((a) => [a.milestoneId!, a]));
  const ranked = scores.result.teams.find((x) => x.teamId === t.id)!;
  return {
    name: t.name,
    slug: t.slug,
    color: t.color,
    emoji: t.emoji,
    total: ranked.total,
    rank: ranked.rank,
    appUrl: t.appUrl,
    members: members.map((m) => m.displayName),
    milestones: scores.milestones
      .filter((m) => m.visible)
      .map((m) => {
        const a = done.get(m.id);
        const o = open.get(m.id);
        return {
          id: m.id,
          label: m.edited ? m.name : display(theme.theme, "milestone", m.id, m.name),
          categoryLabel: display(theme.theme, "category", m.categoryId, m.categoryId),
          basePoints: m.basePoints,
          hint: m.hint,
          done: !!a,
          points: a ? (scores.result.awards.get(a.id)?.points ?? 0) : null,
          open: o ? (o.firstOpen ? "1st" : "2nd") : null,
        };
      }),
  };
}
