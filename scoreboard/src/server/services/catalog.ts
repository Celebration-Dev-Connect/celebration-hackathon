// The milestone catalog: seeded from the theme pack on first start; host edits win afterwards
// (FR-003, FR-013b).

import { eq } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "../db/client";
import { milestone } from "../db/schema";
import { AppError } from "../middleware/errors";
import type { Catalog } from "../theme/schema";
import { bump } from "./revision";

export async function seedCatalogIfEmpty(db: Db, catalog: Catalog): Promise<number> {
  const existing = await db.select({ id: milestone.id }).from(milestone).limit(1);
  if (existing.length > 0) return 0;
  await db.insert(milestone).values(
    catalog.map((m, sort) => ({
      id: m.id,
      name: m.name,
      categoryId: m.category,
      basePoints: m.basePoints,
      hint: m.hint,
      level: m.level,
      sort,
    })),
  );
  return catalog.length;
}

export const milestonePatch = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  basePoints: z.number().int().min(1).max(500).optional(),
  hint: z.string().max(200).optional(),
  level: z.enum(["normal", "big"]).optional(),
  visible: z.boolean().optional(),
});

/** A host edit: marks the row `edited` so a theme reload keeps it (FR-013b). */
export async function editMilestone(db: Db, id: string, input: z.input<typeof milestonePatch>) {
  const data = milestonePatch.parse(input);
  return db.transaction(async (tx) => {
    const [row] = await tx
      .update(milestone)
      .set({ ...data, edited: true })
      .where(eq(milestone.id, id))
      .returning();
    if (!row) throw new AppError(404, "That milestone isn't in the catalog.");
    await bump(tx);
    return row;
  });
}

export const reloadInput = z.object({
  confirm: z.literal(true, { error: "Confirm to reload the catalog from the theme." }),
  overwriteEdited: z.boolean().optional(),
});

/**
 * Re-applies the theme's catalog: adds new milestones and resets changed ones. Host-edited rows are
 * kept unless `overwriteEdited` is also set. Never deletes (awards point at milestone ids).
 */
export async function reloadFromTheme(db: Db, catalog: Catalog, input: unknown) {
  const { overwriteEdited } = reloadInput.parse(input);
  return db.transaction(async (tx) => {
    const current = new Map((await tx.select().from(milestone)).map((m) => [m.id, m]));
    const keptEdited: string[] = [];
    let updated = 0;
    let added = 0;
    for (const [sort, m] of catalog.entries()) {
      const values = {
        name: m.name,
        categoryId: m.category,
        basePoints: m.basePoints,
        hint: m.hint,
        level: m.level,
        sort,
        edited: false,
      };
      const row = current.get(m.id);
      if (!row) {
        await tx.insert(milestone).values({ id: m.id, ...values });
        added++;
      } else if (row.edited && !overwriteEdited) {
        keptEdited.push(m.id);
      } else {
        await tx.update(milestone).set(values).where(eq(milestone.id, m.id));
        updated++;
      }
    }
    await bump(tx);
    return { added, updated, keptEdited };
  });
}
