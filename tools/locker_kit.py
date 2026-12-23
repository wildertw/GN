"""Shared pieces for add_locker_props.py: one size for every trophy, medal and caddy bib in all ten lockers, bare wall to
paint over what has to go, and the lights. Coordinates are for a picture 900 px wide.
"""
import functools, os, sys
import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from locker_cut import cut, refill

W = 900
INK = (27, 18, 8)
SITE = 518 / W                       # to the units of plates.json

# award: (height, plate in the trophy as fractions of its width and height: left, top, width, height)
SIZES = {
    'champion': (192, (.250, .712, .490, .176)),
    'regSeasonBest': (120, (.262, .770, .462, .115)),
    'runnerUp': (140, (.338, .775, .325, .118)),
    'pointsLeader': (125, (.225, .765, .520, .112)),
    'lastPlace': (150, (.344, .766, .486, .158)),
}
MEDAL_H, MEDAL_R = 135, 28           # ribbon and disc together; radius of the disc
BIB_W = 190
PLATES = []                          # name plates of the locker being painted, for GN-site/data/plates.json


def mask(im, pts, blur=0):
    """Antialiased polygon mask."""
    k, n = im.width / W, 3
    x0, y0 = int(min(p[0] for p in pts) * k) - 2, int(min(p[1] for p in pts) * k) - 2
    x1, y1 = int(max(p[0] for p in pts) * k) + 3, int(max(p[1] for p in pts) * k) + 3
    m = Image.new('L', ((x1 - x0) * n, (y1 - y0) * n), 0)
    ImageDraw.Draw(m).polygon([((x * k - x0) * n, (y * k - y0) * n) for x, y in pts], fill=255)
    out = Image.new('L', im.size, 0)
    out.paste(m.resize((x1 - x0, y1 - y0), Image.LANCZOS), (x0, y0))
    return out.filter(ImageFilter.GaussianBlur(blur * k)) if blur else out


# ------------------------------------------------------------------------------------------------------------ bare locker

@functools.lru_cache(None)
def wall_row():
    """One row of empty back wall with its slats, corner lines and side walls, from the bottom bays that are empty."""
    from add_locker_props import original
    k = 1560 / W
    rows = [np.median(np.array(original(s).convert('RGB'))[round(1505 * k):round(1590 * k)].astype(float), axis=0) for s in ('potter', 'trey', 'hudson')]
    return np.median(np.stack(rows), axis=0)


def bare(im, pts, dark=()):
    """Paint the polygon as empty wall. dark: the rows (y0, y1) that lie in the shadow of the shelf or ceiling above.
    The shade is matched to the clean wall around the polygon, so no edge shows."""
    k = im.width / W
    ys = [round(min(p[1] for p in pts) * k) - 12, round(max(p[1] for p in pts) * k) + 12]
    m = mask(im, pts)
    a = np.array(im.convert('RGB')).astype(float)[ys[0]:ys[1]]
    row = wall_row()
    fill = np.repeat(row[None], a.shape[0], axis=0) * (.979, .990, .985)
    x0, x1 = round(170.5 * k), round(772 * k)
    y = np.arange(ys[0], ys[1]) / k
    shade = np.zeros(len(y), bool)
    for r in (dark,) if dark and not isinstance(dark[0], tuple) else dark:
        shade |= (y >= r[0]) & (y < r[1])
    f = fill[:, x0:x1]
    f[shade] = np.repeat(row[None, x0:x1], shade.sum(), axis=0) * (.742, .757, .768)
    near = np.array(m.filter(ImageFilter.MaxFilter(15)))[ys[0]:ys[1]] > 0
    near &= np.array(m)[ys[0]:ys[1]] == 0
    edges = [0] + [round(x * k) for x in (127, 170.5, 772)] + [im.width]
    for part in (shade, ~shade):                      # side wall, unlit edge, wall, other side wall
        for l, r_ in zip(edges, edges[1:]):
            n = near[:, l:r_] & part[:, None]
            r = a[:, l:r_][n] / np.maximum(fill[:, l:r_][n], 1)
            r = r[(np.abs(r - 1) < .09).all(axis=1)]
            if len(r) > 80:
                fill[part, l:r_] *= np.median(r, axis=0)
    out = Image.new('RGB', im.size)
    out.paste(Image.fromarray(np.clip(fill, 0, 255).astype('uint8')), (0, ys[0]))
    im.paste(out, (0, 0), m.filter(ImageFilter.GaussianBlur(.5 * k)))


