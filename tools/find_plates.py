#!/usr/bin/env python3
"""List candidate name plates in a locker picture, for GN-site/data/plates.json.

    python3 tools/find_plates.py trey [out_overlay.png]

A plate is a flat-coloured rectangle (gold, or silver on the cups) with a dark outline, on the base of a trophy.
Candidates are connected patches of one plate colour whose box is almost completely filled and 1.8 to 7 times as wide
as it is tall. The output is a first draft in base pixels (518 wide); trophy type and the few misses are fixed by hand.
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
    mx, mn = a.max(axis=2), a.min(axis=2)
    lum = a.mean(axis=2)
    gold = (r > 165) & (g > 115) & (b < 135) & (r - b > 60) & (r >= g) & (g - b > 25)
    silver = (mx - mn < 22) & (lum > 150) & (lum < 215) & (abs(r - b) < 14)
    out = []
    for kind, m in (('gold', gold), ('silver', silver)):
        m = ndi.binary_fill_holes(ndi.binary_closing(m, iterations=3))
        m = ndi.binary_opening(m, iterations=2)
        lab, n = ndi.label(m)
        for i, sl in enumerate(ndi.find_objects(lab), 1):
            h, w = sl[0].stop - sl[0].start, sl[1].stop - sl[1].start
            area = (lab[sl] == i).sum()
            bw, bh = w / k, h / k
            if not (14 <= bw <= 70 and 5 <= bh <= 30): continue
            if area / (w * h) < 0.72: continue
            if not (1.4 <= w / h <= 7): continue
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
