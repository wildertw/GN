#!/usr/bin/env python3
"""Draw the cartoon props that were added to the locker pictures after the Gemini round.

    python3 tools/make_locker_props.py            # writes GN-site/img/trophy-case/props/*.png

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


def fit_text(d, box, text, font, fill, pad=0.08, spacing=1.1):
    x0, y0, x1, y1 = box
    lines = text.split("\n")
    bw, bh = (x1 - x0) * (1 - 2 * pad), (y1 - y0) * (1 - 2 * pad)
    size = int(bh)
    while size > 8:
        f = ImageFont.truetype(font, size)
        if max(d.textlength(l, font=f) for l in lines) <= bw and size * spacing * len(lines) <= bh:
            break
        size -= 2
    f = ImageFont.truetype(font, size)
    y = y0 + ((y1 - y0) - size * spacing * len(lines)) / 2
    for l in lines:
        d.text(((x0 + x1) / 2 - d.textlength(l, font=f) / 2, y), l, font=f, fill=fill)
        y += size * spacing


def finish(img, name):
    img = img.crop(img.getchannel("A").getbbox())
    s = H / img.height
    img = img.resize((max(1, round(img.width * s)), H), Image.LANCZOS)
    os.makedirs(OUT, exist_ok=True)
    img.save(os.path.join(OUT, name + ".png"))
    print("wrote", name, img.size)


def bottle(W, Ht, glass, cap, glass_col, liquid_col, liquid_top, cap_col, label, label_col, label_draw, extras=None):
    """glass / cap: [(y, half_width)] profiles (fractions). label: (x0, y0, x1, y1) fractions. label_draw(draw, box_px)."""
    w, h = W * SS, Ht * SS
    gm = round_mask(profile_mask(glass, w, h), 5 * SS)
    cm = round_mask(profile_mask(cap, w, h), 2.5 * SS)
    out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    out.alpha_composite(flat(INK, dilate(ImageChops.lighter(gm, cm), OUTLINE * SS)))
    out.alpha_composite(shaded(glass_col, gm))
    lm = Image.new("L", (w, h), 0)
    ImageDraw.Draw(lm).rectangle([0, int(liquid_top * h), w, h], fill=255)
    liq = ImageChops.multiply(lm, gm.filter(ImageFilter.MinFilter(4 * SS + 1)))
    out.alpha_composite(shaded(liquid_col, liq, 0.22, 0.30))
    box = [int(label[0] * w), int(label[1] * h), int(label[2] * w), int(label[3] * h)]
    lab = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    ld = ImageDraw.Draw(lab)
    ld.rectangle(box, fill=label_col)
    ld.line([box[0], box[1], box[2], box[1]], fill=INK, width=5 * SS)
    ld.line([box[0], box[3], box[2], box[3]], fill=INK, width=5 * SS)
    label_draw(ld, box)
    lab.putalpha(ImageChops.multiply(lab.getchannel("A"), gm))
    out.alpha_composite(shaded((255, 255, 255, 255), gm, 0, 0.0) if False else lab)
    out.alpha_composite(shaded(cap_col, cm))
    if extras:
        extras(out, w, h)
    # soft highlight on the left of the glass
    hm = Image.new("L", (w, h), 0)
    top = int(glass[len(glass) // 2 - 1][0] * h)
    hw = glass[-2][1]
    ImageDraw.Draw(hm).rounded_rectangle([int(w / 2 - hw * 0.78 * w), top, int(w / 2 - hw * 0.55 * w), int(h * 0.94)], radius=4 * SS, fill=255)
    out.alpha_composite(flat((255, 255, 255, 110), ImageChops.multiply(hm, gm)))
    return out


def ease(y0, hw0, y1, hw1, n=10):
    """A smooth shoulder from (y0, hw0) down to (y1, hw1)."""
    return [(y0 + (y1 - y0) * t / n, hw0 + (hw1 - hw0) * (1 - math.cos(math.pi * t / n)) / 2) for t in range(n + 1)]


def snowflake(d, cx, cy, r, col, wd):
    for a in range(0, 180, 60):
        dx, dy = math.cos(math.radians(a)) * r, math.sin(math.radians(a)) * r
        d.line([cx - dx, cy - dy, cx + dx, cy + dy], fill=col, width=wd)
    for a in range(0, 360, 60):
        dx, dy = math.cos(math.radians(a)) * r, math.sin(math.radians(a)) * r
        for s in (-1, 1):
            a2 = math.radians(a + s * 40)
            d.line([cx + dx * .62, cy + dy * .62, cx + dx * .62 + math.cos(a2) * r * .34, cy + dy * .62 + math.sin(a2) * r * .34], fill=col, width=max(2, wd - SS))


def rumple():
    def lab(d, b):
        x0, y0, x1, y1 = b
        snowflake(d, (x0 + x1) / 2, y0 + (y1 - y0) * .26, (x1 - x0) * .17, (225, 244, 255, 255), 3 * SS)
        fit_text(d, (x0, y0 + (y1 - y0) * .46, x1, y1 - (y1 - y0) * .05), "RUMPLE\nMINZE", F_BOLD, (255, 255, 255, 255), pad=0.17)
    glass = [(0, .10), (.12, .10)] + ease(.12, .10, .30, .44) + [(.985, .44), (1, .38)]
    img = bottle(240, 720, glass, [(0, .125), (.10, .125)], (208, 232, 244, 255), (188, 226, 246, 255), .30, (240, 244, 248, 255),
                 (0, .50, 1, .90), (28, 86, 170, 255), lab)
    finish(img, "rumple-minze-bottle")


def bud_light_bottle():
    def lab(d, b):
        x0, y0, x1, y1 = b
        fit_text(d, (x0, y0 + (y1 - y0) * .08, x1, y1 - (y1 - y0) * .08), "BUD\nLIGHT", F_BOLD, (255, 255, 255, 255), pad=0.2)
        d.line([x0, y0 + (y1 - y0) * .05, x1, y0 + (y1 - y0) * .05], fill=(225, 232, 240, 255), width=4 * SS)
        d.line([x0, y1 - (y1 - y0) * .05, x1, y1 - (y1 - y0) * .05], fill=(225, 232, 240, 255), width=4 * SS)
    glass = [(0, .09), (.30, .09), (.34, .10)] + ease(.34, .10, .52, .36) + [(.985, .36), (1, .30)]
    img = bottle(200, 720, glass, [(0, .105), (.045, .105)], (232, 226, 190, 255), (236, 188, 66, 255), .12, (170, 178, 188, 255),
                 (0, .64, 1, .92), (24, 70, 160, 255), lab)
    finish(img, "bud-light-bottle")


def makers_mark():
    def lab(d, b):
        x0, y0, x1, y1 = b
        fit_text(d, (x0, y0 + (y1 - y0) * .08, x1, y1 - (y1 - y0) * .08), "MAKER'S\nMARK", F_SERIF, (110, 24, 20, 255), pad=0.1)
    def wax(out, w, h):
        m = Image.new("L", (w, h), 0)
        d = ImageDraw.Draw(m)
        d.rounded_rectangle([w * .5 - w * .17, h * .03, w * .5 + w * .17, h * .15], radius=int(w * .05), fill=255)
        for cx, ln in ((-.12, .045), (-.02, .10), (.07, .06), (.13, .03)):
            d.rounded_rectangle([w * (.5 + cx) - w * .03, h * .10, w * (.5 + cx) + w * .03, h * (.15 + ln)], radius=int(w * .03), fill=255)
        m = round_mask(m, 2 * SS)
        out.alpha_composite(flat(INK, dilate(m, OUTLINE * SS * .8)))
        out.alpha_composite(shaded((200, 30, 36, 255), m, 0.2, 0.3))
        hl = Image.new("L", (w, h), 0)
        ImageDraw.Draw(hl).rounded_rectangle([w * .38, h * .045, w * .44, h * .12], radius=3 * SS, fill=255)
        out.alpha_composite(flat((255, 255, 255, 120), ImageChops.multiply(hl, m)))
    glass = [(.10, .10), (.20, .10)] + ease(.20, .10, .32, .45) + [(.985, .45), (1, .39)]
    img = bottle(260, 720, glass, [(.10, .125), (.17, .125)], (230, 200, 150, 255), (176, 92, 24, 255), .33, (150, 20, 24, 255),
                 (0, .50, 1, .90), (238, 222, 184, 255), lab, extras=wax)
    finish(img, "makers-mark-bottle")


def bourbon():
    def lab(d, b):
        x0, y0, x1, y1 = b
        fit_text(d, (x0, y0 + (y1 - y0) * .08, x1, y1 - (y1 - y0) * .08), "KENTUCKY\nBOURBON", F_SERIF, (70, 40, 16, 255), pad=0.1)
    glass = [(0, .085), (.12, .085)] + ease(.12, .085, .30, .45) + [(.985, .45), (1, .39)]
    img = bottle(260, 720, glass, [(0, .11), (.08, .11)], (234, 190, 120, 255), (190, 96, 20, 255), .34, (30, 26, 24, 255),
                 (0, .52, 1, .90), (238, 224, 188, 255), lab)
    finish(img, "bourbon-bottle")


def titos():
    def lab(d, b):
        x0, y0, x1, y1 = b
        fit_text(d, (x0, y0 + (y1 - y0) * .10, x1, y0 + (y1 - y0) * .55), "TITO'S", F_BOLD, (30, 30, 34, 255), pad=0.12)
        d.rectangle([x0, y0 + (y1 - y0) * .60, x1, y0 + (y1 - y0) * .72], fill=(220, 60, 40, 255))
        fit_text(d, (x0, y0 + (y1 - y0) * .72, x1, y1 - (y1 - y0) * .04), "HANDMADE\nVODKA", F_BOLD, (60, 60, 66, 255), pad=0.12, spacing=1.0)
    glass = [(0, .095), (.10, .095)] + ease(.10, .095, .30, .42) + [(.985, .42), (1, .36)]
    img = bottle(250, 720, glass, [(0, .115), (.08, .115)], (222, 238, 244, 255), (206, 230, 240, 255), .24, (44, 44, 50, 255),
                 (0, .46, 1, .90), (244, 242, 232, 255), lab)
    finish(img, "titos-bottle")


def natty_can():
    """Natural Light can: silver rims, blue body, a white diagonal band."""
    W, Ht = 250, 480
    w, h = W * SS, Ht * SS
    body = Image.new("L", (w, h), 0)
    ImageDraw.Draw(body).rounded_rectangle([int(w * .08), int(h * .07), int(w * .92), int(h * .94)], radius=int(w * .09), fill=255)
    top = Image.new("L", (w, h), 0)
    ImageDraw.Draw(top).ellipse([int(w * .08), int(h * .01), int(w * .92), int(h * .13)], fill=255)
    bot = Image.new("L", (w, h), 0)
    ImageDraw.Draw(bot).ellipse([int(w * .08), int(h * .88), int(w * .92), int(h * 1.0)], fill=255)
    union = ImageChops.lighter(ImageChops.lighter(body, top), bot)
    out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    out.alpha_composite(flat(INK, dilate(union, OUTLINE * SS)))
    out.alpha_composite(shaded((36, 92, 190, 255), body))
    band = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    bd = ImageDraw.Draw(band)
    bd.polygon([(0, int(h * .62)), (w, int(h * .38)), (w, int(h * .62)), (0, int(h * .86))], fill=(244, 246, 248, 255))
    band.putalpha(ImageChops.multiply(band.getchannel("A"), body))
    out.alpha_composite(shaded((244, 246, 248, 255), ImageChops.multiply(band.getchannel("A"), body), 0.0, 0.18))
    d = ImageDraw.Draw(out)
    out.alpha_composite(shaded((176, 184, 192, 255), top))
    out.alpha_composite(shaded((176, 184, 192, 255), bot))
    ring = Image.new("L", (w, h), 0)
    ImageDraw.Draw(ring).ellipse([int(w * .22), int(h * .035), int(w * .78), int(h * .105)], fill=255)
    out.alpha_composite(flat((120, 128, 138, 255), ring))
    out.alpha_composite(flat((255, 255, 255, 120), ImageChops.multiply(Image.new("L", (w, h), 0).point(lambda v: 0), body)))
    hm = Image.new("L", (w, h), 0)
    ImageDraw.Draw(hm).rounded_rectangle([int(w * .17), int(h * .18), int(w * .27), int(h * .82)], radius=4 * SS, fill=255)
    out.alpha_composite(flat((255, 255, 255, 110), ImageChops.multiply(hm, body)))
    fit_text(ImageDraw.Draw(out), (w * .16, h * .22, w * .84, h * .40), "NATURAL", F_BOLD, (255, 255, 255, 255), pad=0.04)
    fit_text(ImageDraw.Draw(out), (w * .22, h * .66, w * .78, h * .80), "LIGHT", F_BOLD, (30, 70, 160, 255), pad=0.04)
    finish(out, "natty-light-can")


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
    rumple(); bud_light_bottle(); makers_mark(); bourbon(); titos(); natty_can(); fishing_poles()
