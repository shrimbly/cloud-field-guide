#!/usr/bin/env python3
"""Makes the Wairarapa under the clouds, from LINZ map data:

  python3 scripts/make-land.py FOLDER

FOLDER holds photo.npy and dem.npy: the LINZ satellite photos (New Zealand 10m
Satellite Imagery 2024-2025) and heights (New Zealand Contour-Interpolated 8m
DEM), both CC BY 4.0, put together 10 m a pixel in NZTM2000 with mosaic.py there.
Needs numpy and opencv. Every map has its south-west corner first.

  near.jpg, far.jpg    colour: 40.96 km at 10 m a pixel, 147.456 km at 48 m
  near-cover.png, far-cover.png    red: 0 water, 128 open, 255 trees. green: lamps
  near.gz, far.gz      heights in 1/20 m above -10 m, each row less the one before
"""
import gzip, os, sys, time
import cv2
import numpy as np
F = np.float32
SRC = sys.argv[1]; HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'ground')
W, N = 1756000, 5514000                     # of the mosaic, metres in NZTM2000
MAPS = {'near': (1828000, 5469000, 40960, 4096, 2048), 'far': (1817000, 5440200, 147456, 3072, 1536)}
t0 = time.time()
said = lambda *a: print(f'{time.time() - t0:5.1f}s', *a, flush=True)
sat = lambda x: np.clip(x, 0, 1)
def step(a, b, x): k = sat((x - a) / (b - a)); return k * k * (3 - 2 * k)
blur = lambda x, s: cv2.GaussianBlur(x, (0, 0), s)

photo = np.load(f'{SRC}/photo.npy'); dem = np.load(f'{SRC}/dem.npy')
none = (dem < -100); dem[none] = 0
none_photo = photo.max(2) == 0
rgb = photo.astype(F); r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
# ---- Water: the sea and the lakes are where the heights are dead flat -------------
flat = (np.abs(np.diff(dem, axis=1, append=dem[:, -1:])) + np.abs(np.diff(dem, axis=0, append=dem[-1:])) < .002).astype(np.uint8)
n, lab, stat, _ = cv2.connectedComponentsWithStats(cv2.morphologyEx(flat, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8)))
grey = rgb.max(2) - rgb.min(2) < 26
green = g - (r + b) / 2
keep = np.zeros(n, bool)
for k in range(1, n):
    if stat[k, 4] < 700: continue
    x, y, w, h = stat[k, :4]; m = lab[y:y + h, x:x + w] == k
    # Flat land that is only level paddocks is green and bright.
    keep[k] = stat[k, 4] > 60000 or (np.median(g[y:y + h, x:x + w][m]) < 62 and np.median(green[y:y + h, x:x + w][m]) < 24)
still = keep[lab] | none
# Narrow water shows as dark and bluish in the photos.
stream = (rgb.sum(2) < 150) & (b > r * 1.12) & (b > g * .72) & (dem < 160)
stream = cv2.morphologyEx(stream.astype(np.uint8), cv2.MORPH_OPEN, np.ones((2, 2), np.uint8)) > 0
wet = np.maximum(blur(still.astype(F), .8), blur((stream).astype(F), .6) * .9)
said('water', round(float(still.mean()), 3), 'streams', round(float((stream & ~still).mean()), 5))
# ---- Trees: dark green, rougher than grass -----------------------------------------
lum = .3 * r + .59 * g + .11 * b
wood = step(60, 46, blur(lum, .7)) * (1 - wet) * step(-6, 2, green)
# ---- Towns: bright and grey, and a lot of it together --------------------------------
TOWNS = [(1823700, 5463200, 3600), (1810800, 5456700, 1700), (1805300, 5450200, 1300), (1794900, 5446300, 1200), (1806200, 5434700, 1400),
  (1828700, 5497400, 700), (1764500, 5441000, 4500), (1761000, 5435000, 4500), (1774500, 5445500, 4500), (1768000, 5470000, 5500), (1772500, 5475500, 4000),
  (1781500, 5485500, 2500), (1793000, 5500000, 3000), (1757500, 5444500, 4500), (1762500, 5432500, 4000)]
yy, xx = np.mgrid[0:dem.shape[0], 0:dem.shape[1]].astype(F)
near_town = np.zeros(dem.shape, F)
for e, no, size in TOWNS:
    j, i = (e - W) / 10, (N - no) / 10; s = int(size / 10 * 1.3); a, c = max(0, int(i) - s), max(0, int(j) - s)
    q = np.s_[a:int(i) + s, c:int(j) + s]
    near_town[q] = np.maximum(near_town[q], step(size / 10 * 1.25, size / 10 * .8, np.hypot(xx[q] - j, yy[q] - i)))
