// Award winners, side prizes, the random draw, and the ceremony (US7, FR-021–023). Winners stay
// hidden from public views until revealed. Nothing here changes points.

import { randomInt } from "node:crypto";
import { eq } from "drizzle-orm";
import { z } from "zod";
import type { CeremonyView, RevealedWinner } from "@/lib/types";
import type { Db, DbOrTx } from "../db/client";
import { awardWinner, person, settings, team } from "../db/schema";
import {
  applyAction,
  buildSteps,
  mostPoints,
  revealedSoFar,
  type CeremonyAction,
} from "../domain/ceremony";
import { AppError } from "../middleware/errors";
import type { LoadedTheme } from "../theme/load";
import { bump } from "./revision";
import { loadScores, type Scores } from "./scores";

export const SPOTLIGHT_MS = 20_000;

export const winnerInput = z.object({
  teamId: z.string().uuid().nullable().optional(),
  personId: z.string().uuid().nullable().optional(),
  note: z.string().trim().max(200).nullable().optional(),
});

function category(theme: LoadedTheme, id: string) {
  const c = theme.theme.awardCategories.find((x) => x.id === id);
  if (!c) throw new AppError(404, "That award isn't in the theme.");
  return c;
}

async function ceremonyRunning(tx: DbOrTx) {
  const [s] = await tx
    .select({ step: settings.ceremonyStep })
    .from(settings)
    .where(eq(settings.id, 1));
  return s?.step !== null && s?.step !== undefined;
}

export async function setWinner(db: Db, theme: LoadedTheme, categoryId: string, input: unknown) {
  const c = category(theme, categoryId);
  const data = winnerInput.parse(input);
  if (c.type === "most-points") throw new AppError(400, "Most Points is computed from the scores.");
  if (c.type === "judged" && data.personId) throw new AppError(400, "Judged awards go to a team.");
  if (c.type === "side-prize" && data.teamId)
    throw new AppError(400, "Side prizes go to a person.");
  return db.transaction(async (tx) => {
    if (await ceremonyRunning(tx))
      throw new AppError(409, "The ceremony is running. Reset it to change winners.");
    if (data.teamId) {
      const [t] = await tx.select({ id: team.id }).from(team).where(eq(team.id, data.teamId));
      if (!t) throw new AppError(404, "That team doesn't exist.");
    }
    if (data.personId) {
      const [p] = await tx
        .select({ id: person.id })
        .from(person)
        .where(eq(person.id, data.personId));
      if (!p) throw new AppError(404, "That person isn't on the list.");
    }
    const values = {
      teamId: c.type === "judged" ? (data.teamId ?? null) : null,
      personId: c.type === "side-prize" ? (data.personId ?? null) : null,
      note: data.note ?? null,
    };
    const [row] = await tx
      .insert(awardWinner)
      .values({ awardCategoryId: c.id, ...values })
      .onConflictDoUpdate({ target: awardWinner.awardCategoryId, set: values })
      .returning();
    await bump(tx);
    return row!;
  });
}

/** Random draw from checked-in people (FR-021). Redrawing replaces the pick until it's revealed. */
export async function drawWinner(db: Db, theme: LoadedTheme, categoryId: string) {
  const c = category(theme, categoryId);
  if (c.type !== "side-prize" || !c.randomDraw)
    throw new AppError(400, "That award isn't a random draw.");
  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(awardWinner)
      .where(eq(awardWinner.awardCategoryId, c.id));
    if (existing?.revealedAt) throw new AppError(409, "That prize was already revealed.");
    const pool = await tx.select({ id: person.id }).from(person).where(eq(person.checkedIn, true));
    if (pool.length === 0) throw new AppError(409, "Nobody is checked in yet.");
    const pick = pool[randomInt(pool.length)]!;
    const [row] = await tx
      .insert(awardWinner)
      .values({ awardCategoryId: c.id, personId: pick.id })
      .onConflictDoUpdate({ target: awardWinner.awardCategoryId, set: { personId: pick.id } })
      .returning();
    await bump(tx);
    return row!;
  });
}

/** Reveal one side prize right now, outside the ceremony (FR-022a). */
export async function revealNow(db: Db, theme: LoadedTheme, categoryId: string) {
  const c = category(theme, categoryId);
  if (c.type !== "side-prize")
    throw new AppError(400, "Only side prizes can be revealed on their own.");
  return db.transaction(async (tx) => {
    if (await ceremonyRunning(tx))
      throw new AppError(409, "The ceremony is running: reveal it there.");
    const [w] = await tx.select().from(awardWinner).where(eq(awardWinner.awardCategoryId, c.id));
    if (!w?.personId) throw new AppError(409, "Pick or draw a winner first.");
    const [row] = await tx
      .update(awardWinner)
      .set({ revealedAt: new Date() })
      .where(eq(awardWinner.awardCategoryId, c.id))
      .returning();
    await bump(tx);
    return row!;
  });
}

