# Feature Specification: Practice Planning Center (mock PCO API)

**Feature Branch**: `main` (no feature branch; commits go to `main`)

**Created**: 2026-11-30

**Status**: Draft

**Input**: User description: "A lot of incoming hackathon ideas are based around the Planning Center Online API, so do a thorough research of the API and document the specification so it's easily mocked, and maybe create a mock that can be reused across stacks, as part of the template, so we can tell hackers they have a mock PCO API (or at least an API specification) that they and their agents can use without giving them access to our church's real PCO."

## Context

Several pitches (Serve Ready, Giving Tree, Sunday Handoff, Sunday to Monday) want to read church
data that lives in Planning Center Online (PCO): people, teams and schedules, groups, check-ins,
giving, events, sign-ups, and sermons. The church's real PCO holds members' personal data, so
teams can't have credentials for it. Without a stand-in, teams either skip the integration or
waste the day inventing their own fake shapes that wouldn't work against the real thing.

This feature gives every team a **Practice Planning Center**: a stand-in that answers like PCO's
real API (same addresses, same response layout, same rules for paging, filtering, including
related records, errors, and rate limits), filled with an invented church's data. It comes with
a plain written guide that people and coding agents can read. It lives in **its own standalone
repo**, reusable outside the hackathon; the team template only points to it, and teams bring it in
when their idea needs PCO data. A team's code written against it
should work against a real PCO account later by changing only the address and credentials.

Research findings that shape this spec (details go to the plan's research):

- PCO's API is split into products (People, Services, Groups, Check-Ins, Giving, Calendar,
  Registrations, Publishing, plus Webhooks), each under `api.planningcenteronline.com/<product>/v2`,
  each with its own dated versions chosen per request.
- Responses follow the JSON:API 1.0 standard. Paging is by page size (1–100, default 25) and offset.
  Filtering uses `where[...]`, ordering uses `order`, related records come in with `include`.
- Access is a personal access token (HTTP Basic) or OAuth 2 with per-product scopes. Every request
  must carry a User-Agent. The limit is 100 requests per 20 seconds, with rate headers and a 429
  response carrying Retry-After.
- **Planning Center publishes a machine-readable description of each product's API** (OpenAPI 3.1,
  per version), publicly, without credentials. The written spec and the stand-in can come from
  PCO's own description rather than being written by hand.

## Clarifications

### Session 2026-11-30

- Q: How should a deployed team app reach the practice Planning Center? → A: Inside each team's
  own app. Each team brings it into its own repo and runs its own copy locally and in its deployed
  container, and is free to add or change invented data for its app's needs (by hand or with its
  coding agent). No shared hosted copy.
- Q: Which PCO products should it cover? → A: All eight: People, Services, Groups, Check-Ins,
  Giving, Calendar, Registrations, Publishing.
- Q: Should every record type get invented data, or only the main ones? → A: Every documented
  address answers in PCO's layout; about 30 main record types get invented data; every other
  address returns a valid empty list until a team adds records.
- Q: Should the invented church look like Celebration Church or be wholly fictional? → A: Use
  Celebration Church's public facts (name, campus names, service times, ministry and team names);
  every person and everything about them (contact details, giving, check-ins, memberships) is
  invented.
- Q: Should the starters run the stand-in by default? → A: No, off by default. Beyond that, the
  stand-in lives in its own standalone repo, not inside the team template. The template's agent
  instructions and skills reference it so a team (or its agent) can bring it in when needed, and
  it stays reusable outside the hackathon wherever a mock PCO API is useful.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Build against practice PCO data on a laptop (Priority: P1)

A team member (or their coding agent) wants their app to list the church's volunteers on a team,
or this Sunday's service plan. They bring the Practice Planning Center into their repo (following
the template's pointer, by hand or through their agent), start it next to their app with one
command, point their app at it, and get realistic, invented church data back
in exactly the shape real PCO returns.

**Why this priority**: This is the whole value: PCO-based ideas become buildable on the day
without anyone touching real member data.

