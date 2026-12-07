# ⭐ DevConnect Christmas Hackathon: Build • Commit • Deploy

**Saturday, December 12, 2026 · 10:00 AM – 5:00 PM · Celebration Church, Edmonton · ~15 people**
**Hosts: Chase & Caleb**

Principles: [constitution](../.specify/memory/constitution.md) (v2.0.0) · Specs:
[001 Scoreboard](../specs/001-hackathon-scoreboard/spec.md),
[002 AWS Launchpad](../specs/002-aws-launchpad/spec.md) · Scoring: [challenges.md](challenges.md) ·
Pitches: [pitches/](pitches/)

## 1. The idea

A one-day, team-based build day themed on the Christmas story, where the real goal is
**fellowship**. Teams of 2–4 pick a project from a one-page pitch. They earn points for
host-verified milestones all day (the first and second team to hit each one get a bonus) and
"Peace on Earth" bonuses for helping each other. A live leaderboard, **The Star Board**, celebrates
on the projector. The day ends with 5-minute demos and an awards ceremony. **The trophy goes to the
team with the most points**, and church judges choose the **Magi's Choice (Judges' Pick)** and the
other judged awards.

## 1b. Starter project pitches

Projects should help **our church**, or help people in their **walk of faith**. They don't have to
involve Planning Center, but they shouldn't clash with software the church already does well:
**PCO** (people, teams, groups, scheduling) and **ProPresenter** (lyrics, slides, and service video). The event is
Christmas-themed, but projects don't have to be. Attendees can bring their own pitch using the
template.

| Pitch | In one line | Level | From |
|---|---|---|---|
| [Lockup Scheduler](pitches/lockup-scheduler.md) | Who's locking up tonight, and an alert when a cancelled group leaves the building without one | 🟢 | Church leadership |
| [Discipleship Pathway](pitches/discipleship-pathway.md) | Show the common steps to grow in faith at Celebration and encourage the next one | 🟢 | Church leadership |
| [Discipleship Database](pitches/discipleship-database.md) | Notice when someone's activity suddenly stops, so someone can reach out | 🟡 | Church leadership |
| [Serve Ready](pitches/serve-ready-training-tracker.md) | Volunteer training paths and sign-offs, so any leader can see what a volunteer is trained on | 🟡 | DevConnect |
| [Sunday Handoff](pitches/sunday-handoff.md) | Notes that carry from one rotating serving team to the next ("mic 3 is broken", "low on labels") | 🟢 | DevConnect |
| [Sunday to Monday](pitches/sunday-to-monday.md) | Personal sermon notes, one next step a week, and Connect Group questions | 🟢 | DevConnect |
| [Giving Tree](pitches/giving-tree.md) | Claim anonymous Christmas outreach gift tags with no double-buying | 🟡 | DevConnect |
| [Light the Tree](pitches/light-the-tree.md) | Christmas Eve lobby screen where moderated praises and prayers light up a tree | 🟢 | DevConnect |

**Real data rule:** use made-up data on the day. Launchpad URLs are public, and active DevConnect
GitHub members can read team app logs.

## 2. Two briefs, one plan

| Topic | Chase | Caleb | **Decision** |
|---|---|---|---|
| Priority | Community over output | Competition + learning | **Community first.** Competition is the fun layer. |
| Units | "First person to…" | Teams of 2–4 | **Teams of 2–4, solo allowed** (~4–5 teams). |
| Milestones | First push, first deploy… | 5 categories, 1st ×1.5 / 2nd ×1.25 | **Caleb's model**, Christmas-story names, 560 base, **plus no-race fellowship bonuses**. |
| Verification | Manual | Auto + manual | **Manual** this year. |
| Winners | Church judges | Most points | **Both:** trophy = most points, plus Magi's Choice (Judges' Pick) and two more judged team awards, plus individual **side prizes** for fun (newest newcomer, best sweater, door-prize draw). |
| Leaderboard | Big screen, fun | Animations, sound, queue | **Caleb's vision**, built as one small app that runs itself. |
| Registration | Manual | GitHub Issue Form / landing page | **RSVP on Planning Center (Groups) or Discord, or just show up**; hosts combine the lists by hand and enter people and teams on the day. |
| Hosting | Cloud landing zone + skills | Proxmox or AWS | **AWS container Launchpad** (hosts support it). Own stack or localhost is welcome, with best-effort help. |
| Reuse | — | — | **Theme is a costume:** the apps are theme-neutral, and "Christmas 2026" is a swappable theme pack. |

