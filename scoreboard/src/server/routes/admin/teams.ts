// /api/admin/teams (contracts/http-api.md; spec 002 scoreboard-integration.md §1).

import { Router } from "express";
import { z } from "zod";
import type { Deps } from "../../app";
import {
  createTeam,
  deleteTeam,
  listTeams,
  setTeamLaunchpad,
  updateTeam,
} from "../../services/teams";

const deleteBody = z.object({ confirm: z.boolean().optional() }).default({});

export function teamsRouter({ db }: Deps): Router {
  const router = Router();

  router.get("/", async (_req, res) => {
    const teams = await listTeams(db);
    res.json(
      teams.map((t) => ({
        id: t.id,
        slug: t.slug,
        name: t.name,
        color: t.color,
        emoji: t.emoji,
        memberIds: t.memberIds,
        repoUrl: t.repoUrl ?? undefined,
        appUrl: t.appUrl ?? undefined,
      })),
    );
  });

  router.post("/", async (req, res) => {
    res.status(201).json(await createTeam(db, req.body));
  });

  router.patch("/:id", async (req, res) => {
    res.json(await updateTeam(db, req.params.id, req.body));
  });

  // launchpad-admin `create-repos` / `status --sync-urls` write these back (spec 002 FR-012, FR-005a).
  router.patch("/:id/launchpad", async (req, res) => {
    await setTeamLaunchpad(db, req.params.id, req.body);
    res.status(204).end();
  });

  router.delete("/:id", async (req, res) => {
    const { confirm } = deleteBody.parse(req.body ?? {});
    await deleteTeam(db, req.params.id, confirm ?? false);
    res.status(204).end();
  });

  return router;
}
