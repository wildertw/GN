#!/usr/bin/env python3
"""Paint the December 2026 props into the finished locker pictures.

    python3 tools/add_locker_props.py            # all lockers below
    python3 tools/add_locker_props.py shain galt # only these

What goes in each locker is in its function below and listed in docs/trophy-case-editor.md.
Potter's DVD stack is part of the live TV widget, see tools/build_dvd_stack.py.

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
BASE = 'aebe7f1'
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


def place(im, name, cx, bottom, h, wall=None, shift=(13, 5), contact=None, w=None, turn=0):
    """Stand a prop at (cx, bottom), h tall. wall: polygon of bare wall that catches its cast shadow.
    contact: (half width, half height, dx) of the flat shadow on the surface it stands on. w: width, if not in proportion. turn: degrees counterclockwise."""
    k = im.width / W
    sp = sprite(name)
    if turn:
        sp = sp.rotate(turn, Image.BICUBIC, expand=True)
        sp = sp.crop(sp.getbbox())
    H = round(h * k)
    sp = sp.resize((round(w * k) if w else round(sp.width * H / sp.height), H), Image.LANCZOS)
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


def draw_shelf(im, yb, yf, face, front, back, free, top_at, face_at, side_at=None, drop=37, keep=None):
    """Draw a new shelf. yb/yf: back and front edge of its top; face: front thickness; front/back: x ends of those edges.
    free: the end that is not against a side wall. *_at: points of an existing shelf to take the colours from.
    keep: polygon of things already there that its shadow should not darken."""
    k = im.width / W
    a = np.array(im.convert('RGB'))
    px = lambda p: tuple(int(v) for v in np.median(a[round((p[1] - 2) * k):round((p[1] + 2) * k), round((p[0] - 3) * k):round((p[0] + 3) * k)].reshape(-1, 3), axis=0))
    top_c, face_c = px(top_at), px(face_at)
    side_c = px(side_at) if side_at else tuple(int(v * .82) for v in face_c)
    (xl, xr), (bl, br) = front, back
    bot = yf + face
    if free == 'left':
        shade = [(bl + 6, yf), (xr, yf), (xr, bot), (br, bot + drop), (xl + 34, bot + drop), (xl + 6, bot)]
        side = [(bl, yb), (xl, yf), (xl, bot), (bl, yb + face)]
    else:
        shade = [(xl, yf), (br, yb + 4), (br + 22, yb + 48), (br + 22, bot + drop), (bl, bot + drop), (xl, bot)]
        side = [(br, yb), (xr, yf), (xr, bot), (br, yb + face)]
    m = np.array(poly_mask(im.size, k, shade))
    if keep:
        m = np.minimum(m, 255 - np.array(poly_mask(im.size, k, keep)))
    tint(im, Image.fromarray(m), (28, 36, 48, 58))
    n = 4
    x0, x1 = min(xl, bl) - 8, max(xr, br) + 8
    ox, oy = round(x0 * k), round((yb - 8) * k)
    lay = Image.new('RGBA', (round((x1 - x0) * k) * n, round((bot - yb + 16) * k) * n), (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    P = lambda x, y: ((x * k - ox) * n, (y * k - oy) * n)
    faces = [([(bl, yb), (br, yb), (xr, yf), (xl, yf)], top_c), ([(xl, yf), (xr, yf), (xr, bot), (xl, bot)], face_c), (side, side_c)]
    lw = 4.2 * k * n
    for pts, c in faces:
        d.polygon([P(*p) for p in pts], fill=c + (255,))
    for pts, c in faces:
        q = [P(*p) for p in pts]
        d.line(q + [q[0]], fill=INK + (255,), width=round(lw))
        for x, y in q:
            d.ellipse([x - lw / 2, y - lw / 2, x + lw / 2, y + lw / 2], fill=INK + (255,))
    im.alpha_composite(lay.resize((lay.width // n, lay.height // n), Image.LANCZOS), (ox, oy))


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
    hang(im, 'pain-heals-poster.png', 129, 1501, 118)      # left of the live tube man, so he does not hide it
    place(im, 'flava-flav.png', 140, 1862, 118, contact=(52, 6, 5))
    place(im, 'american-dad.png', 794, 1870, 118, contact=(32, 5, 2))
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
    hang(im, 'spider-man-sticker.png', 399, 486, 118)
    place(im, 'bob.png', 404, 1396, 162, contact=(44, 6, 7), wall=[(330, 1215), (771, 1215), (771, 1352), (330, 1352)])
    hang(im, 'v-mask.png', 346, 1503, 142)      # above the live sawmill
    hang(im, 'caddy-suit.png', 513, 1450, 172)      # the site writes the champion's name and year on it (data/plates.json)
    return im


def taylor(im):
    k = im.width / W
    # shelf: free left end, right end against the side wall; deeper than the shelves above because it is seen from higher up
    yb, yf = 1532, 1588
    xl, xr, back_l, back_r = 452, 833, 427, 791
    draw_shelf(im, yb, yf, 27, front=(xl, xr), back=(back_l, back_r), free='left', top_at=(604, 967), face_at=(660, 991), side_at=(482, 980))
    # the ring's shadow on the shelf top follows its base
    sp, h = sprite('boxing-robots.png'), 236
    sil = sp.getchannel('A').resize((round(sp.width * h * k / sp.height), round(h * k)), Image.LANCZOS)
    m = Image.new('L', im.size, 0)
    m.paste(sil, (round(622 * k - sil.width / 2 + 13 * k), round((1584 - h - 4) * k)))
    top = poly_mask(im.size, k, [(back_l + 5, yb + 2), (back_r - 1, yb + 2), (xr - 6, yf - 2), (xl + 1, yf - 2)])
    tint(im, Image.fromarray(np.minimum(np.array(m), np.array(top))), (26, 17, 10, 90))
    place(im, 'boxing-robots.png', 622, 1584, h,
          wall=[(110, 1300), (787, 1300), (787, yb - 2), (110, yb - 2)], shift=(16, 6))
    place(im, 'juggernaut.png', 441, 1862, 164, contact=(56, 7, 6),
          wall=[(110, 1660), (787, 1660), (787, 1806), (110, 1806)], shift=(14, 5))
    hang(im, 'ed-edd-eddy-poster.png', 123, 1322, 145)
    hang(im, 'space-jam-poster.png', 276, 1322, 145)
    place(im, 'caterpillar.png', 646, 1764, 122, turn=22)      # crawling over the dumbbells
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
    hang(im, 'dx-sticker.png', 152, 1518, 212)      # above the live laptop
    place(im, 'hank.png', 777, 1134, 122, contact=(34, 5, 3))       # beside the bobblehead
    return im


def twood(im):
    # a pale scrap of the old bottle's base under the Crown Royal bag becomes part of the outline
    k = im.width / W
    x0, y0, x1, y1 = (round(v * k) for v in (334, 1484, 400, 1501))
    box = np.array(im.crop((x0, y0, x1, y1)))
    rgb = box[..., :3].astype(int)
    box[(rgb.min(2) > 95) & (rgb.max(2) - rgb.min(2) < 40)] = INK + (255,)
    im.paste(Image.fromarray(box), (x0, y0))
    place(im, 'catwoman.png', 222, 1779, 186, contact=(62, 8, 4),
          wall=[(125, 1552), (350, 1552), (350, 1722), (125, 1722)])       # stands on the stack of books
    place(im, 'r2d2.png', 422, 756, 136, wall=[(125, 604), (770, 604), (770, 750), (125, 750)])         # on top of the Urlacher frame
    place(im, 'home-alone-globe.png', 795, 1860, 118, contact=(38, 6, 4))
    return im


def potter(im):
    hang(im, 'powerpuff-poster.png', 452, 160, 113)
    hang(im, 'joker-mask.png', 585, 1499, 128)
    place(im, 'ronald.png', 300, 1594, 148, wall=[(125, 1445), (770, 1445), (770, 1600), (125, 1600)])       # waves over the live TV, which covers his legs
    place(im, 'stu-pickles.png', 786, 1861, 142, contact=(33, 5, 3))
    hang(im, 'snowman-sticker.png', 393, 556, 78)
    return im


def hudson(im):
    k = im.width / W
    S = lambda v: round(v * k)
    mask = lambda pts: np.array(poly_mask(im.size, k, pts)).astype(float)[..., None] / 255
    a = np.array(im.convert('RGB')).astype(float)
    out = a.copy()
    # the toilet shelf now runs to the side wall
    lit = np.median(a[S(1499):S(1506)], axis=0)
    ratio = np.median(a[S(1480):S(1490), S(652):S(662)], axis=(0, 1)) / np.median(a[S(1499):S(1506), S(652):S(662)], axis=(0, 1))
    m = mask([(643, 1400), (650, 1405), (668, 1429), (679, 1446), (677, 1497), (643, 1497)])
    out = out * (1 - m) + lit[None, :, :] * m
    m = mask([(643, 1440), (833, 1440), (833, 1448), (777, 1495), (643, 1495)])
    out = out * (1 - m + m * ratio)
    y0, y1 = S(1347), S(1446)
    strip = np.median(a[y0:y1, S(604):S(609)], axis=1)
    m = mask([(607, 1348), (776, 1348), (835, 1400), (835, 1445.5), (607, 1445.5)])[y0:y1]
    out[y0:y1] = out[y0:y1] * (1 - m) + strip[:, None, :] * m
    # clear the bottles off the floor: clean wall row above them, back edge and floor from the clean part on the right
    x0, x1 = S(166), S(506)
    clear = a.copy()
    clear[S(1600):S(1786), x0:x1] = np.median(a[S(1592):S(1598)], axis=0)[x0:x1]
    clear[S(1786):S(1862), x0:x1] = np.median(a[S(1786):S(1862), S(592):S(602)], axis=1)[:, None, :]
    m = np.zeros(a.shape[:2], 'uint8')
    m[S(1600):S(1862), x0:x1] = 255
    m = np.array(Image.fromarray(m).filter(ImageFilter.GaussianBlur(k))).astype(float)[..., None] / 255
    out = out * (1 - m) + clear * m
    im = Image.fromarray(np.clip(out, 0, 255).astype('uint8')).convert('RGBA')
    d = ImageDraw.Draw(im)
    d.line([(776 * k, 1351 * k), (834 * k, 1401 * k)], fill=INK + (255,), width=round(7 * k))
    # the same bottles, closer together, and the shopping cart
    for name, cx, h in (('rumple-minze-bottle', 119, 233), ('titos-bottle', 184, 222), ('bud-light-bottle', 246, 202), ('bud-light-bottle', 305, 202)):
        place(im, name + '.png', cx, 1849, h, contact=(38, 7, 7))
    place(im, 'shopping-cart.png', 423, 1858, 166, contact=(66, 7, 3))
    up = [(560, 1150), (770, 1150), (770, 1347), (560, 1347)]
    place(im, 'loki.png', 654, 1396, 172, contact=(48, 6, 6), wall=up)
    place(im, 'dennis.png', 757, 1397, 152, contact=(33, 5, 5), wall=up)
    place(im, 'green-notebook.png', 723, 1003, 42, w=134)       # lies on the stack of books
    return im


def patch(im, pts, src, blur=.8):
    """Cover the polygon with src, an RGB array the size of the picture."""
    m = poly_mask(im.size, im.width / W, pts).filter(ImageFilter.GaussianBlur(blur * im.width / W))
    im.paste(Image.fromarray(src.astype('uint8')), (0, 0), m)


def ian(im):
    # scraps of the old bottles that place_bottles.py left: a sliver and shadow beside the cans, the cut edge of the front can,
    # and an edge beside the tequila bottle
    k = im.width / W
    a = np.array(im.convert('RGB'))
    wall_row = np.median(a[round(1186 * k):round(1206 * k)], axis=0)
    patch(im, [(563, 1210), (627, 1210), (627, 1263), (622, 1270), (621, 1277), (594, 1277.5), (589, 1281), (586, 1287), (583, 1296), (582, 1301), (577, 1295), (570, 1289), (563, 1287)],
          np.repeat(wall_row[None], im.height, axis=0))
    patch(im, [(490.8, 1338), (497.2, 1338), (497.2, 1378), (490.8, 1378)], np.roll(a, -round(7.5 * k), axis=1), .3)
    ImageDraw.Draw(im).line([(x * k, y * k) for x, y in ((590, 1282), (587, 1287), (584, 1293), (583.2, 1300), (583.2, 1382))], fill=INK + (255,), width=round(3 * k), joint='curve')
    # a stray dark line left on the wall by the tunic clean-up: cover it with the wall just to its right
    k = im.width / W
    strip = im.crop((round(731 * k), round(880 * k), round(757 * k), round(1075 * k)))
    im.paste(strip, (round(702 * k), round(880 * k)), poly_mask(im.size, k, [(702, 880), (728, 880), (728, 1075), (702, 1075)])
             .filter(ImageFilter.GaussianBlur(2 * k)).crop((round(702 * k), round(880 * k), round(702 * k) + strip.width, round(880 * k) + strip.height)))
    colours = dict(top_at=(465, 1394), face_at=(450, 1420))
    draw_shelf(im, 1050, 1080, 22, front=(70, 408), back=(128, 428), free='right', drop=30, **colours,
               keep=[(222, 1128), (258, 1128), (288, 1106), (328, 1106), (356, 1128), (392, 1128), (392, 1200), (222, 1200)])
    wall = [(128, 957), (460, 957), (460, 1048), (128, 1048)]
    place(im, 'luke.png', 133, 1077, 118, contact=(38, 5, 4), wall=wall, shift=(10, 4))
    place(im, 'aquaman.png', 342, 1077, 118, contact=(52, 5, 4), wall=wall, shift=(10, 4))
    place(im, 'tater-tots.png', 228, 1077, 74, contact=(46, 5, 4), wall=wall, shift=(10, 4))
    place(im, 'oxiclean.png', 121, 1865, 84, contact=(44, 6, 5))      # on the floor, left of the fishing rods
    draw_shelf(im, 1064, 1096, 24, front=(684, 833), back=(664, 776), free='left', **colours)
    place(im, 'count.png', 737, 1094, 134, contact=(46, 5, 4), wall=[(664, 830), (772, 830), (772, 1062), (664, 1062)], shift=(10, 4))
    hang(im, 'grim-reaper.png', 618, 1456, 146)      # flies above the plants
    return im


LOCKERS = {f.__name__: f for f in (shain, cody, galt, taylor, waivers, trey, twood, potter, hudson, ian)}

if __name__ == '__main__':
    todo = sys.argv[1:] or list(LOCKERS)
    if any(s not in LOCKERS for s in todo):
        sys.exit(__doc__)
    for slug in todo:
        im = LOCKERS[slug](original(slug)).convert('RGB')
        im.save(os.path.join(ROOT, ART % slug), quality=92, method=6)
        print(slug, im.size)
