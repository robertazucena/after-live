"""Print the After. Chapter 01 graphics onto every placeholder shirt.

The benchmark is the raw product render (redesign/assets/tee-*-front/back.webp):
the print layers are lifted from it at native resolution, so their tones,
proportions and spacing are the product's own, then warped onto each photo
relative to the shirt's neckline and chest width the same way they sit on the
render (front: canvas centre 0.48 chest-widths below the front neck seam,
0.488 chest-widths wide; back: 0.46 below the back collar, 0.506 wide).
Each layer is scaled down from the large render with area sampling and lit by
the photo's own fabric (soft shading + fold detail), so it never pixelates.
Existing third-party graphics are painted out first.

Writes greyscale masters to src-media/branded/<name>.png; build_photos.py
prefers them over the raw sources.  Usage: python3 dev/brand_photos.py
"""
import os, sys
import numpy as np, cv2
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
ASSETS = os.path.join(ROOT, 'redesign', 'assets')
SRC = os.path.join(ROOT, 'src-media')
OUT = os.path.join(SRC, 'branded')
os.makedirs(OUT, exist_ok=True)


def lum(path):
    a = np.asarray(Image.open(path).convert('RGB')).astype(np.float32)
    return a @ np.float32([.2126, .7152, .0722])


# ---- 1. lift the print layers from the benchmark ---------------------------
def layers():
    bf, wf = lum(os.path.join(ASSETS, 'tee-black-front.webp')), lum(os.path.join(ASSETS, 'tee-white-front.webp'))
    bb, wb = lum(os.path.join(ASSETS, 'tee-black-back.webp')), lum(os.path.join(ASSETS, 'tee-white-back.webp'))

    def unmix(img, box, bg, tone):
        x0, y0, x1, y1 = box
        a = (img[y0:y1, x0:x1] - bg) / (tone - bg)
        return np.clip((a - .06) / .9, 0, 1)

    # front canvas: x 644..1205 (centre 924.5 = shirt centre), y 720..1130
    FX, FY, FW, FH = 644, 720, 561, 410
    fa = np.zeros((FH, FW), np.float32); fk = np.zeros_like(fa); fw = np.zeros_like(fa)
    # element: (box, alpha source img, its bg, its tone, tone on black, tone on white)
    for box, src, bg, tone, tb, tw in (
        ((672, 800, 746, 845), bf, 20, 115, 115, 186),     # THE
        ((746, 735, 1145, 952), bf, 20, 180, 180, 135),    # After.
        ((842, 1080, 1010, 1120), wf, 232, 155, 65, 155),  # CHAPTER I
    ):
        x0, y0, x1, y1 = box
        a = unmix(src, box, bg, tone)
        sl = (slice(y0 - FY, y1 - FY), slice(x0 - FX, x1 - FX))
        fa[sl] = np.maximum(fa[sl], a); fk[sl] = np.where(a > 0, tb, fk[sl]); fw[sl] = np.where(a > 0, tw, fw[sl])

    # back canvas: x 634..1215, y 640..1000 (crescent, horizon, three fading lines)
    BX, BY, BW, BH = 634, 640, 581, 360
    ba = np.zeros((BH, BW), np.float32); bk = np.zeros_like(ba); bw = np.zeros_like(ba)
    for (y0, y1), tb, tw in (((646, 900), 62, 157), ((918, 932), 56, 179), ((951, 965), 54, 192), ((982, 995), 54, 200)):
        box = (BX, y0, BX + BW, y1)
        a = unmix(wb, box, 232, tw)
        sl = (slice(y0 - BY, y1 - BY), slice(0, BW))
        ba[sl] = np.maximum(ba[sl], a); bk[sl] = np.where(a > 0, tb, bk[sl]); bw[sl] = np.where(a > 0, tw, bw[sl])
    return {
        'front': dict(a=fa, k=fk, w=fw, drop=.48, width=.488),
        'back': dict(a=ba, k=bk, w=bw, drop=.46, width=.506),
    }


L = layers()


