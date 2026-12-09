// Stocking-stuffer style surprise challenges (US5, FR-008): one active at a time, from a theme
// preset or custom, with a countdown; awards use the normal multipliers.

import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "../db/client";
import { challenge, projectorCommand } from "../db/schema";
import { AppError } from "../middleware/errors";
import type { LoadedTheme } from "../theme/load";
import { bump } from "./revision";

export const challengeInput = z.object({
  presetId: z.string().optional(),
  title: z.string().trim().min(1).max(80).optional(),
  description: z.string().trim().max(300).optional(),
  basePoints: z.number().int().positive().max(500).optional(),
  durationMin: z.number().int().min(5).max(120),
});

function uniqueViolation(error: unknown): boolean {
  const e = error as { code?: string; cause?: { code?: string } };
  return e?.code === "23505" || e?.cause?.code === "23505";
}

export async function postChallenge(
  db: Db,
  theme: LoadedTheme,
  input: z.input<typeof challengeInput>,
) {
  const data = challengeInput.parse(input);
  const preset = data.presetId
    ? theme.theme.challengePresets.find((p) => p.id === data.presetId)
    : undefined;
  if (data.presetId && !preset) throw new AppError(400, "That preset isn't in the theme.");
  const title = data.title ?? preset?.title;
  const basePoints = data.basePoints ?? preset?.basePoints;
  if (!title || !basePoints)
    throw new AppError(400, "A custom challenge needs a title and points.");
  try {
    return await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(challenge)
        .values({
          presetId: preset?.id ?? null,
          title,
          description: data.description ?? preset?.description ?? "",
          basePoints,
          durationMin: data.durationMin,
        })
        .returning();
      await tx.insert(projectorCommand).values({
        action: "announce",
        payload: { title, emoji: "", stuffer: true, presetId: preset?.id, challengeId: row!.id },
      });
      await bump(tx);
      return row!;
    });
  } catch (error) {
    if (uniqueViolation(error))
      throw new AppError(409, "A challenge is already running. End it first.");
    throw error;
  }
}

export async function endChallenge(db: Db, id: string) {
  return db.transaction(async (tx) => {
    const [row] = await tx
      .update(challenge)
      .set({ active: false })
      .where(eq(challenge.id, id))
      .returning();
    if (!row) throw new AppError(404, "That challenge doesn't exist.");
    await bump(tx);
    return row;
  });
}

export async function listChallenges(db: Db) {
  return db.select().from(challenge).orderBy(desc(challenge.startedAt));
}
