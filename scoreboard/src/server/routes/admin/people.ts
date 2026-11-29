// /api/admin/people (contracts/http-api.md; spec 002 scoreboard-integration.md §1).

import { Router } from "express";
import { z } from "zod";
import type { Deps } from "../../app";
import {
  createPerson,
  deletePerson,
  listPeople,
  setGithubStatus,
  updatePerson,
  type PersonFilter,
} from "../../services/people";

const listQuery = z.object({
  filter: z.enum(["needs-username", "not-checked-in", "no-team"]).optional(),
  q: z.string().optional(),
});

export function peopleRouter({ db }: Deps): Router {
  const router = Router();

  router.get("/", async (req, res) => {
    const { filter, q } = listQuery.parse(req.query);
    const rows = await listPeople(db, { filter: filter as PersonFilter | undefined, search: q });
    res.json(
      rows.map((p) => ({
        id: p.id,
        displayName: p.displayName,
        githubUsername: p.githubUsername ?? undefined,
        githubStatus: p.githubStatus,
        checkedIn: p.checkedIn,
        teamId: p.teamId ?? undefined,
      })),
    );
  });

  router.post("/", async (req, res) => {
    res.status(201).json(await createPerson(db, req.body));
  });

  router.patch("/:id", async (req, res) => {
    res.json(await updatePerson(db, req.params.id, req.body));
  });

  // launchpad-admin `invite` writes this back (spec 002 FR-012c).
  router.patch("/:id/github-status", async (req, res) => {
    await setGithubStatus(db, req.params.id, req.body);
    res.status(204).end();
  });

  router.delete("/:id", async (req, res) => {
    await deletePerson(db, req.params.id);
    res.status(204).end();
  });

  return router;
}
