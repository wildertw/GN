#!/usr/bin/env python3
"""Draw Galt's Spider-Man sticker (props/spider-man-sticker.png): the mask on a white die-cut border.

    python3 tools/make_spidey_sticker.py

To use supplied art instead, save it over GN-site/img/trophy-case/props/spider-man-sticker.png and run tools/add_locker_props.py galt.
"""
import math, os
from PIL import Image, ImageChops, ImageDraw, ImageFilter

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'GN-site', 'img', 'trophy-case', 'props', 'spider-man-sticker.png')
W, H, SS = 560, 680, 3
INK, RED, SHADE, LIGHT, PAPER = (24, 16, 14), (214, 46, 42), (166, 30, 34), (238, 92, 78), (247, 244, 234)
CX, CY = 280, 330                      # middle of the head
WEB = (280, 372)                       # the web spreads from the bridge of the nose


def head(grow=0):
    """Egg shape: wide at the forehead, narrow at the chin."""
    pts = []
    for i in range(240):
        t = 2 * math.pi * i / 240
        y = -math.cos(t)
        rx = 205 + grow - (34 * y if y > 0 else 0)
        pts.append(((CX + rx * math.sin(t)) * SS, (CY + (262 + grow) * y) * SS))
    return pts


def curve(p0, p1, p2, p3, n=40):
    f = lambda t, i: (1 - t) ** 3 * p0[i] + 3 * (1 - t) ** 2 * t * p1[i] + 3 * (1 - t) * t * t * p2[i] + t ** 3 * p3[i]
    return [(f(i / n, 0), f(i / n, 1)) for i in range(n + 1)]


def eye(side, grow=0):
    """Big teardrop eye, pointed toward the nose; side is -1 (left) or 1 (right)."""
    pts = curve((34, 400), (40, 330), (90, 262), (164, 248)) + curve((164, 248), (180, 330), (140, 405), (92, 420)) + curve((92, 420), (70, 424), (46, 418), (34, 400))
    mx, my = 105, 345
    pts = [((x - mx) * (1 + grow) + mx, (y - my) * (1 + grow) + my) for x, y in pts]
    return [((CX + side * x) * SS, y * SS) for x, y in pts]


def main():
    size = (W * SS, H * SS)
    mask = lambda pts: (lambda m: (ImageDraw.Draw(m).polygon(pts, fill=255), m)[1])(Image.new('L', size, 0))
    im = Image.new('RGBA', size, (0, 0, 0, 0))
    im.paste((196, 190, 178, 255), mask=mask(head(46)))
    im.paste(PAPER + (255,), mask=mask(head(41)))
    im.paste(INK + (255,), mask=mask(head(13)))
    face = mask(head())
    im.paste(SHADE + (255,), mask=face)
    im.paste(RED + (255,), mask=ImageChops.multiply(ImageChops.offset(face, -34 * SS, -20 * SS), face))
    # web, clipped to the face
    web = Image.new('L', size, 0)
    d = ImageDraw.Draw(web)
    n = 16
    ang = [2 * math.pi * i / n + math.pi / n for i in range(n)]
    for a in ang:
        d.line([(WEB[0] * SS, WEB[1] * SS), ((WEB[0] + 600 * math.sin(a)) * SS, (WEB[1] - 600 * math.cos(a)) * SS)], fill=255, width=6 * SS)
    for r in (42, 92, 150, 216, 290, 372):
        for i in range(n):
            a, b = ang[i], ang[(i + 1) % n]
            if b < a:
                b += 2 * math.pi
            seg = []
            for j in range(13):
                t = j / 12
                rr = r * (1 - .13 * math.sin(math.pi * t))          # sags toward the middle
                q = a + (b - a) * t
                seg.append(((WEB[0] + rr * math.sin(q)) * SS, (WEB[1] - rr * math.cos(q)) * SS))
            d.line(seg, fill=255, width=6 * SS, joint='curve')
    im.paste((84, 14, 18, 255), mask=ImageChops.multiply(web, face))
    # shine on the forehead
    sh = Image.new('L', size, 0)
    d = ImageDraw.Draw(sh)
    d.line([(x * SS, y * SS) for x, y in curve((132, 196), (150, 150), (182, 122), (222, 108))], fill=255, width=20 * SS, joint='curve')
    for x, y in ((132, 196), (222, 108)):
        d.ellipse([(x - 10) * SS, (y - 10) * SS, (x + 10) * SS, (y + 10) * SS], fill=255)
    im.paste(LIGHT + (255,), mask=sh)
    for s in (-1, 1):
        im.paste(INK + (255,), mask=mask(eye(s, .2)))
        inner = mask(eye(s, -.1))
        im.paste((196, 206, 214, 255), mask=inner)
        im.paste((250, 250, 246, 255), mask=ImageChops.multiply(ImageChops.offset(inner, -9 * SS, -9 * SS), inner))
    im = im.resize((W, H), Image.LANCZOS)
    im = im.crop(im.getchannel('A').getbbox())
    im.save(OUT, optimize=True)
    print('spider-man-sticker.png', im.size)


if __name__ == '__main__':
    main()
