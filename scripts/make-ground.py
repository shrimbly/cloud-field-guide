#!/usr/bin/env python3
"""Makes the countryside under the clouds: python3 scripts/make-ground.py

One square of invented land, 40.96 km across, that repeats without a seam. Rivers
follow the fall of the land, woods keep to slopes and streams, fields are laid
out in parishes, and roads join the villages. Every size is real, since the land
is there to be compared with the clouds. Needs numpy and opencv.

  land.jpg    colour, 10 m a pixel
  cover.png   red: 0 water, 128 open, 255 trees. green: lamps at night
  height.dat  1024 x 1024 heights, 16 bit, in 1/100 m
  crowns.webp close detail, 640 m across. red: tree crowns, green: grass, blue: mottle
"""
import heapq, math, os, sys, time
import cv2
import numpy as np

N, L = 4096, 40960.          # pixels and metres
M = L / N
HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'ground')
rng = np.random.default_rng(11)
F = np.float32
sat = lambda x: np.clip(x, 0, 1)
def step(a, b, x):
    k = sat((x - a) / (b - a)); return k * k * (3 - 2 * k)
def noise(n, big, small, slope, seed):
    """Noise that repeats, from waves between two lengths in pixels. Mean 0, deviation 1."""
    r = np.random.default_rng(seed)
    f = np.hypot(np.fft.fftfreq(n)[:, None], np.fft.rfftfreq(n)[None])
    f[0, 0] = 1
    a = np.where((f >= 1 / big) & (f <= 1 / small), f ** -slope, 0)
    x = np.fft.irfft2(np.fft.rfft2(r.standard_normal((n, n))) * a, (n, n))
    return (x / x.std()).astype(F)
def grow(x, n):
    """Enlarge a map that repeats."""
    k = n // x.shape[0]; p = 4
    y = cv2.resize(np.pad(x, p, 'wrap'), None, fx=k, fy=k, interpolation=cv2.INTER_CUBIC)
    return y[p * k:-p * k, p * k:-p * k]
def blur(x, s):
    p = int(s * 4) + 1
    return cv2.GaussianBlur(np.pad(x, p, 'wrap'), (0, 0), s)[p:-p, p:-p]
def far(mask):
    """Distance to a mask, in pixels, across the seam."""
    p = mask.shape[0] // 4
    d = cv2.distanceTransform((~np.pad(mask, p, 'wrap')).astype(np.uint8), cv2.DIST_L2, 5)
    return d[p:-p, p:-p]
def chance(*ids):
    """A fixed random number for whole-number labels."""
    h = np.zeros(np.broadcast(*ids).shape, np.uint32)
    for i, v in enumerate(ids):
        h = (h ^ (np.asarray(v).astype(np.int64) & 0xffffffff).astype(np.uint32)) * np.uint32(2654435761 + 2 * i)
        h ^= h >> np.uint32(15)
    h = h * np.uint32(2246822519); h ^= h >> np.uint32(13)
    return (h & np.uint32(0xffffff)).astype(F) / F(0xffffff)
def draw(canvas, pts, width, colour=1.):
    """A smooth line through points in pixels, repeated over the seam."""
    pts = np.asarray(pts, float); n = canvas.shape[0]
    for ox in (-n, 0, n):
        for oy in (-n, 0, n):
            q = pts + (ox, oy)
            if q.max(0).min() < -20 or q.min(0).max() > n + 20: continue
            cv2.polylines(canvas, [np.round(q * 16).astype(np.int32)], False, colour, max(1, int(round(width))), cv2.LINE_AA, 4)
def smooth(p, times):
    p = np.asarray(p, float)
    for _ in range(times):
        q = p.copy(); q[1:-1] = (p[:-2] + 2 * p[1:-1] + p[2:]) / 4; p = q
    return p
t0 = time.time()
def said(what): print(f'{time.time() - t0:5.1f}s {what}', flush=True)

