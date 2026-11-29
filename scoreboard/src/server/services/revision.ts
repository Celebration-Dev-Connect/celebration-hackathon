// One counter that every write bumps, inside the same transaction. Clients poll `/api/state?rev=N`
// and get `{unchanged: true}` until it moves (research R2).

import { eq, sql } from "drizzle-orm";
import type { DbOrTx } from "../db/client";
import { settings } from "../db/schema";

export async function bump(tx: DbOrTx): Promise<number> {
  const [row] = await tx
    .update(settings)
    .set({ revision: sql`${settings.revision} + 1` })
    .where(eq(settings.id, 1))
    .returning({ revision: settings.revision });
  return row!.revision;
}

export async function currentRevision(db: DbOrTx): Promise<number> {
  const [row] = await db
    .select({ revision: settings.revision })
    .from(settings)
    .where(eq(settings.id, 1));
  return row?.revision ?? 0;
}
