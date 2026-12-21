#!/usr/bin/env python3
"""Draw the one cartoon prop that is not Gemini art: the fishing poles in Ian's locker.

    python3 tools/make_locker_props.py            # writes GN-site/img/trophy-case/props/fishing-poles.png

The bottles and cans come from the supplied Gemini set: tools/install_bottle_props.py.

Each prop is a transparent PNG, 960 px tall, drawn at 4x and shrunk: thin dark outline, flat colours,
one soft highlight, like the objects in the Gemini pictures. The locker tools (tools/add_*.py, tools/swap_*.py)
set them into the pictures. Real labels are simplified on purpose (colours, shapes and a short name).
"""
import math
import os
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageChops
import numpy as np

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "GN-site", "img", "trophy-case", "props")
INK = (28, 18, 12, 255)
F_BOLD = "/usr/share/fonts/opentype/inter/Inter-ExtraBold.otf"
F_SERIF = "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf"
SS = 4            # supersample
H = 960           # final height
OUTLINE = 9       # outline width in final px at 960 tall (about 1% of the height)


def round_mask(m, r):
    return m.filter(ImageFilter.GaussianBlur(r)).point(lambda v: 255 if v > 127 else 0)


def profile_mask(pts, w, h):
    """pts: [(y, half_width)] as fractions of h and w, top to bottom -> filled symmetric silhouette."""
    m = Image.new("L", (w, h), 0)
    cx = w / 2
    left = [(cx - hw * w, y * h) for y, hw in pts]
    right = [(cx + hw * w, y * h) for y, hw in reversed(pts)]
    ImageDraw.Draw(m).polygon(left + right, fill=255)
    return m


def dilate(m, r):
    """Grow a mask by about r px (blur then threshold; fast at 4x)."""
    return m.filter(ImageFilter.GaussianBlur(r * 0.55)).point(lambda v: 255 if v > 14 else 0)


def flat(color, mask):
    im = Image.new("RGBA", mask.size, color)
    im.putalpha(ImageChops.multiply(im.getchannel("A"), mask))
    return im


def shaded(color, mask, light=0.16, dark=0.24):
    """Flat colour, a little lighter on the left and darker on the right."""
    w, h = mask.size
    a = np.zeros((h, w, 4), float)
    a[...] = color
    x = np.linspace(0, 1, w)[None, :, None]
    k = np.where(x < 0.3, 1 + light * (0.3 - x) / 0.3, np.where(x > 0.6, 1 - dark * (x - 0.6) / 0.4, 1.0))
    a[..., :3] = np.clip(a[..., :3] * k, 0, 255)
    im = Image.fromarray(a.astype("uint8"), "RGBA")
    im.putalpha(ImageChops.multiply(im.getchannel("A"), mask))
    return im


def finish(img, name):
    img = img.crop(img.getchannel("A").getbbox())
    s = H / img.height
    img = img.resize((max(1, round(img.width * s)), H), Image.LANCZOS)
    os.makedirs(OUT, exist_ok=True)
    img.save(os.path.join(OUT, name + ".png"))
    print("wrote", name, img.size)


