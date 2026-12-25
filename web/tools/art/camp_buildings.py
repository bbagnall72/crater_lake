"""
The sheet for everything built on the campground: python3 tools/art/camp_buildings.py
The upper part is strips that repeat sideways (logs, boards, tin, shingles), the lower part single things such as signs and
doors. The table it prints goes into PARTS in src/areas/campground/models/buildings.ts.
"""
import math
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

from noise import blur, mix, save, step, tile_noise

ROOT = Path(__file__).parents[3]
OUT = ROOT / 'web/src/areas/campground/art/buildings.webp'
MAP = ROOT / 'docs/art_reference/03.meteor-campsite-map.jpg'
FONTS = Path('/usr/share/fonts')
SIGN = FONTS / 'truetype/crosextra/Carlito-Bold.ttf'
PLAIN = FONTS / 'opentype/inter/Inter-Bold.otf'
W, H, PAD = 2048, 1024, 8
rng = np.random.default_rng(11)


# ---- strips: they repeat sideways, and each has a few rows on top of each other ----

def rows(count, high, paint):
    """Rows on top of each other, with a bit of the neighbours above and below so that no foreign colour creeps in."""
    a = np.concatenate([paint(i, high) for i in range(count)])
    return np.concatenate([a[-PAD:], a, a[:PAD]])


def grain(high, stretch=22, low=8, top=200):
    """Lines of wood, about -2 to 2."""
    n = 512
    f = tile_noise(rng, n, W, low, top, stretch)
    y = int(rng.integers(0, n - high))
    return f[y:y + high]


def knots(c, count, size=(2.5, 5)):
    high, wide = c.shape[:2]
    y, x = np.mgrid[0:high, 0:wide]
    for _ in range(count):
        cx, cy, r = rng.uniform(20, wide - 20), rng.uniform(high * 0.25, high * 0.75), rng.uniform(*size)
        d = np.hypot((x - cx) / 1.7, y - cy) / r
        c *= (1 - 0.36 * np.exp(-d ** 2) - 0.12 * np.exp(-((d - 1.7) / 0.4) ** 2))[..., None]
    return c


def log(_, high):
    y = (np.arange(high)[:, None] + 0.5) / high
    tone = np.array([[176, 126, 80], [164, 115, 71], [186, 137, 90], [157, 109, 67]][int(rng.integers(4))], np.float32)
    c = np.broadcast_to(tone, (high, W, 3)) * (1 + 0.085 * grain(high) + 0.07 * grain(high, 5, 2, 20))[..., None]
    c = mix(c, (112, 66, 34), step(1.1, 2.4, grain(high, 40, 6, 90)) * 0.6)  # long cracks
    c = knots(c, 6)
    round_ = 0.52 + 0.6 * np.sin(np.pi * np.clip(0.08 + 0.92 * (1 - y), 0, 1) ** 1.15) ** 0.75  # light from above
    groove = 1 - 0.62 * np.exp(-((1 - y) / 0.07) ** 2) - 0.45 * np.exp(-(y / 0.05) ** 2)
    return c * (round_ * groove)[..., None]


def clapboard(i, high):
    """Nearly white, so that the colour of the model tints it. The middle row has no seams: painted posts and trim use it."""
    y = np.arange(high)[:, None]
    c = np.full((high, W, 3), 236, np.float32) * (1 + 0.022 * grain(high) + 0.016 * grain(high, 3, 2, 16))[..., None] * rng.uniform(0.97, 1.02)
    c = mix(c, (186, 180, 170), step(1.7, 2.8, grain(high, 14, 10, 160)) * 0.55)  # worn paint
    seam = np.zeros((high, W), np.float32)
    for x in rng.integers(0, W, 0 if i == 1 else 3):
        seam[:, x:x + 2] = 1
    lap = np.exp(-(y / 2.6) ** 1.5) * 0.52 + np.clip(1 - y / 9, 0, 1) * 0.14
    lip = np.exp(-((y - (high - 2)) / 1.6) ** 2) * 0.07
    return c * ((1 - lap + lip) * (1 - 0.35 * seam))[..., None]


