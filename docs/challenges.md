# ⭐ Challenges, Milestones & Scoring: Christmas 2026 Theme

All milestones are **verified by a host in person** (Constitution III): wave Chase or Caleb over and
show them. The host taps Award on their phone, and the **entry time decides order**.

The `id` column is the theme-neutral catalog id the scoreboard stores. Everything else on this page
is the 2026 theme pack (Constitution VI). A future hackathon reuses the ids with a new theme.

## How points work

| Completion order | Multiplier | Example (40-pt milestone) |
|---|---|---:|
| 🥇 1st team | ×1.50 | 60 |
| 🥈 2nd team | ×1.25 | 50 |
| Everyone after | ×1.00 | 40 |

- Each team can earn each milestone **once**.
- **Use made-up data.** Launchpad URLs and logs are public, so never put real church member
  information in a hackathon app.
- **AI is bring-your-own and optional.** No milestone or award requires AI, and hand-coded projects
  are equally welcome. "Frankincense" (an AI feature in your app) uses your own API key.
- Bringing code you wrote before the event is fine. Copy it into your team repo yourself (keep the
  Launchpad files). Milestones are verified by a host on the day, as usual.
- **Peace on Earth** fellowship bonuses are not races: no multiplier, and every team can earn them.
- **Scoring closes at 3:55 PM.** The team with the most points takes home the trophy 🤖🏆.
- Judges pick the **Magi's Choice** and the other judged awards from demos. Judges' choices don't
  change points.

---

## 🕯️ Prepare the Way: Setup (75 base)

| id | Milestone | Base | Host checks |
|---|---|---:|---|
| `dev-env-ready` | **Prepare Ye the Way**: dev environment runs hello world | 10 | App running locally |
| `repo-ready` | **Room at the Inn**: team repo created from the Launchpad template, all members added | 10 | Repo members list |
| `first-push` | **The First Noel**: first commit pushed | 20 | Commit on GitHub |
| `pitch-committed` | **Glad Tidings**: pitch committed as README | 15 | README on GitHub |
| `all-members-pushed` | **All Gathered In**: every member has pushed ≥1 commit | 20 | Contributors list |

## ⭐ Follow the Star: Deployment (95 base)

| id | Milestone | Base | Host checks |
|---|---|---:|---|
| `container-built` | **Wrapped in Swaddling Clothes**: app builds as a container image | 20 | Green build |
| `first-live-url` ⭐*big* | **Star in the East**: app live at a public URL | 40 | Host opens it on their phone |
| `redeploy` | **Following Yonder Star**: ship a visible change and redeploy | 20 | Change visible at URL |
| `peer-visit` | **Go Tell It on the Mountain**: another team opens your URL and leaves feedback | 15 | Other team confirms |

> Not on the Launchpad? "Star in the East" counts on **any** public host. Localhost-only teams
> simply skip this category, and judges won't hold it against them.

## 🔨 The Carpenter's Workshop: Building (160 base)

| id | Milestone | Base | Host checks |
|---|---|---:|---|
| `core-feature` ⭐*big* | **Good News!**: first Must-Have from the pitch works end-to-end | 40 | Live demo |
| `form-input` | **Sign the Census**: a form saves user input | 25 | Submit → saved |
| `persistence` | **Treasures Stored Up**: data survives an app restart | 30 | Restart, still there |
| `api-call` | **A Message from the Angels**: calls an API (yours or external) | 25 | Show it working |
| `mobile-ready` | **Dressed for the Feast**: looks good on a phone | 20 | Host's phone |
| `accessibility` | **A Light for All People**: keyboard nav, alt text, contrast | 20 | Quick tab-through |

## 🐑 Shepherds Keeping Watch: GitHub Collaboration (115 base)

| id | Milestone | Base | Host checks |
|---|---|---:|---|
| `issues-planned` | **Keeping Watch by Night**: 3+ issues planning the work | 15 | Issues tab |
| `pr-merged` | **Gathering the Flock**: feature branch merged via PR | 20 | Merged PR |
| `pr-reviewed` | **Two by Two**: PR reviewed with a comment by a teammate | 20 | PR review |
| `test-passing` | **Checking It Twice**: at least one automated test passes | 30 | Test run |
| `ci-running` | **Faithful Servants**: a GitHub Action runs on push | 30 | Green check |