# ---- The lie of the land: a plain, a wide valley and a belt of hills ---------------
n = 512
roll = noise(n, 512, 6, 1.9, 1); hills = noise(n, 90, 3, 1.75, 2)
belt = step(-.1, 1.3, noise(n, 512, 130, 1.5, 3))
# Low hills nearly everywhere, 2 to 5 km across, and higher ground with ridges in the belt.
swell = noise(n, 62, 20, 1.3, 17); ridge = 1 - np.abs(noise(n, 80, 5, 1.7, 18)).clip(0, 2) / 2
H = 34 * roll + 20 * (swell + .25 * swell ** 2) * step(-1.6, .6, noise(n, 512, 90, 1.2, 19)) + belt * (70 + 140 * ridge ** 1.4 + 34 * hills) + 6 * noise(n, 40, 2, 1.4, 4)
H -= H.min()
level = np.quantile(H, .045)                      # the lakes
# Fill the hollows from the lakes up, and note which way water leaves each cell.
filled = np.full((n, n), np.inf); down = np.full(n * n, -1, np.int64); order = []
heap = [(level, int(i)) for i in np.flatnonzero(H.ravel() <= level)]
h1 = H.ravel().astype(float).tolist(); f1 = [math.inf] * (n * n)
for _, i in heap: f1[i] = level
heapq.heapify(heap)
wobble = rng.random(n * n).tolist()
while heap:
    z, i = heapq.heappop(heap); order.append(i)
    y, x = divmod(i, n)
    for dy, dx in ((0, 1), (1, 0), (0, -1), (-1, 0), (1, 1), (1, -1), (-1, 1), (-1, -1)):
        j = (y + dy) % n * n + (x + dx) % n
        if f1[j] == math.inf:
            f1[j] = max(h1[j], z + .02 + .05 * wobble[j]); down[j] = i
            heapq.heappush(heap, (f1[j], j))
water = np.ones(n * n)
for i in reversed(order):
    if down[i] >= 0: water[down[i]] += water[i]
said('water')
lake = (H <= level)
# Streams as lines, from their source to the water they join.
k = N // n
lines, head = [], 260                              # cells of 80 m that feed a stream
feeds = {}
for i in order:
    if water[i] >= head and down[i] >= 0: feeds.setdefault(down[i], []).append(i)