def tin(high):
    """A roof of folded sheets, 20 to a strip: white, to be tinted. It is stretched down the slope, so it only has lines that way."""
    x = np.arange(W) * 20 / W % 1
    streak = np.repeat(tile_noise(rng, 64, W, 6, 400)[:1], high, 0)
    cloud = tile_noise(rng, 256, W, 2, 14)[:high]
    tone = rng.uniform(0.96, 1.03, 20)[(np.arange(W) * 20 // W)]
    c = 226 * tone * (1 + 0.022 * streak + 0.01 * cloud)
    d = np.minimum(x, 1 - x) * W / 20
    side = np.where(x < 0.5, 1, -1)
    fold = np.exp(-(d / 2.2) ** 2) * 0.13 - np.exp(-((d - 5) / 2.2) ** 2) * np.where(side > 0, 0.34, 0.1)
    c = c * (1 + fold)
    for middle in (0.36, 0.64):
        c *= 1 - 0.05 * np.exp(-((x - middle) * W / 20 / 1.6) ** 2)
    return np.repeat(c[..., None], 3, 2)


def plank(_, high):
    """Planed boards: light, to be tinted brown or grey."""
    y = np.arange(high)[:, None]
    tone = np.array([[222, 203, 178], [208, 188, 163], [230, 213, 190], [198, 178, 154]][int(rng.integers(4))], np.float32)
    c = tone * (1 + 0.07 * grain(high) + 0.05 * grain(high, 6, 3, 30))[..., None]
    c = mix(c, (138, 112, 88), step(1.2, 2.5, grain(high, 30, 8, 150)) * 0.5)
    c = knots(c, 3, (2, 3.4))
    gap = np.where(y < 2, 0.36, 1) * np.where(y == 2, 0.8, 1) * np.where(y >= high - 1, 0.7, 1)
    ends = np.ones((high, W), np.float32)
    x = int(rng.integers(0, W))
    ends[:, x:x + 3] = 0.45
    for dx in (-10, 12):
        for dy in (8, high - 8):
            ends[dy:dy + 2, (x + dx) % W] = 0.4
    return c * (gap * ends)[..., None]


def shingle(i, high):
    """Asphalt shingles, light grey, to be tinted."""
    y = np.arange(high)[:, None]
    tabs = 60
    at = (np.arange(W) * tabs / W + (i % 2) * 0.5) % tabs
    tone = rng.uniform(0.82, 1.08, tabs)[at.astype(int)]
    grit = rng.normal(0, 1, (high, W))
    edge = np.minimum(at % 1, 1 - at % 1) * W / tabs
    c = 190 * tone * (1 + 0.06 * grit + 0.04 * grain(high, 1, 4, 40)) * np.where(edge < 1.2, 0.55, 1)
    c *= 1 - 0.5 * np.exp(-(y / 2.4) ** 2) + 0.08 * np.exp(-((y - high + 3) / 2) ** 2)
    return np.repeat(c[..., None], 3, 2)


def timber(high):
    """Smooth wood for posts, trim and rails."""
    c = np.array([226, 204, 176], np.float32) * (1 + 0.06 * grain(high) + 0.05 * grain(high, 8, 3, 30))[..., None]
    c = mix(c, (150, 118, 88), step(1.3, 2.6, grain(high, 34, 8, 150)) * 0.45)
    return knots(c, 5, (1.6, 3))


# ---- single things, painted at twice their size ----

def sheet(w, h, color, alpha=255):
    return Image.new('RGBA', (w * 2, h * 2), (*color, alpha))


def wood(w, h, tone, strength=1.0):
    """A sawn board as a picture."""
    n = tile_noise(rng, 512, 1024, 6, 160, 16)[:h * 2, :w * 2]
    m = tile_noise(rng, 512, 1024, 2, 24, 7)[:h * 2, :w * 2]
    c = np.array(tone, np.float32) * (1 + strength * (0.06 * n + 0.05 * m))[..., None]
    c = mix(c, np.array(tone) * 0.55, step(1.4, 2.6, n + 0.4 * m) * 0.5)
    return Image.fromarray(np.clip(c, 0, 255).astype(np.uint8)).convert('RGBA')


def font(path, size):
    return ImageFont.truetype(str(path), size)


def edge(im, width=5, dark=0.6):
    """Darkens the rim, as if it was cut and handled."""
    w, h = im.size
    y, x = np.mgrid[0:h, 0:w]
    d = np.minimum(np.minimum(x, w - 1 - x), np.minimum(y, h - 1 - y))
    a = np.asarray(im, np.float32).copy()
    a[..., :3] *= (dark + (1 - dark) * np.clip(d / width, 0, 1))[..., None]
    return Image.fromarray(a.astype(np.uint8), 'RGBA')


def rounded(im, radius):
    """Cuts the corners off. What was there keeps its colour, only unseen."""
    mask = Image.new('L', im.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, im.size[0] - 1, im.size[1] - 1], radius, fill=255)
    im.putalpha(mask)
    return im


def letter(im, words, colour=(58, 34, 18), light=(236, 196, 142)):
    """Burned or carved letters: (text, middle x, middle y, font). The lower rim catches the light."""
    for dy, fill in ((2, light), (-1, tuple(int(c * 0.6) for c in colour)), (0, colour)):
        d = ImageDraw.Draw(im)
        for text, x, y, f in words:
            d.text((x, y + dy), text, font=f, fill=(*fill, 255), anchor='mm')
    return im


def arrow(d, x, y, way, fill):
    s = 11
    d.line([(x - s * way, y), (x + s * way, y)], fill=fill, width=5)
    d.polygon([(x + s * way, y - 8), (x + (s + 12) * way, y), (x + s * way, y + 8)], fill=fill)


def boards(w, h, tone, count):
    im = wood(w, h, tone)
    d = ImageDraw.Draw(im)
    for i in range(1, count):
        y = h * 2 * i // count
        d.line([(0, y), (w * 2, y)], fill=(94, 58, 30, 255), width=3)
        d.line([(0, y + 3), (w * 2, y + 3)], fill=(222, 178, 122, 255), width=2)
    return im


def welcome(w, h):
    im = boards(w, h, (214, 158, 98), 4)
    f, g = font(PLAIN, 72), font(PLAIN, 46)
    x = w
    return edge(letter(im, [('WEST LAKE COVE', x, 74, f), ('CAMPGROUND', x, 158, f), ('WELCOME', x, 258, g), ('OFFICE & CHECK-IN', x, 334, g)]), 9)


def arrows(w, h):
    im = boards(w, h, (218, 166, 106), 3)
    f = font(PLAIN, 34)
    letter(im, [('Campsites 1-10', w + 24, 36, f), ('Seasonal Trailers', w - 26, 105, f), ('Beach & Boat Launch', w, 173, f)])
    d = ImageDraw.Draw(im)
    arrow(d, 76, 37, -1, (58, 34, 18, 255))
    arrow(d, w * 2 - 58, 106, 1, (58, 34, 18, 255))
    return edge(im, 7)


def speed(w, h):
    return edge(letter(wood(w, h, (218, 166, 106)), [('SPEED LIMIT 5 MPH', w, h + 1, font(PLAIN, 37))]), 7)


def office_big(w, h):
    f = font(SIGN, 97)
    im = letter(wood(w, h, (222, 166, 98)), [('CAMPGROUND', w, 68, f), ('OFFICE', w, 164, f)])
    ImageDraw.Draw(im).rounded_rectangle([7, 7, w * 2 - 8, h * 2 - 8], 34, outline=(110, 66, 32, 255), width=5)
    return rounded(edge(im, 8), 42)


def office_small(w, h):
    return edge(letter(wood(w, h, (92, 56, 34)), [('OFFICE', w, h + 2, font(SIGN, 74))], (240, 214, 170), (54, 30, 18)), 5)


def hours(w, h):
    im = wood(w, h, (74, 46, 30))
    f, g = font(SIGN, 50), font(SIGN, 35)
    return edge(letter(im, [('OPEN', w, 34, f), ('8 AM - 8 PM', w, 82, g), ('CHECK-IN 2 PM', w, 122, g), ('RING THE BELL', w, 164, g)], (236, 204, 142), (40, 22, 14)), 5)


def door(w, h):
    """Painted panels with a window in the upper half. White, to be tinted."""
    im = sheet(w, h, (232, 230, 224))
    d = ImageDraw.Draw(im)
    x0, x1 = 34, w * 2 - 34
    d.rectangle([x0 - 6, 30, x1 + 6, 208], fill=(196, 194, 188, 255))
    d.rectangle([x0, 36, x1, 202], fill=(44, 52, 52, 255))
    d.polygon([(x0, 150), (x0, 60), (x1, 36), (x1, 84)], fill=(66, 78, 78, 255))
    d.rectangle([x0 - 4, 116, x1 + 4, 124], fill=(236, 234, 228, 255))
    for a, b in ((x0 - 4, w - 9), (w + 9, x1 + 4)):
        d.rectangle([a, 246, b, h * 2 - 44], fill=(188, 186, 180, 255))
        d.rectangle([a + 5, 252, b, h * 2 - 44], fill=(248, 247, 243, 255))
        d.rectangle([a + 7, 254, b - 5, h * 2 - 50], fill=(224, 222, 216, 255))
    d.ellipse([w * 2 - 24, 222, w * 2 - 8, 238], fill=(150, 140, 116, 255))
    return edge(im, 4, 0.75)


def pane(d, box, seed):
    """Dark glass with curtains and a hint of trees."""
    x0, y0, x1, y1 = box
    d.rectangle(box, fill=(40, 48, 48, 255))
    r = np.random.default_rng(seed)
    for _ in range(26):
        x, y = r.uniform(x0, x1), r.uniform(y0, y0 + (y1 - y0) * 0.75)
        s = r.uniform(6, 22)
        d.ellipse([max(x0, x - s), max(y0, y - s), min(x1, x + s), min(y1, y + s)], fill=(*[int(v * r.uniform(0.85, 1.25)) for v in (50, 62, 54)], 255))


def window(w, h):
    """Two sashes above each other in a white frame, with curtains."""
    im = sheet(w, h, (240, 239, 234))
    d = ImageDraw.Draw(im)
    x0, x1, half = 24, w * 2 - 24, h
    for i, (a, b) in enumerate(((22, half - 8), (half + 10, h * 2 - 26))):
        pane(d, (x0, a, x1, b), i)
    blurred = im.filter(ImageFilter.GaussianBlur(5))
    im.paste(blurred.crop((x0 + 4, 26, x1 - 4, half - 12)), (x0 + 4, 26))
    im.paste(blurred.crop((x0 + 4, half + 14, x1 - 4, h * 2 - 30)), (x0 + 4, half + 14))
    d = ImageDraw.Draw(im)
    for side in (0, 1):  # curtains
        for k in range(7):
            shade = 206 - (k % 2) * 26 - k * 5
            a = x0 + k * 7 if not side else x1 - k * 7 - 7
            for top, foot in ((22, half - 8), (half + 10, h * 2 - 26)):
                d.rectangle([a, top, a + 7, foot], fill=(shade, shade - 6, shade - 24, 255))
    for a, b in ((22, half - 8), (half + 10, h * 2 - 26)):
        d.rectangle([x0, a, x1, b], outline=(150, 150, 146, 255), width=3)
        d.line([(x0, a + 3), (x1, a + 3)], fill=(28, 30, 30, 255), width=5)
    d.line([(0, half - 5), (w * 2, half - 5)], fill=(190, 189, 184, 255), width=2)
    return edge(im, 4, 0.7)


def caravan_window(w, h):
    im = sheet(w, h, (40, 41, 43))
    d = ImageDraw.Draw(im)
    pane(d, (13, 13, w * 2 - 14, h * 2 - 14), 5)
    im = im.filter(ImageFilter.GaussianBlur(4))
    d = ImageDraw.Draw(im)
    for k in range(9):  # blinds pulled half way
        d.rectangle([14, 14 + k * 9, w * 2 - 15, 20 + k * 9], fill=(172, 170, 160, 255))
    d.rounded_rectangle([5, 5, w * 2 - 6, h * 2 - 6], 26, outline=(58, 59, 61, 255), width=9)
    d.line([(w, 12), (w, h * 2 - 12)], fill=(62, 63, 65, 255), width=7)
    return rounded(im, 30)


def caravan_door(w, h):
    im = sheet(w, h, (238, 238, 234))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle([3, 3, w * 2 - 4, h * 2 - 4], 24, outline=(150, 152, 154, 255), width=6)
    d.rounded_rectangle([46, 44, w * 2 - 47, 176], 16, fill=(120, 122, 124, 255))
    d.rounded_rectangle([53, 51, w * 2 - 54, 169], 12, fill=(48, 56, 58, 255))
    d.polygon([(56, 140), (56, 80), (w * 2 - 57, 56), (w * 2 - 57, 96)], fill=(74, 86, 88, 255))
    d.rounded_rectangle([20, 214, 48, 258], 6, fill=(44, 45, 47, 255))
    d.rounded_rectangle([36, 300, w * 2 - 37, h * 2 - 34], 10, outline=(206, 206, 202, 255), width=4)
    return rounded(im, 28)


def roller(w, h):
    """A garage door in four panels. White, to be tinted."""
    im = sheet(w, h, (228, 227, 221))
    d = ImageDraw.Draw(im)
    for row in range(4):
        y = row * h // 2
        d.line([(0, y), (w * 2, y)], fill=(120, 119, 114, 255), width=4)
        d.line([(0, y + 4), (w * 2, y + 4)], fill=(250, 249, 245, 255), width=3)
        for k in range(4):
            x = k * w // 2 + 12
            box = [x, y + 15, x + w // 2 - 24, y + h // 2 - 12]
            if row == 1:
                d.rectangle(box, fill=(52, 60, 62, 255), outline=(188, 187, 181, 255), width=4)
                d.line([(box[0] + 12, box[3] - 8), (box[0] + 40, box[1] + 6)], fill=(98, 110, 112, 255), width=8)
            else:
                d.rectangle(box, outline=(196, 195, 189, 255), width=3)
                d.line([(box[0], box[3]), (box[2], box[3])], fill=(250, 249, 245, 255), width=3)
    return edge(im, 5, 0.7)


def aircon(w, h):
    im = sheet(w, h, (226, 225, 219))
    d = ImageDraw.Draw(im)
    x, y, r = int(w * 0.76), h, int(h * 0.82)
    d.ellipse([x - r, y - r, x + r, y + r], fill=(70, 74, 72, 255))
    for a in range(5):  # blades
        t = a * 2 * math.pi / 5
        d.polygon([(x, y), (x + r * 0.86 * math.cos(t), y + r * 0.86 * math.sin(t)), (x + r * 0.86 * math.cos(t + 0.8), y + r * 0.86 * math.sin(t + 0.8))], fill=(96, 101, 99, 255))
    for k in range(1, 10):
        q = r * k / 10
        d.ellipse([x - q, y - q, x + q, y + q], outline=(184, 184, 178, 255), width=2)
    for a in range(12):
        t = a * math.pi / 6
        d.line([(x, y), (x + r * math.cos(t), y + r * math.sin(t))], fill=(184, 184, 178, 255), width=2)
    d.ellipse([x - 13, y - 13, x + 13, y + 13], fill=(214, 213, 207, 255))
    d.line([(int(w * 1.5), 0), (int(w * 1.5), h * 2)], fill=(168, 167, 161, 255), width=3)
    d.rectangle([int(w * 1.62), 22, int(w * 1.9), 34], fill=(74, 88, 104, 255))
    return edge(im, 5, 0.7)


def board_map(w, h):
    """The notice board: Brian's map of the campground on cork, with some papers."""
    im = wood(w, h, (150, 96, 54))
    grit = rng.normal(0, 1, (h * 2 - 28, w * 2 - 28, 1))
    cork = np.array([190, 146, 98]) * (1 + 0.07 * grit)
    im.paste(Image.fromarray(np.clip(cork, 0, 255).astype(np.uint8)), (14, 14))
    plan = Image.open(MAP).convert('RGB').crop((210, 24, 1040, 640)).resize((w * 2 - 196, h * 2 - 52), Image.LANCZOS)
    d = ImageDraw.Draw(im)
    d.rectangle([30, 30, 30 + plan.size[0], 30 + plan.size[1]], fill=(96, 68, 44, 255))
    im.paste(plan, (26, 26))
    x = plan.size[0] + 42
    r = w * 2 - 26
    f = font(SIGN, 22)
    for y, high, paper, title in ((30, 112, (244, 242, 232), 'QUIET 10-7'), (154, 104, (250, 232, 150), 'FIREWOOD $5'), (270, 128, (214, 232, 240), 'LIFEJACKETS')):
        d.rectangle([x + 3, y + 4, r + 3, y + high + 4], fill=(112, 80, 50, 255))
        d.rectangle([x, y, r, y + high], fill=(*paper, 255))
        d.text(((x + r) // 2, y + 26), title, font=f, fill=(150, 44, 34, 255), anchor='mm')
        for k in range(int((high - 48) / 12)):
            d.line([(x + 10, y + 48 + k * 12), (r - 12 - (k * 37) % 40, y + 48 + k * 12)], fill=(120, 120, 124, 255), width=3)
        d.ellipse([(x + r) // 2 - 5, y + 3, (x + r) // 2 + 5, y + 13], fill=(196, 40, 34, 255))
    return edge(im, 8)


def person(w, h, woman):
    im = wood(w, h, (104, 66, 40))
    d = ImageDraw.Draw(im)
    white, x = (244, 238, 224, 255), w
    d.ellipse([x - 17, 22, x + 17, 56], fill=white)
    if woman:
        d.polygon([(x - 20, 64), (x + 20, 64), (x + 44, 152), (x - 44, 152)], fill=white)
        for s in (-1, 1):
            d.line([(x + s * 22, 70), (x + s * 48, 128)], fill=white, width=13)
            d.rectangle([x + s * 14 - 7, 150, x + s * 14 + 7, 190], fill=white)
    else:
        d.rounded_rectangle([x - 32, 62, x + 32, 144], 13, fill=white)
        d.line([(x, 140), (x, 190)], fill=white, width=30)
        for s in (-1, 1):
            d.rectangle([x + s * 13 - 10, 136, x + s * 13 + 10, 190], fill=white)
            d.line([(x + s * 20, 76), (x + s * 20, 138)], fill=(104, 66, 40, 255), width=3)
        d.line([(x, 146), (x, 190)], fill=(104, 66, 40, 255), width=4)
    f = font(SIGN, 38)
    d.text((x, h * 2 - 25), 'WOMEN' if woman else 'MEN', font=f, fill=white, anchor='mm')
    return edge(im, 5)


def stock(w, h):
    """Three shelves of tins, boxes and bottles, seen from the front."""
    im = sheet(w, h, (58, 38, 26))
    d = ImageDraw.Draw(im)
    r = np.random.default_rng(4)
    colors = [(196, 52, 40), (232, 180, 56), (58, 104, 160), (72, 132, 76), (236, 228, 206), (226, 122, 48), (128, 74, 132), (64, 160, 168)]
    each = h * 2 // 3
    for row in range(3):
        foot = (row + 1) * each - 2
        d.rectangle([0, row * each, w * 2, row * each + 18], fill=(36, 23, 16, 255))
        x = 6
        while x < w * 2 - 40:
            kind = int(r.integers(0, 4)) if row else 2 + int(r.integers(0, 2))
            c = colors[int(r.integers(len(colors)))]
            c2 = colors[int(r.integers(len(colors)))]
            wide, tall = [(34, 52), (40, 66), (52, 92), (28, 96)][kind]
            for _ in range(int(r.integers(2, 5))):
                if x + wide > w * 2 - 4:
                    break
                top = foot - tall
                if kind < 2:  # tins, round
                    for k in range(wide):
                        s = 0.45 + 0.65 * math.sin(math.pi * (k + 0.5) / wide) ** 0.7
                        mid = c if 0.12 < k / wide < 0.88 else c
                        d.line([(x + k, top), (x + k, foot)], fill=(*[min(255, int(v * s)) for v in mid], 255))
                        for a, b in ((top, top + 5), (foot - 5, foot)):
                            d.line([(x + k, a), (x + k, b)], fill=(*[int(200 * s)] * 3, 255))
                    d.ellipse([x + wide * 0.25, top + tall * 0.3, x + wide * 0.75, top + tall * 0.7], fill=(*c2, 255))
                elif kind == 2:  # boxes
                    d.rectangle([x, top, x + wide - 2, foot], fill=(*c, 255))
                    d.rectangle([x, top, x + wide - 2, top + 5], fill=(*[min(255, int(v * 1.25)) for v in c], 255))
                    d.rectangle([x + 6, top + 16, x + wide - 9, top + 36], fill=(246, 240, 224, 255))
                    d.ellipse([x + 11, top + 46, x + wide - 13, top + 78], fill=(*c2, 255))
                else:  # bottles
                    d.rounded_rectangle([x, top + 26, x + wide - 3, foot], 7, fill=(*[int(v * 0.8) for v in c], 255))
                    d.rectangle([x + 8, top + 8, x + wide - 11, top + 30], fill=(*[int(v * 0.8) for v in c], 255))
                    d.rectangle([x + 7, top, x + wide - 10, top + 9], fill=(230, 226, 214, 255))
                    d.rectangle([x, top + 46, x + wide - 3, top + 74], fill=(244, 238, 222, 255))
                x += wide + 2
            x += int(r.integers(3, 12))
    return im


def keys(w, h):
    """Hooks with numbers and the keys of the cottages."""
    im = wood(w, h, (176, 122, 72))
    d = ImageDraw.Draw(im)
    f = font(SIGN, 30)
    tags = [(178, 40, 40), (240, 236, 224), (232, 192, 48), (128, 130, 130), (44, 92, 160), (112, 62, 148), (228, 128, 40), (112, 158, 60)]
    for i, tag in enumerate(tags):
        x, y = 40 + (i % 4) * (w * 2 - 80) // 3, 30 + (i // 4) * 92
        d.text((x, y), str(i + 1), font=f, fill=(60, 34, 18, 255), anchor='mm')
        d.ellipse([x - 5, y + 18, x + 5, y + 28], fill=(210, 206, 190, 255))
        if i in (1, 4):
            continue  # these two are let
        d.line([(x, y + 24), (x, y + 44)], fill=(210, 206, 190, 255), width=3)
        d.rounded_rectangle([x - 12, y + 42, x + 12, y + 72], 5, fill=(*tag, 255), outline=(70, 50, 34, 255), width=2)
        d.line([(x + 15, y + 36), (x + 19, y + 74)], fill=(196, 176, 110, 255), width=6)
    return edge(im, 7)


def log_end(w, h):
    y, x = np.mgrid[0:h * 2, 0:w * 2]
    dx, dy = x - w, y - h
    d = np.hypot(dx, dy) / w + 0.03 * tile_noise(rng, h * 2, w * 2, 2, 7)
    c = np.array([206, 154, 100]) * (0.96 + 0.11 * np.sin(d * 44) - 0.3 * step(0.86, 1.0, d))[..., None]
    c *= (1 - 0.5 * step(0.985, 1, np.cos(np.arctan2(dy, dx) - 0.8)) * step(0, 0.3, d))[..., None]  # a crack
    return Image.fromarray(np.clip(c, 0, 255).astype(np.uint8)).convert('RGBA')


def mesh(w, h):
    y, x = np.mgrid[0:h * 2, 0:w * 2]
    c = 38 + 7 * ((x % 8 < 2) | (y % 8 < 2)) + 4 * tile_noise(rng, h * 2, w * 2, 1, 4)
    return Image.fromarray(np.clip(np.stack([c * 0.98, c, c * 0.96], -1), 0, 255).astype(np.uint8)).convert('RGBA')


def concrete(w, h):
    a, b = tile_noise(rng, h * 2, w * 2, 2, 12), tile_noise(rng, h * 2, w * 2, 16, 110)
    c = np.array([200, 197, 189]) * (1 + 0.05 * a + 0.05 * b)[..., None]
    return Image.fromarray(np.clip(c, 0, 255).astype(np.uint8)).convert('RGBA')


def bloom(d, x, y, r, color, turn):
    for k in range(5):
        t = turn + k * 2 * math.pi / 5
        cx, cy, q = x + r * 0.62 * math.cos(t), y + r * 0.62 * math.sin(t), r * 0.55
        d.ellipse([cx - q, cy - q, cx + q, cy + q], fill=(*[int(c * (0.86 + 0.14 * (k % 2))) for c in color], 255))
    d.ellipse([x - r * 0.25, y - r * 0.25, x + r * 0.25, y + r * 0.25], fill=(248, 220, 110, 255))


def leaf(d, x, y, long, wide, t, color):
    c, s = math.cos(t), math.sin(t)
    points = [(0, 0), (0.35, -0.5), (0.7, -0.35), (1, 0), (0.7, 0.35), (0.35, 0.5)]
    d.polygon([(x + a * long * c - b * wide * s, y + a * long * s + b * wide * c) for a, b in points], fill=(*color, 255))
    d.line([(x, y), (x + long * 0.9 * c, y + long * 0.9 * s)], fill=(*[int(v * 1.25) for v in color], 255), width=1)


def basket(w, h):
    """Flowers that hang over the rim of a pot."""
    im = sheet(w, h, (58, 88, 40), 0)
    d = ImageDraw.Draw(im)
    r = np.random.default_rng(8)
    d.ellipse([w * 0.4, h * 0.42, w * 1.6, h * 1.4], fill=(44, 66, 30, 255))
    for k in range(900):
        t, q = r.uniform(0, 2 * math.pi), math.sqrt(r.uniform(0, 1))
        x, y = w + q * w * 0.82 * math.cos(t), h * 0.92 + q * h * 0.7 * math.sin(t)
        if y > h * 1.15 and r.uniform() < 0.35:
            y += r.uniform(0, h * 0.3)  # some hang lower
        light = 0.62 + 0.5 * (1 - y / (h * 2)) + r.uniform(-0.12, 0.12) + 0.2 * k / 900
        leaf(d, x, y, r.uniform(16, 30), r.uniform(8, 13), r.uniform(0, 6.28), [int(c * light) for c in (84, 126, 56)])
    for _ in range(58):
        t, q = r.uniform(0, 2 * math.pi), math.sqrt(r.uniform(0, 1))
        bloom(d, w + q * w * 0.74 * math.cos(t), h * 0.95 + q * h * 0.64 * math.sin(t), r.uniform(9, 15), [(226, 92, 140), (242, 236, 240), (166, 84, 176)][int(r.integers(3))], r.uniform(0, 6))
    return im


def flowers(w, h):
    """Upright flowers for barrels and beds; the foot is dense."""
    im = sheet(w, h, (62, 92, 42), 0)
    d = ImageDraw.Draw(im)
    r = np.random.default_rng(9)
    for k in range(240):
        x = r.uniform(24, w * 2 - 24)
        reach = (h * 2) * r.uniform(0.35, 0.86) * (1 - 0.35 * abs(x / w - 1) ** 2)
        lean = r.uniform(-22, 22)
        light = 0.6 + 0.5 * k / 240 + r.uniform(-0.1, 0.1)
        c = [int(v * light) for v in (86, 128, 54)]
        d.line([(x, h * 2), (x + lean, h * 2 - reach)], fill=(*c, 255), width=4)
        for q in np.arange(0.12, 1, 0.13):
            leaf(d, x + lean * q, h * 2 - reach * q, r.uniform(16, 30), r.uniform(7, 11), r.uniform(-2.9, -0.2), [int(v * (0.8 + 0.35 * q)) for v in c])
        if k > 110 and k % 2:
            bloom(d, x + lean, h * 2 - reach, r.uniform(10, 17), [(214, 78, 132), (150, 88, 184), (244, 206, 84), (244, 240, 240), (230, 120, 160)][int(r.integers(5))], r.uniform(0, 6))
    return im


def white(w, h):
    return sheet(w, h, (255, 255, 255))


STRIPS = [
    ('logs', lambda: rows(4, 40, log)), ('clap', lambda: rows(3, 32, clapboard)), ('tin', lambda: tin(72)),
    ('plank', lambda: rows(4, 28, plank)), ('shingle', lambda: rows(4, 24, shingle)), ('timber', lambda: timber(46)),
]
# Name, width, height and painter, in the two lines they are packed in. A list within a line stands on top of each other.
LINES = [
    [('welcome', 384, 216, welcome), ('map', 352, 216, board_map), ('door', 104, 216, door), ('window', 144, 184, window), ('stock', 320, 200, stock),
     ('basket', 200, 200, basket), ('flowers', 224, 200, flowers), ('caravan_door', 92, 212, caravan_door),
     [('log_end', 64, 64, log_end), ('mesh', 64, 64, mesh), ('white', 64, 48, white)]],
    [('office_big', 344, 116, office_big), ('arrows', 256, 104, arrows), [('speed', 224, 36, speed), ('office_small', 144, 48, office_small)],
     ('hours', 144, 96, hours), ('man', 84, 120, lambda w, h: person(w, h, False)), ('woman', 84, 120, lambda w, h: person(w, h, True)),
     ('aircon', 136, 100, aircon), ('caravan_window', 152, 88, caravan_window), ('roller', 176, 124, roller), ('keys', 136, 104, keys), ('concrete', 120, 120, concrete)],
]


def make():
    out = np.zeros((H, W, 4), np.float32)
    out[..., :3] = 110
    out[..., 3] = 255
    parts, y = {}, 0
    for name, paint in STRIPS:
        a = paint()
        high = len(a)
        out[y:y + high, :, :3] = a
        parts[name] = (0, y + PAD, W, high - 2 * PAD)
        y += high
    for line in LINES:
        x = PAD
        for group in line:
            group = group if isinstance(group, list) else [group]
            top = y + PAD
            for name, w, h, paint in group:
                a = np.asarray(paint(w, h).convert('RGBA').resize((w, h), Image.LANCZOS), np.float32)
                assert x + w + PAD <= W and top + h + PAD <= H, (name, x + w, top + h)
                # The rim goes on around it, so that the small versions of the picture stay clean.
                out[top - PAD:top + h + PAD, x - PAD:x + w + PAD] = np.pad(a, ((PAD, PAD), (PAD, PAD), (0, 0)), 'edge')
                parts[name] = (x, top, w, h)
                top += h + 2 * PAD
            x += max(g[1] for g in group) + 2 * PAD
        y += max(sum(g[2] + 2 * PAD for g in (q if isinstance(q, list) else [q])) for q in line)
    print('used', y, 'of', H)
    save(OUT, Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), 'RGBA'), 88)
    print(', '.join(f'{k}: [{", ".join(map(str, v))}]' for k, v in parts.items()))


if __name__ == '__main__':
    make()
