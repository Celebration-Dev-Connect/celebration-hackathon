---

description: "Task list for the Practice Planning Center (mock PCO API)"
---

# Tasks: Practice Planning Center (mock PCO API)

**Input**: Design documents from `specs/005-pco-mock-api/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md),
[data-model.md](data-model.md), [contracts/](contracts/), [quickstart.md](quickstart.md)

**Tests**: Included. The spec requires a conformance check (SC-004), a starter test against the
stand-in (FR-013), and start-up validation (FR-007b).

**Where the code goes**: Almost everything is in the **new repo**
`Celebration-Dev-Connect/pco-practice-api`, cloned next to this one at `../pco-practice-api/`.
Paths starting `pco-practice-api/` are in that repo; paths without it are in this repo. Every
source file is plain ESM JavaScript starting with `// @ts-check` (research R3). It has no
runtime dependencies, and tests use `node --test`.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: Which user story this task belongs to (US1, US2, US3, US3b, US4, US5)

---

## Phase 1: Setup

**Purpose**: The new repo, its tooling, and PCO's published API documents.

- [X] T001 Create the public repo `Celebration-Dev-Connect/pco-practice-api` (MIT `LICENSE`, `README.md` stub, `.gitignore` with `node_modules/`), clone it to `../pco-practice-api/`, and add `pco-practice-api/package.json`: `"type": "module"`, `"engines": {"node": ">=24"}`, `"bin": {"pco": "src/cli.mjs"}`, `"files"` covering `src`, `scripts/with-pco`, `catalog.json`, `openapi`, `pco-data`, `examples`, `PCO.md`. Scripts: `test` (`node --test tests/`), `typecheck` (`tsc -p .`), `catalog`, `generate`, `check`. Dev dependencies only: `typescript`, `@types/node`
- [X] T002 [P] Add `pco-practice-api/tsconfig.json` (`allowJs`, `checkJs`, `noEmit`, `strict`, `module`/`moduleResolution` `NodeNext`, `types: ["node"]`, include `src scripts tests`) and `pco-practice-api/.github/workflows/ci.yml` (Node 24: `npm ci`, `npm run typecheck`, `npm test`, `node src/cli.mjs check`)
- [X] T003 [P] Write `pco-practice-api/scripts/build-catalog.mjs` part 1: download the eight pinned OpenAPI documents from `https://api.planningcenteronline.com/<product>/v2/open_api/<version>` into `pco-practice-api/openapi/<product>-<version>.json`, byte-for-byte. Versions: people 2026-10-05, services 2018-11-01, groups 2026-11-10, check-ins 2025-05-28, giving 2019-10-18, calendar 2026-06-22, registrations 2025-05-01, publishing 2024-03-25. Skip a file that already exists unless `--refresh` is passed. Run it and commit `openapi/`

---

## Phase 2: Foundational (blocking prerequisites)

**Purpose**: The catalog, the data loader and validator, the store, and the HTTP skeleton every
story builds on.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

- [X] T004 Write `pco-practice-api/scripts/build-catalog.mjs` part 2: compile `pco-practice-api/catalog.json` per data-model "Catalog".
  - Product: `key`, `version`, `basePath`, `scope`.
  - ResourceType: `type` from `<x>_resource.properties.type.enum[0]`; `attributes` name → `string|integer|number|boolean|date|date_time|array|object` (`format: date` / `date-time` map to `date` / `date_time`); `relationships` name → `{type, many}` from `relationships.<name>.data` (array → many); `assignableOnCreate[]` and `assignableOnUpdate[]` from `<x>_attributes_assignable_on_create/update`.
  - Route: `template`, `kind` = collection | member | to-one | action (from the 200/201 response envelope: `*_collection_envelope` → collection; `*_resource_envelope` whose last segment is an `{id}` param → member, otherwise to-one; POST without a collection envelope → action); `resourceType`; `parents[]` (`{param, type, association}` from the path segments); `methods` → success status; `where[]` with operators; `order[]`, `include[]`, `filter[]` enums (resolving `$ref`s).
  - ErrorShape: per status, from `components.responses`.
  - Key types by product (`check-ins/Event` ≠ `groups/Event`). Output is deterministic (sorted keys) and under ~1.5 MB.
