#!/usr/bin/env python3
"""Enlarge the ten Trophy Room locker pictures with Real-ESRGAN (anime model, 4x), then save them at a set width.

    python3 tools/upscale_lockers.py [--width 1560] [slug ...]

It enlarges the pictures that are on the site now, so every object painted out or added later
(tools/remove_*.py, swap_*.py, add_taylor_bowflex.py) comes along. Objects, counts and positions do not move.
Writes GN-site/img/trophy-case/lockers/<slug>.webp and updates LOCKER_ART in GN-site/js/trophy-case.js.
ART_LIVE boxes stay in the pixels of their `base` picture and scale on their own.

Needs the ncnn build of Real-ESRGAN, which ships its models in the wheel (Python 3.12 or older, CPU is fine, ~75 s a picture):
    python3.12 -m venv /tmp/esr && /tmp/esr/bin/pip install realesrgan-ncnn-py pillow
    (Debian/Ubuntu also need: apt-get install libomp5 libvulkan1)
    /tmp/esr/bin/python tools/upscale_lockers.py
Running it twice enlarges the already enlarged picture, so run it once per picture (or restore the small one from git first).
"""
import os, re, sys
from PIL import Image
import realesrgan_ncnn_py as r

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'GN-site/img/trophy-case/lockers')
JS = os.path.join(ROOT, 'GN-site/js/trophy-case.js')
SLUGS = ['potter', 'trey', 'taylor', 'waivers', 'twood', 'shain', 'hudson', 'galt', 'ian', 'cody']


def set_sizes(sizes):
    js = open(JS).read()
    m = re.search(r'var LOCKER_ART = \{(.*?)\n  \};', js, re.S)
    cur = {k: [int(a), int(b)] for k, a, b in re.findall(r'(\w+): \[(\d+), (\d+)\]', m.group(1))}
    cur.update(sizes)
    body = ',\n    '.join('%s: [%d, %d]' % (k, v[0], v[1]) for k, v in cur.items())
    open(JS, 'w').write(js[:m.start(1)] + '\n    ' + body + js[m.end(1):])


def main():
    args = sys.argv[1:]
    width = 1560
    if '--width' in args:
        i = args.index('--width'); width = int(args[i + 1]); del args[i:i + 2]
    slugs = args or SLUGS
    up = r.Realesrgan(gpuid=-1, model=3, tilesize=200)   # 3 = realesrgan-x4plus-anime
    sizes = {}
    for slug in slugs:
        path = os.path.join(OUT, slug + '.webp')
        src = Image.open(path).convert('RGB')
        if src.width >= width:
            print('skip %s (already %d px wide)' % (slug, src.width)); continue
        big = up.process_pil(src)
        if big.width != width:
            big = big.resize((width, round(big.height * width / big.width)), Image.LANCZOS)
        big.save(path, quality=90, method=6)
        sizes[slug] = [big.width, big.height]
        print('ok %-8s %dx%d -> %dx%d' % (slug, src.width, src.height, big.width, big.height), flush=True)
    if sizes:
        set_sizes(sizes)
        print('updated LOCKER_ART in js/trophy-case.js')


if __name__ == '__main__':
    main()