**Independent Test**: In a fresh team repo, bring the stand-in in as the template's agent
instructions describe, start it, request the list of people and one
person with their emails included, and get JSON:API responses with invented data, paging links,
and the same field names PCO documents.

**Acceptance Scenarios**:

1. **Given** a fresh team repo, **When** a participant follows the documented "add PCO" step and
   then the start command,
   **Then** the stand-in answers within 1 minute on a local address and its root lists the
   available products.
2. **Given** the stand-in is running, **When** the app asks for `people/v2/people?per_page=10`,
   **Then** it gets 10 people, a total count, and a link to the next page, in PCO's layout.
3. **Given** the stand-in is running, **When** the app asks for a person with
   `include=emails,phone_numbers`, **Then** the related records come back in `included`, linked
   from the person's relationships.
4. **Given** a request filtered with `where[first_name]=...` or ordered with `order=-created_at`,
   **When** it runs, **Then** results are filtered or ordered as PCO would.
5. **Given** any stack (Node, Python, bring-your-own), **When** the team follows the guide,
   **Then** they can call the stand-in with their language's normal HTTP client; nothing about it
   is tied to one language.

---

### User Story 2 - Read the PCO guide and let an agent use it (Priority: P1)

A participant, or their coding agent reading `AGENTS.md`, needs to know what PCO data exists, what
it's called, and how to ask for it, without reading PCO's whole developer site.

**Why this priority**: Agents and beginners write correct integration code only if the shapes are
written down where they look. It also helps teams who never run the stand-in.

**Independent Test**: Give a coding agent only the team repo and the prompt "list this week's
scheduled volunteers from PCO Services"; it follows `AGENTS.md` to the stand-in repo, brings it
in, reads the guide, and writes a request the stand-in answers correctly.

**Acceptance Scenarios**:

1. **Given** the stand-in repo, **When** someone opens the PCO guide, **Then** it explains in one page
   how PCO's API works (addresses, response layout, paging, filtering, including, errors, rate
   limits, versions, auth) and lists, per product, the main records with their key fields and how
   they relate.
2. **Given** the team repo, **When** an agent reads `AGENTS.md`, **Then** it is told the stand-in
   exists, where its repo is, how to bring it in and start it, where the guide and the full machine-readable descriptions are, and
   that real PCO credentials are never to be requested or used.
3. **Given** the guide, **When** a reader compares it with PCO's official docs, **Then** every
   address, field name, and rule it states matches the PCO version it names.

---

### User Story 3 - The stand-in runs inside the team's deployed app (Priority: P2)

A team's app is deployed on the Launchpad and its demo needs the PCO data to show up on the
projector, not just on a laptop. The stand-in travels with the team's app: it runs inside the
team's own deployed container, next to their code, with the team's own data.

**Why this priority**: Demos happen from the deployed URL; a laptop-only stand-in would make PCO
ideas the only ones that can't demo live. Keeping it inside each app means no shared service for
the hosts to run, and no team's writes or data changes affect another team.

**Independent Test**: Deploy a starter that reads people from the stand-in; the deployed URL shows
the invented people, and nothing outside the team's container is involved.

**Acceptance Scenarios**:

1. **Given** a team repo using the Node or Python starter, **When** it deploys, **Then** the
   stand-in runs inside the same app container and the deployed app shows the same invented data
   the team saw locally.
2. **Given** a bring-your-own stack, **When** the team follows the guide's recipe, **Then** they can
   include the stand-in in their one container with a few documented lines.
3. **Given** a team that doesn't use the stand-in, **When** it deploys, **Then** nothing about the
   stand-in is started or costs anything.

---

### User Story 3b - Tailor the invented data to the team's idea (Priority: P2)

A team's idea needs data the starting church doesn't have: say a volunteer team with a dozen
training-ready people, or 40 giving-tree tags. They add or change invented records themselves,
by hand or by asking their coding agent, and the stand-in serves them in PCO's shape.

**Why this priority**: The starting church can't anticipate every idea; letting teams shape their
own data keeps the stand-in useful for every pitch.

**Independent Test**: Following the guide, add one new person and one new group membership to the
team's data files, restart, and see both through the stand-in's normal PCO requests.

