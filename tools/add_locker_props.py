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
from locker_cut import cut, profile, refill

ROOT = os.path.join(HERE, '..')
ART = 'GN-site/img/trophy-case/lockers/%s.webp'
PROPS = os.path.join(ROOT, 'GN-site', 'img', 'trophy-case', 'props')
DRAGON = os.path.join(ROOT, 'GN-site', 'img', 'trophy-case', 'awards', 'red-dragon.png')
BASE = 'aebe7f1'
W = 900
SS = 3
INK = (22, 15, 11)
WALL_SHADOW = (28, 36, 48, 62)


def original(slug):
    raw = subprocess.check_output(['git', '-C', ROOT, 'show', f'{BASE}:{ART % slug}'])
    return Image.open(io.BytesIO(raw)).convert('RGBA')


def sprite(name):
    if not isinstance(name, str):         # already a picture, e.g. from cut()
        return name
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
    return x / k, y / k, sp.width / k, sp.height / k


MOVED = []


def move(im, what, piece, *args, **kw):
    """place() for a trophy lifted with cut(): also notes where it came from and went, which `--boxes` prints for its plate."""
    to = place(im, piece, *args, **kw)
    MOVED.append((what, piece.info['at'] + (piece.width * W / im.width,), to[:3]))
    return to


DRAGONS = []


def dragon(im, year, cx, bottom, h, wall=None):
    """The last place trophy, h tall. cx: middle of its black base (the wing reaches further right than the base).
    Notes where its name plate is, in the 518 px units of plates.json, which `--boxes` prints."""
    sp = Image.open(DRAGON).convert('RGBA')
    f = h / sp.height
    base = 291 * f
    x, y, _, _ = place(im, sp, cx + sp.width * f / 2 - base / 2, bottom, h, wall=wall, shift=(10, 5), contact=(base * .48, 5, 3))
    l, t, w, hh = 111, 374, 157, 77             # the plate in the sprite; it rises 5 degrees to the right
    DRAGONS.append((year, [round(v * 518 / W, 1) for v in (x + l * f, y + t * f, w * f, hh * f)]))


def bare_corner(im, wall, rows, shelf, sample, edge, thin=5, fade=6, pieces=()):
    """Paint out whatever stands in the back right corner of a shelf. wall: polygon that becomes bare wall, each column in the
    shade it has in the clean rows (pieces: other clean spots, as for profile()). shelf: polygon that becomes bare shelf in the
    colour of the sample box (x0, x1, y0, y1), blended in over its first `fade` units on the left. edge: points of the dark line
    between the two; its first stretch, along the back, is `thin` wide."""
    k = im.width / W
    xs = [p[0] for p in wall]
    row = profile(im, [(min(xs) - 3, max(xs) + 3, *rows), *pieces])
    a = np.array(im.convert('RGB')).astype(float)
    x0, x1, y0, y1 = (round(v * k) for v in sample)
    top = np.median(a[y0:y1, x0:x1].reshape(-1, 3), axis=0)
    left = min(p[0] for p in shelf)
    ramp = np.clip((np.arange(im.width) / k - left) / fade, 0, 1)[None, :, None]
    patch(im, shelf, a * (1 - ramp) + top * ramp, .3)
    patch(im, wall, np.broadcast_to(row[None], a.shape), .3)
    for n, ((xa, ya), (xb, yb)) in enumerate(zip(edge, edge[1:])):
        t = (thin if n == 0 else 9) / 2 / np.hypot(xb - xa, yb - ya)
        dx, dy = (yb - ya) * t, (xb - xa) * t
        tint(im, poly_mask(im.size, k, [(xa + dx, ya - dy), (xb + dx, yb - dy), (xb - dx, yb + dy), (xa - dx, ya + dy)]), INK + (255,))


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
    # where the two painted toilets stood: bare wall and shelf, before Flava Flav's shadow falls on them
    refill(im, (1226, 1347), (236, 440), [(439, 445)], profile(im, [(230, 450, 1190, 1222)]))
    for y0, y1, x in ((1347, 1376, 451), (1376, 1384, 444), (1384, 1394, 438)):       # up to Kermit's hand
        refill(im, (y0, y1), (236, x), [(223, 236)])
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
    # Flava Flav and Stan Smith stand on the shelf; the first last place trophy and a beer trade places with them
    beer = cut(im, (655, 1186, 717, 1396), level=1351)
    behind = profile(im, [(128, 245, 1192, 1214), (640, 720, 1176, 1184)])
    refill(im, (1226, 1347), (133, 236), [(233, 237)], behind)
    refill(im, (1347, 1394), (131, 237), [(223, 236)])
    refill(im, (1188, 1347), (657, 717), [(650, 656), (714, 718)], behind)
    refill(im, (1347, 1394), (660, 717), [(223, 236)])
    refill(im, (1234, 1263), (717, 736), [(718, 734)], profile(im, [(717, 736, 1208, 1226)]), hold=(1208, 1226))
    row = [(128, 1180), (772, 1180), (772, 1347), (128, 1347)]
    place(im, 'flava-flav.png', 176, 1390, 150, contact=(60, 6, 5), wall=row)
    place(im, 'american-dad.png', 687, 1394, 150, contact=(32, 5, 2), wall=row)
    for n, cx in ((1, 290), (2, 385)):
        dragon(im, 'plate %d' % n, cx, 1391, 148, wall=[(236, 1180), (772, 1180), (772, 1347), (236, 1347)])
    dragon(im, 'plate 3', 126, 1862, 148)
    place(im, beer, 796, 1866, 178, contact=(24, 5, 3))
    place(im, 'gatorade.png', 344, 1858, 126, contact=(30, 6, 5))
    # the Riddler stands on top of the Newton frame
    place(im, 'riddler.png', 440, 739, 134, wall=[(130, 600), (560, 600), (560, 734), (130, 734)], shift=(10, 5))
    return im