starts = [(i, down[i]) for i in order if down[i] >= 0 and water[i] >= head and (H.ravel()[down[i]] <= level or i != max(feeds[down[i]], key=lambda c: water[c]))]
for i, first in starts:
    path = [first, i]
    while path[-1] in feeds: path.append(max(feeds[path[-1]], key=lambda c: water[c]))
    if len(path) < 7: continue
    p = np.array([(c % n, c // n) for c in path], float)
    p[1:] = p[0] + np.cumsum((np.diff(p, axis=0) + n / 2) % n - n / 2, axis=0)
    w = np.array([water[c] for c in path]); fixed = p[0].copy()
    p = smooth(p, 5)
    s = np.arange(len(p)) * 1.
    q = np.linspace(0, len(p) - 1, len(p) * 6)
    p = np.stack([np.interp(q, s, p[:, 0]), np.interp(q, s, p[:, 1])], 1); w = np.interp(q, s, w)
    # Large rivers on flat land swing from side to side.
    side = np.gradient(p, axis=0)[:, ::-1] * (1, -1); side /= np.hypot(*side.T)[:, None] + 1e-6
    size = .25 + .9 * step(1500, 16000, w)
    ph = np.cumsum(.42 / (1 + size) * (1 + .5 * np.sin(q * .31 + i)))
    p += side * (np.sin(ph) * (.5 + .5 * np.sin(q * .13 + i * .7)) * size * step(0, 3, q) )[:, None]
    lines.append((smooth(p, 3) * k + k / 2, w))
river = np.zeros((N, N), F)
for p, w in lines:
    for a in range(0, len(p) - 1, 8):
        draw(river, p[a:a + 9], .55 * (w[a] / head) ** .52)
lakes = step(-1.2, 1.2, grow((level - H).astype(F), N) + .7 * noise(N, 60, 4, 1.2, 5)); wet = np.maximum(river, lakes)
off = far(wet > .5) * M                            # metres from water
said(f'{len(lines)} streams')
H = (H - level).astype(F).clip(0); near = np.asarray(cv2.resize(off, (n, n), interpolation=cv2.INTER_AREA))
H = H * (.3 + .7 * step(0, 1500, near)) + 3 * step(0, 300, near)
H = blur(H, 1.1)
high = grow(H, 1024).clip(0)
gy, gx = [(np.roll(high, -1, a) - np.roll(high, 1, a)) / 80 for a in (0, 1)]
steep = grow(np.hypot(gx, gy), N); tall = grow(high, N)
said(f'heights to {high.max():.0f} m, slopes to {np.hypot(gx, gy).max():.2f}')

# ---- Parishes, each with fields laid out its own way -----------------------------
yy, xx = np.mgrid[0:N, 0:N].astype(F) * F(M)
# Hollows are damp and green, tops are thin and pale.
stand = grow(high - blur(high, 9), N); hollow = sat(-stand / 45); top = sat(stand / 60)
bend = [grow(noise(1024, 256, 24, 1.6, s), N) * 34 for s in (6, 7)]
px, py = xx + bend[0], yy + bend[1]
G = 18; cell = L / G
pts = (rng.random((G, G, 2)) * .8 + .1).astype(F)
best, second, who, ux, uy = [np.full((N, N), v, F) for v in (1e9, 1e9, 0, 0, 0)]
ci, cj = np.floor(px / cell).astype(int), np.floor(py / cell).astype(int)
for dj in (-1, 0, 1):
    for di in (-1, 0, 1):
        a, b = ci + di, cj + dj
        o = pts[b % G, a % G]
        x, y = px - (a + o[..., 0]) * F(cell), py - (b + o[..., 1]) * F(cell)
        d = np.hypot(x, y); new = d < best
        second = np.where(new, best, np.minimum(second, d))
        who = np.where(new, (b % G) * G + a % G, who); ux = np.where(new, x, ux); uy = np.where(new, y, uy); best = np.minimum(best, d)
who = who.astype(int); border = (second - best) * .5
turn = (rng.random(G * G) * math.pi).astype(F)[who]
wide = (170 + 260 * rng.random(G * G)).astype(F)[who]; long = (280 + 420 * rng.random(G * G)).astype(F)[who]
u, v = np.cos(turn) * ux + np.sin(turn) * uy, np.cos(turn) * uy - np.sin(turn) * ux
def strip(x, size, *key):
    """Uneven strips: the label of each and how far away its edge is."""
    i = np.floor(x / size)
    at = lambda j: (j + .62 * (chance(j, *key) - .5)) * size
    lo = at(i); i = np.where(x < lo, i - 1, i); hi = at(i + 1); i = np.where(x >= hi, i + 1, i)
    a, b = at(i), at(i + 1)
    return i.astype(int), np.minimum(x - a, b - x), b - a
i, eu, w = strip(u, wide, who)
j, ev, l = strip(v, long, i, who, who * 0 + 5)
split = chance(i, j, who, who * 0 + 9) < .3; half = np.floor(v / (l * .5)) * split
edge = np.minimum(np.minimum(eu, ev), border)
field = [i, j, who, half.astype(int)]
r1, r2, r3 = [chance(*field, who * 0 + s) for s in (21, 22, 23)]
said('fields')

# ---- What grows there -------------------------------------------------------------
fine = np.tile(noise(1024, 40, 2, .8, 8), (4, 4)); mid = grow(noise(1024, 200, 5, 1.2, 9), N)
C = lambda *c: np.array(c, F)
crops = np.stack([C(92, 106, 58), C(80, 98, 52), C(104, 114, 66), C(68, 90, 46), C(116, 120, 72), C(156, 143, 98), C(174, 158, 112), C(118, 98, 74), C(98, 84, 65), C(136, 128, 84), C(86, 104, 50), C(146, 142, 72)])
odds = np.cumsum([.15, .14, .12, .12, .1, .08, .07, .05, .05, .06, .04, .02])
kind = np.searchsorted(odds / odds[-1], ((r1 * .62 + chance(who, who * 0 + 51) * .38 - .19 * .38) .clip(0, 1)).ravel()).reshape(N, N).clip(0, 11)
crops = crops * .72 + C(100, 105, 66) * .28
land = crops[kind] * (.9 + .2 * r2)[..., None]
# Rows and tramlines along the field, damp patches, and bare corners.
along = np.where(r3 < .5, u, v)
land *= (1 + .035 * np.sin(along * 2 * math.pi / 48) * (kind > 3) + .035 * fine + .06 * mid)[..., None]
pasture = step(70, 190, tall) * .75 + (kind < 3) * .15
land += (np.stack([98 + 9 * mid, 103 + 6 * mid, 60 + 5 * mid], -1) - land) * sat(pasture)[..., None] * .8

land *= (1 - .2 * hollow + .16 * top)[..., None]
wood = .85 * noise(N // 4, 256, 14, 1.3, 12).repeat(4, 0).repeat(4, 1) * .8 + 4.2 * steep + .7 * (r2 - .5) + .05 * fine - .5 * step(500, 60, off) * 0
forest = step(1.02, 1.12, wood) * step(20, 45, off)
hedge = step(9, 4, edge + 2.2 * fine) * (chance(i, who, who * 0 + 31) * .5 + .5 * step(-.4, .5, fine + mid * .5) > .42) * (1 - .8 * step(110, 210, tall))
hedge = np.maximum(hedge, step(34, 14, off + 7 * fine) * step(-.7, .3, mid + .5 * fine) * (off > 6))
copse = step(1.75, 1.95, grow(noise(1024, 26, 8, .4, 14), N) + .2 * fine)
trees = np.maximum(np.maximum(forest, copse), hedge * .9)
said('woods')

# ---- Villages, and roads between them ----------------------------------------------
flat = blur(steep, 12); homes = []
for size, count, gap in ((1250, 3, 11000), (620, 5, 6000), (290, 26, 3300)):
    tries = 0
    while count and tries < 9000:
        tries += 1
        c = rng.random(2) * L; x, y = (c / M).astype(int)
        if off[y, x] < 60 + size * .25 or off[y, x] > (900 if size > 400 else 2600) or flat[y, x] > .06: continue
        if any(np.hypot(*((c - q + L / 2) % L - L / 2)) < (gap + s * 2) * (.6 if s != size else 1) for q, s in homes): continue
        homes.append((c, size)); count -= 1
said(f'{len(homes)} villages')
road, lane = np.zeros((N, N), F), np.zeros((N, N), F)
def link(a, b, canvas, w, sway):
    d = (b - a + L / 2) % L - L / 2; dist = np.hypot(*d); m = max(6, int(dist / 60)); s = np.linspace(0, 1, m)
    f = rng.random(4) * 6.3
    off_ = sway * dist * np.sin(s * math.pi) * (np.sin(s * dist / 1500 + f[0]) * .6 + .5 * np.sin(s * dist / 640 + f[1]) * .5)
    p = a + d * s[:, None] + off_[:, None] * np.array([-d[1], d[0]]) / dist
    draw(canvas, p / M, w)
near2 = lambda a, b: np.hypot(*((a - b + L / 2) % L - L / 2))
seen = set()
for a, (c, s) in enumerate(homes):
    order_ = sorted((near2(c, q), b) for b, (q, _) in enumerate(homes) if b != a)
    for d, b in order_[:3 if s < 400 else 5]:
        if (key := (min(a, b), max(a, b))) in seen: continue
        seen.add(key); link(homes[key[0]][0], homes[key[1]][0], road, 1, .045)
lane = step(7, 3, border) * (chance(who, who * 0 + 41) < .75)
# One motorway across the whole square, joined to itself at the seam.
s = np.linspace(0, 1, 700); mw = np.stack([s * N, N * (.36 + .05 * np.sin(2 * math.pi * s) + .022 * np.sin(6 * math.pi * s + 1))], 1)
big = np.zeros((N, N), F); draw(big, mw, 5); verge = np.zeros((N, N), F); draw(verge, mw, 8); median = np.zeros((N, N), F); draw(median, mw, 1)

town = np.zeros((N, N), F); roofs = np.zeros((N, N, 3), F); green = np.zeros((N, N), F); street = np.zeros((N, N), F); built = np.zeros((N, N), F)
tones = np.stack([C(128, 84, 66), C(142, 96, 74), C(112, 78, 66), C(120, 114, 108), C(146, 140, 132), C(98, 94, 92), C(178, 172, 164)])
for c, size in homes:
    r = int(size * 1.9 / M); cx, cy = (c / M).astype(int)
    iy, ix = np.ix_((np.arange(-r, r) + cy) % N, (np.arange(-r, r) + cx) % N)
    y, x = np.mgrid[-r:r, -r:r].astype(F) * F(M)
    # Houses spread out along the roads.
    pull = blur(road[iy, ix], 9) * 9
    d = np.hypot(x, y) / size + .16 * mid[iy, ix] + .05 * fine[iy, ix] - .55 * pull.clip(0, 1) * step(1.7, .9, np.hypot(x, y) / size)
    core = step(1.0, .9, d) * (off[iy, ix] > 25)
    a = rng.random() * 3 + .25 * np.sin(x / size * 2) ; X, Y = np.cos(a) * x + np.sin(a) * y, np.cos(a) * y - np.sin(a) * x
    st = np.minimum(np.abs((X + 45) % 90 - 45), np.abs((Y + 75) % 150 - 75)) < 6
    bx, by = np.floor(X / 20).astype(int), np.floor(Y / 20).astype(int); h, g = chance(bx, by), chance(bx, by, by * 0 + 3)
    dense = step(.75, .1, d); has = (h < .52 + .4 * dense) & ~st & (np.minimum(X % 20, Y % 20) > 3)
    shed = (chance(np.floor(X / 90).astype(int), np.floor(Y / 75).astype(int), bx * 0 + 7) < (.16 if size > 500 else .03)) & (d > .55) & ~st
    col = tones[(g * 7).astype(int).clip(0, 6)]; col = np.where(shed[..., None], C(176, 178, 180) * (.8 + .3 * chance(np.floor(X / 90).astype(int), np.floor(Y / 75).astype(int)))[..., None], col)
    land[iy, ix] = land[iy, ix] * (1 - core[..., None]) + core[..., None] * np.where((has | shed)[..., None], col, np.where(st[..., None], C(128, 126, 122), C(92, 100, 66)))
    trees[iy, ix] = trees[iy, ix] * (1 - core) + core * ((g > .62) & ~has & ~st & ~shed) * .8
    town[iy, ix] = np.maximum(town[iy, ix], core); street[iy, ix] = np.maximum(street[iy, ix], core * st * (.55 + .45 * dense))
said('houses')

# ---- Put together ------------------------------------------------------------------
def lay(mask, colour):
    global land
    land += (colour - land) * mask[..., None]
dark = np.stack([50 + 5 * fine + 5 * mid + 14 * (r3 - .5), 66 + 5 * fine + 5 * mid + 10 * (r3 - .5), 37 + 3 * fine + 3 * mid], -1)
lay(trees, dark)
bare = (1 - wet) * (1 - .6 * forest)
lay(np.maximum(lane * .75 * (1 - town), 0) * bare, C(148, 140, 122)); lay(sat(road) * (1 - town * .3), C(134, 131, 126))
lay(verge, C(92, 100, 62)); lay(big, C(138, 137, 135)); lay(median * .8, C(96, 100, 74))
shore = step(40, 8, off) * lakes.max() * (1 - river.clip(0, 1)) * step(-2, 3, grow((-H + 9).astype(F), N)) * .35
lay(shore, C(150, 140, 112))
trees = trees * (1 - np.maximum(np.maximum(sat(road), verge), lane * .8)) * (1 - wet)
lay(sat(wet), np.stack([44 + 3 * mid, 58 + 3 * mid, 58 + 2 * mid], -1))
lamps = np.zeros((N, N), F)
spots = np.random.default_rng(5).random((N, N)).astype(F)
lamps += street * (spots < .3) + town * (spots > .985) * 1. + sat(road) * (1 - town) * (spots < .02) * .8 + big * (spots < .09)
farm = np.random.default_rng(6).random((N, N)); lamps += (farm < 1.6e-5 * (1 - forest))
cover = .5 * (1 - sat(wet)) + .5 * sat(trees)
os.makedirs(HERE, exist_ok=True)
cv2.imwrite(f'{HERE}/land.jpg', land.clip(0, 255).astype(np.uint8)[..., ::-1], [cv2.IMWRITE_JPEG_QUALITY, 90])
cv2.imwrite(f'{HERE}/cover.png', np.stack([np.zeros((N, N)), 255 * sat(lamps), np.round(cover * 31) / 31 * 255], -1).astype(np.uint8))
(high * 100).round().clip(0, 65535).astype('<u2').tofile(f'{HERE}/height.dat')

# Crowns of 7 to 12 m, some 640 m of them.
n = 1024; y, x = np.mgrid[0:n, 0:n].astype(F); crowns = np.zeros((n, n), F); g = 72; c = n / g
o = rng.random((g, g, 3)).astype(F); a0, b0 = np.floor(x / c).astype(int), np.floor(y / c).astype(int)
for dj in (-1, 0, 1):
    for di in (-1, 0, 1):
        a, b = a0 + di, b0 + dj; p = o[b % g, a % g]
        d = np.hypot(x - (a + p[..., 0]) * c, y - (b + p[..., 1]) * c) / (c * (.62 + .4 * p[..., 2]))
        crowns = np.maximum(crowns, np.sqrt((1 - d * d).clip(0)) * (.6 + .4 * p[..., 2]))
grass = noise(n, 60, 2, .6, 15); mott = noise(n, 400, 8, 1.2, 16)
cv2.imwrite(f'{HERE}/crowns.webp', (sat(np.stack([.5 + .17 * mott, .5 + .17 * grass, crowns], -1)) * 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 101])
said('done')
