"""Turns the EXR renders into web plates.   python grade.py EXR_DIR OUT_DIR

out/pass/*.webp   one light source each, encoded as (x / 4) ^ (1/3) for the browser mixer
out/<piece>-lit|day[-s].webp   finished gallery pictures
Stills for hero and kelch come from stills.mjs, so they match the canvas exactly.
"""
import sys, os, glob, numpy as np
from PIL import Image
from lightmix import load, kelvin, tone

src, out = sys.argv[1:3]; os.makedirs(out + '/pass', exist_ok=True)
rng = np.random.default_rng(1)
def save(a, p, q=86, w=None):
    im = Image.fromarray(np.clip(a * 255 + rng.uniform(0, 1, a.shape[:2] + (1,)), 0, 255).astype('uint8'))
    if w: im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
    im.save(p, quality=q, method=6)

NAMES = {'hero': 'hero', 'hero_tall': 'hero-tall', 'bronze_kelch': 'kelch-bronze', 'glass_kelch': 'kelch-glass'}
# lamp gain, lamp Kelvin, daylight left while the lamp is on, daylight gain when it is off
LOOK = {'tor': (.75, 3500, .10, 1.0), 'saeule': (1.25, 3300, .22, 1.0), 'halm': (.95, 3300, .22, 1.35),
        'mond': (1.0, 3100, .16, 1.15), 'lot': (.8, 3400, .20, 1.0), 'falte': (1.2, 3600, .28, 1.3)}
for f in sorted(glob.glob(src + '/*.exr')):
    n, g, _ = os.path.basename(f).split('.', 2)
    if n in NAMES:
        a = np.clip(load(f) / 4, 0, 1) ** (1 / 3)
        save(a, f'{out}/pass/{NAMES[n]}-{g}.webp', 93); save(a, f'{out}/pass/{NAMES[n]}-{g}-s.webp', 91, 1000 if 'tall' not in n else 810)
    elif n.startswith('walk'):
        os.makedirs(out + '/walk', exist_ok=True)
        save(tone(load(f) * .8), f'{out}/walk/{n[4:]}.webp', 82)
have = lambda n: os.path.exists(f'{src}/{n}.lit.exr') and os.path.exists(f'{src}/{n}.day.exr')
for n, (lw, k, dim, day) in LOOK.items():
    if not have(n): continue
    L, D = load(f'{src}/{n}.lit.exr'), load(f'{src}/{n}.day.exr')
    for tag, a in (('lit', L * lw * kelvin(k) + D * dim * kelvin(7600)), ('day', D * day * kelvin(6500))):
        save(tone(a), f'{out}/{n}-{tag}.webp', 86); save(tone(a), f'{out}/{n}-{tag}-s.webp', 82, 800)
for n, lw, k, dim in (('saeule', .8, 3300, .18), ('halm', .7, 3300, .16)):
    if have(n + '_detail'):
        save(tone(load(f'{src}/{n}_detail.lit.exr') * lw * kelvin(k) + load(f'{src}/{n}_detail.day.exr') * dim * kelvin(7600)), f'{out}/{n}-detail.webp', 86)
# square thumbnails, cropped round the object
CROP = {'tor': (.44, .5, 1), 'saeule': (.5, .52, .95), 'halm': (.5, .45, 1), 'mond': (.52, .56, .8), 'lot': (.5, .5, .95), 'falte': (.45, .5, 1), 'kelch-bronze-1': (.655, .53, .95)}
for n, (cx, cy, z) in CROP.items():
    p = f'{out}/{n}.webp' if 'kelch' in n else f'{out}/{n}-lit.webp'
    if not os.path.exists(p): continue
    im = Image.open(p); r = min(im.size) * z / 2; x = min(max(cx * im.width, r), im.width - r); y = min(max(cy * im.height, r), im.height - r)
    im.crop((round(x - r), round(y - r), round(x + r), round(y + r))).resize((200, 200), Image.LANCZOS).save(f'{out}/thumb-{n.split("-")[0]}.webp', quality=84)
if os.path.exists(out + '/hero.webp'):
    im = Image.open(out + '/hero.webp').convert('RGB'); h = round(im.width * 630 / 1200); y = (im.height - h) // 3
    im.crop((0, y, im.width, y + h)).resize((1200, 630), Image.LANCZOS).save(out + '/share.jpg', quality=86)
