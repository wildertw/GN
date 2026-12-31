#!/usr/bin/env python3
"""Turn the "BIG TAYLOR #1" belt into a piece that can hang in either Taylor's locker.

    python3 tools/hang_taylor_belt.py twood-old.webp belt.png twood-out.webp belt-hung.webp

T Wood's Gemini locker picture came with a plain gold belt painted on the wall. This
  1. paints that belt out of the picture. The wall there is flat colour with vertical lines, so each
     column is blended from the clean row above the belt to the clean row below it;
  2. writes the supplied belt (transparent PNG) with the painting's two wall hooks and a wall shadow.
js/trophy-case.js (TAYLOR_BELT) lays the second file over the locker of whoever won the last game
between the two Taylors. Run it on the picture that still has the painted belt (before this commit).
Coordinates are for the 1560 px wide picture.
"""
import sys
from PIL import Image, ImageDraw, ImageFilter
import numpy as np

GAP_X, GAP_Y = (850, 1424), (1292, 1642)                       # painted belt, hooks and shadow
ABOVE, BELOW = (1280, 1291), (1643, 1660)                      # clean rows
OLD_BELT = (861, 1301, 1407, 1606)                             # painted belt without the hooks
HOOKS = [
    [(970, 1339), (970, 1323), (972, 1314), (977, 1307), (984, 1304), (991, 1304), (998, 1308), (1003, 1315), (1005, 1323),
     (1005, 1333), (1003, 1340), (1003, 1367), (980, 1372), (979, 1371), (982, 1353), (984, 1343), (983, 1338)],
    [(1251, 1335), (1251, 1325), (1253, 1315), (1258, 1307), (1265, 1304), (1271, 1304), (1278, 1307), (1284, 1314), (1286, 1324),
     (1285, 1333), (1284, 1337), (1285, 1347), (1284, 1357), (1280, 1366), (1276, 1371), (1265, 1368), (1269, 1357), (1270, 1347), (1270, 1336)],
]
MARGIN = (4, 6, 26, 34)                                        # room round the belt for hooks and shadow
SHADOW = (11, 20)                                              # offset, light from the upper left
SHADOW_INK = (27, 34, 44, 62)


def remove_belt(im):
    a = np.array(im.convert("RGB")).astype(float)
    x0, x1 = GAP_X
    top = a[ABOVE[0]:ABOVE[1], x0:x1].mean(axis=0)
    bot = a[BELOW[0]:BELOW[1], x0:x1].mean(axis=0)
    n = GAP_Y[1] - GAP_Y[0]
    t = ((np.arange(n) + 0.5) / n)[:, None, None]
    a[GAP_Y[0]:GAP_Y[1], x0:x1] = top * (1 - t) + bot * t
    return Image.fromarray(np.clip(a + 0.5, 0, 255).astype("uint8")).convert(im.mode)


def hang_belt(im, belt):
    belt = belt.crop(belt.getchannel("A").point(lambda v: 255 if v > 8 else 0).getbbox())
    l, t, r, b = MARGIN
    out = Image.new("RGBA", (belt.width + l + r, belt.height + t + b), (0, 0, 0, 0))
    out.alpha_composite(belt, (l, t))
    sx, sy = belt.width / (OLD_BELT[2] - OLD_BELT[0]), belt.height / (OLD_BELT[3] - OLD_BELT[1])
    for poly in HOOKS:
        xs, ys = [p[0] for p in poly], [p[1] for p in poly]
        box = (min(xs) - 2, min(ys) - 2, max(xs) + 3, max(ys) + 3)
        w, h = box[2] - box[0], box[3] - box[1]
        mask = Image.new("L", (w * 4, h * 4), 0)
        ImageDraw.Draw(mask).polygon([((x - box[0]) * 4, (y - box[1]) * 4) for x, y in poly], fill=255)
        size = (round(w * sx), round(h * sy))
        hook = im.crop(box).resize(size, Image.LANCZOS).convert("RGBA")
        hook.putalpha(mask.resize(size, Image.LANCZOS))
        out.alpha_composite(hook, (round(l + (box[0] - OLD_BELT[0]) * sx), round(t + (box[1] - OLD_BELT[1]) * sy)))
    fall = Image.new("L", out.size, 0)
    fall.paste(out.getchannel("A"), SHADOW)
    fall = fall.filter(ImageFilter.GaussianBlur(1.2)).point(lambda v: v * SHADOW_INK[3] // 255)
    shadow = Image.new("RGBA", out.size, SHADOW_INK[:3] + (0,))
    shadow.putalpha(fall)
    shadow.alpha_composite(out)
    return shadow


def main(src, belt_png, dst, belt_dst):
    im = Image.open(src).convert("RGB")
    if im.width != 1560:
        sys.exit("expected the 1560 px wide picture")
    hung = hang_belt(im, Image.open(belt_png).convert("RGBA"))
    remove_belt(im).save(dst, quality=92, method=6)
    hung.save(belt_dst, quality=92, method=6)
    print(belt_dst, hung.size)


if __name__ == "__main__":
    main(*sys.argv[1:5])
