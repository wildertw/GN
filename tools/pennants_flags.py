#!/usr/bin/env python3
"""Swap the painted pennants for the supplied ones and hang the new flags on the locker pictures.

    python3 tools/pennants_flags.py            # edits GN-site/img/trophy-case/lockers/{trey,hudson,waivers,galt,ian}.webp in place
    python3 tools/pennants_flags.py --src DIR  # read the untouched pictures from DIR/<slug>.webp instead

Sprites are in GN-site/img/trophy-case/decor/ (red-sox, panthers, and the four flags). Coordinates are in pixels of the
518 px wide base picture and scale to any width (the pictures are 1560 px wide).

How an old pennant is removed: the wall in these lockers is flat vertical slats, so the wall behind a pennant is rebuilt by
repeating a clean wall row from just above it. Anything that is not wall-coloured inside the pennant's box (the cloth, ties,
drop shadow) is replaced; trophies standing in front are found by their brown colour and put back on top of the new sprite.
"""
import argparse, os
import numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'GN-site', 'img', 'trophy-case')
LOCKERS = os.path.join(ROOT, 'lockers')
DECOR = os.path.join(ROOT, 'decor')
BASE_W = 518


def sprite(name):
    return Image.open(os.path.join(DECOR, name)).convert('RGBA')


def blur_mask(m, r):
    return np.array(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))).astype(float) / 255


def dilate(m, n):
    im = Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(n * 2 + 1))
    return np.array(im) > 127


def is_brown(a):
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    return (r > g + 18) & (g > b + 25) & (r - b > 85) & (r > 110)  # trophy wood / gold, not cream or red cloth


def erode(m, n):
    im = Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(n * 2 + 1))
    return np.array(im) > 127


def smooth_field(a, known, sig):
    """Normalised convolution of the known wall pixels, widening the blur wherever the gap is too big for it."""
    from scipy.ndimage import gaussian_filter
    out = None
    done = np.zeros(known.shape, bool)
    for sg in (sig, sig * 3, sig * 9):
        w = gaussian_filter(known.astype(float), sg)
        f = np.stack([gaussian_filter(a[..., c] * known, sg) for c in range(3)], axis=2) / np.maximum(w, 1e-6)[..., None]
        ok = (w > 0.04) & ~done
        if out is None:
            out = np.zeros_like(f)
        out[ok] = f[ok]
        done |= ok
    out[~done] = f[~done]
    return out, done


def erase_box(a, k, box, ref_y, xcols=None, thr=22, keep_brown=True, hard=()):
    """Work on a crop around the box (the blurs are slow on a whole picture), then paste the result back."""
    polys = box if isinstance(box[0][0], (tuple, list)) else [box]
    pts = [p for poly in polys for p in poly]
    cx0 = max(0, int((min(p[0] for p in pts) - 70) * k)); cx1 = min(a.shape[1], int((max(p[0] for p in pts) + 40) * k))
    cy0 = max(0, int((min(p[1] for p in pts) - 60) * k)); cy1 = min(a.shape[0], int((max(p[1] for p in pts) + 70) * k))
    sh = lambda poly: [(p[0] - cx0 / k, p[1] - cy0 / k) for p in poly]
    sub, ksub = _erase_box(a[cy0:cy1, cx0:cx1], k, [sh(p) for p in polys], None if ref_y is None else ref_y - cy0 / k, thr, keep_brown, [])
    out = a.copy(); out[cy0:cy1, cx0:cx1] = sub
    keep = np.zeros(a.shape[:2], bool); keep[cy0:cy1, cx0:cx1] = ksub
    return out, keep


def _erase_box(a, k, box, ref_y, thr=22, keep_brown=True, hard=()):
    """Rebuild the wall inside the polygon(s) (lists of (x, y) base px).
    Seams between slats come from the clean wall row at ref_y, the slow light/dark shading from the wall around the box.
    Returns (new array, mask of the trophy pixels that must stay in front)."""
    polys = box
    pts = [p for poly in polys for p in poly]
    x0 = int(min(p[0] for p in pts) * k); y0 = int(min(p[1] for p in pts) * k)
    x1 = int(max(p[0] for p in pts) * k); y1 = int(max(p[1] for p in pts) * k)
    from scipy.ndimage import gaussian_filter1d
    if ref_y is None:                                                              # no clean wall row to copy the seams from
        seam = np.ones((a.shape[1], 3))
    else:
        ry = int(round(ref_y * k))
        row = a[ry - 1:ry + 2].mean(axis=0)
        seam = row / np.maximum(gaussian_filter1d(row, 8 * k / 3, axis=0), 1)      # slat seams as a ratio, per column
    from PIL import ImageDraw
    rim = Image.new('L', (a.shape[1], a.shape[0]), 0)
    for poly in polys:
        ImageDraw.Draw(rim).polygon([(px * k, py * k) for px, py in poly], fill=255)
    region = np.array(rim) > 127
    # smooth shading of the wall around the box
    lum = a.mean(axis=2)
    sat = a.max(axis=2) - a.min(axis=2)
    wallish = (sat < 30) & (lum > 85) & (lum < 175)
    wallish = erode(wallish, max(2, int(2 * k)))
    inner = np.zeros_like(region)
    inner[max(0, y0 - int(40 * k)):y1 + int(40 * k), max(0, x0 - int(30 * k)):x1 + int(30 * k)] = True
    known0 = wallish & inner
    # first guess of the wall, to tell cloth/ties/shadow from wall
    L0, w0 = smooth_field(a, known0 & ~dilate(region, 1), 14 * k / 3)
    wall0 = L0 * seam[None, :, :]
    diff = np.abs(a - wall0).max(axis=2)
    bad = (diff > thr) & region
    for (hx0, hy0, hx1, hy1) in hard:
        bad[int(hy0 * k):int(hy1 * k), int(hx0 * k):int(hx1 * k)] = True
    bad = dilate(bad, max(2, int(k)))
    bad &= region
    keep = np.zeros_like(bad)
    if keep_brown:
        br = is_brown(a) & region
        n = max(2, int(2 * k))
        keep = erode(dilate(br, n), n)                  # close the stitch gaps
        keep = dilate(keep, int(2.4 * k)) & (diff > 8) & region
    fill = bad & ~keep
    # final wall: shading from the known wall around the cleaned box
    known1 = known0 & ~dilate(bad | keep, int(1.5 * k))
    L1, w1 = smooth_field(a, known1, 18 * k / 3)
    wall = L1 * seam[None, :, :]
    m = blur_mask(fill.astype(float), 0.9 * k / 3)[..., None]
    m = np.where(region[..., None], m, 0)
    out = a * (1 - m) + wall * m
    return out, keep


