#!/usr/bin/env python3
"""Draw or recolour the small art used by add_locker_props.py that was not supplied ready to use.

    python3 tools/make_locker_art.py

caterpillar.png  Rex's caterpillar: the head of the supplied drawing (docs/design-handoff/live/caterpillar-source.png) on a new
                 body whose feet all stand on the shelf. The supplied body hung in the air behind a ragged fringe.
ecu-sticker.png  purple and gold oval sticker for Ian's locker.
twood-ecu-pennant.png  the supplied green and gold pennant (docs/design-handoff/pennants/pirates.png) in ECU purple and gold.
"""
import os
import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
ART = os.path.join(ROOT, 'GN-site', 'img', 'trophy-case')
SRC = os.path.join(ROOT, 'docs', 'design-handoff')
INK = (27, 18, 8, 255)


def caterpillar():
    src = Image.open(os.path.join(SRC, 'live', 'caterpillar-source.png')).convert('RGBA')
    n = 3
    lay = Image.new('RGBA', (560 * n, 360 * n), (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    # segments from tail to neck: centre x, centre y, half width, half height; the back arches in the middle
    seg = [(40, 262, 26, 30), (78, 246, 34, 42), (124, 222, 40, 50), (174, 200, 44, 54), (226, 194, 45, 55), (276, 206, 44, 54), (322, 226, 42, 52), (364, 240, 38, 52)]
    greens = [(150, 205, 84), (128, 196, 84), (62, 170, 92), (44, 156, 92), (62, 170, 92), (44, 156, 92), (106, 188, 88), (140, 202, 88)]
    floor = 316
    E = lambda x, y, a, b: [(x - a) * n, (y - b) * n, (x + a) * n, (y + b) * n]
    for i in (1, 2, 5, 6, 7):                 # stubby brown legs, down to the shelf
        x, y, a, b = seg[i]
        d.line([(x * n, (y + b * .5) * n), (x * n, (floor - 15) * n)], fill=INK, width=30 * n)
        d.line([(x * n, (y + b * .5) * n), (x * n, (floor - 15) * n)], fill=(133, 72, 28, 255), width=22 * n)
        d.ellipse(E(x + 4, floor - 14, 21, 14), fill=INK)
        d.ellipse(E(x + 4, floor - 14.5, 17, 10), fill=(150, 82, 34, 255))
        d.ellipse(E(x - 1, floor - 18, 7, 3.4), fill=(190, 118, 62, 255))
    for i, (x, y, a, b) in enumerate(seg):
        for t in range(-2, 3):                # short tidy hairs on the back
            hx, hy = x + t * a * .34, y - b * (1 - .10 * t * t) + 6
            for w, c in ((9, INK), (4.6, [(222, 72, 48, 255), (240, 180, 60, 255), (250, 244, 224, 255)][(i + t) % 3])):
                d.line([(hx * n, hy * n), ((hx + t * 3.4) * n, (hy - 20) * n)], fill=c, width=round(w * n))
                d.ellipse(E(hx + t * 3.4, hy - 20, w / 2, w / 2), fill=c)
        body = Image.new('RGBA', lay.size, (0, 0, 0, 0))
        q = ImageDraw.Draw(body)
        q.ellipse(E(x, y, a, b), fill=INK)
        g = greens[i]
        q.ellipse(E(x, y, a - 4, b - 4), fill=tuple(int(v * .74) for v in g) + (255,))
        clip = Image.new('L', lay.size, 0)
        ImageDraw.Draw(clip).ellipse(E(x, y, a - 4, b - 4), fill=255)
        lit = Image.new('L', lay.size, 0)
        ImageDraw.Draw(lit).ellipse(E(x - 7, y - 11, a - 3, b - 4), fill=255)
        body.paste(g + (255,), (0, 0), ImageChops.multiply(lit, clip))
        q.ellipse(E(x - a * .38, y - b * .5, a * .2, b * .13), fill=tuple(int(v + (255 - v) * .55) for v in g) + (255,))
        lay.alpha_composite(body)
    # the supplied head, everything red, yellow, purple or outline right of the neck
    a = np.array(src).astype(int)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    yy, xx = np.mgrid[0:a.shape[0], 0:a.shape[1]]
    red = (r > 150) & (g < 80) & (b < 80) & (xx > 322) & (yy > 180)
    m = Image.fromarray((red * 255).astype('uint8')).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(3))
    m = m.filter(ImageFilter.MaxFilter(41)).filter(ImageFilter.MinFilter(41)).filter(ImageFilter.MaxFilter(9))       # fills the eyes and mouth, takes in the outline
    horn = ((b > r + 20) & (r > g + 10) & (xx > 370) & (xx < 470) & (yy < 215))
    horn = Image.fromarray((horn * 255).astype('uint8')).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(11))
    m = ImageChops.multiply(ImageChops.lighter(m, horn), src.getchannel('A')).filter(ImageFilter.GaussianBlur(.6))
    head = src.copy()
    head.putalpha(m)
    head = head.crop(m.point(lambda v: 255 if v > 30 else 0).getbbox())
    f = 214 / head.height
    head = head.resize((round(head.width * f * n), round(head.height * f * n)), Image.LANCZOS)
    lay.alpha_composite(head, (372 * n, round(floor * n - head.height + 2 * n)))
    out = lay.resize((560, 360), Image.LANCZOS)
    out.crop(out.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox()).save(os.path.join(ART, 'props', 'caterpillar.png'))


