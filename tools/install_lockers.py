#!/usr/bin/env python3
"""Install finished locker pictures (one per manager) into the Trophy Room.

  python3 tools/install_lockers.py <folder> [--max-width 1400]

<folder> holds one image per manager named <slug>.png/.jpg/.webp (potter, trey, taylor, waivers, twood, shain, hudson, galt, ian, cody).
Each is cropped to the cabinet frame (the dark green backdrop is trimmed), saved as GN-site/img/trophy-case/lockers/<slug>.webp,
and its [width, height] is written into LOCKER_ART in GN-site/js/trophy-case.js. Slugs not in the folder are left as they are.
"""
import os, re, sys, glob
from collections import deque
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'GN-site/img/trophy-case/lockers')
JS = os.path.join(ROOT, 'GN-site/js/trophy-case.js')
SLUGS = ['potter', 'trey', 'taylor', 'waivers', 'twood', 'shain', 'hudson', 'galt', 'ian', 'cody']


def crop_frame(im):
    a = np.asarray(im.convert('RGB')).astype(int)
    k = max(8, min(a.shape[:2]) // 60)
    corners = np.concatenate([a[:k, :k].reshape(-1, 3), a[-k:, :k].reshape(-1, 3), a[:k, -k:].reshape(-1, 3), a[-k:, -k:].reshape(-1, 3)])
    bg = np.median(corners, axis=0)
    d = np.abs(a - bg).sum(axis=2) > 60
    # Make the backdrop the same dark green on every picture (some come out lighter): flood fill from the corners.
    near = np.abs(a - bg).sum(axis=2) < 45
    H, W = near.shape
    seen = np.zeros_like(near)
    q = deque([(0, 0), (0, W - 1), (H - 1, 0), (H - 1, W - 1)])
    for y, x in q: seen[y, x] = True
    while q:
        y, x = q.popleft()
        for ny, nx in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
            if 0 <= ny < H and 0 <= nx < W and not seen[ny, nx] and near[ny, nx]:
                seen[ny, nx] = True; q.append((ny, nx))
    a = a.copy(); a[seen] = (17, 41, 25)
    im = Image.fromarray(a.astype('uint8'))
    rows = np.where(d.mean(axis=1) > 0.03)[0]
    cols = np.where(d.mean(axis=0) > 0.03)[0]
    m = int(0.012 * im.width)
    box = (max(0, cols[0] - m), max(0, rows[0] - m), min(im.width, cols[-1] + m + 1), min(im.height, rows[-1] + m + 1))
    return im.convert('RGB').crop(box), bg


def main():
    args = [x for x in sys.argv[1:] if not x.startswith('--')]
    maxw = 1400
    if '--max-width' in sys.argv:
        maxw = int(sys.argv[sys.argv.index('--max-width') + 1]); args = [x for x in args if x != str(maxw)]
    if not args:
        print(__doc__); sys.exit(1)
    sizes = {}
    for slug in SLUGS:
        files = [f for f in glob.glob(os.path.join(args[0], slug + '.*')) if f.lower().endswith(('.png', '.jpg', '.jpeg', '.webp'))]
        if not files:
            continue
        c, bg = crop_frame(Image.open(files[0]))
        if c.width > maxw:
            c = c.resize((maxw, round(c.height * maxw / c.width)), Image.LANCZOS)
        c.save(os.path.join(OUT, slug + '.webp'), quality=90, method=6)
        sizes[slug] = [c.width, c.height]
        print('ok %-8s %dx%d  (backdrop %s)' % (slug, c.width, c.height, tuple(int(v) for v in bg)))
    if not sizes:
        print('no <slug>.png/jpg/webp files found'); sys.exit(1)
    js = open(JS).read()
    m = re.search(r'var LOCKER_ART = \{(.*?)\n  \};', js, re.S)
    cur = {k: [int(a), int(b)] for k, a, b in re.findall(r'(\w+): \[(\d+), (\d+)\]', m.group(1))}
    cur.update(sizes)
    body = ',\n    '.join('%s: [%d, %d]' % (k, v[0], v[1]) for k, v in cur.items())
    js = js[:m.start(1)] + '\n    ' + body + js[m.end(1):]
    open(JS, 'w').write(js)
    print('updated LOCKER_ART in js/trophy-case.js')


if __name__ == '__main__':
    main()
