# 🎁 Gift Tag Pitch: Serve Ready (Volunteer Training Tracker)

**From (pitched by):** DevConnect organizers
**To (who it helps):** Team leads and new volunteers on every serving team (production, kids, hospitality, parking…)
**Wrapping level:** 🟡 Some experience
**Team size wanted:** 3–4

---

## The Problem

Volunteer training lives in spreadsheets, one per team, each in a different format. Teams can't
reuse each other's training plans, and the sheets don't line up with anyone's Planning Center
profile. Volunteers serve on rotating weeks, so a leader often meets a volunteer for the first
time on a Sunday morning and has no idea what they're trained to do.

## The Gift

A training tracker that works alongside Planning Center. Team leads build reusable **training
paths**: steps like "watch the safety video", "shadow two Sundays", "run sound with a lead
present". They assign a path to a new volunteer, and leads sign off steps as they happen. Any
leader can look a volunteer up and see what they're trained on, what's in progress, and who signed
it off.

## Demo Moment

A lead builds "Sound Booth: Level 1" in a minute and assigns it to a new volunteer. Then a
*different* lead scans that volunteer's QR code and instantly sees "Trained: mixer basics ✓ ·
In progress: livestream audio (2 of 4)".

## Must-Have by Pencils Down

- [ ] Leads create a training path (named steps, in order) for a team
- [ ] Assign a path to a volunteer and sign off steps (who and when)
- [ ] Look up a volunteer and see their training status across teams

## Stocking Stuffers

- Path templates one team can copy from another ("Kids Check-in" → "Kids Room Lead")
- Steps that expire and need a refresher (e.g. yearly safety training)
- A volunteer's own "my training" view with what's next
- **PCO link:** store each volunteer's Planning Center person ID; stretch goal is to read team
  rosters through PCO's API, read-only, never writing back

## How it fits with what we already use

PCO stays the source of truth for **people, teams, and scheduling**. Serve Ready only tracks
**training** and points to people by their PCO person ID. It never re-creates volunteer profiles
or schedules.

## Ingredients

Any web stack + a database (the Launchpad starters include one). Phone-friendly, because leads use
it in the hallway on Sunday. **Use made-up people on hackathon day**: Launchpad URLs and logs are
public, so no real church member data.

## Who Could Join

Beginners: the volunteer lookup page, the QR code, and writing sample training paths with real
team leads' input. Experienced: the data model (paths, steps, sign-offs, expiry) and the optional
PCO API connection.

## Why It Matters

Trained, confident volunteers make Sunday work. A tracker every team can reuse means new
volunteers get a consistent welcome, and any leader can trust what they're trained on.