**Acceptance Scenarios**:

1. **Given** the team repo, **When** someone edits or adds records in the stand-in's data files as
   the guide describes, **Then** after a restart those records are served in PCO's layout and
   linked to related records.
2. **Given** a data edit that breaks PCO's shape (unknown field, missing id, link to a record that
   doesn't exist), **When** the stand-in starts, **Then** it names the file and the problem in
   plain language instead of serving broken data.
3. **Given** a coding agent asked "add 12 trained volunteers to the Hospitality team", **When** it
   follows `AGENTS.md` and the guide, **Then** it changes only the data files and the result loads.

---

### User Story 4 - Write data and see the effect (Priority: P2)

A team building, say, a check-in or sign-up tool needs to create a person, add a group
membership, or record a check-in, and then read it back.

**Why this priority**: Many ideas write as well as read; a read-only stand-in would force teams to
fake half their app.

**Independent Test**: Create a person through the stand-in, then fetch the people list filtered by
that name and see them; restart the stand-in and the invented starting data is back.

**Acceptance Scenarios**:

1. **Given** the stand-in, **When** an app creates, updates, or deletes a record PCO allows writing,
   **Then** the response matches PCO's and later reads reflect the change.
2. **Given** a write PCO doesn't allow (or a missing required field), **When** it's sent,
   **Then** the stand-in answers with PCO's error status and layout.
3. **Given** writes were made, **When** the stand-in restarts (or a reset command runs),
   **Then** the data is back to the invented starting set.

---

### User Story 5 - Behave like the real thing at the edges (Priority: P3)

A team wants their app to survive real PCO: missing credentials, too many requests, a record that
doesn't exist.

**Why this priority**: Nice for teams that plan to keep going after the event; not needed to demo.

**Independent Test**: Send a request without credentials, then 101 requests in 20 seconds, then a
request for a missing person, and get 401, 429 with Retry-After, and 404 in PCO's error layout.

**Acceptance Scenarios**:

1. **Given** a request without the practice credentials (or without a User-Agent), **When** sent,
   **Then** the stand-in refuses it the way PCO does.
2. **Given** more than 100 requests in 20 seconds from one credential, **When** the next arrives,
   **Then** it gets 429 with Retry-After and PCO's rate headers.
3. **Given** a request naming a PCO version header, **When** sent, **Then** the stand-in honours
   the version it supports or explains which one it serves.

### Edge Cases

- A team asks for a product or record type the stand-in doesn't cover: it answers like PCO for an
  unknown path (404) and the guide says what's covered.
- A team's agent edits the data files into an invalid shape: the stand-in refuses to start with a
  message naming the file and record (FR-007b), so the deploy's tests or health check catch it
  before it goes live.
- A team pastes a real PCO token into the stand-in or the guide's examples: the stand-in accepts
  only its published practice credentials and never forwards anything to real PCO.
- PCO releases a new version between now and Dec 12: the guide names the version it was built
  from; teams use that version header.
- Two people on a team run the stand-in at once: each has their own copy; writes don't cross. Data
  file edits are shared through git like any other code.
- A team wants webhooks: the guide documents PCO's webhook format and signature; sending webhooks
  from the stand-in is out of scope unless it's cheap (see Assumptions).
- Invented data accidentally resembling a real member: all names, emails, phones, and addresses are
  generated or obviously fictional (reserved example domains and numbers).
- Paging past the end, `per_page` over 100, unknown `include` names, or malformed `where`: the
  stand-in answers as PCO does (clamping or 400/422 with PCO's error layout).

## Requirements *(mandatory)*

### Functional Requirements

**Coverage**

- **FR-001**: The stand-in MUST cover all eight PCO products: People, Services, Groups, Check-Ins,
  Giving, Calendar, Registrations, and Publishing. For each it MUST serve the record types and
  addresses of the PCO version it names.
- **FR-002**: The addresses, field names, field types, relationships, and allowed operations MUST
  come from Planning Center's own published machine-readable descriptions, for a stated version
  per product, so the stand-in can't drift from the real API by hand-editing.
- **FR-003**: The stand-in MUST follow PCO's conventions: JSON:API layout (`data`, `attributes`,
  `relationships`, `included`, `links`, `meta`), string ids, ISO 8601 times, `per_page` (1–100,
  default 25) and `offset` paging with next/prev links and total counts, `where[field]` and
  `where[field][gt|gte|lt|lte]` filtering, `order` (with `-` for descending), and `include` of
  related records (nested one level with dots).
