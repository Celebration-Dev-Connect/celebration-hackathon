# Research: Practice Planning Center (mock PCO API)

All findings checked on 2026-11-30 against Planning Center's live developer docs and published
OpenAPI documents. Sources at the end.

## R1. What PCO's API is, precisely

- **Decision**: Emulate PCO's real conventions exactly, as documented below. These are the
  contract every team's code is written against.
- **Facts**:
  - Base `https://api.planningcenteronline.com`; each product under `/<product>/v2/...`
    (`people`, `services`, `groups`, `check-ins`, `giving`, `calendar`, `registrations`,
    `publishing`). `GET /<product>/v2` returns the organization for that product.
  - JSON:API 1.0: `data` (object or array) of `{type, id, attributes, relationships, links}`;
    `included` for `?include=`; collection `meta` has `total_count`, `count`, `next.offset`,
    `prev.offset`, `can_include`, `can_order_by`, `can_query_by`, `parent {id,type}`; `links` has
    `self`, `next`, `prev`. Ids are strings. Times are ISO 8601 UTC (`2026-11-29T19:05:52Z`); dates
    are `YYYY-MM-DD`.
  - Paging: `per_page` 1–100, default 25; `offset`. Offsets above 30,000 are rate-limited harder.
  - Filtering: `where[attr]=v` (case-insensitive equality; `%` at either end = prefix/suffix
    match); `where[attr][gt|gte|lt|lte]=v`; association filters `where[assoc][attr]` with
    `include`; named scopes `filter=<name>` per endpoint. Sorting: `order=attr` or `order=-attr`,
    comma-separated. `include=a,b.c` (two levels with a dot).
  - Writes: `POST` / `PATCH` with `{"data": {"type", "attributes": {...}}}` (relationships by
    `<name>_id` attributes such as `primary_campus_id`); `DELETE` returns 204. Only attributes in
    the endpoint's "assignable on create/update" list are accepted; others give 422.
  - Auth: Personal Access Token as HTTP Basic (`client_id:secret`), or OAuth 2 bearer tokens
    (authorize/token at `/oauth/*`, 2-hour access tokens, scopes per product: `people`, `services`,
    `groups`, `check_ins`, `giving`, `calendar`, `registrations`, `publishing`). A `User-Agent`
    header is required (403 without it).
  - Rate limit: 100 requests / 20 s per user (75 above offset 30,000); every response carries
    `X-PCO-API-Request-Rate-Limit`, `X-PCO-API-Request-Rate-Period`, `X-PCO-API-Request-Rate-Count`;
    429 with `Retry-After` and `{"errors":[{"code":"429","detail":"Rate limit exceeded: 118 of 100
    requests per 20 seconds"}]}`. Docs say never hard-code these values.
  - Errors: `{"errors":[{...}]}` with 400, 401, 403, 404, 409, 422, 429, 500, 503; the OpenAPI
    documents give the exact error schemas (`UnauthorizedError`, `ForbiddenAttributeError`,
    `ValidationError`, …).
  - Versions: per product, dated, chosen per request with `X-PCO-API-Version: YYYY-MM-DD`
    (resolves to the latest version on or before that date), else the app's default.
  - Webhooks: POSTed `EventDelivery` documents (`name` like `people.v2.events.person.updated`,
    `attempt`, `payload` as a JSON string), signed `X-PCO-Webhooks-Authenticity` = hex
    HMAC-SHA256 of the raw body with the subscription's secret; 16 retries; 410 deactivates.

## R2. Source of truth: PCO's published OpenAPI documents

- **Decision**: Build everything from the OpenAPI 3.1 document PCO publishes per product and
  version at `https://api.planningcenteronline.com/<product>/v2/open_api/<version>` (public, no
  credentials). Pinned versions:

  | Product | Version | Paths | Operations | Writes |
  |---|---|---|---|---|
  | People | 2026-10-05 | 288 | 520 | 243 |
  | Services | 2018-11-01 | 272 | 439 | 194 |
  | Groups | 2026-11-10 | 90 | 108 | 24 |
  | Check-Ins | 2025-05-28 | 171 | 171 | 0 (read-only) |
  | Giving | 2019-10-18 | 96 | 162 | 70 |
  | Calendar | 2026-06-22 (latest non-beta) | 150 | 202 | 52 |
  | Registrations | 2025-05-01 | 41 | 41 | 0 (read-only) |
  | Publishing | 2024-03-25 | 50 | 90 | 42 |
  | **Total** | | **1,158** | **1,733** | **625** |

  Calendar's document gained 4 read addresses between research and the first download
  (2026-11-30); the counts above are the downloaded ones that `tests/catalog.test.mjs` checks.

