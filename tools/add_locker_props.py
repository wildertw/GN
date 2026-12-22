#!/usr/bin/env python3
"""Paint the December 2026 props into the finished locker pictures.

    python3 tools/add_locker_props.py            # all lockers below
    python3 tools/add_locker_props.py shain galt # only these

Shain: Zoolander and SpongeBob posters, Stretch Armstrong, Riddler, blue Gatorade. Cody: banana peel, Embers poster, energy
sword, Hungry Hungry Hippos. Galt: Mario Kart star, needler. Taylor: boxing robots and Juggernaut on a new shelf, Ed, Edd n
Eddy poster. Waivers: the Hamburglar on his football shelf, made a little longer. Trey: Captain America's shield, Captain
Planet poster. T Wood: Catwoman. Potter: Powerpuff Girls poster, Joker mask. Hudson: Loki on his toilet shelf, made longer.
Potter's Men in Black DVD is part of the live TV widget, see tools/build_dvd_stack.py.

Always starts from the pictures at commit BASE, so it can be re-run (new prop, moved prop) without compressing a picture
twice. If a locker is repainted some other way, move BASE to that commit and drop the edits it already contains.
Sprites are in GN-site/img/trophy-case/props/. Coordinates are for a picture 900 px wide and scale to any width.
"""
import io, os, subprocess, sys, tempfile
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import swap_shain_hat

ROOT = os.path.join(HERE, '..')
ART = 'GN-site/img/trophy-case/lockers/%s.webp'
PROPS = os.path.join(ROOT, 'GN-site', 'img', 'trophy-case', 'props')
BASE = '8926486'
W = 900
SS = 3
INK = (22, 15, 11)
WALL_SHADOW = (28, 36, 48, 62)


def original(slug):
    raw = subprocess.check_output(['git', '-C', ROOT, 'show', f'{BASE}:{ART % slug}'])
    return Image.open(io.BytesIO(raw)).convert('RGBA')


def sprite(name):
    im = Image.open(os.path.join(PROPS, name)).convert('RGBA')
    return im.crop(im.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox())


def poly_mask(size, k, pts):
    """Antialiased polygon mask."""
    x0, y0 = int(min(p[0] for p in pts) * k) - 2, int(min(p[1] for p in pts) * k) - 2
    x1, y1 = int(max(p[0] for p in pts) * k) + 3, int(max(p[1] for p in pts) * k) + 3
    m = Image.new('L', ((x1 - x0) * SS, (y1 - y0) * SS), 0)
    ImageDraw.Draw(m).polygon([((x * k - x0) * SS, (y * k - y0) * SS) for x, y in pts], fill=255)
    out = Image.new('L', size, 0)
    out.paste(m.resize((x1 - x0, y1 - y0), Image.LANCZOS), (x0, y0))
    return out


