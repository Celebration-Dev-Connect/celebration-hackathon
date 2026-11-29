// Public routes: projector, attendee phones, AI agents. No passcode (FR-024).

import { Router } from "express";
import type { Deps } from "../app";

export function publicRouter(_deps: Deps): Router {
  return Router();
}
