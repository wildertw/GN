#!/usr/bin/env python3
"""Paint the laptop out of Trey's Gemini locker picture.

    python3 tools/remove_trey_laptop.py GN-site/img/trophy-case/lockers/trey.webp out.webp

Same method as tools/remove_shain_basketball.py: the wall above the laptop is clean, so each column is
copied straight down from one clean row (slats and the dark strip by the frame come out right); the
shelf edge line and floor are painted from measured colours. The red rulebook at the right stays.
The live coding laptop (js/trophy-live.js, 'laptop') takes its place. Coordinates are for the 517 px
wide picture and scale to a larger render of the same crop.
"""
import sys
from PIL import Image, ImageFilter
import numpy as np

BASE_W = 517
WALL_SRC = 935
WALL = [((76, 233), (940, 1018)), ((76, 221), (1018, 1030))]   # x range, y range; the rulebook starts at x 221 from y 1018
LINE_X, LINE_Y = (76, 221), 1030
LINE = [(71, 77, 68), (11, 15, 5), (21, 21, 12), (22, 18, 13), (22, 18, 15), (20, 18, 17), (61, 61, 61)]   # rows 1030-1036, measured
FLOOR_Y, FLOOR_RIGHT, FLOOR_COL = (1037, 1079), 220, (98, 106, 114)


def main(src, dst):
    im = Image.open(src).convert("RGB")
    k = im.width / BASE_W
    a = np.array(im).astype(float)
    out = a.copy()
    mask = np.zeros(a.shape[:2], float)
    S = lambda v: int(round(v * k))

    def put(y, x0, x1, vals):
        out[y, S(x0):S(x1)] = vals
        mask[y, S(x0):S(x1)] = 1

    for (x0, x1), (y0, y1) in WALL:
        for y in range(S(y0), S(y1)):
            put(y, x0, x1, a[S(WALL_SRC), S(x0):S(x1)])
    for i, c in enumerate(LINE):
        put(S(LINE_Y) + i, LINE_X[0], LINE_X[1], c)
    for y in range(S(FLOOR_Y[0]), S(FLOOR_Y[1])):
        yy = y / k
        put(y, 67 - (yy - 1040) * 0.7 + 6, FLOOR_RIGHT + max(0, yy - 1042) * 0.45, FLOOR_COL)   # right of the shelf's left diagonal, up to the rulebook (its edge slants right)
    m = np.array(Image.fromarray((mask * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(1.0 * k))).astype(float)[..., None] / 255.0
    Image.fromarray(np.clip(a * (1 - m) + out * m, 0, 255).astype("uint8")).save(dst, quality=90, method=6)


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(*sys.argv[1:])
