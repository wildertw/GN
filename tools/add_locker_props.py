#!/usr/bin/env python3
"""Paint the trophies, props and lights into the finished locker pictures and write their name plates to plates.json.

    python3 tools/add_locker_props.py            # all lockers below
    python3 tools/add_locker_props.py shain galt # only these

What goes in each locker is in its function below and listed in docs/trophy-case-editor.md. Trophies, medals and caddy bibs
come from tools/locker_kit.py, which draws each kind in one size everywhere and notes where its name plate is.
Potter's DVD stack is part of the live TV widget, see tools/build_dvd_stack.py.

Always starts from the pictures at commit BASE, so it can be re-run (new prop, moved prop) without compressing a picture
twice. If a locker is repainted some other way, move BASE to that commit and drop the edits it already contains.
Sprites are in GN-site/img/trophy-case/props/. Coordinates are for a picture 900 px wide and scale to any width.
"""
import io, json, multiprocessing, os, subprocess, sys, tempfile
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import swap_shain_hat
from locker_cut import cut, profile, refill
from locker_kit import PLATES, bare, bib, corner, lights, medal, trophy

ROOT = os.path.join(HERE, '..')
ART = 'GN-site/img/trophy-case/lockers/%s.webp'
PROPS = os.path.join(ROOT, 'GN-site', 'img', 'trophy-case', 'props')
DRAGON = os.path.join(ROOT, 'GN-site', 'img', 'trophy-case', 'awards', 'red-dragon.png')
DECOR = os.path.join(ROOT, 'GN-site', 'img', 'trophy-case', 'decor')
DECOR_ART = ('twood-ecu-pennant.png', 'trey-red-sox-pennant.png', 'waivers-panthers-pennant.png')
PLATES_JSON = os.path.join(ROOT, 'GN-site', 'data', 'plates.json')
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
    im = Image.open(os.path.join(DECOR if name in DECOR_ART else PROPS, name)).convert('RGBA')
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
    # clear the top shelf, the medals and the old caddy bib
    bare(im, [(108, 345), (232, 352), (420, 316), (560, 292), (560, 360), (662, 360), (662, 523.5), (108, 523.5)])
    refill(im, (523.5, 529), (108, 662), [(262, 268), (420, 424), (545, 552)])
    refill(im, (529, 594), (150, 400), [(545, 552)])
    bare(im, [(150, 594), (400, 594), (400, 732), (150, 732)], (594, 640))
    bare(im, [(550, 600), (815, 600), (815, 982), (550, 982)], (594, 640))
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
    # Flava Flav stands on the shelf; the beer and the Fireball bottle come off it
    behind = profile(im, [(128, 245, 1192, 1214), (640, 720, 1176, 1184)])
    refill(im, (1226, 1347), (133, 236), [(233, 237)], behind)
    refill(im, (1347, 1394), (131, 237), [(223, 236)])
    refill(im, (1188, 1347), (650, 717), [(645, 650), (714, 718)], behind)
    refill(im, (1347, 1366), (648, 717), [(223, 236)])
    refill(im, (1366, 1380), (656.5, 717), [(223, 236)])
    refill(im, (1380, 1394), (660, 717), [(223, 236)])
    refill(im, (1234, 1263), (717, 736), [(718, 734)], profile(im, [(717, 736, 1208, 1226)]), hold=(1208, 1226))
    corner(im, 1350, 1397, 717, (664, 712, 1366, 1386), 1196)
    lights(im, (150, 750, 573, 150), (560, 822, 1142, 120), (110, 470, 1437, 150), (634, 790, 1437, 150))
    top = [(70, 230), (672, 230), (672, 522), (70, 522)]
    trophy(im, 'runnerUp', 182, 526, top, None)
    place(im, 'fireball-bottle.png', 285, 526, 156, wall=top)
    trophy(im, 'lastPlace', 385, 526, top, None)
    place(im, 'american-dad.png', 516, 526, 140, wall=top)
    place(im, 'stretch-armstrong.png', 620, 526, 132, wall=top)
    medal(im, 'third', 205, 573, 'red')
    medal(im, 'weeklyHigh', 330, 573, 'green')
    bib(im, 2024, 571, 618)
    trophy(im, 'pointsLeader', 582, 1103, [(540, 967), (612, 967), (612, 1078), (540, 1078)])
    row = [(128, 1180), (772, 1180), (772, 1347), (128, 1347)]
    place(im, 'flava-flav.png', 176, 1390, 150, contact=(60, 6, 5), wall=row)
    trophy(im, 'lastPlace', 297, 1391, row)
    trophy(im, 'regSeasonBest', 398, 1391, row)
    trophy(im, 'runnerUp', 724, 1391, row)
    trophy(im, 'lastPlace', 126, 1862)
    place(im, 'gatorade.png', 344, 1858, 126, contact=(30, 6, 5))
    place(im, 'goose-ipa-bottle.png', 560, 1858, 46, turn=84, contact=(78, 5, 4))      # knocked over on the putting green
    # the Riddler stands on top of the Newton frame
    place(im, 'riddler.png', 440, 739, 134, wall=[(130, 600), (560, 600), (560, 734), (130, 734)], shift=(10, 5))
    return im


