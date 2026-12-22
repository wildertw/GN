#!/usr/bin/env python3
"""Swap the plain blank-label bottles and cans in the finished locker pictures for the supplied branded sprites.

    python3 tools/place_bottles.py [--src DIR] [slug ...]

Taylor Evan Williams, T Wood Crown Royal, Waivers Miller Lite cans, Shain Goose IPA + Fireball, Ian Jose Cuervo + Woodford Reserve.
The old painted bottle's wall is rebuilt first (tools/pennants_flags.erase_box), then the sprite from img/trophy-case/props/
is placed over it with a soft shadow. Boxes are (left, top, width) in pixels of the 518 px wide base picture; the sprite's height
follows its aspect. --src is where the pictures to edit are read from (default: the site's own, so run it once on a clean copy).
"""
import argparse, os
import numpy as np
from PIL import Image
from pennants_flags import erase_box, place, LOCKERS, BASE_W, ROOT

PROPS = os.path.join(ROOT, 'props')


def prop(name):
    return Image.open(os.path.join(PROPS, name)).convert('RGBA')


def at(name, cx, bottom, h):
    """Box for a sprite of height h standing with its feet at `bottom`, centred on cx."""
    sp = prop(name)
    w = h * sp.width / sp.height
    return sp, (cx - w / 2, bottom - h, w)


# slug -> (erase polygons, ref_y, [sprites: (file, cx, bottom, height)])
JOBS = {
    'taylor': ([[(243, 582), (301, 582), (301, 683), (243, 683)]], None,
               [('evan-williams-bottle.png', 267.5, 701, 115)]),
    'twood': ([[(181, 722), (276, 722), (276, 840), (181, 840)]], 715,
              [('crown-royal-bottle.png', 225, 862, 124)]),
    'waivers': ([[(397, 718), (445, 718), (445, 776), (397, 776)]], 710,
                [('miller-lite-can.png', 414, 795, 72), ('miller-lite-can.png', 443.5, 803, 74)]),
    'shain': ([[(378, 683), (446, 683), (446, 783), (378, 783)]], 676,
              [('goose-ipa-bottle.png', 395, 801, 116), ('fireball-bottle.png', 432, 801, 100)]),
    'ian': ([[(238, 640), (288, 640), (288, 776), (238, 776)], [(289, 672), (336, 672), (336, 776), (289, 776)]], 630,
            [('jose-cuervo-bottle.png', 262, 797, 150), ('woodford-reserve-bottle.png', 313, 798, 80)]),
}


def run(slug, src):
    im = Image.open(os.path.join(src, slug + '.webp')).convert('RGB')
    k = im.width / BASE_W
    a = np.array(im).astype(float)
    polys, ref_y, sprites = JOBS[slug]
    a, _ = erase_box(a, k, polys, ref_y, keep_brown=False)
    for name, cx, bottom, h in sprites:
        sp, box = at(name, cx, bottom, h)
        a, _ = place(a, k, sp, box)
    Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).save(os.path.join(LOCKERS, slug + '.webp'), quality=94, method=6)


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--src', default=LOCKERS)
    ap.add_argument('slugs', nargs='*', default=list(JOBS))
    o = ap.parse_args()
    for s in o.slugs:
        run(s, o.src)
        print('done', s)
