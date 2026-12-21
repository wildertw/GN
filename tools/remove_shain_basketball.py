#!/usr/bin/env python3
"""Paint the basketball out of Shain's Gemini locker picture.

    python3 tools/remove_shain_basketball.py GN-site/img/trophy-case/lockers/shain.webp out.webp

Same method as tools/remove_twood_bay.py. Nothing hides the wall above the ball, so every column
of it is copied straight down from one clean row (the wall, the left frame post and the dark band
beside it come out right); the shelf edge line and floor are painted from measured colours, and the
ball's shadow is covered by flat floor. The live tube man (js/trophy-live.js, 'tubeman') takes its
place. Coordinates are for the 518 px wide picture and scale to a larger render of the same crop.
"""
import sys
from PIL import Image, ImageFilter
import numpy as np

BASE_W = 518
WALL_X, WALL_Y, WALL_SRC = (56, 205), (924, 1030), 915
LINE_X, LINE_Y = (70, 205), 1030
LINE = [(98, 98, 96), (15, 11, 6), (28, 22, 15), (29, 20, 14), (19, 12, 10), (52, 49, 50)]   # rows 1030-1035, measured
FLOOR_Y, FLOOR_RIGHT, FLOOR_COL = (1036, 1079), 205, (97, 107, 113)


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

    for y in range(S(WALL_Y[0]), S(WALL_Y[1])):
        put(y, WALL_X[0], WALL_X[1], a[S(WALL_SRC), S(WALL_X[0]):S(WALL_X[1])])
    for i, c in enumerate(LINE):
        put(S(LINE_Y) + i, LINE_X[0], LINE_X[1], c)
    for y in range(S(FLOOR_Y[0]), S(FLOOR_Y[1])):
        yy = y / k
        put(y, 67 - (yy - 1040) * 0.7 + 6, FLOOR_RIGHT, FLOOR_COL)   # right of the shelf's left diagonal
    m = np.array(Image.fromarray((mask * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(1.0 * k))).astype(float)[..., None] / 255.0
    Image.fromarray(np.clip(a * (1 - m) + out * m, 0, 255).astype("uint8")).save(dst, quality=90, method=6)


if __name__ == "__main__":
    if len(sys.argv) != 2 + 1:
        sys.exit(__doc__)
    main(*sys.argv[1:])
