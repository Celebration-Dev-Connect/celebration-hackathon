// /api/admin/launchpad (US10, FR-030–032). Actions answer 202 and run in the background; their
// outcome shows on the next poll (status and the panel_action log).

import { Router } from "express";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import type { Deps } from "../../app";
import { panelAction, team } from "../../db/schema";
import { AppError } from "../../middleware/errors";
import type { PanelActionKind } from "../../services/launchpad";

const ACTIONS: PanelActionKind[] = ["restart", "take-offline", "bring-back", "reset-database"];
const resetBody = z.object({ confirm: z.string() });

export function launchpadRouter({ db, launchpad }: Deps): Router {
  const router = Router();
  /** Actions in flight, so the panel can show "working…" and refuse double taps. */
  const inFlight = new Map<string, PanelActionKind>();

  router.get("/", async (_req, res) => {
    if (!launchpad?.available) {
      res.json({ available: false, apps: [], recent: [] });
      return;
    }
    const [apps, teams, recent] = await Promise.all([
      launchpad.listApps(),
      db.select({ id: team.id, slug: team.slug, name: team.name }).from(team),
      db
        .select({
          teamId: panelAction.teamId,
          action: panelAction.action,
          result: panelAction.result,
          at: panelAction.createdAt,
        })
        .from(panelAction)
        .orderBy(desc(panelAction.id))
        .limit(20),
    ]);
    const bySlug = new Map(teams.map((t) => [t.slug, t]));
    const nameById = new Map(teams.map((t) => [t.id, t.name]));
    res.json({
      available: true,
      apps: apps.map((a) => ({
        ...a,
        teamId: bySlug.get(a.slug)?.id ?? null,
        teamName: bySlug.get(a.slug)?.name ?? null,
        busy: inFlight.get(a.slug) ?? null,
      })),
      recent: recent.map((r) => ({ ...r, teamName: nameById.get(r.teamId) ?? null })),
    });
  });

  router.get("/:slug/logs", async (req, res) => {
    if (!launchpad?.available) throw new AppError(503, "Launchpad status unavailable here.");
    const lines = await launchpad.logs(
      req.params.slug,
      Math.min(Number(req.query.lines) || 200, 500),
    );
    if (!lines) throw new AppError(404, "No logs yet: this team hasn't deployed.");
    res.type("text").send(lines.join("\n"));
  });

  router.post("/:slug/:action", async (req, res) => {
    const { slug } = req.params;
    const action = req.params.action as PanelActionKind;
    if (!ACTIONS.includes(action)) throw new AppError(404, "Unknown action.");
    if (!launchpad?.available) throw new AppError(503, "Launchpad status unavailable here.");
    const [t] = await db.select({ id: team.id }).from(team).where(eq(team.slug, slug));
    if (!t) throw new AppError(404, "That team isn't on the scoreboard.");
    if (action === "reset-database" && resetBody.parse(req.body ?? {}).confirm !== slug) {
      throw new AppError(400, `Type ${slug} to confirm the database reset.`);
    }
    if (inFlight.has(slug))
      throw new AppError(409, `Still working on ${inFlight.get(slug)} for ${slug}.`);
    inFlight.set(slug, action);
    void launchpad
      .run(slug, action)
      .catch((error) => console.error(`launchpad ${action} ${slug} failed:`, error))
      .finally(() => inFlight.delete(slug));
    res.status(202).json({ action, slug });
  });

  return router;
}
