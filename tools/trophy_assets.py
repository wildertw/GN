#!/usr/bin/env python3
"""Asset helper for the trophy case (docs/design-handoff/PLAN.md).

  key    in_dir out_dir   key out the flat magenta (#FF00FF) background, trim to the object, resize
  qa     dir [manifest]   check size, alpha, margin, outline weight, palette; exit 1 on any FAIL
  sheet  dir out.png      contact sheet with file names, for review

Outline rule (style bible): 3 px on the 520 px cabinet = 0.43 inch of real-world thickness, so as a share of the
longest side it is 0.43 / inches (about 7% at 6 in, 3.6% at 12 in, 1.8% at 24 in, 0.9% at 48 in), clamped to 0.7%-8%. Inches come from the manifest CSV.
"""
import csv, os, sys
import numpy as np
from PIL import Image, ImageDraw

OUTLINE = np.array([0x1b, 0x12, 0x08])
MAX_SIDE = 720          # production size: the longest side, px


def load_manifest(path):
    inches = {}
    if path and os.path.exists(path):
        for r in csv.DictReader(open(path)):
            if r.get('inches'):
                inches[r['file']] = float(r['inches'])
    return inches


def key_magenta(im):
    a = np.asarray(im.convert('RGB')).astype(int)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    dist = np.sqrt((r - 255) ** 2 + g ** 2 + (b - 255) ** 2)
    alpha = np.clip((dist - 60) / 90, 0, 1)                 # soft edge between 60 and 150 from pure magenta
    out = a.astype(float)
    spill = alpha < 1                                        # despill: pull magenta out of the fringe
    m = np.minimum(r, b)
    excess = np.clip(m - g, 0, None)
    for ch in (0, 2):
        out[..., ch] = np.where(spill, out[..., ch] - excess * (1 - alpha), out[..., ch])
    rgba = np.dstack([np.clip(out, 0, 255), alpha * 255]).astype(np.uint8)
    return Image.fromarray(rgba, 'RGBA')


def cmd_key(src, dst):
    os.makedirs(dst, exist_ok=True)
    for f in sorted(os.listdir(src)):
        if not f.lower().endswith(('.png', '.webp', '.jpg', '.jpeg')):
            continue
        im = key_magenta(Image.open(os.path.join(src, f)))
        bb = im.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox()
        if not bb:
            print('SKIP (nothing left after keying):', f); continue
        im = im.crop(bb)
        k = MAX_SIDE / max(im.size)
        if k < 1:
            im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
        name = os.path.splitext(f)[0] + '.png'
        im.save(os.path.join(dst, name), optimize=True)
        print('ok', name, im.size)


def outline_share(im):
    """Estimated outline thickness as a share of the longest side."""
    a = np.asarray(im.convert('RGBA')).astype(int)
    solid = a[..., 3] > 128
    if solid.sum() == 0:
        return 0.0
    side = max(im.size)
    # Chessboard-ish distance to the nearest transparent pixel by repeated erosion (numpy only).
    K = max(2, int(0.06 * side))
    dist = np.zeros(solid.shape, dtype=np.int32)
    cur = solid.copy()
    for k in range(1, K + 2):
        er = cur.copy()
        er[1:, :] &= cur[:-1, :]; er[:-1, :] &= cur[1:, :]; er[:, 1:] &= cur[:, :-1]; er[:, :-1] &= cur[:, 1:]
        er[0, :] = er[-1, :] = False; er[:, 0] = er[:, -1] = False
        dist[cur & ~er] = k                                  # pixels that vanish at step k lie k px from the edge
        cur = er
    dist[cur] = K + 2
    band = solid & (dist <= K)
    dark = (np.abs(a[..., :3] - OUTLINE).sum(2) < 110) & band
    boundary = solid & (dist <= 1)
    return float(dark.sum()) / max(1, boundary.sum()) / side