def cody(im):
    place(im, 'banana-peel.png', 463, 1860, 90, contact=(44, 7, 5))
    # the live singing bass hangs above the shelf (ART_LIVE in js/trophy-case.js), so the Embers are in the bottom bay
    hang(im, 'embers-poster.png', 348, 1492, 215)
    hang(im, 'energy-sword.png', 644, 1462, 90, glow=(90, 190, 255, 150))
    # Hungry Hungry Hippos takes the place of the sunglasses, which lie on the parcel
    glasses = cut(im, (435, 1328, 564, 1394), level=1352)
    behind = profile(im, [(420, 566, 1290, 1322)])
    refill(im, (1328, 1347), (436, 565), [(424, 434)], behind)
    refill(im, (1347, 1394), (437, 565), [(434, 440), (546, 564), (644, 651)])
    place(im, 'hungry-hippos.png', 502, 1389, 128, contact=(56, 6, 4), wall=[(420, 1200), (566, 1200), (566, 1347), (420, 1347)])
    place(im, glasses, 584, 1748, 46)
    wall = [(566, 1222), (763, 1222), (763, 1398), (758, 1398), (717, 1351), (566, 1351)]
    bare_corner(im, wall, (1196, 1218), [(560, 1350), (717, 1350), (757, 1399), (560, 1399)], (648, 655, 1358, 1374), [(562, 1351), (717, 1351), (757, 1400)], fade=4)
    for n, cx in ((1, 610), (2, 696)):
        dragon(im, 'plate %d' % n, cx, 1392, 140, wall=wall)
    return im


def galt(im):
    # the live sawmill stands on the shelf (ART_LIVE in js/trophy-case.js) beside the star; Bob and the bottle are on the floor
    bottle = cut(im, (522, 1228, 584, 1398), level=1358)
    refill(im, (1230, 1354), (522, 584), [(480, 512)], profile(im, [(320, 771, 1216, 1226)]))
    refill(im, (1354, 1398), (506, 620), [(400, 490)])
    place(im, 'star.png', 710, 1396, 116, contact=(46, 6, 8),
          wall=[(560, 1215), (771, 1215), (771, 1352), (560, 1352)])
    place(im, 'bob.png', 392, 1860, 156, contact=(44, 6, 7))
    place(im, bottle, 492, 1856, 164, contact=(32, 6, 5))
    wall = [(724, 938), (831, 938), (831, 1125), (812, 1112), (788, 1102), (700, 1102), (700, 998), (724, 998)]
    bare_corner(im, wall, (912, 934), [(693, 1101), (788, 1101), (824, 1127.6), (693, 1127.6)], (694, 702, 1108, 1118), [(696, 1102), (788, 1102), (812, 1115), (828, 1127)])
    dragon(im, 2025, 762, 1123, 162, wall=wall)
    hang(im, 'needler.png', 492, 782, 214)
    hang(im, 'spider-man-sticker.png', 399, 486, 118)
    hang(im, 'v-mask.png', 346, 1503, 142)
    hang(im, 'caddy-suit.png', 513, 1450, 172)      # the site writes the champion's name and year on it (data/plates.json)
    return im