def tint(im, mask, rgba):
    lay = Image.new('RGBA', im.size, rgba[:3] + (0,))
    lay.putalpha(mask.point(lambda v: v * rgba[3] // 255))
    im.alpha_composite(lay)


def place(im, name, cx, bottom, h, wall=None, shift=(13, 5), contact=None):
    """Stand a prop at (cx, bottom), h tall. wall: polygon of bare wall that catches its cast shadow.
    contact: (half width, half height, dx) of the flat shadow on the surface it stands on."""
    k = im.width / W
    sp = sprite(name)
    H = round(h * k)
    sp = sp.resize((round(sp.width * H / sp.height), H), Image.LANCZOS)
    x, y = round(cx * k - sp.width / 2), round(bottom * k) - H
    if wall:
        sil = Image.new('L', im.size, 0)
        sil.paste(sp.getchannel('A'), (x + round(shift[0] * k), y + round(shift[1] * k)))
        clip = poly_mask(im.size, k, wall)
        tint(im, Image.fromarray(np.minimum(np.array(sil), np.array(clip))), WALL_SHADOW)
    if contact:
        a, b, dx = contact
        m = Image.new('L', im.size, 0)
        ImageDraw.Draw(m).ellipse([(cx + dx - a) * k, (bottom - b * 1.4) * k, (cx + dx + a) * k, (bottom + b * .6) * k], fill=255)
        tint(im, m.filter(ImageFilter.GaussianBlur(k)), (26, 17, 10, 95))
    im.alpha_composite(sp, (x, y))


def hang(im, name, x, y, w, glow=None):
    """Hang a picture or object on the wall: top left corner (x, y), w wide, with a cast shadow. glow: colour of a soft light around it."""
    k = im.width / W
    sp = sprite(name)
    sp = sp.resize((round(w * k), round(sp.height * w * k / sp.width)), Image.LANCZOS)
    at = (round(x * k), round(y * k))
    sil = Image.new('L', im.size, 0)
    sil.paste(sp.getchannel('A'), (at[0] + round(7 * k), at[1] + round(8 * k)))
    tint(im, sil, WALL_SHADOW)
    if glow:
        sil = Image.new('L', im.size, 0)
        sil.paste(sp.getchannel('A'), at)
        tint(im, sil.filter(ImageFilter.GaussianBlur(11 * k)), glow)
    im.alpha_composite(sp, at)


def longer_shelf(im, d, col, end, rows, old_shadow, new_shadow, sample, dark, lit):
    """Make a shelf with a free right end d longer. col: x range of clean shelf to repeat; end: outline of its right end;
    rows: its top and bottom; old_shadow/new_shadow: the part of its wall shadow past the end, before and after;
    sample: x range where dark (inside the shadow) and lit (just below it) rows show how much the shadow darkens the wall."""
    k = im.width / W
    S = lambda v: round(v * k)
    mask = lambda pts: np.array(poly_mask(im.size, k, pts)).astype(float)[..., None] / 255
    a = np.array(im.convert('RGB')).astype(float)
    med = lambda y: np.median(a[S(y[0]):S(y[1]), S(sample[0]):S(sample[1])], axis=(0, 1))
    ratio = med(dark) / med(lit)
    m = mask(old_shadow)
    out = a * (1 - m) + np.median(a[S(lit[0]):S(lit[1])], axis=0)[None, :, :] * m
    m = mask(new_shadow)
    out = out * (1 - m + m * ratio)
    y0, y1 = S(rows[0]), S(rows[1])
    strip = np.median(a[y0:y1, S(col[0]):S(col[1])], axis=1)
    x0, x1 = end[0][0] - 1, end[0][0] + 2 + d
    m = mask([(x0, rows[0] + 1), (x1, rows[0] + 1), (x1, rows[1] - 1), (x0, rows[1] - 1)])[y0:y1]
    out[y0:y1] = out[y0:y1] * (1 - m) + strip[:, None, :] * m
    m = mask(end)
    m, src = np.roll(m, S(d), axis=1), np.roll(a, S(d), axis=1)
    out = out * (1 - m) + src * m
    return Image.fromarray(np.clip(out, 0, 255).astype('uint8')).convert('RGBA')


# --------------------------------------------------------------------------------------------------------------- lockers

def shain(im):
    # the cowboy hat moves right on its shelf (HAT_AT in swap_shain_hat.py) to make room for Stretch
    with tempfile.TemporaryDirectory() as t:
        a, b = os.path.join(t, 'a.png'), os.path.join(t, 'b.png')
        im.convert('RGB').save(a)
        swap_shain_hat.main(a, b)
        im = Image.open(b).convert('RGBA')
    place(im, 'stretch-armstrong.png', 592, 1104, 140, contact=(40, 5, 5),
          wall=[(540, 967), (612, 967), (612, 1078), (540, 1078)], shift=(11, 4))
    # poster, pinned to the wall of the bottom bay
    k = im.width / W
    x0, y0, w = 495, 1501, 188
    art = Image.open(os.path.join(PROPS, 'shain-zoolander-poster.webp')).convert('RGBA')
    h = w * art.height / art.width
    tint(im, poly_mask(im.size, k, [(x0 + 6, y0 + 7), (x0 + w + 8, y0 + 7), (x0 + w + 8, y0 + h + 8), (x0 + 6, y0 + h + 8)]), WALL_SHADOW)
    im.paste(INK + (255,), (0, 0), poly_mask(im.size, k, [(x0 - 2, y0 - 2), (x0 + w + 2, y0 - 2), (x0 + w + 2, y0 + h + 2), (x0 - 2, y0 + h + 2)]))
    art = art.resize((round(w * k), round(h * k)), Image.LANCZOS)
    im.alpha_composite(art, (round(x0 * k), round(y0 * k)))
    pin = Image.new('RGBA', (12 * 8, 12 * 8), (0, 0, 0, 0))
    d = ImageDraw.Draw(pin)
    d.ellipse([8, 8, 88, 88], fill=INK + (255,))
    d.ellipse([22, 22, 74, 74], fill=(214, 160, 60, 255))
    d.ellipse([30, 28, 48, 46], fill=(250, 226, 160, 255))
    pin = pin.resize((round(8 * k),) * 2, Image.LANCZOS)
    for px in (x0 + 6, x0 + w - 6):
        im.alpha_composite(pin, (round(px * k) - pin.width // 2, round((y0 + 6) * k) - pin.height // 2))
    hang(im, 'spongebob-poster.png', 350, 1501, 131)
    place(im, 'gatorade.png', 344, 1858, 126, contact=(30, 6, 5))
    # the Riddler stands on top of the Newton frame
    place(im, 'riddler.png', 440, 739, 134, wall=[(130, 600), (560, 600), (560, 734), (130, 734)], shift=(10, 5))
    return im


def cody(im):
    place(im, 'banana-peel.png', 463, 1860, 90, contact=(44, 7, 5))
    hang(im, 'embers-poster.png', 352, 1106, 205)
    # the bottom bay: the singing bass (ART_LIVE in js/trophy-case.js) hangs at y 1510-1670, x 297-603
    hang(im, 'energy-sword.png', 644, 1462, 90, glow=(90, 190, 255, 150))
    place(im, 'hungry-hippos.png', 584, 1770, 114, contact=(48, 6, 4))
    return im


def galt(im):
    place(im, 'star.png', 690, 1396, 122, contact=(48, 6, 8),
          wall=[(560, 1215), (771, 1215), (771, 1352), (560, 1352)])
    hang(im, 'needler.png', 492, 782, 214)
    return im


def taylor(im):
    k = im.width / W
    # shelf: free left end, right end against the side wall; deeper than the shelves above because it is seen from higher up
    yb, yf, face = 1532, 1588, 27
    xl, xr, back_l, back_r = 358, 833, 333, 791
    drop = 37
    sh = poly_mask(im.size, k, [(back_l + 6, yf), (xr, yf), (xr, yf + face), (back_r, yf + face + drop), (xl + 34, yf + face + drop), (xl + 6, yf + face)])
    tint(im, sh, (28, 36, 48, 58))
    n = 4
    ox, oy = round((back_l - 8) * k), round((yb - 8) * k)
    lay = Image.new('RGBA', (round((xr - back_l + 16) * k) * n, round((yf + face - yb + 16) * k) * n), (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    P = lambda x, y: ((x * k - ox) * n, (y * k - oy) * n)
    a = np.array(im.convert('RGB'))
    px = lambda x, y: tuple(int(v) for v in np.median(a[round((y - 2) * k):round((y + 2) * k), round((x - 3) * k):round((x + 3) * k)].reshape(-1, 3), axis=0))
    top_c, face_c, side_c = px(604, 967), px(660, 991), px(482, 980)       # colours of the shelf above
    faces = [([(back_l, yb), (back_r, yb), (xr, yf), (xl, yf)], top_c),
             ([(xl, yf), (xr, yf), (xr, yf + face), (xl, yf + face)], face_c),
             ([(back_l, yb), (xl, yf), (xl, yf + face), (back_l, yb + face)], side_c)]
    lw = 4.2 * k * n
    for pts, c in faces:
        d.polygon([P(*p) for p in pts], fill=c + (255,))
    for pts, c in faces:
        q = [P(*p) for p in pts]
        d.line(q + [q[0]], fill=INK + (255,), width=round(lw))
        for x, y in q:
            d.ellipse([x - lw / 2, y - lw / 2, x + lw / 2, y + lw / 2], fill=INK + (255,))
    im.alpha_composite(lay.resize((lay.width // n, lay.height // n), Image.LANCZOS), (ox, oy))
    # the ring's shadow on the shelf top follows its base
    sp, h = sprite('boxing-robots.png'), 224
    sil = sp.getchannel('A').resize((round(sp.width * h * k / sp.height), round(h * k)), Image.LANCZOS)
    m = Image.new('L', im.size, 0)
    m.paste(sil, (round(632 * k - sil.width / 2 + 13 * k), round((1584 - h - 4) * k)))
    top = poly_mask(im.size, k, [(back_l + 5, yb + 2), (back_r - 1, yb + 2), (xr - 6, yf - 2), (xl + 1, yf - 2)])
    tint(im, Image.fromarray(np.minimum(np.array(m), np.array(top))), (26, 17, 10, 90))
    place(im, 'boxing-robots.png', 632, 1584, h,
          wall=[(110, 1300), (787, 1300), (787, yb - 2), (110, yb - 2)], shift=(16, 6))
    place(im, 'juggernaut.png', 416, 1579, 150, contact=(52, 7, 8),
          wall=[(110, 1300), (787, 1300), (787, yb - 2), (110, yb - 2)], shift=(14, 5))
    hang(im, 'ed-edd-eddy-poster.png', 128, 1318, 188)
    return im


def waivers(im):
    im = longer_shelf(im, 50, col=(346, 350), rows=(1084, 1157),
                      end=[(350, 1085), (394, 1085), (394, 1130), (366, 1156), (350, 1156)],
                      old_shadow=[(388, 1090), (394, 1088), (418, 1135), (418, 1192), (388, 1192)],
                      new_shadow=[(388, 1092), (441, 1090), (456.5, 1122), (456.5, 1189), (388, 1189)],
                      sample=(396, 410), dark=(1176, 1184), lit=(1194, 1200))
    place(im, 'hamburglar.png', 383, 1108, 128, contact=(34, 5, 5),
          wall=[(330, 980), (457, 980), (457, 1086), (330, 1086)], shift=(10, 4))
    return im


def trey(im):
    hang(im, 'captain-planet-poster.png', 400, 1502, 160)
    hang(im, 'cap-shield.png', 500, 638, 180)
    return im


def twood(im):
    place(im, 'catwoman.png', 222, 1779, 186, contact=(62, 8, 4),
          wall=[(125, 1552), (350, 1552), (350, 1722), (125, 1722)])       # stands on the stack of books
    return im


def potter(im):
    hang(im, 'powerpuff-poster.png', 452, 160, 113)
    hang(im, 'joker-mask.png', 574, 1504, 152)
    return im


def hudson(im):
    im = longer_shelf(im, 95, col=(604, 609), rows=(1348, 1446),
                      end=[(608, 1347), (618, 1347), (649, 1401), (649, 1446), (608, 1446)],
                      old_shadow=[(643, 1400), (650, 1405), (668, 1429), (679, 1446), (677, 1497), (643, 1497)],
                      new_shadow=[(643, 1407), (742, 1407), (761, 1431), (770, 1447), (768, 1495), (643, 1495)],
                      sample=(652, 662), dark=(1480, 1490), lit=(1499, 1506))
    place(im, 'loki.png', 660, 1396, 172, contact=(48, 6, 6),
          wall=[(560, 1150), (770, 1150), (770, 1347), (560, 1347)])
    return im


LOCKERS = {f.__name__: f for f in (shain, cody, galt, taylor, waivers, trey, twood, potter, hudson)}

if __name__ == '__main__':
    todo = sys.argv[1:] or list(LOCKERS)
    if any(s not in LOCKERS for s in todo):
        sys.exit(__doc__)
    for slug in todo:
        im = LOCKERS[slug](original(slug)).convert('RGB')
        im.save(os.path.join(ROOT, ART % slug), quality=92, method=6)
        print(slug, im.size)
