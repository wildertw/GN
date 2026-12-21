# Trophy Case v2: multi-agent plan

Goal: ten lockers that each look like they belong to one manager, in one cohesive cartoon style,
without losing what makes ours ours (championship football trophies, exact years, inside jokes,
nameplates, Caddy Bowl, Taylor Bowl belt, same outer cabinet size).

## 1. Who does what

| Agent | Job | Does NOT do |
|---|---|---|
| **Claude Code** (overseer, this repo) | Owns the repo, every line of code, the data, the per-manager layout files, the cabinet kit (frame, boards, hooks, drawn as SVG in the new style), asset QA and integration, tests at 1280 / 375, the one PR | Hand-draw character art |
| **Gemini** | Art direction: style bible, one composition mock-up per manager, style critic on my contact sheets | Final production assets, code |
| **ChatGPT (image generation)** | Production art: every redrawn and new asset, in batches, from the approved style bible | Layout decisions, code |

Why only ONE generator for production art: two image models never match on line weight and shading.
Gemini designs and critiques, ChatGPT draws, I assemble. If ChatGPT refuses something (for example a real
person), the fallback is in section 6.

You are the courier. Agents cannot see each other. Hand-offs are zip files or pasted images, named as in section 5.
Nothing gets merged without your approval.

## 2. Recommended models and effort

Model names move quickly. Use the strongest option on your plan that matches the description.

