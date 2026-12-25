"""
The signs along the road in area 2, on one sheet: the green one in three versions, two diamonds, the bear warning with
claw marks, the fire danger board and the speed limit. src/areas/lake-road/signs.ts knows where each one is.
"""
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from noise import mix, save, step, tile_noise

BOLD = '/usr/share/fonts/opentype/inter/Inter-Bold.otf'
WOOD = '/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf'
SIZE = (2048, 1024)
PLACES = {  # left, top, width, height
    'miles': (0, 0, 768, 320), 'back': (768, 0, 768, 320), 'welcome': (0, 320, 768, 320), 'speed': (1536, 0, 256, 320), 'zero': (1792, 0, 256, 320),
    'rocks': (768, 320, 384, 384), 'flood': (1152, 320, 384, 384), 'bear': (1536, 320, 512, 704), 'fire': (0, 640, 768, 384), 'gauge': (768, 704, 96, 320), 'white': (896, 736, 256, 256),
}
S = 2  # drawn at twice the size


class Sheet:
    def __init__(self, name, color):
        _, _, w, h = PLACES[name]
        self.w, self.h = w * S, h * S
        self.image = Image.new('RGB', (self.w, self.h), color)
        self.draw = ImageDraw.Draw(self.image)

    def text(self, at, words, size, color, font=BOLD, spread=0):
        f = ImageFont.truetype(font, size * S)
        wide = [self.draw.textlength(c, f) for c in words]
        x = at[0] * S - (sum(wide) + spread * S * (len(words) - 1)) / 2
        for c, one in zip(words, wide):
            self.draw.text((x, at[1] * S), c, color, f, anchor='lm')
            x += one + spread * S

    def border(self, color, away, wide, round_):
        self.draw.rounded_rectangle([away * S, away * S, self.w - away * S - 1, self.h - away * S - 1], round_ * S, outline=color, width=wide * S)

    def poly(self, points, color):
        self.draw.polygon([(x * S, y * S) for x, y in points], fill=color)


def worn(sheet, rng, rust=1.0):
    """Years of weather: faded, dirty streaks downward, and rust from the edges and the bolts."""
    w, h = sheet.w // S, sheet.h // S
    a = np.asarray(sheet.image.resize((w, h), Image.LANCZOS), np.float32)
    big, fine = tile_noise(rng, h, w, 2, 10), tile_noise(rng, h, w, 10, 60)
    streak = tile_noise(rng, w, h, 2, 90, 5).T
    a = mix(a, (178, 178, 166), np.clip(0.1 + 0.05 * big, 0, 1))
    a = a * (1 + 0.035 * fine)[..., None]
    a = mix(a, (66, 60, 48), step(0.7, 2.4, streak + 0.5 * big) * 0.35)
    y, x = np.mgrid[0:h, 0:w]
    edge = np.minimum(np.minimum(x, w - x), np.minimum(y, h - y)) / 16
    a = mix(a, (112, 62, 34), step(1.0, 2.3, fine + big * 0.6 + 1.5 * np.exp(-edge) - 0.3) * 0.75 * rust)
    for by in (0.12, 0.88):
        d = np.hypot(x - w / 2, y - h * by)
        a = mix(a, (150, 152, 148), step(6.5, 5.5, d))
        a = mix(a, (98, 56, 32), np.exp(-((x - w / 2) / 4) ** 2) * step(0, 6, y - h * by) * np.exp(-(y - h * by) / 40) * 0.7 * rust)
    return a


def hole(a, x, y, r, rng):
    yy, xx = np.mgrid[0:a.shape[0], 0:a.shape[1]]
    angle = np.arctan2(yy - y, xx - x)
    d = np.hypot(xx - x, yy - y) / (1 + 0.16 * np.sin(angle * 5 + 1) + 0.1 * np.sin(angle * 9))
    a = mix(a, (122, 78, 50), step(r * 3.4, r * 1.6, d) * 0.7)
    a = mix(a, (186, 190, 186), step(r * 1.9, r * 1.6, d))
    return mix(a, (10, 11, 10), step(r * 1.1, r * 0.95, d))


def green(name, rows, rng):
    s = Sheet(name, (24, 84, 56))
    s.border((232, 236, 226), 10, 7, 30)
    for words, y, size, spread in rows:
        s.text((384, y), words, size, (238, 241, 232), spread=spread)
    return hole(worn(s, rng), 612, 78, 9, rng)