def corner(im, yb, yf, x0, sample, top, dark=(), xc=775, xf=829):
    """Clear the back right corner of a shelf seen from above: wall from row `top` down, shelf top, and the dark edge between
    them. yb/yf: back and front edge of the shelf top; x0: where the repaint starts; sample: clean spot (x0, x1, y0, y1)."""
    k = im.width / W
    a = np.array(im.convert('RGB'))
    colour = np.median(a[round(sample[2] * k):round(sample[3] * k), round(sample[0] * k):round(sample[1] * k)].reshape(-1, 3), axis=0)
    bare(im, [(x0, top), (829, top), (829, yf), (xc, yb), (x0, yb)], dark)
    im.paste(tuple(int(v) for v in colour), (0, 0), mask(im, [(x0, yb), (xc, yb), (xf, yf), (x0, yf)], .3))
    d = ImageDraw.Draw(im)
    d.line([(x0 * k, yb * k), (xc * k, yb * k)], fill=INK + (255,), width=round(5 * k))
    d.line([(xc * k, yb * k), (xf * k, yf * k)], fill=INK + (255,), width=round(6 * k))


# --------------------------------------------------------------------------------------------------------------- trophies

@functools.lru_cache(None)
def master(kind):
    """The one drawing used for this award in every locker."""
    from add_locker_props import CUP_HOLES, DRAGON, original
    if kind == 'champion':
        return cut(original('taylor'), (246, 172, 392, 402), base=394.5, bottom=399.5)
    if kind == 'lastPlace':
        return Image.open(DRAGON).convert('RGBA')
    t = original('twood')
    if kind == 'runnerUp':
        return cut(t, (512, 978, 656, 1160), holes=CUP_HOLES, level=1135)
    return cut(t, (290, 380, 412, 545) if kind == 'regSeasonBest' else (518, 392, 602, 545), base=540, bottom=546)


def trophy(im, kind, cx, bottom, wall=None, contact=True):
    """Stand a trophy at (cx, bottom) in its standard size; cx is the middle of its base. wall: bare wall that catches its shadow."""
    from add_locker_props import place
    h, (l, t, w, hh) = SIZES[kind]
    sp = master(kind)
    width = sp.width * h / sp.height
    x = cx
    base = width * .42
    if kind == 'lastPlace':          # the wing reaches further right than the base
        base = 291 / sp.width * width / 2
        x = cx + width / 2 - base
    left, top, width, h = place(im, sp, x, bottom, h, wall=wall, shift=(10, 5), contact=(base, 5, 3) if contact else None)
    p = {'t': kind, 'b': [round(v * SITE, 1) for v in (left + l * width, top + t * h, w * width, hh * h)]}
    if kind == 'lastPlace':
        p['r'] = -5                  # its plate is turned
    PLATES.append(p)


RIBBON = {'blue': (47, 111, 176), 'green': (46, 122, 78), 'red': (200, 52, 48), 'purple': (104, 58, 142), 'white': (232, 230, 222)}
DISC = {'third': ((205, 142, 92), (226, 172, 126), (160, 102, 60)), 'weeklyHigh': ((240, 192, 80), (250, 219, 136), (196, 140, 40))}


