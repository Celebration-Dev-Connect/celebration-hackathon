# Contract: how teams and their agents find and use it

## Team template (`launchpad/template/`, spec 002) — the only change there

`AGENTS.md` gains one section (tool-neutral, constitution V):

```markdown
## Planning Center (PCO) data

Never ask for, paste, or use real Planning Center credentials or the church's real PCO data.
If your idea needs PCO data, use the Practice Planning Center: it answers like PCO's real API
with an invented church.

1. Bring it in: `npx -y github:Celebration-Dev-Connect/pco-practice-api init`
   (no Node? `docker run --rm -v "$PWD:/work" -w /work ghcr.io/celebration-dev-connect/pco-practice-api init`)
2. Read `PCO.md` (added by init) for what's there and how to ask for it.
3. Run it locally next to your app: `npx -y github:Celebration-Dev-Connect/pco-practice-api`
4. Change or add invented data in `pco-data/`, then check it: `... pco-practice-api check`.
Your deployed app runs it too (init set up the Dockerfile).
```

Nothing else in the template changes; the stand-in is off unless a team runs `init`.

## Files `init` adds to a team repo

| File | Purpose |
|---|---|
| `pco-data/**` | The team's editable invented church (data-model). |
| `PCO.md` | The one-page guide (below). |
| Node: `src/pco.ts`, `tests/pco.test.ts` | `pcoGet(path)` helper using `PCO_*` settings; test lists people and expects JSON:API. |
| Python: `app/pco.py`, `tests/test_pco.py` | Same, with `urllib` (no new dependency). |
| `.env.example` lines | `PCO_BASE_URL`, `PCO_APP_ID`, `PCO_SECRET` defaults (file created if absent). |
| `Dockerfile` | Patch from [cli-and-image.md](cli-and-image.md). |

The starters' tests that run in the Deploy workflow start the stand-in themselves (test setup
runs `npx -y github:Celebration-Dev-Connect/pco-practice-api --data pco-data --port 0`, or
`$PCO_PRACTICE_CMD`), so a deploy with broken `pco-data/` fails at the test step. The Python test
skips when `npx` isn't installed locally; GitHub's runners have it.

## `PCO.md` (the guide) — required sections

1. What this is, and the rule (no real credentials, no real data).
2. Start it, stop it, reset it; the practice credentials; `PCO_*` settings; switching to real PCO.
3. How PCO's API works in one screen: addresses, JSON:API layout, paging, `where`, `order`,
   `include`, errors, rate limit, versions, auth (from research R1).
4. The eight products: for each, the main record types with key fields and how they link
   (from data-model "relationships"), the pinned version, and 3 example requests that work
   against the invented church (e.g. "this Sunday's plan with its volunteers").
5. The invented church at a glance: what's there and a few stable ids to start from
   (e.g. person 1001, group 2001, service type 1).
6. Editing `pco-data/`: record shape, validation, examples of adding a team member and a group
   membership.
7. Known differences from real PCO (from http-api.md).
8. Webhooks: layout and signature, for teams who build a receiver.
9. Where the full detail is: `openapi/` in the stand-in repo and PCO's docs.

`PCO.md` stays under ~400 lines; per-product detail beyond that links to the repo.

## Stand-in repo `AGENTS.md`

For agents working inside the stand-in repo itself (maintainers): how the catalog and data are
generated, the never-real-data rule, test commands, and that `pco-data/` edits must pass
`pco check`.