- **Why it works**: each document is complete enough to drive a generic engine with no per-path
  code. For every path it gives the methods; the resource type (`<x>_resource` with `type` enum);
  the attributes and their types (`<x>_attributes`); relationships with target types
  (`relationships.<name>.data.type`); `where[...]` parameters, the `order` enum, the `include`
  enum, `filter` enums; `assignable_on_create` / `assignable_on_update` attribute lists; and the
  collection envelope (including `meta.parent` for nested paths) and error responses.
- **Alternatives**: hand-writing a spec (drifts, weeks of work); Prism or similar mock servers
  (stateless, ignore JSON:API semantics: no real paging, filtering, include, or writes that later
  reads see); recording real PCO responses (needs real data, ruled out by FR-008/FR-015).

## R3. The stand-in: one dependency-free Node engine

- **Decision**: A single Node 24 program in plain ESM JavaScript checked with `// @ts-check` +
  JSDoc (no build step, no npm dependencies) that, at start:
  1. loads a compact **catalog** compiled from the eight OpenAPI documents (R4);
  2. loads the **data files** (R5), validates them against the catalog (FR-007b), and refuses to
     start with a plain message on the first problem;
  3. serves every catalog path generically: lists (filter, order, page), single records, nested
     association paths, to-one association paths, includes, and the writes the catalog allows,
     against an in-memory store that a restart (or `POST /_practice/reset`) returns to the files.
- **Generic resolution of nested paths** (`/people/{person_id}/emails`): the child records whose
  to-one relationship of the parent's type points at the parent id; else the ids the parent record
  lists under that association name in its data file (for to-many links such as
  `households.people`). To-one paths (`/emails/{id}/person`) follow the child's relationship.
- **Action endpoints** (POST paths that aren't collections, e.g. `.../send_email`,
  `.../commit`): accepted and answered with the documented success status and no side effect.
- **Named `filter=` scopes**: accepted if the catalog lists them, not applied; the response carries
  `X-PCO-Practice-Note: filter '<name>' isn't simulated` and the guide says so. Emulating dozens
  of scope rules isn't worth it for one day.
- **Why**: one engine covers 1,158 paths; zero dependencies means it starts anywhere Node runs and
  copies into any container as one folder. Node 24 matches the project's standard stack and the
  Launchpad tooling.
- **Why plain JS, not `.ts`**: Node refuses to strip types from files under `node_modules`
  (`ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING`), which is where `npx` installs packages. Same
  pattern as the Launchpad's `db-provisioner`.
- **Alternatives**: Express/Fastify server (dependencies for no gain); Python (the starters are
  split Node/Python, but Node is already required by the Launchpad tooling); per-language
  libraries (multiplies work by three, violates "reusable across stacks").

## R4. Catalog compiled from OpenAPI

- **Decision**: A script in the stand-in repo (`npm run catalog`) downloads the pinned OpenAPI
  documents into `openapi/<product>-<version>.json` (committed, ~8 MB, for agents and readers,
  FR-011) and compiles `catalog.json` (~1 MB): per product, per path template: methods, resource
  type, parent chain, attributes and types, relationships and target types, where/order/include/
  filter enums, assignable attributes, success statuses. The engine reads only `catalog.json`.
- **Why**: keeps start-up fast and memory low inside team containers; the raw documents stay
  available unchanged for anyone who wants full detail.

## R5. Data files

- **Decision**: `pco-data/<product>/<ResourceType>.json`, each a JSON array of compact records:

  ```json
  { "id": "1001",
    "attributes": { "first_name": "Maya", "last_name": "Okafor", "birthdate": "1991-04-12" },
    "relationships": { "primary_campus": "1", "households": ["301"] } }
  ```

  One file per record type that has data; absent files mean "no records". Relationships use
  PCO's relationship names; a value is an id (to-one) or an array of ids (to-many). Times may be
  written as dates or full ISO strings. `created_at`/`updated_at` default to a fixed seed date if
  omitted. Plain JSON, no comments, so every language and agent can read and write it.
