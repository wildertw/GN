#!/usr/bin/env python3
"""Paint the December 2026 props into the finished locker pictures.

    python3 tools/add_locker_props.py            # all lockers below
    python3 tools/add_locker_props.py shain galt # only these

Shain: Zoolander poster and Stretch Armstrong. Cody: banana peel. Galt: Mario Kart star. Taylor: boxing robots on a new
shelf. Waivers: the Hamburglar on his football shelf, which is made a little longer.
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
    return im


def cody(im):
    place(im, 'banana-peel.png', 463, 1860, 90, contact=(44, 7, 5))
    return im


def galt(im):
    place(im, 'star.png', 690, 1396, 122, contact=(48, 6, 8),
          wall=[(560, 1215), (771, 1215), (771, 1352), (560, 1352)])
    return im


def taylor(im):
    k = im.width / W
    # shelf: free left end, right end against the side wall; deeper than the shelves above because it is seen from higher up
    yb, yf, face = 1532, 1588, 27
    xl, xr, back_l, back_r = 452, 833, 427, 791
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
    sp, h = sprite('boxing-robots.png'), 236
    sil = sp.getchannel('A').resize((round(sp.width * h * k / sp.height), round(h * k)), Image.LANCZOS)
    m = Image.new('L', im.size, 0)
    m.paste(sil, (round(622 * k - sil.width / 2 + 13 * k), round((1584 - h - 4) * k)))
    top = poly_mask(im.size, k, [(back_l + 5, yb + 2), (back_r - 1, yb + 2), (xr - 6, yf - 2), (xl + 1, yf - 2)])
    tint(im, Image.fromarray(np.minimum(np.array(m), np.array(top))), (26, 17, 10, 90))
    place(im, 'boxing-robots.png', 622, 1584, h,
          wall=[(110, 1300), (787, 1300), (787, yb - 2), (110, yb - 2)], shift=(16, 6))
    return im


def waivers(im):
    k = im.width / W
    S = lambda v: round(v * k)
    a = np.array(im.convert('RGB')).astype(float)
    out = a.copy()
    d = 50                                          # how much longer the football shelf gets
    end = [(350, 1085), (394, 1085), (394, 1130), (366, 1156), (350, 1156)]          # right end of the shelf as painted
    # its shadow on the wall moves with it: dark wall = wall / shadow ratio measured where the painted shadow ends
    ratio = np.median(a[S(1176):S(1184), S(396):S(410)], axis=(0, 1)) / np.median(a[S(1194):S(1202), S(396):S(410)], axis=(0, 1))
    lit = np.median(a[S(1194):S(1200)], axis=0)                                      # clean wall row just below the shadow
    old_edge = np.array(poly_mask(im.size, k, [(388, 1090), (394, 1088), (418, 1135), (418, 1192), (388, 1192)])).astype(float)[..., None] / 255
    out = out * (1 - old_edge) + lit[None, :, :] * old_edge
    new_sh = np.array(poly_mask(im.size, k, [(388, 1092), (391 + d, 1090), (456.5, 1122), (456.5, 1189), (388, 1189)])).astype(float)[..., None] / 255
    out = out * (1 - new_sh + new_sh * ratio)
    y0, y1 = S(1084), S(1157)
    col = np.median(a[y0:y1, S(346):S(350)], axis=1)
    fill = np.array(poly_mask(im.size, k, [(349, 1085), (352 + d, 1085), (352 + d, 1156), (349, 1156)])).astype(float)[y0:y1, :, None] / 255
    out[y0:y1] = out[y0:y1] * (1 - fill) + col[:, None, :] * fill
    dx = S(d)
    m = np.array(poly_mask(im.size, k, end)).astype(float)[..., None] / 255
    m, src = np.roll(m, dx, axis=1), np.roll(a, dx, axis=1)
    out = out * (1 - m) + src * m
    im = Image.fromarray(np.clip(out, 0, 255).astype('uint8')).convert('RGBA')
    place(im, 'hamburglar.png', 383, 1108, 128, contact=(34, 5, 5),
          wall=[(330, 980), (457, 980), (457, 1086), (330, 1086)], shift=(10, 4))
    return im


LOCKERS = {f.__name__: f for f in (shain, cody, galt, taylor, waivers)}

if __name__ == '__main__':
    todo = sys.argv[1:] or list(LOCKERS)
    if any(s not in LOCKERS for s in todo):
        sys.exit(__doc__)
    for slug in todo:
        im = LOCKERS[slug](original(slug)).convert('RGB')
        im.save(os.path.join(ROOT, ART % slug), quality=92, method=6)
        print(slug, im.size)
