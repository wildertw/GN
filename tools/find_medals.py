#!/usr/bin/env python3
"""List the round medal discs (bronze third-place, gold weekly-high) in a locker picture, for GN-site/data/plates.json.

    python3 tools/find_medals.py trey [out_overlay.png]

A disc is a compact copper or gold patch about as wide as it is tall, 16 to 44 px across in the 518 px wide base picture.
Output: [{kind, box: [left, top, w, h]}] in base pixels, boxes being the whole disc, in reading order.
"""
import os, sys, json
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage as ndi

LOCKERS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'GN-site', 'img', 'trophy-case', 'lockers')
BASE_W = 518


def candidates(slug):
    im = Image.open(os.path.join(LOCKERS, slug + '.webp')).convert('RGB')
    k = im.width / BASE_W
    a = np.array(im).astype(int)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    gold = (r > 205) & (g > 150) & (b < 110) & (r - b > 110)
    copper = (r > 150) & (r < 225) & (g > 85) & (g < 145) & (b > 40) & (b < 110) & (r - g > 45) & (g - b > 20)
    out = []
    for kind, m in (('gold', gold), ('bronze', copper)):
        m = ndi.binary_fill_holes(ndi.binary_closing(m, iterations=3))
        m = ndi.binary_opening(m, iterations=3)
        lab, n = ndi.label(m)
        for i, sl in enumerate(ndi.find_objects(lab), 1):
            h, w = sl[0].stop - sl[0].start, sl[1].stop - sl[1].start
            area = (lab[sl] == i).sum()
            bw, bh = w / k, h / k
            if not (16 <= bw <= 44 and 16 <= bh <= 44): continue
            if not (0.8 <= w / h <= 1.25): continue
            if area / (w * h) < 0.66: continue
            out.append({'kind': kind, 'box': [round(sl[1].start / k, 1), round(sl[0].start / k, 1), round(bw, 1), round(bh, 1)]})
    out.sort(key=lambda c: (round(c['box'][1] / 60), c['box'][0]))
    return im, k, out


if __name__ == '__main__':
    slug = sys.argv[1]
    im, k, cs = candidates(slug)
    if len(sys.argv) > 2:
        d = ImageDraw.Draw(im)
        try: font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 40)
        except OSError: font = None
        for i, c in enumerate(cs):
            x, y, w, h = [v * k for v in c['box']]
            d.rectangle([x - 3, y - 3, x + w + 3, y + h + 3], outline=(255, 0, 255) if c['kind'] == 'gold' else (0, 255, 255), width=4)
            d.text((x, y - 50), str(i), fill=(255, 255, 0), font=font, stroke_width=3, stroke_fill=(0, 0, 0))
        im.resize((im.width // 2, im.height // 2), Image.LANCZOS).save(sys.argv[2])
    print(json.dumps(cs))
