# A light version of the ground, shown until the full one has come (see ground.mjs).
# Run it after make-land.py or make-ground.py. Needs opencv, numpy and cwebp.
import cv2, pathlib, subprocess, tempfile
import numpy as np
from heights import pack, unpack
G = pathlib.Path(__file__).parent.parent / 'ground'
for f, size, quality in (('near.jpg', 1024, 60), ('far.jpg', 768, 60), ('near-cover.webp', 1024, 55), ('far-cover.webp', 768, 55), ('crowns.webp', 256, 60)):
    with tempfile.NamedTemporaryFile(suffix='.png') as t:
        cv2.imwrite(t.name, cv2.resize(cv2.imread(str(G / f)), (size, size), interpolation=cv2.INTER_AREA))
        subprocess.run(['cwebp', '-quiet', '-m', '6', '-q', str(quality), t.name, '-o', str(G / (f.split('.')[0] + '-first.webp'))], check=True)
# A quarter of the heights each way, in steps of 0.8 m.
for f in ('near', 'far'):
    h = unpack((G / f'{f}.gz').read_bytes()); n = len(h)
    h = (h.reshape(n // 4, 4, n // 4, 4).mean((1, 3)) / 16).round().astype(np.uint32) * 16
    (G / f'{f}-first.gz').write_bytes(pack(h))
