// The projector's celebration feed (research R4): award events after an id, with a derived level,
// plus short-lived host commands (skip / replay). Undone awards never celebrate.

import { and, desc, eq, gt, gte, inArray, isNotNull } from "drizzle-orm";
import type { Announcement, CelebrationEvent, CelebrationLevel, ProjectorFeed } from "@/lib/types";
import type { Db } from "../db/client";
import { award, event, projectorCommand } from "../db/schema";
import { AppError } from "../middleware/errors";
import type { LoadedTheme } from "../theme/load";
import { bump } from "./revision";
import { awardLabel, loadScores, type Scores } from "./scores";

export const COMMAND_TTL_MS = 30_000;
const UNDO_WINDOW_MS = 5 * 60_000;

function levelFor(
  scores: Scores,
  a: Scores["awards"][number],
  order: number | null,
  points: number,
): CelebrationLevel | "none" {
  if (a.kind === "bonus") return points > 0 ? "toast" : "none";
  if (order === 1) {
    const m =
      a.kind === "milestone" ? scores.milestones.find((x) => x.id === a.milestoneId) : undefined;
    return m?.level === "big" ? "grand" : "full";
  }
  if (order === 2) return "banner";
  return "toast";
}

function toEvent(
  scores: Scores,
  theme: LoadedTheme,
  eventId: number,
  a: Scores["awards"][number],
): CelebrationEvent | undefined {
  const t = scores.teams.find((x) => x.id === a.teamId);
  const scored = scores.result.awards.get(a.id);
  if (!t || !scored || a.undoneAt) return undefined;
  const level = levelFor(scores, a, scored.order, scored.points);
  if (level === "none") return undefined;
  let firstPlace: CelebrationEvent["firstPlace"];
  if (scored.order === 1 && a.kind === "milestone") {
    firstPlace = { kind: "milestone", presetId: a.milestoneId ?? undefined };
  } else if (scored.order === 1 && a.kind === "challenge") {
    const challenge = scores.challenges.find((row) => row.id === a.challengeId);
    firstPlace = { kind: "stuffer", presetId: challenge?.presetId ?? undefined };
  }
  return {
    id: eventId,
    level,
    team: { id: t.id, name: t.name, color: t.color, emoji: t.emoji },
    label: awardLabel(scores, theme, a),
    points: scored.points,
    order: scored.order,
    firstPlace,
  };
}

export async function projectorFeed(
  db: Db,
  theme: LoadedTheme,
  after: number,
): Promise<ProjectorFeed> {
  const [max] = await db.select({ id: event.id }).from(event).orderBy(desc(event.id)).limit(1);
  const maxId = max?.id ?? 0;
  const since = new Date(Date.now() - COMMAND_TTL_MS);
  const commandRows = await db
    .select()
    .from(projectorCommand)
    .where(gte(projectorCommand.createdAt, since))
    .orderBy(projectorCommand.id);
  const newRows =
    after < maxId
      ? await db.select().from(event).where(gt(event.id, after)).orderBy(event.id).limit(50)
      : [];
  const replayIds = commandRows.filter((c) => c.eventId).map((c) => c.eventId!);
  const undoneRows = await db
    .select({ id: event.id })
    .from(event)
    .innerJoin(award, eq(award.id, event.awardId))
    .where(
      and(isNotNull(award.undoneAt), gte(award.undoneAt, new Date(Date.now() - UNDO_WINDOW_MS))),
    );

  if (newRows.length === 0 && replayIds.length === 0) {
    return {
      events: [],
      commands: commandRows.map((c) => ({
        id: c.id,
        action: c.action,
        announcement: c.payload ?? undefined,
      })),
      undone: undoneRows.map((r) => r.id),
      maxId,
    };
  }
  const scores = await loadScores(db);
  const awardById = new Map(scores.awards.map((a) => [a.id, a]));
  const eventAward = new Map<number, number>(newRows.map((r) => [r.id, r.awardId]));
  if (replayIds.length) {
    for (const r of await db.select().from(event).where(inArray(event.id, replayIds)))
      eventAward.set(r.id, r.awardId);
  }
  const build = (id: number) => {
    const a = awardById.get(eventAward.get(id)!);
    return a ? toEvent(scores, theme, id, a) : undefined;
  };
  return {
    events: newRows.map((r) => build(r.id)).filter((e): e is CelebrationEvent => !!e),
    commands: commandRows.map((c) => ({
      id: c.id,
      action: c.action,
      event: c.eventId ? build(c.eventId) : undefined,
      announcement: c.payload ?? undefined,
    })),
    undone: undoneRows.map((r) => r.id),
    maxId,
  };
}

export type ProjectorCommandInput =
  | { action: "skip" }
  | { action: "replay"; awardId: number }
  | { action: "announce"; presetId: string }
  | {
      action: "announce";
      title: string;
      subtitle?: string;
      emoji?: string;
      sound?: Announcement["sound"];
    };

export async function sendProjectorCommand(
  db: Db,
  theme: LoadedTheme,
  input: ProjectorCommandInput,
) {
  return db.transaction(async (tx) => {
    let eventId: number | undefined;
    let payload: Announcement | undefined;
    if (input.action === "replay") {
      const [row] = await tx
        .select({ id: event.id })
        .from(event)
        .where(eq(event.awardId, input.awardId))
        .limit(1);
      if (!row) throw new AppError(404, "That award has no celebration to replay.");
      eventId = row.id;
    } else if (input.action === "announce") {
      if ("presetId" in input) {
        const preset = theme.theme.announcements.find((a) => a.id === input.presetId);
        if (!preset) throw new AppError(404, "Unknown announcement preset.");
        payload = {
          presetId: preset.id,
          emoji: preset.emoji,
          title: preset.title,
          subtitle: preset.subtitle || undefined,
          sound: preset.sound,
        };
      } else {
        payload = {
          emoji: input.emoji?.trim() || "📣",
          title: input.title,
          subtitle: input.subtitle?.trim() || undefined,
          sound: input.sound ?? "first",
        };
      }
    }
    const [cmd] = await tx
      .insert(projectorCommand)
      .values({ action: input.action, eventId, payload })
      .returning();
    await bump(tx);
    return cmd!;
  });
}