def taylor(im):
    """Lifts everything off his shelves and lays it out again, trophies, toys and gym gear mixed from top to bottom."""
    k = im.width / W
    champ = cut(im, (246, 172, 392, 402), base=394.5, bottom=399.5)
    crown = cut(im, (400, 276, 500, 402), base=394.5, bottom=399.5)
    football = cut(im, (610, 262, 700, 402), base=394.5, bottom=399.5)
    cup = cut(im, (488, 608, 590, 742), holes=[(500, 640), (572, 634), (574, 640), (570, 645)], level=728)
    bowflex = cut(im, (692, 628, 784, 742), dark=80, level=728)
    bobble = cut(im, (506, 792, 590, 970), level=946)
    cactus = cut(im, (606, 798, 702, 970), level=946)
    apple = cut(im, (708, 884, 782, 970), level=946)
    protein = cut(im, (126, 1038, 250, 1222), level=1188)
    tilapia = cut(im, (258, 1034, 404, 1224), level=1188)
    cans = [cut(im, (526, 1108, 586, 1220), level=1188), cut(im, (587, 1108, 646, 1220), level=1188)]
    dumbbells = cut(im, (500, 1720, 782, 1884), level=1807)
    sign = cut(im, (398, 146, 766, 248))

    # bare wall, shelf tops and floor
    dark = profile(im, [(111, 789, 126, 144)])
    light = profile(im, [(111, 440, 576, 602), (440, 590, 578, 602), (590, 700, 584, 602), (700, 789, 1660, 1700)])
    seam = np.median(np.array(im.convert('RGB')).astype(float)[round(584 * k):round(602 * k), round(752 * k):round(784 * k)], axis=(0, 1))
    x0, x1 = round(700 * k), round(789 * k)
    light[x0:x1] *= seam / np.median(light[x0:x1], axis=0)
    refill(im, (122, 188), (111, 788), [(386, 397)], dark)
    refill(im, (188, 270), (111, 788), [(386, 397)], light)
    refill(im, (270, 395.5), (111, 788), [(601, 609)], light)
    ImageDraw.Draw(im).rectangle([70 * k, 395.5 * k, 831 * k, 401 * k], fill=INK + (255,))        # back edge of the top shelf
    refill(im, (609, 727), (484, 788), [(464, 484)], light)
    refill(im, (727, 745), (498, 787), [(681, 690)])
    refill(im, (780, 814), (529, 788), [(597, 605)], light)
    refill(im, (814, 946), (506, 788), [(597, 605)], light)
    refill(im, (946, 971.5), (506, 787), [(596, 610)])
    shade = im.copy()
    refill(shade, (1003, 1045), (484, 545), [(545, 575)], light)              # the shadow under the shelf above, with its slanted end
    refill(im, (1003, 1045), (111, 545), [(412, 424)], light)
    im.paste(shade, (0, 0), poly_mask(im.size, k, [(488, 1003), (545, 1003), (545, 1041), (526, 1041)]))
    refill(im, (1045, 1187.5), (111, 512), [(412, 424)], light)
    refill(im, (1045, 1187.5), (512, 788), [(654, 663)], light)
    refill(im, (1187.5, 1228), (126, 787), [(406, 424), (506, 524), (648, 662)])
    refill(im, (1640, 1801), (500, 788), [(470, 495)], light)
    refill(im, (1801, 1882), (500, 789), [(440, 490)])

    wall_a = [(111, 122), (788, 122), (788, 395), (111, 395)]
    hang(im, sign, 402, 150, 354)
    on = lambda sp, h, f=.42: (sp.width * h / sp.height * f, 5, 5)
    move(im, 'champion 2012', champ, 186, 399, 222, wall=wall_a)
    move(im, 'regSeasonBest 2013', crown, 325, 399, 118, wall=wall_a)
    place(im, 'juggernaut.png', 451, 399, 150, wall=wall_a)
    move(im, 'pointsLeader 2013', football, 592, 399, 130, wall=wall_a)
    place(im, bowflex, 726, 399, 104, wall=wall_a)
    wall_b = [(480, 604), (788, 604), (788, 723), (480, 723)]
    move(im, 'runnerUp 2009', cup, 538, 740, 126, wall=wall_b, contact=on(cup, 126))
    place(im, 'caterpillar.png', 665, 742, 90, wall=wall_b, contact=(62, 5, 4))         # after the apple
    place(im, apple, 774, 741, 66, wall=wall_b, contact=on(apple, 66))
    wall_c = [(480, 772), (788, 772), (788, 940), (480, 940)]
    place(im, bobble, 540, 962, 170, wall=wall_c, contact=on(bobble, 170, .4))
    move(im, 'pointsLeader 2019', football, 646, 962, 130, wall=wall_c, contact=on(football, 130, .4))
    place(im, cactus, 744, 962, 158, wall=wall_c, contact=on(cactus, 158, .4))
    # main shelf: the live T-Rex (ART_LIVE in js/trophy-case.js) walks on its left part
    wall_d = [(111, 994), (788, 994), (788, 1183), (111, 1183)]
    place(im, 'evan-williams-bottle.png', 520, 1214, 198, wall=wall_d, contact=(28, 7, 6))
    move(im, 'runnerUp 2024', cup, 618, 1214, 132, wall=wall_d, contact=on(cup, 132))
    dragon(im, 2020, 735, 1214, 158, wall=wall_d)

    hang(im, 'ed-edd-eddy-poster.png', 123, 1322, 145)
    hang(im, 'space-jam-poster.png', 276, 1322, 145)
    # one more shelf
    draw_shelf(im, 1497, 1540, 26, front=(462, 833), back=(442, 789), free='left', top_at=(604, 952), face_at=(660, 991), side_at=(482, 980))
    wall_f = [(445, 1258), (788, 1258), (788, 1495), (445, 1495)]
    move(im, 'regSeasonBest 2019', crown, 508, 1533, 118, contact=on(crown, 118), wall=wall_f)
    place(im, protein, 601, 1533, 138, contact=on(protein, 138), wall=wall_f)
    place(im, dumbbells, 733, 1535, 100, contact=(88, 8, 5), wall=wall_f)
    # floor: the live boxing robots (ART_LIVE in js/trophy-case.js) stand on the right half
    wall_g = [(111, 1570), (787, 1570), (787, 1801), (111, 1801)]
    move(im, 'champion 2019', champ, 176, 1862, 208, wall=wall_g, contact=on(champ, 208))
    place(im, tilapia, 306, 1860, 164, wall=wall_g, contact=on(tilapia, 164))
    place(im, cans[0], 405, 1852, 98, wall=wall_g, contact=on(cans[0], 98))
    place(im, cans[1], 456, 1864, 98, wall=wall_g, contact=on(cans[1], 98))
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


