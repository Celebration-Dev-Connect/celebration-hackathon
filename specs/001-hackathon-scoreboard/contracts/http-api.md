# Contract: Scoreboard HTTP API

JSON over HTTPS. Base path `/api`. Every write bumps `settings.revision`. Errors are
`{ "error": "<plain-language message>" }` with a 4xx status code.

**Auth**: Public standings and team details require no session. The team logs endpoint requires an
active DevConnect member session. Hosts use a signed GitHub session in hosted mode or a local passcode
session in offline mode. Launchpad synchronization uses its scoped credential. See the [sign-in
contract](../../003-member-log-access/contracts/log-access.md).

## Public (projector, attendee phones, AI agents)

| Method & path | Returns | Spec |
|---|---|---|
| `GET /api/state?rev=N` | `{unchanged: true}` if `revision == N`; else `{rev, settings, teams[ranked: id, name, slug, color, emoji, total, completed, appUrl, repoUrl], ticker[last 8], challenge, openFirsts[], ceremony{step, revealed[]}}`. Unrevealed winners are never included. | FR-014–016, 020a/b |
| `GET /api/projector/events?after=ID` | `{events: [{id, level, team, label, points, order, firstPlace?}], commands: [{id, action, event?, announcement?}], undone: [id], maxId}` | FR-017–020 |
| `GET /api/teams/:slug` | team detail: members (display names), done / not-done milestones with open-1st/2nd markers, app status | US9 |
| `GET /api/teams/:slug/logs?lines=200` | Signed-in members receive `text/plain`, last N (≤ 500) log lines, credentials redacted. `401` without a valid session, `404` before the first deploy, `503` when unavailable. | FR-020c, spec 003 |
| `GET /theme` | the active theme's public strings, palette, asset URLs, and optional bundled `projectorAudio` manifest | FR-011 |
| `GET /healthz` | `200 ok` (container health check) | |

Projector award events include `team.id`. A first-place award includes
`firstPlace: {kind: "milestone" | "stuffer", presetId?}` for playback from the theme's bundled
audio. Themed preset commands carry `announcement.presetId`. A challenge launch is an announce
command with `announcement.stuffer: true` and uses the active challenge card for its display.

## Host: session

| Method & path | Body → result |
|---|---|
| `POST /api/host/session` | Offline only, `{passcode}` → sets cookie, `204`; `401` on mismatch; 10 tries/min per IP |
| `GET /api/host/session` | Session validity, deployment mode, and GitHub sign-in availability |
| `DELETE /api/host/session` | signs out |

## Host: people & teams (US2, FR-000/001)

| Method & path | Body |
|---|---|
| `POST /api/admin/people` | `{displayName, githubUsername?}` |
| `PATCH /api/admin/people/:id` | any of `{displayName, githubUsername, checkedIn, teamId}` |
| `DELETE /api/admin/people/:id` | |
| `GET /api/admin/people` | `[{id, displayName, githubUsername?, githubStatus, checkedIn, teamId?}]` (spec 002 contract §1) |
| `PATCH /api/admin/people/:id/github-status` | `{githubStatus}` (spec 002 §1) |
| `POST /api/admin/teams` | `{name, color, emoji, memberIds[1–4]}` → slug derived |
| `PATCH /api/admin/teams/:id` | any of `{name, color, emoji, memberIds}` |
| `DELETE /api/admin/teams/:id` | `{confirm: true}` required if the team has awards |
| `GET /api/admin/teams` | `[{id, slug, name, memberIds, repoUrl?, appUrl?}]` (spec 002 §1) |
| `PATCH /api/admin/teams/:id/launchpad` | `{repoUrl?, appUrl?}` (spec 002 §1) |

## Host: scoring (US1, US5, US6)

| Method & path | Body → result |
|---|---|
| `POST /api/admin/awards` | `{teamId, milestoneId}` · `{teamId, challengeId}` · `{teamId, bonusTypeId, points, reason}` → `{id, order?, points}`; `409` duplicate; `423` scoring closed |
| `POST /api/admin/awards/:id/undo` | → recalculated award list for that milestone or challenge |
| `GET /api/admin/awards?teamId=` | full history including undone |
| `PATCH /api/admin/milestones/:id` | `{name?, basePoints?, hint?, level?, visible?}` |
| `POST /api/admin/milestones/reload-from-theme` | `{confirm: true}` |
| `POST /api/admin/challenges` | `{title, description, basePoints, durationMin}` or `{presetId, durationMin}` |
| `POST /api/admin/challenges/:id/end` | |
| `PATCH /api/admin/settings` | `{scoringClosesAt?, scoringOpen?, muted?, villageLights?, reducedMotion?, multipliers?: {first, second, rest}}` (multipliers 1.0–3.0) |
| `POST /api/admin/projector` | `{action: "skip"}`, `{action: "replay", awardId}`, or `{action: "announce", presetId}` / `{action: "announce", title, subtitle?, emoji?, sound?}` |

## Host: ceremony & side prizes (US7)

| Method & path | Body |
|---|---|
| `PUT /api/admin/winners/:awardCategoryId` | `{teamId}` (judged) or `{personId}` (side prize), `{note?}` |
| `POST /api/admin/winners/:awardCategoryId/draw` | random checked-in person (random-draw side prizes); can redraw |
| `POST /api/admin/winners/:awardCategoryId/reveal` | reveal one side prize now, outside the ceremony (FR-022a) |
| `POST /api/admin/ceremony` | `{action: "start" \| "next" \| "back" \| "reset"}` |

## Host: data (US8)

| Method & path | Result |
|---|---|
| `GET /api/admin/export` | `application/json` download `{schemaVersion: 1, exportedAt, settings, people, teams, milestones, challenges, awards, winners}` |
| `POST /api/admin/import` | same shape → replaces event data (FR-029) |
| `POST /api/admin/reset` | `{confirm: "RESET"}` → clears people, teams, awards, challenges, winners, events; keeps catalog, theme, and settings |

## Host: Launchpad panel (US10, FR-030–032)

| Method & path | Result |
|---|---|
| `GET /api/admin/launchpad` | `{available: bool, apps: [{teamId, slug, url?, running, lastDeployAt?, healthy, held, dbBytes?}]}` |
| `POST /api/admin/launchpad/:slug/restart` | `202` |
| `POST /api/admin/launchpad/:slug/take-offline` | `202`; sets `held` and swaps in the paused image |
| `POST /api/admin/launchpad/:slug/bring-back` | `202`; restores `last-image`, clears `held` |
| `POST /api/admin/launchpad/:slug/reset-database` | `{confirm: "<slug>"}` → `202`; db-admin reset, then restart |
| `GET /api/admin/launchpad/:slug/logs` | redacted team logs for a signed-in host |
