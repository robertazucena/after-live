"""Rebuild the four tee cut-outs at 3x with a vector-sharp print.

The store's tee PNGs are 616x697 with the print baked in, so any upscale
blurs the back ripple and the front wordmark. This script:
  1. erases the baked print at the original size (fabric re-filled),
  2. upscales the garment 3x (premultiplied Lanczos, smoothed alpha edge),
  3. redraws the print from vector: the back mark from the theme's own SVG
     geometry (viewBox 180x130 placed 1:1 at x=218, y=219), the front
     wordmark in Cormorant Garamond Italic + Inter, at measured positions,
  4. writes original/assets/tee-{colour}-{view}.webp (1848x2091) and a PNG
     master to src-media/sharp/.
Usage: python3 dev/sharp_tees.py
"""
import os
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
SRC = os.path.join(ROOT, 'original', 'assets')  # the store's own PNGs (left untouched)
OUT = os.path.join(ROOT, 'original', 'assets')
MASTER = os.path.join(ROOT, 'src-media', 'sharp')
FONTS = os.path.join(ROOT, 'dev', 'fonts')
os.makedirs(MASTER, exist_ok=True)
K = 3          # output scale
SS = 4         # supersampling for the vector print

# measured ink colours (L on the original), per tee
INK = {
    'black': dict(disc=62, horizon=79, lines=[59, 55, 49, 41, 34], after=181, the=120, chapter=67),
    'white': dict(disc=157, horizon=151, lines=[176, 190, 202, 211, 216], after=135, the=185, chapter=150),
}


def load(colour, view):
    p = os.path.join(SRC, f'tee-{colour}-{view}.png')
    return np.asarray(Image.open(p).convert('RGBA')).astype(np.float32)


def print_mask(rgba, colour, view):
    L = rgba[..., :3].mean(2)
    base = cv2.medianBlur(L.astype(np.uint8), 41).astype(np.float32)
    d = (L - base) if colour == 'black' else (base - L)
    m = np.zeros(L.shape, np.uint8)
    if view == 'back':
        y0, y1, x0, x1 = 205, 356, 205, 410
    else:
        y0, y1, x0, x1 = 236, 378, 218, 392
    m[y0:y1, x0:x1] = d[y0:y1, x0:x1] > 3.5
    m = cv2.dilate(m, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7)))
    return m.astype(bool), (y0, y1, x0, x1)


def erase(rgba, mask, box):
    """Fill the print area with fabric: smooth shading from the surround plus borrowed grain."""
    rgb = rgba[..., :3].copy()
    keep = (~mask).astype(np.float32)
    def nconv(sig):
        num = cv2.GaussianBlur(rgb * keep[..., None], (0, 0), sig)
        den = cv2.GaussianBlur(keep, (0, 0), sig)[..., None]
        return num / np.maximum(den, 1e-3), den[..., 0]
    near, dn = nconv(6)
    far, _ = nconv(20)
    w = np.clip((dn - 0.05) / 0.25, 0, 1)[..., None]
    fill = near * w + far * (1 - w)
    # grain: high-pass of clean fabric just below the print area
    y0, y1, x0, x1 = box
    hp = rgb - cv2.GaussianBlur(rgb, (0, 0), 2)
    dy = (y1 - y0) + 8
    grain = np.zeros_like(rgb)
    grain[y0:y1, x0:x1] = hp[y0 + dy:y1 + dy, x0:x1]
    soft = cv2.GaussianBlur(mask.astype(np.float32), (0, 0), 1.2)[..., None]
    out = rgb * (1 - soft) + (fill + grain * 0.9) * soft
    res = rgba.copy()
    res[..., :3] = out
    return res


def upscale(rgba):
    a = rgba[..., 3:] / 255.0
    pre = rgba[..., :3] * a
    h, w = a.shape[:2]
    big_pre = cv2.resize(pre, (w * K, h * K), interpolation=cv2.INTER_LANCZOS4)
    # alpha: supersample, smooth, re-sharpen into a clean anti-aliased edge
    a4 = cv2.resize(a[..., 0], (w * K * 2, h * K * 2), interpolation=cv2.INTER_CUBIC)
    a4 = cv2.GaussianBlur(a4, (0, 0), 1.6)
    a4 = 1 / (1 + np.exp(-(a4 - 0.5) * 12))
    big_a = cv2.resize(a4, (w * K, h * K), interpolation=cv2.INTER_AREA)
    big_a = np.clip((big_a - 0.02) / 0.96, 0, 1)
    a_lin = cv2.resize(a[..., 0], (w * K, h * K), interpolation=cv2.INTER_LANCZOS4)
    rgb = big_pre / np.maximum(a_lin, 1e-3)[..., None]
    # bleed colour outward so the new edge never shows a dark/light fringe
    solid = (a_lin > 0.9).astype(np.uint8)
    rgb_u8 = np.clip(rgb, 0, 255).astype(np.uint8)
    edge = ((big_a > 0.01) & (solid == 0)).astype(np.uint8)
    if edge.any():
        rgb_u8 = cv2.inpaint(rgb_u8, edge, 3, cv2.INPAINT_TELEA)
    # gentle clarity on the cloth (wrinkles, rib) after the upscale
    f = rgb_u8.astype(np.float32)
    f = f + 0.45 * (f - cv2.GaussianBlur(f, (0, 0), 2.2))
    return np.dstack([np.clip(f, 0, 255), big_a * 255])


