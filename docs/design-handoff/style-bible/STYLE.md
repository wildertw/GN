# Trophy Room style bible (Gemini boards, reviewed by Claude Code)

Boards: `board1-line-and-shading.webp`, `board2-palette.png`, `board3-scale.webp`, `board4-empty-frame.webp`.
Status: **proposed for Gate 1**. Items marked AMENDED differ from Gemini's text and are the version to use.

## Rules kept from Gemini

- **Outline:** `#1B1208`, never pure black. Rounded caps and joins. Weight 3 px on the 520 x 1120 cabinet (6 px at 2x),
  inner detail lines half of that.
- **Shading:** one flat base tone, one hard shadow tone (right and bottom faces, under overhangs), one small
  `#F7F1E3` highlight at the upper left. No gradients, grain, halftone or soft shadows.
- **Light:** from the upper left, everywhere, including the cabinet.
- **Cast shadows inside the cabinet:** flat hard strips in `#6B737B` under shelves, ledges and hooks.
- **Front view:** straight-on, or a slight flat three-quarter view for books and bases. No vanishing-point perspective.
- **Resting objects touch their shelf; hanging objects hang from a hook or a shelf lip.** Nothing floats.
- **No text, years, names or logos baked in.** The site prints years on blank plates.
- **Chunky rounded sticker proportions** that read at thumbnail size.
- **Hero trophy:** upright wooden football with cream laces on a stepped wooden base with a blank gold plaque.

## Palette (core 16)

| # | Name | Hex | # | Name | Hex |
|---|---|---|---|---|---|
| 01 | Outline Ink | `#1B1208` | 09 | Trophy Gold | `#E8B238` |
| 02 | Cabinet Frame | `#4B525A` | 10 | Trophy Gold Shade | `#B8821B` |
| 03 | Cabinet Wall | `#8A929A` | 11 | Highlight Cream | `#F7F1E3` |
| 04 | Cabinet Wall Shade | `#6B737B` | 12 | Ribbon White | `#EAE6DC` |
| 05 | Shelf Wood | `#7A5E48` | 13 | Ribbon Blue | `#2E6BB0` |
| 06 | Shelf Wood Shade | `#574131` | 14 | Ribbon Red | `#C83E37` |
| 07 | Trophy Wood | `#A86434` | 15 | Ribbon Green | `#3B7A52` |
| 08 | Trophy Wood Shade | `#78431F` | 16 | Ribbon Purple | `#6E468F` |

## AMENDED

1. **Palette is the core, not a cage.** Sixteen colors cannot draw a putter shaft, a whiskey bottle, a lava lamp or a
   Panthers helmet. Add four neutrals to the core: Steel `#9AA3AB`, Steel Shade `#6C757D`, Charcoal `#2B2E30`,
   Paper `#D8CDB4`. Each object may also bring up to **three accent hues of its own** (jersey team colors, a bottle
   label), each still following base + one shadow + highlight.
2. **Scale is 7.0 px per inch on the 520 px cabinet** (the engine's `inchesToW` of 1.35 % of width per inch),
   not 7.5. A 12 in object is about 84 px wide, a 24 in jersey about 168 px.
3. **Outline weight per image.** Gemini says to export at final cabinet size; our artwork is made large and scaled, so the
   rule becomes: outline = 3 px on the 520 px cabinet = 0.43 inch of real-world size, which as a share of an image's
   longest side is **0.43 / inches** (7% at 6 in, 3.6% at 12 in, 1.8% at 24 in, 0.9% at 48 in; never above 8%
   or below 0.7%). `tools/trophy_assets.py qa` checks this from `asset-manifest.csv`.
4. **Cabinet frame.** Board 4's recessed mitred bevel (a perspective box) eats about 12% of the width and clashes with
   flat items. The kit uses a flat frame: outer frame, thin inset band (about 10 px), flat wall. Colors from the palette
   (frame `#4B525A`, wall `#8A929A`), walnut boards `#7A5E48` with a `#574131` front lip and a hard `#6B737B` shadow strip,
   black hooks in Outline Ink. Frame outer size stays 520 x 1120.
5. **"Don't line trophies up like soldiers"** does not apply to league championships: the champion football trophies stay
   in one row on a shelf (their identity). It applies to everything else.
6. **Resolution.** The boards arrived at 2000 x 1125 (palette board 512 x 288), smaller than described. The palette
   table above is the source of truth, not the palette image.

## Open question for Gate 1

Walnut wood boards (Gemini) versus our current dark steel boards: walnut is warmer and sets props off better. Recommended: walnut.