- [X] T005 [P] Test the catalog in `pco-practice-api/tests/catalog.test.mjs`:
  - totals are 1,158 routes and 1,733 operations (625 writes; Calendar gained 4 read addresses after research);
  - Check-Ins and Registrations have zero writes;
  - `/people/v2/people/{person_id}/emails` is a collection of `Email` with parent `Person`, `where` includes `address`, `order` includes `created_at`;
  - `Person.relationships.primary_campus` is to-one;
  - `/people/v2/people` include enum contains `emails` and `households.people`;
  - `Person.assignableOnCreate` contains `first_name` and `primary_campus_id`.
- [X] T006 Write `pco-practice-api/src/catalog.mjs`: load `catalog.json` once and provide:
  - `matchRoute(method, pathname)` → `{route, params}` or null;
  - `type(product, name)`;
  - `products()`.
- [X] T007 Write `pco-practice-api/src/validate.mjs`, `validateData(dir, catalog)` → `problems[]`, enforcing data-model "Record" rules verbatim:
  - "`id`: string of digits, Required; unique within the file";
  - "`attributes`: Keys MUST be attributes of the file's ResourceType; values MUST match the catalog type (`date` = `YYYY-MM-DD`, `date_time` = ISO 8601)";
  - "`relationships`: Keys MUST be relationship names of the type; values are an id (to-one) or array of ids (to-many), each MUST exist in the target type's file (same product, or `people/Person` for cross-product person links)";
  - unknown product folder or type file name.

  Each problem reads `<file> record <id>: <problem>`, with a "did you mean" for names within edit distance 2. The `church.json` file is ignored.
- [X] T008 [P] Test the validator in `pco-practice-api/tests/validate.test.mjs` using fixtures in `pco-practice-api/tests/fixtures/data-*`:
  - a valid set;
  - one fixture each for: misspelled attribute (with suggestion), wrong type, bad date, duplicate id, unknown relationship name, dangling relationship id, unknown type file;
  - the exact message format.
- [X] T009 Write `pco-practice-api/src/store.mjs`:
  - `loadStore(dir, catalog)`: validate (throw on problems), then index records by `product/type` and id.
  - Derive product-local `Person` records from `people/Person` when a product has none (data-model "Cross-product identity").
  - Default `created_at` / `updated_at` to `2026-11-29T12:00:00Z`.
  - `reset()`.
  - Nested resolution (research R3): `childrenOf(route, params)` uses child records whose to-one relationship of the parent's type points at the parent id, otherwise the ids the parent lists under that association name. `relatedOne(route, params)` handles to-one routes.
- [X] T010 Write `pco-practice-api/src/errors.mjs`: PCO error bodies `{"errors":[{status, code, title, detail, ...}]}` for 400, 401, 403, 404, 422 (`AttributeNotFoundError`, `ForbiddenAttributeError`, `InvalidPayloadError`, `ValidationError`), 429, 500. Field shapes follow the catalog's ErrorShapes.
- [X] T011 Write `pco-practice-api/src/server.mjs` skeleton: `createServer({store, catalog, options})` on `node:http`. It routes via `matchRoute`. Practice auth per data-model "Practice credentials": Basic `pco_practice_app:pco_practice_secret` or Bearer `pco_practice_token`, with env overrides `PCO_PRACTICE_APP_ID`, `PCO_PRACTICE_SECRET`, `PCO_PRACTICE_TOKEN`; anything else is 401. Every response is JSON with `X-PCO-API-Version: <pinned>`. `GET /_practice/health` needs no auth and returns `{"ok":true,"records":n}`. `GET /` returns the practice index of products, versions and credentials. Unknown route → 404.

**Checkpoint**: the catalog compiles, the validator runs, and the server answers `/`, health, and 401/404.

