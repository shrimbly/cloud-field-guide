# A light version of the ground, shown until the full one has come (see ground.mjs).
# Run it after make-land.py or make-ground.py. Needs opencv, numpy and cwebp.
import cv2, gzip, pathlib, subprocess, tempfile
import numpy as np
G = pathlib.Path(__file__).parent.parent / 'ground'
for f, size, quality in (('near.jpg', 1024, 60), ('far.jpg', 768, 60), ('near-cover.png', 1024, 55), ('far-cover.png', 768, 55), ('crowns.png', 256, 60)):
    with tempfile.NamedTemporaryFile(suffix='.png') as t:
        cv2.imwrite(t.name, cv2.resize(cv2.imread(str(G / f)), (size, size), interpolation=cv2.INTER_AREA))
        subprocess.run(['cwebp', '-quiet', '-m', '6', '-q', str(quality), t.name, '-o', str(G / (f.split('.')[0] + '-first.webp'))], check=True)
# A quarter of the heights each way, in steps of 0.8 m, laid out as make-land.py does.
for f in ('near', 'far'):
    b = np.frombuffer(gzip.decompress((G / f'{f}.gz').read_bytes()), np.uint8)
    half = b.size // 2; n = int(half ** .5)
    h = np.cumsum((b[:half] + (b[half:].astype(np.uint32) << 8)).reshape(n, n), axis=0) & 65535
    h = (h.reshape(n // 4, 4, n // 4, 4).mean((1, 3)) / 16).round().astype(np.uint32) * 16
    d = np.diff(h, axis=0, prepend=0) & 65535
    (G / f'{f}-first.gz').write_bytes(gzip.compress(np.concatenate([(d & 255).ravel(), (d >> 8).ravel()]).astype(np.uint8).tobytes(), 9, mtime=0))
