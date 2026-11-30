// Event settings: the only event-specific values (Constitution VI). No secrets live here.

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { isValidSlug } from "./naming.ts";

export interface EventSettings {
  prefix: string;
  eventTag: { key: string; value: string };
  region: string;
  org: string;
  /** Numeric GitHub org id: OIDC tokens carry it, and unlike the name it can't be reused. */
  githubOrgId: number;
  templateRepo: string;
  scoreboardUrl: string;
  scoreboardGitHub?: { clientId: string; hostIds: [string, string] };
}

export const DEFAULT_EVENT_PATH = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
  "event.json",
);

export function parseEvent(raw: unknown): EventSettings {
  const e = raw as Partial<EventSettings>;
  const problems: string[] = [];
  if (!e || typeof e !== "object") throw new Error("event.json must be a JSON object");
  if (typeof e.prefix !== "string" || !isValidSlug(e.prefix))
    problems.push("prefix must be a short lowercase slug");
  if (!e.eventTag || typeof e.eventTag.key !== "string" || typeof e.eventTag.value !== "string")
    problems.push("eventTag must be { key, value }");
  if (typeof e.region !== "string" || !/^[a-z]{2}-[a-z]+-\d$/.test(e.region))
    problems.push("region looks wrong");
  if (typeof e.org !== "string" || !e.org) problems.push("org is required");
  if (!Number.isSafeInteger(e.githubOrgId) || (e.githubOrgId as number) <= 0)
    problems.push("githubOrgId must be a positive integer (gh api orgs/<org> --jq .id)");
  if (typeof e.templateRepo !== "string" || !e.templateRepo)
    problems.push("templateRepo is required");
  if (typeof e.scoreboardUrl !== "string")
    problems.push("scoreboardUrl must be a string (may be empty)");
  if (e.scoreboardGitHub !== undefined) {
    const github = e.scoreboardGitHub;
    if (
      typeof github?.clientId !== "string" ||
      !github.clientId ||
      !Array.isArray(github.hostIds) ||
      github.hostIds.length !== 2 ||
      github.hostIds.some((id) => typeof id !== "string" || !/^[1-9]\d*$/.test(id)) ||
      github.hostIds[0] === github.hostIds[1]
    )
      problems.push("scoreboardGitHub needs a clientId and two distinct numeric host IDs");
  }
  if (problems.length) throw new Error(`event.json is invalid: ${problems.join("; ")}`);
  return e as EventSettings;
}

export function loadEvent(path = DEFAULT_EVENT_PATH): EventSettings {
  return parseEvent(JSON.parse(readFileSync(path, "utf8")));
}

export function tagArgs(e: EventSettings): string {
  return `Key=${e.eventTag.key},Value=${e.eventTag.value}`;
}
