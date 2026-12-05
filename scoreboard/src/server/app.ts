// The Express app: API routes, theme assets, then Next.js pages. Dependencies are passed in so tests
// can run the whole app against PGlite (research R10).

import path from "node:path";
import cookieParser from "cookie-parser";
import express, { type Request, type Response } from "express";
import type { Config } from "./config";
import type { Db } from "./db/client";
import { errorHandler } from "./middleware/errors";
import { requireHost } from "./middleware/hostAuth";
import { adminRouter } from "./routes/admin";
import { githubAuthRouter } from "./routes/githubAuth";
import { hostRouter } from "./routes/host";
import { publicRouter } from "./routes/public";
import { publicRsvps } from "./routes/rsvps";
import { Launchpad, launchpadSettings } from "./services/launchpad";
import type { LoadedTheme } from "./theme/load";

export interface Deps {
  db: Db;
  theme: LoadedTheme;
  config: Config;
  /** The Launchpad panel; built from config when not given (tests pass a mocked one). */
  launchpad?: Launchpad;
}

export function createApp(
  deps: Deps,
  pageHandler?: (req: Request, res: Response) => unknown,
): express.Express {
  deps.launchpad ??= new Launchpad(deps.db, launchpadSettings(deps.config));
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", true); // behind the Express Mode load balancer
  app.use("/api/rsvp", publicRsvps(deps));
  app.use(express.json({ limit: "5mb" })); // imports can be a few MB
  app.use(cookieParser(deps.config.offlineSessionSecret));

  app.get("/healthz", (_req, res) => {
    res.type("text").send("ok");
  });
  // Public theme info: wording, palette, asset URLs (FR-011). Pages style themselves from this.
  app.get("/theme", (_req, res) => {
    const t = deps.theme.theme;
    res.json({
      id: t.id,
      appName: t.appName,
      eventName: t.eventName,
      palette: t.palette,
      fonts: t.fonts,
      art: t.art,
      sounds: Object.fromEntries(Object.entries(t.sounds).map(([k, v]) => [k, `/theme/${v}`])),
      projectorAudio: deps.theme.projectorAudio,
      strings: t.strings,
      categories: t.categories,
      announcements: t.announcements,
    });
  });
  app.use(
    "/theme/assets",
    express.static(path.join(deps.theme.dir, "assets"), { maxAge: "1h" }),
    (_req, res) => res.sendStatus(404),
  );

  app.use("/api", publicRouter(deps));
  app.use("/api/auth/github", githubAuthRouter(deps.config.github));
  app.use("/api/host", hostRouter(deps));
  app.use("/api/admin", requireHost(deps.config), adminRouter(deps));
  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "Not found" });
  });
  app.use(errorHandler);

  if (pageHandler) app.all(/.*/, (req, res) => pageHandler(req, res));
  return app;
}
