#!/usr/bin/env python3
"""Makes the maps in ground/ as small as they get without changing a pixel of them:

  python3 scripts/pack.py

Run it last, after make-land.py, make-first.py and make-small.py. Then put MAPS in
ground.mjs up by one. Needs numpy, Pillow and mozjpeg-lossless-optimization.
"""
import io, pathlib
import mozjpeg_lossless_optimization as mozjpeg
import numpy as np
from PIL import Image
G = pathlib.Path(__file__).parent.parent / 'ground'
pixels = lambda b: np.asarray(Image.open(io.BytesIO(b)).convert('RGB'))
def webp(b):
    out = io.BytesIO()
    Image.open(io.BytesIO(b)).convert('RGB').save(out, 'WEBP', lossless=True, quality=100, method=6)
    return out.getvalue()
for f in sorted([*G.glob('*.jpg'), *G.glob('*.webp')]):
    if f.stem.endswith('-first'): continue
    old = f.read_bytes(); new = mozjpeg.optimize(old) if f.suffix == '.jpg' else webp(old)
    if len(new) >= len(old): continue
    assert np.array_equal(pixels(old), pixels(new)), f
    f.write_bytes(new); print(f.name, len(old), '->', len(new))
