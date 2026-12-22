#!/usr/bin/env python3
"""Draw Galt's Mario Kart star (props/star.png): rounded gold star, ink outline, two tall eyes, shaded like the supplied banana.

    python3 tools/make_star_prop.py

To use supplied art instead, save it over GN-site/img/trophy-case/props/star.png and run tools/add_locker_props.py.
"""
import math, os
from PIL import Image, ImageDraw, ImageFilter, ImageChops

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'GN-site', 'img', 'trophy-case', 'props', 'star.png')
N, SS = 640, 3
INK, GOLD, SHADE, LIGHT = (24, 16, 10), (250, 203, 62), (229, 165, 45), (255, 240, 178)


def main():
    S = N * SS
    cx, cy, R, r = S / 2, S * .54, S * .455, S * .268
    pts = [(cx + (R if i % 2 == 0 else r) * math.sin(i * math.pi / 5), cy - (R if i % 2 == 0 else r) * math.cos(i * math.pi / 5)) for i in range(10)]
    hard = Image.new('L', (S, S), 0)
    ImageDraw.Draw(hard).polygon(pts, fill=255)
    # blur + threshold rounds the points
    body = hard.filter(ImageFilter.GaussianBlur(S * .026)).point(lambda v: 255 if v > 118 else 0)
    ink = body.filter(ImageFilter.GaussianBlur(S * .009)).point(lambda v: 255 if v > 6 else 0)
    im = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    im.paste(INK + (255,), mask=ink)
    im.paste(SHADE + (255,), mask=body)
    # lit area: the body shifted up and left, leaving a shaded band on the right and lower edges
    lit = ImageChops.multiply(ImageChops.offset(body, -int(S * .034), -int(S * .024)), body)
    im.paste(GOLD + (255,), mask=lit)
    d = ImageDraw.Draw(im)
    # shine on the top and left points
    def streak(a, b, w):
        d.line([a, b], fill=LIGHT + (255,), width=int(w))
        for q in (a, b):
            d.ellipse([q[0] - w / 2, q[1] - w / 2, q[0] + w / 2, q[1] + w / 2], fill=LIGHT + (255,))
    streak((S * .462, S * .215), (S * .418, S * .325), S * .026)
    streak((S * .405, S * .368), (S * .403, S * .372), S * .026)
    streak((S * .185, S * .432), (S * .275, S * .432), S * .022)
    # eyes
    for ex in (-.066, .066):
        x, y, w, h = cx + ex * S, S * .535, S * .031, S * .078
        d.ellipse([x - w, y - h, x + w, y + h], fill=INK + (255,))
        d.ellipse([x - w * .45, y - h * .74, x + w * .5, y - h * .12], fill=(255, 255, 255, 255))
    im = im.resize((N, N), Image.LANCZOS)
    im = im.crop(im.getchannel('A').getbbox())
    im.save(OUT, optimize=True)
    print('star.png', im.size)


if __name__ == '__main__':
    main()