---

## Phase 3: User Story 1 - Build against practice PCO data on a laptop (Priority: P1) 🎯 MVP

**Goal**: Start the stand-in with one command and read invented Celebration Church data in PCO's
exact shape (FR-001–FR-003, FR-006–FR-008, FR-010).

**Independent Test**: quickstart Scenario 1: a people list with `include=emails,phone_numbers`,
a `where` prefix match, the latest Sunday plan, and groups with their type, all in JSON:API with
`meta.total_count` 220 and `links.next`.

### Tests for User Story 1

- [X] T012 [P] [US1] Test query parsing in `pco-practice-api/tests/query.test.mjs`:
  - `per_page`: default 25, above 100 served as 100, below 1 gives 400;
  - `offset` past the end gives empty `data`;
  - `where[attr]`: case-insensitive equality, and `%` prefix/suffix/contains;
  - `where[attr][gt|gte|lt|lte]` on dates and numbers;
  - `where[assoc][attr]`;
  - `order` with `-` and comma lists, unknown attributes give 400;
  - `include`, dotted to two levels, unknown names give 400;
  - `fields[Type]`.
- [X] T013 [P] [US1] Write the conformance test in `pco-practice-api/tests/conformance.test.mjs` with a small JSON-schema checker in `pco-practice-api/tests/schema-check.mjs`. It supports `type`, `enum`, `properties`, `items`, `$ref`, `oneOf`, `additionalProperties: false` (research R10). It runs 30 GET operations against the store over HTTP: a seeded pick across all eight products, plus the must-haves (people with include, nested emails, plan people, group memberships, donations by date, check-ins by event). Each 200 body is validated against that operation's OpenAPI response schema, with 0 differences allowed (SC-004).

### Implementation for User Story 1

- [X] T014 [US1] Write `pco-practice-api/src/query.mjs` against contracts/http-api.md "Reads":
  - `parseQuery(route, searchParams)` returns `{perPage, offset, where[], order[], include[], fields, filter[]}` or a 400 error;
  - `applyQuery(records, parsed, store)`: filter, order (ties by id), and page.
- [X] T015 [US1] Write JSON:API rendering in `pco-practice-api/src/render.mjs`:
  - records: `id` string, `type`, every catalog attribute present (`null` if absent), `relationships` for every catalog relationship (to-one `data` always; to-many when included), `links.self` as a full URL;
  - collections: `data`, `included` (unique), `links {self, next?, prev?}`, `meta {total_count, count, next?.offset, prev?.offset, can_include, can_order_by, can_query_by, parent?}`.
- [X] T016 [US1] Wire reads in `pco-practice-api/src/server.mjs`:
  - collection, member, nested collection (parent missing → 404, `meta.parent` set), and to-one routes;
  - `GET /<product>/v2` returns the product's `Organization`;
  - an accepted `filter=` adds the header `X-PCO-Practice-Note: filter '<name>' isn't simulated`.
- [X] T017 [P] [US1] Write `pco-practice-api/scripts/church.json` with only the public facts from research R6:
  - name, the one Edmonton address, and the 9:00 / 10:30 / 12:00 service times;
  - the ministries and the Kids class names;
  - the Faith / Fun / Formation group types and RIZN Youth Connect Groups;
  - the serving teams by area;
  - the recent sermon series, podcast name, and public events.

  No person names.
