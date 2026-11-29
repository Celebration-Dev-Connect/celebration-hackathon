// Host sign-in and sign-out (contracts/http-api.md § Host: session).

import { Router } from "express";
import type { Deps } from "../app";

export function hostRouter(_deps: Deps): Router {
  return Router();
}
