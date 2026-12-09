// Export, import, and reset (US8, FR-027–029): move the event between AWS and the backup laptop,
// and clear rehearsal data. Import replaces all event data in one transaction.

import { eq, getTableColumns, sql, type Table } from "drizzle-orm";
import { z } from "zod";
import type { Db, DbOrTx } from "../db/client";
import {
  award,
  awardWinner,
  challenge,
  event,
  milestone,
  panelAction,
  person,
  projectorCommand,
  settings,
  team,
} from "../db/schema";
import { AppError } from "../middleware/errors";
import { bump } from "./revision";

export const SCHEMA_VERSION = 1;

type Row = Record<string, unknown>;

/** Tables in insert order (parents first). */
const TABLES = {
  teams: team,
  people: person,
  milestones: milestone,
  challenges: challenge,
  awards: award,
  winners: awardWinner,
} as const;

export async function exportData(db: Db) {
  const [s] = await db.select().from(settings).where(eq(settings.id, 1));
  const out: Record<string, unknown> = {
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    settings: s,
  };
  for (const [key, table] of Object.entries(TABLES))
    out[key] = await db.select().from(table as Table);
  await db.update(settings).set({ lastExportAt: new Date() }).where(eq(settings.id, 1));
  return out;
}

/** JSON turned timestamps into strings; turn them back into Dates for the timestamp columns. */
function revive(table: Table, rows: Row[]): Row[] {
  const dateKeys = Object.entries(getTableColumns(table))
    .filter(([, c]) => c.columnType === "PgTimestamp")
    .map(([k]) => k);
  return rows.map((r) => {
    const copy = { ...r };
    for (const k of dateKeys)
      if (typeof copy[k] === "string") copy[k] = new Date(copy[k] as string);
    return copy;
  });
}

const exportFile = z.object({
  schemaVersion: z.number(),
  settings: z.record(z.string(), z.unknown()),
  teams: z.array(z.record(z.string(), z.unknown())),
  people: z.array(z.record(z.string(), z.unknown())),
  milestones: z.array(z.record(z.string(), z.unknown())),
  challenges: z.array(z.record(z.string(), z.unknown())),
  awards: z.array(z.record(z.string(), z.unknown())),
  winners: z.array(z.record(z.string(), z.unknown())),
});

async function clearEventData(tx: DbOrTx) {
  await tx.delete(projectorCommand);
  await tx.delete(event);
  await tx.delete(panelAction);
  await tx.delete(awardWinner);
  await tx.delete(award);
  await tx.delete(challenge);
  await tx.delete(person);
  await tx.delete(team);
}

export async function importData(db: Db, input: unknown) {
  const version = (input as { schemaVersion?: unknown })?.schemaVersion;
  if (version !== SCHEMA_VERSION) {
    throw new AppError(
      400,
      `This file is schema version ${String(version)}; this scoreboard reads version ${SCHEMA_VERSION}.`,
    );
  }
  const file = exportFile.parse(input);
  return db.transaction(async (tx) => {
    await clearEventData(tx);
    // The catalog is upserted (keeps host edits made on the other machine; never deletes).
    for (const m of revive(milestone, file.milestones)) {
      await tx
        .insert(milestone)
        .values(m as typeof milestone.$inferInsert)
        .onConflictDoUpdate({
          target: milestone.id,
          set: m as Partial<typeof milestone.$inferInsert>,
        });
    }
    const insert = async (table: Table, rows: Row[]) => {
      if (rows.length) await tx.insert(table).values(revive(table, rows) as never);
    };
    await insert(team, file.teams);
    await insert(person, file.people);
    await insert(challenge, file.challenges);
    await insert(award, file.awards);
    await insert(awardWinner, file.winners);
    await tx.execute(
      sql`select setval(pg_get_serial_sequence('award', 'id'), coalesce((select max(id) from award), 0) + 1, false)`,
    );
    const s = revive(settings, [file.settings])[0]!;
    await tx
      .update(settings)
      .set({
        multiplierFirst: s.multiplierFirst as number,
        multiplierSecond: s.multiplierSecond as number,
        multiplierRest: s.multiplierRest as number,
        scoringClosesAt: (s.scoringClosesAt as Date | null) ?? null,
        scoringOpen: s.scoringOpen as boolean,
        muted: s.muted as boolean,
        villageLights: typeof s.villageLights === "boolean" ? s.villageLights : undefined,
        reducedMotion: s.reducedMotion as boolean,
        ceremonyStep: (s.ceremonyStep as number | null) ?? null,
      })
      .where(eq(settings.id, 1));
    await bump(tx);
    return {
      teams: file.teams.length,
      people: file.people.length,
      awards: file.awards.length,
    };
  });
}

export const resetInput = z.object({
  confirm: z.literal("RESET", { error: "Type RESET to confirm." }),
});

/** Clears the event (after rehearsal); keeps the catalog, theme, and settings. */
export async function resetData(db: Db, input: unknown) {
  resetInput.parse(input);
  await db.transaction(async (tx) => {
    await clearEventData(tx);
    await tx.update(settings).set({ ceremonyStep: null }).where(eq(settings.id, 1));
    await bump(tx);
  });
}
