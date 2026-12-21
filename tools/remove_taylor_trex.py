#!/usr/bin/env python3
"""Paint the little T-Rex figurine out of Taylor's Gemini locker picture so the live wind-up T-Rex can stand there.

    python3 tools/remove_taylor_trex.py GN-site/img/trophy-case/lockers/taylor.webp out.webp

The wall behind it is rebuilt from a clean row above (the slat line and the cabinet edge come with it) and
the shelf top from a clean strip to its left. Coordinates are for the 672 px wide picture and scale to a larger render.
"""
import sys
from PIL import Image, ImageFilter
import numpy as np

BASE_W = 672
WALL_X, WALL_Y, WALL_SRC = (513, 604), (470, 544), 466      # wall behind the toy; clean row above it
SHELF_X, SHELF_Y, SHELF_SRC = (513, 592), (544, 558), (500, 511)   # shelf top; clean strip left of the toy


def main(src, dst):
    im = Image.open(src).convert("RGB")
    k = im.width / BASE_W
    a = np.array(im).astype(float)
    out = a.copy()
    mask = np.zeros(a.shape[:2], float)
    S = lambda v: int(round(v * k))
    for y in range(S(WALL_Y[0]), S(WALL_Y[1])):
        out[y, S(WALL_X[0]):S(WALL_X[1])] = a[S(WALL_SRC), S(WALL_X[0]):S(WALL_X[1])]
        mask[y, S(WALL_X[0]):S(WALL_X[1])] = 1
    s0, s1 = S(SHELF_SRC[0]), S(SHELF_SRC[1])
    for y in range(S(SHELF_Y[0]), S(SHELF_Y[1])):
        out[y, S(SHELF_X[0]):S(SHELF_X[1])] = np.median(a[y, s0:s1], axis=0)
        mask[y, S(SHELF_X[0]):S(SHELF_X[1])] = 1
    m = np.array(Image.fromarray((mask * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(1.0 * k))).astype(float)[..., None] / 255.0
    res = np.clip(a * (1 - m) + out * m, 0, 255).astype("uint8")
    Image.fromarray(res).save(dst, quality=92, method=6)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