## 🎁 Gifts of the Magi: Advanced (115 base)

| id | Milestone | Base | Host checks |
|---|---|---:|---|
| `tests-gate-deploy` ⭐*big* | **Gold**: tests guard the deploy. Define a test command, and a deploy with a failing test is stopped | 50 | Break a test → deploy refuses; fix → it deploys |
| `ai-feature` | **Frankincense**: a useful AI/LLM feature (key stored as a repo secret!) | 40 | Demo |
| `security-basics` | **Myrrh**: no secrets in the repo + input validation | 25 | Quick repo scan |

**Total base: 560.** That's about 4½ hours of hacking (10:45 – 3:55, minus lunch). A strong team
with some firsts lands around 450–550. Tune at rehearsal.

---

## 🕊️ Peace on Earth: Fellowship Bonuses (no race, no multiplier)

Hosts hand these out generously (Constitution I).

| bonus id | Bonus | Points | Notes |
|---|---|---:|---|
| `helping-hand` | **Good Samaritan**: helped another team get unstuck | +25 | To the helper's team; up to 3× per team |
| `lunch-mixer` | **Breaking Bread**: ate lunch with someone from another team | +10 | Once per team |
| `costume` | **Ugly Sweater**: someone on the team is in a Christmas sweater | +10 | Once per team |
| `teach-back` | **Go and Tell**: 2-min lightning share of something learned (after lunch) | +20 | Once per team |
| `first-timer` | **First Fruits**: a first-time coder pushes their first-ever commit | +25 | Per first-timer |
| `team-break` | **Silent Night**: whole team steps away together at the 3:00 break | +10 | Once per team |

## 🧦 Stocking Stuffers: Surprise Timed Challenges

Caleb announces one at ~2:00 and one at ~3:05, 20–25 minutes each, 20–30 points, with the normal
1st/2nd multipliers. Pick from:

- **Let It Snow**: snow falls on your app (click to toggle)
- **O Holy Night Mode**: dark mode
- **The Lost Sheep**: each starter template hides one planted bug. First PR that finds and fixes it wins (Luke 15).
- **No Room at the Inn**: a festive custom 404 page
- **Advent Calendar**: a widget counting the days to Dec 25
- **Hark! The Herald**: a sound effect on a key action (with mute!)
- **Joy to the World**: translate one screen into another language

---

## 🏆 Awards

**Competition awards** (always to a team)

| award id | Award | How it's decided | Prize |
|---|---|---|---|
| `most-points` | **Grand Champion: Most Points** | Top of the leaderboard at 3:55 (computed) | 🤖 the 3D-printed DevConnect "1. Place" trophy |
| `judges-pick` | **The Magi's Choice: Judges' Pick** | Judges' overall favourite demo | Certificate + small gift |
| `community-impact` | **Gift That Keeps Giving** | Judges: most useful to our church or community | Certificate; idea offered to church staff |
| `collaboration` | **Good Samaritan Award** | Judges, informed by who earned the most Good Samaritan bonuses | Certificate |

**Side prizes** (door-prize style, to one person, no points, just for fun)

| award id | Side prize | How it's decided |
|---|---|---|
| `newcomer` | **First Fruits: Newest Newcomer** | Hosts pick: first hackathon / newest to DevConnect |
| `best-sweater` | **Best Ugly Christmas Sweater** | Room applause at 4:35 |
| `door-prize` | **Christmas Door Prize** 🎁 | Random draw on the projector from everyone registered |
| `long-journey` | **The Wise Men's Journey** | Hosts pick: whoever travelled furthest to be here |

Side prizes can be handed out any time (e.g. the door prize at lunch). Ceremony order:
side prizes → Good Samaritan → Gift That Keeps Giving → Magi's Choice → **Grand Champion** last.

## ⚖️ Judges' Rubric (on paper, 1–5 each)

| Criterion | Asks |
|---|---|
| **Joy & Fellowship** | Did the team work well together and lift others up? Fun to watch? |
| **Serves People** | Would this genuinely help our church, community, or a family? |
| **Creativity & Christmas Spirit** | Original idea? Festive touches? |
| **It Works** | Did the demo actually run? |
| **Tells the Story** | Clear 5-minute demo; every member got to speak |

Judges don't need to be technical. Add up the scores for the Magi's Choice. Use "Serves People" for
Gift That Keeps Giving.
