#!/usr/bin/env python3
"""Paint the barbecue grill out of Ian's Gemini locker picture.

    python3 tools/remove_ian_grill.py GN-site/img/trophy-case/lockers/ian.webp out.webp

The back wall is flat colour with thin vertical slat lines, so the wall behind the
grill is rebuilt by repeating one clean pixel row downward (the slat lines are
vertical, so they stay put). The steam crosses a slat, so there the row is taken
one slat (63 px) to the right. The floor is rebuilt from a clean column to its left.
Coordinates are for the 518 px wide picture and scale to any larger render of the
same crop. The grill's place is taken by the live fish tank (js/trophy-live.js).
"""
import sys
from PIL import Image, ImageFilter
import numpy as np

BASE_W = 518
SLAT = 63            # distance between two slat lines
STEAM = (228, 296)   # columns the steam wisps cover
SRC_ROW = 872        # a clean row of the lit wall panel
TOP_END = 862        # the wall is darker above this row
WALL = (174, 346)    # columns to rebuild
FLOOR_SRC = (140, 170)
FLOOR_TOP, FLOOR_BOT = 1026, 1080
WALL_TOP, WALL_BOT = 833, 1026
# the plant's fronds reach in at the right below this row
PLANT_Y, PLANT_X = 938, 331


def main(src, dst):
    im = Image.open(src).convert("RGB")
    k = im.width / BASE_W
    a = np.array(im).astype(float)
    out = a.copy()
    S = lambda v: int(round(v * k))
    mask = np.zeros(a.shape[:2], float)

    x0, x1 = S(WALL[0]), S(WALL[1])
    for x in range(x0, x1):
        sx = x
        if S(STEAM[0]) <= x <= S(STEAM[1]):
            sx = x + S(SLAT)
        for y in range(S(WALL_TOP), S(WALL_BOT)):
            lim = x1 if y < S(PLANT_Y) else S(PLANT_X)
            if x >= lim:
                continue
            if y < S(TOP_END):
                # darker band above the lit panel: copy the same row from a clean column
                out[y, x] = a[y, sx] if sx != x else a[y, x]
            else:
                out[y, x] = a[S(SRC_ROW), sx]
            mask[y, x] = 1
    # floor: one colour per row from a clean column band at the left
    f0, f1 = S(FLOOR_SRC[0]), S(FLOOR_SRC[1])
    for y in range(S(FLOOR_TOP), S(FLOOR_BOT)):
        row = np.median(a[y, f0:f1], axis=0)
        for x in range(x0, x1):
            out[y, x] = row
            mask[y, x] = 1
    m = Image.fromarray((mask * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(1.0 * k))
    m = np.array(m).astype(float)[..., None] / 255.0
    res = a * (1 - m) + out * m
    Image.fromarray(np.clip(res, 0, 255).astype("uint8")).save(dst, quality=90, method=6)


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(*sys.argv[1:])