def _bez(p0, p1, p2, n=60):
    return [((1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * p1[0] + t * t * p2[0], (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * p1[1] + t * t * p2[1]) for t in [i / n for i in range(n + 1)]]


def _rod(d, ink, base, tip, bend, blank, handle, reel_col, side, bobber=None):
    """One rod in final-height (960) units; d is a draw on a 4x canvas (everything is multiplied by SS)."""
    pts = _bez(base, ((base[0] + tip[0]) / 2 + bend[0], (base[1] + tip[1]) / 2 + bend[1]), tip)
    P = lambda q: (q[0] * SS, q[1] * SS)
    def stroke(a, b, w, col):
        d.line([P(a), P(b)], fill=col, width=int(w * SS))
        for q in (a, b):
            r = w * SS / 2
            x, y = P(q)
            d.ellipse([x - r, y - r, x + r, y + r], fill=col)
    n = len(pts) - 1
    def at(t):
        return pts[int(round(t * n))]
    def normal(t):
        a, b = pts[max(0, int(t * n) - 1)], pts[min(n, int(t * n) + 1)]
        dx, dy = b[0] - a[0], b[1] - a[1]
        l = math.hypot(dx, dy) or 1
        return (-dy / l, dx / l)
    # blank (thin at the tip), outline first
    for i in range(n):
        t = i / n
        w = 20 - 12 * t
        stroke(pts[i], pts[i + 1], w + 2 * OUTLINE * .7, ink)
    for i in range(n):
        t = i / n
        stroke(pts[i], pts[i + 1], 20 - 12 * t, blank)
    # cork handle (bottom 21%), with rings
    k = int(n * .21)
    for i in range(k):
        stroke(pts[i], pts[i + 1], 40 + 2 * OUTLINE * .7, ink)
    for i in range(k):
        stroke(pts[i], pts[i + 1], 40, handle)
    for tt in (.045, .11, .17):
        c = at(tt); nrm = normal(tt)
        stroke((c[0] - nrm[0] * 20, c[1] - nrm[1] * 20), (c[0] + nrm[0] * 20, c[1] + nrm[1] * 20), 7, (120, 80, 40, 255))
    # reel seat + reel hanging to one side
    t = .27
    c = at(t); nrm = normal(t)
    sx = nrm[0] * side; sy = nrm[1] * side
    seat0, seat1 = at(.235), at(.30)
    stroke(seat0, seat1, 30 + 2 * OUTLINE * .7, ink)
    stroke(seat0, seat1, 30, (70, 70, 78, 255))
    rc = (c[0] + sx * 52, c[1] + sy * 52 + 10)
    stroke(c, rc, 12 + 2 * OUTLINE * .7, ink)
    stroke(c, rc, 12, (70, 70, 78, 255))
    r = 46
    x, y = P(rc)
    rr = (r + OUTLINE * .7) * SS
    d.ellipse([x - rr, y - rr, x + rr, y + rr], fill=ink)
    d.ellipse([x - r * SS, y - r * SS, x + r * SS, y + r * SS], fill=reel_col)
    r2 = 26 * SS
    d.ellipse([x - r2, y - r2, x + r2, y + r2], fill=(150, 156, 164, 255), outline=ink, width=3 * SS)
    d.ellipse([x - 8 * SS, y - 8 * SS, x + 8 * SS, y + 8 * SS], fill=ink)
    hx, hy = x + sx * 52 * SS * .9 - sy * 6 * SS, y + sy * 10 * SS + 30 * SS * (1 if sy >= 0 else -1) * .3
    stroke((x / SS, y / SS), (x / SS + sx * 50, y / SS + 30), 6, ink)
    stroke((x / SS + sx * 50, y / SS + 30), (x / SS + sx * 54, y / SS + 52), 14, ink)
    stroke((x / SS + sx * 50, y / SS + 30), (x / SS + sx * 54, y / SS + 52), 8, (230, 170, 50, 255))
    # guides
    for tt in (.36, .47, .58, .69, .80, .90, .985):
        c = at(tt); nrm = normal(tt)
        gx, gy = c[0] + nrm[0] * 14, c[1] + nrm[1] * 14
        rr = (9 - 3 * tt) * SS
        x, y = P((gx, gy))
        d.ellipse([x - rr, y - rr, x + rr, y + rr], outline=ink, width=int(5 * SS))
    # line: from the reel along the guides to the tip, then down to a bobber
    ln = (205, 210, 214, 255)
    tipg = at(.985)
    gp = [(at(tt)[0] + normal(tt)[0] * 14, at(tt)[1] + normal(tt)[1] * 14) for tt in (.36, .58, .80, .985)]
    d.line([P(rc)] + [P(q) for q in gp], fill=ink, width=int(5 * SS))
    d.line([P(rc)] + [P(q) for q in gp], fill=ln, width=int(2.4 * SS))
    if bobber:
        top = gp[-1]
        bot = (top[0] + bobber[0], top[1] + bobber[1])
        d.line([P(top), P(bot)], fill=ink, width=int(5 * SS))
        d.line([P(top), P(bot)], fill=ln, width=int(2.4 * SS))
        x, y = P((bot[0], bot[1] + 16))
        rr = 30 * SS
        d.ellipse([x - rr - OUTLINE * SS * .7, y - rr - OUTLINE * SS * .7, x + rr + OUTLINE * SS * .7, y + rr + OUTLINE * SS * .7], fill=ink)
        d.pieslice([x - rr, y - rr, x + rr, y + rr], 180, 360, fill=(214, 40, 40, 255))
        d.pieslice([x - rr, y - rr, x + rr, y + rr], 0, 180, fill=(246, 246, 240, 255))
        d.line([(x - rr, y), (x + rr, y)], fill=ink, width=int(4 * SS))


def fishing_poles():
    """Two rods leaning together, a spinning rod with a red-and-white bobber and a baitcaster."""
    W, Ht = 560, 1000
    img = Image.new("RGBA", (W * SS, Ht * SS), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    _rod(d, INK, (300, 960), (150, 30), (-34, 0), (40, 44, 56, 255), (226, 184, 112, 255), (190, 40, 40, 255), 1, bobber=(-6, 120))
    _rod(d, INK, (390, 962), (330, 60), (-30, 0), (46, 112, 74, 255), (206, 160, 98, 255), (60, 64, 74, 255), 1)
    finish(img, "fishing-poles")


if __name__ == "__main__":
    fishing_poles()
