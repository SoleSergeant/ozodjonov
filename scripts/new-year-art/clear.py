# Lifts every dish except the plov off the photograph of the cloth. The embroidery repeats, so what lies hidden
# under a dish is taken from the same spot of another circle; the bare cotton keeps its own light.
#   python3 clear.py photos/cloth.webp photos/cloth-plov.webp     (needs Pillow, numpy and scipy; takes a minute and a half)
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as nd
im = Image.open(sys.argv[1]).convert('RGB').resize((2448, 1530), Image.LANCZOS); A = np.asarray(im).astype(np.float32); H, W = A.shape[:2]
S = 2448 / 2420 # the numbers below were measured on a 2420 px wide copy
def disc(x, y, r, dx=0, dy=0, steps=1):
    m = Image.new('L', (W, H)); d = ImageDraw.Draw(m)
    for i in range(steps):
        t = i / max(1, steps - 1); a, b = (x + dx * t) * S, (y + dy * t) * S; d.ellipse((a - r * S, b - r * S, a + r * S, b + r * S), fill=255)
    return np.asarray(m) > 0
PLOV = (549, 701, 311)
things = [(200, 333, 188), (552, 232, 148), (1019, 355, 198), (207, 1076, 178), (616, 1252, 201), (1035, 1252, 190), (846, 97, 64), (1193, 621, 62), (910, 937, 64), (1189, 1023, 62), (320, 1432, 62), (809, 1052, 58), (390, 980, 61), (1072, 787, 101), (965, 725, 40), (1190, 865, 42)]
gone = np.zeros((H, W), bool)
for x, y, r in things: gone |= disc(x, y, r + 5) | disc(x, y, r + 5, 46 + r * .3, 26 + r * .2, 12) # with its shadow
_m = Image.new('L', (W, H)); ImageDraw.Draw(_m).ellipse([v * S for v in (550 - 311, 701 - 318, 550 + 311, 701 + 318)], fill=255); plate = np.asarray(_m) > 0
shade = disc(PLOV[0], PLOV[1], PLOV[2] + 4, 40, 26, 10)
bad = nd.binary_dilation(gone | plate | shade, iterations=9)
# The bare cotton on the right shows longer shadows.
cotton = np.zeros((H, W), bool)
for x, y, r, k in [(1019, 355, 198, 150), (1193, 621, 62, 140), (1072, 787, 101, 270), (1190, 865, 42, 190), (1189, 1023, 62, 140), (1035, 1252, 190, 150)]: cotton |= disc(x, y, r + 9, k, k * .62, 26)
EDGE = 1147 * S; X, Y = np.meshgrid(np.arange(W), np.arange(H)); cotton &= X > EDGE - 14

# ---- one clean circle of the embroidery, with the corners around it
R = 214; N = 2 * R; TX, TY = 422, 427; C0 = (948, 583) # the circle in column 2, row 1
yy, xx = np.mgrid[0:N, 0:N] - R; rad = np.hypot(xx, yy)
def cut(cx, cy, turn=0):
    a = np.deg2rad(turn); px = cx + xx * np.cos(a) - yy * np.sin(a); py = cy + xx * np.sin(a) + yy * np.cos(a)
    p = np.stack([nd.map_coordinates(A[..., c], (py, px), order=1, mode='nearest') for c in range(3)], -1)
    inside = (px >= 1) & (py >= 1) & (px < EDGE - 2) & (py < H - 2)
    ok = inside & (nd.map_coordinates(bad.astype(np.float32), (py, px), order=1, cval=1) < .01)
    if turn: ok &= rad < 203
    return p, ok
# The rings give each circle's middle: the colour at every distance from it, compared with the circle that shows most.
def rings(p, ok):
    k = rad.astype(int); prof = np.stack([np.bincount(k[ok], p[..., c][ok], 400) / np.maximum(1, np.bincount(k[ok], minlength=400)) for c in range(3)], -1)
    n = np.bincount(k[ok], minlength=400); return prof[k], n[k] > 12