# ---- 2. place a layer on a photo ------------------------------------------
def place(img, design, neck, chest, rot=0, sx=1.0, soft=0.6, tone=None, alpha=1.0, clip=None, occ=55, drop=None):
    """neck = (x, y) of the neckline centre seam; chest = chest width in px.
    clip = polygon the print may show through (e.g. between open-shirt lapels);
    occ = how far from the shirt tone a pixel must be to count as something
    in front of the print (necklace, hand, hair) and stay on top."""
    d = L[design]
    a, tk, tw = d['a'], d['k'], d['w']
    ch, cw = a.shape
    s = chest * d['width'] / cw                    # canvas -> photo scale
    nw, nh = max(2, round(cw * s * sx)), max(2, round(ch * s))
    rs = lambda m: cv2.resize(m, (nw, nh), interpolation=cv2.INTER_AREA)  # area sampling: no aliasing
    a, tk, tw = rs(a), rs(tk), rs(tw)
    # canvas centre sits 'drop' chest-widths below the neck, along the body axis
    t = np.radians(rot)
    dr = d['drop'] if drop is None else drop
    cx = neck[0] - np.sin(t) * dr * chest
    cy = neck[1] + np.cos(t) * dr * chest
    M = cv2.getRotationMatrix2D((nw / 2, nh / 2), -rot, 1.0)
    M[0, 2] += cx - nw / 2; M[1, 2] += cy - nh / 2
    H, W = img.shape
    warp = lambda m: cv2.warpAffine(m, M, (W, H), flags=cv2.INTER_CUBIC, borderValue=0)
    A, TK, TW = np.clip(warp(a), 0, 1), warp(tk), warp(tw)
    if soft: A = cv2.GaussianBlur(A, (0, 0), soft)
    A *= alpha
    if clip is not None:
        cm = np.zeros(img.shape, np.uint8); cv2.fillPoly(cm, [np.int32(clip)], 1)
        A *= cv2.GaussianBlur(cm.astype(np.float32), (0, 0), 1.2)
    m = A > .02
    if not m.any(): return img
    # fabric light: soft base + fold detail, both from the photo itself
    sig = max(2.0, chest * .025)
    base = cv2.GaussianBlur(img, (0, 0), sig)
    med = float(np.median(base[m]))
    dark = med < 120 if tone is None else tone == 'black'
    light = np.clip(base / max(med, 1), .55, 1.4)
    # anything clearly off the shirt tone (chain, fingers, hair) stays in front
    near = cv2.GaussianBlur(img, (0, 0), sig * 4)
    o = (img - near > occ) if dark else (near - img > occ * 1.6)
    o = cv2.GaussianBlur(cv2.dilate(o.astype(np.uint8), np.ones((3, 3), np.uint8)).astype(np.float32), (0, 0), 1)
    A = A * (1 - o)
    # keep the benchmark's print-to-shirt contrast: shift its tones by how far this
    # shirt sits from the render's shirt (20 black, 232 white)
    T = (TK + (med - 20)) if dark else (TW + (med - 232))
    P = T * light + (img - base) * .7
    P = np.where(m, P, img)
    return img * (1 - A) + P * A


def paint_out(img, box, thr=None, dilate=9, bright=None, level=None, src_max=None, hi=None):
    """Inpaint a third-party graphic inside box (x0,y0,x1,y1)."""
    x0, y0, x1, y1 = box
    mask = np.zeros(img.shape, np.uint8)
    roi = img[y0:y1, x0:x1]
    if level is not None:  # absolute: anything brighter than level (a light print on a dark shirt)
        m = roi > level
        if hi is not None:  # leave skin (and its soft edge) alone
            n, lab = cv2.connectedComponents(cv2.morphologyEx((roi >= hi).astype(np.uint8), cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8)))
            top = set(np.unique(lab[:4])) - {0}  # only the skin that enters from the top edge (the neck)
            skin = np.isin(lab, list(top)).astype(np.uint8)
            m &= cv2.dilate(skin, np.ones((31, 31), np.uint8)) == 0
        mask[y0:y1, x0:x1] = m.astype(np.uint8) * 255
    elif thr is None:
        mask[y0:y1, x0:x1] = 255
    else:
        med = cv2.medianBlur(roi.astype(np.uint8), 51 if min(roi.shape) > 60 else 21).astype(np.float32)
        dev = np.abs(roi - med) if bright is None else (roi - med if bright else med - roi)
        mask[y0:y1, x0:x1] = (dev > thr).astype(np.uint8) * 255
    if dilate: mask = cv2.dilate(mask, np.ones((dilate, dilate), np.uint8))
    # multi-scale fill from the surrounding fabric, on a padded window: a coarse
    # pass reaches the middle, finer passes restore the shading near the edges
    H, W = img.shape; pad = int(max(x1 - x0, y1 - y0) * .8) + 40
    wy, wx = slice(max(0, y0 - pad), min(H, y1 + pad)), slice(max(0, x0 - pad), min(W, x1 + pad))
    sub, keep = img[wy, wx], (mask[wy, wx] == 0).astype(np.float32)
    if src_max is not None: keep *= (sub < src_max)  # sample only the fabric, never the backdrop
    fill = None
    for sig in (max(x1 - x0, y1 - y0) * .5, 64, 32, 16, 8, 4):
        den = cv2.GaussianBlur(keep, (0, 0), sig)
        est = cv2.GaussianBlur(sub * keep, (0, 0), sig) / np.maximum(den, 1e-6)
        if fill is None: fill = est; continue
        w = np.clip(den * 3, 0, 1)
        fill = fill * (1 - w) + est * w
    out = img.copy(); out[wy, wx] = fill
    # give the repaired patch the fabric's grain back
    # (measured from the untouched fabric around it) and feather the seam
    hp = sub - cv2.GaussianBlur(sub, (0, 0), 1.5)
    k = keep > 0
    std = float(hp[k].std()) if k.any() else 2.0
    rng = np.random.default_rng(1)
    g = cv2.GaussianBlur(rng.normal(0, 1, img.shape).astype(np.float32), (0, 0), .6)
    grain = g * std / max(float(g.std()), 1e-6)
    f = cv2.GaussianBlur((mask > 0).astype(np.float32), (0, 0), 3)
    return img * (1 - f) + (out + grain) * f


