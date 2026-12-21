# Plan: years on the trophy name plates (locker pictures)

The Gemini locker pictures show gold name plates under many trophies, but they are blank. Goal: show the season(s) on each plate, legibly on desktop and phone, without redrawing the pictures.

## Approach: a live text overlay, not burned-in text

Burning years into the webp would need a re-edit whenever a year changes and blurs when scaled. An overlay uses the data we already have (`lockers.json`) and stays crisp.

1. **Find the plates.** Add `PLATES` to `js/trophy-case.js`: per slug, a list of `[left, top, width, height]` boxes in pixels of the `base` picture (same system as `ART_LIVE`, so the 1560 px renders and Taylor's stretch need no changes). A helper script `tools/find_plates.py` detects them: threshold the gold plate colour (warm yellow, low blue), take connected components with a plate-like aspect (about 3:1 to 6:1) and size, and write a draft list for review. Plates that the detector misses or merges get fixed by hand.
2. **Map plates to trophies.** Each plate gets the `id` of the trophy item above it (nearest item whose box sits directly over the plate). The mapping is stored next to the box so it is explicit and reviewable. Items with no plate (medals, jerseys, props) are skipped.
3. **Draw the text.** For each plate, render a small absolutely positioned element over the picture: the year or years from the trophy's data (`2019`, `'19 '23`, or `×3` with a tooltip if there are more than three), in the plate's dark engraved colour, scaled with the picture (font size = plate height x 0.55). Use `container` units so it scales with the card and the pop-up.
4. **Legibility on phones.** In the small card the plate is only about 10 px tall, so years there are hidden; they appear in the pop-up and in the hover/tap hint (`liveHints`). Long lists collapse to the latest year plus a count.
5. **Gemini vs built mode.** The built cabinet already prints plates from data, so no change. `?built=1` is the fallback.
6. **Checks.** A Playwright test opens every locker, compares plate count to trophy count per slug, flags overlays that overflow their plate, and takes screenshots at 375 and 1280 px.

## Open questions for the owner

- Show only the championship year, or every season a trophy covers?
- Should medals and jerseys also get a caption (they have no plate)?
- OK to hand-place any plate the detector misses (about one per locker expected)?

## Estimate

About half a day: detector and mapping (1 to 2 h), overlay and scaling (1 h), review of all ten lockers (1 to 2 h).
