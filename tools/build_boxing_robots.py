#!/usr/bin/env python3
"""Build Rex's boxing robots sprite (live/boxing-robots.webp) from docs/design-handoff/live/boxing-robots-source.gif.

    python3 tools/build_boxing_robots.py

The 15 frames of the GIF are five drawings (plus a shake on the knockout). They are stacked top to bottom, twice the
size with a smooth edge: guard, red jab, blue jab, knockout, red wins. The ring ropes, whose dark outline has gaps in the
GIF, are drawn again. createBoxingRobots in js/trophy-live.js plays them with the timing of the GIF.
"""
import os
import numpy as np
from PIL import Image, ImageDraw
from build_train import smooth_double

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
SRC = os.path.join(ROOT, 'docs', 'design-handoff', 'live', 'boxing-robots-source.gif')
OUT = os.path.join(ROOT, 'GN-site', 'img', 'trophy-case', 'live', 'boxing-robots.webp')
FRAMES = [0, 1, 3, 13, 14]
ROPES = [150.2, 173.4, 196]          # rows of the three ropes
INK, ROPE = (27, 18, 8, 255), (240, 226, 196, 255)


def pose(gif, n):
    gif.seek(n)
    a = np.array(gif.convert('RGBA'))
    for y in ROPES:                   # scraps of outline just above and below a rope, where nothing stands behind it
        r = round(y)
        for near, far in (((r - 4, r - 1), r - 6), ((r + 2, r + 4), r + 6)):
            a[near[0]:near[1], 104:409][:, a[far, 104:409, 3] == 0] = 0
    im = smooth_double(Image.fromarray(a))
    d = ImageDraw.Draw(im)
    for y in ROPES:
        d.line([(207, y * 2), (817, y * 2)], fill=INK, width=8)
        d.line([(207, y * 2), (817, y * 2)], fill=ROPE, width=4)
    return im


def main():
    gif = Image.open(SRC)
    poses = [pose(gif, n) for n in FRAMES]
    w, h = poses[0].size
    out = Image.new('RGBA', (w, h * len(poses)))
    for i, p in enumerate(poses):
        out.paste(p, (0, i * h))
    out.save(OUT, quality=88, method=6)
    print(out.size, os.path.getsize(OUT))


if __name__ == '__main__':
    main()
