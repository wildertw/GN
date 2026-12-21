#!/usr/bin/env python3
"""Paint the iMac, keyboard and mouse out of Waivers' Gemini locker picture.

    python3 tools/remove_waivers_imac.py GN-site/img/trophy-case/lockers/waivers.webp out.webp

Same method as tools/remove_ian_grill.py: the back wall is flat colour with vertical slat
lines, so it is rebuilt by repeating one clean pixel row downward; the floor is rebuilt row
by row from a clean strip at its left. Coordinates are for the 517 px wide picture and scale
to a larger render of the same crop. The live 1998 PC (js/trophy-live.js) takes its place.
"""
import sys
from PIL import Image, ImageFilter
import numpy as np

BASE_W = 517
WALL_X = (76, 308)      # columns to rebuild (the controllers start at 310)
WALL_Y = (862, 1029)    # rows of the lit wall panel
SRC_ROW = 868           # a clean row of that panel
FLOOR_X = (92, 308)     # the floor's left edge is diagonal, so it starts further in
FLOOR_Y = (1029, 1090)
FLOOR_SRC = (96, 112)   # clean floor strip


def main(src, dst):
    im = Image.open(src).convert("RGB")
    k = im.width / BASE_W
    a = np.array(im).astype(float)
    out = a.copy()
    mask = np.zeros(a.shape[:2], float)
    S = lambda v: int(round(v * k))
    for y in range(S(WALL_Y[0]), S(WALL_Y[1])):
        out[y, S(WALL_X[0]):S(WALL_X[1])] = a[S(SRC_ROW), S(WALL_X[0]):S(WALL_X[1])]
        mask[y, S(WALL_X[0]):S(WALL_X[1])] = 1
    f0, f1 = S(FLOOR_SRC[0]), S(FLOOR_SRC[1])
    for y in range(S(FLOOR_Y[0]), S(FLOOR_Y[1])):
        out[y, S(FLOOR_X[0]):S(FLOOR_X[1])] = np.median(a[y, f0:f1], axis=0)
        mask[y, S(FLOOR_X[0]):S(FLOOR_X[1])] = 1
    m = np.array(Image.fromarray((mask * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(1.0 * k))).astype(float)[..., None] / 255.0
    res = a * (1 - m) + out * m
    Image.fromarray(np.clip(res, 0, 255).astype("uint8")).save(dst, quality=90, method=6)


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(*sys.argv[1:])
