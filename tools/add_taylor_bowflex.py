#!/usr/bin/env python3
"""Stand the mini Bowflex machine on Taylor's small upper shelf, in the spot the T-Rex figurine left empty.

    python3 tools/add_taylor_bowflex.py GN-site/img/trophy-case/lockers/taylor.webp out.webp

Run it AFTER tools/remove_taylor_trex.py (it only adds the sprite, with a flat cast shadow). The sprite is
img/trophy-case/decor/taylor-mini-bowflex.png (the same art the built cabinet uses). Coordinates are for the
672 px wide picture and scale to a larger render.
"""
import os
import sys
from PIL import Image

BASE_W = 672
SPRITE = os.path.join(os.path.dirname(__file__), "..", "GN-site", "img", "trophy-case", "decor", "taylor-mini-bowflex.png")
AT = (553, 552, 68)     # centre x, bottom (feet sit on the shelf top) and width
SHADOW = (4, 2)


def main(src, dst):
    base = Image.open(src).convert("RGBA")
    k = base.width / BASE_W
    S = lambda v: int(round(v * k))
    sp = Image.open(SPRITE).convert("RGBA")
    sp = sp.crop(sp.getchannel("A").point(lambda v: 255 if v > 8 else 0).getbbox())
    w = S(AT[2])
    h = int(round(sp.height * w / sp.width))
    sp = sp.resize((w, h), Image.LANCZOS)
    x, y = S(AT[0]) - w // 2, S(AT[1]) - h
    sh = Image.new("RGBA", sp.size, (27, 18, 8, 0))
    sh.putalpha(sp.getchannel("A").point(lambda v: int(v * 0.3)))
    base.alpha_composite(sh, (x + S(SHADOW[0]), y + S(SHADOW[1])))
    base.alpha_composite(sp, (x, y))
    base.convert("RGB").save(dst, quality=92, method=6)


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(*sys.argv[1:])
