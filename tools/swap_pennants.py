#!/usr/bin/env python3
"""Swap the baked pennants in three Gemini locker pictures for the supplied pennant art.

    python3 tools/swap_pennants.py GN-site/img/trophy-case/lockers OUT_DIR

Shain: red wolf pennant -> NC State.  Cody: Braves.  T Wood: purple pirate -> ECU Pirates.
The old pennant is found by colour (it is saturated, cream or warm black; the wall is a cool grey),
painted out (wall rebuilt from clean rows and whole slats) and the new art is scaled to the old
footprint and set on top with a soft flat shadow. Coordinates are for the 518 px wide pictures.
"""
import os
import sys
from PIL import Image, ImageFilter
import numpy as np
from scipy import ndimage as ndi

BASE_W = 518
HERE = os.path.dirname(os.path.abspath(__file__))
DECOR = os.path.join(HERE, "..", "GN-site", "img", "trophy-case", "decor")
SRC = os.path.join(HERE, "..", "docs", "design-handoff", "pennants")

# slug: (search box x0,y0,x1,y1; art file; decor file; fit height instead of width)
JOBS = {
    "shain": dict(box=(88, 80, 400, 205), art="nc-state.png", decor="shain-nc-state-pennant.png", fit="w"),
    "cody": dict(box=(205, 84, 445, 200), art="braves.png", decor="cody-braves-pennant.png", fit="w"),
    "twood": dict(box=(140, 84, 405, 207), art="pirates.png", decor="twood-ecu-pennant.png", fit="h"),
}
WALL_ROW_ABOVE = 83      # clean wall row just under the frame
SLAT = 62.75


def old_mask(a, box):
    x0, y0, x1, y1 = box
    sub = a[y0:y1, x0:x1]
    r, g, b = sub[..., 0], sub[..., 1], sub[..., 2]
    mx, mn = sub.max(-1), sub.min(-1)
    sat = (mx - mn) / np.maximum(mx, 1)
    lum = 0.3 * r + 0.59 * g + 0.11 * b
    m = (sat > 0.28) | (lum > 188) | ((lum < 70) & (r >= b - 3))
    m = ndi.binary_closing(m, iterations=2)
    m = ndi.binary_fill_holes(m)
    lab, n = ndi.label(m)
    if n:
        sizes = ndi.sum(m, lab, range(1, n + 1))
        m = lab == (1 + int(np.argmax(sizes)))
    full = np.zeros(a.shape[:2], bool)
    full[y0:y1, x0:x1] = m
    return full


STEP_Y = 125            # the lighter back panel starts here ...
PANEL_X = (99, 443)     # ... between these columns
DARK_ROW = 87           # clean wall row above every pennant


def paint_out(a, m, k):
    """Rebuild the wall under mask m (base-scale float array a)."""
    H, W = m.shape
    pad = ndi.binary_dilation(m, iterations=5)
    sh = np.zeros_like(m)
    sh[4:, 4:] = m[:-4, :-4]                       # cast shadow, down and to the right
    pad |= ndi.binary_dilation(sh, iterations=3)
    dark = a[DARK_ROW].copy()                      # one wall row: flat colour plus the slat lines
    flat_d = np.array([103., 112., 119.])
    flat_p = np.array([139., 147., 153.])
    line = np.array([28., 32., 38.])
    t = np.clip((dark - line) / (flat_d - line), 0, 1.3)
    panel = line + t * (flat_p - line)
    out = a.copy()
    ys, xs = np.where(pad)
    for y, x in zip(ys, xs):
        in_panel = y >= STEP_Y and PANEL_X[0] <= x < PANEL_X[1]
        out[y, x] = panel[x] if in_panel else dark[x]
    return out, pad


def main(lockers, outdir, debug=None):
    os.makedirs(outdir, exist_ok=True)
    for slug, job in JOBS.items():
        im = Image.open(os.path.join(lockers, slug + ".webp")).convert("RGB")
        k = im.width / BASE_W
        W, H = im.size
        base = im.resize((BASE_W, round(H / k)), Image.LANCZOS)
        ab = np.array(base).astype(float)
        m = old_mask(ab, job["box"])
        ys, xs = np.where(m)
        bb = (int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1)
        print(slug, "old pennant bbox", bb)
        clean, pad = paint_out(ab, m, k)
        # feather the repaint at base scale, then blend on the full-size picture
        mk = Image.fromarray((pad * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(0.8)).resize((W, H), Image.LANCZOS)
        mk = np.array(mk).astype(float)[..., None] / 255
        cl_full = np.array(Image.fromarray(clean.astype("uint8")).resize((W, H), Image.BICUBIC)).astype(float)
        a = np.array(im).astype(float)
        canvas = Image.fromarray(np.clip(a * (1 - mk) + cl_full * mk, 0, 255).astype("uint8")).convert("RGBA")

        art = Image.open(os.path.join(SRC, job["art"])).convert("RGBA")
        art = art.crop(art.getbbox())
        ow, oh = bb[2] - bb[0], bb[3] - bb[1]
        sc = (ow / art.width) if job["fit"] == "w" else (oh / art.height)
        nw, nh = max(1, round(art.width * sc * k)), max(1, round(art.height * sc * k))
        art = art.resize((nw, nh), Image.LANCZOS)
        cx, cy = (bb[0] + bb[2]) / 2 * k, (bb[1] + bb[3]) / 2 * k
        pos = (round(cx - nw / 2), round(cy - nh / 2))
        shadow = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
        al = art.getchannel("A").point(lambda v: int(v * 0.30))
        sh = Image.new("RGBA", art.size, (20, 26, 34, 255)); sh.putalpha(al)
        shadow.alpha_composite(sh, (pos[0] + round(3 * k), pos[1] + round(4 * k)))
        shadow = shadow.filter(ImageFilter.GaussianBlur(1.2 * k))
        canvas.alpha_composite(shadow)
        canvas.alpha_composite(art, pos)
        canvas.convert("RGB").save(os.path.join(outdir, slug + ".webp"), quality=92, method=6)
        if debug:
            d = ab.copy(); d[m] = (255, 0, 255)
            Image.fromarray(d.astype("uint8")).crop((60, 70, 460, 230)).resize((1200, 480), Image.NEAREST).save(os.path.join(debug, slug + "-mask.png"))
            Image.fromarray(clean.astype("uint8")).crop((60, 70, 460, 230)).resize((1200, 480), Image.NEAREST).save(os.path.join(debug, slug + "-clean.png"))
            canvas.convert("RGB").crop((int(60 * k), int(70 * k), int(460 * k), int(230 * k))).resize((1200, 480), Image.LANCZOS).save(os.path.join(debug, slug + "-new.png"))

        # built cabinet sprite (decor png): same art, 720 px wide like the others
        dec = Image.open(os.path.join(SRC, job["art"])).convert("RGBA")
        dec = dec.crop(dec.getbbox())
        dec = dec.resize((720, round(720 * dec.height / dec.width)), Image.LANCZOS)
        dec.save(os.path.join(outdir, "decor-" + job["decor"]))


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else None)