def cody(im):
    # clear the top shelf, the medal, the old caddy bib, and the bottle and cans on the floor
    bare(im, [(100, 190), (366, 190), (366, 352), (425, 354), (640, 300), (762, 266), (815, 266), (815, 464.5), (100, 464.5)], (140, 218))
    refill(im, (464.5, 469), (100, 815), [(385, 395), (600, 612)])
    refill(im, (498, 531), (408, 494), [(500, 600)])
    bare(im, [(408, 531), (494, 531), (494, 640), (408, 640)], (531, 583))
    bare(im, [(528, 596), (815, 596), (815, 1100), (528, 1100)])
    bare(im, [(243.5, 1680), (420, 1680), (420, 1789), (243.5, 1789)])
    refill(im, (1789, 1856), (244.5, 424), [(424, 500)])
    refill(im, (1828, 1856), (222, 424), [(424, 500)])
    # the sunglasses lie on the parcel
    glasses = cut(im, (435, 1328, 564, 1394), level=1352)
    behind = profile(im, [(420, 566, 1290, 1322)])
    refill(im, (1328, 1347), (436, 565), [(424, 434)], behind)
    refill(im, (1347, 1394), (437, 565), [(434, 440), (546, 564), (644, 651)])
    place(im, glasses, 584, 1748, 46)
    wall = [(566, 1222), (763, 1222), (763, 1398), (758, 1398), (717, 1351), (566, 1351)]
    bare_corner(im, wall, (1196, 1218), [(560, 1350), (717, 1350), (757, 1399), (560, 1399)], (648, 655, 1358, 1374), [(562, 1351), (717, 1351), (757, 1400)], fade=4)
    bare(im, [(424, 1332), (575, 1332), (575, 1350), (424, 1350)])
    k = im.width / W
    ImageDraw.Draw(im).line([(414 * k, 1351 * k), (717 * k, 1351 * k)], fill=INK + (255,), width=round(5 * k))
    # one more shelf, under the bib
    draw_shelf(im, 1066, 1098, 24, front=(560, 833), back=(540, 776), free='left', top_at=(600, 1375), face_at=(400, 1420),
               keep=[(803, 1120), (831, 1120), (822, 1200), (795, 1200)], drop=30)
    lights(im, (140, 760, 507, 150), (590, 785, 1124, 90), (215, 730, 1433, 150))
    # the live sky car (ART_LIVE in js/trophy-case.js) hangs under the left half of the top shelf
    top = [(70, 230), (830, 230), (830, 463), (70, 463)]
    trophy(im, 'champion', 172, 467, top, None)
    trophy(im, 'regSeasonBest', 300, 467, top, None)
    place(im, 'hungry-hippos.png', 428, 467, 106, wall=top)
    trophy(im, 'pointsLeader', 545, 467, top, None)
    place(im, 'makers-mark-bottle.png', 644, 467, 164, wall=top)
    place(im, 'natty-light-can.png', 738, 467, 84, wall=top)
    medal(im, 'weeklyHigh', 530, 507, 'purple')
    bib(im, 2023, 578, 604)
    up = [(545, 930), (772, 930), (772, 1064), (545, 1064)]
    trophy(im, 'pointsLeader', 622, 1095, up)
    trophy(im, 'lastPlace', 718, 1095, up)
    row = [(180, 1200), (763, 1200), (763, 1347), (180, 1347)]
    trophy(im, 'lastPlace', 494, 1392, row)
    trophy(im, 'pointsLeader', 594, 1392, row)
    trophy(im, 'champion', 692, 1392, row)
    trophy(im, 'regSeasonBest', 292, 1846, [(246, 1700), (400, 1700), (400, 1789), (246, 1789)])
    place(im, 'banana-peel.png', 463, 1860, 90, contact=(44, 7, 5))
    place(im, 'natty-light-can.png', 384, 1866, 46, turn=-84, contact=(42, 5, 3))       # knocked over
    # the live singing bass hangs above the shelf (ART_LIVE), so the Embers are in the bottom bay
    hang(im, 'embers-poster.png', 348, 1492, 215)
    hang(im, 'energy-sword.png', 644, 1462, 90, glow=(90, 190, 255, 150))
    return im


