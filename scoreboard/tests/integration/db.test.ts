import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { settings } from "@/server/db/schema";
import { testDb } from "../helpers/db";

describe("test database", () => {
  it("applies migrations and creates the single settings row", async () => {
    const { db, close } = await testDb();
    const rows = await db.select().from(settings);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ id: 1, multiplierFirst: 1.5, scoringOpen: true, revision: 0 });
    await expect(db.execute(sql`insert into settings (id) values (2)`)).rejects.toThrow();
    await close();
  });
});