def diamond(name, rng, paint):
    s = Sheet(name, (92, 84, 66))
    c, r = 192, 190
    s.poly([(c, c - r), (c + r, c), (c, c + r), (c - r, c)], (232, 176, 32))
    for k, color in ((174, (26, 24, 20)), (166, (232, 176, 32))):
        s.poly([(c, c - k), (c + k, c), (c, c + k), (c - k, c)], color)
    paint(s)
    return worn(s, rng, 0.8)


INK = (26, 24, 20)


def rocks(s):
    s.poly([(96, 262), (96, 150), (128, 118), (150, 130), (164, 168), (190, 190), (198, 232), (226, 262)], INK)
    for x, y, r in ((206, 146, 19), (238, 186, 24), (214, 108, 11), (262, 232, 17), (282, 250, 10)):
        s.poly([(x + r * np.cos(k * 1.05 + r) * (1 + 0.16 * (k % 2)), y + r * np.sin(k * 1.05 + r)) for k in range(6)], INK)
    s.draw.line([(80 * S, 266 * S), (306 * S, 266 * S)], fill=INK, width=8 * S)


def flood(s):
    for words, y, size in (('ROAD', 122, 50), ('MAY', 186, 50), ('FLOOD', 246, 50)):
        s.text((192, y), words, size, INK)


BEAR = [  # a grizzly that walks to the left, from the nose along the back
    (0.02, 0.50), (0.05, 0.44), (0.11, 0.40), (0.14, 0.33), (0.17, 0.27), (0.20, 0.28), (0.22, 0.33), (0.29, 0.30), (0.36, 0.20), (0.44, 0.17), (0.53, 0.23), (0.63, 0.26), (0.75, 0.25), (0.86, 0.29), (0.94, 0.38), (0.97, 0.47), (0.955, 0.56),
    (0.97, 0.68), (0.94, 0.80), (0.96, 0.90), (0.95, 0.94), (0.84, 0.94), (0.835, 0.88), (0.85, 0.76), (0.80, 0.69), (0.76, 0.80), (0.79, 0.91), (0.775, 0.95), (0.665, 0.95), (0.66, 0.88), (0.67, 0.74), (0.63, 0.65), (0.52, 0.68), (0.47, 0.67),
    (0.475, 0.80), (0.46, 0.90), (0.44, 0.95), (0.325, 0.95), (0.33, 0.89), (0.365, 0.82), (0.35, 0.69), (0.33, 0.68), (0.30, 0.80), (0.25, 0.89), (0.225, 0.94), (0.115, 0.94), (0.125, 0.89), (0.18, 0.82), (0.215, 0.68), (0.225, 0.57), (0.19, 0.545), (0.12, 0.565), (0.05, 0.565), (0.025, 0.545),
]


def bear(rng):
    s = Sheet('bear', (238, 236, 224))
    s.draw.rectangle([0, 0, s.w, 150 * S], fill=(212, 92, 24))
    s.border((26, 24, 20), 7, 5, 16)
    s.text((282, 80), 'WARNING', 66, (20, 18, 16))
    s.poly([(62, 44), (100, 112), (24, 112)], (20, 18, 16))
    s.poly([(62, 60), (87, 105), (37, 105)], (236, 188, 40))
    s.draw.rectangle([59 * S, 72 * S, 65 * S, 90 * S], fill=(20, 18, 16))
    s.draw.rectangle([59 * S, 94 * S, 65 * S, 100 * S], fill=(20, 18, 16))
    big = [(60 + x * 392, 148 + y * 290) for x, y in BEAR]
    s.poly(big, (34, 26, 20))
    s.text((256, 480), 'BEAR ACTIVITY', 58, (20, 18, 16))
    s.text((256, 540), 'IN THIS AREA', 44, (20, 18, 16))
    s.draw.rectangle([60 * S, 578 * S, 452 * S, 583 * S], fill=(20, 18, 16))
    s.text((256, 616), 'STAY IN YOUR VEHICLE', 32, (176, 42, 24))
    s.text((256, 660), 'CRATER LAKE RANGERS', 23, (70, 64, 54))
    a = worn(s, rng, 0.7)
    # Four claws, from the upper right down: bare metal, a dark deep line and a bright lip.
    h, w = a.shape[:2]
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    for i in range(4):
        t = np.clip((y - (150 + i * 18)) / 400, 0, 1)
        line = 322 + i * 46 - 170 * t - 40 * np.sin(t * 2.4)
        long = step(0, 0.05, t) * step(1, 0.8 - 0.06 * (i % 2), t)
        wide = (3 + 9 * np.sin(np.pi * np.clip(t, 0.001, 0.999)) ** 0.7) * (1 + 0.12 * np.sin(y * 0.5 + i))
        d = x - line
        a = mix(a, (196, 198, 194), step(wide + 3, wide, np.abs(d)) * long)
        a = mix(a, (22, 18, 16), step(wide * 0.75, wide * 0.4, np.abs(d + 1)) * long)
    return a


