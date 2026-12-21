#!/usr/bin/env python3
"""Cody's locker: paint out the red megaphone and set the purple Pirates megaphone with pom-poms on the shelf in its place,
then stand a Maker's Mark bottle and two Natural Light cans on the floor of the bay.

    python3 tools/cody_cleanup.py GN-site/img/trophy-case/lockers/cody.webp out.webp

The wall behind the megaphone is vertical slats (a clean row is copied down), the shelf top is a flat brown that is a little
lighter on the left, and the comb stays (it is pasted back over the new megaphone). Needs
img/trophy-case/decor/cody-pirates-megaphone.png and the props in img/trophy-case/props/ (tools/make_locker_props.py).
Coordinates are for the 518 px wide picture and scale to any width.
"""
import os
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

BASE_W = 518
ROOT = os.path.join(os.path.dirname(__file__), "..", "GN-site", "img", "trophy-case")
WALL = dict(x=(113, 252), y=(690, 779), src=688)
SHELF = dict(y=(779, 804), x1=252, ref=(251.5, 253.5), left=(104.5, 801.0, 1.02))   # left end of the shelf: x at y=801, slope dx/dy
LEFT_EDGE = ((122.5, 783.0), (129.5, 776.5))                                         # bit of the shelf's slanted end the megaphone hid
COMB = [(185, 796.5), (189, 794.5), (200, 791.8), (225, 787), (240, 784.3), (245, 784.5), (250, 788.5), (252.5, 793.5), (250, 795), (238, 797),
        (225, 799.5), (212, 802.5), (205, 804.5), (196, 805.5), (190, 805.3), (186.5, 801)]   # the comb's outline
MEGAPHONE_AT = (176, 799, 134)             # centre x, bottom, width
FEET_Y = 1062
ITEMS = [("makers-mark-bottle", 159, 90, "props"), ("natty-light-can", 200, 46, "props"), ("natty-light-can", 227, 46, "props")]


def paste_shadow(res, k, cx, w, y, h):
    sh = Image.new("RGBA", (round(w), round(h)), (0, 0, 0, 0))
    ImageDraw.Draw(sh).ellipse([0, 0, sh.width - 1, sh.height - 1], fill=(30, 36, 44, 110))
    res.alpha_composite(sh.filter(ImageFilter.GaussianBlur(k)), (round(cx - sh.width / 2), round(y - sh.height / 2)))


def main(src, dst):
    im = Image.open(src).convert("RGB")
    k = im.width / BASE_W
    S = lambda v: int(round(v * k))
    a = np.array(im).astype(float)
    out = a.copy()
    mask = np.zeros(a.shape[:2], float)

    x0, x1 = S(WALL["x"][0]), S(WALL["x"][1])
    row = a[S(WALL["src"])]
    for y in range(S(WALL["y"][0]), S(WALL["y"][1])):
        out[y, x0:x1] = row[x0:x1]
        mask[y, x0:x1] = 1

    comb = Image.new("L", (a.shape[1], a.shape[0]), 0)
    ImageDraw.Draw(comb).polygon([(S(x), S(y)) for x, y in COMB], fill=255)
    comb_a = np.array(comb).astype(float) / 255.0
    r0, r1 = S(SHELF["ref"][0]), S(SHELF["ref"][1])
    lx, ly, ls = SHELF["left"]
    for y in range(S(SHELF["y"][0]), S(SHELF["y"][1])):
        c = np.median(a[y, r0:r1], axis=0)
        xl = lx + (ly - y / k) * ls + 3
        for x in range(S(xl), S(SHELF["x1"])):
            f = 1 + 0.12 * (SHELF["x1"] - x / k) / (SHELF["x1"] - xl)
            out[y, x] = np.clip(c * f, 0, 255)
            mask[y, x] = 1
    mask *= (1 - comb_a)     # keep the comb
    m = np.array(Image.fromarray((mask * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(0.8 * k))).astype(float)[..., None] / 255.0
    res = Image.fromarray(np.clip(a * (1 - m) + out * m, 0, 255).astype("uint8")).convert("RGBA")
    d = ImageDraw.Draw(res)
    d.line([(S(LEFT_EDGE[0][0]), S(LEFT_EDGE[0][1])), (S(LEFT_EDGE[1][0]), S(LEFT_EDGE[1][1]))], fill=(22, 14, 8, 255), width=max(2, S(1.1)))

    # new megaphone with pom-poms, then the comb back on top of it
    sp = Image.open(os.path.join(ROOT, "decor", "cody-pirates-megaphone.png")).convert("RGBA")
    sp = sp.crop(sp.getchannel("A").point(lambda v: 255 if v > 8 else 0).getbbox())
    w = S(MEGAPHONE_AT[2])
    h = round(sp.height * w / sp.width)
    sp = sp.resize((w, h), Image.LANCZOS)
    mx, my = S(MEGAPHONE_AT[0]) - w // 2, S(MEGAPHONE_AT[1]) - h
    paste_shadow(res, k, S(MEGAPHONE_AT[0]) + S(4), w * 0.95, S(MEGAPHONE_AT[1]) - S(1), S(9))
    res.alpha_composite(sp, (mx, my))
    cm = comb.filter(ImageFilter.GaussianBlur(0.6 * k))
    orig = im.convert("RGBA")
    orig.putalpha(cm)
    res.alpha_composite(orig)

    for name, cx, hh, folder in ITEMS:
        sp = Image.open(os.path.join(ROOT, folder, name + ".png")).convert("RGBA")
        hp = S(hh)
        sp = sp.resize((round(sp.width * hp / sp.height), hp), Image.LANCZOS)
        paste_shadow(res, k, S(cx) + S(4), sp.width * 1.5, S(FEET_Y), S(8))
        res.alpha_composite(sp, (S(cx) - sp.width // 2, S(FEET_Y) - sp.height))
    res.convert("RGB").save(dst, quality=92, method=6)


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(*sys.argv[1:])