def galt(im):
    # the live sawmill stands on the shelf (ART_LIVE in js/trophy-case.js) beside the star; Bob and the bottle are on the floor
    bottle = cut(im, (522, 1228, 584, 1398), level=1358)
    refill(im, (1230, 1354), (522, 584), [(480, 512)], profile(im, [(320, 771, 1216, 1226)]))
    refill(im, (1354, 1398), (506, 620), [(400, 490)])
    place(im, 'star.png', 710, 1396, 116, contact=(46, 6, 8),
          wall=[(560, 1215), (771, 1215), (771, 1352), (560, 1352)])
    place(im, 'bob.png', 392, 1860, 156, contact=(44, 6, 7))
    place(im, bottle, 516, 1862, 50, turn=86, contact=(80, 6, 4))       # knocked over
    wall = [(724, 938), (831, 938), (831, 1125), (812, 1112), (788, 1102), (700, 1102), (700, 998), (724, 998)]
    bare_corner(im, wall, (912, 934), [(693, 1101), (788, 1101), (824, 1127.6), (693, 1127.6)], (694, 702, 1108, 1118), [(696, 1102), (788, 1102), (812, 1115), (828, 1127)])
    # the same three cups, crown and golden football, in the size they have everywhere
    bare(im, [(88, 170), (604, 170), (604, 360), (88, 360)], (140, 218))
    refill(im, (360, 368), (88, 604), [(415, 420), (520, 526)])
    refill(im, (398, 437), (176, 398), [(400, 500)])
    bare(im, [(176, 437), (398, 437), (398, 642), (176, 642)], (437, 480))
    lights(im, (140, 590, 413, 150), (530, 820, 1168, 110), (320, 800, 1438, 150))
    top = [(70, 160), (606, 160), (606, 360), (70, 360)]
    for cx in (145, 253, 361):
        trophy(im, 'runnerUp', cx, 364, top, None)
    trophy(im, 'regSeasonBest', 466, 364, top, None)
    trophy(im, 'pointsLeader', 558, 364, top, None)
    medal(im, 'third', 221, 413, 'red')
    medal(im, 'weeklyHigh', 347, 413, 'green')
    trophy(im, 'lastPlace', 762, 1123, wall)
    hang(im, 'needler.png', 492, 782, 214)
    hang(im, 'spider-man-sticker.png', 399, 486, 118)
    hang(im, 'v-mask.png', 346, 1503, 142)
    bib(im, 2025, 503, 1452)
    return im


def taylor(im):
    """Lifts everything off his shelves and lays it out again, trophies, toys and gym gear mixed from top to bottom."""
    k = im.width / W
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

    refill(im, (428, 452), (146, 664), [(666, 700)])
    refill(im, (452, 491), (146, 664), [(668, 694)], dark)
    refill(im, (491, 580), (146, 664), [(668, 694)], light)
    wall_a = [(111, 122), (788, 122), (788, 395), (111, 395)]
    draw_shelf(im, 1497, 1540, 26, front=(462, 833), back=(442, 789), free='left', top_at=(604, 952), face_at=(660, 991), side_at=(482, 980))
    lights(im, (150, 740, 434, 130), (500, 815, 775, 90), (500, 815, 1003, 100), (110, 790, 1258, 150), (480, 815, 1567, 110), ceiling=94)
    hang(im, sign, 402, 150, 354)
    on = lambda sp, h, f=.42: (sp.width * h / sp.height * f, 5, 5)
    trophy(im, 'champion', 186, 399, wall_a, None)
    trophy(im, 'regSeasonBest', 325, 399, wall_a, None)
    place(im, 'juggernaut.png', 451, 399, 150, wall=wall_a)
    trophy(im, 'pointsLeader', 592, 399, wall_a, None)
    place(im, bowflex, 726, 399, 104, wall=wall_a)
    for cx, ribbon in ((178, 'blue'), (255, 'green'), (332, 'red'), (409, 'purple'), (486, 'white')):
        medal(im, 'third', cx, 434, ribbon)
    medal(im, 'weeklyHigh', 622, 434, 'blue')
    wall_b = [(480, 604), (788, 604), (788, 723), (480, 723)]
    trophy(im, 'runnerUp', 536, 740, wall_b)
    place(im, 'caterpillar.png', 664, 742, 64, wall=wall_b, contact=(70, 4, 3))         # after the apple
    place(im, apple, 780, 741, 60, wall=wall_b, contact=on(apple, 66))
    wall_c = [(480, 772), (788, 772), (788, 940), (480, 940)]
    place(im, bobble, 540, 962, 170, wall=wall_c, contact=on(bobble, 170, .4))
    trophy(im, 'pointsLeader', 646, 962, wall_c)
    place(im, cactus, 744, 962, 158, wall=wall_c, contact=on(cactus, 158, .4))
    # main shelf: the live T-Rex (ART_LIVE in js/trophy-case.js) walks on its left part
    wall_d = [(111, 994), (788, 994), (788, 1183), (111, 1183)]
    place(im, 'evan-williams-bottle.png', 520, 1214, 186, wall=wall_d, contact=(28, 7, 6))
    trophy(im, 'runnerUp', 618, 1214, wall_d)
    trophy(im, 'lastPlace', 735, 1214, wall_d)

    hang(im, 'ed-edd-eddy-poster.png', 123, 1322, 145)
    hang(im, 'space-jam-poster.png', 276, 1322, 145)
    wall_f = [(445, 1258), (788, 1258), (788, 1495), (445, 1495)]
    trophy(im, 'regSeasonBest', 508, 1533, wall_f)
    place(im, protein, 601, 1533, 138, contact=on(protein, 138), wall=wall_f)
    place(im, dumbbells, 733, 1535, 100, contact=(88, 8, 5), wall=wall_f)
    # floor: the live boxing robots (ART_LIVE in js/trophy-case.js) stand on the right half
    wall_g = [(111, 1570), (787, 1570), (787, 1801), (111, 1801)]
    trophy(im, 'champion', 176, 1862, wall_g)
    place(im, tilapia, 306, 1860, 164, wall=wall_g, contact=on(tilapia, 164))
    place(im, cans[0], 405, 1852, 98, wall=wall_g, contact=on(cans[0], 98))
    place(im, cans[1], 440, 1872, 48, turn=88, contact=(46, 5, 3))       # knocked over
    return im


