#!/usr/bin/env python3
"""Install the supplied bottle and can sprites (Gemini, label text removed) as the locker props.

    python3 tools/install_bottle_props.py DIR_WITH_THE_UNZIPPED_PNGS

Trims the transparent margin, shrinks to 960 px tall and writes GN-site/img/trophy-case/props/<name>.png.
The locker tools (hudson_cleanup, cody_cleanup, galt_cleanup) read those names.
"""
import os, sys
from PIL import Image

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'GN-site', 'img', 'trophy-case', 'props')
MAP = {
    'rumple_minze_no_text.png': 'rumple-minze-bottle.png',
    'titos_no_text.png': 'titos-bottle.png',
    'bud_light_no_text.png': 'bud-light-bottle.png',
    'makers_mark_no_text.png': 'makers-mark-bottle.png',
    'natural_light_no_text.png': 'natty-light-can.png',
    'jim_beam_no_text.png': 'bourbon-bottle.png',        # Galt's bourbon
    'evan_williams_no_text.png': 'evan-williams-bottle.png',   # Taylor
    'crown_royal_no_text.png': 'crown-royal-bottle.png',       # T Wood
    'miller_lite_no_text.png': 'miller-lite-can.png',          # Waivers
    'goose_ipa_no_text.png': 'goose-ipa-bottle.png',           # Shain
    'fireball_no_text.png': 'fireball-bottle.png',             # Shain
    'jose_cuervo_no_text.png': 'jose-cuervo-bottle.png',       # Ian
    'woodford_reserve_no_text.png': 'woodford-reserve-bottle.png',   # Ian
}

if __name__ == '__main__':
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    for src, dst in MAP.items():
        im = Image.open(os.path.join(sys.argv[1], src)).convert('RGBA')
        im = im.crop(im.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox())
        h = 960
        im = im.resize((round(im.width * h / im.height), h), Image.LANCZOS)
        im.save(os.path.join(OUT, dst))
        print(dst, im.size)