## 3. Run of show

About 4½ hours of hacking.

| Time | What | Lead |
|---|---|---|
| 9:00 | Hosts arrive: projector, audio, Wi-Fi, scoreboard, coffee | Both |
| 9:45 | Doors open: check-in, name tags, confirm GitHub org access | Caleb (check-in) · Chase (GitHub/AWS check) |
| **10:00** | **Welcome & opening prayer**, why we're here | Caleb |
| 10:10 | Rules & scoring · live Launchpad demo (deploy in 2 min) | Caleb · Chase |
| 10:25 | Pitches, 90 s each | Caleb |
| 10:40 | Team formation: stand by the pitch you like; ≥1 experienced dev per team | Caleb enters teams · Chase creates team repos (one command) |
| 10:50 | 🕯️ **Hacking starts**: Prepare the Way race | — |
| ~11:30 | ⭐ Star in the East race (first live URL) | Chase on the deploy desk |
| **1:00** | 🍞 **Lunch together, laptops closed** (Breaking Bread bonus) | Caleb |
| 1:40 | Go and Tell: optional 2-min teach-backs, then back to hacking | Caleb |
| 2:00 | 🧦 Stocking Stuffer #1 (20–25 min) | Caleb |
| 3:00 | 🕊️ Silent Night break: hot cocoa, a carol, group photo (10 min) | Caleb |
| 3:05 | 🧦 Stocking Stuffer #2 | Caleb |
| 3:40 | 15-minute warning; set demo order | Caleb |
| **3:55** | ⏰ **Scoring closes**: pencils down | — |
| **4:00** | 🎤 **Demos**: 5 min + 1 min Q&A per team | Caleb MCs · Chase switches HDMI and handles demo tech |
| 4:35 | Judges deliberate; ugly-sweater applause, cookies | Caleb with judges · Chase enters winners |
| 4:45 | 🏆 **Awards ceremony** (Most Points last) | Caleb MCs · Chase steps through the reveal on his phone |
| 4:55 | Closing prayer, group photo | Caleb |
| **5:00** | Wrapped | Apps stay live until Chase hits the teardown button |

## 4. Who does what: just the two of us

Both of us do tech. The only fixed split is that **Chase owns AWS**. Everything else is shared,
built with AI help, and committed to one repo in the Celebration Dev Connect GitHub org, so either
of us can pick up any piece.

**Chase: AWS owner**

- *Before:* AWS account, budget alert, the Launchpad landing zone (registry, runtime, GitHub OIDC
  trust), the deploy workflow in the template, and the teardown script.
- *On the day:* the deploy desk. Fixes anything AWS or Launchpad related and verifies the
  **Follow the Star** milestones.
- *After:* presses the teardown button when ready and checks that nothing tagged remains.

**Caleb: MC and experience lead, plus tech**

- *Before:* promo posts (Discord, Facebook), Planning Center + Discord event RSVPs, org invites, collect pitches,
  recruit and brief 2–3 judges, food, prizes, certificates, trophy, venue and projector/audio.
- *On the day:* check-in and team entry, MC and timekeeping, Stocking Stuffer announcements, judges
  liaison, MCs the demos and ceremony. Hands out the **Peace on Earth** bonuses.

**Shared: app building** (suggested split, swap freely)

| Piece | Lead | Notes |
|---|---|---|
| Scoreboard core: teams, awards, scoring rules, host admin on phones | Chase | Data model + API first, so the projector can build on it |
| Projector view: celebrations, sounds, ceremony, Christmas theme pack | Caleb | His leaderboard vision; theme stays separate from the core |
| Launchpad starter apps (Node + Python), `AGENTS.md` (works with any coding agent), quickstart handout | Caleb | Chase wires them to the AWS deploy workflow |
| Script that creates team repos from the template | Chase | Uses the org + naming pattern from the OIDC trust |

**Shared: on the day**

- Both of us verify milestones and award from our phones, whoever is nearest. Non-AWS tech help
  (git, code, local setup) goes to whoever is free. Chase stays on AWS problems.
- If Chase is stuck on a deploy problem for more than 10 minutes, Caleb covers all verifications.
- The Star Board runs itself (celebrations play automatically), so nobody operates the projector.
- One volunteer for food and photos would be a bonus, but the plan doesn't depend on one.

## 5. AWS Launchpad: deploying with no secrets to hand out