def waivers(im):
    im = longer_shelf(im, 50, col=(346, 350), rows=(1084, 1157),
                      end=[(350, 1085), (394, 1085), (394, 1130), (366, 1156), (350, 1156)],
                      old_shadow=[(388, 1090), (394, 1088), (418, 1135), (418, 1192), (388, 1192)],
                      new_shadow=[(388, 1092), (441, 1090), (456.5, 1122), (456.5, 1189), (388, 1189)],
                      sample=(396, 410), dark=(1176, 1184), lit=(1194, 1200))
    # clear the trophies, medals, cans and flag; the pennant they stood in front of is hung again
    flag = cut(im, (528, 1488, 792, 1668), dark=60)
    bare(im, [(127, 145), (772, 145), (772, 290), (700, 290), (686, 300), (640, 340), (600, 366), (572, 366), (572, 566.5), (100, 566.5), (100, 400), (127, 400)], (140, 218))
    refill(im, (566.5, 572), (100, 572), [(396, 408)])
    refill(im, (572, 636), (128, 440), [(450, 700)])
    bare(im, [(128, 636), (440, 636), (440, 742), (290, 742), (290, 736), (240, 736), (230, 746), (160, 746), (128, 740)], (636, 682))
    bare(im, [(130, 981), (346, 981), (346, 1086), (130, 1086)])
    refill(im, (1086, 1110), (130, 346), [(222, 246)])
    bare(im, [(100, 1212), (398, 1212), (398, 1348), (128, 1348), (100, 1348)])
    refill(im, (1348, 1397), (130, 398), [(584, 592)])
    corner(im, 1354, 1399, 688, (584, 592, 1364, 1392), 1246)
    bare(im, [(526, 1484), (829, 1484), (829, 1680), (526, 1680)], (1440, 1495))
    draw_shelf(im, 1672, 1700, 20, front=(596, 833), back=(580, 776), free='left', top_at=(588, 1380), face_at=(500, 1425), drop=22,
               keep=[(536, 1728), (800, 1728), (800, 1880), (536, 1880)])
    lights(im, (150, 760, 616, 150), (90, 380, 1158, 110), (110, 790, 1441, 150), (612, 820, 1722, 80))
    hang(im, 'waivers-panthers-pennant.png', 205, 149, 531.6)
    # the live Iron Man helmet (ART_LIVE in js/trophy-case.js) stands between the wooden football and the samurai helmet
    top = [(70, 230), (572, 230), (572, 566), (70, 566)]
    for cx in (133, 227, 321):
        trophy(im, 'regSeasonBest', cx, 571, top, None)
    trophy(im, 'champion', 426, 571, top, None)
    medal(im, 'third', 168, 612, 'blue')
    medal(im, 'third', 256, 612, 'green')
    medal(im, 'weeklyHigh', 396, 612, 'purple')
    up = [(127, 980), (457, 980), (457, 1086), (127, 1086)]
    trophy(im, 'pointsLeader', 176, 1106, up)
    trophy(im, 'pointsLeader', 281, 1106, up)
    place(im, 'hamburglar.png', 383, 1108, 128, contact=(34, 5, 5), wall=up, shift=(10, 4))
    row = [(127, 1200), (772, 1200), (772, 1350), (127, 1350)]
    for cx in (133, 241, 349):
        trophy(im, 'runnerUp', cx, 1390, row)
    place(im, 'miller-lite-can.png', 490, 1279, 50, turn=88, contact=(52, 4, 2))       # knocked over, on the books
    place(im, 'miller-lite-can.png', 740, 1392, 126, contact=(28, 6, 5), wall=row)
    hang(im, 'ice-cube-poster.png', 512, 1460, 98)
    hang(im, flag, 640, 1462, 142)
    ledge = [(585, 1550), (772, 1550), (772, 1670), (585, 1670)]
    place(im, 'big-bird.png', 654, 1696, 122, contact=(26, 4, 3), wall=ledge)
    place(im, 'madden-2021-case.png', 738, 1696, 104, contact=(36, 4, 4), wall=ledge)
    return im


CUP_HOLES = [(538, 1013), (627, 1013)]        # inside the handles of T Wood's left cup


