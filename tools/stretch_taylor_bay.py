#!/usr/bin/env python3
"""Make Taylor's locker picture as tall as the other nine (same 1560 x ~3370 shape) by lengthening the bottom bay.

    python3 tools/stretch_taylor_bay.py GN-site/img/trophy-case/lockers/taylor.webp out.webp [target_height]

Taylor's cabinet was drawn shorter than the others. The wall in the bay under the lowest shelf is flat slats (vertical seams), so one clean
wall row is copied down to add the missing height; everything below it (the dumbbells, the floor, the frame bottom) moves down with it.
In js/trophy-case.js the matching changes are LOCKER_ART.taylor = [1560, 3367] and the taylor entry of ART_LIVE (base height + the T-Rex box moves down by the same amount).
Coordinates are for the 672 px wide base picture and scale to any width.
"""
import sys
import numpy as np
from PIL import Image

BASE_W = 672
ROW = 1010         # a clean wall row inside the bay (below the shelf shadow, above the dumbbells), base px
TARGET_H = 3367    # height at 1560 px wide, the same as the other lockers


def main(src, dst, target=TARGET_H):
    im = Image.open(src).convert("RGB")
    k = im.width / BASE_W
    a = np.array(im)
    add = round(target * im.width / 1560) - a.shape[0]
    if add <= 0:
        sys.exit("already tall enough")
    y = int(round(ROW * k))
    out = np.concatenate([a[:y], np.repeat(a[y:y + 1], add, axis=0), a[y:]], axis=0)
    Image.fromarray(out).save(dst, quality=92, method=6)
    print("added %d rows (%.2f base px): %dx%d -> %dx%d" % (add, add / k, im.width, im.height, out.shape[1], out.shape[0]))


if __name__ == "__main__":
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2], int(sys.argv[3]) if len(sys.argv) > 3 else TARGET_H)
