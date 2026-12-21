# Larger locker pictures

**Done:** the ten pictures are now 1560 px wide, enlarged with Real-ESRGAN (anime model) by `tools/upscale_lockers.py`. The notes below are for replacing them with even better art later.

The ten locker pictures on the site are about 520 px wide (cropped from 756 px Gemini images), so they look soft on phones.
Goal: the same ten pictures at 1500 px or wider.

## Start from these files
The originals Gemini made are in `docs/design-handoff/mockups/<slug>.jpg` (potter, trey, taylor, waivers, twood, shain, hudson, galt, ian, cody). Use those, not the cropped site files.

## Option 1 (best for keeping every object exactly as it is): an upscaler
Use an AI upscaler that enlarges without redrawing, at 2x or 3x: Upscayl (free desktop app, "Digital art" model), Real-ESRGAN, or Gemini/Photoshop/Canva "upscale".
Objects, counts and positions stay identical, which matters because each locker already matches the manager's real awards.

## Option 2: ask Gemini to redo each at higher resolution
This can move or change objects, so check each result against the original (counts of trophies, medals, items). Paste with the original attached, one chat per locker:

```
Upscale the attached image to the highest resolution you can (at least 1512 px wide, 9:16 portrait).
Keep it EXACTLY the same: same cabinet, same shelves, same objects in the same places, same colors and cartoon style, same counts of every object.
Do not add, remove, move, redraw or restyle anything. Do not add text, years or logos. Only increase sharpness and resolution.
Keep the dark green background around the cabinet.
```

## Installing them
Put the new images in one folder named `<slug>.png` (or .jpg/.webp), then:

```bash
python3 tools/install_lockers.py /path/to/folder
```

It crops each to the cabinet frame, evens out the backdrop colour, saves `GN-site/img/trophy-case/lockers/<slug>.webp` (max 1400 px wide) and updates the sizes in `js/trophy-case.js`.
Send me the folder (or tell me it is in the repo) and I will run it, check all ten at 1280 px and 375 px, and open the PR.
