"""Shared light maths: Kelvin tint, exposure and tone curve. assets/site.js mirrors these exactly."""
import numpy as np, OpenEXR

def load(p):
    c = OpenEXR.File(p).channels()
    a = c['RGBA'].pixels if 'RGBA' in c else c['RGB'].pixels if 'RGB' in c else np.stack([c[k].pixels for k in 'RGB'], -1)
    return np.nan_to_num(a[..., :3].astype(np.float32))

def kelvin(k):
    t = k / 100
    r = 255 if t <= 66 else 329.7 * (t - 60) ** -.1332
    g = 99.47 * np.log(t) - 161.12 if t <= 66 else 288.12 * (t - 60) ** -.0755
    b = 255 if t >= 66 else 138.52 * np.log(t - 10) - 305.04
    c = (np.clip([r, g, b], 0, 255) / 255) ** 2.2
    return c / (c @ [.2126, .7152, .0722])

def tone(x):
    """Filmic shoulder per channel, with highlights easing toward white, then sRGB-ish gamma."""
    x = np.maximum(x, 0); l = (x @ np.array([.2126, .7152, .0722]))[..., None]
    x = x + (l - x) * np.clip((l - .8) / 6, 0, .75)
    y = (x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14)
    return np.clip(y, 0, 1) ** (1 / 2.2)