def back_layer(colour, size):
    """The ripple mark from the theme's SVG, 1 unit = 1 original px, at K*SS."""
    W, H = size[0] * SS, size[1] * SS
    s = K * SS
    ox, oy = 218 * s, 219 * s
    ink = INK[colour]
    layers = []  # (mask image, grey)

    def new():
        return Image.new('L', (W, H), 0)

    disc = new(); d = ImageDraw.Draw(disc)
    d.ellipse([ox + 40 * s, oy + 0 * s, ox + 140 * s, oy + 100 * s], fill=255)
    d.ellipse([ox + 52 * s, oy + 0 * s, ox + 128 * s, oy + 76 * s], fill=0)
    d.rectangle([0, oy + 78 * s, W, H], fill=0)  # cut at the horizon
    layers.append((disc, ink['disc']))
    hz = new(); ImageDraw.Draw(hz).rectangle([ox, oy + 78 * s, ox + 180 * s - 1, oy + 79 * s - 1], fill=255)
    layers.append((hz, ink['horizon']))
    for (y, x0, x1), g in zip([(89, 14, 166), (100, 26, 154), (110, 38, 142), (119, 52, 128), (127, 66, 114)], ink['lines']):
        ln = new(); ImageDraw.Draw(ln).rectangle([ox + x0 * s, oy + y * s, ox + x1 * s - 1, oy + (y + 1) * s - 1], fill=255)
        layers.append((ln, g))
    return layers


def font(name, px, wght=None):
    f = ImageFont.truetype(os.path.join(FONTS, name), px)
    if wght is not None:
        try:
            f.set_variation_by_axes([wght])
        except Exception:
            pass
    return f


def fit_text(text, fnt_name, wght, box, size, baseline=None):
    """Render text so its ink bbox fills box=(x0,y0,x1,y1) in original px; return mask at K*SS."""
    x0, y0, x1, y1 = box
    s = K * SS
    target_w = (x1 - x0 + 1) * s
    px = 200
    f = font(fnt_name, px, wght)
    bb = f.getbbox(text)
    px = int(px * target_w / (bb[2] - bb[0]))
    f = font(fnt_name, px, wght)
    bb = f.getbbox(text)
    m = Image.new('L', (size[0] * SS, size[1] * SS), 0)
    d = ImageDraw.Draw(m)
    if baseline is None:
        d.text((x0 * s - bb[0], y0 * s - bb[1]), text, font=f, fill=255)
    else:
        asc = f.getmetrics()[0]
        d.text((x0 * s - bb[0], baseline * s - asc), text, font=f, fill=255)
    return m


def front_layer(colour, size):
    ink = INK[colour]
    return [
        (fit_text('After.', 'CormorantGaramond-Italic.ttf', 330, (246, 244, 384, 317), size, baseline=296.5), ink['after']),
        (fit_text('THE', 'Inter.ttf', 400, (226, 270, 248, 279), size), ink['the']),
        (fit_text('CHAPTER I', 'Inter.ttf', 450, (283, 363, 334, 371), size), ink['chapter']),
    ]


def composite(big, layers, colour):
    h, w = big.shape[:2]
    rgb = big[..., :3]
    grain = rgb - cv2.GaussianBlur(rgb, (0, 0), 1.5)
    for m, g in layers:
        a = np.asarray(m.resize((w, h), Image.LANCZOS)).astype(np.float32)[..., None] / 255.0
        ink = np.full_like(rgb, g) + grain * 0.35  # ink sits in the cloth, keeps the weave
        rgb = rgb * (1 - a) + ink * a
    big[..., :3] = rgb
    return big


def main():
    for colour in ('black', 'white'):
        for view in ('front', 'back'):
            src = load(colour, view)
            mask, box = print_mask(src, colour, view)
            clean = erase(src, mask, box)
            big = upscale(clean)
            size = (big.shape[1], big.shape[0])
            layers = back_layer(colour, size) if view == 'back' else front_layer(colour, size)
            big = composite(big, layers, colour)
            im = Image.fromarray(np.clip(big, 0, 255).astype(np.uint8), 'RGBA')
            im.save(os.path.join(MASTER, f'tee-{colour}-{view}@3x.png'), optimize=True)
            im.save(os.path.join(OUT, f'tee-{colour}-{view}.webp'), quality=92, method=6, alpha_quality=100)
            print('wrote', colour, view, size)


if __name__ == '__main__':
    main()
