#!/usr/bin/env python3
"""Trey's locker: take down the framed Jameis Winston jersey, put up a small wall shelf and stand the Jameis bobblehead on it.

    python3 tools/trey_cleanup.py GN-site/img/trophy-case/lockers/trey.webp out.webp

The wall where the frame hung is rebuilt by copying a clean wall row down (flat wall with vertical seams, the right edge line
and the side wall all come along). The shelf is drawn to match the others (dark outlines, brown top and front, soft shadow underneath);
the right end meets the cabinet wall on the same slant as the long shelf below. Needs img/trophy-case/decor/trey-jameis-bobblehead.png.
Coordinates are for the 517 px wide picture and scale to any width.
"""
import os
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

BASE_W = 517
SPRITE = os.path.join(os.path.dirname(__file__), "..", "GN-site", "img", "trophy-case", "decor", "trey-jameis-bobblehead.png")
WALL = dict(x=(262, 484), y=(438, 686), src=430)
INK = (22, 13, 8)
TOP, TOP_BACK, FACE = (148, 106, 76), (120, 90, 70), (121, 86, 60)
SHELF = dict(x0=300.0, x1=478.0, yf=654.0, depth=17.0, face=23.0, vp=259.0, back_scale=0.80)   # left end, right wall, front edge, ...
BOBBLE = (372, 649, 168)       # centre x, bottom (the base sits on the shelf) and height


def draw_shelf(res, k):
    s = SHELF
    SS = 3
    pad = 14
    ox, oy = int((s["x0"] - pad) * k), int((s["yf"] - s["depth"] - pad) * k)
    W, H = int((s["x1"] + pad) * k) - ox, int((s["yf"] + s["face"] + 40) * k) - oy
    lay = Image.new("RGBA", (W * SS, H * SS), (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    P = lambda x, y: ((x * k - ox) * SS, (y * k - oy) * SS)
    yb = s["yf"] - s["depth"]
    back = lambda x: s["vp"] + (x - s["vp"]) * s["back_scale"]
    # soft shadow on the wall under the shelf
    sh = Image.new("RGBA", lay.size, (0, 0, 0, 0))
    ImageDraw.Draw(sh).polygon([P(s["x0"] + 5, s["yf"] + s["face"]), P(s["x1"], s["yf"] + s["face"]), P(s["x1"], s["yf"] + s["face"] + 26), P(s["x0"] + 18, s["yf"] + s["face"] + 14)], fill=(30, 38, 48, 70))
    lay.alpha_composite(sh.filter(ImageFilter.GaussianBlur(2.5 * k * SS)))
    d = ImageDraw.Draw(lay)
    lw = max(1, int(round(1.7 * k * SS)))
    # top surface (trapezoid) with a darker strip along the back edge
    top = [P(s["x0"], s["yf"]), P(s["x1"], s["yf"]), P(back(s["x1"]), yb), P(back(s["x0"]), yb)]
    d.polygon(top, fill=TOP)
    d.polygon([P(back(s["x0"]) , yb), P(back(s["x1"]), yb), P(back(s["x1"]) + 3, yb + 4.5), P(back(s["x0"]) - 2, yb + 4.5)], fill=TOP_BACK)
    d.polygon(top, outline=INK, width=lw)
    # front face
    d.rectangle([P(s["x0"], s["yf"]), P(s["x1"] - 1, s["yf"] + s["face"])], fill=FACE, outline=INK, width=lw)
    d.line([P(s["x0"], s["yf"]), P(s["x1"], s["yf"])], fill=INK, width=int(lw * 1.4))
    d.line([P(s["x0"], s["yf"] + s["face"]), P(s["x1"], s["yf"] + s["face"])], fill=INK, width=int(lw * 1.6))
    lay = lay.resize((W, H), Image.LANCZOS)
    res.alpha_composite(lay, (ox, oy))


def main(src, dst):
    im = Image.open(src).convert("RGB")
    k = im.width / BASE_W
    S = lambda v: int(round(v * k))
    a = np.array(im).astype(float)
    out = a.copy()
    mask = np.zeros(a.shape[:2], float)
    x0, x1 = S(WALL["x"][0]), S(WALL["x"][1])
    row = a[S(WALL["src"])]
    for y in range(S(WALL["y"][0]), S(WALL["y"][1])):
        out[y, x0:x1] = row[x0:x1]
        mask[y, x0:x1] = 1
    m = np.array(Image.fromarray((mask * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(0.8 * k))).astype(float)[..., None] / 255.0
    res = Image.fromarray(np.clip(a * (1 - m) + out * m, 0, 255).astype("uint8")).convert("RGBA")
    draw_shelf(res, k)

    sp = Image.open(SPRITE).convert("RGBA")
    sp = sp.crop(sp.getchannel("A").point(lambda v: 255 if v > 8 else 0).getbbox())
    h = S(BOBBLE[2])
    sp = sp.resize((round(sp.width * h / sp.height), h), Image.LANCZOS)
    sh = Image.new("RGBA", (round(sp.width * 1.0), S(8)), (0, 0, 0, 0))
    ImageDraw.Draw(sh).ellipse([0, 0, sh.width - 1, sh.height - 1], fill=(40, 22, 10, 110))
    res.alpha_composite(sh.filter(ImageFilter.GaussianBlur(k)), (S(BOBBLE[0]) - sh.width // 2 + S(4), S(BOBBLE[1]) - sh.height // 2))
    res.alpha_composite(sp, (S(BOBBLE[0]) - sp.width // 2, S(BOBBLE[1]) - sp.height))
    res.convert("RGB").save(dst, quality=92, method=6)


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(*sys.argv[1:])
