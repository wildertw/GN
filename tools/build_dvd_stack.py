#!/usr/bin/env python3
"""Lay Men in Black, Super Sweet 16 and Superbad on top of Potter's DVD stack (img/trophy-case/live/dvd-stack.webp, drawn by the live TV).

    python3 tools/build_dvd_stack.py

Starts from the five-DVD sprite in git (BASE). Each new case is a copy of the top case (Joe Dirt), so it sits in the same
perspective, with the supplied art (props/<name>-dvd.png) warped onto its cover and spine. The sprite grows HEAD px at the
top; STACK_BOX in js/trophy-live.js matches. The TV still plays five movies: the ones in NEW are only on the stack.
"""
import io, os, subprocess
import numpy as np
from PIL import Image, ImageDraw

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
STACK = 'GN-site/img/trophy-case/live/dvd-stack.webp'
ART = os.path.join(ROOT, 'GN-site', 'img', 'trophy-case', 'props')
BASE = '8926486'
HEAD = 114                # extra rows at the top of the sprite
THICK = 37                # one case up
SS = 4
# Joe Dirt's case in the sprite: outline, cover and spine (corners: back-left, back-right, front-right, front-left)
CASE = [(49, 118), (50, 112), (160, 46), (170, 45), (466, 64), (472, 70), (472, 100), (460, 114), (400, 178), (393, 178), (60, 154), (51, 150)]
COVER = [(168, 54), (456, 72), (394, 139), (66, 117)]
SPINE = [(60, 118.5), (391, 141.5), (391, 174), (60, 151)]
# bottom to top: art, sideways shift, and the same two faces in the supplied picture
NEW = [
    ('mib-dvd.png', -5, [(92, 18), (422, 18), (489, 154), (22, 154)], [(22, 157), (489, 157), (487, 183), (24, 183)]),
    ('sweet-16-dvd.png', 4, [(100, 17), (413, 17), (489, 132), (23, 132)], [(25, 135), (489, 135), (486, 165), (27, 165)]),
    ('superbad-dvd.png', -3, [(106, 19), (406, 19), (486, 157), (28, 157)], [(27, 161), (487, 161), (485, 198), (30, 198)]),
]


def coeffs(dst, src):
    """Perspective coefficients for Image.transform (maps output corners dst to input corners src)."""
    A, b = [], []
    for (x, y), (u, v) in zip(dst, src):
        A += [[x, y, 1, 0, 0, 0, -u * x, -u * y], [0, 0, 0, x, y, 1, -v * x, -v * y]]
        b += [u, v]
    return np.linalg.solve(np.array(A, float), np.array(b, float))


def make_case(old, name, art_cover, art_spine):
    art = Image.open(os.path.join(ART, name)).convert('RGBA')
    big = (old.width * SS, old.height * SS)
    up = lambda pts: [(x * SS, y * SS) for x, y in pts]
    case = old.resize(big, Image.LANCZOS)
    for dst, src in ((COVER, art_cover), (SPINE, art_spine)):
        face = art.transform(big, Image.PERSPECTIVE, coeffs(up(dst), src), Image.BICUBIC)
        m = Image.new('L', big, 0)
        ImageDraw.Draw(m).polygon(up(dst), fill=255)
        case.paste(face.convert('RGB'), (0, 0), m)
    cut = Image.new('L', big, 0)
    ImageDraw.Draw(cut).polygon(up(CASE), fill=255)
    case.putalpha(Image.fromarray(np.minimum(np.array(cut), np.array(case.getchannel('A')))))
    return case.resize(old.size, Image.LANCZOS)


def main():
    raw = subprocess.check_output(['git', '-C', ROOT, 'show', f'{BASE}:{STACK}'])
    old = Image.open(io.BytesIO(raw)).convert('RGBA')
    out = Image.new('RGBA', (old.width, old.height + HEAD), (0, 0, 0, 0))
    out.alpha_composite(old, (0, HEAD))
    for i, (name, dx, cover, spine) in enumerate(NEW):
        lay = Image.new('RGBA', out.size, (0, 0, 0, 0))
        lay.paste(make_case(old, name, cover, spine), (dx, HEAD - THICK * (i + 1)))
        out.alpha_composite(lay)
    out.save(os.path.join(ROOT, STACK), quality=92, method=6)
    print(STACK, out.size, out.getbbox())


if __name__ == '__main__':
    main()
