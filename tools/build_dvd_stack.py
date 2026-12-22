#!/usr/bin/env python3
"""Lay the Men in Black DVD on top of Potter's DVD stack (img/trophy-case/live/dvd-stack.webp, drawn by the live TV).

    python3 tools/build_dvd_stack.py

Starts from the five-DVD sprite in git (BASE). The new case is a copy of the top case (Joe Dirt), so it sits in the same
perspective, with the supplied art (props/mib-dvd.png) warped onto its cover and spine. The sprite grows HEAD px at the
top; STACK_BOX in js/trophy-live.js matches. The TV still plays five movies: Men in Black is only on the stack.
"""
import io, os, subprocess
import numpy as np
from PIL import Image, ImageDraw

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
STACK = 'GN-site/img/trophy-case/live/dvd-stack.webp'
ART = os.path.join(ROOT, 'GN-site', 'img', 'trophy-case', 'props', 'mib-dvd.png')
BASE = '8926486'
HEAD = 40                 # extra rows at the top of the sprite
SHIFT = (-5, -37)         # new case relative to the one under it (one case thickness up)
SS = 4
# Joe Dirt's case in the sprite: outline, cover and spine (corners: back-left, back-right, front-right, front-left)
CASE = [(49, 118), (50, 112), (160, 46), (170, 45), (466, 64), (472, 70), (472, 100), (460, 114), (400, 178), (393, 178), (60, 154), (51, 150)]
COVER = [(168, 54), (456, 72), (394, 139), (66, 117)]
SPINE = [(60, 118.5), (391, 141.5), (391, 174), (60, 151)]
# the same faces in the supplied picture
ART_COVER = [(92, 18), (422, 18), (489, 154), (22, 154)]
ART_SPINE = [(22, 157), (489, 157), (487, 183), (24, 183)]


def coeffs(dst, src):
    """Perspective coefficients for Image.transform (maps output corners dst to input corners src)."""
    A, b = [], []
    for (x, y), (u, v) in zip(dst, src):
        A += [[x, y, 1, 0, 0, 0, -u * x, -u * y], [0, 0, 0, x, y, 1, -v * x, -v * y]]
        b += [u, v]
    return np.linalg.solve(np.array(A, float), np.array(b, float))


def main():
    raw = subprocess.check_output(['git', '-C', ROOT, 'show', f'{BASE}:{STACK}'])
    old = Image.open(io.BytesIO(raw)).convert('RGBA')
    art = Image.open(ART).convert('RGBA')
    big = (old.width * SS, old.height * SS)
    up = lambda pts: [(x * SS, y * SS) for x, y in pts]
    case = old.resize(big, Image.LANCZOS)
    for dst, src in ((COVER, ART_COVER), (SPINE, ART_SPINE)):
        face = art.transform(big, Image.PERSPECTIVE, coeffs(up(dst), src), Image.BICUBIC)
        m = Image.new('L', big, 0)
        ImageDraw.Draw(m).polygon(up(dst), fill=255)
        case.paste(face.convert('RGB'), (0, 0), m)
    cut = Image.new('L', big, 0)
    ImageDraw.Draw(cut).polygon(up(CASE), fill=255)
    case.putalpha(Image.fromarray(np.minimum(np.array(cut), np.array(case.getchannel('A')))))
    case = case.resize(old.size, Image.LANCZOS)
    out = Image.new('RGBA', (old.width, old.height + HEAD), (0, 0, 0, 0))
    out.alpha_composite(old, (0, HEAD))
    lay = Image.new('RGBA', out.size, (0, 0, 0, 0))
    lay.paste(case, (SHIFT[0], HEAD + SHIFT[1]))
    out.alpha_composite(lay)
    out.save(os.path.join(ROOT, STACK), quality=92, method=6)
    print(STACK, out.size, out.getbbox())


if __name__ == '__main__':
    main()