- [X] T018 [US1] Write `pco-practice-api/scripts/generate-data.mjs` (seeded PRNG, fixed seed). It reads `church.json` and writes `pco-practice-api/pco-data/<product>/<Type>.json` for exactly the FR-005b types plus each product's `Organization` and `Campus`, at the research R6 "Shape":
  - **People**: 220 people in 85 households. Person 1001 is a stable sample adult. Emails use `@example.com` / `@example.org`; phones are `780-555-0100`…`0199`; streets are invented with Edmonton-style postal codes.
  - **Services**: 4 service types, 12 teams with positions, 8 weeks of plans with items, 60 songs (public-domain hymn titles or invented titles), and plan people with statuses.
  - **Groups**: 3 group types, 18 groups, ~250 memberships, weekly events.
  - **Check-Ins**: Kids and RIZN events, 6 locations, 12 weeks of check-ins.
  - **Giving**: 5 funds, 12 weekly batches, ~900 donations with designations.
  - **Calendar**: 24 events with instances.
  - **Registrations**: 5 signups with registrations and attendees.
  - **Publishing**: 1 channel, 3 series from `church.json`, 16 episodes. Speakers are "Guest Speaker" or invented; no real staff or member names.

  Ids are stable across runs. The script runs validation at the end and fails on any problem.
- [X] T019 [US1] Run `npm run generate`, review the files (no real names, ids stable, all relationships resolve), and commit `pco-practice-api/pco-data/`
- [X] T020 [US1] Write `pco-practice-api/src/cli.mjs`, the default `pco` command per contracts/cli-and-image.md:
  - flags `--data <dir>` (default `./pco-data` if it exists, else the built-in), `--port 4010`, `--host 127.0.0.1`;
  - prints `Practice Planning Center on http://<host>:<port> (N records, data from <dir>)`;
  - invalid data exits 1 with every problem;
  - Ctrl+C exits 0;
  - also `pco check` (exit 0/1, prints `✓ pco-data is valid (N records)`).
- [X] T021 [US1] Make the `npx` entry work: confirm `npx -y github:Celebration-Dev-Connect/pco-practice-api` from an empty folder starts the built-in church in < 5 s (plan "Performance Goals") and `/people/v2/people` answers. Fix any package `files` / `bin` issue. Record the time in `pco-practice-api/README.md`.

**Checkpoint**: quickstart Scenario 1 passes on a laptop; conformance is green.

---

## Phase 4: User Story 2 - Read the PCO guide and let an agent use it (Priority: P1)

**Goal**: One page explains PCO's API, the eight products, and the invented church. Both the
stand-in repo and the team template point agents to it, and both forbid real credentials
(FR-011, contracts/team-integration.md).

**Independent Test**: A coding agent given only a fresh team repo and "list this week's scheduled
volunteers from PCO Services" finds the `AGENTS.md` section, brings the stand-in in, and writes a
request it answers (quickstart Scenario 6).

- [X] T022 [US2] Write `pco-practice-api/PCO.md` with the nine required sections from contracts/team-integration.md, under ~400 lines:
  - every example request is copied from a real run against the built-in data;
  - stable ids come from T019's files;
  - the "Known differences" section comes from contracts/http-api.md;
  - the webhook layout and signature come from research R1.
- [X] T023 [P] [US2] Add `pco-practice-api/tests/guide.test.mjs`: extract every `curl` / path example from `PCO.md`, run it against the built-in data, and expect 2xx. Also check that each product section names its pinned version.
- [X] T024 [P] [US2] Write `pco-practice-api/AGENTS.md` for maintainers: how the catalog and data are produced, the never-real-data rule, test and `check` commands, and "edit `pco-data/` only through files that pass `pco check`". Expand `pco-practice-api/README.md` with a quick start covering npx, Docker, and `init`, plus credentials and settings.
- [X] T025 [US2] Add the "Planning Center (PCO) data" section from contracts/team-integration.md to `launchpad/template/AGENTS.md`, keeping it tool-neutral and leaving the rest unchanged.
- [X] T026 [P] [US2] Add a test in `launchpad/template/tests/agents.test.ts` checking three things: the section exists, it names the `init` command and the repo URL, and it contains the "Never ask for, paste, or use real Planning Center credentials" rule.

**Checkpoint**: `PCO.md` examples all pass, and the template's `AGENTS.md` points to the repo.

---

## Phase 5: User Story 3 - The stand-in runs inside the team's deployed app (Priority: P2)

**Goal**: After `init`, the deployed Node and Python starters run the stand-in on loopback inside
their one container and show the same invented data (FR-013, FR-014, contracts/cli-and-image.md).

