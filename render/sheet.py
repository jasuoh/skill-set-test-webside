import sys, glob, os, numpy as np
from PIL import Image
from lightmix import *
d = sys.argv[1]; names = sorted({os.path.basename(f).split('.')[0] for f in glob.glob(d + '/*.exr')})
if len(sys.argv) > 3: names = sys.argv[3].split(',')
ims = []
for n in names:
    P = {os.path.basename(f).split('.')[1]: load(f) for f in glob.glob(f'{d}/{n}.*.exr')}
    mixes = []
    if n == 'hero':
        mixes = [{**{f'arc{i}': (1, 3300) for i in range(6)}, 'day': (.5, 7500)}, {'arc3': (1.3, 3300), 'arc2': (.5, 3300), 'arc4': (.25, 3300), 'day': (.5, 7500)}, {'day': (1, 7000)}]
    elif 'lamp' in P: mixes = [{'sky': (1, 7000), 'sun0': (1, 5400)}, {'sky': (.6, 7000), 'sun2': (1, 3800), 'lamp': (.3, 3300)}, {'sky': (.12, 11000), 'lamp': (1, 3300)}]
    else: mixes = [{'lit': (1, 3300), 'day': (.25, 7000)}, {'day': (1.2, 6500)}]
    for m in [m for m in mixes if any(k in P for k in m)]:
        a = sum(P[k] * w * kelvin(K) for k, (w, K) in m.items() if k in P)
        im = Image.fromarray((tone(a) * 255).astype('uint8')); im.thumbnail((640, 420)); ims.append(im)
W = 1960; x = y = rh = 0; sheet = Image.new('RGB', (W, 3000))
for im in ims:
    if x + im.width > W: x = 0; y += rh + 6; rh = 0
    sheet.paste(im, (x, y)); x += im.width + 6; rh = max(rh, im.height)
sheet.crop((0, 0, W, y + rh)).save(sys.argv[2])
