"""Grade the placeholder photography for the redesign: one monochrome look.
Sources: src-media/models (Unsplash, free licence) + frames from the reel cuts.
Writes redesign/assets/look-*.jpg (1200x1600) and say-*.jpg (440x200 pill crops).
Usage: python3 dev/build_photos.py
"""
import os, subprocess
from PIL import Image, ImageOps, ImageEnhance, ImageFilter

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
SRC = os.path.join(ROOT, 'src-media', 'models')
BRANDED = os.path.join(ROOT, 'src-media', 'branded')  # from dev/brand_photos.py (run it first)
CLOSER = os.path.join(ROOT, 'src-media', 'closer')
EASY = os.path.join(ROOT, 'src-media', 'easy')  # straight-on replacements, easy to print on


def load(src, folder=SRC):
    """The branded master when there is one (the After. print on the shirt), else the raw source."""
    b = os.path.join(BRANDED, src + '.png')
    if os.path.exists(b): return Image.open(b)
    for ext in ('.jpg', '.png'):
        p = os.path.join(folder, src + ext)
        if os.path.exists(p): return Image.open(p)
    raise FileNotFoundError(src)
CUTS = os.path.join(ROOT, 'src-media', 'video', 'cuts')
OUT = os.path.join(ROOT, 'redesign', 'assets')


def grade(im):
    g = ImageOps.grayscale(im.convert('RGB'))
    g = ImageEnhance.Contrast(g).enhance(1.1)
    g = g.filter(ImageFilter.UnsharpMask(radius=1.2, percent=40, threshold=2))
    return g.convert('RGB')


def crop(im, aspect, cx=.5, cy=.5, scale=1.0):
    w, h = im.size
    if w / h > aspect:
        ch = h * scale; cw = ch * aspect
    else:
        cw = w * scale; ch = cw / aspect
    x = min(max(cx * w - cw / 2, 0), w - cw)
    y = min(max(cy * h - ch / 2, 0), h - ch)
    return im.crop((int(x), int(y), int(x + cw), int(y + ch)))


LOOK = {  # name: (source, cx, cy, scale); all-Asian cast per the brief (2026-11-18); straight-on shirts so the print sits centred
    'look-1': ('p-h1', .45, .5, 1), 'look-2': ('a-w1', .5, .45, 1), 
    'look-4': ('a-w2', .5, .5, 1), 'look-5': ('a-w3', .5, .5, 1), 'look-6': ('p-h2', .5, .6, .62),
    'look-9': ('e-w3', .5, .5, 1),
    'look-back': ('p-f1', .5, .55, 1),  # folded (tian dayong, Unsplash EFCpLBQbxIU); p-* live in EASY
}
SAY = {  # tight pill crops of tees and faces
    'say-print-white': ('a-m10', .53, .8, .62), 'say-tee-white': ('a-w1', .5, .36, 1),
    'say-face': ('a-w2', .5, .46, 1), 'say-pair': ('a-w3', .5, .36, 1),
    'say-chest': ('a-m11', .5, .72, .62), 'say-look': ('e-w2', .5, .3, .5),
}

LOOK.update({  # page 01 of the story: wide + detail of one model
    'scene-once': ('a-m7', .5, .5, 1), 'scene-once-detail': ('a-m7', .52, .66, .45),
})
for n, (src, cx, cy, s) in LOOK.items():
    im = grade(load(src))
    crop(im, 3 / 4, cx, cy, s).resize((1200, 1600), Image.LANCZOS).save(os.path.join(OUT, n + '.jpg'), quality=82, optimize=True, progressive=True)
for n, (src, cx, cy, s) in SAY.items():
    im = grade(load(src))
    crop(im, 2.2, cx, cy, s).resize((440, 200), Image.LANCZOS).save(os.path.join(OUT, n + '.jpg'), quality=84, optimize=True)

# two pills from the reel: the needle and the rack of white tees
for n, part, t in (('say-needle', '03.mp4', 1.2), ('say-rack', '04.mp4', 1.0)):
    tmp = os.path.join(CUTS, n + '.png')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', str(t), '-i', os.path.join(CUTS, part), '-frames:v', '1', tmp], check=True)
    crop(grade(Image.open(tmp)), 2.2, .5, .5, 1).resize((440, 200), Image.LANCZOS).save(os.path.join(OUT, n + '.jpg'), quality=84)

# the Read page moodboard ("A closer look."): the shirt frames carry the print.
# (gallery-01..05 are process shots from src-media/closer/c1..c5, cut once and left as they are)
GALLERY = {  # name: (source, folder, aspect, cx, cy, long side)
    'gallery-06': ('e-f1', EASY, 2 / 3, .5, .5, 1000), 'gallery-07': ('e-f2', EASY, 5 / 4, .49, .5, 1000),
}
for n, (src, folder, asp, cx, cy, side) in GALLERY.items():
    im = crop(grade(load(src, folder)), asp, cx, cy, 1)
    w, h = (side, round(side / asp)) if asp >= 1 else (round(side * asp), side)
    im.resize((w, h), Image.LANCZOS).save(os.path.join(OUT, n + '.jpg'), quality=82, optimize=True, progressive=True)
# gallery-08 is the open visual (two people on the rocks), cut to the row's 3:4
ov = Image.open(os.path.join(OUT, 'the-after-open-visual.jpg')).convert('RGB')
cw = round(ov.height * 3 / 4); cx = round(ov.width * .55 - cw / 2); cx = max(0, min(ov.width - cw, cx))
ov.crop((cx, 0, cx + cw, ov.height)).resize((750, 1000), Image.LANCZOS).save(os.path.join(OUT, 'gallery-08.jpg'), quality=82, optimize=True, progressive=True)
# the About picture: a writing desk at night (Mykhaylo Kopyt, Unsplash fGrb35rHPCQ)
crop(grade(load('about-desk', os.path.join(ROOT, 'src-media', 'story'))), 4 / 5, .45, .5, 1).resize((1200, 1500), Image.LANCZOS).save(os.path.join(OUT, 'about-desk.jpg'), quality=82, optimize=True, progressive=True)
print('photos done')
