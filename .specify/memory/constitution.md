# Hackathon Platform Constitution: DevConnect Holiday Hackathon 2026

This constitution governs **both** the event (format, rules, scoring, schedule) and every piece of
supporting software (scoreboard, AWS Launchpad, starter templates, AI-agent instructions). When an event
decision and a software decision conflict, these principles decide. The software is meant to be
reused for future hackathons with different themes. This year's event is the Christmas 2026 edition.

## Core Principles

### I. Community Over Code (NON-NEGOTIABLE)

Fellowship, fun, and learning come before software output.

- No rule, scoring mechanic, or tool MAY discourage people from helping each other, hanging out,
  eating together, or taking breaks.
- Helping another team MUST be rewarded (bonus points) and MUST NEVER cost the helper points.
- Every team, including an all-beginner team, MUST be able to earn a meaningful share of points
  from setup and early milestones alone.
- At least one award MUST be decided by judges on things other than points (fellowship, service,
  creativity).

Rationale: the group's purpose is community; the hackathon is the excuse to gather.

### II. Keep It Stupid Simple

Build the smallest thing that works for one day and ~15 people.

- The hosted scoreboard MAY use GitHub sign-in for two purposes: host controls for the designated
  event hosts who are active organization owners, and team app logs for active organization members.
  The offline LAN backup MAY use a local host passcode. Launchpad automation MAY use a separate
  credential limited to the endpoints it needs. The scoreboard MUST keep standings and app status
  publicly viewable and MUST NOT create participant accounts or add a general role system.
- Each piece of software MUST run as one Docker Compose stack (app + database at most, plus a
  reverse proxy if hosted). No queues, caches, or extra services.
- A feature that only matters at 100+ attendees is out of scope.
- When in doubt, a printed sheet, a whiteboard, or a host with a microphone beats software.

Rationale: two hosts with a few evenings each must finish and rehearse everything before Dec 12.

### III. Humans Verify, Software Celebrates

- Milestone completion MUST be verified by a host in person (look at the screen, the URL, the
  commit) and then entered in the scoreboard. No automated GitHub/CI detection this year.
- The recorded entry time establishes completion order (1st, 2nd, …).
- Software's job is to make verified moments feel big: live leaderboard, celebrations, sound.
  Celebrations MUST play automatically after an award so no one has to operate the projector.
- Hosts MUST be able to undo or correct any award in one action.

Rationale: manual verification is trivially reliable at this scale and removes integration risk.

### IV. Disposable By Design

- All AWS resources for the event MUST carry one tag (e.g. `app = devconnect-hackathon`), live in
  one region, and be removable with one documented teardown command.
- Participants MUST NOT be handed long-lived AWS keys. Deploy access MUST come from short-lived
  credentials (e.g. GitHub OIDC from team repos in the DevConnect org) and be revoked at teardown.
- Data collected is limited to display names, team names, and optional GitHub handles. No email,
  phone, or other PII is stored by event software except as allowed in Event RSVP Data below.
  Event data MAY be deleted after the event.

Rationale: nothing here needs to outlive the day; leftovers cost money and create risk.

### V. Bring Your Own Stack and Your Own AI, With a Paved Road

- Participants MAY use any language, framework, or host and MAY demo from their own laptop. Host
  support for off-road stacks is best-effort.
- **Bring your own AI.** Organizers provide no AI subscriptions or API keys. Participants use
  whatever coding agent they already have (Claude Code, GitHub Copilot, Codex, or any other), or
  write code by hand. Nothing in the event or the paved road MAY require AI: every step MUST be
  doable by hand with git, the GitHub website, and the kit's commands.
- The paved road (the AWS Launchpad) MUST require only one contract: a `Dockerfile` that serves
  HTTP on the port in `$PORT` (default 8080).
