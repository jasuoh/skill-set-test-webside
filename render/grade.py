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
    n, g, _ = os.path.basename(f).split('.')
    if n in NAMES: save(np.clip(load(f) / 4, 0, 1) ** (1 / 3), f'{out}/pass/{NAMES[n]}-{g}.webp', 94)
for n, (lw, k, dim, day) in LOOK.items():
    try: L, D = load(f'{src}/{n}.lit.exr'), load(f'{src}/{n}.day.exr')
    except Exception: continue
    for tag, a in (('lit', L * lw * kelvin(k) + D * dim * kelvin(7600)), ('day', D * day * kelvin(6500))):
        save(tone(a), f'{out}/{n}-{tag}.webp', 84); save(tone(a), f'{out}/{n}-{tag}-s.webp', 80, 640)
