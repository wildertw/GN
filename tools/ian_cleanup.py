#!/usr/bin/env python3
"""Ian's locker: paint out the Flintstone club and the leopard tunic (with its hook), then lean two fishing poles in the bay.

    python3 tools/ian_cleanup.py GN-site/img/trophy-case/lockers/ian.webp out.webp

The tunic hung on the right-hand hook; the hook goes with it and the wall is rebuilt by copying a clean wall row down.
The club leaned in the bottom-left corner: the wall there is the same slat pattern repeating every 62.9 px, so it is
rebuilt from the slats one period to the right; the floor is a flat colour with a slanted edge on the left.
Needs img/trophy-case/props/fishing-poles.png (tools/make_locker_props.py). Coordinates are for the 518 px wide picture.
"""
import os
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

BASE_W = 518
PROP = os.path.join(os.path.dirname(__file__), "..", "GN-site", "img", "trophy-case", "props", "fishing-poles.png")
TUNIC = dict(x=(413, 484), y=(298, 650), src=292)
PERIOD = 62.9                                   # wall slat period
CLUB_X, CLUB_Y = (72.0, 137.0), (856, 1041)     # wall, copied from one slat period to the right
SIDE_X, SIDE_SRC = (40.0, 71.5), 850            # dark side wall and its edge line, copied from a clean row above
FLOOR_Y, FLOOR_X1, FLOOR_SRC = (1041, 1077), 137.0, (150, 190)
DIAG = lambda y: 68.0 - (y - 1033) * 0.7        # slanted edge where the floor meets the side wall
POLES_AT = (77, 1062, 215)                      # left edge, bottom (feet on the floor) and height


def main(src, dst):
    im = Image.open(src).convert("RGB")
    k = im.width / BASE_W
    S = lambda v: int(round(v * k))
    a = np.array(im).astype(float)
    out = a.copy()
    mask = np.zeros(a.shape[:2], float)

    # tunic and its hook
    x0, x1 = S(TUNIC["x"][0]), S(TUNIC["x"][1])
    row = a[S(TUNIC["src"])]
    for y in range(S(TUNIC["y"][0]), S(TUNIC["y"][1])):
        out[y, x0:x1] = row[x0:x1]
        mask[y, x0:x1] = 1

    # club: wall and seam from one slat period to the right, side wall from a clean row
    shift = S(PERIOD)
    cx0, cx1 = S(CLUB_X[0]), S(CLUB_X[1])
    for y in range(S(CLUB_Y[0]), S(CLUB_Y[1])):
        out[y, cx0:cx1] = a[y, cx0 + shift:cx1 + shift]
        mask[y, cx0:cx1] = 1
        out[y, S(SIDE_X[0]):S(SIDE_X[1])] = a[S(SIDE_SRC), S(SIDE_X[0]):S(SIDE_X[1])]
        mask[y, S(SIDE_X[0]):S(SIDE_X[1])] = 1
    # club: floor and its shadow
    f0, f1 = S(FLOOR_SRC[0]), S(FLOOR_SRC[1])
    for y in range(S(FLOOR_Y[0]), S(FLOOR_Y[1])):
        c = np.median(a[y, f0:f1], axis=0)
        xl = S(DIAG(y / k) + 3.2)
        out[y, xl:S(FLOOR_X1)] = c
        mask[y, xl:S(FLOOR_X1)] = 1
    m = np.array(Image.fromarray((mask * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(0.8 * k))).astype(float)[..., None] / 255.0
    res = Image.fromarray(np.clip(a * (1 - m) + out * m, 0, 255).astype("uint8")).convert("RGBA")

    # fishing poles with a soft shadow on the floor
    sp = Image.open(PROP).convert("RGBA")
    h = S(POLES_AT[2])
    sp = sp.resize((round(sp.width * h / sp.height), h), Image.LANCZOS)
    px, py = S(POLES_AT[0]), S(POLES_AT[1]) - sp.height
    sh = Image.new("RGBA", (sp.width, S(10)), (0, 0, 0, 0))
    ImageDraw.Draw(sh).ellipse([int(sp.width * .35), 0, sh.width - 1, sh.height - 1], fill=(30, 36, 44, 120))
    res.alpha_composite(sh.filter(ImageFilter.GaussianBlur(k * 1.2)), (px + S(3), S(POLES_AT[1]) - sh.height // 2 - S(2)))
    res.alpha_composite(sp, (px, py))
    res.convert("RGB").save(dst, quality=92, method=6)


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(*sys.argv[1:])