CUP_HOLES = [(538, 1013), (627, 1013)]        # inside the handles of T Wood's left cup


def trey(im):
    hang(im, 'captain-planet-poster.png', 400, 1502, 160)
    hang(im, 'cap-shield.png', 500, 638, 180)
    hang(im, 'dx-sticker.png', 152, 1518, 212)
    wall = [(712, 1234), (831, 1234), (831, 1398), (776, 1354), (712, 1354)]
    bare_corner(im, wall, (1226, 1238), [(702, 1353), (776, 1353), (822, 1398), (702, 1398)], (703, 711, 1362, 1374), [(702, 1355.5), (776, 1355.5), (828, 1399)], thin=9, fade=3)
    dragon(im, 'plate', 754, 1395, 160, wall=wall)
    place(im, 'hank.png', 777, 1134, 122, contact=(34, 5, 3))       # beside the bobblehead
    # the live laptop stands on the shelf (ART_LIVE in js/trophy-case.js), the two cups on the floor; they overlap in the
    # picture, so both are drawn with the same cup from T Wood's
    cup = cut(original('twood'), (512, 978, 656, 1160), holes=CUP_HOLES, level=1135)
    behind = profile(im, [(84, 410, 1160, 1192)])
    refill(im, (1200, 1255), (86, 361), [(362, 400)], behind, hold=(1200, 1240))
    refill(im, (1255, 1348), (86, 352), [(362, 400)], behind, hold=(1200, 1240))
    refill(im, (1348, 1394), (119, 352), [(228, 240)])
    for year, cx in ((2019, 165), (2021, 302)):
        move(im, 'runnerUp %d' % year, cup, cx, 1856, 176, contact=(50, 7, 6), wall=[(125, 1640), (380, 1640), (380, 1792), (125, 1792)])
    return im