def ecu_sticker():
    n, w, h = 4, 420, 300
    im = Image.new('RGBA', (w * n, h * n), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    purple, gold, white = (89, 42, 138, 255), (253, 200, 47, 255), (250, 246, 234, 255)
    for inset, c in ((2, INK), (8, white), (22, purple), (29, gold), (39, purple)):
        d.ellipse([inset * n, inset * n, (w - inset) * n, (h - inset) * n], fill=c)
    # block letters on a 10 by 14 grid with cut corners
    E = [(0, 0), (10, 0), (10, 4), (4.4, 4), (4.4, 5.4), (8.4, 5.4), (8.4, 8.6), (4.4, 8.6), (4.4, 10), (10, 10), (10, 14), (0, 14)]
    C = [(2.4, 0), (7.6, 0), (10, 2.4), (10, 5), (5.9, 5), (5.9, 4), (4.3, 4), (4.3, 10), (5.9, 10), (5.9, 9), (10, 9), (10, 11.6), (7.6, 14), (2.4, 14), (0, 11.6), (0, 2.4)]
    U = [(0, 0), (4.2, 0), (4.2, 10), (5.8, 10), (5.8, 0), (10, 0), (10, 11.6), (7.6, 14), (2.4, 14), (0, 11.6)]
    s = 8.4
    for grow, colour in ((9, INK), (5.5, white), (0, gold)):
        for i, letter in enumerate((E, C, U)):
            pts = [((w / 2 + (i - 1) * 98 - 5 * s + x * s) * n, (h / 2 - 7 * s + y * s) * n) for x, y in letter]
            d.polygon(pts, fill=colour)
            if grow:
                d.line(pts + pts[:2], fill=colour, width=round(grow * 2 * n), joint='curve')
                for x, y in pts:
                    d.ellipse([x - grow * n, y - grow * n, x + grow * n, y + grow * n], fill=colour)
    hi = Image.new('RGBA', im.size, (0, 0, 0, 0))
    ImageDraw.Draw(hi).arc([48 * n, 48 * n, (w - 48) * n, (h - 48) * n], 226, 262, fill=(255, 255, 255, 170), width=7 * n)
    im.alpha_composite(hi)
    im.resize((w, h), Image.LANCZOS).save(os.path.join(ART, 'props', 'ecu-sticker.png'))


def ecu_pennant():
    im = Image.open(os.path.join(SRC, 'pennants', 'pirates.png')).convert('RGBA')
    im = im.crop(im.getbbox())
    a = np.array(im).astype(float)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    teal, purple = np.array((72., 100., 98.)), np.array((92., 38., 150.))
    flat = (b - r > 6) & (g - r > 4)                                     # green cloth and coat, light to dark
    lum = np.clip(g / teal[1], 0, 1.9)[..., None]
    out = a.copy()
    out[flat, :3] = np.clip(purple * lum + np.maximum(lum - 1.25, 0) * 90, 0, 255)[flat]
    near = np.array(Image.fromarray((flat * 255).astype('uint8')).filter(ImageFilter.MaxFilter(7))) > 0
    f = np.clip((232 - r) / 160, 0, 1)                                    # soft edges between green and gold
    mix = near & ~flat & (g > r * .72) & (g - b > 8) & (r - b < 150) & (r < 215) & (np.abs(g - (182 - 82 * f)) < 32)
    out[mix, :3] = np.clip(a[..., :3] + f[..., None] * (purple - teal), 0, 255)[mix]
    out[..., 3] = np.clip(out[..., 3] * 255 / 160, 0, 255)                # the supplied cloth is see-through
    im = Image.fromarray(out.astype('uint8'), 'RGBA')
    im.resize((720, round(720 * im.height / im.width)), Image.LANCZOS).save(os.path.join(ART, 'decor', 'twood-ecu-pennant.png'))


if __name__ == '__main__':
    caterpillar()
    ecu_sticker()
    ecu_pennant()