def place(a, k, sp, box, shadow=(4, 5), sh_alpha=0.30, keep=None, orig=None):
    """Composite sprite resized to box=(left, top, width) in base px (height from aspect); soft drop shadow."""
    left, top, w = box
    W = int(round(w * k))
    H = int(round(W * sp.height / sp.width))
    s = sp.resize((W, H), Image.LANCZOS)
    x, y = int(round(left * k)), int(round(top * k))
    layer = Image.new('RGBA', (a.shape[1], a.shape[0]), (0, 0, 0, 0))
    al = np.zeros(a.shape[:2])
    sa = np.array(s)[..., 3].astype(float) / 255
    dx, dy = int(shadow[0] * k), int(shadow[1] * k)
    al[y + dy:y + dy + H, x + dx:x + dx + W] = sa
    al = blur_mask(al, 1.6 * k)
    out = a * (1 - sh_alpha * al[..., None]) + np.array([20, 24, 32]) * (sh_alpha * al[..., None])
    sar = np.zeros(a.shape[:2]); sar[y:y + H, x:x + W] = sa
    rgb = np.zeros(a.shape); rgb[y:y + H, x:x + W] = np.array(s)[..., :3]
    out = out * (1 - sar[..., None]) + rgb * sar[..., None]
    if keep is not None:                                # trophies stay in front
        kk = blur_mask(keep.astype(float), 0.6)[..., None]
        out = out * (1 - kk) + orig * kk
    return out, (x / k, y / k, W / k, H / k)


def run(slug, src):
    p = os.path.join(src, slug + '.webp')
    im = Image.open(p).convert('RGB')
    k = im.width / BASE_W
    a = np.array(im).astype(float)
    orig = a.copy()
    if slug == 'trey':
        a, keep = erase_box(a, k, [[(100, 92), (142, 84), (437, 156), (437, 166), (160, 224), (100, 224)]], 84)
        a, _ = place(a, k, sprite('trey-red-sox-pennant.png'), (138, 92, 290), keep=keep, orig=orig)
    elif slug == 'waivers':
        a, keep = erase_box(a, k, [[(74, 86), (124, 83), (437, 140), (437, 152), (310, 183), (252, 197), (124, 226), (74, 226)]], 84)
        a, _ = place(a, k, sprite('waivers-panthers-pennant.png'), (118, 86, 306), keep=keep, orig=orig)
        a, _ = place(a, k, sprite('waivers-colombia-flag.png'), (306, 860, 146))
    elif slug == 'hudson':
        a, keep = erase_box(a, k, [[(70, 90), (120, 87), (354, 124), (358, 136), (354, 144), (122, 216), (70, 216)],
                                  [(158, 194), (172, 189), (398, 138), (438, 140), (438, 246), (400, 243), (172, 203)]], 84, keep_brown=False)
        a, _ = place(a, k, sprite('hudson-red-sox-pennant.png'), (106, 94, 188), keep=keep, orig=orig)
        a, _ = place(a, k, sprite('hudson-north-carolina-flag.png'), (300, 124, 148), keep=keep, orig=orig)
    elif slug == 'galt':
        a, _ = place(a, k, sprite('galt-south-carolina-flag.png'), (304, 330, 142))
    elif slug == 'ian':
        a, _ = place(a, k, sprite('ian-cuba-flag.png'), (172, 862, 150))
    Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).save(os.path.join(LOCKERS, slug + '.webp'), quality=94, method=6)


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--src', default=LOCKERS)
    ap.add_argument('slugs', nargs='*', default=['trey', 'hudson', 'waivers', 'galt', 'ian'])
    o = ap.parse_args()
    for s in o.slugs:
        run(s, o.src)
        print('done', s)