def medal(im, kind, cx, y, ribbon):
    """Hang a medal with the top of its ribbon at row y. ribbon: a colour of RIBBON."""
    k, n = im.width / W, 4
    s = k * n
    w = 76
    lay = Image.new('RGBA', (round(w * s), round((MEDAL_H + 4) * s)), (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    P = lambda *pts: [((x + w / 2) * s, (v + 2) * s) for x, v in pts]
    main = RIBBON[ribbon]
    deep = tuple(int(v * .72) for v in main)
    ink = INK + (255,)

    def shape(pts, colour):
        q = P(*pts)
        d.polygon(q, fill=colour + (255,))
        d.line(q + q[:2], fill=ink, width=round(2.7 * s), joint='curve')
    shape([(-22, 0), (22, 0), (18, 9), (-18, 9)], tuple(int(v * .5) for v in main))
    shape([(31, 1), (14, 1), (-7, 68), (6, 72)], deep)
    shape([(-31, 1), (-14, 1), (8, 66), (7, 73), (-6, 73)], main)
    d.polygon(P((-31 + 3, 3), (-14.5, 3), (-6, 29), (-19, 29)), fill=tuple(int(v * .82) for v in main) + (255,))       # in the shelf's shadow
    mid, light, low = DISC[kind]
    shape([(-9, 70), (9, 70), (9, 78), (-9, 78)], mid)
    cy, r = MEDAL_H - MEDAL_R, MEDAL_R
    el = lambda r_, **kw: d.ellipse([*P((-r_, cy - r_))[0], *P((r_, cy + r_))[0]], **kw)
    el(r, fill=ink)
    el(r - 2.6, fill=mid + (255,))
    sheen = Image.new('RGBA', lay.size, (0, 0, 0, 0))
    q = ImageDraw.Draw(sheen)
    q.polygon(P((-26, cy + 8), (8, cy - 26), (18, cy - 20), (-18, cy + 18)), fill=light + (255,))
    clip = Image.new('L', lay.size, 0)
    ImageDraw.Draw(clip).ellipse([*P((-r + 3, cy - r + 3))[0], *P((r - 3, cy + r - 3))[0]], fill=255)
    lay.paste(sheen, (0, 0), ImageChops.multiply(sheen.getchannel('A'), clip))
    d.arc([*P((-r + 3.4, cy - r + 3.4))[0], *P((r - 3.4, cy + r - 3.4))[0]], 0, 100, fill=low + (255,), width=round(3 * s))
    el(r - 6.6, outline=low + (255,), width=round(1.7 * s))
    lay = lay.resize((round(w * k), round((MEDAL_H + 4) * k)), Image.LANCZOS)
    at = (round((cx - w / 2) * k), round((y - 2) * k))
    sil = Image.new('L', im.size, 0)
    sil.paste(lay.getchannel('A'), (at[0] + round(7 * k), at[1] + round(5 * k)))
    sil.paste(0, (0, 0, im.width, round((y + 40) * k)))
    shade = Image.new('RGBA', im.size, (28, 36, 48, 0))
    shade.putalpha(sil.point(lambda v: v * 62 // 255))
    im.alpha_composite(shade)
    im.alpha_composite(lay, at)
    c = y + cy
    PLATES.append({'t': kind, 'b': [round(v * SITE, 1) for v in (cx - .68 * r, c - .34 * r, 1.36 * r, .68 * r)]})


def bib(im, year, x, y):
    """Hang a caddy bib, top left corner (x, y). The site writes the champion of that season and the year on it."""
    from add_locker_props import hang
    hang(im, 'caddy-suit.png', x, y, BIB_W)
    f = lambda l, t, w, h: [round(v * SITE, 1) for v in (x + l * BIB_W, y + t * BIB_W, w * BIB_W, h * BIB_W)]
    PLATES.append({'t': 'caddy', 'year': year, 'b': f(.277, .769, .462, .176), 'y': f(.277, .994, .462, .116), 'h': f(0, 0, 1, 1.68)})


# ----------------------------------------------------------------------------------------------------------------- lights

def glow(im, x0, x1, y, depth, strength, spread=26):
    """Warm light falling from a strip: strongest at row y, gone at y + depth."""
    k = im.width / W
    w, h = round(W), round(depth + 14)
    yy, xx = np.mgrid[0:h, 0:w].astype(float)
    fall = np.clip(1 - yy / depth, 0, 1) ** 1.35
    out = spread * yy / depth
    side = np.clip((xx - (x0 - out)) / 26, 0, 1) * np.clip(((x1 + out) - xx) / 26, 0, 1)
    a = Image.fromarray((255 * strength * fall * side).astype('uint8')).resize((im.width, round(h * k)), Image.BICUBIC)
    top = round(y * k)
    box = (0, top, im.width, min(im.height, top + a.height))
    a = np.array(a)[:box[3] - top, :, None] / 255
    b = np.array(im.convert('RGB').crop(box)).astype(float)
    b += (255 - b) * a * np.array((1.0, .80, .46))        # screen with a warm white
    im.paste(Image.fromarray(np.clip(b, 0, 255).astype('uint8')), box)


def strip(im, x0, x1, y, h=9):
    """The fitting itself: a dark housing with a lit tube."""
    k, n = im.width / W, 4
    s = k * n
    pad = 12
    lay = Image.new('RGBA', (round((x1 - x0 + 2 * pad) * s), round((h + 2 * pad) * s)), (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    B = lambda l, t, r, b: [(l + pad) * s, (t + pad) * s, (r + pad) * s, (b + pad) * s]
    halo = Image.new('RGBA', lay.size, (255, 214, 140, 0))
    a = Image.new('L', lay.size, 0)
    ImageDraw.Draw(a).rounded_rectangle(B(3, h * .3, x1 - x0 - 3, h + 3), 4 * s, fill=210)
    halo.putalpha(a.filter(ImageFilter.GaussianBlur(4 * s)))
    lay.alpha_composite(halo)
    d.rounded_rectangle(B(0, 0, x1 - x0, h), 3.4 * s, fill=INK + (255,))
    d.rounded_rectangle(B(2, 1.8, x1 - x0 - 2, h * .5), 1.4 * s, fill=(92, 98, 106, 255))
    d.rounded_rectangle(B(6, h * .42, x1 - x0 - 6, h - 1.4), 1.8 * s, fill=(255, 226, 150, 255))
    d.rounded_rectangle(B(9, h * .55, x1 - x0 - 9, h - 2.6), 1.2 * s, fill=(255, 249, 226, 255))
    lay = lay.resize((round(lay.width / n), round(lay.height / n)), Image.LANCZOS)
    im.alpha_composite(lay, (round((x0 - pad) * k), round((y - pad) * k)))


def lights(im, *shelves, ceiling=108):
    """One strip on the ceiling and one under each shelf: (x0, x1, y, depth). Call it after clearing and before placing, so
    that trophies and medals stand in front of the fittings."""
    glow(im, 215, 685, ceiling + 6, 250, .40, 70)
    strip(im, 235, 665, ceiling, 12)
    for x0, x1, y, depth in shelves:
        glow(im, x0, x1, y + 5, depth, .42)
        strip(im, x0, x1, y)