- The paved road MUST ship as a template repo with starter apps, deploy automation, and
  tool-neutral agent instructions in `AGENTS.md` (the shared standard read by Codex, Copilot, and
  others), so any coding agent can set up, run, deploy, and debug. Tool-specific files (e.g.
  `CLAUDE.md`) MAY exist only as thin pointers to `AGENTS.md` and MUST NOT duplicate or diverge
  from it.
- Not using the paved road MUST NOT block a team from winning any award.

Rationale: freedom for experienced devs, a guaranteed path to "it's live!" for beginners.

### VI. Theme Is a Costume

- Core data and logic (teams, milestones, awards, points, categories) MUST be theme-neutral:
  stable ids and plain fields, with no holiday wording in code, schema, or API names.
- All theme-specific content (display names, flavor text, emoji, colors, fonts, sounds, award
  names, event name) MUST live in one swappable theme pack. Running a different theme MUST need
  no code changes, only a new theme pack and milestone catalog.
- The 2026 theme celebrates the Christian Christmas story (Advent, the Nativity, the Star, the
  shepherds, the Magi), with warm, joyful, church-appropriate tone. The display MUST support mute
  and reduced-motion modes.

Rationale: this event is the first of hopefully many; the costume changes, the body stays.

### VII. Two Hosts Can Run It

- Every event-day task MUST be doable by the two hosts (Chase and Caleb) without a third person;
  helpers are a bonus, not a requirement.
- Software MUST be operable from a host's phone (awarding, timers, announcements).
- Anything that needs constant attention (projector operation, manual timers) MUST be automated
  or removed.

Rationale: there are exactly two hosts, and one of them is also the AWS help desk.

### VIII. First-Timers Have a Great Day

Someone brand new to development, such as a first-year student, MUST be able to have a fun,
engaging day and leave having built and shown something real.

- Nothing attendees must do MAY assume more than: using a browser, a code editor, and a terminal to
  run commands copied from a handout. Everything else (git, GitHub, Docker, AWS, Planning Center)
  MUST be explained where it is first needed or done for them.
- A beginner team following only the handout and a starter app MUST be able to reach the setup
  milestones, including a first live deploy, before lunch, and see them celebrated on the projector.
- Every pitch MUST show its level, and at least two pitches MUST be marked beginner-friendly:
  a team of first-timers can finish a demoable version in the day.
- Attendee-facing text (handouts, starter READMEs, `AGENTS.md`, `PCO.md`, deploy messages, error
  messages) MUST use plain language, define jargon on first use, and say what to do next when
  something fails.
- The projector and scoreboard MUST celebrate progress and MUST NEVER single out a team for low
  points, failed deploys, or being last.
- At team formation, any first-timer who wants it MUST be placed with at least one experienced
  teammate or get a named host to check in with.
- Before event day, someone SHOULD follow the beginner path using only the handout (ideally a real
  newcomer, otherwise a host acting as one), and the fixes it finds MUST land before the event.

Rationale: a hackathon that only works for experienced developers fails the people who most need
the community. If a first-year student has a great day, everyone else will too.

## Event Constraints

- **Date**: Saturday, December 12, 2026, 10:00 AM – 5:00 PM. Lunch at 1:00, demos at 4:00.
- **Size**: ~15 attendees; teams of 2–4, solo participants allowed.
- **Scoring**: milestones have base points. The 1st team to complete a milestone earns ×1.5, the
  2nd earns ×1.25, everyone after earns ×1.0. Each team can earn each milestone once.
- **Winners**: the **trophy goes to the team with the most points** when scoring closes. A separate
  **Judges' Pick** (and other judged awards) is chosen by church judges from the demos using a
  published rubric. Judges' choices do not change points.
- **AI**: bring your own. Teams MAY form so that at least one member has an AI coding tool, but
  that is the team's choice, not a rule; all-human teams are equally welcome and can earn every
  award. No milestone requires using AI. An AI feature *inside* an app (e.g. "Frankincense") uses
  the team's own API key.
- **Pitches**: every project, organizer-proposed or attendee-proposed, uses the same one-page
  pitch template.
