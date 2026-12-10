"""Cut the home reel: 4:5 portrait, monochrome, hard cuts, silent, 720x900.
Sources: Mixkit free licence clips in src-media/video/raw (placeholders until
After shoots its own). Each shot = (file, start s, length s, crop centre x 0..1).
Usage: python3 dev/build_reel.py  ->  redesign/assets/after-reel.mp4 + after-reel.jpg
"""
import os, subprocess, json

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
RAW = os.path.join(ROOT, 'src-media', 'video', 'raw')
OUT = os.path.join(ROOT, 'redesign', 'assets')
TMP = os.path.join(ROOT, 'src-media', 'video', 'cuts')
os.makedirs(TMP, exist_ok=True)

SHOTS = [
    ('hd-44818.mp4', 2.0, 3.0, .45),   # ink falls: the noise
    ('hd-3639.mp4', 4.0, 3.0, .56),    # dancer in haze
    ('23327.mp4', 1.0, 2.4, .62),      # hand along the rail
    ('12525.mp4', 3.0, 2.4, .50),      # the needle
    ('45045.mp4', 10.0, 2.4, .72),     # white tees on the rack
    ('hd-42431.mp4', 5.0, 3.0, .50),   # three figures, one light
    ('hd-42510.mp4', 3.0, 3.0, .40),   # white tee at night
    ('hd-50641.mp4', 4.0, 2.4, .33),   # the shoot
    ('hd-34539.mp4', 2.0, 2.6, .50),   # walking away
]
W, H = 720, 900
GRADE = 'format=gray,eq=contrast=1.12:brightness=-0.02,format=yuv420p'


def probe(p):
    r = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries',
                        'stream=width,height', '-of', 'json', p], capture_output=True, text=True)
    s = json.loads(r.stdout)['streams'][0]
    return s['width'], s['height']


parts = []
for i, (f, ss, dur, cx) in enumerate(SHOTS):
    src = os.path.join(RAW, f)
    w, h = probe(src)
    if w / h > W / H:  # landscape: take a 4:5 column
        cw, ch = int(h * W / H) // 2 * 2, h
    else:
        cw, ch = w, int(w * H / W) // 2 * 2
    x = int(min(max(cx * w - cw / 2, 0), w - cw))
    y = (h - ch) // 2
    out = os.path.join(TMP, f'{i:02d}.mp4')
    vf = f'crop={cw}:{ch}:{x}:{y},scale={W}:{H}:flags=lanczos,fps=25,{GRADE}'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', str(ss), '-i', src, '-t', str(dur), '-an',
                    '-vf', vf, '-c:v', 'libx264', '-preset', 'slow', '-crf', '23', '-g', '25', out], check=True)
    parts.append(out)

lst = os.path.join(TMP, 'list.txt')
open(lst, 'w').write(''.join(f"file '{p}'\n" for p in parts))
reel = os.path.join(OUT, 'after-reel.mp4')
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', lst, '-c', 'copy',
                '-movflags', '+faststart', reel], check=True)
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', '4.2', '-i', reel, '-frames:v', '1', '-q:v', '3',
                os.path.join(OUT, 'after-reel.jpg')], check=True)
print('reel', os.path.getsize(reel) // 1024, 'KB')
