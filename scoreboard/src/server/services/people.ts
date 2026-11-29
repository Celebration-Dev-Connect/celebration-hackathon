// People: added any time, checked in at the door, then put on a team (US2, FR-000). Only a display
// name and an optional GitHub username are stored, nothing else personal.

import { and, asc, eq, ilike, isNull, or, type SQL } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "../db/client";
import { person } from "../db/schema";
import { AppError } from "../middleware/errors";
import { bump } from "./revision";

export const GITHUB_USERNAME = /^[A-Za-z0-9-]{1,39}$/;

const githubUsername = z
  .string()
  .trim()
  .transform((s) => s.replace(/^@/, ""))
  .pipe(z.string().regex(GITHUB_USERNAME, "isn't a valid GitHub username"));

export const personInput = z.object({
  displayName: z.string().trim().min(1, "is required").max(60, "must be 60 characters or fewer"),
  githubUsername: githubUsername.optional().or(z.literal("").transform(() => undefined)),
  checkedIn: z.boolean().optional(),
});

export const personPatch = z.object({
  displayName: z.string().trim().min(1).max(60).optional(),
  githubUsername: githubUsername
    .nullable()
    .optional()
    .or(z.literal("").transform(() => null)),
  checkedIn: z.boolean().optional(),
  teamId: z.string().uuid().nullable().optional(),
});

export const githubStatusInput = z.object({
  githubStatus: z.enum(["none", "entered", "invited", "in-org", "not-found"]),
});

export type PersonFilter = "needs-username" | "not-checked-in" | "no-team";

function uniqueViolation(error: unknown): boolean {
  const e = error as { code?: string; cause?: { code?: string } };
  return e?.code === "23505" || e?.cause?.code === "23505";
}

export async function listPeople(db: Db, opts: { filter?: PersonFilter; search?: string } = {}) {
  const where: SQL[] = [];
  if (opts.filter === "needs-username") where.push(isNull(person.githubUsername));
  if (opts.filter === "not-checked-in") where.push(eq(person.checkedIn, false));
  if (opts.filter === "no-team") where.push(isNull(person.teamId));
  if (opts.search?.trim()) where.push(ilike(person.displayName, `%${opts.search.trim()}%`));
  return db
    .select()
    .from(person)
    .where(where.length ? and(...where) : undefined)
    .orderBy(asc(person.displayName));
}

export async function createPerson(db: Db, input: z.input<typeof personInput>) {
  const data = personInput.parse(input);
  try {
    return await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(person)
        .values({
          displayName: data.displayName,
          githubUsername: data.githubUsername ?? null,
          githubStatus: data.githubUsername ? "entered" : "none",
          checkedIn: data.checkedIn ?? false,
        })
        .returning();
      await bump(tx);
      return row!;
    });
  } catch (error) {
    if (uniqueViolation(error))
      throw new AppError(409, "Someone already has that GitHub username.");
    throw error;
  }
}

export async function updatePerson(db: Db, id: string, input: z.input<typeof personPatch>) {
  const data = personPatch.parse(input);
  try {
    return await db.transaction(async (tx) => {
      const [current] = await tx.select().from(person).where(eq(person.id, id));
      if (!current) throw new AppError(404, "That person isn't on the list.");
      const patch: Partial<typeof person.$inferInsert> = {};
      if (data.displayName !== undefined) patch.displayName = data.displayName;
      if (data.checkedIn !== undefined) patch.checkedIn = data.checkedIn;
      if (data.teamId !== undefined) patch.teamId = data.teamId;
      if (data.githubUsername !== undefined) {
        patch.githubUsername = data.githubUsername;
        const changed =
          (data.githubUsername ?? "").toLowerCase() !==
          (current.githubUsername ?? "").toLowerCase();
        if (data.githubUsername === null) patch.githubStatus = "none";
        else if (changed || current.githubStatus === "none") patch.githubStatus = "entered";
      }
      const [row] = await tx.update(person).set(patch).where(eq(person.id, id)).returning();
      await bump(tx);
      return row!;
    });
  } catch (error) {
    if (uniqueViolation(error))
      throw new AppError(409, "Someone already has that GitHub username.");
    throw error;
  }
}

export async function setGithubStatus(
  db: Db,
  id: string,
  input: z.input<typeof githubStatusInput>,
) {
  const { githubStatus } = githubStatusInput.parse(input);
  return db.transaction(async (tx) => {
    const [row] = await tx
      .update(person)
      .set({ githubStatus })
      .where(eq(person.id, id))
      .returning();
    if (!row) throw new AppError(404, "That person isn't on the list.");
    await bump(tx);
    return row;
  });
}

export async function deletePerson(db: Db, id: string) {
  await db.transaction(async (tx) => {
    const [row] = await tx.delete(person).where(eq(person.id, id)).returning({ id: person.id });
    if (!row) throw new AppError(404, "That person isn't on the list.");
    await bump(tx);
  });
}

/** For the attendee/host views: people who match a name fragment or username. */
export function searchCondition(q: string) {
  return or(ilike(person.displayName, `%${q}%`), ilike(person.githubUsername, `%${q}%`));
}
