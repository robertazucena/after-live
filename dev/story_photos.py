# The Read page story layers: places, rooms and textures (not models), graded
# to the same monochrome as the rest of the site. Sources: src-media/story/
# (Unsplash, credits in redesign/PLACEHOLDER-MEDIA.md). Run: python3 dev/story_photos.py
import os
from PIL import Image, ImageOps, ImageEnhance, ImageFilter
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC, OUT = os.path.join(ROOT, 'src-media/story'), os.path.join(ROOT, 'redesign/assets')
SHOTS = {  # name: (source, cx, cy, scale)
    'story-crowd': ('crowd', .5, .5, 1), 'story-chairs': ('chairs', .5, .55, 1),
    'story-room': ('room', .55, .5, 1), 'story-fabric': ('fabric', .5, .5, 1),
    'story-ripple': ('ripple', .5, .5, 1), 'story-sea': ('sea', .5, .55, 1),
}
def grade(im):
    g = ImageOps.grayscale(im.convert('RGB'))
    g = ImageEnhance.Contrast(g).enhance(1.1)
    return g.filter(ImageFilter.UnsharpMask(radius=1.2, percent=40, threshold=2)).convert('RGB')
def crop(im, aspect, cx, cy, scale):
    w, h = im.size
    if w / h > aspect: ch = h * scale; cw = ch * aspect
    else: cw = w * scale; ch = cw / aspect
    x = min(max(cx * w - cw / 2, 0), w - cw); y = min(max(cy * h - ch / 2, 0), h - ch)
    return im.crop((int(x), int(y), int(x + cw), int(y + ch)))
for n, (src, cx, cy, s) in SHOTS.items():
    im = grade(Image.open(os.path.join(SRC, src + '.jpg')))
    crop(im, 3 / 4, cx, cy, s).resize((900, 1200), Image.LANCZOS).save(os.path.join(OUT, n + '.jpg'), quality=82, optimize=True, progressive=True)
    print('story photo', n)
# the pill after "Few leave a mark." on Home: rain on still water, the mark as a ripple
im = grade(Image.open(os.path.join(SRC, 'ripple.jpg')))
crop(im, 2.2, .5, .5, .7).resize((440, 200), Image.LANCZOS).save(os.path.join(OUT, 'say-ripple.jpg'), quality=84, optimize=True)
print('story photo say-ripple')
