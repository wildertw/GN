#!/usr/bin/env python3
"""Josh Hudson's locker: paint out the Ouija board and planchette, then stand Rumple Minze, Tito's and two Bud Lights on the bay floor.

    python3 tools/hudson_cleanup.py GN-site/img/trophy-case/lockers/hudson.webp out.webp

The wall behind the board is vertical slats, so a clean wall row is copied straight down; the junction line between wall and
floor is copied from a clean column and the floor is a flat colour per row. Needs the bottles in img/trophy-case/props/
(tools/make_locker_props.py). Coordinates are for the 518 px wide picture and scale to any width.
"""
import os
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

BASE_W = 518
PROPS = os.path.join(os.path.dirname(__file__), "..", "GN-site", "img", "trophy-case", "props")
WALL = dict(x=(84, 336), y=(893, 1030), src=880)           # box, and a clean wall row above the board
JUNCTION = dict(x=(84, 336), y=(1028, 1042), col=345)      # wall/floor line, copied from a clean column
FLOOR = dict(y=(1042, 1077), x1=336, src=(338, 430))
DIAG = lambda y: 68.0 - (y - 1033) * 0.7                   # slanted edge where the floor meets the left wall
# (prop, centre x, height) standing on the floor; feet at FEET_Y
BOTTLES = [("rumple-minze-bottle", 122, 134), ("titos-bottle", 174, 128), ("bud-light-bottle", 224, 116), ("bud-light-bottle", 258, 116)]
FEET_Y = 1064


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
    jx0, jx1 = S(JUNCTION["x"][0]), S(JUNCTION["x"][1])
    for y in range(S(JUNCTION["y"][0]), S(JUNCTION["y"][1])):
        out[y, jx0:jx1] = a[y, S(JUNCTION["col"])]
        mask[y, jx0:jx1] = 1
    f0, f1 = S(FLOOR["src"][0]), S(FLOOR["src"][1])
    for y in range(S(FLOOR["y"][0]), S(FLOOR["y"][1])):
        c = np.median(a[y, f0:f1], axis=0)
        xl = S(DIAG(y / k) + 3.2)
        out[y, xl:S(FLOOR["x1"])] = c
        mask[y, xl:S(FLOOR["x1"])] = 1
    m = np.array(Image.fromarray((mask * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(0.8 * k))).astype(float)[..., None] / 255.0
    res = Image.fromarray(np.clip(a * (1 - m) + out * m, 0, 255).astype("uint8")).convert("RGBA")

    for name, cx, h in BOTTLES:
        sp = Image.open(os.path.join(PROPS, name + ".png")).convert("RGBA")
        hh = S(h)
        sp = sp.resize((round(sp.width * hh / sp.height), hh), Image.LANCZOS)
        sh = Image.new("RGBA", (round(sp.width * 1.5), S(9)), (0, 0, 0, 0))
        ImageDraw.Draw(sh).ellipse([0, 0, sh.width - 1, sh.height - 1], fill=(30, 40, 46, 110))
        res.alpha_composite(sh.filter(ImageFilter.GaussianBlur(k)), (S(cx) - sh.width // 2 + S(5), S(FEET_Y) - sh.height // 2))
        res.alpha_composite(sp, (S(cx) - sp.width // 2, S(FEET_Y) - sp.height))
    res.convert("RGB").save(dst, quality=92, method=6)


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(*sys.argv[1:])
