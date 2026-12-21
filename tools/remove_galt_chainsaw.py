#!/usr/bin/env python3
"""Paint the chainsaw out of the bottom bay of Lee Galt's Gemini locker picture (the live bonsai sawmill goes there).

    python3 tools/remove_galt_chainsaw.py GN-site/img/trophy-case/lockers/galt.webp out.webp

Back wall: rebuilt from a clean row above the chainsaw (vertical slats, so a row copies straight down).
Floor line and floor: flat colours measured from clean strips. The chainsaw bar hid the lower right of the
guitar's body, so that bit of the body (fill and outline) is redrawn as an ellipse arc.
Coordinates are for the 518 px wide picture and scale to a larger render.
"""
import sys
from PIL import Image, ImageDraw, ImageFilter
import numpy as np

BASE_W = 518
X0, X1 = 128, 399           # columns the chainsaw and its shadow cover
WALL_ROW = 935              # clean wall row above the chainsaw handle
WALL_TOP, LINE_Y, FLOOR_Y1 = 940, (1030, 1036), 1079
GUITAR_EDGE_X = 185         # right of this the wall is bare behind the bar
GUITAR_BAR_TOP = 1013       # the bar starts to hide the guitar here
PUTTER_X = 369              # the putter head starts here (below the line)
FLOOR = (98, 105, 112)
LINE_SRC = (436, 446)       # clean bit of the floor's back edge line, right of the putter
GUITAR = dict(cx=113.0, cy=997.5, rx=71.0, ry=65.0)
FILL_AT = (122, 1034)       # clean guitar body colour next to the bar tip
EDGE_AT = (183, 1006)       # a visible bit of the body outline


def main(src, dst):
    im = Image.open(src).convert("RGB")
    k = im.width / BASE_W
    a = np.array(im).astype(float)
    out = a.copy()
    mask = np.zeros(a.shape[:2], float)
    S = lambda v: int(round(v * k))

    def ell(x, y):
        g = GUITAR
        return ((x / k - g["cx"]) / g["rx"]) ** 2 + ((y / k - g["cy"]) / g["ry"]) ** 2

    wall = a[S(WALL_ROW)]
    for y in range(S(WALL_TOP), S(LINE_Y[0])):
        for x in range(S(X0), S(X1)):
            if x < S(GUITAR_EDGE_X) and (y < S(GUITAR_BAR_TOP) or ell(x, y) <= 1.0):
                continue            # guitar body above the bar stays
            out[y, x] = wall[x]
            mask[y, x] = 1
    lx0, lx1 = S(LINE_SRC[0]), S(LINE_SRC[1])
    for y in range(S(LINE_Y[0]), S(FLOOR_Y1)):
        v = np.median(a[y, lx0:lx1], axis=0) if y < S(LINE_Y[1]) else np.array(FLOOR)
        x_hi = S(X1) if y < S(1043) else S(PUTTER_X)
        for x in range(S(X0), x_hi):
            if ell(x, y) <= 1.0 and x < S(GUITAR_EDGE_X):
                continue
            out[y, x] = v
            mask[y, x] = 1
    m = np.array(Image.fromarray((mask * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(0.8 * k))).astype(float)[..., None] / 255.0
    base = Image.fromarray(np.clip(a * (1 - m) + out * m, 0, 255).astype("uint8")).convert("RGBA")

    # the hidden lower right of the guitar body: fill and outline, drawn 4x and scaled down
    ss = 4
    lay = Image.new("RGBA", (base.width * ss, base.height * ss), (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    g = GUITAR
    box = [(g["cx"] - g["rx"]) * k * ss, (g["cy"] - g["ry"]) * k * ss, (g["cx"] + g["rx"]) * k * ss, (g["cy"] + g["ry"]) * k * ss]
    fill = tuple(int(v) for v in np.median(a[S(FILL_AT[1]) - 3:S(FILL_AT[1]) + 3, S(FILL_AT[0]) - 3:S(FILL_AT[0]) + 3].reshape(-1, 3), axis=0))
    edge = tuple(int(v) for v in a[S(EDGE_AT[1]), S(EDGE_AT[0]) - 1:S(EDGE_AT[0]) + 3].min(axis=0))
    cut = Image.new("L", lay.size, 0)
    ImageDraw.Draw(cut).rectangle([S(X0) * ss, S(GUITAR_BAR_TOP - 2) * ss, S(GUITAR_EDGE_X + 4) * ss, S(1066) * ss], fill=255)
    shape = Image.new("RGBA", lay.size, (0, 0, 0, 0))
    sd = ImageDraw.Draw(shape)
    sd.ellipse(box, fill=fill + (255,), outline=edge + (255,), width=max(2, int(3.0 * k * ss)))
    lay.paste(shape, (0, 0), cut)
    lay = lay.resize(base.size, Image.LANCZOS)
    base.alpha_composite(lay)
    base.convert("RGB").save(dst, quality=92, method=6)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
