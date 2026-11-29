// Boot: migrate → load theme → seed catalog → start Next + Express on $PORT.

import next from "next";
import { createApp } from "./app";
import { config } from "./config";
import { createDb, createPool } from "./db/client";
import { runMigrations } from "./db/migrate";
import { seedCatalogIfEmpty } from "./services/catalog";
import { loadTheme } from "./theme/load";

async function main(): Promise<void> {
  const c = config();
  const theme = loadTheme(c.THEME);
  const db = createDb(createPool(c.DATABASE_URL));
  await runMigrations(db, c.THEME);
  const seeded = await seedCatalogIfEmpty(db, theme.catalog);
  if (seeded) console.log(`Seeded ${seeded} milestones from the "${c.THEME}" theme`);

  const nextApp = next({ dev: c.NODE_ENV === "development", dir: process.cwd() });
  await nextApp.prepare();
  const handle = nextApp.getRequestHandler();

  createApp({ db, theme, config: c }, (req, res) => handle(req, res)).listen(c.PORT, () => {
    console.log(`${theme.theme.appName} listening on :${c.PORT} (theme "${c.THEME}")`);
  });
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
