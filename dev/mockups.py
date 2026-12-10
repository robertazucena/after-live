"""Print the Chapter 01 mark onto blank-tee photos (sample imagery).

Renders the mark crisp from the brand fonts, then lets the photo's own
folds and shading move and shade it so it reads as screen-printed.
Output: assets/sample-*.jpg (replace with real shoot photos before launch).
"""
import cv2, numpy as np
from PIL import Image, ImageDraw, ImageFont
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW, OUT, FONTS = ROOT / 'src-media/raw', ROOT / 'theme/assets', ROOT / 'dev/fonts'


def font(name, size, axes):
    f = ImageFont.truetype(str(FONTS / name), size)
    f.set_variation_by_axes(axes)
    return f


def artwork(width, on='black'):
    """The chest print: small THE, italic After., CHAPTER I underneath. RGBA."""
    S = 4  # supersample
    W = 1400 * S // 4
    big = font('CormorantGaramond-Italic.ttf', 300 * S // 4, [300])
    small = font('Inter.ttf', 34 * S // 4, [14, 400])
    after_c, small_c = ((176, 176, 172), (110, 110, 108)) if on == 'black' else ((138, 138, 136), (150, 150, 148))
    im = Image.new('RGBA', (W, W // 2), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    bw = d.textlength('After.', font=big)
    tw = d.textlength('THE', font=small)
    gap = 26 * S // 4
    x0 = (W - (tw + gap + bw)) / 2
    base = W * 0.27
    d.text((x0 + tw + gap, base), 'After.', font=big, fill=after_c + (255,), anchor='ls')
    d.text((x0, base - 40 * S // 4), 'THE', font=small, fill=small_c + (255,), anchor='ls')
    cw = d.textlength('CHAPTER I', font=small)
    d.text((x0 + tw + gap + bw / 2 - cw / 2 - 10, base + 230 * S // 4), 'CHAPTER I', font=small, fill=small_c + (255,), anchor='ls')
    im = im.crop(im.getbbox())
    h = round(im.height * width / im.width)
    return im.resize((width, h), Image.LANCZOS)


def place(photo, art, cx, cy, rot=0.0, shear=0.0, opacity=0.92, soft=0.7, disp=4.0):
    """Warp `art` onto the fabric at (cx, cy) using the photo's luminance."""
    img = np.asarray(photo.convert('RGB')).astype(np.float32) / 255
    H, W = img.shape[:2]
    a = np.asarray(art).astype(np.float32) / 255
    h, w = a.shape[:2]
    M = cv2.getRotationMatrix2D((w / 2, h / 2), rot, 1.0)
    M[0, 1] += shear
    M[:, 2] += (cx - w / 2, cy - h / 2)
    layer = cv2.warpAffine(a, M, (W, H), flags=cv2.INTER_CUBIC, borderValue=(0, 0, 0, 0))

    L = cv2.cvtColor(img, cv2.COLOR_RGB2GRAY)
    low = cv2.GaussianBlur(L, (0, 0), 18)
    # displacement along fold gradients
    gy, gx = np.gradient(cv2.GaussianBlur(L, (0, 0), 6))
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    k = disp / (np.abs(np.stack([gx, gy])).max() + 1e-6)
    layer = cv2.remap(layer, xx - gx * k, yy - gy * k, cv2.INTER_LINEAR, borderValue=(0, 0, 0, 0))
    layer = cv2.GaussianBlur(layer, (0, 0), soft)

    # shade the ink with the fabric's light: folds darken, highlights lift
    ref = np.median(low[layer[..., 3] > 0.5]) if (layer[..., 3] > 0.5).any() else 0.5
    shade = np.clip((low + 0.04) / (ref + 0.04), 0.55, 1.35)
    detail = np.clip(1 + 2.2 * (L - cv2.GaussianBlur(L, (0, 0), 3)), 0.7, 1.3)
    ink = layer[..., :3] * (shade * detail)[..., None]
    grain = 1 + np.random.default_rng(7).normal(0, 0.035, (H, W))[..., None]
    ink = np.clip(ink * grain, 0, 1)
    alpha = layer[..., 3:] * opacity
    out = img * (1 - alpha) + ink * alpha
    return Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8))


def erase(photo, boxes):
    """Remove other brands' neck labels. Each box is (x0, y0, x1, y1, dx, dy):
    shading comes from interpolating the fabric left and right of the box,
    knit texture is borrowed from clean fabric offset by (dx, dy)."""
    img = np.asarray(photo.convert('RGB')).astype(np.float32)
    out = img.copy()
    hi = img - cv2.GaussianBlur(img, (0, 0), 2.5)
    for x0, y0, x1, y1, dx, dy in boxes:
        L = np.median(img[y0:y1, x0 - 10:x0 - 2], axis=1)
        R = np.median(img[y0:y1, x1 + 2:x1 + 10], axis=1)
        L, R = (cv2.GaussianBlur(v[None], (0, 0), 6)[0] for v in (L, R))
        t = np.linspace(0, 1, x1 - x0)[None, :, None]
        low = L[:, None] * (1 - t) + R[:, None] * t
        fill = low + hi[y0 + dy:y1 + dy, x0 + dx:x1 + dx] * 0.95
        m = np.zeros(img.shape[:2], np.float32)
        m[y0 + 4:y1 - 4, x0 + 4:x1 - 4] = 1
        m = cv2.GaussianBlur(m, (0, 0), 3)[y0:y1, x0:x1, None]
        out[y0:y1, x0:x1] = out[y0:y1, x0:x1] * (1 - m) + fill * m
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8))


def neck_label(photo, cx, cy, width, rot=0.0, on='black'):
    """A printed neck label: After. / Chapter I / 50 per size."""
    S = 4
    w0 = 600 * S // 4
    big = font('CormorantGaramond-Italic.ttf', 120 * S // 4, [400])
    small = font('Inter.ttf', 34 * S // 4, [14, 500])
    c = (205, 205, 200) if on == 'black' else (90, 90, 88)
    im = Image.new('RGBA', (w0, w0 // 2), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.text((w0 / 2, 140 * S // 4), 'After.', font=big, fill=c + (255,), anchor='ms')
    d.text((w0 / 2, 205 * S // 4), 'CHAPTER I  ·  50 PER SIZE', font=small, fill=c + (255,), anchor='ms')
    im = im.crop(im.getbbox())
    im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    return place(photo, im, cx, cy, rot=rot, opacity=0.95, soft=0.6, disp=2)


def save(im, name, width=1600):
    if im.width > width:
        im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    im.save(OUT / f'{name}.jpg', quality=84, optimize=True, progressive=True)
    print(name, im.size)


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    op = lambda n: Image.open(RAW / f'{n}.jpg')
    save(place(op('wear-gallery'), artwork(235), 842, 1265, rot=-1.5), 'sample-worn-gallery')
    save(place(op('wear-veil'), artwork(300), 985, 1800, rot=1.0), 'sample-worn-veil')
    save(place(op('wear-wall'), artwork(370), 735, 1470, rot=0.5), 'sample-worn-wall')
    save(place(op('wear-stairs-white'), artwork(255, 'white'), 845, 1395, rot=-1.0), 'sample-worn-stairs')
    save(place(op('wear-garden-white'), artwork(320, 'white'), 990, 1150, rot=-3.0, shear=-0.04), 'sample-worn-garden')
    rack = erase(op('rack'), [(318, 526, 478, 612, 0, 110), (648, 436, 800, 514, 0, 120)])
    rack = neck_label(rack, 395, 563, 120, rot=4, on='black')
    rack = neck_label(rack, 724, 466, 110, rot=-2, on='white')
    save(rack, 'sample-rack')
    folded = erase(op('folded'), [(830, 915, 1120, 1085, 230, 300)])
    folded = neck_label(folded, 975, 1005, 235, rot=17, on='black')
    save(folded.crop((90, 500, 1600, 1180)), 'sample-folded')