hard = (step(92, 122, lum) * step(40, 16, np.abs(green))).astype(F)
town = near_town * step(.12, .3, blur(hard, 7)) * (1 - wet)
said('towns')
# ---- Colour -------------------------------------------------------------------------
# The photos are more vivid than the land looks from the air, and hold the shade of
# the hour they were taken. The shade of the slopes is mostly taken out, since the
# viewer lights the land itself.
gy, gx = np.gradient(blur(dem, 1.2), 10)
slope_n = 1 / np.sqrt(1 + gx * gx + gy * gy)
sun = np.array([np.sin(np.radians(62)), np.cos(np.radians(62))]) * np.cos(np.radians(48)); up = np.sin(np.radians(48))
shade = (up - gx * sun[0] + gy * sun[1]) * slope_n / up
fix = np.clip(1 / np.clip(shade, .45, 1.7), .7, 1.6) ** .6
fix = np.where(wet > .3, 1, fix)[..., None]
c = (rgb * fix).clip(0, 255)
l = (c @ np.array([.3, .59, .11], F))[..., None]
c = l + (c - l) * np.array([.62, .62, .62], F)
c = 255 * (c / 255).clip(0, 1) ** .82
c *= np.array([1.17, .98, .86], F)
c = np.where((wet > .5)[..., None], .45 * c + .55 * np.array([34, 52, 58], F), c)
said('colour, mean of the land', c[wet < .1].mean(0).round())
spots = np.random.default_rng(5).random(dem.shape).astype(F); farms = np.random.default_rng(6).random(dem.shape)
lamps = town * (spots < .05) + (farms < 5e-5) * (dem < 400) * (1 - wood) * (wet < .1)
cover = .5 * (1 - sat(wet)) + .5 * sat(wood) * (1 - town * .5)

SEA = np.array([14, 32, 47], F)
# Out at sea the photos differ from one to the next. There the water has one colour.
shore = cv2.distanceTransform(cv2.morphologyEx((none | none_photo).astype(np.uint8), cv2.MORPH_OPEN, np.ones((9, 9), np.uint8)), cv2.DIST_L2, 5)
c += (SEA - c) * step(60, 330, shore)[..., None]
os.makedirs(HERE, exist_ok=True)
for name, (e, no, side, size, rows) in MAPS.items():
    x0, y1 = (e - side / 2 - W) / 10, (N - (no + side / 2)) / 10; n = side // 10
    def cut(a, size, fill):
        m = np.array([[size / n, 0, -x0 * size / n], [0, size / n, -y1 * size / n]])
        small = blur(a, max(.01, .36 * n / size)) if n / size > 1.5 else a
        return cv2.warpAffine(small.astype(F), m, (size, size), flags=cv2.INTER_LINEAR if n / size > .99 else cv2.INTER_CUBIC, borderMode=cv2.BORDER_CONSTANT, borderValue=fill)[::-1]
    outside = np.where(none_photo, 1, 0).astype(F)
    colour, cov, lit, high, out = cut(c, size, tuple(map(float, SEA))), cut(cover, size, 0), cut(lamps, size, 0), cut(dem, rows, 0), cut(outside, size, 1)
    out = step(.02, .5, out)
    if name == 'far':
        # The data ends at Wellington and in the north-east. A ragged coast ends the land there.
        y, x = np.mgrid[0:size, 0:size].astype(F) * (side / size)
        rough = blur(np.random.default_rng(3).standard_normal((size, size)).astype(F), 14); rough = 2600 * rough / rough.std() * .5
        west, east = x + e - side / 2 - W, 1876000 - (x + e - side / 2)
        edge = step(200, 900, np.minimum(west, east) - 1600 + rough)
        out = np.maximum(out, 1 - edge)
        high = high * cv2.resize(edge, (rows, rows), interpolation=cv2.INTER_AREA)
    colour += (SEA - colour) * out[..., None]; cov *= 1 - out; lit *= 1 - out
    if name == 'far': lit = (lit * 1.5).clip(0, 1)
    cv2.imwrite(f'{HERE}/{name}.jpg', colour.clip(0, 255).astype(np.uint8)[..., ::-1].copy(), [cv2.IMWRITE_JPEG_QUALITY, 86])
    cv2.imwrite(f'{HERE}/{name}-cover.png', np.stack([np.zeros((size, size)), 255 * sat(lit), np.round(sat(cov) * 31) / 31 * 255], -1).astype(np.uint8), [cv2.IMWRITE_PNG_COMPRESSION, 9])
    q = ((high + 10) * 20).round().clip(0, 65535).astype('<u2'); d = q.copy(); d[1:] -= q[:-1]
    raw = d.tobytes(); planes = raw[0::2] + raw[1::2]           # low bytes, then high bytes
    with open(f'{HERE}/{name}.gz', 'wb') as f: f.write(gzip.compress(planes, 9, mtime=0))
    said(name, 'top', round(float(high.max())), 'm', *(f'{x} {os.path.getsize(f"{HERE}/{x}") / 1e6:.1f} MB' for x in (f'{name}.jpg', f'{name}-cover.png', f'{name}.gz')))
