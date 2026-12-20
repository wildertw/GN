# Gate 2: Cody pilot packet

Everything below is ready to paste. Order: **Gemini first (mock-up), ChatGPT second (art)**, then send me both.
Outline rule is the **approved** one (style bible amendment): `0.43 / real inches` of the longest side, clamped 0.7%-8%.
(This replaces the 0.35 numbers in PLAN.md section B and C.)

## What to attach every time
- `docs/design-handoff/style-bible/board1-line-and-shading.webp`, `board2-palette.png`, `board3-scale.webp`, `board4-empty-frame.webp`
- `docs/design-handoff/style-bible/STYLE.md`
- `docs/design-handoff/manager-facts.json`, `docs/design-handoff/asset-manifest.csv`
- For ChatGPT also: the current art for the batch (`GN-site/img/trophy-case/decor/cody-*.png`, `awards/*.png`)

## Step 1. GEMINI (Pro, Thinking, high): Cody mock-up
Paste Prompt B from PLAN.md with SLUG = `cody`, then paste this block after it:

```
Cody Clodfelter. Exact counts, draw all of them, blank plates, no text:
- 2 championship football trophies (stand together on one shelf, same row)
- 2 best-regular-season crowns
- 3 points-leader awards: hang them as BLUE ribbons with gold medals from hooks
- 13 weekly-high awards: ONE lightning-bolt medal with a red "x13" badge is fine
- 2 toilet bowls (last place)
- Framed jersey: purple ECU "HARDY 2", top right corner
Personal items (inches): comb + wraparound shades 6; Caddy #1 bib 12 (on a hook); shotgun 48 (hooked on the wall, long);
shotgun shells 1.3 (4 of them); pool cue 40 (leaning right); pool balls 2.25 (6 of them); Braves pennant 30 (hung high);
brown-paper magazine stack 8 (3 of them, low and a little hidden); cheerleader megaphone 10; record player 11 (beach music).
Personality: a "music corner" (megaphone + record player), a hunting and pool corner on the right wall, the pennant high,
the bib on its own hook, the magazines piled low like they were dropped there. Keep the cabinet frame exactly as the frame in the style bible.
Output the numbered object list too, with shelf/wall, left/center/right, and height.
```

Send me: the mock-up image and the numbered list.

## Step 2. CHATGPT: Cody batch C1 (10 personal items)
New chat. Attach the style bible boards and the current Cody art. Paste:

```
I am redrawing objects for a cartoon trophy cabinet. Attached: the approved style bible and the CURRENT art of the objects in this batch.
Redraw each object in the new style. Keep each object's identity, colors and joke from the current art; change only the style.

For EACH object output ONE image:
- One object only, centered, fully inside the frame with about 8% empty margin, on a flat pure magenta background (#FF00FF).
  No ground shadow, no cast shadow, no extra props, hands or backgrounds.
- Longest side 1536 px.
- Outline: dark brown-black #1B1208. Thickness = 0.43 inch of real-world size, so use about: 8% of the longest side for objects of 5 in or less,
  7% at 6 in, 5% at 8 in, 4% at 11 in, 3.5% at 12 in, 1.4% at 30 in, 1.1% at 40 in, 0.9% at 48 in.
- Flat cel shading: base tone + ONE hard shadow tone on the lower right + ONE small cream (#F7F1E3) highlight on the upper left. No gradients, no texture, no noise.
- Use the style bible palette; each object may add at most 3 accent colors.
- Chunky, rounded, sticker-like proportions. Light from the upper left.
- No text, numbers, years or logos baked in.
- Name each result exactly as listed.

file | description | real inches (longest side)
cody-comb-shades.png | pocket hair comb with wraparound shades | 6
cody-caddy-bib.png | white golf caddy bib, green trim, blank (the number and year are added later) | 12
cody-shotgun.png | over-under shotgun, wood stock, long, horizontal | 48
cody-shotgun-shell.png | one red shotgun shell | 1.3
cody-pool-cue.png | pool cue, long, near-vertical or diagonal | 40
cody-pool-ball.png | one striped pool ball | 2.25
cody-braves-pennant.png | navy and red triangular pennant, no lettering | 30
cody-wrapped-magazine-book.png | stack of magazines wrapped in plain brown paper, with a black censor bar | 8
cody-megaphone.png | purple and gold cheerleader megaphone | 10
cody-record-player.png | small suitcase-style record player with a spinning 45 | 11
```

Drop the 10 PNGs in `docs/design-handoff/assets/cody/` (or send them to me) with those exact file names.

## Step 3. CHATGPT: Cody batch C2 (league pieces, used by every manager)
Same chat settings and rules. These are the trophies every locker shares, so Cody is where they get approved.

```
(same rules as above)
Real sizes: champion football trophy 28 in tall (the year plate stays BLANK); crown 8; golden football 8; toilet bowl 12; weekly-high lightning medal 6.
champion-league-trophy.png | wooden football trophy on a stepped wooden base with a blank gold plate, 3 tiers like the attached | 28
crown.png | gold crown with green and red jewels, blank | 8
golden-football.png | golden football on a small base | 8
toilet-bowl.png | gold-rimmed toilet trophy on a small base with a blank plate | 12
weekly-high.png | round gold medal with a lightning bolt on a blue ribbon, blank (the x13 badge is added later) | 6
```

Save as `docs/design-handoff/assets/league/<file>`.

## Step 4. What I do when it lands
1. `tools/trophy_assets.py key` (magenta out), `qa` (outline weight vs inches, 16+4 palette, margin), `sheet` (contact sheet).
2. Rebuild Cody's `data/layouts/cody.json` against the Gemini mock-up in the v2 engine and editor.
3. Screenshots at 1280 and 375 under `docs/screenshots/trophy-case-v2/`, then you decide at **Gate 2**.

**Gate 2 checklist (you approve):** nothing overlaps, no dead shelf, every Cody award and item present, years correct,
the style matches the bible, the champion trophies read at 375 px, and it feels like Cody.
