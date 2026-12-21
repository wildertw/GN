#!/usr/bin/env python3
"""Lee Galt's locker: paint out the framed "Wanted" poster and the two pairs of sneakers, then stand a bourbon bottle on the empty shelf.

    python3 tools/galt_cleanup.py GN-site/img/trophy-case/lockers/galt.webp out.webp

The poster's wall is rebuilt by copying a clean wall row down (the wall is flat colour with vertical seams).
The sneaker shelf is rebuilt the same way, plus a column of the shelf top copied from the gap between the shoes,
and the two slanted ends of the shelf are redrawn. Needs img/trophy-case/props/bourbon-bottle.png (tools/make_locker_props.py).
Coordinates are for the 518 px wide picture and scale to any width.
"""
import os
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

BASE_W = 518
PROP = os.path.join(os.path.dirname(__file__), "..", "GN-site", "img", "trophy-case", "props", "bourbon-bottle.png")
POSTER = dict(x=(290, 444), y=(388, 594), src=380,      # box and the clean wall row above it
              keep=[(424.4, 550.5), (425.0, 548.4), (428, 545.6), (445, 543.0), (445, 600), (405, 600), (405, 575), (425.5, 574.5), (425.5, 568), (425.0, 562), (424.6, 556)])   # the toilet trophy, left alone
SHOES = dict(x=(183, 457), wall_y=(698, 779), wall_src=707, top_y=(779, 806), gap=(318.5, 322.5))
LEFT_END = ((185.0, 781.0), (160.0, 805.0))     # slanted left end of the shelf (back, front)
RIGHT_END = ((452.0, 781.0), (479.0, 805.0))
BOTTLE_AT = (318, 804, 94)                     # centre x, bottom (stands on the shelf top) and height


def main(src, dst):
    im = Image.open(src).convert("RGB")
    k = im.width / BASE_W
    S = lambda v: int(round(v * k))
    a = np.array(im).astype(float)
    out = a.copy()
    mask = np.zeros(a.shape[:2], float)

    # --- poster
    px0, px1 = POSTER["x"]
    py0, py1 = POSTER["y"]
    row = a[S(POSTER["src"])]
    for y in range(S(py0), S(py1)):
        out[y, S(px0):S(px1)] = row[S(px0):S(px1)]
        mask[y, S(px0):S(px1)] = 1

    # --- shoes: wall above the shelf
    sx0, sx1 = SHOES["x"]
    wrow = a[S(SHOES["wall_src"])]
    for y in range(S(SHOES["wall_y"][0]), S(SHOES["wall_y"][1])):
        out[y, S(sx0):S(sx1)] = wrow[S(sx0):S(sx1)]
        mask[y, S(sx0):S(sx1)] = 1
    # --- shoes: back edge and top of the shelf, copied from the gap between the shoes
    g0, g1 = S(SHOES["gap"][0]), S(SHOES["gap"][1])
    for y in range(S(SHOES["top_y"][0]), S(SHOES["top_y"][1])):
        base_y = y / k
        xl = LEFT_END[0][0] + (base_y - LEFT_END[0][1]) * (LEFT_END[1][0] - LEFT_END[0][0]) / (LEFT_END[1][1] - LEFT_END[0][1])
        xr = RIGHT_END[0][0] + (base_y - RIGHT_END[0][1]) * (RIGHT_END[1][0] - RIGHT_END[0][0]) / (RIGHT_END[1][1] - RIGHT_END[0][1])
        c = np.median(a[y, g0:g1], axis=0)
        out[y, S(xl) + 4:S(xr) - 4] = c
        mask[y, S(xl) + 4:S(xr) - 4] = 1
    m = np.array(Image.fromarray((mask * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(0.9 * k))).astype(float)[..., None] / 255.0
    keep = Image.new("L", (a.shape[1], a.shape[0]), 0)
    ImageDraw.Draw(keep).polygon([(S(x), S(y)) for x, y in POSTER["keep"]], fill=255)
    m = m * (1 - np.array(keep).astype(float)[..., None] / 255.0)      # after the blur, so the toilet's edge stays sharp
    res = Image.fromarray(np.clip(a * (1 - m) + out * m, 0, 255).astype("uint8")).convert("RGBA")

    # --- bourbon bottle with a flat cast shadow
    sp = Image.open(PROP).convert("RGBA")
    h = S(BOTTLE_AT[2])
    sp = sp.resize((round(sp.width * h / sp.height), h), Image.LANCZOS)
    bx, by = S(BOTTLE_AT[0]) - sp.width // 2, S(BOTTLE_AT[1]) - sp.height
    sh = Image.new("RGBA", (sp.width * 2, sp.height // 6), (0, 0, 0, 0))
    ImageDraw.Draw(sh).ellipse([0, 0, sh.width - 1, sh.height - 1], fill=(40, 24, 12, 90))
    res.alpha_composite(sh.filter(ImageFilter.GaussianBlur(k)), (S(BOTTLE_AT[0]) - sh.width // 2 + S(6), S(BOTTLE_AT[1]) - sh.height // 2 - S(1)))
    res.alpha_composite(sp, (bx, by))
    res.convert("RGB").save(dst, quality=92, method=6)


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(*sys.argv[1:])