**How secrets get onto participants' machines: they don't.** Each team gets a repo in the
`Celebration-Dev-Connect` org, created from the Launchpad template. A GitHub Actions workflow in
that repo gets **short-lived AWS credentials through OIDC**, the same pattern as the RIZN deploy.
AWS trusts only repos in our org that match the event's naming pattern (e.g. `xmas26-*`), and the
permission only allows pushing to the event's registry and deploying the event's services.

- **Deploy (always manual):** push your code, then click *Run workflow* on GitHub or ask your AI coding agent to "deploy this" (any agent:
  the template's `AGENTS.md` works with Claude Code, Copilot, Codex, and others). The build runs remotely, so no Docker is needed on laptops. The run summary
  shows the team's HTTPS URL.
- **App secrets** (e.g. an LLM key): the team adds a GitHub repo secret. The workflow passes it to
  the app as an environment variable, masked in logs.
- **Contract:** a `Dockerfile` that serves on `$PORT`. Starter apps in Node/TypeScript and Python.
- **Runtime:** ECS Express Mode (container image → HTTPS URL). AWS App Runner closed to new
  customers on April 30, 2026, and AWS recommends Express Mode instead. Lightsail containers are
  the fallback. To be confirmed in `/speckit-plan`.
- **Safety:** everything tagged, one region, small fixed app size, budget alert. Teardown is
  **on demand only**: one button (a manually triggered workflow with a confirmation word) or one
  command. Apps stay live until Chase decides. About $25 for the day plus ~$3–4 per extra day.
- **Prerequisite:** every attendee needs a GitHub account and an org invite. Where possible,
  people send their GitHub username early (Discord thread or a message to Caleb). Hosts add them to
  the scoreboard and one command sends org invites. Walk-ins and stragglers are added and invited
  at 9:45 check-in. **No GitHub? Nobody is turned away.** GitHub is only needed for the
  Launchpad (or pair with a teammate who has it); anyone can build anything and demo from their
  own laptop. Attendees get a short pre-event checklist. **No attendee
  deploys before event day.**
- **Testing:** Chase can stand up the landing zone early and run an end-to-end smoke test any time
  (throwaway test team: deploy, URL, save data, redeploy, check isolation, clean up).

## 5b. Bring your own AI

We can't provide AI subscriptions or API keys, so **AI is bring-your-own and optional**. Anyone
with Claude Code, GitHub Copilot, Codex, or another coding agent is welcome to use it, and anyone
without one can hand-code. It's a short day and both are fine. At team formation, teams may choose
to include at least one person with an AI tool, but it's not a rule, and no milestone or award
requires AI. The Launchpad's instructions live in one tool-neutral `AGENTS.md`, and every step can
also be done by hand from the quickstart handout.

## 6. The next two weeks

| By | Task | Owner |
|---|---|---|
| Sun Nov 29 | Agree on this plan; book venue, projector, audio | Both |
| Mon Nov 30 | Event on Planning Center Groups + Discord event (RSVP); first promo post with the pitch template | Caleb |
| Tue Dec 1 | AWS account + region + budget alert | Chase |
| Wed Dec 2 | Invite judges; order food; prizes, certificates | Caleb |
| Wed Dec 2 | Create the shared app repo in the org; agree on the scoreboard data model | Both |
| Fri Dec 4 | Scoreboard MVP (teams, awards, live leaderboard) | Chase (core) · Caleb (projector) |
| Sun Dec 6 | Launchpad: AWS + workflow + smoke test passing (Chase); starter apps, `AGENTS.md`, handout (Caleb); one real end-to-end deploy; celebrations + theme pack | Both |
| Wed Dec 9 | **Pitches due**; all attendees in the org; second promo post with the pitch list | Caleb |
| Thu Dec 10 | **Full rehearsal**: 2 fake teams, real deploy, celebrations, ceremony | Both |
| Sat Dec 12 | ⭐ Event | Both |
| Sun Dec 13 | Share photos and a recap; teams can show their apps at church | Caleb |
| When we decide | AWS teardown: one button (or one command), never automatic. GitHub is untouched: everyone stays in the org, and team repos stay editable | Chase |

## 7. Bring-list

Projector + HDMI + audio cable · HDMI switch/adapter for demos · power strips · travel router
(backup Wi-Fi) · name tags · printed handouts (rules, scoring, Launchpad quickstart, rubric) · the
trophy · certificates · candy canes · hot cocoa · Christmas playlist · sticky notes and markers.
