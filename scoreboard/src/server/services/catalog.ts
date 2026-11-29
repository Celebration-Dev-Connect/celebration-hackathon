// The milestone catalog: seeded from the theme pack on first start; host edits win afterwards
// (FR-003, FR-013b).

import type { Db } from "../db/client";
import { milestone } from "../db/schema";
import type { Catalog } from "../theme/schema";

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