/** Take back an early reveal (e.g. it went to the wrong person). */
export async function unreveal(db: Db, categoryId: string) {
  return db.transaction(async (tx) => {
    await tx
      .update(awardWinner)
      .set({ revealedAt: null })
      .where(eq(awardWinner.awardCategoryId, categoryId));
    await bump(tx);
  });
}

interface CeremonyData {
  scores: Scores;
  winners: (typeof awardWinner.$inferSelect)[];
  people: (typeof person.$inferSelect)[];
}

async function ceremonyData(db: DbOrTx, scores?: Scores): Promise<CeremonyData> {
  return {
    scores: scores ?? (await loadScores(db)),
    winners: await db.select().from(awardWinner),
    people: await db.select().from(person),
  };
}

function stepsFor(theme: LoadedTheme, d: CeremonyData) {
  const has = new Set(
    d.winners.filter((w) => w.teamId || w.personId).map((w) => w.awardCategoryId),
  );
  const early = new Set(d.winners.filter((w) => w.revealedAt).map((w) => w.awardCategoryId));
  return buildSteps(theme.theme.awardCategories, has, early);
}

function winnerView(theme: LoadedTheme, d: CeremonyData, categoryId: string): RevealedWinner {
  const c = category(theme, categoryId);
  const base: RevealedWinner = { categoryId: c.id, name: c.name, type: c.type };
  const teamView = (id: string | null | undefined) => {
    const t = d.scores.teams.find((x) => x.id === id);
    return t ? { name: t.name, color: t.color, emoji: t.emoji } : undefined;
  };
  if (c.type === "most-points") {
    const mp = mostPoints(d.scores.result.teams);
    return { ...base, team: teamView(mp.teamId), tie: mp.tie };
  }
  const w = d.winners.find((x) => x.awardCategoryId === c.id);
  if (c.type === "judged") return { ...base, team: teamView(w?.teamId), note: w?.note ?? null };
  const p = d.people.find((x) => x.id === w?.personId);
  return {
    ...base,
    person: p ? { displayName: p.displayName, teamName: teamView(p.teamId)?.name } : undefined,
    note: w?.note ?? null,
    revealedAt: w?.revealedAt?.toISOString(),
    drawPool: c.randomDraw
      ? d.people.filter((x) => x.checkedIn).map((x) => x.displayName)
      : undefined,
  };
}

/** The public ceremony view: only revealed winners, ever (FR-022/023). */
export async function publicCeremony(
  db: DbOrTx,
  theme: LoadedTheme,
  scores: Scores,
): Promise<CeremonyView> {
  const d = await ceremonyData(db, scores);
  const steps = stepsFor(theme, d);
  const stepIndex = scores.settings.ceremonyStep;
  const early = d.winners
    .filter((w) => w.revealedAt)
    .sort((a, b) => a.revealedAt!.getTime() - b.revealedAt!.getTime())
    .map((w) => winnerView(theme, d, w.awardCategoryId));
  const inCeremony = revealedSoFar(steps, stepIndex).map((id) => winnerView(theme, d, id));
  const latest = early.at(-1);
  const spotlight =
    latest?.revealedAt && Date.now() - Date.parse(latest.revealedAt) < SPOTLIGHT_MS
      ? latest
      : undefined;

  if (stepIndex === null || !steps[stepIndex]) {
    return { step: null, revealed: early, spotlight };
  }
  const s = steps[stepIndex]!;
  const c = category(theme, s.categoryId);
  return {
    step: {
      index: stepIndex,
      total: steps.length,
      categoryId: c.id,
      name: c.name,
      type: c.type,
      phase: s.phase,
    },
    current: s.phase === "revealed" ? winnerView(theme, d, s.categoryId) : undefined,
    revealed: [...early, ...inCeremony],
  };
}

/** Host view: every category with its (unrevealed) winner, plus the ceremony position. */
export async function hostCeremony(db: Db, theme: LoadedTheme) {
  const d = await ceremonyData(db);
  const steps = stepsFor(theme, d);
  const stepIndex = d.scores.settings.ceremonyStep;
  return {
    categories: theme.theme.awardCategories.map((c) => {
      const w = d.winners.find((x) => x.awardCategoryId === c.id);
      return {
        ...c,
        teamId: w?.teamId ?? null,
        personId: w?.personId ?? null,
        note: w?.note ?? null,
        revealedAt: w?.revealedAt?.toISOString() ?? null,
        preview: winnerView(theme, d, c.id),
      };
    }),
    step: stepIndex,
    steps: steps.map((s) => ({ ...s, name: category(theme, s.categoryId).name })),
  };
}

export async function stepCeremony(db: Db, theme: LoadedTheme, action: CeremonyAction) {
  return db.transaction(async (tx) => {
    const d = await ceremonyData(tx);
    const steps = stepsFor(theme, d);
    const next = applyAction(d.scores.settings.ceremonyStep, action, steps.length);
    await tx.update(settings).set({ ceremonyStep: next }).where(eq(settings.id, 1));
    await bump(tx);
    return { step: next, total: steps.length };
  });
}