- **FR-004**: The stand-in MUST answer errors with PCO's statuses and `{"errors": [...]}` layout:
  401 without valid practice credentials, 403 without a User-Agent, 404 for unknown records or
  paths, 422 for invalid writes, 429 with `Retry-After` and the `X-PCO-API-Request-Rate-*` headers
  past 100 requests per 20 seconds.
- **FR-005**: The stand-in MUST accept the practice credentials both ways PCO does: HTTP Basic
  (personal access token style) and `Authorization: Bearer` (OAuth style). It MUST NOT run a real
  OAuth sign-in flow.

**Data**

- **FR-005a**: Every address in the covered products' published descriptions MUST answer in PCO's
  layout (lists, single records, and the writes PCO allows). Record types without starting data
  return a valid empty list (or 404 for a specific id) until a team adds records to the data files.
- **FR-005b**: Invented starting data MUST exist for these main record types: People: Person,
  Email, PhoneNumber, Address, Household; Services: ServiceType, Plan, Item, Song, Team, PlanPerson;
  Groups: GroupType, Group, Membership, Event; Check-Ins: Event, Location, CheckIn; Giving: Fund,
  Batch, Donation, Designation; Calendar: Event, EventInstance; Registrations: Signup, Registration,
  Attendee; Publishing: Channel, Series, Episode. Other record types start empty.
- **FR-006**: The stand-in MUST start with one invented church's data, consistent across products
  (the same people appear as group members, scheduled volunteers, donors, and check-ins), sized
  like a mid-size church: at least 200 people in about 80 households, 15 groups, 6 service teams
  with 8 weeks of plans, 12 weeks of check-ins and giving, 20 calendar events, 5 sign-ups, and a
  sermon series.
- **FR-007**: The starting data MUST be the same every time (fixed seed), so teams, guides, and
  tests can refer to specific records (for example "person 1001 is Mary Example").
- **FR-007a**: The data MUST live in plain, readable files in the team's repo that a person or a
  coding agent can edit, one record type per file or similar, using PCO's own field names. Teams
  MAY add, change, or remove records freely; the stand-in serves whatever the files hold after a
  restart.
- **FR-007b**: On start, the stand-in MUST check the data files against PCO's descriptions (known
  fields, field types, unique ids, relationships pointing at records that exist) and refuse to start
  with a plain message naming the file, record, and problem.
- **FR-008**: The church itself MUST be Celebration Church, using only facts the church already
  publishes (name, campus names and locations, service times, ministry, team, and group names). No
  real person's data may appear: every person is invented, names are generated, emails use reserved
  example domains, phone numbers use reserved fictional ranges, and no record is copied from the
  church's real PCO. Real staff or members MUST NOT be named, even as team leaders or speakers.
- **FR-009**: Writes (create, update, delete) MUST be accepted wherever PCO allows them, be
  visible to later reads, and be lost on restart or by an explicit reset.

**Delivery**

- **FR-010**: The stand-in MUST live in its own standalone repo with its own README, usable by
  any project, not only hackathon team repos. It MUST NOT depend on the Launchpad, the event, or
  the team template, and it MUST be startable locally with one documented command whatever the
  using app's language.
- **FR-010a**: The team template MUST NOT include the stand-in or run it by default. The template's
  `AGENTS.md` (and any agent skills it ships) MUST reference the stand-in repo and describe the one
  documented step that brings it into a team repo when the team's idea needs PCO data.
- **FR-011**: The stand-in repo MUST include the PCO guide (one page, plain language) and the full
  machine-readable descriptions for the covered products and versions. Its own agent instructions,
  and the template's pointer, MUST forbid asking for or using real PCO credentials.
