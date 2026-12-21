#!/usr/bin/env python3
"""Paint the golf driver and the three golf balls out of the bottom bay of Josh Hudson's Gemini locker picture
(the live trackball golf arcade cabinet goes there).

    python3 tools/remove_hudson_golf.py GN-site/img/trophy-case/lockers/hudson.webp out.webp

The club leans across the back wall and the right side wall, so the strip it covers (with its soft shadow) is
rebuilt from a clean row above the grip (the slats, the cabinet edge and the side wall are all vertical).
The floor is a flat colour with the back edge line copied from a clean column; the floor's right diagonal edge is
redrawn. Coordinates are for the 518 px wide picture and scale to a larger render.
"""
import sys
from PIL import Image, ImageDraw, ImageFilter
import numpy as np

BASE_W = 518
WALL_ROW = 698                     # clean row above the grip
WALL_Y = (700, 1031)
X_HI = 477                         # keeps the cabinet's outer edge line at x 480
FLOOR_Y = (1031, 1077)
FLOOR = (99, 110, 115)
LINE_SRC = (322, 327)              # clean bit of the floor's back edge line
LINE_ROWS = (1028, 1037)
SIDE_AT = (458, 476, 1040)         # clean side wall beside the floor diagonal: x0, x1, row
LEFT_X = 326                       # floor fill starts here (head tip at 330, ouija board ends at 305)
INK = (22, 16, 12)
XC = lambda y: 444.5 + (y - 1031) * 0.72      # centre of the floor's right diagonal line


def club_left(y):
    """left edge of the grip/shaft at row y, with a margin"""
    if y < 803:
        return 450 - 0.19 * (y - 708) - 12
    return 436.7 - 0.2335 * (y - 806.7) - 12


def main(src, dst):
    im = Image.open(src).convert("RGB")
    k = im.width / BASE_W
    a = np.array(im).astype(float)
    out = a.copy()
    mask = np.zeros(a.shape[:2], float)
    S = lambda v: int(round(v * k))

    wall = a[S(WALL_ROW)]
    for y in range(S(WALL_Y[0]), S(WALL_Y[1])):
        lo = max(S(LEFT_X), int(club_left(y / k) * k) if y / k < 1010 else S(LEFT_X))
        out[y, lo:S(X_HI)] = wall[lo:S(X_HI)]
        mask[y, lo:S(X_HI)] = 1

    lx0, lx1 = S(LINE_SRC[0]), S(LINE_SRC[1])
    line = {y: np.median(a[y, lx0:lx1], axis=0) for y in range(S(LINE_ROWS[0]), S(LINE_ROWS[1]))}
    sx0, sx1, sy = SIDE_AT
    side = np.median(a[S(sy), S(sx0):S(sx1)], axis=0)
    for y in range(S(LINE_ROWS[0]), S(FLOOR_Y[1])):
        yb = y / k
        for x in range(S(LEFT_X), S(X_HI)):
            xc = XC(yb) * k
            if x > xc + 2 * k:                 # right of the floor diagonal: side wall
                v = side if y >= S(1031) else wall[x]
            elif y in line and yb < 1036.5:
                v = line[y]
            else:
                v = np.array(FLOOR)
            out[y, x] = v
            mask[y, x] = 1
    m = np.array(Image.fromarray((mask * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(0.8 * k))).astype(float)[..., None] / 255.0
    base = Image.fromarray(np.clip(a * (1 - m) + out * m, 0, 255).astype("uint8")).convert("RGBA")

    # redraw the floor's right diagonal edge line
    ss = 4
    lay = Image.new("RGBA", (base.width * ss, base.height * ss), (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    y0, y1 = 1033, FLOOR_Y[1]
    d.line([(XC(y0) * k * ss, y0 * k * ss), (XC(y1) * k * ss, y1 * k * ss)], fill=INK + (255,), width=int(3.6 * k * ss))
    lay = lay.resize(base.size, Image.LANCZOS)
    base.alpha_composite(lay)
    base.convert("RGB").save(dst, quality=92, method=6)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
