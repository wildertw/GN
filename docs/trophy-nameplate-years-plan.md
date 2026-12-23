# Years on the trophy name plates (built)

Status: **built.** Each name plate in the finished locker pictures now shows its season, and hovering, focusing or tapping a trophy opens a card with the season, award name and story.

## How it works

- `GN-site/data/plates.json` lists every plate: `{ "t": award, "b": [left, top, width, height] }` in pixels of the 518 px wide base picture (so it scales with any render). `t` is `champion` (wooden football), `regSeasonBest` (crown), `runnerUp` (silver cup), `pointsLeader` (golden football) or `lastPlace` (red dragon; `r` turns the year to match its tilted plate). The round medals have no plate, so their entries sit on the disc: `third` (bronze, one per third-place season, shows the year) and `weeklyHigh` (the gold medal, shows its number of weekly highs instead of a year).
- Years are not stored. `js/trophy-case.js` reads the same live data as the built cabinet (the sheet), collects each award's seasons oldest first, and puts them on that award's plates in reading order (shelf by shelf, left to right). Next season's trophy appears as a new year on the next plate once the picture has a plate for it; until then it is simply not shown.
- A plate with no season stays blank. If a picture has more trophies than the data has seasons, the extra plates are blank; if the data has more, the newest seasons wait until the picture is redrawn.
- The text is drawn over the plate, sized to the plate (`cqw` units, so it scales with the pop-up). Plates are tiny on a phone, so the card is the readable version.
- Room cards (the small lockers on the Trophy Room page) show no years or cards.

## Keeping it right

- `tools/find_plates.py <slug> [overlay.png]` finds gold and silver plate rectangles in a picture and draws them numbered.
- `tools/build_plates.py` turns those finds into `plates.json` (the medal discs are listed in its `MEDALS`, measured from the picture; `tools/find_medals.py` is a first-draft finder): its `SPEC` says which numbered plate is which award, and lists the few plates the finder misses (pale gold and tilted ones) by hand. After repainting or replacing a locker picture, re-run `find_plates.py`, check the numbers against the overlay, edit `SPEC`, and re-run `build_plates.py`.
- The red dragons are placed by `tools/add_locker_props.py`, so their plates are not measured: `--boxes` prints them for `DRAGONS` in `build_plates.py`.
- Today every picture matches the data exactly (for example Trey: 2 champions, 4 best-record crowns, 2 runner-up cups, 2 points-leader footballs, 1 red dragon). The check is `GNTrophyCase`'s pop-up: no plate is left blank.