def middle(cx, cy, model, known, reach=16):
    top = (-9, cx, cy)
    for step, far in ((4, reach), (1, 4), (.5, 1)):
        _, bx, by = top
        for dy in np.arange(-far, far + .1, step):
            for dx in np.arange(-far, far + .1, step):
                p, ok = cut(bx + dx, by + dy); m = ok & known & (rad < 206)
                if m.sum() < 3000: continue
                e = np.mean([np.corrcoef(p[..., c][m], model[..., c][m])[0, 1] for c in (0, 1)])
                if e > top[0]: top = (e, bx + dx, by + dy)
    return top
model, known = rings(*cut(*C0)); _, *C0 = middle(*C0, model, known, 5); model, known = rings(*cut(*C0))
centre = {}
for i in range(3):
    for j in range(4):
        e, x, y = middle(C0[0] + (i - 2) * TX, C0[1] + (j - 1) * TY, model, known); centre[i, j] = (x, y); print((i, j), round(float(e), 3), x, y, round(cut(x, y)[1].mean(), 3))
# The clean circle. Which way its petals point is measured too, a degree at a time.
tile, have = cut(*C0)
def add(p, ok):
    global tile, have
    m = ok & have
    if m.sum() > 500: p = p * np.clip(tile[m].mean(0) / p[m].mean(0), .75, 1.35)
    inner = np.clip(nd.distance_transform_edt(have) / 7, 0, 1)[..., None]
    tile = np.where((have & ok)[..., None], tile * inner + p * (1 - inner), np.where(have[..., None], tile, p)); have = have | ok
petals = (rad > 40) & (rad < 130)
def agree(p, ok, zone=petals):
    m = ok & have & zone
    return np.corrcoef(p[..., 1][m], tile[..., 1][m])[0, 1] if m.sum() > 1200 else -1
lean = {}
for k in sorted(centre, key=lambda k: -cut(*centre[k])[1].mean()):
    if k == (2, 1): continue
    e, t = max((agree(*cut(*centre[k], t)), t) for t in np.arange(-6, 6.1, 1)); lean[k] = t; print(k, 'petals', round(float(e), 3), t)
    if e > .45:
        p, ok = cut(*centre[k], t); q, okq = cut(*centre[k]); z = rad < 203; add(np.where(z[..., None], p, q), np.where(z, ok, okq))
for n in range(1, 12):
    e, t = max((agree(*cut(*C0, 30 * n + t)), 30 * n + t) for t in np.arange(-4, 4.1, 1))
    print('turned', t, round(float(e), 3), round(have[rad < 200].mean(), 4))
    if e > .4: add(*cut(*C0, t))

# Shadows that came along would repeat in every circle: each spot is lifted to the usual light at its distance from the middle.
k = rad.astype(int)
for _ in range(2):
    dim = nd.gaussian_filter(tile.mean(-1), 7); usual = np.array([np.percentile(dim[k == n], 60) if n < 214 else 0 for n in range(k.max() + 1)]); usual = nd.gaussian_filter1d(usual, 2)
    tile *= np.where(rad < 211, np.clip(usual[k] / np.maximum(dim, 1) - .06, 1, 2.6), 1)[..., None]
# The outer ring has 18 scrolls. Sixty degrees of it, at the top, are whole: they go round six times.
angle = np.rad2deg(np.arctan2(yy, xx)) % 360
def ring_at(r, t): return np.stack([nd.map_coordinates(tile[..., c], (R + r * np.sin(np.deg2rad(t)), R + r * np.cos(np.deg2rad(t))), order=1, mode='nearest') for c in range(3)], -1)
rr = np.arange(152, 212)[:, None] + 0.; start = min(np.arange(240, 246, .25), key=lambda a: np.abs(ring_at(rr, a + np.arange(-1.5, 1.6, .25)[None]) - ring_at(rr, a + 60 + np.arange(-1.5, 1.6, .25)[None])).mean())
part = (angle - start) % 60; outer = rad > 152; whole = ring_at(rad, start + part); f = np.clip((part - 58.5) / 1.5, 0, 1)[..., None]
whole = whole * (1 - f) + ring_at(rad, start + part - 60) * f; w = np.clip((rad - 151) / 3, 0, 1)[..., None]; tile = tile * (1 - w) + whole * w