def trey(im):
    # clear the top shelf, the medals and the golden footballs; the pennant is hung again behind the trophies
    bare(im, [(127, 146), (775, 146), (775, 370), (815, 370), (815, 510), (100, 510), (100, 240), (127, 240)], (140, 218))
    refill(im, (505, 517), (100, 815), [(256, 262)])
    refill(im, (552, 584), (138, 498), [(510, 670)])
    refill(im, (552, 584), (684, 766), [(510, 670)])
    bare(im, [(138, 584), (498, 584), (498, 728), (138, 728)], (584, 632))
    bare(im, [(684, 584), (768, 584), (768, 706), (684, 706)], (584, 632))
    bare(im, [(354, 1252), (503, 1252), (503, 1352), (354, 1352)])
    refill(im, (1352, 1395), (346, 503), [(228, 240)])
    lights(im, (150, 750, 561, 150), (530, 820, 1181, 100), (110, 790, 1442, 150))
    hang(im, 'trey-red-sox-pennant.png', 240, 160, 504)
    top = [(70, 230), (830, 230), (830, 510), (70, 510)]
    for cx in (175, 325):
        trophy(im, 'champion', cx, 514, top, None)
    for cx in (468, 565, 662, 759):
        trophy(im, 'regSeasonBest', cx, 514, top, None)
    for cx, ribbon in ((177, 'blue'), (269, 'green'), (361, 'red'), (453, 'purple')):
        medal(im, 'third', cx, 561, ribbon)
    medal(im, 'weeklyHigh', 724, 561, 'red')
    hang(im, 'captain-planet-poster.png', 400, 1502, 160)
    hang(im, 'cap-shield.png', 500, 638, 180)
    hang(im, 'dx-sticker.png', 152, 1518, 212)
    wall = [(712, 1234), (831, 1234), (831, 1398), (776, 1354), (712, 1354)]
    bare_corner(im, wall, (1226, 1238), [(702, 1353), (776, 1353), (822, 1398), (702, 1398)], (703, 711, 1362, 1374), [(702, 1355.5), (776, 1355.5), (828, 1399)], thin=9, fade=3)
    trophy(im, 'lastPlace', 754, 1395, wall)
    place(im, 'hank.png', 777, 1134, 122, contact=(34, 5, 3))       # beside the bobblehead
    # the live laptop stands on the shelf (ART_LIVE in js/trophy-case.js), the two cups on the floor
    behind = profile(im, [(84, 410, 1160, 1192)])
    refill(im, (1200, 1255), (86, 361), [(362, 400)], behind, hold=(1200, 1240))
    refill(im, (1255, 1348), (86, 352), [(362, 400)], behind, hold=(1200, 1240))
    refill(im, (1348, 1394), (119, 352), [(228, 240)])
    row = [(354, 1230), (503, 1230), (503, 1352), (354, 1352)]
    for cx in (393, 464):
        trophy(im, 'pointsLeader', cx, 1390, row)
    for cx in (165, 302):
        trophy(im, 'runnerUp', cx, 1856, [(125, 1640), (380, 1640), (380, 1792), (125, 1792)])
    return im


def twood(im):
    # a pale scrap of the old bottle's base under the Crown Royal bag becomes part of the outline
    k = im.width / W
    x0, y0, x1, y1 = (round(v * k) for v in (334, 1484, 400, 1501))
    box = np.array(im.crop((x0, y0, x1, y1)))
    rgb = box[..., :3].astype(int)
    box[(rgb.min(2) > 95) & (rgb.max(2) - rgb.min(2) < 40)] = INK + (255,)
    im.paste(Image.fromarray(box), (x0, y0))
    # clear the top shelf, the medals, both silver cups and the cans
    can = cut(im, (478, 1350, 556, 1502), level=1466)
    bare(im, [(127, 146), (690, 146), (690, 541.5), (98, 541.5), (98, 230), (127, 230)], (140, 218))
    refill(im, (541.5, 547), (98, 690), [(277, 290)])
    refill(im, (581, 606), (190, 380), [(450, 690)])
    bare(im, [(190, 606), (380, 606), (380, 748), (190, 748)], (606, 655))
    bare(im, [(512, 972), (662, 972), (662, 1131), (512, 1131)])
    refill(im, (1131, 1159), (535, 645), [(646, 680)])
    corner(im, 1133, 1164, 640, (560, 630, 1141, 1156), 972)
    wall = [(652, 1290), (831, 1290), (831, 1512), (776, 1463), (652, 1463)]
    bare_corner(im, wall, (1262, 1288), [(640, 1462), (776, 1462), (824, 1510), (640, 1510)], (640, 650, 1490, 1504), [(636, 1464), (776, 1464), (828, 1511)], fade=12,
                pieces=[(652, 672, 1408, 1424)])
    bare(im, [(478, 1340), (656, 1340), (656, 1463), (478, 1463)])
    refill(im, (1463, 1508), (479, 656), [(690, 750)])
    lights(im, (140, 760, 585, 150), (520, 820, 1200, 110), (110, 790, 1552, 130))
    hang(im, 'twood-ecu-pennant.png', 290, 167, 366)       # purple and gold, tools/make_locker_art.py
    top = [(70, 230), (694, 230), (694, 541), (70, 541)]
    trophy(im, 'champion', 172, 545, top, None)
    trophy(im, 'pointsLeader', 290, 545, top, None)
    trophy(im, 'runnerUp', 398, 545, top, None)
    place(im, can, 536, 545, 66, turn=90, wall=top)        # knocked over
    trophy(im, 'pointsLeader', 648, 545, top, None)
    medal(im, 'third', 222, 585, 'purple')
    medal(im, 'weeklyHigh', 337, 585, 'blue')
    place(im, 'r2d2.png', 422, 756, 136, wall=[(125, 604), (770, 604), (770, 750), (125, 750)])         # on top of the Urlacher frame
    up = [(480, 960), (772, 960), (772, 1131), (480, 1131)]
    place(im, 'catwoman.png', 588, 1155, 166, contact=(54, 7, 4), wall=up)
    trophy(im, 'regSeasonBest', 727, 1156, up)
    row = [(478, 1290), (772, 1290), (772, 1463), (478, 1463)]
    trophy(im, 'pointsLeader', 520, 1501, row)
    place(im, can, 610, 1500, 130, contact=(32, 6, 5), wall=row)
    trophy(im, 'lastPlace', 716, 1503, row)
    behind = [(125, 1552), (350, 1552), (350, 1722), (125, 1722)]
    place(im, 'shake-weight.png', 205, 1775, 82, wall=behind)       # on the stack of books
    trophy(im, 'runnerUp', 214, 1701, behind)                       # stands on the box
    place(im, 'home-alone-globe.png', 795, 1860, 118, contact=(38, 6, 4))
    return im


