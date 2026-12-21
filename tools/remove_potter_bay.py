#!/usr/bin/env python3
"""Paint the TV, DVD player and DVD stack out of Potter's Gemini locker picture.

    python3 tools/remove_potter_bay.py GN-site/img/trophy-case/lockers/potter.webp out.webp

Same method as tools/remove_twood_bay.py. The back wall is flat colour with vertical slat lines
(63 px apart) and a lighter panel from y 860 down, so under the TV it is rebuilt by sliding a clean
row sideways by whole slats; the shelf edge line and the floor are painted from measured colours;
the stack's overlap with the right frame post is rebuilt from a clean row. Coordinates are for the
518 px wide picture and scale to a larger render of the same crop. The live TV and DVD player
(js/trophy-live.js, 'dvdtv') take their place.
"""
import sys
from PIL import Image, ImageFilter
import numpy as np

BASE_W = 518
BAND_Y, STEP_Y = (853, 860), 860            # dark band above the lighter panel; the TV top pokes into it
BAND_SRC, PANEL_SRC = 845, 880              # clean rows
LEFT_X = (76, 98)                           # strip left of the panel: dark band colour all the way down
TV_X = (98, 301)                            # wall columns to rebuild under the TV and its shadow
STACK_X = (301, 440)                        # wall behind the DVD stack: copy the clean row straight down
SLAT, SLAT_RANGE = 62.75, (303, 440)        # slat period, and where row PANEL_SRC is clean
WALL_END = 1029
LINE = [(48, 48, 48), (20, 19, 13), (26, 25, 16), (28, 29, 20), (91, 92, 87)]   # rows 1029-1033, measured
LINE_X = (76, 446)
FLOOR_Y, FLOOR_COL = (1034, 1079), (98, 106, 113)
POST_X, POST_Y, POST_SRC = (440, 470), (965, 1034), 950     # stack over the right frame post and side wall
DIAG_X, DIAG_Y, DIAG_SHIFT = (440, 463), (1034, 1054), (12, 18)   # frame diagonal under the stack's corner, copied from lower down it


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

    for y in range(S(BAND_Y[0]), S(STEP_Y)):
        put(y, LEFT_X[0], 445, a[S(BAND_SRC), S(LEFT_X[0]):S(445)])
    for y in range(S(STEP_Y), S(WALL_END)):
        put(y, LEFT_X[0], LEFT_X[1], a[S(BAND_SRC), S(LEFT_X[0]):S(LEFT_X[1])])
        put(y, STACK_X[0], STACK_X[1], a[S(PANEL_SRC), S(STACK_X[0]):S(STACK_X[1])])
    # under the TV: each column borrows the same column of the clean row one or more slats to the right
    xs = np.arange(S(TV_X[0]), S(TV_X[1]))
    srcx = xs.astype(float)
    for i, x in enumerate(xs):
        sx = x / k
        while sx < SLAT_RANGE[0]:
            sx += SLAT
        srcx[i] = min(S(SLAT_RANGE[1]) - 1, int(round(sx * k)))
    row = a[S(PANEL_SRC)][srcx.astype(int)]
    for y in range(S(STEP_Y), S(WALL_END)):
        out[y, xs] = row
        mask[y, xs] = 1
    # the shelf edge line, then the floor
    for y in range(S(FLOOR_Y[0]), S(FLOOR_Y[1])):
        yy = y / k
        x0 = 67 - (yy - 1040) * 0.7 + 6                  # left diagonal of the shelf
        x1 = 445 + (yy - 1033) / 1.45 - 5 if yy >= DIAG_Y[1] else DIAG_X[0]   # right diagonal
        put(y, x0, x1, FLOOR_COL)
    # right frame post and side wall where the stack overlapped them
    for y in range(S(POST_Y[0]), S(POST_Y[1])):
        put(y, POST_X[0], POST_X[1], a[S(POST_SRC), S(POST_X[0]):S(POST_X[1])])
    for i, c in enumerate(LINE):
        put(S(1029) + i, LINE_X[0], LINE_X[1], c)
    dx, dy = S(DIAG_SHIFT[0]), S(DIAG_SHIFT[1])
    for y in range(S(DIAG_Y[0]), S(DIAG_Y[1])):
        put(y, DIAG_X[0], DIAG_X[1], a[y + dy, S(DIAG_X[0]) + dx:S(DIAG_X[1]) + dx])
    m = np.array(Image.fromarray((mask * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(1.0 * k))).astype(float)[..., None] / 255.0
    res = a * (1 - m) + out * m
    Image.fromarray(np.clip(res, 0, 255).astype("uint8")).save(dst, quality=90, method=6)


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(*sys.argv[1:])