| Agent | Model | Effort |
|---|---|---|
| Claude Code, architecture and engine work | Claude Opus 5.5 | high |
| Claude Code, asset integration and repeat tasks | Claude Sonnet 5.5 (this session's model) | medium |
| Gemini, style bible and manager mock-ups | Gemini Pro in Thinking mode plus its image model (Nano Banana family, Pro version if offered) | high / extended thinking |
| Gemini, critique of contact sheets | Gemini Pro, Thinking | medium |
| ChatGPT, planning each batch | Strongest GPT model, Thinking, Extended | high |
| ChatGPT, drawing | Its built-in image generation (GPT Image family) | no effort dial; use one batch per chat and regenerate rejects |

## 3. Phases and gates

0. **Facts packet (done).** `docs/design-handoff/manager-facts.json` (real award counts and years per manager) and
   `docs/design-handoff/asset-manifest.csv` (106 current assets with real-world inches). Give both to every agent.
1. **Style bible** (Gemini, then you choose). **Gate 1: you approve one style frame.**
2. **Cabinet kit and engine** (Claude Code, in parallel with 3). Details in section 4.
3. **Pilot locker: Cody (APPROVED, Gate 2 passed)** (Gemini mock-up, ChatGPT assets, Claude assembles). Cody is the pilot because he has the
   emptiest shelf problem. **Gate 2: you approve the pilot at 1280 and 375.**
4. **Remaining nine** in three batches of three: Potter / Trey / Taylor, then Waivers / T Wood / Ian, then Shain / Hudson / Galt.
5. **Polish and PR** (Claude Code): contact sheet, round-trip check, screenshots, PR description. You merge.

## 4. What Claude Code builds (engine and structure)

The current engine fills fixed shelves from a rule list. Your six points need a different model:

1. **Individual shelving.** Keep the outer frame (520 x 1120 art, same inner size). Move the shelves and ledges out of the
   baked image into a per-manager layout file, `data/layouts/<slug>.json`: shelf boards, ledges, dividers, open wall,
   hooks, each with position and length. The frame and back wall stay shared. The cabinet kit (board, ledge cap, hook,
   cubby divider, frame) is drawn as SVG in the new style so any arrangement renders crisply.
2. **Style.** I draw the kit to the style bible; image agents draw the objects.
3. **Fill the space.** A composition pass assigns large pieces (jerseys, posters, banners, memorabilia) to open wall and
   tall bays first, then fills the remaining gaps. Empty bays are an error in the sweep, not a feature. Shelves exist only
   where the manager has things for them.
4. **Hanging awards.** New `hang` slots under shelf lips and on wall hooks: colored ribbons (weekly high, points leader,
   best record) and medals, with a small sway on hover. The per-year championship football trophies stay on shelves.
5. **Natural arrangements.** New piece options: `pile` (mixed stacks of books, games, DVDs), `lean` (rotate and rest against
   a wall or divider), `rotate`, `tilt`, "small beside large" pairing, and height variation. Keep `inches` as the single scale.
6. **Personality.** Each manager's layout file is hand-composed from their mock-up, then opened in the editor for fine tuning.
   The editor gains: move shelves and ledges, rotation handle, pile editing, hook placement.
7. **Kept as is:** years and counts come from site data and are drawn on plates by the engine. No agent draws years or
   other text onto art. Nameplates, Caddy Bowl, Taylor Bowl belt and the football trophies keep their identity.
8. **Tests:** 1280 and 375 screenshots for all ten, no overflow warnings, no empty bay, export/reload round trip on every cabinet.

## 5. Hand-off format

```
design-handoff/
  style-bible/          style frames chosen at Gate 1 (PNG)
  mockups/<slug>.png    one 520:1120 composition mock-up per manager (Gemini)
  assets/<slug>/<file>.png   production assets (ChatGPT), same file names as asset-manifest.csv
  assets/new/<file>.png      new pieces (ribbons, medals, piles)
```

Asset rules (used in every prompt below):

- One object per image. Flat magenta `#FF00FF` background (image models rarely give true transparency; I key it out).
- Longest side 1536 px, 8% empty margin, object fully inside the frame, no shadow on the ground, no cropping.
- Outline: pure dark brown-black `#1b1208`. Thickness scales with real size so it looks the same weight in the
  cabinet: 0.35 inch of real-world thickness, which is about 6% of the longest side for a 6 inch item, 3% at 12 inches,
  1.5% at 24 inches, 0.8% at 48 inches (never above 8% for tiny items).
- Shading: two tones per color only (base plus one shadow tone on the lower right), one small highlight shape. No gradients, no texture, no noise.
- Light from the upper left. Proportions slightly chunky and rounded, like a sticker.
- No text, numbers, years or logos baked in, except where the manifest says the object has a printed word (for example a street sign). Years come from the engine.

## 6. Risks and fallbacks

- **Real people** (Harbaugh poster, Steve Smith bobblehead, George Strait poster, Evan Williams label): generators may refuse or distort. Fallback:
  keep the current art and I add the outline and flat-shade pass, or you approve a caricature-free "inspired by" version.
- **Brand marks** on cans and bottles: keep generic stylized labels, as the current art does.
- **Drift:** each ChatGPT chat is one batch of at most 12 assets with the style bible re-attached; I reject anything off-style at QA rather than fix it in code.
- **Cost of rework:** nothing ships until Gate 2, and `?cabinet=classic` stays available during the rebuild.

---

# Pastable instructions

## A. GEMINI: step 1, style bible (Pro, Thinking, high)

Attach: the 6 sample locker screenshots (greg, scotty, hayden, scarpitti, schilling, gangus), 3 screenshots of our current lockers, `manager-facts.json`.

```
You are the art director for a fantasy football league's online trophy room. Each of ten managers has a locker-style display cabinet drawn as a flat cartoon illustration. I am attaching sample lockers I like (use them for composition and warmth) and screenshots of our current lockers (our content is richer, but our composition is too templated).

Create a STYLE BIBLE as 4 image boards plus a written spec.

Boards:
1. Line and shading sheet: the same 6 objects (a football trophy on a wooden base, a hanging medal on a ribbon, a pennant, a stack of 3 books, a golf putter, a beer can) drawn in the target style, side by side at the same scale.
2. Palette sheet: 16 colors max, including the cabinet wall, shelf wood, trophy gold, ribbon colors (blue, red, white, green, purple), and outline color.
3. Scale sheet: a 6 inch object, a 12 inch object, a 24 inch object and a 48 inch object next to each other so the outline weight and detail level are visibly consistent in the finished cabinet.
4. One full empty locker frame, portrait 520:1120, with the style applied (frame, back wall, two shelf boards, one short ledge, two wall hooks).

Style rules to follow exactly:
- Thick dark outline (#1b1208), same visual weight on every object once placed in the cabinet.
- Simple flat shading: base tone plus ONE shadow tone, one small highlight. No gradients, no textures, no noise.
- Light from the upper left. Chunky, slightly rounded sticker-like proportions. Consistent proportions between objects of the same real-world size.
- No text baked into objects (the app prints years and names).
- Keep the Greenville Natives football trophy (wooden football on a stepped wooden base) as the hero object; show how it fits the new style.

Then write the spec: outline thickness rule, shading rule, palette hex codes, proportion rules, and 10 "do and don't" items.
Return all images at high resolution.
```

## B. GEMINI: step 2, one composition mock-up per manager (Pro, Thinking, high)

Attach: the approved style frame, the sample lockers, `manager-facts.json`, `asset-manifest.csv`. Run once per manager (replace SLUG).

```
Using the attached style bible, design the locker for manager SLUG as a finished mock-up, portrait 520:1120, same outer frame as the style frame.

Read SLUG in manager-facts.json: it lists exactly how many championship, runner-up, third-place, regular-season-best, points-leader, last-place and weekly-high awards this manager has, and every personal item with its real-world size in inches (also in asset-manifest.csv). Draw EVERY award and EVERY personal item, no more and no fewer. Do not draw years or other text; use blank plates.

Composition rules:
1. Individual shelving: choose a shelf arrangement that suits THIS manager (number of shelves, short ledges, open wall, a cubby, hooks). Do not reuse a template. Shelves exist only where they have things to hold.
2. Use the space: jerseys, posters, banners and large memorabilia fill the big open areas. No empty shelf, no large dead space.
3. Hanging awards: ribbons and medals hang from hooks and from the underside of shelves. Championship football trophies stand on shelves; other trophies may sit or hang.
4. Natural arrangement: stack books and video games, lean bats, clubs, cues and similar items against a wall or divider, hang pennants and banners, place small objects beside large ones, vary heights.
5. Keep relative sizes true to the inch sizes in the manifest (a shotgun is 48 in, a comb is 6 in). Trophy sizes: champion 1.0, runner-up 2/3, third-place and other small awards 1/2.
6. Personality: tell the story of this person through the arrangement, for example a cluster for a hobby, a "shrine" corner for an obsession, things piled where they would really be dropped. Give each of the ten lockers a different silhouette.

Output: (a) the mock-up image, (b) a numbered list of every object with its approximate position (shelf or wall, left/center/right, how high), (c) any object you changed in a way the owner might notice, and why.
```

Per-manager personality hooks to append after the prompt (edit as you like; these are drawn from the item list):

- **Cody:** cheerleader megaphone and record player as a "music corner"; pool cue and shotgun leaning against the right wall; Braves pennant high; Caddy #1 bib on a hook; the magazine stack (censored brown paper) low and hidden-looking.
- **Potter:** five-title banner (Three-Peat) as the centerpiece; George Strait poster; DVD stack and the DVD player/TV as a "movie night" shelf; Ricky Bobby ribbons hanging; Pout Cup pacifier on its own tiny ledge.
- **Trey:** commissioner's desk look: gavel and rulebook, ballot box, laptop; Goat the Dog frame; two champion trophies.
- **Taylor:** a home gym: dumbbells on the floor, Bowflex leaning, protein tub and tilapia stacked, infomercial TV, T-Rex with a ring, Rex's Street sign on the wall.
- **Waivers:** airport and desk life: boarding pass, laptop/computer, clipboard, stacked games and controllers, Darth helmet as a trophy of its own.
- **T Wood:** ECU pennant, NCAA 14 game stack and controller, the TAYLOR #1 belt prominently, cereal bowl and lava lamp.
- **Shain:** fedora hung on a hook, Kermit puppet perched on a shelf edge, NC State pennant, basketball and craft beer on the floor, three last-place bowls.
- **Hudson:** a "hall of shame" wall: Ouija board, Maddy frame, neon sign, pennants; golf gear leaned in a corner.
- **Galt:** garage and golf: chainsaw, putter and tees leaned, guitar with the Griddy sneakers, Harbaugh poster, plants, mullet comb.
- **Ian:** backyard: grill, apron on a hook, tongs, Flintstone club leaning, hard hat, whiskey and Tito's, plants, four champions.

## C. CHATGPT: asset batches (image generation, one chat per batch of at most 12)

Start each chat by attaching the style frame, the Scale sheet from the bible, and the current art for those assets (from `GN-site/img/trophy-case/decor/` and `awards/`).

```
I am redrawing a set of individual objects for a cartoon trophy cabinet. Attached: the style bible frames and the CURRENT art of the objects in this batch. Redraw each object in the new style. Keep each object's identity, colors and joke from the current art, changing only the style.

For EACH object, output ONE image:
- One object only, centered, fully inside the frame with about 8% empty margin, on a flat pure magenta background (#FF00FF). No ground shadow, no cast shadow.
- Longest side 1536 px.
- Outline: dark brown-black #1b1208. Thickness is 0.35 inch of real-world size, so use about: 6% of the longest side for a 6 in object, 3% at 12 in, 1.5% at 24 in, 0.8% at 48 in. (Real size is in the list below.)
- Flat shading: one base tone and one shadow tone per color (shadow on lower right), one small highlight, no gradients or textures.
- Light from the upper left, chunky rounded sticker-like proportions, same style as the attached bible.
- No text, numbers, years, or logos unless I say the object carries a printed word.
- Do not add extra props, hands or backgrounds.

Name each result exactly as listed (file name) so I can drop them straight into the project.

Batch list (file name | description | real width in inches | printed word if any):
<PASTE the rows for this batch from asset-manifest.csv>
```

New pieces, in their own batches (same rules; 6 variants each, plus a transparent sheet showing them together):

```
Make 6 variants each of: (1) a hanging award ribbon: a colored ribbon strip with a small gold hook ring at the top and a blank round gold medallion at the bottom (colors: blue, red, white, green, purple, gold); (2) a hanging medal: a lanyard V ribbon with a round medal (gold, silver, bronze, with a lightning bolt, with a star); (3) a rosette ribbon (blue, red, white, purple). Real sizes: ribbon 14 in tall, medal 10 in tall, rosette 6 in. Medallions and rosettes are blank: no text.
```

```
Make small piles: (1) 4 stacked books of different sizes and colors, tilted slightly; (2) a stack of 5 video game cases in different colors, no text or logos; (3) 3 DVD cases stacked; (4) a loose pile of 3 magazines. Each is a single object on the magenta background. Real sizes: books 9 in wide, games 7 in, DVDs 8 in, magazines 10 in.
```

## D. GEMINI: step 3, style critique (Pro, Thinking, medium)

Attach: the style bible plus my contact sheet of the batch (I send you a PNG).

```
Compare the attached batch contact sheet with the style bible. For each object give a PASS or REDRAW and one sentence of reason. Check only: outline weight consistent with real size, only two tones of shading, proportions chunky and consistent, light from upper left, nothing baked in that should not be (text, shadows, backgrounds). Then list the three most common problems so I can fix the prompt for the next batch.
```

## E. CLAUDE CODE: pastable kickoff (Opus 5.5, effort high)

```
You are the overseer for GN trophy case v2 in repo wildertw/gn (site in GN-site/). Read docs/design-handoff/PLAN.md, docs/trophy-case-editor.md and GN-site/js/trophy-case.js first.

Rules: never merge; one PR only; develop and push only on your assigned branch; years and counts come from site data and are drawn by the engine; keep outer cabinet size 520x1120; keep ?cabinet=classic working until I approve; test at 1280 and 375 and save screenshots in docs/screenshots/.

Phase 2 (now): 
1. Design and implement data/layouts/<slug>.json: per-manager shelves, ledges, dividers, hooks (position, length), shared frame and wall.
2. Draw the cabinet kit as SVG (board, ledge, divider, hook, frame) from docs/design-handoff/style-bible/ when it exists; until then use the current kit.
3. Add piece options: pile (mixed stack), lean, rotate, tilt; hanging ribbons and medals from hooks and shelf undersides.
4. Add a composition pass that fills large open areas first and treats an empty bay as a warning.
5. Extend the editor (?edit=1): move shelves and ledges, rotation handle, pile editing, hook placement, same export-then-reload exactness as today.
6. Add an asset QA script (size, alpha after magenta key-out, margin, outline thickness estimate) and a contact-sheet generator.
Report what you built, the checks you ran and their results, and stop for approval at Gate 1 and Gate 2.
```

For the per-manager assembly turns (Sonnet 5.5, effort medium):

```
Assemble the locker for SLUG. Inputs: design-handoff/mockups/SLUG.png and design-handoff/assets/SLUG/. Key out the magenta, trim, rename into GN-site/img/trophy-case/decor/, create data/layouts/SLUG.json and the locker entries to match the mock-up (every award and every item in manager-facts.json, nothing added or dropped), run the asset QA, open the editor to fine-tune, then save screenshots at 1280 and 375 and a contact sheet. List anything that differs from the mock-up and why.
```