def potter(im):
    k = im.width / W
    # clear both top shelves, the medals and the silver cup
    bare(im, [(98, 146), (424, 146), (424, 358), (98, 358)], (140, 218))
    refill(im, (358, 366), (98, 414), [(100, 101), (411, 413)])
    bare(im, [(462, 332), (578, 332), (580, 364), (600, 374), (661, 411), (742, 366), (746, 352), (815, 352), (815, 488.7), (462, 488.7)])
    refill(im, (488.7, 496), (462, 815), [(452, 460), (594, 600)])
    # the right half of the banner's tip, which a golden football covered
    d = ImageDraw.Draw(im)
    P = lambda *pts: [(x * k, y * k) for x, y in pts]
    px = np.array(im.convert('RGB'))
    pick = lambda x, y: tuple(int(v) for v in np.median(px[round((y - 2) * k):round((y + 2) * k), round((x - 2) * k):round((x + 2) * k)].reshape(-1, 3), axis=0)) + (255,)
    tip = im.copy()
    q = ImageDraw.Draw(tip)
    q.polygon(P((587.5, 359), (660.5, 405.5), (733.5, 359), (733.5, 335), (587.5, 335)), fill=pick(592, 335))
    q.polygon(P((597.7, 354), (660.5, 394), (724, 354), (724, 340), (597.7, 340)), fill=pick(612, 344))
    q.line(P((587.5, 345), (587.5, 359), (660.5, 405.5), (733.5, 359), (733.5, 345)), fill=INK + (255,), width=round(3.2 * k), joint='curve')
    im.paste(tip, (0, 0), poly_mask(im.size, k, [(633, 353), (707, 353), (707, 382), (661, 412), (633, 394)]))
    refill(im, (404, 436), (138, 390), [(393, 403)])
    bare(im, [(138, 436), (390, 436), (390, 488.7), (138, 488.7)], (436, 489))
    refill(im, (488.7, 560), (138, 390), [(400, 475)])
    bare(im, [(138, 560), (390, 560), (390, 661), (138, 661)], (560, 604))
    refill(im, (526, 560), (484, 574), [(580, 700)])
    bare(im, [(484, 560), (574, 560), (574, 708), (484, 708)], (560, 604))
    # behind the silver cup: the corner of the poster in the colours of its other side, then wall and shelf
    bare(im, [(92, 866), (160, 866), (160, 942), (236, 942), (236, 962), (212, 976), (208, 1025), (92, 1025)])
    a = np.array(im.convert('RGB')).astype(float)
    med = lambda x0, x1: np.median(a[round(861 * k):round(865 * k), round(x0 * k):round(x1 * k)], axis=(0, 1))
    edge, gold = med(165, 171), med(180, 205)
    f = np.clip((np.arange(im.height) / k - 865) / 34, 0, 1)[:, None]
    patch(im, [(162, 866), (232, 866), (232, 941), (162, 941)], np.broadcast_to(edge, a.shape), .2)
    patch(im, [(173.5, 865), (232, 865), (232, 902), (173.5, 902)], np.broadcast_to((gold * (1 - f) + edge * f)[:, None], a.shape), .2)
    im.paste((20, 18, 18, 255), (0, 0), poly_mask(im.size, k, [(234, 863), (216, 863), (214, 874), (213, 890), (216, 903), (224, 913), (236, 920)]))
    d.line(P((161.8, 860), (161.8, 942), (236, 942)), fill=INK + (255,), width=round(2.4 * k))
    refill(im, (1027, 1053), (122, 206), [(298, 305)])
    d.line(P((126, 1029), (210, 1029)), fill=INK + (255,), width=round(5 * k))
    bare(im, [(128, 1156), (440, 1156), (440, 1352), (128, 1352)])
    refill(im, (1352, 1396), (120, 440), [(456, 474)])
    lights(im, (110, 380, 415, 70), (150, 760, 537, 130), (90, 360, 1099, 90), (110, 790, 1438, 150))
    hang(im, 'powerpuff-poster.png', 452, 160, 113)
    hang(im, 'joker-mask.png', 585, 1499, 128)
    top = [(70, 160), (430, 160), (430, 358), (70, 358)]
    for cx in (136, 245, 354):
        trophy(im, 'champion', cx, 362, top, None)
    low = [(448, 330), (830, 330), (830, 489), (448, 489)]
    trophy(im, 'regSeasonBest', 520, 493, low, None)
    trophy(im, 'pointsLeader', 662, 493, low, None)
    trophy(im, 'pointsLeader', 758, 493, low, None)
    for cx, ribbon in ((172, 'blue'), (262, 'green'), (350, 'red')):
        medal(im, 'third', cx, 512, ribbon)
    medal(im, 'weeklyHigh', 530, 537, 'purple')
    trophy(im, 'runnerUp', 162, 1049, [(127, 900), (158, 900), (158, 1024), (127, 1024)])
    # Ronald stands on the small shelf and Stu Pickles on the big one
    buds = cut(im, (305, 974, 394, 1052), level=1031)
    refill(im, (974, 1024), (306, 398), [(402, 426)], profile(im, [(296, 428, 954, 968)]))
    refill(im, (1024, 1051), (306, 386), [(298, 305)])
    refill(im, (1024, 1037), (386, 392), [(298, 305)])
    place(im, 'ronald.png', 350, 1049, 142, contact=(34, 5, 4), wall=[(300, 950), (430, 950), (430, 1024), (300, 1024)])
    place(im, buds, 300, 1556, 70)       # on the live TV
    hang(im, 'snowman-sticker.png', 408, 566, 72)
    # a bourbon bottle where the second Four Loko can stood
    wall = profile(im, [(455, 773, 1194, 1206)])
    refill(im, (1206, 1352), (554, 772), [(462, 474)], wall)
    refill(im, (1352, 1395), (554, 774), [(456, 474)])
    row = [(127, 1180), (772, 1180), (772, 1352), (127, 1352)]
    trophy(im, 'champion', 190, 1388, row)
    trophy(im, 'champion', 350, 1388, row)
    place(im, 'makers-mark-bottle.png', 596, 1387, 180, contact=(34, 6, 6), wall=[(455, 1180), (772, 1180), (772, 1352), (455, 1352)])
    place(im, 'stu-pickles.png', 712, 1389, 172, contact=(40, 6, 4), wall=[(455, 1180), (772, 1180), (772, 1352), (455, 1352)])
    trophy(im, 'lastPlace', 783, 1862)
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
    # clear the top shelf and the medal
    bare(im, [(84, 308), (512, 308), (512, 352), (516, 420), (500, 470), (498, 583.5), (84, 583.5)])
    refill(im, (583.5, 590), (84, 498), [(420, 425)])
    refill(im, (625, 651), (246, 336), [(360, 700)])
    bare(im, [(246, 651), (336, 651), (336, 771), (246, 771)], (651, 695))
    refill(im, (1232, 1349), (312, 604), [(406, 414)], behind)
    refill(im, (1349, 1394), (312, 602), [(604, 630)])
    # the picture frame moves to the shelf below
    frame = cut(im, (490, 944, 630, 1103), level=1074)
    refill(im, (946, 1068), (490, 634), [(462, 486)], profile(im, [(455, 640, 924, 943)]))
    refill(im, (1068, 1101), (493, 634), [(626, 633)])
    refill(im, (1070, 1089), (485, 494), [(626, 633)])
    lights(im, (150, 760, 630, 140), (500, 820, 1142, 100), (110, 790, 1444, 150))
    top = [(70, 230), (506, 230), (506, 583), (70, 583)]
    trophy(im, 'runnerUp', 150, 587, top, None)
    place(im, 'titos-bottle.png', 254, 587, 184, wall=top)
    trophy(im, 'pointsLeader', 336, 587, top, None)
    trophy(im, 'lastPlace', 435, 587, top, None)
    medal(im, 'weeklyHigh', 291, 630, 'blue')
    up = [(455, 930), (634, 930), (634, 1068), (455, 1068)]
    trophy(im, 'lastPlace', 540, 1103, up)
    place(im, 'green-notebook.png', 723, 1003, 42, w=134)       # lies on the stack of books
    row = [(262, 1180), (770, 1180), (770, 1347), (262, 1347)]
    place(im, 'captain-hook.png', 296, 1394, 146, contact=(36, 5, 4), wall=row)
    trophy(im, 'runnerUp', 404, 1391, row)
    place(im, 'loki.png', 516, 1395, 154, contact=(48, 6, 6), wall=row)
    place(im, frame, 640, 1395, 146, contact=(52, 6, 6), wall=row)
    place(im, 'dennis.png', 750, 1397, 148, contact=(33, 5, 5), wall=row)
    # bottles and the shopping cart with a Gatorade in it; the live Rotor (ART_LIVE in js/trophy-case.js) fills the right half
    place(im, 'rumple-minze-bottle.png', 112, 1846, 214, contact=(36, 7, 7))
    place(im, 'bud-light-bottle.png', 178, 1840, 180, contact=(34, 7, 7))
    trophy(im, 'lastPlace', 276, 1838, [(170, 1640), (506, 1640), (506, 1786), (170, 1786)])
    place(im, 'bud-light-bottle.png', 154, 1872, 48, turn=86, contact=(80, 6, 4))       # knocked over
    place(im, 'grape-gatorade.png', 434, 1770, 150)
    place(im, 'shopping-cart.png', 433, 1858, 166, contact=(66, 7, 3))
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
    # clear the top shelf and the medal
    bare(im, [(105, 150), (800, 150), (800, 360.5), (105, 360.5)], (140, 218))
    refill(im, (360.5, 368.7), (105, 800), [(230, 236), (455, 460)])
    refill(im, (368.7, 437), (404, 516), [(230, 390), (530, 700)])
    bare(im, [(404, 437), (513, 437), (508, 526), (508, 556), (431, 556), (431, 536), (404, 536)], (437, 480))
    lights(im, (140, 760, 413, 150), (90, 380, 1104, 100), (700, 820, 1122, 90), (110, 790, 1437, 150))
    # the live Spartan (ART_LIVE in js/trophy-case.js) kicks the envoy off the right end of this shelf
    place(im, 'luke.png', 122, 1077, 118, contact=(38, 5, 4), wall=wall, shift=(10, 4))
    place(im, 'tater-tots.png', 200, 1077, 60, contact=(38, 5, 4), wall=wall, shift=(10, 4))
    place(im, 'aquaman.png', 330, 545, 102, wall=[(170, 440), (430, 440), (430, 538), (170, 538)], shift=(10, 4))       # on top of the Redick frame
    hang(im, 'ecu-sticker.png', 528, 1126, 136)
    place(im, 'oxiclean.png', 121, 1865, 84, contact=(44, 6, 5))      # on the floor, left of the fishing rods
    right = [(697, 1200), (831, 1200), (831, 1396), (776, 1352), (697, 1352)]
    bare_corner(im, right, (1186, 1202), [(679, 1351), (776, 1351), (822, 1396), (679, 1396)], (682, 692, 1360, 1370), [(680, 1351.8), (776, 1351.8), (828, 1397)])
    trophy(im, 'lastPlace', 745, 1391, right)
    draw_shelf(im, 1064, 1096, 24, front=(684, 833), back=(664, 776), free='left', **colours)
    place(im, 'count.png', 737, 1094, 134, contact=(46, 5, 4), wall=[(664, 830), (772, 830), (772, 1062), (664, 1062)], shift=(10, 4))
    hang(im, 'grim-reaper.png', 618, 1456, 146)      # flies above the plants
    # the live fish tank stands on the top shelf (ART_LIVE), one wooden football and one crown on the floor
    top = [(70, 160), (830, 160), (830, 360), (70, 360)]
    trophy(im, 'champion', 168, 364, top, None)
    trophy(im, 'regSeasonBest', 505, 364, top, None)
    trophy(im, 'champion', 610, 364, top, None)
    trophy(im, 'champion', 728, 364, top, None)
    medal(im, 'weeklyHigh', 462, 412, 'blue')
    floor = [(125, 1640), (770, 1640), (770, 1790), (125, 1790)]
    trophy(im, 'champion', 372, 1838, floor)
    trophy(im, 'regSeasonBest', 506, 1838, floor)
    return im


LOCKERS = {f.__name__: f for f in (shain, cody, galt, taylor, waivers, trey, twood, potter, hudson, ian)}

def paint(slug):
    PLATES.clear()
    im = LOCKERS[slug](original(slug)).convert('RGB')
    im.save(os.path.join(ROOT, ART % slug), quality=92, method=6)
    # reading order, shelf by shelf: the site gives the oldest season to the first plate of an award
    return slug, sorted(PLATES, key=lambda p: (p['t'] == 'caddy', round((p['b'][1] + p['b'][3]) / 60), p['b'][0]))


if __name__ == '__main__':
    todo = sys.argv[1:] or list(LOCKERS)
    if any(s not in LOCKERS for s in todo):
        sys.exit(__doc__)
    with open(PLATES_JSON) as f:
        plates = json.load(f)
    with multiprocessing.Pool(min(len(todo), os.cpu_count() or 1)) as pool:
        for slug, found in pool.imap_unordered(paint, todo):
            plates[slug] = found
            print(slug, len(found), 'plates')
    with open(PLATES_JSON, 'w') as f:
        json.dump(plates, f, indent=1, ensure_ascii=False)
