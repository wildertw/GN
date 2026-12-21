#!/usr/bin/env python3
"""Paint the old TV out of the bottom bay of Taylor's Gemini locker picture (the live wind-up T-Rex goes there).

    python3 tools/remove_taylor_tv.py GN-site/img/trophy-case/lockers/taylor.webp out.webp

Back wall: flat panel plus vertical slat lines, rebuilt from a clean row to the right by whole slats
(63.5 px). Floor line and floor: copied from a clean strip beside the TV. Coordinates are for the 672 px
wide picture and scale to a larger render.
"""
import sys
from PIL import Image, ImageFilter
import numpy as np

BASE_W = 672
SLAT = 63.5
X0, X1 = 86, 306            # columns the TV and its shadow cover
PANEL_X = 108               # the lighter back panel starts here (left of it the wall is darker)
WALL_Y = (972, 1090)        # panel top .. floor line
LINE_Y = (1090, 1099)       # the floor's back edge line
FLOOR_Y = (1099, 1147)
DARK_ROW, PANEL_ROW = 965, 1000
CLEAN_X = (315, 345)        # clean strip right of the TV's shadow (floor and wall)
JUNCTION = lambda y: 108 - (y - 1092) * 0.62       # where the floor meets the dark left side wall


def main(src, dst):
    im = Image.open(src).convert("RGB")
    k = im.width / BASE_W
    a = np.array(im).astype(float)
    out = a.copy()
    mask = np.zeros(a.shape[:2], float)
    S = lambda v: int(round(v * k))
    row = a[S(PANEL_ROW)]
    xs = np.arange(S(X1) + 2)

    def panel_at(x):
        xb = x / k
        n = int(np.ceil((306 - xb) / SLAT)) if xb < 306 else 0
        sx = (xb + n * SLAT) * k
        i = int(np.floor(sx)); f = sx - i
        return row[i] * (1 - f) + row[i + 1] * f

    prof = np.array([panel_at(x) for x in xs])
    dark = a[S(DARK_ROW)]
    for y in range(S(WALL_Y[0]), S(WALL_Y[1])):
        for x in range(S(X0), S(X1)):
            out[y, x] = prof[x] if x >= S(PANEL_X) else dark[x]
            mask[y, x] = 1
    cx0, cx1 = S(CLEAN_X[0]), S(CLEAN_X[1])
    side_x = S(88)                                  # a clean column of the dark side wall
    for y in range(S(LINE_Y[0]), S(FLOOR_Y[1])):
        v = np.median(a[y, cx0:cx1], axis=0)
        if y < S(1094):                             # the line itself runs on to the frame
            lo = S(X0)
        else:
            lo = max(S(X0), int(round(JUNCTION(y / k) * k)) + 1)
            out[y, S(X0):lo] = a[y, side_x]
            mask[y, S(X0):lo] = 1
        out[y, lo:S(X1)] = v
        mask[y, lo:S(X1)] = 1
    m = np.array(Image.fromarray((mask * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(0.8 * k))).astype(float)[..., None] / 255.0
    res = np.clip(a * (1 - m) + out * m, 0, 255).astype("uint8")
    Image.fromarray(res).save(dst, quality=92, method=6)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
