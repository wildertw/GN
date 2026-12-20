# Trophy case layout editor

Drag, resize, layer and re-shelve every piece in a cabinet, then export the layout as JSON.

## Open it

- `GN-site/trophy-editor.html`, or
- any page URL with `?edit=1`, then go to **Trophy Room** and click a cabinet.
  (`index.html?edit=1#trophyroom`)

Test locally: `cd GN-site && python3 -m http.server 8000`, then open
`http://localhost:8000/trophy-editor.html`.

The editor loads on demand, so visitors never download it.

## What you can do

| Action | How |
|---|---|
| Move | Drag. Sideways sets `x`; up/down jumps to the nearest shelf. |
| Resize | Drag the gold dot on the selected piece, or type a **Width %**. |
| Layer | **Layer (z)** box, **Bring to front**, **Send to back**, or `[` and `]`. |
| Lift off the shelf | **Raise %** (or `Alt` + up/down). For wall-hung pieces such as pennants. |
| Standing / back row / hanging | **Position** drop-down. |
| Pick a piece hidden behind another | Click it in the list on the right. |
| Undo | **Undo** button or `Ctrl`+`Z`. |
| Nudge | Arrow keys (`Shift` = bigger steps), `+` / `-` for size. |

Auto trophies, pennants, framed jerseys and personal items are all editable.
The cabinet is laid out by the live engine, so what you see is what visitors see.

## Save it

**Download lockers.json** (or **Copy JSON**) and replace `GN-site/data/lockers.json` with it.

- Only `shelf`, `x`, `w`, `z`, `place` and `raise` are written; stories, labels and art are untouched.
- Auto trophies (titles, 2nd, 3rd, ...) that you moved get their own entry with `award` and `year`.
- Cabinets you did not change are left exactly as they were.
- **Pin every piece** (on by default) writes a position for every piece on a cabinet you edited, so
  future auto awards cannot shuffle your arrangement. Turn it off to write only the pieces you moved.
- A piece can be no wider than its shelf allows. The editor stops you there, because the engine would anyway.

## Sizes

- `awards.json` `defaultWidth` is **% of the cabinet width**: champion 20, runner-up 13.33 (2/3 of
  champion), third 10 (1/2 of champion). Caddy bowl, toilet bowl, crown and golden football match third.
  On the classic cabinet champions are `rows: 2` (two shelves tall); the 440 cabinet sets `awardRows: 1`
  because its bays are tall enough for one shelf. The 440 cabinet's `autoShelves` picks the shelf for each
  automatic award, and it never shrinks awards (`minScale: 1`, `overlap: 0`): a row that is full spills
  to the next shelf, so the tier ratio stays true.
- Framed jerseys sit in the top-right corner of the 440 cabinet (pinned `shelf`, `x`, `w`).
- Personal items give **`inches`** (their real width as drawn, left edge to right edge of the PNG) in
  `lockers.json`. One scale in `cabinet.json` (`inchesToW`, % of cabinet width per inch) turns it into `w`.
  An explicit `w` still wins. Pennants are 30 in.
- On a phone a 5% trophy is about 16 px wide: its shape reads, its year plate does not. Tap it for the year.

## 440-style cabinet (default)

The default cabinet is a tall gray-wall case with short ledges alternating with full shelves
(after 440 & Friends). `?cabinet=classic` shows the old wooden cabinet.

- Art: `img/trophy-case/awards/cabinet-440.webp` (source: `docs/art/cabinet-440.svg`, 520 x 1120).
- Geometry and scale: `variants.440` in `data/cabinet.json`. A shelf may have `left` / `right` limits.
- Positions you pin belong to one cabinet. The default uses `data/lockers.json`; with
  `?cabinet=classic` the engine prefers `data/lockers.classic.json` (falls back to `lockers.json`),
  and the editor downloads under that name. `?edit=1&cabinet=classic` edits it.
