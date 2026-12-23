# Used by make-loading.mjs: from the frames of a cloud forming to one picture with three
# parts, from the top: its colour, how solid it is, and when each part of it forms.
import glob, os, subprocess, sys
import numpy as np
from PIL import Image
src, out = sys.argv[1:3]
BOX = (330 / 1440, 236 / 990, 1180 / 1440, 594 / 990)   # the part of the view that is kept; see FILM in core.mjs
load = lambda f: np.asarray(Image.open(f).convert('RGBA')).astype(np.float32) / 255
def soften(a, r):
    n = int(3 * r) + 1; g = np.exp(-np.arange(-n, n + 1) ** 2 / (2 * r * r)).astype(np.float32); g /= g.sum()
    for axis in (0, 1):
        p = np.pad(a, [(n, n) if i == axis else (0, 0) for i in range(a.ndim)], 'edge')
        a = sum(w * p.take(range(i, i + a.shape[axis]), axis) for i, w in enumerate(g))
    return a
sky, names = load(f'{src}/sky.png')[..., :3], sorted(glob.glob(f'{src}/[0-9]*.png'))
h, w = sky.shape[:2]
x0, y0, x1, y1 = [round(v * s) for v, s in zip(BOX, (w, h, w, h))]
frames = np.stack([1 - load(f)[y0:y1, x0:x1, 3] for f in names])   # alpha in a frame is the light that passes through
last, solid = load(names[-1])[y0:y1, x0:x1], frames[-1]
lit = np.clip(last[..., :3] - sky[y0:y1, x0:x1] * last[..., 3:], 0, 1)     # colour times solid
# Its colour, spread past its edge, so that nothing dark or blue gets in there.
colour, known = lit.copy(), solid[..., None].copy()
for r in (1.5, 4, 12, 40):
    a, b = soften(lit, r), soften(solid[..., None], r)
    left = np.clip(1 - known / .9, 0, 1); share = left * np.clip(b / .05, 0, 1)
    colour, known = colour + a * share, known + b * share
colour = np.clip(colour / np.maximum(known, 1e-3), 0, 1)
# When: the last moment at which a pixel had less than half of what it has in the end.
n = len(names); half = frames < .5 * solid
at = n - 1 - np.argmax(half[::-1], 0); at[~half.any(0)] = 0
when = np.clip((at + 1) / n, 0, 1).astype(np.float32); when[solid < .02] = 1
when = soften(when, 2.4)
grey = lambda a: np.repeat(a[..., None], 3, 2)
whole = np.concatenate([colour, grey(solid), grey(when)], 0)
png = f'{src}/whole.png'; Image.fromarray((whole * 255).round().astype(np.uint8)).save(png)
subprocess.run(['cwebp', '-quiet', '-q', '80', '-m', '6', '-sharp_yuv', png, '-o', out + '.webp'], check=True)
print(os.path.basename(out), whole.shape[1::-1], os.path.getsize(out + '.webp') // 1024, 'KB')