def fire(rng):
    s = Sheet('fire', (84, 52, 32))
    s.border((226, 206, 160), 12, 5, 18)
    s.text((384, 52), 'FIRE DANGER TODAY', 47, (240, 222, 176), WOOD)
    c, r, R = (384, 340), 118, 238
    colors = [(66, 128, 62), (58, 96, 160), (232, 196, 50), (226, 118, 34), (186, 34, 26)]
    f = ImageFont.truetype(BOLD, 21 * S)
    for i, (color, word) in enumerate(zip(colors, ('LOW', 'MODERATE', 'HIGH', 'VERY HIGH', 'EXTREME'))):
        a = [np.pi - np.pi * (i + k / 12) / 5 for k in range(13)]
        s.poly([(c[0] + R * np.cos(t), c[1] - R * np.sin(t)) for t in a] + [(c[0] + r * np.cos(t), c[1] - r * np.sin(t)) for t in a[::-1]], color)
        t = np.pi - np.pi * (i + 0.5) / 5
        label = Image.new('L', (170 * S, 40 * S), 0)
        ImageDraw.Draw(label).text((85 * S, 20 * S), word, 255, f, anchor='mm')
        label = label.rotate(np.degrees(t) - 90, Image.BICUBIC, expand=True)
        m = (r + R) / 2 + 26
        s.image.paste((20, 18, 16) if i in (2, 3) else (244, 240, 226), (int((c[0] + m * np.cos(t)) * S - label.width / 2), int((c[1] - m * np.sin(t)) * S - label.height / 2)), label)
    for i in range(6):
        t = np.pi * i / 5
        s.draw.line([((c[0] + q * np.cos(t)) * S, (c[1] - q * np.sin(t)) * S) for q in (r, R)], fill=(240, 222, 176), width=4 * S)
    s.draw.rectangle([120 * S, 340 * S, 648 * S, 345 * S], fill=(240, 222, 176))
    a = worn(s, rng, 0)
    grain = tile_noise(rng, s.h // S, s.w // S, 60, 6, 1)
    return a * (1 + 0.05 * grain)[..., None]


def speed(name, number, rng):
    s = Sheet(name, (240, 240, 232))
    s.border(INK, 9, 5, 16)
    s.text((128, 62), 'SPEED', 52, INK)
    s.text((128, 116), 'LIMIT', 52, INK)
    s.text((128, 222), number, 142, INK)
    return worn(s, rng)


def gauge(rng):
    """Two feet of a flood gauge. It repeats upward."""
    s = Sheet('gauge', (240, 240, 232))
    for i in range(20):
        y = 320 - i * 16
        wide = 60 if i % 10 == 0 else 40 if i % 5 == 0 else 24
        s.draw.rectangle([0, (y - 8) * S, wide * S, y * S], fill=INK)
    return np.asarray(s.image.resize((96, 320), Image.LANCZOS), np.float32) * 0.93


def make(out):
    sheet = Image.new('RGB', SIZE, (128, 128, 128))
    rng = np.random.default_rng(12)
    parts = {
        'miles': green('miles', [('CRATER LAKE', 112, 92, 3), ('3 MILES', 222, 92, 6)], np.random.default_rng(3)),
        'back': green('back', [('TURN', 108, 112, 10), ('BACK', 222, 112, 10)], np.random.default_rng(3)),
        'welcome': green('welcome', [('WELCOME!', 164, 128, 2)], np.random.default_rng(3)),
        'speed': speed('speed', '55', np.random.default_rng(5)), 'zero': speed('zero', '0', np.random.default_rng(5)),
        'rocks': diamond('rocks', rng, rocks), 'flood': diamond('flood', rng, flood), 'bear': bear(rng), 'fire': fire(rng), 'gauge': gauge(rng), 'white': np.full((256, 256, 3), 255.0),
    }
    for name, a in parts.items():
        x, y, w, h = PLACES[name]
        sheet.paste(Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)), (x, y))
    save(out / 'signs.webp', sheet, 88)
