#!/usr/bin/env python3
"""Cut the caddy suit (with its hanger and hook) out of Shain's original locker picture into props/caddy-suit.png.

    python3 tools/cut_caddy_suit.py

The wall and shadow around the suit are removed by filling inward from the edge until the fill meets a dark outline.
The name box stays blank: the site writes the champion's name and year on it (data/plates.json, type "caddy").
"""
import io, os, subprocess
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
BASE = 'aebe7f1'
BOX = (556, 606, 771.4, 975)                    # 900 px wide coordinates; stops short of the locker's side
HOLES = [(665.6, 698)]                           # wall seen between the hanger and the collar


def main():
    raw = subprocess.check_output(['git', '-C', ROOT, 'show', BASE + ':GN-site/img/trophy-case/lockers/shain.webp'])
    im = Image.open(io.BytesIO(raw)).convert('RGB')
    k = im.width / 900
    im = im.crop([round(v * k) for v in BOX])
    a = np.array(im).astype(int)
    lum = a.mean(2)
    pad = Image.new('L', (im.width + 2, im.height + 2), 255)                       # 255 = may be wall
    pad.paste(Image.fromarray(((lum > 72) * 255).astype('uint8')), (1, 1))
    ImageDraw.floodfill(pad, (0, 0), 128)
    for x, y in HOLES:
        p = (round((x - BOX[0]) * k) + 1, round((y - BOX[1]) * k) + 1)
        if pad.getpixel(p) == 255:
            ImageDraw.floodfill(pad, p, 128)
    keep = np.array(pad)[1:-1, 1:-1] != 128
    # drop dark specks (slat lines) that are not joined to the suit
    comp = Image.fromarray((keep * 255).astype('uint8')).copy()       # copy: an image made from an array cannot be filled in place
    ImageDraw.floodfill(comp, (im.width // 2, im.height // 2), 90)
    m = Image.fromarray(((np.array(comp) == 90) * 255).astype('uint8'))
    if (np.array(m) > 0).mean() < .3:
        raise SystemExit('the fill leaked into the suit')
    m = m.filter(ImageFilter.GaussianBlur(.7))
    out = im.convert('RGBA')
    out.putalpha(m)
    out = out.crop(m.getbbox())
    ImageDraw.Draw(out).polygon([(331, 322), (336, 380), (337, 409), (360, 409), (360, 322)], fill=(0, 0, 0, 0))     # hairline of shadow left of the wall
    out.save(os.path.join(ROOT, 'GN-site', 'img', 'trophy-case', 'props', 'caddy-suit.png'), optimize=True)
    print('caddy-suit.png', out.size, 'top left at', [round(BOX[i] + m.getbbox()[i] / k, 1) for i in (0, 1)])


if __name__ == '__main__':
    main()