# ---- the bare cotton: the weave and chalk of the next free part, in the light that falls here
circles = np.full((H, W), 999.)
for x, y in centre.values(): circles = np.minimum(circles, np.hypot(X - x, Y - y))
bare = (circles > 214) | (X > EDGE + 6)
free = ~(gone | cotton | plate | shade) & bare
def light(q, ok, sizes=(14, 40, 110, 300)): # a smooth picture of the light, carried in from what can be seen
    out = np.zeros_like(q); left = np.ones(ok.shape)
    for z in sizes:
        w = nd.gaussian_filter(ok.astype(np.float32), z); v = np.stack([nd.gaussian_filter(q[..., c] * ok, z) for c in range(3)], -1) / np.maximum(w, 1e-5)[..., None]
        part = left * np.clip(w * 3, 0, 1); out += v * part[..., None]; left -= part
    return out + v * left[..., None]
low = light(A, free); weave = A - np.stack([nd.gaussian_filter(A[..., c], 14) for c in range(3)], -1)
STEP = 428
near = np.roll(weave, -STEP, 1) # what lies one circle further to the right
right = low + near
bit = weave[int(560 * S):int(890 * S), int(1700 * S):int(1700 * S) + 330]; bit = np.concatenate([bit, bit[:, ::-1]], 1); bit = np.concatenate([bit, bit[::-1]], 0)
rep = np.tile(bit, (H // bit.shape[0] + 1, W // bit.shape[1] + 1, 1))[:H, :W]
under = np.where((X > EDGE)[..., None], right, low + rep)
# ---- the circles, each in its own light
for k, (cx, cy) in centre.items():
    t = np.deg2rad(lean.get(k, 0) if abs(lean.get(k, 0)) < 5.5 else 0); a, b = X - cx, Y - cy
    u, v = a * np.cos(t) + b * np.sin(t) + R, -a * np.sin(t) + b * np.cos(t) + R; r = np.hypot(a, b)
    zone = r < 212
    q = np.stack([nd.map_coordinates(tile[..., c], (v[zone], u[zone]), order=1, mode='nearest') for c in range(3)], -1)
    seen = zone & ~(gone | plate | shade | cotton); g = 1.
    if seen.sum() > 4000: full = np.zeros((H, W, 3), np.float32); full[zone] = q; g = np.clip(A[seen].mean(0) / full[seen].mean(0), .75, 1.25)
    ring = np.zeros((H, W, 3), np.float32); ring[zone] = q * g
    # the points of the outer edge stand on the cotton: only what is bright there belongs to the circle
    bright = np.clip((ring.max(-1) - 62) / 50, 0, 1); hold = np.where(r < 194, 1, bright) * np.clip((212 - r) / 3, 0, 1) * (X < EDGE + 6)
    under = under * (1 - hold[..., None]) + ring * hold[..., None]
# the plov's own shadow
dark = nd.gaussian_filter(disc(550 + 20, 701 + 13, 314).astype(np.float32), 9)
under *= (1 - .62 * dark)[..., None]
lift = np.clip(nd.gaussian_filter((nd.binary_dilation(gone | cotton, iterations=4)).astype(np.float32), 3) * 1.6 - .3, 0, 1)
out = A * (1 - lift[..., None]) + under * lift[..., None]
# ---- the plate again, whole. Where fruit lay on its rim, the opposite side of the rim, turned round.
mx, my = 550 * S, 701 * S; back = np.stack([nd.map_coordinates(A[..., c], (2 * my - Y, 2 * mx - X), order=1, mode='nearest') for c in range(3)], -1)
fruit = nd.gaussian_filter(disc(390, 980, 68).astype(np.float32), 3)[..., None]
zone = disc(390, 980, 110) & ~disc(390, 980, 72) & plate; back *= A[zone].mean(0) / back[zone].mean(0)
dish = A * (1 - fruit) + back * fruit
edge = nd.gaussian_filter(plate.astype(np.float32), .9)[..., None]
near_gone = nd.gaussian_filter((gone & ~disc(390, 980, 0)).astype(np.float32), 2)[..., None]
out = np.where(near_gone > .02, out * (1 - edge) + dish * edge, out * (1 - fruit * edge) + dish * fruit * edge); out = np.where(plate[..., None] & (nd.binary_erosion(plate, iterations=3))[..., None], dish, out)
Image.fromarray(out.clip(0, 255).astype('uint8')).save(sys.argv[2], quality=92, method=6)