def twood(im):
    # a pale scrap of the old bottle's base under the Crown Royal bag becomes part of the outline
    k = im.width / W
    x0, y0, x1, y1 = (round(v * k) for v in (334, 1484, 400, 1501))
    box = np.array(im.crop((x0, y0, x1, y1)))
    rgb = box[..., :3].astype(int)
    box[(rgb.min(2) > 95) & (rgb.max(2) - rgb.min(2) < 40)] = INK + (255,)
    im.paste(Image.fromarray(box), (x0, y0))
    cup = cut(im, (512, 978, 656, 1160), holes=CUP_HOLES, level=1135)
    refill(im, (978, 1131), (512, 658), [(482, 498)], profile(im, [(480, 660, 952, 972)]))
    refill(im, (1131, 1159), (535, 645), [(646, 680)])
    behind = [(125, 1552), (350, 1552), (350, 1722), (125, 1722)]
    place(im, 'shake-weight.png', 205, 1775, 82, wall=behind)       # on the stack of books
    move(im, 'runnerUp 2010', cup, 214, 1701, 140, contact=(44, 5, 3), wall=behind)       # stands on the box
    place(im, 'catwoman.png', 588, 1155, 166, contact=(54, 7, 4), wall=[(480, 960), (770, 960), (770, 1131), (480, 1131)])
    place(im, 'r2d2.png', 422, 756, 136, wall=[(125, 604), (770, 604), (770, 750), (125, 750)])         # on top of the Urlacher frame
    place(im, 'home-alone-globe.png', 795, 1860, 118, contact=(38, 6, 4))
    wall = [(652, 1290), (831, 1290), (831, 1512), (776, 1463), (652, 1463)]
    bare_corner(im, wall, (1262, 1288), [(640, 1462), (776, 1462), (824, 1510), (640, 1510)], (640, 650, 1490, 1504), [(636, 1464), (776, 1464), (828, 1511)], fade=12,
                pieces=[(652, 672, 1408, 1424)])
    dragon(im, 'plate', 722, 1505, 198, wall=wall)
    return im


def potter(im):
    hang(im, 'powerpuff-poster.png', 452, 160, 113)
    hang(im, 'joker-mask.png', 585, 1499, 128)
    # Ronald stands on the small shelf and Stu Pickles on the big one; the earbuds and the last place trophy trade places with them
    buds = cut(im, (305, 974, 394, 1052), level=1031)
    refill(im, (974, 1024), (306, 398), [(402, 426)], profile(im, [(296, 428, 954, 968)]))
    refill(im, (1024, 1051), (306, 386), [(298, 305)])
    refill(im, (1024, 1037), (386, 392), [(298, 305)])
    place(im, 'ronald.png', 350, 1049, 142, contact=(34, 5, 4), wall=[(300, 950), (430, 950), (430, 1024), (300, 1024)])
    place(im, buds, 300, 1556, 70)       # on the live TV
    hang(im, 'snowman-sticker.png', 393, 556, 78)
    # a bourbon bottle where the second Four Loko can stood
    wall = profile(im, [(455, 773, 1194, 1206)])
    refill(im, (1206, 1352), (554, 772), [(462, 474)], wall)
    refill(im, (1352, 1395), (554, 774), [(456, 474)])
    place(im, 'makers-mark-bottle.png', 596, 1387, 190, contact=(34, 6, 6), wall=[(455, 1180), (772, 1180), (772, 1352), (455, 1352)])
    place(im, 'stu-pickles.png', 712, 1389, 172, contact=(40, 6, 4), wall=[(455, 1180), (772, 1180), (772, 1352), (455, 1352)])
    dragon(im, 2022, 785, 1862, 142)
    return im


