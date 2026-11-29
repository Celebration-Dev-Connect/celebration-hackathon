# Christmas 2026 theme assets

All assets here were made for this repository and are released under its MIT license
(no third-party files, so nothing to attribute).

| File | What | How it was made |
|---|---|---|
| `night-sky.svg` | Projector background: night sky, the star in the east, dark hills | Generated SVG (seeded random stars) |
| `first.wav` | 1st-place celebration | Synthesized bell tones; melody is the opening of *Joy to the World* (public domain, 1719/1839) |
| `second.wav` | 2nd-place banner | Synthesized bell arpeggio |
| `toast.wav` | Small award toast | One synthesized bell |
| `countdown.wav` | Final-minutes warning | Synthesized bells |
| `reveal.wav` | Ceremony build-up | Synthesized drum roll and chord |
| `champion.wav` | Grand Champion reveal | Synthesized bells; melody is the opening of *Hark! The Herald Angels Sing* (public domain, 1840) |

Fonts: the theme uses system fonts (Georgia for display), so no font files are bundled.
Regenerate the sounds with `python3 ../tools/make-sounds.py .` from this folder. Any
replacement must stay under 200 KB and have an open license recorded here.