- **Validation** (FR-007b): unknown product/type (file name), unknown attribute, wrong type
  (string/integer/number/boolean/date/date_time/array), duplicate id, relationship name not in the
  catalog, relationship id with no record. Message format:
  `pco-data/people/Email.json record 5003: attribute "adress" isn't a field of Email (did you mean "address"?)`.
- **Why**: readable diffs, easy for agents (one array per type), validation catches agent mistakes
  before a deploy goes live.
- **Alternatives**: full JSON:API documents (verbose, error-prone), YAML (needs a parser
  dependency), SQLite (not hand-editable).

## R6. Invented church data

- **Decision**: A seeded generator (`npm run generate`, fixed seed, run by maintainers only)
  writes the starting `pco-data/` once; the committed files are the source of truth afterwards.
  Public facts come from `church.json`, filled from the church's public website
  ([celebrationedmonton.com](https://celebrationedmonton.com), read 2026-11-30):
  - **Celebration Church**, 7215 Argyll Road, Edmonton, AB T6C 4J2 (one campus).
  - Sunday services 9:00 AM, 10:30 AM, 12:00 PM (in person and live stream).
  - Ministries: Celebration Kids (classes: Babies & Toddlers, Pre-School, Kindergarten, Kids
    Auditorium, The Loft), RIZN Youth (grades 7–12, Fridays 7:00–9:30 PM), Celebration Young
    Adults, Alpha, Freedom, Water Baptism, Sisterhood, Brotherhood, Next Steps.
  - Connect Group types: Faith Groups, Fun Groups, Formation Groups; plus RIZN Youth Connect Groups.
  - Serving teams: Guest Experience (Cafe, Greeting, Hospitality, Parking, Ushers, Shuttles, Sign
    Language), Service & Creative (Environment Design, Film, Graphic Design, Photography,
    Production, Social Media, Worship), Next Generation (Celebration Kids, RIZN Youth Leader, RIZN
    Youth Support Team, Celebration Young Adults), Discipleship (Connect Group Leaders, Next Steps,
    Host Team, Prayer), Operations (Sunday Excellence, Saturday Excellence, Facility Maintenance,
    Groundskeeping, Security).
  - Recent sermon series: Advent ("Let the Light In"), Willing and Able, Vision Sunday 2026, We Are
    Celebration, Not From Around Here, Here Comes Trouble; podcast "Celebration Edmonton Audio
    Podcast".
  - Public events: Water Baptism, Christmas in Edmonton (Dec 23–24), Child Dedication, Kids
    Christmas Concert.
- **People are invented** (FR-008): names from generic first/last name lists mixed by the seeded
  generator, emails `@example.com` / `@example.org` (RFC 2606), phones `780-555-01xx` (the
  fictional 555-0100–0199 range), street addresses on invented streets in Edmonton postal-code
  shape. No staff, pastor, speaker, or member names: speakers are "Guest Speaker" or invented;
  team leaders are invented people.
- **Shape** (FR-006, Q1): 220 people in 85 households; Services: 4 service types (Sunday
  Services, RIZN Youth, Celebration Kids, Special Events), 12 teams with positions, 8 weeks of
  plans with items, 60 songs, plan people with statuses; Groups: 3 group types, 18 groups,
  ~250 memberships, weekly events; Check-Ins: Kids and RIZN events, 6 locations, 12 weeks of
  check-ins; Giving: 5 funds, 12 weekly batches, ~900 donations with designations; Calendar: 24
  events with instances; Registrations: 5 signups with registrations and attendees; Publishing: 1
  channel, 3 series, 16 episodes. Plus each product's Organization and Campus records.
- **Why**: real names and teams make demos feel like home (Q2); a seeded generator keeps ids
  stable for the guide and tests (FR-007).

## R7. Delivery: own repo, published image, one-step add

- **Decision**: New public repo **`Celebration-Dev-Connect/pco-practice-api`** (name generic, not
  hackathon-branded, so it can be reused, Q3). It publishes:
  1. **A container image** `ghcr.io/celebration-dev-connect/pco-practice-api:<version>` (and
     `:latest`), linux/amd64 + arm64, holding `/pco/` = a Node binary, the engine, `catalog.json`,
     the default `pco-data/`, and two scripts: `pco` (run the stand-in) and `with-pco` (start the
     stand-in in the background, wait until it answers, then `exec` the given command).
  2. **The same tree as an npm-runnable package** from GitHub (`npx github:Celebration-Dev-Connect/pco-practice-api ...`),
     for local use where Node exists.
- **Copy-in works for any glibc image**: verified that copying `/usr/local/bin/node` from
  `node:24-slim` into `python:3.12-slim` runs (`v24.22.3`; `libstdc++` present). Alpine/musl
  images need `apk add nodejs` and copy only `/pco/app`; the guide says so.
- **Bringing it into a team repo** (FR-010a, FR-014) — `init` (via `npx` or `docker run`):
  - copies `pco-data/` into the repo (the team's editable copy), and `PCO.md` (the guide);
  - for the Node or Python starter: adds a tiny client example + test (`src/pco.ts` /
    `app/pco.py`), adds `PCO_BASE_URL=http://127.0.0.1:4010` defaults, and patches the starter's
    Dockerfile with two lines:
    `COPY --from=ghcr.io/celebration-dev-connect/pco-practice-api:1 /pco /pco` and
    `COPY pco-data /pco/data`, and prefixes `CMD` with `/pco/with-pco`;
  - for bring-your-own: prints the same lines to add by hand.
  - It never touches the Deploy workflow, `launchpad`, or `AGENTS.md` (template files the deploy
    checks for integrity).
- **Inside the container** the stand-in listens on `127.0.0.1:4010` only (not reachable from the
  internet, FR-014), memory ~60 MB. The app's `$PORT` contract is unchanged.
- **Local**: `npx github:Celebration-Dev-Connect/pco-practice-api` or
  `docker run -p 4010:4010 -v "$PWD/pco-data:/pco/data" ghcr.io/celebration-dev-connect/pco-practice-api`
  serves `http://localhost:4010` with the repo's `pco-data/`.
- **Template change** (spec 002 template, small): `AGENTS.md` gains a "Planning Center data"
  section pointing to the repo, the `init` command, and the rule against real credentials.
- **Alternatives**: vendoring the engine into the template (rejected by Q3); a shared hosted
  stand-in (rejected by the deploy clarification); a second container (breaks the one-container
  contract).

## R8. Practice credentials and limits

- **Decision**: Accept exactly: Basic `pco_practice_app` : `pco_practice_secret`, and Bearer
  `pco_practice_token` (overridable by env `PCO_PRACTICE_*`). Anything else → 401 in PCO's
  layout; no `User-Agent` → 403. Rate limit 100 / 20 s per credential with PCO's headers (env
  `PCO_PRACTICE_RATE_LIMIT=off` to disable while testing). `X-PCO-API-Version` header: the
  response always states the served version in `X-PCO-API-Version`; an earlier or later date is
  accepted (served as the pinned version) and noted in `X-PCO-Practice-Note`.
- **Why**: real client libraries send these headers; teams see the same failure modes as real PCO.

## R9. Ids and writes

- **Decision**: New ids = max numeric id of that type + 1, as strings. Writes are validated against
  `assignable_on_create/update` (422 `ForbiddenAttributeError` otherwise) and attribute types
  (422 `ValidationError`); `<rel>_id` attributes set relationships; `created_at`/`updated_at` set
  to now. Writes are in memory only (FR-009). Read-only products (Check-Ins, Registrations) answer
  writes with 404/405 exactly as their OpenAPI says (no such operation).

## R10. Accuracy check (SC-004)

- **Decision**: A conformance test in the stand-in repo picks 30 operations across all eight
  products (seeded selection, plus fixed must-haves: people list with include, nested emails,
  plan people, group memberships, donations by date, check-ins by event) and validates each
  response against the OpenAPI response schema with a small built-in JSON-schema checker (the
  subset PCO uses: type, enum, properties, items, $ref, oneOf). Runs in CI.
- **SC-005** (real account): a host runs the Node example against their own PCO account by
  changing only `PCO_BASE_URL` / `PCO_APP_ID` / `PCO_SECRET`. Never the church's account.

## Sources

- PCO docs: https://api.planningcenteronline.com/docs/overview/getting-started, /authentication,
  /rate-limiting, /json-api, /errors, /versioning, /webhooks; product references at
  https://api.planningcenteronline.com/docs/apps; developers README
  https://github.com/planningcenter/developers.
- OpenAPI: `https://api.planningcenteronline.com/<product>/v2/open_api/<version>` (versions above).
- Church facts: https://celebrationedmonton.com, /sunday-services, /about/kids, /about/rizn,
  /get-involved/connectgroups, /get-involved/serving-teams, /messages.
- Copy-in test: `node:24-slim` → `python:3.12-slim`, `node -e` ran (local Docker, 2026-11-30).
