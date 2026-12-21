#!/usr/bin/env python3
"""Swap two pieces in Cody's Gemini locker picture.

    python3 tools/paint_cody_bay.py GN-site/img/trophy-case/lockers/cody.webp out.webp

1. The framed HARDY #2 jersey is painted out (the wall behind it is rebuilt from one clean row)
   and the mounted buck head (img/trophy-case/decor/cody-buck-mount.png) is placed where it hung.
2. The record player on the floor is painted out (wall, shelf edge line and floor rebuilt). The live
   singing bass (js/trophy-live.js, 'bass') hangs on the wall in its place.

Same method as tools/remove_twood_bay.py. Coordinates are for the 518 px wide picture and scale to
a larger render of the same crop.
"""
import os
import sys
from PIL import Image, ImageFilter
import numpy as np

BASE_W = 518
BUCK = os.path.join(os.path.dirname(__file__), "..", "GN-site", "img", "trophy-case", "decor", "cody-buck-mount.png")
FRAME_X, FRAME_Y, FRAME_SRC = (80, 302), (378, 654), 376        # frame, mat and its shadow; clean wall row
BUCK_AT = (188, 392, 250)                                       # centre x, top and height of the buck art (trimmed to its outline)
BUCK_SHADOW = (5, 6)                                            # flat cast shadow, like the other pieces
PLAYER_X, PLAYER_Y, PLAYER_SRC = (141, 293), (917, 1030), 912   # record player, its shadow; clean wall row
LINE_X, LINE_Y = (141, 293), 1030                               # shelf edge line: five rows, measured in the clean gap by the shotgun
LINE = [(63, 64, 59), (17, 14, 8), (26, 18, 12), (28, 17, 12), (60, 62, 60)]
FLOOR_X, FLOOR_Y, FLOOR_COL = (141, 293), (1035, 1079), (100, 108, 114)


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

    for y in range(S(FRAME_Y[0]), S(FRAME_Y[1])):
        put(y, FRAME_X[0], FRAME_X[1], a[S(FRAME_SRC), S(FRAME_X[0]):S(FRAME_X[1])])
    for y in range(S(PLAYER_Y[0]), S(PLAYER_Y[1])):
        put(y, PLAYER_X[0], PLAYER_X[1], a[S(PLAYER_SRC), S(PLAYER_X[0]):S(PLAYER_X[1])])
    for i, c in enumerate(LINE):
        put(S(LINE_Y) + i, LINE_X[0], LINE_X[1], c)
    for y in range(S(FLOOR_Y[0]), S(FLOOR_Y[1])):
        put(y, FLOOR_X[0], FLOOR_X[1], FLOOR_COL)
    m = np.array(Image.fromarray((mask * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(1.0 * k))).astype(float)[..., None] / 255.0
    base = Image.fromarray(np.clip(a * (1 - m) + out * m, 0, 255).astype("uint8")).convert("RGBA")

    buck = Image.open(BUCK).convert("RGBA")
    buck = buck.crop(buck.getchannel("A").point(lambda v: 255 if v > 8 else 0).getbbox())
    h = S(BUCK_AT[2])
    w = int(round(buck.width * h / buck.height))
    buck = buck.resize((w, h), Image.LANCZOS)
    bx, by = S(BUCK_AT[0]) - w // 2, S(BUCK_AT[1])
    sh = Image.new("RGBA", buck.size, (27, 18, 8, 0))
    sh.putalpha(buck.getchannel("A").point(lambda v: int(v * 0.3)))
    base.alpha_composite(sh, (bx + S(BUCK_SHADOW[0]), by + S(BUCK_SHADOW[1])))
    base.alpha_composite(buck, (bx, by))
    base.convert("RGB").save(dst, quality=90, method=6)


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(*sys.argv[1:])