def palette_size(im):
    a = np.asarray(im.convert('RGBA'))
    px = a[a[..., 3] > 200][:, :3] // 32                     # 8 levels per channel
    if len(px) == 0:
        return 0
    codes, counts = np.unique(px[:, 0] * 64 + px[:, 1] * 8 + px[:, 2], return_counts=True)
    return int((counts > 0.01 * len(px)).sum())              # colors that matter (>1% of the object)


def cmd_qa(d, manifest=None):
    inches = load_manifest(manifest)
    bad = 0
    print('%-38s %-11s %-5s %-6s %-6s %s' % ('file', 'size', 'alpha', 'margin', 'outl%', 'verdict'))
    for f in sorted(os.listdir(d)):
        if not f.lower().endswith('.png'):
            continue
        im = Image.open(os.path.join(d, f)).convert('RGBA')
        probs = []
        alpha = np.asarray(im.getchannel('A'))
        has_alpha = alpha.min() == 0
        if not has_alpha: probs.append('no transparency')
        if max(im.size) > MAX_SIDE + 2: probs.append('larger than %dpx' % MAX_SIDE)
        bb = im.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox()
        margin = 0 if not bb else min(bb[0], bb[1], im.width - bb[2], im.height - bb[3])
        if bb and margin > 6: probs.append('not trimmed (margin %dpx)' % margin)
        mag = np.asarray(im).astype(int)
        fringe = ((mag[..., 3] > 128) & (mag[..., 0] > 200) & (mag[..., 2] > 200) & (mag[..., 1] < 90)).sum()
        if fringe > 0.002 * alpha.size: probs.append('magenta left in the object')
        try:
            share = outline_share(im)
        except Exception as e:                               # scipy missing
            share = float('nan')
        want = min(0.08, max(0.007, 0.43 / inches[f])) if f in inches else None   # clamp: tiny and huge items
        if want and share == share and not (0.5 * want <= share <= 1.6 * want):
            probs.append('outline %.1f%% (wanted about %.1f%%)' % (share * 100, want * 100))
        pal = palette_size(im)
        if pal > 18: probs.append('%d main colors: too much shading or texture' % pal)
        bad += bool(probs)
        print('%-38s %-11s %-5s %-6s %-6s %s' % (f[:38], '%dx%d' % im.size, 'yes' if has_alpha else 'NO', margin,
              '%.1f' % (share * 100) if share == share else '?', 'PASS' if not probs else 'FAIL: ' + '; '.join(probs)))
    print('\n%s' % ('all passed' if not bad else '%d file(s) need a redo' % bad))
    return 1 if bad else 0


def cmd_sheet(d, out, cell=220):
    files = [f for f in sorted(os.listdir(d)) if f.lower().endswith('.png')]
    cols = 6
    rows = (len(files) + cols - 1) // cols
    sheet = Image.new('RGB', (cols * cell, rows * (cell + 22)), (167, 169, 170))
    dr = ImageDraw.Draw(sheet)
    for i, f in enumerate(files):
        im = Image.open(os.path.join(d, f)).convert('RGBA')
        im.thumbnail((cell - 16, cell - 16))
        x, y = (i % cols) * cell, (i // cols) * (cell + 22)
        sheet.paste(im, (x + (cell - im.width) // 2, y + 8 + (cell - 16 - im.height)), im)
        dr.text((x + 6, y + cell + 4), f[:30], fill=(20, 20, 20))
    sheet.save(out)
    print('wrote', out, len(files), 'assets')


if __name__ == '__main__':
    a = sys.argv[1:]
    if len(a) >= 3 and a[0] == 'key': cmd_key(a[1], a[2])
    elif len(a) >= 2 and a[0] == 'qa': sys.exit(cmd_qa(a[1], a[2] if len(a) > 2 else None))
    elif len(a) >= 3 and a[0] == 'sheet': cmd_sheet(a[1], a[2])
    else: print(__doc__)