**Independent Test**: quickstart Scenario 4. Run `init` in a fresh `--template` repo, deploy, and
see the invented people at the app URL; port 4010 is not reachable from outside.

- [X] T027 [P] [US3] Write `pco-practice-api/scripts/with-pco` (POSIX sh). It starts `/pco/pco --data /pco/data --host 127.0.0.1 --port 4010` in the background, polls `/_practice/health` for up to 10 s, then `exec`s `"$@"`. If the stand-in exits, the container stops (the wrapper waits on both). Also write `pco-practice-api/scripts/pco` (`exec /pco/node /pco/app/src/cli.mjs "$@"`).
- [X] T028 [US3] Write `pco-practice-api/Dockerfile` (multi-stage). Copy `/usr/local/bin/node` from `node:24-slim` to `/pco/node`, the repo to `/pco/app` (`src`, `catalog.json`, `openapi`, `PCO.md`, `examples`), `pco-data` to `/pco/data`, and the two wrappers to `/pco/`. `ENTRYPOINT ["/pco/pco"]`, `CMD ["--host","0.0.0.0"]`, final base `debian:trixie-slim`. Test locally: `docker run -p 4010:4010` serves, and a test `python:3.12-slim` image that does `COPY --from` and runs `/pco/with-pco python -c ...` works (research R7).
- [X] T029 [US3] Add `pco-practice-api/.github/workflows/release.yml`: on a tag `v*`, build linux/amd64 + linux/arm64 with buildx and push `ghcr.io/celebration-dev-connect/pco-practice-api` tagged `<x.y.z>`, `<x>` and `latest`. Make the package public, then tag `v1.0.0`.
- [X] T030 [P] [US3] Write the starter examples:
  - `pco-practice-api/examples/node/pco.ts`: `pcoGet(path)` reading `PCO_BASE_URL`, `PCO_APP_ID`, `PCO_SECRET` with the practice defaults; Basic auth; a `User-Agent`.
  - `pco-practice-api/examples/node/pco.test.ts`: spawns `node <stand-in>/src/cli.mjs --port 0`-style on a free port and expects a people list in JSON:API.
  - `pco-practice-api/examples/python/pco.py` and `examples/python/test_pco.py`: the same with `urllib`, so no new dependency.
  - `pco-practice-api/examples/byo.md`: the Dockerfile lines, including the Alpine variant.
- [X] T031 [US3] Write `pco-practice-api/src/init.mjs` (`pco init [node|python|byo]`) per contracts/cli-and-image.md and contracts/team-integration.md "Files init adds":
  - detect the starter from `.launchpad/manifest.json`;
  - copy the built-in `pco-data/` (only if absent) and `PCO.md`;
  - copy the matching example and test into the starter's paths (`src/pco.ts` + `tests/pco.test.ts`, or `app/pco.py` + `tests/test_pco.py`);
  - append the `PCO_*` lines to `.env.example`;
  - patch the `Dockerfile`: add the two `COPY` lines after the `FROM` and prefix the `CMD` with `/pco/with-pco`;
  - for BYO, print the lines instead;
  - never touch `launchpad`, `.github/workflows/deploy.yml`, or `AGENTS.md`;
  - re-runs change nothing;
  - print what changed and the next command.
- [X] T032 [P] [US3] Test `init` in `pco-practice-api/tests/init.test.mjs` on fixture copies of the template's Node, Python, and BYO starters in `pco-practice-api/tests/fixtures/starter-*`:
  - files added;
  - Dockerfile patched exactly once;
  - protected files untouched;
  - a second run is a no-op.
- [X] T033 [US3] Make the starters' test runs start the stand-in. The added test spawns the stand-in from the repo's `pco-data/`, so in the Deploy workflow's test step it needs only Node (Python runners have it). Verify a broken `pco-data/` fails the copied test.

**Checkpoint**: a fresh Node repo and a fresh Python repo each deploy with the stand-in inside and show invented people.

---

