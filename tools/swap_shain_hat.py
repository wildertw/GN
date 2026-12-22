#!/usr/bin/env python3
"""Swap the fedora on Shain's small shelf for the cowboy hat in his Gemini locker picture.

    python3 tools/swap_shain_hat.py GN-site/img/trophy-case/lockers/shain.webp out.webp

The fedora is painted out (the wall above the shelf is rebuilt from a clean row, the shelf top from
a clean strip beside the hat) and img/trophy-case/decor/shain-cowboy-hat.png is set on the shelf
with a flat cast shadow. Coordinates are for the 518 px wide picture and scale to a larger render.
"""
import os
import sys
from PIL import Image, ImageFilter
import numpy as np

BASE_W = 518
HAT = os.path.join(os.path.dirname(__file__), "..", "GN-site", "img", "trophy-case", "decor", "shain-cowboy-hat.png")
WALL_X, WALL_Y, WALL_SRC = (327, 445), (566, 619), 563     # wall behind the hat; clean row above it
SHELF_X, SHELF_Y, SHELF_SRC = (328, 445), (619, 643), (323, 327)   # shelf top and its edge lines; clean strip beside the hat
HAT_AT = (401, 636, 100)      # centre x, bottom (brim sits on the shelf top) and width; Stretch Armstrong stands to its left
SHADOW = (4, 3)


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
    base = Image.fromarray(np.clip(a * (1 - m) + out * m, 0, 255).astype("uint8")).convert("RGBA")

    hat = Image.open(HAT).convert("RGBA")
    hat = hat.crop(hat.getchannel("A").point(lambda v: 255 if v > 8 else 0).getbbox())
    w = S(HAT_AT[2])
    h = int(round(hat.height * w / hat.width))
    hat = hat.resize((w, h), Image.LANCZOS)
    hx, hy = S(HAT_AT[0]) - w // 2, S(HAT_AT[1]) - h
    sh = Image.new("RGBA", hat.size, (27, 18, 8, 0))
    sh.putalpha(hat.getchannel("A").point(lambda v: int(v * 0.3)))
    base.alpha_composite(sh, (hx + S(SHADOW[0]), hy + S(SHADOW[1])))
    base.alpha_composite(hat, (hx, hy))
    base.convert("RGB").save(dst, quality=90, method=6)


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(*sys.argv[1:])
