// Public projector and attendee information. Team log text requires a GitHub member session.

import { Router } from "express";
import { eq } from "drizzle-orm";
import type { Deps } from "../app";
import { team } from "../db/schema";
import { currentRevision } from "../services/revision";
import { projectorFeed } from "../services/projector";
import { AppError } from "../middleware/errors";
import { gitHubSession } from "../middleware/githubSession";
import { buildState } from "../services/state";
import { teamView } from "../services/teamView";

const APP_STATUS_TTL_MS = 15_000;
const LOGS_TTL_MS = 5_000;

/** A tiny time-based cache so phones polling every few seconds don't each call AWS. */
function ttlCache<T>(ttlMs: number) {
  const entries = new Map<string, { at: number; value: Promise<T> }>();
  return (key: string, load: () => Promise<T>): Promise<T> => {
    const hit = entries.get(key);
    if (hit && Date.now() - hit.at < ttlMs) return hit.value;
    const value = load();
    entries.set(key, { at: Date.now(), value });
    value.catch(() => entries.delete(key));
    return value;
  };
}

export function publicRouter({ db, theme, launchpad, config }: Deps): Router {
  const router = Router();
  const appStatus = ttlCache<Awaited<ReturnType<NonNullable<typeof launchpad>["app"]>> | null>(
    APP_STATUS_TTL_MS,
  );
  const logCache = ttlCache<string[] | undefined>(LOGS_TTL_MS);

  // Every screen polls this. Unchanged revision → a tiny response (research R2).
  router.get("/state", async (req, res) => {
    res.set("cache-control", "no-store");
    const known = Number(req.query.rev);
    const rev = await currentRevision(db);
    if (Number.isFinite(known) && known === rev) {
      res.json({ unchanged: true, rev });
      return;
    }
    res.json(await buildState(db, theme));
  });

  // The server's clock, so every countdown agrees whatever the device clock says.
  router.get("/time", (_req, res) => {
    res.set("cache-control", "no-store");
    res.json({ now: Date.now() });
  });

  // The projector's celebration feed (FR-017–020, research R4).
  router.get("/projector/events", async (req, res) => {
    res.set("cache-control", "no-store");
    const after = Number(req.query.after);
    res.json(await projectorFeed(db, theme, Number.isFinite(after) ? after : 0));
  });

  // One team for attendee phones (US9).
  router.get("/teams/:slug", async (req, res) => {
    const view = await teamView(db, theme, req.params.slug);
    let app = null;
    if (launchpad?.available) {
      app = await appStatus(view.slug, () => launchpad.app(view.slug)).catch(() => null);
    }
    res.json({
      ...view,
      appUrl: view.appUrl ?? app?.url ?? null,
      app: app ? { status: app.status, lastDeployAt: app.lastDeployAt } : null,
    });
  });

  // Authorize every read, including cached responses.
  router.get("/teams/:slug/logs", async (req, res) => {
    res.set("cache-control", "no-store");
    if (!config.github) throw new AppError(503, "GitHub sign-in for team logs is unavailable.");
    if (!gitHubSession(req, config.github, "logs"))
      throw new AppError(401, "GitHub sign-in required.");
    const slug = req.params.slug;
    if (!/^[a-z0-9-]{1,40}$/.test(slug) || slug === "scoreboard")
      throw new AppError(404, "No team with that name.");
    const [record] = await db.select({ id: team.id }).from(team).where(eq(team.slug, slug));
    if (!record) throw new AppError(404, "No team with that name.");
    if (!launchpad?.available) {
      res.status(503).type("text").send("Logs are unavailable here (no Launchpad access).\n");
      return;
    }
    const requested = Number(req.query.lines);
    const n = Number.isInteger(requested) ? Math.min(Math.max(requested, 1), 500) : 200;
    const lines = await logCache(`${slug}:${n}`, () => launchpad.logs(slug, n));
    if (!lines) {
      res.status(404).type("text").send("No logs yet: this team hasn't deployed.\n");
      return;
    }
    res.type("text").send(lines.join("\n") + (lines.length ? "\n" : ""));
  });

  return router;
}
