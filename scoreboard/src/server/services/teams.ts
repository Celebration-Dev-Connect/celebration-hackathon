// Teams are formed from people (US2, FR-001). Slugs follow the Launchpad naming rule, because they
// become repo, service, and database names (spec 002 data-model.md). No GitHub username is needed
// to be on a team or to win anything.

import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { z } from "zod";
import type { DbOrTx, Db } from "../db/client";
import { award, person, team } from "../db/schema";
import { AppError } from "../middleware/errors";
import { bump } from "./revision";

/** Same rule as tools/launchpad-admin/src/lib/naming.ts (kept in sync by tests on both sides). */
export const SLUG_PATTERN = /^[a-z0-9]([a-z0-9-]{0,38}[a-z0-9])?$/;

export function slugify(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");
}

const emoji = z
  .string()
  .trim()
  .refine((s) => [...new Intl.Segmenter().segment(s)].length === 1, "must be a single emoji");

export const teamInput = z.object({
  name: z.string().trim().min(1, "is required").max(40, "must be 40 characters or fewer"),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "must be a #rrggbb color"),
  emoji,
  memberIds: z
    .array(z.string().uuid())
    .min(1, "needs at least one member")
    .max(4, "can have at most 4 members"),
});

export const teamPatch = teamInput.partial();
export const launchpadPatch = z.object({
  repoUrl: z.string().url().nullable().optional(),
  appUrl: z.string().url().nullable().optional(),
});

export function slugFor(name: string): string {
  const slug = slugify(name);
  if (!SLUG_PATTERN.test(slug))
    throw new AppError(400, "That team name can't become a slug: use some letters or digits.");
  if (slug.startsWith("test-")) {
    throw new AppError(
      400,
      'Team names can\'t start with "test": that prefix is reserved for the Launchpad smoke test.',
    );
  }
  return slug;
}

async function assignMembers(tx: DbOrTx, teamId: string, memberIds: string[]) {
  const found = await tx
    .select({ id: person.id, teamId: person.teamId, name: person.displayName })
    .from(person)
    .where(inArray(person.id, memberIds));
  if (found.length !== memberIds.length)
    throw new AppError(400, "Some of those people aren't on the list.");
  const taken = found.find((p) => p.teamId && p.teamId !== teamId);
  if (taken) throw new AppError(409, `${taken.name} is already on another team.`);
  await tx.update(person).set({ teamId: null }).where(eq(person.teamId, teamId));
  await tx.update(person).set({ teamId }).where(inArray(person.id, memberIds));
}

function uniqueViolation(error: unknown): boolean {
  const e = error as { code?: string; cause?: { code?: string } };
  return e?.code === "23505" || e?.cause?.code === "23505";
}

export async function listTeams(db: Db) {
  const teams = await db.select().from(team).orderBy(asc(team.createdAt), asc(team.name));
  const members = await db.select({ id: person.id, teamId: person.teamId }).from(person);
  return teams.map((t) => ({
    ...t,
    memberIds: members.filter((m) => m.teamId === t.id).map((m) => m.id),
  }));
}

export async function createTeam(db: Db, input: z.input<typeof teamInput>) {
  const data = teamInput.parse(input);
  const slug = slugFor(data.name);
  try {
    return await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(team)
        .values({ name: data.name, slug, color: data.color.toLowerCase(), emoji: data.emoji })
        .returning();
      await assignMembers(tx, row!.id, data.memberIds);
      await bump(tx);
      return { ...row!, memberIds: data.memberIds };
    });
  } catch (error) {
    if (uniqueViolation(error)) throw new AppError(409, "A team with that name already exists.");
    throw error;
  }
}

export async function updateTeam(db: Db, id: string, input: z.input<typeof teamPatch>) {
  const data = teamPatch.parse(input);
  try {
    return await db.transaction(async (tx) => {
      const [current] = await tx.select().from(team).where(eq(team.id, id));
      if (!current) throw new AppError(404, "That team doesn't exist.");
      const patch: Partial<typeof team.$inferInsert> = {};
      if (data.name !== undefined) {
        patch.name = data.name;
        patch.slug = slugFor(data.name);
      }
      if (data.color !== undefined) patch.color = data.color.toLowerCase();
      if (data.emoji !== undefined) patch.emoji = data.emoji;
      const [row] = Object.keys(patch).length
        ? await tx.update(team).set(patch).where(eq(team.id, id)).returning()
        : [current];
      if (data.memberIds) await assignMembers(tx, id, data.memberIds);
      await bump(tx);
      return row!;
    });
  } catch (error) {
    if (uniqueViolation(error)) throw new AppError(409, "A team with that name already exists.");
    throw error;
  }
}

export async function setTeamLaunchpad(db: Db, id: string, input: z.input<typeof launchpadPatch>) {
  const data = launchpadPatch.parse(input);
  return db.transaction(async (tx) => {
    const [row] = await tx.update(team).set(data).where(eq(team.id, id)).returning();
    if (!row) throw new AppError(404, "That team doesn't exist.");
    await bump(tx);
    return row;
  });
}

export async function deleteTeam(db: Db, id: string, confirm: boolean) {
  await db.transaction(async (tx) => {
    const [current] = await tx.select().from(team).where(eq(team.id, id));
    if (!current) throw new AppError(404, "That team doesn't exist.");
    const live = await tx
      .select({ id: award.id })
      .from(award)
      .where(and(eq(award.teamId, id), isNull(award.undoneAt)))
      .limit(1);
    if (live.length && !confirm) {
      throw new AppError(409, "This team has points. Confirm to delete it and its awards.");
    }
    await tx.update(person).set({ teamId: null }).where(eq(person.teamId, id));
    await tx.delete(team).where(eq(team.id, id));
    await bump(tx);
  });
}
