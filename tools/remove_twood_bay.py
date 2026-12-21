#!/usr/bin/env python3
"""Paint the game stack, controller and surge protector out of T Wood's Gemini locker picture.

    python3 tools/remove_twood_bay.py GN-site/img/trophy-case/lockers/twood.webp out.webp

Same method as tools/remove_ian_grill.py: the wall is flat colour with vertical slat lines, so it
is rebuilt by repeating one clean row downward; the floor is rebuilt row by row from a thin clean
strip. The surge protector's cord loops over the cabinet's right frame, so that corner is
rebuilt from a clean row too. The coloring books at the left stay. Coordinates are for the
518 px wide picture and scale to a larger render of the same crop. The live NCAA TV
(js/trophy-live.js) takes the place.
"""
import sys
from PIL import Image, ImageFilter
import numpy as np

BASE_W = 518
WALL_X, WALL_Y, SRC_ROW = (199, 445), (925, 1027), 945      # back wall, rebuilt from one clean row
LINE_Y, LINE_SRC_X = (1027, 1037), (329, 333)                # wall/shelf edge line, from a clean gap
FLOOR_X, FLOOR_Y, FLOOR_SRC = (199, 441), (1037, 1079), (329, 333)
FLOOR_ROWS = (1058, 1076)                                    # clean rows: the floor is one flat colour
CORD_X, CORD_Y, CORD_SRC = (440, 463), (1000, 1034), 996     # cord loop over the right frame post
DIAG_Y, DIAG_SHIFT = (1034, 1056), (15, 22)                  # frame diagonal, copied from further down it


def main(src, dst):
    im = Image.open(src).convert("RGB")
    k = im.width / BASE_W
    a = np.array(im).astype(float)
    out = a.copy()
    mask = np.zeros(a.shape[:2], float)
    S = lambda v: int(round(v * k))
    wx0, wx1 = S(WALL_X[0]), S(WALL_X[1])
    for y in range(S(WALL_Y[0]), S(WALL_Y[1])):
        out[y, wx0:wx1] = a[S(SRC_ROW), wx0:wx1]
        mask[y, wx0:wx1] = 1
    l0, l1 = S(LINE_SRC_X[0]), S(LINE_SRC_X[1])
    for y in range(S(LINE_Y[0]), S(LINE_Y[1])):
        out[y, wx0:wx1] = np.median(a[y, l0:l1], axis=0)
        mask[y, wx0:wx1] = 1
    f0, f1 = S(FLOOR_SRC[0]), S(FLOOR_SRC[1])
    fx0, fx1 = S(FLOOR_X[0]), S(FLOOR_X[1])
    flat = np.median(a[S(FLOOR_ROWS[0]):S(FLOOR_ROWS[1]), f0:f1].reshape(-1, 3), axis=0)
    for y in range(S(FLOOR_Y[0]), S(FLOOR_Y[1])):
        xr = max(fx1, S(445 + (y / k - 1033) / 1.45 - 5)) if y / k >= DIAG_Y[1] else fx1   # up to the diagonal
        out[y, fx0:xr] = flat
        mask[y, fx0:xr] = 1
    cx0, cx1 = S(CORD_X[0]), S(CORD_X[1])
    for y in range(S(CORD_Y[0]), S(CORD_Y[1])):
        out[y, cx0:cx1] = a[S(CORD_SRC), cx0:cx1]
        mask[y, cx0:cx1] = 1
    for y in range(S(LINE_Y[0]), S(LINE_Y[1])):          # the shelf edge line runs on to the frame post
        out[y, cx0:wx1] = np.median(a[y, l0:l1], axis=0)
    dx, dy = S(DIAG_SHIFT[0]), S(DIAG_SHIFT[1])
    for y in range(S(DIAG_Y[0]), S(DIAG_Y[1])):
        out[y, cx0:cx1] = a[y + dy, cx0 + dx:cx1 + dx]
        mask[y, cx0:cx1] = 1
    m = np.array(Image.fromarray((mask * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(1.0 * k))).astype(float)[..., None] / 255.0
    res = a * (1 - m) + out * m
    Image.fromarray(np.clip(res, 0, 255).astype("uint8")).save(dst, quality=90, method=6)


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(*sys.argv[1:])