def hudson(im):
    k = im.width / W
    behind = profile(im, [(262, 640, 1210, 1230)])
    S = lambda v: round(v * k)
    mask = lambda pts: np.array(poly_mask(im.size, k, pts)).astype(float)[..., None] / 255
    a = np.array(im.convert('RGB')).astype(float)
    out = a.copy()
    # the last place shelf now runs to the side wall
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
    # three dragons close together, with Captain Hook beside them
    refill(im, (1232, 1349), (312, 604), [(406, 414)], behind)
    refill(im, (1349, 1394), (312, 602), [(604, 630)])
    row = [(262, 1200), (770, 1200), (770, 1347), (262, 1347)]
    for year, cx in ((2018, 290), (2019, 377), (2021, 464)):
        dragon(im, year, cx, 1392, 140, wall=row)
    place(im, 'captain-hook.png', 558, 1397, 150, contact=(36, 5, 4), wall=row)
    # the same bottles, closer together, and the shopping cart with a Gatorade in it
    for name, cx, h in (('rumple-minze-bottle', 119, 233), ('titos-bottle', 184, 222), ('bud-light-bottle', 246, 202), ('bud-light-bottle', 305, 202)):
        place(im, name + '.png', cx, 1849, h, contact=(38, 7, 7))
    place(im, 'grape-gatorade.png', 424, 1770, 150)
    place(im, 'shopping-cart.png', 423, 1858, 166, contact=(66, 7, 3))
    up = [(560, 1150), (770, 1150), (770, 1347), (560, 1347)]
    # Loki stands beside the books, the picture frame takes his place on the shelf below
    frame = cut(im, (490, 944, 630, 1103), level=1074)
    refill(im, (946, 1068), (490, 634), [(462, 486)], profile(im, [(455, 640, 924, 943)]))
    refill(im, (1068, 1101), (493, 634), [(626, 633)])
    refill(im, (1070, 1089), (485, 494), [(626, 633)])
    place(im, 'loki.png', 560, 1104, 160, contact=(48, 6, 6), wall=[(455, 930), (634, 930), (634, 1068), (455, 1068)])
    place(im, frame, 662, 1395, 150, contact=(52, 6, 6), wall=up)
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
    corner = [(697, 1200), (831, 1200), (831, 1396), (776, 1352), (697, 1352)]
    bare_corner(im, corner, (1186, 1202), [(679, 1351), (776, 1351), (822, 1396), (679, 1396)], (682, 692, 1360, 1370), [(680, 1351.8), (776, 1351.8), (828, 1397)])
    dragon(im, 'plate', 745, 1391, 172, wall=corner)
    draw_shelf(im, 1064, 1096, 24, front=(684, 833), back=(664, 776), free='left', **colours)
    place(im, 'count.png', 737, 1094, 134, contact=(46, 5, 4), wall=[(664, 830), (772, 830), (772, 1062), (664, 1062)], shift=(10, 4))
    hang(im, 'grim-reaper.png', 618, 1456, 146)      # flies above the plants
    # the live fish tank stands on the top shelf (ART_LIVE in js/trophy-case.js), two trophies on the floor instead
    champ = cut(im, (237, 162, 350, 366), base=359.5, bottom=364.5)
    crown = cut(im, (355, 232, 446, 366), base=359.5, bottom=364.5)
    wall = profile(im, [(228, 545, 148, 162)])
    refill(im, (164, 234), (236, 456), [(455, 540)], wall)
    refill(im, (234, 360), (236, 456), [(455, 540)], wall, hold=(222, 234))
    floor = [(125, 1640), (770, 1640), (770, 1790), (125, 1790)]
    move(im, 'champion 2020', champ, 372, 1838, 194, contact=(54, 7, 6), wall=floor)
    move(im, 'regSeasonBest 2017', crown, 506, 1838, 124, contact=(38, 6, 5), wall=floor)
    return im


LOCKERS = {f.__name__: f for f in (shain, cody, galt, taylor, waivers, trey, twood, potter, hudson, ian)}

if __name__ == '__main__':
    todo = [s for s in sys.argv[1:] if s != '--boxes'] or list(LOCKERS)
    if any(s not in LOCKERS for s in todo):
        sys.exit(__doc__)
    for slug in todo:
        MOVED.clear()
        DRAGONS.clear()
        im = LOCKERS[slug](original(slug)).convert('RGB')
        im.save(os.path.join(ROOT, ART % slug), quality=92, method=6)
        print(slug, im.size)
        if '--boxes' in sys.argv:         # trophy, where it stood (x, y, width) and where it stands now
            for what, was, now in MOVED:
                print(' ', what, [round(v, 1) for v in was], [round(v, 1) for v in now])
            for year, box in DRAGONS:         # box for plates.json and SPEC in build_plates.py
                print('  lastPlace', year, box)
