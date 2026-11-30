# Implementation Plan: Practice Planning Center (mock PCO API)

**Branch**: `main` | **Date**: 2026-11-30 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/005-pco-mock-api/spec.md`

## Summary

A stand-in for Planning Center's API that teams bring into their own repo when an idea needs
church data. It answers every one of the 1,158 documented addresses across PCO's eight products
in PCO's exact JSON:API shape, with Celebration Church's public facts and invented people.

It is **one dependency-free Node program** that compiles PCO's own published OpenAPI documents
into a catalog and serves editable JSON data files from memory. It ships from a new public repo,
`Celebration-Dev-Connect/pco-practice-api`, as an `npx`-runnable package and a small container
image.

`pco init` adds it to a team repo: the team's data files, a one-page guide, a client example and
test for the Node or Python starter, and a two-line Dockerfile change. The Dockerfile change runs
the stand-in on loopback inside the team's single container. The team template's only change is
a section in `AGENTS.md` that points to the stand-in.

## Technical Context

**Language/Version**: Node 24, plain ESM JavaScript with `// @ts-check` + JSDoc (no build step;
`npx` can't run `.ts` from `node_modules`). Client examples in TypeScript (Node starter) and
Python 3.12 (Python starter).

**Primary Dependencies**: none at runtime (`node:http`, `node:fs`, `node:crypto`). Dev:
TypeScript (type-check only), Vitest-free `node --test` for tests.

**Storage**: JSON data files in the team's repo (`pco-data/`), loaded into memory; writes are in
memory only.

**Testing**: `node --test` unit tests (query parsing, store, validation, nested resolution); a
conformance test validating 30 seeded operations against the OpenAPI response schemas; an
integration test of `init` on fixture Node/Python/BYO repos; the starters' own tests start the
stand-in.

**Target Platform**: Linux containers (glibc, amd64/arm64) inside team apps on the Launchpad;
macOS/Windows/Linux laptops via `npx` or Docker.

**Project Type**: CLI + HTTP service (mock API), distributed as a package and a container image.

**Performance Goals**: start < 5 s with the full invented church; typical request < 50 ms; ~60 MB
memory inside a team container (well within the 512 MB task).

**Constraints**: zero runtime dependencies; never contacts real PCO; loopback-only inside team
containers; must not change the Launchpad's one-container `$PORT` contract or the template's
protected files (`launchpad`, `deploy.yml`, `AGENTS.md` integrity check: `AGENTS.md` changes only
through the template itself).

**Scale/Scope**: 8 products, 1,158 paths, 1,733 operations (625 writes); ~30 record types with
invented data (~5,000 records); used by ~4–5 teams on the day, reusable afterwards.

## Constitution Check

| Principle | Gate | Status |
|---|---|---|
| I. Community Over Code | Doesn't discourage helping; optional tool | ✅ |
| II. Keep It Stupid Simple | One process, no extra services; inside the team's one container; no accounts | ✅ One process, no database, no queue. The generic engine is the simple option: per-path code would mean 1,154 handlers. |
| III. Humans Verify | No scoring impact | ✅ n/a |
| IV. Disposable By Design | No AWS resources; no PII collected | ✅ Data is invented (FR-008). The stand-in repo outlives the event by design (spec Assumptions); it's a public tool, not event infrastructure, so there's nothing to tear down. |
| V. Your Own Stack and Your Own AI | Works for any stack; tool-neutral agent instructions; nothing requires AI | ✅ HTTP stand-in usable from any language; `AGENTS.md` section is tool-neutral; every step is a plain command; doesn't touch the Launchpad contract. |
| VI. Theme Is a Costume | No holiday wording in code/API | ✅ Repo and API are theme-neutral. Church facts live in `church.json` and the data files only. |
| VII. Two Hosts Can Run It | Nothing to operate on the day | ✅ Teams run it themselves. Hosts only publish the repo and image beforehand. |
| Build Constraints: standard stack | Node 24 + TS + Express/Next + Postgres | ⚠ Deviation (see Complexity Tracking): no Express, Next, Postgres, or Compose. |
| Development Workflow | Small conventional commits per artifact/task | ✅ |
| Event RSVP Data | Not touched | ✅ n/a |

