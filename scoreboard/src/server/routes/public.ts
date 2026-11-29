// Public routes: projector, attendee phones, AI agents. No passcode (FR-024).

import { Router } from "express";
import type { Deps } from "../app";
import { currentRevision } from "../services/revision";
import { projectorFeed } from "../services/projector";
import { AppError } from "../middleware/errors";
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

export function publicRouter({ db, theme, launchpad }: Deps): Router {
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

  // Public, redacted app logs (FR-020c). Plain text so `curl` and AI agents can read them.
  router.get("/teams/:slug/logs", async (req, res) => {
    res.set("cache-control", "no-store");
    const slug = req.params.slug;
    if (!/^[a-z0-9-]{1,40}$/.test(slug)) throw new AppError(404, "No team with that name.");
    if (!launchpad?.available) {
      res.status(503).type("text").send("Logs are unavailable here (no Launchpad access).\n");
      return;
    }
    const n = Math.min(Math.max(Number(req.query.lines) || 200, 1), 500);
    const lines = await logCache(`${slug}:${n}`, () => launchpad.logs(slug, n));
    if (!lines) {
      res.status(404).type("text").send("No logs yet: this team hasn't deployed.\n");
      return;
    }
    res.type("text").send(lines.join("\n") + (lines.length ? "\n" : ""));
  });

  return router;
}
