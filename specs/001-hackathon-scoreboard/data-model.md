# Data Model: Hackathon Scoreboard

**Feature**: `001-hackathon-scoreboard` · **Date**: 2026-11-29 · PostgreSQL 17 via Drizzle. All
identifiers are theme-neutral (FR-012). Display wording comes from the theme pack, keyed by these ids.

## Tables

### `settings` (exactly one row)

| Column | Type | Rule |
|---|---|---|
| `theme_id` | text | from `THEME` env at startup |
| `multiplier_first` / `_second` / `_rest` | numeric | default 1.5 / 1.25 / 1.0 (FR-004) |
| `scoring_closes_at` | timestamptz null | countdown target (FR-010) |
| `scoring_open` | bool | default true; false refuses awards unless reopened |
| `muted` / `reduced_motion` | bool | mirrored to the projector (FR-019) |
| `ceremony_step` | int null | null = not started; index into the ceremony order (FR-023) |
| `revision` | bigint | bumped by **every** write; clients poll on it (research R2) |

### `person`

| Column | Type | Rule |
|---|---|---|
| `id` | uuid pk | |
| `display_name` | text | 1–60 chars, required |
| `github_username` | text null | `^[A-Za-z0-9-]{1,39}$`, unique when set, stored without `@` |
| `github_status` | enum | `none` · `entered` · `invited` · `in-org` · `not-found`; `entered` when a username is set |
| `checked_in` | bool | default false |
| `team_id` | uuid null → team | at most one team |

No other personal details are stored (FR-000).

### `team`

| Column | Type | Rule |
|---|---|---|
| `id` | uuid pk | |
| `name` | text | 1–40 chars, unique |
| `slug` | text | `^[a-z0-9]([a-z0-9-]{0,38}[a-z0-9])?$`, unique, derived from `name`, not `test-*` |
| `color` | text | `#rrggbb` |
| `emoji` | text | one grapheme |
| `repo_url` / `app_url` | text null | written by `launchpad-admin` or the panel |
| `created_at` | timestamptz | |

Members: 1–4 people (FR-001). No GitHub username is required (FR-001).

### `milestone` (catalog; seeded from the theme pack, then host-editable, FR-003, FR-013b)

| Column | Type | Rule |
|---|---|---|
| `id` | text pk | neutral id, e.g. `first-live-url` |
| `name` | text | neutral name (fallback display) |
| `category_id` | text | neutral id, e.g. `deploy` |
| `base_points` | int | > 0 |
| `hint` | text | how hosts verify it |
| `level` | enum | `normal` · `big` |
| `visible` | bool | hidden milestones can't be awarded |
| `sort` | int | display order |
| `edited` | bool | true once a host edits it; "reload catalog from theme" asks before overwriting |

### `challenge` (one active at a time, FR-009)

| Column | Type | Rule |
|---|---|---|
| `id` | uuid pk | |
| `preset_id` | text null | theme challenge preset it came from, if any |
| `title` / `description` | text | |
| `base_points` | int | > 0; scored with multipliers like a milestone |
| `started_at` | timestamptz | |
| `duration_min` | int | 5–120 |
| `active` | bool | at most one row true (partial unique index) |

### `award` (facts only; points are derived, research R3)

| Column | Type | Rule |
|---|---|---|
| `id` | bigserial pk | insert order breaks same-time ties |
| `team_id` | uuid → team | |
| `kind` | enum | `milestone` · `challenge` · `bonus` |
| `milestone_id` | text null | when `kind = milestone`; unique with `team_id` among non-undone rows (FR-005) |
| `challenge_id` | uuid null | when `kind = challenge`; unique with `team_id` among non-undone rows |
| `bonus_type_id` | text null | when `kind = bonus` (theme list, e.g. `helping-hand`) |
| `bonus_points` | int null | when `kind = bonus`; may be negative; `≠ 0` |
| `reason` | text | required for bonus (FR-006), optional otherwise |
| `created_at` | timestamptz | |
| `undone_at` | timestamptz null | undo = set this (FR-007); never deleted |

**Derived (never stored)**: `order` (1, 2, 3… per milestone/challenge among non-undone awards by
`(created_at, id)`) and `points` (`round(base × multiplier(order))`, or `bonus_points`). A team's
total is the sum, and rank ties go to whoever reached their total first.

### `event` (celebration feed, research R4)

| Column | Type | Rule |
|---|---|---|
| `id` | bigserial pk | the projector plays events in id order, after its `lastEventId` |
| `award_id` | bigint → award | |
| `created_at` | timestamptz | |

The celebration level is derived when served: order 1 → `full` (grander if the milestone level is
`big`), order 2 → `banner`, others and positive bonuses → `toast`, negative bonuses → `none`, undone →
skipped.

### `projector_command`

| Column | Type | Rule |
|---|---|---|
| `id` | bigserial pk | |
| `action` | enum | `skip` · `replay` · `announce` |
| `event_id` | bigint null | for `replay` |
| `payload` | jsonb null | for `announce` (`{emoji, title, subtitle?, sound?}`) |
| `created_at` | timestamptz | the projector ignores commands older than 30 s |

### `award_winner` (ceremony, FR-021–023)

| Column | Type | Rule |
|---|---|---|
| `award_category_id` | text pk | neutral id from the theme, e.g. `judges-pick`, `newcomer`, `door-prize` |
| `team_id` | uuid null | for `judged` |
| `person_id` | uuid null | for `side-prize` (random draw picks a checked-in person) |
| `note` | text null | |
| `revealed_at` | timestamptz null | hidden from projector and phones until set |

`most-points` winners are computed at reveal time, never stored.

### `panel_action` (Launchpad panel audit, FR-031)

| Column | Type | Rule |
|---|---|---|
| `id` | bigserial pk | |
| `team_id` | uuid → team | |
| `action` | enum | `restart` · `take-offline` · `bring-back` · `reset-database` |
| `result` | text | `ok` or the error message |
| `created_at` | timestamptz | no "who" (there are no accounts) |

## State transitions

```text
Scoring:   open ──close (host or time)──▶ closed ──reopen (host)──▶ open
           (closed: award writes refused with "Scoring is closed")

Challenge: none ──post──▶ active (countdown) ──time's up──▶ active ("time's up") ──end──▶ ended
           (late awards allowed while active)

Ceremony:  not started ──start──▶ step 0 ─next─▶ … ─next─▶ last step (most-points, revealed last)
           each step: build-up ──next──▶ revealed (sets revealed_at)

Person:    added ──check in──▶ checked in ──assign──▶ on a team
           github_status: none ─username─▶ entered ─invite─▶ invited ─accept─▶ in-org
                                           entered ─bad name─▶ not-found ─fix─▶ entered
```

## Validation rules (enforced on the server; Zod on every write)

- Awards are refused when scoring is closed, the milestone is hidden, the team already has it
  (non-undone), or the challenge isn't active.
- Bonus awards need a non-empty reason and a non-zero amount between −500 and +500.
- Team slugs come from names via the Launchpad naming rule; `test-*` is rejected (spec 002).
- Deleting a team with non-undone awards needs `confirm: true` and marks its awards undone first.
- Import replaces all event data in one transaction, keeps the theme and catalog, and refuses files
  from a different `schemaVersion`.
