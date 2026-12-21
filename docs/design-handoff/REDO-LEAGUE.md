# Redo: league pieces, flat style (ChatGPT)

Attach: style bible boards 1 to 4, `STYLE.md`, and the five pieces you got back (`assets/league/*.png`) as the shape/identity reference.

```
Redraw these 5 objects in a strictly FLAT cartoon style. The attached versions have the right shapes, but they are too glossy.
Keep each object's shape, colors and joke. Change only the rendering.

HARD RULES (the previous batch broke these):
- Each color gets exactly TWO tones: a base tone and ONE hard-edged shadow tone on the lower right. Shadows are crisp shapes, not blends.
- ONE small cream (#F7F1E3) highlight shape per major part, upper left. Highlights are crisp stripes, not glows.
- NO gradients, NO gloss, NO soft shadows, NO metal shine, NO wood-grain or texture lines, NO noise. Wood is a flat brown with one darker flat band.
- Use at most 12 colors in the whole image. Palette: outline #1B1208, Trophy Wood #A86434 / shade #78431F, Gold #E8B238 / shade #B8821B,
  cream #F7F1E3, charcoal #2B2E30, steel #9AA3AB / #6C757D, ribbon blue #2E6BB0, red #C83E37, green #3B7A52, white #EAE6DC.
- Thick dark outline #1B1208 as a share of the longest side: champion trophy 1.5%, crown 5%, golden football 5%, toilet 3.6%, medal 7%.
- Chunky, rounded, sticker-like. Light from the upper left.
- Blank plates, no text, numbers, years or logos.
- One object per image, centered, 8% margin, flat pure magenta #FF00FF background, no ground shadow. 1536 px on the longest side.

File | object | real height in inches
champion-league-trophy.png | wooden football trophy, stepped 3-tier base, blank gold plate | 28
crown.png | gold crown, one big green gem, small red and green gems, red velvet inside | 8
golden-football.png | golden football on a small stand with a black base and blank gold plate | 8
toilet-bowl.png | white toilet with gold seat on a black base with a blank gold plate | 12
weekly-high.png | round black-and-gold medal with a gold lightning bolt and two stars, blue ribbon on top | 6
```

## If it still adds gradients
Ask for SVG instead; flat vector can't have gradients. Paste:

```
Output each object as a clean SVG (viewBox 0 0 1000 1000, object centered, transparent background, no <linearGradient>, no <radialGradient>,
no filters, no opacity effects, only solid fills and strokes, stroke #1B1208, round joins). Same rules and palette as above.
```
Send me the SVG text or files; I render them to PNG myself.