- **Registration**: people sign up any of three ways: RSVP to the event on the church's Planning
  Center Online Groups page, RSVP to the Discord event, or just show up. Walk-ins are always
  welcome. Hosts combine the lists by hand (no integrations), and on the day hosts enter people and
  teams in the scoreboard.
- **Hosting**: AWS (one account/region, tagged, torn down after).

## Build Constraints

- Standard stack (reused from the RIZN app): Node 24, TypeScript, Express 5 + Next.js 16 in one
  process, PostgreSQL 17 via Drizzle, Docker Compose, Caddy when hosted, GitHub Actions + OIDC for
  AWS. Deviations MUST be justified in the plan's Complexity Tracking table.
- Every software deliverable MUST be buildable by one or two volunteers in a few evenings.
- The scoreboard MUST be able to run on a single laptop on the venue LAN with no internet, and
  MAY also be hosted on AWS.
- The leaderboard view is projector-first: readable from the back of the room, 16:9, large type.
- Simultaneous celebrations MUST queue, never overlap.
- A full rehearsal (scoring, projector, audio, one real deploy) MUST happen before event day.

## Development Workflow

Applies to everyone building this project, including AI coding agents, in every phase: planning
(spec, clarify, plan, research, data model, contracts), task breakdown, and implementation.

- **Commit early and often.** Work MUST be committed in small steps as it is completed, never
  saved up. A large commit that adds a whole app, a whole feature, or a whole phase at once is not
  allowed.
- **One unit of work per commit.** Each commit MUST hold one coherent change:
  - Planning: one commit per artifact or clarification session (e.g. the plan, the data model,
    the tasks list).
  - Tasks and implementation: at least one commit per task in `tasks.md`. A task MAY span several
    commits; a commit MUST NOT bundle unrelated tasks.
  - A completed user story or feature ends with its own commit, so history reads feature by
    feature.
- **Conventional Commits.** Every message MUST follow the Conventional Commits format
  `type(scope): summary`. Types: `feat`, `fix`, `docs`, `test`, `refactor`, `chore`, `build`,
  `ci`, `perf`, `style`. Scopes name the area: `scoreboard`, `launchpad`, `theme`, `infra`,
  `docs`, `specs`, `constitution`. Implementation commits SHOULD include the task id in the
  summary or body (e.g. `feat(scoreboard): award milestone with order multipliers (T014)`).
- **Each commit leaves things working.** Before committing code, the relevant typecheck, lint, and
  tests MUST pass, or the commit body MUST say what is knowingly incomplete.
- **No secrets, ever.** `.env` files, Terraform state or variable files, keys, and tokens MUST NOT
  be committed (see `.gitignore`).

Rationale: two hosts with little time need to review, revert, or hand off work safely. Small,
well-named commits make every step visible and every mistake cheap to undo.

## Event RSVP Data

- The DevConnect hub MAY offer an inline RSVP for the December 12, 2026 hackathon. It accepts a
  display name and an optional food allergy or dietary note for the event hosts' meal planning.
- The scoreboard MUST limit access to dietary notes to authenticated event hosts. Public views,
  logs, routine exports, and GitHub invitation records MUST omit the notes.
- Hosts MUST clear the notes after meal planning and follow-up. The event database MUST use zero
  automated backup retention and skip its final snapshot. Hosts MUST keep the notes out of manual
  backups and snapshots.
- Caleb confirmed both hosts' approval on November 30, 2026.

## Governance

- This constitution supersedes other planning notes for the event and its software.
- Amendments require agreement between the two hosts and a version bump: MAJOR for removed or
  redefined principles, MINOR for new principles or sections, PATCH for wording.
- Every spec and plan MUST include a Constitution Check against Principles I–VIII; any violation
  MUST be justified in the plan's Complexity Tracking table or removed.

**Version**: 3.2.0 | **Ratified**: 2026-11-28 | **Last Amended**: 2026-12-07