## Phase 6: User Story 3b - Tailor the invented data (Priority: P2)

**Goal**: Teams or their agents edit `pco-data/`, and broken edits are caught before they go live
(FR-007a, FR-007b, SC-007).

**Independent Test**: quickstart Scenario 5. Add 12 people plus links, `check` passes, and they
are served. A misspelled attribute fails `check`, start-up, and the deploy's test step with the
file and record named.

- [X] T034 [US3b] Add an "Editing your data" walkthrough to `pco-practice-api/PCO.md`: record shape, adding a person with an email, adding a group membership and a plan person, and running `check`. Every example is verified by T023's guide test.
- [X] T035 [P] [US3b] Add `pco-practice-api/tests/edit-flow.test.mjs`: copy the built-in data to a temp dir and append 12 people, 12 team positions, and plan people. `check` passes and the server lists them nested under the plan. Then corrupt one record each way (attribute typo, dangling id) and expect `check` exit 1 and start-up exit 1 with the exact `<file> record <id>: <problem>` text.

**Checkpoint**: edits round-trip, and bad edits stop with plain messages.

---

## Phase 7: User Story 4 - Write data and see the effect (Priority: P2)

**Goal**: Creates, updates, and deletes work wherever PCO allows them, and are lost on restart or
reset (FR-009, research R9, contracts/http-api.md "Writes").

**Independent Test**: quickstart Scenario 3. Create a person (201), find them, get 422 for a
non-assignable attribute, get 404 writing to Check-Ins, then reset and they are gone.

- [X] T036 [P] [US4] Add `pco-practice-api/tests/writes.test.mjs`:
  - POST on a collection gives 201 with a new id (max + 1, string), and the record is visible in lists and nested lists;
  - POST on a nested route sets the parent link;
  - `<rel>_id` sets relationships (dangling → 422);
  - PATCH gives 200 and only `assignableOnUpdate` attributes are accepted (others → 422 `ForbiddenAttributeError`, unknown → 422 `AttributeNotFoundError`);
  - type errors → 422 `ValidationError`;
  - DELETE gives 204 and the record leaves lists and relationships;
  - an action route gives 201 with no effect;
  - Check-Ins / Registrations writes → 404;
  - bad JSON → 400;
  - `POST /_practice/reset` gives 204 and restores the files' state.
- [X] T037 [US4] Implement writes in `pco-practice-api/src/store.mjs` (`create`, `update`, `remove`, with `created_at` / `updated_at` set to now) and `pco-practice-api/src/server.mjs` (body parsing, assignable checks, nested parent links, action routes, `/_practice/reset` with practice auth).

**Checkpoint**: Scenario 3 passes.

---

## Phase 8: User Story 5 - Behave like the real thing at the edges (Priority: P3)

**Goal**: User-Agent, rate-limit, and version behaviour match PCO (FR-004, research R8).

**Independent Test**: quickstart Scenario 2. No credentials gives 401, no User-Agent gives 403,
a missing record gives 404, and the 101st request in 20 s gives 429 with `Retry-After` and the
rate headers.

- [X] T038 [P] [US5] Add `pco-practice-api/tests/edges.test.mjs`:
  - 401 bodies;
  - 403 without `User-Agent`;
  - rate headers on every response (`X-PCO-API-Request-Rate-Limit: 100`, `X-PCO-API-Request-Rate-Period: 20 seconds`, `X-PCO-API-Request-Rate-Count`);
  - the 101st request in 20 s gives 429 with `Retry-After` and the PCO body `Rate limit exceeded: 101 of 100 requests per 20 seconds`;
  - counts are separate per credential;
  - `PCO_PRACTICE_RATE_LIMIT=off` disables limiting;
  - `X-PCO-API-Version` is echoed as the pinned version, with `X-PCO-Practice-Note` when a different date was asked for.

  Use an injectable clock.
- [X] T039 [US5] Implement the User-Agent check, the per-credential sliding-window rate limiter (injectable clock, env switch), and version headers in `pco-practice-api/src/server.mjs`.