- **FR-012**: Switching an app from the stand-in to real PCO MUST need only a different base
  address and credentials, read from settings (for example `PCO_BASE_URL`, `PCO_APP_ID`,
  `PCO_SECRET`), not code changes.
- **FR-013**: The stand-in repo MUST document a short working example for Node and for Python
  that reads from it through those settings, with a test that runs against it, which a team can
  copy into the matching starter when it brings the stand-in in.
- **FR-014**: Once a team brings it in, the stand-in MUST run inside the team's own deployed app
  container, so the deployed demo shows the same data as local. For the Node and Python starters
  this MUST take one documented step; for bring-your-own stacks, a few documented lines. It
  MUST NOT break the Launchpad's one contract (one container serving HTTP on `$PORT`), and it MUST
  NOT be reachable from the internet unless the team chooses to expose it.
- **FR-014a**: There is no shared hosted stand-in: each team's copy and its writes are separate.

**Safety**

- **FR-015**: The stand-in MUST never contact Planning Center's real API at runtime, and neither
  the stand-in repo nor the template may contain real member data or credentials.

### Key Entities

- **Product**: a PCO area (People, Services, Groups, ...) with its address prefix and the version
  the stand-in serves.
- **Record type**: a kind of record within a product (Person, Email, Household, Plan, Team, Group,
  Membership, CheckIn, Donation, Fund, Event, Signup, Episode, ...), with fields and relationships
  as PCO describes them.
- **Invented church**: Celebration Church's public facts with invented people; the fixed starting data set, linked across products, kept as editable files
  in each team's repo; each team may change its own copy.
- **Practice credentials**: the published, non-secret app id and secret (and bearer token) the
  stand-in accepts.
- **PCO guide**: the one-page human/agent-readable explanation plus per-product summaries.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A participant goes from a fresh team repo to a working "list people from PCO" call
  against the stand-in in under 10 minutes, in Node, Python, or a stack of their choice.
- **SC-002**: Every PCO-based pitch accepted for the event can build its core screen against the
  stand-in without real PCO access (checked against each pitch before Dec 10).
- **SC-003**: A coding agent given only the team repo produces a correct PCO request for a stated
  task (e.g. "this week's scheduled volunteers") on the first try in 4 of 5 trial prompts.
- **SC-004**: For a sample of 30 requests across the covered products, the stand-in's responses
  match PCO's published description (addresses, field names, types, layout) with no differences.
- **SC-005**: A small app written against the stand-in works against a real PCO account (a host's
  test account, not the church's) by changing only settings.
- **SC-006**: Zero real member records or real PCO credentials appear anywhere in the stand-in repo,
  the template, the invented data, or logs.
- **SC-007**: A team adds a custom record type's worth of data (e.g. 12 people on a new team) by
  editing data files, with or without an agent, in under 10 minutes.

## Assumptions

- The church's real PCO is never connected during the event; a host's personal or sandbox account
  is used only for the SC-005 compatibility check, by a host.
- The stand-in serves one fixed version per product (the current one on 2026-11-30, or the latest
  non-beta: Calendar 2026-06-22); older versions aren't emulated.
- Simulating PCO's "who can see what" permissions is out of scope: the practice credentials see
  everything.
- File uploads, avatars, and binary attachments return placeholder links only.
- Sending webhooks is out of scope for the first version; the guide documents their layout and
  signature so teams can build a receiver.
- PCO's published descriptions are licensed for this kind of use (public developer documentation);
  the stand-in repo links to the source and states the version and date fetched.
- The stand-in repo is public in the church's GitHub org (`Celebration-Dev-Connect`) and outlives
  the event, unlike the Launchpad's disposable AWS resources.
- Starting the stand-in may need Docker or Node (which the template's tooling already needs); no
  new tools beyond those.

## Out of Scope

- Any access to the church's real PCO data, real OAuth sign-in, PCO's "Current" product, the API
  product's administrative endpoints, permissions emulation, and long-term persistence of writes.
