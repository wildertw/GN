"""Lift objects out of a finished locker picture and rebuild the wall and shelf behind them.

Used by add_locker_props.py when painted things have to move. Coordinates are for a picture 900 px wide.
"""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

W = 900


def cut(im, box, holes=(), dark=66, bottom=None, level=None, base=None):
    """The object inside box as a cut-out, with everything up to its dark outline removed.
    holes: points of wall seen through the object. dark: brightness of the outline. bottom: last row (object standing on a dark
    shelf edge). level: height of a dark shelf edge that runs behind the object; its stubs on both sides are cut off.
    base: row of the object's foot when it stands on a dark edge; the rows down to bottom become its lower outline."""
    k = im.width / W
    x0, y0, x1, y1 = (round(v * k) for v in box)
    c = im.convert('RGB').crop((x0, y0, x1, y1))
    lum = np.array(c).astype(int).max(2)
    open_ = Image.fromarray(((lum > dark) * 255).astype('uint8'))
    pad = Image.new('L', (c.width + 2, c.height + 2), 255)
    pad.paste(open_, (1, 1))
    ImageDraw.floodfill(pad, (0, 0), 128)
    pt = lambda p: (round(p[0] * k) - x0 + 1, round(p[1] * k) - y0 + 1)
    for h in holes:
        if pad.getpixel(pt(h)) == 255:
            ImageDraw.floodfill(pad, pt(h), 128)
    m = Image.fromarray(((np.array(pad)[1:-1, 1:-1] != 128) * 255).astype('uint8')).copy()
    # drop thin dark lines (wall slats, shadow edges) that touch the object, then specks
    core = m.filter(ImageFilter.MinFilter(5)).filter(ImageFilter.MaxFilter(9))
    m = Image.fromarray(np.minimum(np.array(m), np.array(core)))
    a = np.array(m)
    ends = lambda row: (lambda xs: (xs[0], xs[-1]))(np.nonzero(a[row])[0])
    if level:
        t, b = round((level - 10) * k) - y0, round((level + 9) * k) - y0
        (l0, r0), (l1, r1) = ends(t), ends(b)
        for y in range(t, b):
            f = (y - t) / (b - t)
            a[y, :max(0, round(l0 + (l1 - l0) * f))] = 0
            a[y, round(r0 + (r1 - r0) * f) + 1:] = 0
    if base:
        l, r = ends(round(base * k) - y0 - 1)
        a[round(base * k) - y0:, :l] = 0
        a[round(base * k) - y0:, r + 1:] = 0
    if bottom:
        a[round(bottom * k) - y0:] = 0
    m = Image.fromarray(a).copy()
    big = np.zeros((c.height, c.width), bool)
    a = m.copy()
    while True:                       # keep every piece larger than 1.5% of the box
        ys, xs = np.nonzero(np.array(a) == 255)
        if not len(ys):
            break
        ImageDraw.floodfill(a, (int(xs[0]), int(ys[0])), 100)
        piece = np.array(a) == 100
        if piece.sum() > .015 * piece.size:
            big |= piece
        a = Image.fromarray(np.where(piece, 0, np.array(a)).astype('uint8')).copy()
    alpha = Image.fromarray((big * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(.7))
    out = c.convert('RGBA')
    out.putalpha(alpha)
    at = alpha.getbbox()
    out = out.crop(at)
    out.info['at'] = ((x0 + at[0]) / k, (y0 + at[1]) / k)        # where it was, for moving its name plate along
    return out


def profile(im, pieces):
    """One clean row of wall, put together from clean spots: pieces = [(x0, x1, y0, y1), ...]."""
    k = im.width / W
    a = np.array(im.convert('RGB')).astype(float)
    out = np.zeros((im.width, 3))
    for x0, x1, y0, y1 in pieces:
        x0, x1, y0, y1 = (round(v * k) for v in (x0, x1, y0, y1))
        out[x0:x1] = np.median(a[y0:y1, x0:x1], axis=0)
    return out


def refill(im, rows, span, clean, prof=None, hold=None):
    """Repaint span = (x0, x1) of these rows as bare surface. Each row takes its shade from the clean columns (x ranges) of the
    same row; prof (a profile) adds the wall slats, without it the row is one colour (a shelf top or the floor).
    hold = (y0, y1): take one shade from these rows for all of them, where no column is clean all the way down."""
    k = im.width / W
    a = np.array(im.convert('RGB')).astype(float)
    y0, y1 = (round(v * k) for v in rows)
    x0, x1 = (round(v * k) for v in span)
    cols = np.concatenate([np.arange(round(l * k), round(r * k)) for l, r in clean])
    base = np.ones((im.width, 3)) if prof is None else np.maximum(prof, 1)
    ratio = np.median(a[y0:y1, cols] / base[cols], axis=1)
    if hold:
        ratio[:] = np.median(a[round(hold[0] * k):round(hold[1] * k), cols] / base[cols], axis=(0, 1))
    a[y0:y1, x0:x1] = base[None, x0:x1] * ratio[:, None]
    im.paste(Image.fromarray(np.clip(a, 0, 255).astype('uint8')))