**Checkpoint**: Scenario 2 passes.

---

## Phase 9: Polish & Cross-Cutting Concerns

- [X] T040 [P] Add a no-real-data audit to `pco-practice-api/tests/audit.test.mjs`. Every email domain is `example.com` / `example.org`. Every phone is in `555-0100`…`0199`. No name appears that also appears on a deny-list file `pco-practice-api/tests/deny-names.txt`; maintainers add any real staff names there locally, and the file is committed empty with a comment. The repo contains no strings matching PCO token shapes (SC-006, FR-008).
- [X] T041 Publish the template from this repo: `npm run admin -- publish-template` (T025's `AGENTS.md` section), after CI is green here.
- [ ] T042 Run quickstart Scenarios 1–5 and 7 for real, including one Node and one Python deploy from a fresh `--template` repo (then delete the test repos). Record timings in `specs/005-pco-mock-api/checklists/quickstart-run-1.md`. Covers SC-001 (< 10 min to a working call), SC-004, SC-006, and SC-007.
- [ ] T043 Run quickstart Scenario 6 (agent trials, 5 prompts) and SC-005 (a host's own PCO account via settings only, never the church's). Record the results in `specs/005-pco-mock-api/checklists/quickstart-run-1.md`.
- [X] T044 Update Caleb's plan doc (the PCO paragraph) with the repo link and the `init` command, and add the stand-in to `docs/launchpad-architecture.md`'s "Where things live".

---

## Dependencies & Execution Order

### Phase dependencies

- **Setup (1)** → **Foundational (2)** → user stories.
- **US1 (3)** is the MVP and blocks the others: they need reads, data, and the CLI.
- **US2 (4)** needs US1's data (for real examples). T025/T026 (template) can start any time after T022's wording is settled.
- **US3 (5)** needs US1. Its examples (T030) need the CLI, and T031 `init` needs `PCO.md` (T022) to copy.
- **US3b (6)** needs US1 (validator from Phase 2, CLI `check`) and T022 (guide).
- **US4 (7)** needs US1. It is independent of US2, US3, and US3b.
- **US5 (8)** needs Phase 2 only, but is best done after US1.
- **Polish (9)** last. T041 needs T025/T026; T042/T043 need everything.

### Within each story

Tests are written first and fail, then implementation, then the checkpoint. One commit per task
in the repo the task touches (constitution "Development Workflow").

## Parallel Opportunities

- **Phase 1**: T002 ∥ T003.
- **Phase 2**: T005 ∥ T008 (tests) alongside T006/T007; T010 ∥ T009.
- **US1**: T012 ∥ T013 ∥ T017 first; then T014 → T015 → T016; T018 → T019 can run beside T014–T016.
- **US2**: T023 ∥ T024 ∥ T026 after T022.
- **US3**: T027 ∥ T030 ∥ T032 (fixtures), then T028 → T029 and T031 → T033.
- **After US1**, US4 (T036–T037) and US5 (T038–T039) can run in parallel with US2/US3.

```text
# Example: start US1 in parallel
T012 query tests          (pco-practice-api/tests/query.test.mjs)
T013 conformance test     (pco-practice-api/tests/conformance.test.mjs)
T017 church facts         (pco-practice-api/scripts/church.json)
```

## Implementation Strategy

### MVP first (US1)

Phases 1–3: a laptop can run `npx … pco` and read the invented church in PCO's exact shape, with
conformance green. **Stop and validate** with quickstart Scenario 1.

### Then, in order of value before Dec 12

1. US2 (guide + `AGENTS.md` pointer) makes it findable by agents.
2. US3 (image + `init` + deploy) makes demos work from the deployed URL.
3. US3b, US4, US5 in any order, then Polish with the real runs.

### Scope guard

If time runs short, ship US1 + US2 + US3 (teams can read data locally and deployed, and agents
find it). Writes (US4) and edge behaviour (US5) are nice-to-haves (spec priorities P2/P3).
