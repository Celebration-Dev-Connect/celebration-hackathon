// Host-only routes under /api/admin (behind requireHost). Each story adds its router here.

import { Router } from "express";
import type { Deps } from "../../app";
import { hostRsvps } from "../rsvps";
import { awardsRouter } from "./awards";
import { challengesRouter } from "./challenges";
import { dataRouter } from "./data";
import { launchpadRouter } from "./launchpad";
import { milestonesRouter } from "./milestones";
import { peopleRouter } from "./people";
import { projectorRouter, settingsRouter } from "./settings";
import { teamsRouter } from "./teams";
import { ceremonyRouter, winnersRouter } from "./winners";

export function adminRouter(deps: Deps): Router {
  const router = Router();
  router.use("/", dataRouter(deps));
  router.use("/people", peopleRouter(deps));
  router.use("/rsvps", hostRsvps(deps));
  router.use("/teams", teamsRouter(deps));
  router.use("/awards", awardsRouter(deps));
  router.use("/milestones", milestonesRouter(deps));
  router.use("/challenges", challengesRouter(deps));
  router.use("/settings", settingsRouter(deps));
  router.use("/winners", winnersRouter(deps));
  router.use("/launchpad", launchpadRouter(deps));
  router.use("/ceremony", ceremonyRouter(deps));
  router.use("/projector", projectorRouter(deps));
  return router;
}