# ---- 3. the shirts ----------------------------------------------------------
# name: (source, [ops]); op = ('out', box, kw) | ('front'|'back', kw for place())
# WORN = classic chest print on a body facing the camera: 'After.' starts 0.2
# chest-widths under the neck seam (drop .36 to the canvas centre). Flat-laid
# tees use the render's own proportions (drop .48). No turning, no squashing.
WORN = .36
SHIRTS = {
    # straight-on replacements (2026-11-18): centred on the body axis
    'e-m1': ('easy/e-m1.jpg', [('front', dict(neck=(830, 1200), chest=1000, tone='black', drop=WORN))]),
    'e-w1': ('easy/e-w1.jpg', [('front', dict(neck=(940, 1610), chest=1000, tone='black', drop=WORN))]),
    'e-m2': ('easy/e-m2.jpg', [('front', dict(neck=(920, 790), chest=800, tone='white', drop=WORN))]),
    'e-m3': ('easy/e-m3.jpg', [('front', dict(neck=(990, 905), chest=820, tone='white', drop=WORN))]),
    'e-w2': ('easy/e-w2.jpg', [('front', dict(neck=(907, 780), chest=520, tone='white', drop=WORN))]),
    'e-w3': ('easy/e-w3.jpg', [('front', dict(neck=(880, 1110), chest=1100, tone='black', drop=WORN))]),
    # folded: the print hangs from the FRONT neck seam (the back collar sits higher); the blank's size tag is painted out
    'e-f1': ('easy/e-f1.jpg', [('out', (915, 415, 1075, 610), dict(level=60, dilate=15)),
                               ('front', dict(neck=(995, 1012), chest=2300, tone='black', drop=.2))]),
    'e-f2': ('easy/e-f2.jpg', [('front', dict(neck=(888, 197), chest=550, tone='white'))]),
    # 2026-11-19: replace scene-once (a-m4) and look-7 (e-m3), which the user rejected
    'a-m1': ('models/a-m1.jpg', [('front', dict(neck=(895, 1552), chest=1030, tone='black', drop=WORN))]),
    # 2026-11-19: scene-once recast (user: 'make this guy at least good-looking')
    'a-m6': ('models/a-m6.jpg', [('front', dict(neck=(860, 1070), chest=1100, tone='black', drop=WORN))]),
    # 2026-11-19: scene-once recast again, front-facing (user: 'make it front-facing')
    'a-m7': ('models/a-m7.jpg', [('front', dict(neck=(965, 1060), chest=1100, tone='black', drop=.56))]),
    # 2026-11-19: look-6 recast (user rejected e-m2): front-facing, white tee; small chest label painted out
    'a-m8': ('models/a-m8.jpg', [('out', (895, 1210, 1015, 1262), dict()),
                                 ('front', dict(neck=(968, 866), chest=860, tone='white', drop=.5))]),
    # 2026-11-19: look-1 recast (user rejected e-m1): front-facing, black tee
    'a-m9': ('models/a-m9.jpg', [('front', dict(neck=(900, 2000), chest=1050, tone='black', drop=.26))]),
    # 2026-11-19: look-1 / look-6 recast, square to the camera and looking into it
    'a-w5': ('models/a-w5.jpg', [('front', dict(neck=(830, 1728), chest=1120, tone='white', drop=.3))]),  # hair over the collar: print below it
    # 2026-11-19: look-6 / look-back recast, chest clear and square to the camera
    'a-m12': ('models/a-m12.jpg', [('front', dict(neck=(998, 1715), chest=1300, tone='white', drop=.2))]),
    'a-w6': ('models/a-w6.jpg', [('out', (990, 1400, 1290, 1700), dict(dilate=15)),
                                 ('front', dict(neck=(838, 1328), chest=1000, tone='black', drop=.3))]),
    # 2026-11-19 (3rd recast): look-1 / look-6 / look-back, plain tees square to the camera
    'a-m13': ('models/a-m13.jpg', [('front', dict(neck=(872, 1111), chest=1150, tone='white', drop=.36))]),
    'a-w7': ('models/a-w7.jpg', [('front', dict(neck=(886, 1280), chest=1050, tone='white', drop=.21))]),
    'a-w8': ('models/a-w8.jpg', [('front', dict(neck=(914, 1265), chest=900, tone='white', drop=.46))]),
    # 2026-11-19: worn row -> product shots (hanger in a rail, hanger on concrete, folded)
    'p-h1': ('easy/p-h1.jpg', [('out', (670, 855, 870, 925), dict(level=70, dilate=13)),
                               ('out', (1200, 850, 1340, 920), dict(level=70, dilate=13)),
                               ('out', (220, 2170, 350, 2300), dict(level=70, dilate=13)),
                               ('front', dict(neck=(740, 850), chest=1100, tone='black', drop=.3))]),
    'p-h2': ('easy/p-h2.jpg', [('out', (890, 1335, 935, 1368), dict()),
                               ('front', dict(neck=(886, 1308), chest=720, tone='white', drop=.32))]),
    'p-f1': ('easy/p-f1.jpg', [('out', (430, 1430, 570, 1650), dict(level=70, dilate=13)),
                               ('front', dict(neck=(579, 1622), chest=1100, rot=-35, tone='black', drop=.4))]),
    'a-m10': ('models/a-m10.jpg', [('front', dict(neck=(968, 2400), chest=1500, tone='white', drop=.16))]),  # neck = front seam under the rib
    'a-m11': ('models/a-m11.jpg', [('out', (250, 1340, 1580, 1840), dict(level=36, hi=112, dilate=15, src_max=55)),
                                   ('front', dict(neck=(900, 1495), chest=1550, tone='black', drop=.34))]),  # arms crossed high: the lower line sits behind them
    'a-m3': ('models/a-m3.jpg', [('front', dict(neck=(972, 1654), chest=1000, tone='black', drop=.47))]),  # necklace kept: print just under the pendant
    # kept from the first pass (the user did not flag these)
    'a-w1': ('models/a-w1.jpg', [('front', dict(neck=(900, 840), chest=820, rot=2, tone='white'))]),
    'a-w3': ('models/a-w3.jpg', [('front', dict(neck=(640, 1520), chest=1250, rot=-14, tone='white'))]),
    'a-m4': ('models/a-m4.jpg', [('out', (912, 1218, 1008, 1254), dict()),
                                 ('front', dict(neck=(930, 880), chest=900, tone='white'))]),
    'a-b1': ('models/a-b1.jpg', [('out', (395, 1385, 1215, 1785), dict(level=44, dilate=41, src_max=60)),
                                 ('out', (980, 1325, 1170, 1400), dict(level=44, dilate=21, src_max=60)),
                                 ('back', dict(neck=(830, 1230), chest=1000, tone='black'))]),
}


def run(names=None):
    for n, (rel, ops) in SHIRTS.items():
        if names and n not in names: continue
        img = lum(os.path.join(SRC, rel))
        for op in ops:
            if op[0] == 'out': img = paint_out(img, op[1], **op[2])
            else: img = place(img, op[0], **op[1])
        Image.fromarray(np.clip(img + .5, 0, 255).astype(np.uint8)).save(os.path.join(OUT, n + '.png'))
        print('branded', n)


if __name__ == '__main__':
    run(sys.argv[1:] or None)
