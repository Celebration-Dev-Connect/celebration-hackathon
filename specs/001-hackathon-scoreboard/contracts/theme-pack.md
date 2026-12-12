# Contract: Theme pack

A theme is one folder: `themes/<id>/`. Select it with `THEME=<id>` (default `default`). Validated at
startup; an invalid theme stops the app with a clear message. A missing display string falls back
to the neutral name, never an error (FR-013).

```text
themes/<id>/
├── theme.json      # wording, palette, fonts, sounds, award categories, bonus types, challenge presets
├── catalog.json    # starting milestone catalog (neutral ids)
├── projector-audio.json  # optional bundled projector voice and effect manifest
└── assets/         # sounds (mp3/ogg), images (webp/svg/png), fonts (woff2), all bundled
```

## `theme.json`

```jsonc
{
  "id": "christmas-2026",
  "appName": "The Star Board",
  "eventName": "DevConnect Christmas Hackathon",
  "palette": { "background": "#0b1d33", "text": "#f5f1e6", "accent": "#f6c945", "muted": "#8aa3c2",
               "secondary": "#e0414f", "tertiary": "#3fb37f" },   // secondary/tertiary optional: phone + host decorations
  "fonts": { "display": "assets/fonts/display.woff2", "body": "system-ui" },
  "art": { "background": "assets/night-sky.webp", "particle": "snow" },          // particle: snow | confetti | stars | none
  "sounds": { "first": "assets/fanfare.mp3", "second": "assets/chime.mp3", "toast": "assets/ding.mp3",
              "countdown": "assets/bells.mp3", "reveal": "assets/drumroll.mp3", "champion": "assets/joy.mp3" },
  "strings": {                       // UI wording keyed by neutral ids; any key may be omitted
    "scoringClosed": "Pencils down", "timesUp": "Time's up!", "openFirsts": "Ornaments still on the tree",
    "first": "FIRST!", "second": "SECOND!", "challenge": "Stocking Stuffer"
  },
  "categories": { "setup": "🕯️ Prepare the Way", "deploy": "⭐ Follow the Star" },
  "milestones": { "first-live-url": { "name": "Star in the East", "flavor": "a light the whole room can see" } },
  "bonusTypes": [ { "id": "helping-hand", "name": "Good Samaritan", "points": 25,
                    "hint": "Helped another team get unstuck" } ],   // hint: optional one line for hosts
  "challengePresets": [ { "id": "dark-mode", "title": "O Holy Night Mode", "basePoints": 25 } ],
  "announcements": [
    { "id": "lunch", "emoji": "🍕", "title": "Huzzah the Za!", "subtitle": "Pizza is here!", "sound": "first" }
  ],
  "awardCategories": [
    { "id": "newcomer", "type": "side-prize", "name": "First Fruits: Newest Newcomer",
      "hint": "Hosts' pick: first hackathon or newest to DevConnect", "prize": "☕ Coffee gift card" },  // hint, prize: optional, hosts only
    { "id": "door-prize", "type": "side-prize", "randomDraw": true, "name": "Christmas Door Prize" },
    { "id": "judges-pick", "type": "judged", "name": "The Magi's Choice" },
    { "id": "most-points", "type": "most-points", "name": "Grand Champion" }
  ]                                   // array order = ceremony order; most-points must be last (FR-023)
}
```

## `catalog.json`

```json
[
  { "id": "first-live-url", "name": "First live URL", "category": "deploy", "basePoints": 40,
    "hint": "Host opens the URL on their phone", "level": "big" }
]
```

Neutral ids and names only (FR-012). The Christmas display names live in `theme.json → milestones`.
The 2026 catalog is the table in `docs/challenges.md`.

## Bundled projector audio

A theme with a `projector-audio.json` manifest serves its voices and effects under `/theme/assets/`.
The manifest identifies the theme and maps each preset or milestone ID to a file, its duration
in seconds, and its displayed label for voice clips. Each audio file fits within 200 KB. Record
the source and applicable terms for generated media in the theme's asset credits.

The optional `art.scene` value `winter-village` enables decorative projector scenes.
The host's Twinkling lights control governs the decorative bulbs on roofs and trees.
Reduced motion keeps enabled bulbs steadily lit.
Its optional `ambient` audio group supplies `flock` and `straggler` clips for the shepherd scene, and optional `camels`, `star` and `sleigh` clips for the camel train, shooting star and sleigh scenes. Idle scenes are picked at random, never the same one twice in a row.
Ambient playback yields to regular projector cues and follows the host's mute and motion controls.