Post-design re-check (after Phase 1): unchanged. The only deviation is the stack one, justified
below.

## Project Structure

### Documentation (this feature)

```text
specs/005-pco-mock-api/
├── spec.md
├── plan.md              # this file
├── research.md          # R1–R10
├── data-model.md        # catalog, data files, store, credentials
├── quickstart.md        # scenarios 1–7
├── contracts/
│   ├── http-api.md      # request/response rules and known differences
│   ├── cli-and-image.md # pco / check / init / with-pco, image layout, Dockerfile patch, repo layout
│   └── team-integration.md  # AGENTS.md section, files init adds, PCO.md outline
└── checklists/requirements.md
```

### Source Code

Two repos are touched:

```text
pco-practice-api/                      # NEW repo: Celebration-Dev-Connect/pco-practice-api
├── README.md  PCO.md  AGENTS.md  LICENSE  package.json  Dockerfile
├── src/        cli.mjs server.mjs catalog.mjs store.mjs query.mjs validate.mjs errors.mjs init.mjs
├── scripts/    build-catalog.mjs generate-data.mjs church.json with-pco pco
├── catalog.json
├── openapi/    people-2026-10-05.json … publishing-2024-03-25.json
├── pco-data/   <product>/<Type>.json (invented church)
├── examples/   node/ (pco.ts, pco.test.ts)  python/ (pco.py, test_pco.py)  byo.md
├── tests/      *.test.mjs, conformance.test.mjs, init.test.mjs, fixtures/
└── .github/workflows/  ci.yml (check, test, type-check)  release.yml (image to GHCR on tag)

celebration-hackathon/                 # THIS repo
├── launchpad/template/AGENTS.md       # + "Planning Center (PCO) data" section
├── launchpad/template/tests/          # + test that the section exists and names no credentials
└── specs/005-pco-mock-api/            # these docs
```

**Structure Decision**: The engine, data, image, and guide live in the new repo (spec Q3:
reusable, not vendored). This repo only gains the `AGENTS.md` pointer and its test, published to
`launchpad-template` with the existing `publish-template` command.

## Phases (for /speckit-tasks)

1. **Repo and catalog**: create the repo; `build-catalog.mjs` downloads the eight pinned OpenAPI
   documents into `openapi/` and compiles `catalog.json`. Test: route count 1,158, operation count
   1,733.
2. **Engine (read)**: store, nested resolution, query (`where`, `order`, `include`, `per_page`,
   `offset`, `fields`), JSON:API rendering, auth, User-Agent, rate limit, versions, errors.
   Conformance test.
3. **Data**: `church.json`, seeded generator, validator (`pco check`), committed `pco-data/`.
4. **Engine (write)**: create, update, delete, actions, reset; read-only products.
5. **Delivery**: `cli.mjs`, `with-pco`, Dockerfile, release workflow to GHCR, `npx` entry.
6. **Init and examples**: `init.mjs` (data, guide, starter examples and tests, Dockerfile patch,
   BYO instructions), fixtures tests.
7. **Guide**: `PCO.md` per contracts/team-integration.md, `README.md`, repo `AGENTS.md`.
8. **Template pointer**: `AGENTS.md` section + test here; publish the template.
9. **Validation**: quickstart scenarios 1–7, including one real deploy of each starter and the
   agent trials.

## Complexity Tracking

| Violation | Why needed | Simpler alternative rejected because |
|---|---|---|
| Not the standard stack (no Express 5, Next.js, PostgreSQL, Compose) | The stand-in must run inside any team's container and via `npx` with nothing to install. Express adds dependencies; a database or Compose stack would break the one-container contract. | Standard stack: needs `npm install` and a database per team, can't be copied into a Python or Go container as one folder. |
| Plain JS instead of TypeScript source | `npx` installs into `node_modules`, where Node won't strip types. | TS + build step: adds a build pipeline and a `dist/` to keep in sync, for no runtime gain. |
| A second repo | Spec Q3: reusable beyond the hackathon and brought in only when needed. | Vendoring into the template: every team carries it, and it can't be reused elsewhere. |
