// The whole Express app on a fresh PGlite database, for supertest (research R10).

import request from "supertest";
import { createApp } from "@/server/app";
import { parseConfig } from "@/server/config";
import { seedCatalogIfEmpty } from "@/server/services/catalog";
import { loadTheme } from "@/server/theme/load";
import { testDb } from "./db";

export const PASSCODE = "test-passcode";

export async function testApp(themeId = "default", env: Record<string, string> = {}) {
  const { db, close } = await testDb(themeId);
  const theme = loadTheme(themeId);
  await seedCatalogIfEmpty(db, theme.catalog);
  const config = parseConfig({
    NODE_ENV: "test",
    DATABASE_URL: "pglite://memory",
    SCOREBOARD_PASSCODE: PASSCODE,
    THEME: themeId,
    ...env,
  });
  const app = createApp({ db, theme, config });
  /** A request agent already signed in as a host (cookie). */
  const host = request.agent(app);
  await host.post("/api/host/session").send({ passcode: PASSCODE }).expect(204);
  return { app, db, theme, host, close };
}
