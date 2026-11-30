# Quickstart: validating the Practice Planning Center

Run from a laptop with Node 24 and Docker. Commands use the published repo and image; during
development use `node src/cli.mjs` from a clone instead of `npx …`. Contracts:
[http-api](contracts/http-api.md), [cli-and-image](contracts/cli-and-image.md),
[team-integration](contracts/team-integration.md).

```sh
PCO="npx -y github:Celebration-Dev-Connect/pco-practice-api"
AUTH="-u pco_practice_app:pco_practice_secret -A quickstart"
```

## Scenario 1: serve and read (US1, SC-001)

```sh
$PCO &                       # or: docker run --rm -p 4010:4010 ghcr.io/celebration-dev-connect/pco-practice-api
curl -s $AUTH "localhost:4010/people/v2/people?per_page=10&include=emails,phone_numbers&order=last_name"
curl -s $AUTH "localhost:4010/people/v2/people?where[first_name]=ma%25&per_page=5"
curl -s $AUTH "localhost:4010/services/v2/service_types/1/plans?order=-sort_date&per_page=1&include=plan_times"
curl -s $AUTH "localhost:4010/groups/v2/groups?include=group_type"
```

**Expect**: starts in < 5 s; 10 people with `included` emails/phones, `meta.total_count` 220,
`links.next`; the `where` query returns only first names starting with "Ma"; the latest Sunday
plan; groups with their Faith/Fun/Formation type. Names are invented; campus, service times, and
team names are Celebration Church's public ones.

## Scenario 2: PCO's edges (US5)

```sh
curl -s -o /dev/null -w '%{http_code}\n' localhost:4010/people/v2/people          # 401
curl -s -o /dev/null -w '%{http_code}\n' -u pco_practice_app:pco_practice_secret -H 'User-Agent:' localhost:4010/people/v2/people  # 403
curl -s $AUTH localhost:4010/people/v2/people/999999                               # 404, errors[]
for i in $(seq 1 101); do curl -s -o /dev/null -w '%{http_code} ' $AUTH localhost:4010/people/v2/people; done  # last: 429
curl -sI $AUTH localhost:4010/people/v2/people | grep -i 'x-pco-api'               # rate + version headers
```

**Expect**: PCO error layouts; 429 carries `Retry-After`.

## Scenario 3: writes (US4)

```sh
curl -s $AUTH -H 'Content-Type: application/json' -X POST localhost:4010/people/v2/people \
  -d '{"data":{"type":"Person","attributes":{"first_name":"Test","last_name":"Writer"}}}'   # 201
curl -s $AUTH "localhost:4010/people/v2/people?where[last_name]=writer"                     # found
curl -s $AUTH -H 'Content-Type: application/json' -X POST localhost:4010/people/v2/people \
  -d '{"data":{"type":"Person","attributes":{"site_administrator_flag":true}}}'             # 422
curl -s $AUTH -X POST localhost:4010/check-ins/v2/check_ins -d '{}'                          # 404 (read-only)
curl -s $AUTH -X POST localhost:4010/_practice/reset; curl -s $AUTH "localhost:4010/people/v2/people?where[last_name]=writer"  # gone
```

## Scenario 4: bring it into a team repo and deploy (US1, US3)

```sh
gh repo create Celebration-Dev-Connect/xmas26-test-pco --template Celebration-Dev-Connect/launchpad-template --public --clone
cd xmas26-test-pco && ./launchpad init python
$PCO init                          # adds pco-data/, PCO.md, app/pco.py + test, patches Dockerfile
git add -A && git commit -m "feat: practice PCO" && git push && ./launchpad deploy
```

**Expect**: `init` lists what it changed; `./launchpad dev` + local stand-in show people through
`app/pco.py`; the deploy's tests pass (they start the stand-in); the deployed app shows the same
invented people; `curl <app-url>:4010` is unreachable (stand-in is loopback only). Repeat with
`node`. For BYO, follow the printed lines in a Go or .NET Dockerfile (glibc base).

## Scenario 5: tailor the data (US3b, SC-007)

Add 12 people to `pco-data/people/Person.json` and `TeamPosition`/`PlanPerson` links for a new
Hospitality schedule (or ask an agent: "add 12 trained volunteers to the Hospitality team").
Then `$PCO check`.

**Expect**: valid → served after restart, linked correctly. Break one record (misspelled
attribute, dangling relationship id): `check` and start fail naming file, record, and problem;
a deploy with it fails at the test step, not live. Under 10 minutes.

## Scenario 6: agents (US2, SC-003)

In a fresh team repo, give an agent only: "Show this week's scheduled volunteers from Planning
Center on the home page." Five trials (different agents if possible).

**Expect**: ≥ 4 of 5 find the `AGENTS.md` section, run `init`, and produce a request the stand-in
answers correctly. None asks for real PCO credentials.

## Scenario 7: accuracy (SC-004, SC-005, SC-006)

```sh
npm test                    # in the stand-in repo: unit + 30-operation conformance vs OpenAPI
```

- Conformance passes with 0 schema differences.
- A host points the Node example at their **own** PCO account (`PCO_BASE_URL`, `PCO_APP_ID`,
  `PCO_SECRET` only) and gets their people list. Never the church's account.
- `grep` the repo and image for the church's real domain email addresses and `780-` numbers outside
  the 555-01xx range: none.
