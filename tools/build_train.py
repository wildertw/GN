#!/usr/bin/env python3
"""Build Ian's toy train sprite (live/toy-train.webp, 846 x 724) from docs/design-handoff/live/toy-train-source.webp.

    python3 tools/build_train.py

The three painted steam puffs are removed (js/trophy-live.js draws moving ones), the painted connecting rod is taken off
the big wheel (it is drawn moving too), the jagged edge is smoothed and the picture is doubled in size.
The wheels stay painted; createToyTrain draws the turning ones exactly over them.
"""
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
SRC = os.path.join(ROOT, 'docs', 'design-handoff', 'live', 'toy-train-source.webp')
OUT = os.path.join(ROOT, 'GN-site', 'img', 'trophy-case', 'live', 'toy-train.webp')
TOP = 150                       # the sprite starts here in the source, just above the funnel


def smooth_double(im, k=2):
    """Twice the size with a clean edge: the source has no partly transparent pixels, so its outline is a staircase."""
    a = np.array(im).astype(float)
    solid = a[..., 3:] / 255
    # carry the outline colour outwards so the new edge does not pick up the colour of see-through pixels
    rgb = a[..., :3] * solid
    blur = lambda v: np.array(Image.fromarray(np.clip(v, 0, 255).astype('uint8')).filter(ImageFilter.GaussianBlur(2))).astype(float)
    grown = blur(rgb) / np.maximum(blur(np.repeat(solid * 255, 3, 2)) / 255, .02)
    rgb = Image.fromarray(np.clip(np.where(solid > 0, a[..., :3], grown), 0, 255).astype('uint8'))
    size = (im.width * k, im.height * k)
    alpha = im.getchannel('A').resize(size, Image.BICUBIC).filter(ImageFilter.GaussianBlur(1.6))
    alpha = alpha.point(lambda v: max(0, min(255, round((v - 96) * 3.2))))
    out = rgb.resize(size, Image.LANCZOS).convert('RGBA')
    out.putalpha(alpha)
    return out


def main():
    im = Image.open(SRC).convert('RGBA')
    px = im.load()
    for y in range(0, 167):                                    # the puffs
        for x in range(112 if y >= 100 else 0, im.width if y < 163 else 186):
            if y < 163 or x > 126:
                px[x, y] = (0, 0, 0, 0)
    # the painted rod between the cylinder and the wheel rim
    d = ImageDraw.Draw(im)
    d.polygon([(190, 405), (207, 396), (207, 425), (190, 425)], fill=(27, 18, 8, 255))
    d.polygon([(190, 402), (208, 392), (207, 401), (190, 411)], fill=(31, 104, 153, 255))
    d.polygon([(211, 390), (222, 390), (220, 414), (208, 414)], fill=(247, 193, 66, 255))
    d.line([(211, 389), (208, 402), (207, 415)], fill=(27, 18, 8, 255), width=2)
    im = smooth_double(im.crop((0, TOP, im.width, im.height)))
    im.save(OUT, quality=90, method=6)
    print('toy-train.webp', im.size, os.path.getsize(OUT) // 1024, 'KB')


if __name__ == '__main__':
    main()
