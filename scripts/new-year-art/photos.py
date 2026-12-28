# Makes the page's pictures from the photographs in photos/ and the 3D renders of the bowl, the pot and the meals.
#   python3 photos.py [folder with what pot.py wrote]     (needs Pillow and numpy)
# photos/ was made with Seedream 5.5 from the drawings (draw.js, scenes.js, sheets/), which is why everything lies where it was drawn.
import os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageOps
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '../../src/new-year/art'); L = Image.LANCZOS
def photo(n): return Image.open(f'{HERE}/photos/{n}.webp')
def save(im, n, q=80): im.save(f'{OUT}/{n}', quality=q, method=6); print(n, os.path.getsize(f'{OUT}/{n}') // 1024, 'KB')

full = photo('cloth').convert('RGB').resize((2720, 1700), L) # 1440 x 900 in the units of the page
cloth = photo('cloth-plov').convert('RGB').resize((2720, 1700), L) # the same with only the plov on it, made by clear.py
K = 2720 / 1440
box = lambda x, y, w, h, im=cloth: im.crop(tuple(round(v * K) for v in (x, y, x + w, y + h)))
save(cloth.resize((2448, 1530), L), 'cloth.webp', 78)
save(photo('table').convert('RGB').resize((1526, 1440), L), 'table.webp', 78)

# One repeat of the ikat cushion, turned upright, for the strip beside the tea table.
band = photo('table').convert('RGB').crop((260, 8, 1500, 196)); g = np.asarray(band.convert('L')).astype(float); g -= g.mean(0).mean()
line = g - g.mean(1, keepdims=True); score = {p: np.abs(line[:, p:p + 700] - line[:, :700]).mean() for p in range(180, 330)}
P = min(score, key=score.get); s = np.asarray(band).astype(float); e = 26; f = np.linspace(0, 1, e)[None, :, None]
piece = s[:, 60:60 + P].copy(); piece[:, :e] = piece[:, :e] * f + s[:, 60 + P:60 + P + e] * (1 - f); print('ikat repeat', P)
save(ImageEnhance.Brightness(Image.fromarray(piece.astype('uint8')).rotate(90, expand=True).resize((106, round(106 * P / 188)), L)).enhance(1.25), 'ikat.webp', 85)
# The same ikat as the floor under the whole cloth, mirrored both ways so that no seam shows.
tile = Image.open(f'{OUT}/ikat.webp').convert('RGB'); w, h = tile.size; floor = Image.new('RGB', (w * 2, h * 2))
floor.paste(tile, (0, 0)); floor.paste(ImageOps.mirror(tile), (w, 0)); floor.paste(ImageOps.flip(floor.crop((0, 0, w * 2, h))), (0, h))
save(floor, 'floor.webp', 85)

# The bare cotton, evened out and made to repeat.
a = np.asarray(box(1085, 560, 340, 330).resize((640, 620), L)).astype(float)
flat = a - np.asarray(Image.fromarray(a.astype('uint8')).filter(ImageFilter.GaussianBlur(26))).astype(float)
flat = np.clip(flat, -7, 7) * 1.15
n = 500; t = flat[:n, :n].copy(); e = 100
ramp = np.linspace(0, 1, e)
t[:, :e] = t[:, :e] * ramp[None, :, None] + flat[:n, n:n + e] * (1 - ramp)[None, :, None]
wrap = flat[n:n + e, :n].copy(); wrap[:, :e] = wrap[:, :e] * ramp[None, :, None] + flat[n:n + e, n:n + e] * (1 - ramp)[None, :, None]
t[:e] = t[:e] * ramp[:, None, None] + wrap * (1 - ramp)[:, None, None]
save(Image.fromarray(np.clip(t + np.array([30, 28, 29]), 0, 255).astype('uint8')), 'chalk.webp', 72)

# The naqsh, cut out along the outlines of the drawings.
N = {'anor': (420, 540, 740), 'oy': (1500, 540, 840), 'shox': (420, 1500, 740), 'bodom': (1160, 1500, 700), 'kalampir': (1700, 1500, 700)}
rgb = np.asarray(photo('naqsh').convert('RGB')).astype(float); r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
drawn = np.asarray(Image.open(f'{HERE}/sheets/naqsh.webp').convert('RGB')).astype(int)
shape = Image.fromarray(((np.abs(drawn - [29, 21, 20]).max(-1) > 40) * 255).astype('uint8')).filter(ImageFilter.MedianFilter(5))
inner = np.asarray(shape.filter(ImageFilter.MinFilter(21))) > 0; outer = np.asarray(shape.filter(ImageFilter.MaxFilter(15))) > 0
ground = (b >= r - 15) & ~((g - r > 22) & (g < 135))
mask = Image.fromarray(((inner | (outer & ~ground)) * 255).astype('uint8')).filter(ImageFilter.MedianFilter(9)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(1.6))
sewn = Image.fromarray(rgb.astype('uint8')).convert('RGBA'); sewn.putalpha(mask)
cut = {}
for k, (x, y, w) in N.items():
    cut[k] = sewn.crop((x - w // 2, y - w // 2, x + w // 2, y + w // 2)).resize((400, 400), L); save(cut[k], f'{k}.webp', 86)

# The samsa that lay on the full cloth.
def disc(im, r=.5):
    m = Image.new('L', (im.width * 4, im.height * 4)); c = im.width * 2; q = c * 2 * r
    ImageDraw.Draw(m).ellipse((c - q, c - q, c + q, c + q), fill=255); im = im.convert('RGBA'); im.putalpha(m.resize(im.size, L)); return im
plate = box(120 - 115, 200 - 115, 230, 230, full).resize((400, 400), L)
save(disc(plate, .482), 'somsa.webp', 84)

if len(sys.argv) > 1:
    R = sys.argv[1]
    def lit(n, power, tint):
        a = np.asarray(Image.open(f'{R}/r_{n}.png')).astype(float); a[..., :3] = 255 * (a[..., :3] / 255) ** power * tint; return Image.fromarray(a.clip(0, 255).astype('uint8'))
    save(lit('bowl', .8, [1, .985, .95]), 'bowl.webp', 86)
    for k in ('manti', 'kabob', 'lagmon', 'holva'): save(lit(k, .9, [1.04, 1, .95]).resize((400, 400), L), f'{k}.webp', 84)
    pots = [Image.open(f'{R}/r_pot{i}.png') for i in range(8)]; w, h = pots[0].size
    strip = Image.new('RGBA', (w, h * 8))
    for i, p in enumerate(pots): strip.paste(p, (0, i * h))
    save(strip, 'pot.webp', 80)

share = box(40 / 1, 120, 1176, 617).resize((1200, 630), L).convert('RGBA')
for k, x, y in [('anor', 800, 215), ('bodom', 925, 205), ('oy', 865, 335), ('shox', 1010, 330), ('kalampir', 800, 470), ('oy', 925, 480), ('anor', 1040, 480), ('shox', 815, 610), ('bodom', 930, 625), ('kalampir', 1040, 610)]:
    p = cut[k].resize((136, 136), L); q = (round((x - 40) * 1.02) - 68, round((y - 120) * 1.02) - 68)
    s = Image.new('RGBA', p.size); s.putalpha(p.split()[3].filter(ImageFilter.GaussianBlur(3)).point(lambda v: v * .6)); share.alpha_composite(s, (q[0] + 2, q[1] + 4)); share.alpha_composite(p, q)
save(share.convert('RGB'), 'share.jpg', 84)
