"""Everything with a drawing on it, on one sheet: the two signs, and lamps and small plates. src/areas/roadside/sheet.ts knows where each is."""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from noise import blur, mix, save, step, tile_noise

FONT = '/usr/share/fonts/opentype/inter/Inter-Bold.otf'
# Strokes of the hand-painted letters, in a square from 0 to 1.
LETTERS = {
    'G': [[(0.92, 0.2), (0.6, 0.02), (0.2, 0.15), (0.05, 0.5), (0.2, 0.88), (0.6, 0.98), (0.93, 0.8), (0.92, 0.55), (0.58, 0.56)]],
    'O': [[(0.5, 0.02), (0.15, 0.2), (0.05, 0.55), (0.25, 0.92), (0.6, 0.97), (0.92, 0.7), (0.9, 0.3), (0.62, 0.04), (0.44, 0.03)]],
    'A': [[(0.02, 1), (0.28, 0.5), (0.48, 0.0)], [(0.48, 0.02), (0.72, 0.5), (0.98, 1)], [(0.2, 0.66), (0.8, 0.63)]],
    'W': [[(-0.12, 0.02), (0.2, 0.98)], [(0.2, 0.98), (0.5, 0.34)], [(0.5, 0.34), (0.82, 0.98)], [(0.82, 0.98), (1.12, 0.0)]],
    'Y': [[(0.02, 0.0), (0.5, 0.5)], [(0.98, 0.02), (0.5, 0.5), (0.42, 1)]],
}


def brush(draw, rng, points, width):
    for (x0, y0), (x1, y1) in zip(points[:-1], points[1:]):
        n = int(np.hypot(x1 - x0, y1 - y0) / 3) + 1
        for i in range(n):
            t = i / n
            r = width * rng.uniform(0.44, 0.54)
            x, y = x0 + (x1 - x0) * t, y0 + (y1 - y0) * t
            draw.ellipse([x - r, y - r, x + r, y + r], fill=255)


def curve(points):
    """Rounds the strokes off."""
    p = np.array(points, float)
    for _ in range(2 if len(p) > 3 else 0):
        p = np.concatenate([p[:1], np.stack([p[:-1] * 0.75 + p[1:] * 0.25, p[:-1] * 0.25 + p[1:] * 0.75], 1).reshape(-1, 2), p[-1:]])
    return p


def go_away(rng, w=512, h=448):
    wood = np.asarray(ply(rng, w, h), np.float32)
    letters = Image.new('L', (w, h), 0)
    draw = ImageDraw.Draw(letters)
    for text, x, y, wide, high in (('GO', 96, 36, 140, 172), ('AWAY', 28, 246, 104, 168)):
        for i, letter in enumerate(text):
            dx, dy = x + i * (wide + 14) + (26 if text == 'GO' and i else 0), y + rng.uniform(-9, 9)
            for stroke in LETTERS[letter]:
                p = curve(stroke) * [wide * rng.uniform(0.92, 1), high * rng.uniform(0.94, 1.03)] + [dx, dy]
                brush(draw, rng, [tuple(q) for q in p], 21)
    for _ in range(9):  # drips
        x, y = rng.uniform(60, w - 60), rng.uniform(150, 390)
        if letters.getpixel((int(x), int(y))) > 100:
            draw.line([(x, y), (x + 1, y + rng.uniform(25, 60))], fill=230, width=5)
    a = blur(np.asarray(letters) / 255, 0.8)
    worn = step(-2.3, -0.7, tile_noise(rng, h, w, 20, 160, 3) + 0.6)
    return Image.fromarray(np.clip(mix(wood, (226, 212, 168), a * (0.62 + 0.36 * worn)), 0, 255).astype(np.uint8))


def ply(rng, w, h):
    """A sheet of old plywood with a darker, damp lower edge."""
    grain, blotch = tile_noise(rng, h, w, 20, 160, 9), tile_noise(rng, h, w, 1, 8)
    c = np.array([131, 88, 58], np.float32) * (1 + 0.1 * grain + 0.12 * blotch)[..., None]
    y = np.linspace(0, 1, h)[:, None] * np.ones((1, w))
    x = np.ones((h, 1)) * np.linspace(0, 1, w)[None]
    c = mix(c, (74, 52, 38), step(0.75, 1.15, y + 0.08 * blotch) * 0.8)
    edge = np.minimum(np.minimum(x, 1 - x) * w, np.minimum(y, 1 - y) * h)
    c *= (0.5 + 0.5 * step(0, 9, edge))[..., None]
    image = Image.fromarray(np.clip(c, 0, 255).astype(np.uint8))
    draw = ImageDraw.Draw(image)
    for i in range(5):
        for px, py in ((i / 4, 0.03), (i / 4, 0.97)):
            px = 0.03 + px * 0.94
            draw.ellipse([px * w - 4, py * h - 4, px * w + 4, py * h + 4], fill=(48, 38, 32))
    return image


def road_sign(rng, w=1024, h=448):
    image = Image.new('RGB', (w, h), (232, 236, 230))
    draw = ImageDraw.Draw(image)
    draw.rounded_rectangle([12, 12, w - 13, h - 13], 40, fill=(12, 112, 76))
    font = ImageFont.truetype(FONT, 128)
    for text, y in (('CRATER LAKE', 125), ('9 MILES', 318)):
        gap, x = 7, 0
        widths = [draw.textlength(t, font) for t in text]
        x = 74 if text[0] == '9' else (w - sum(widths) - gap * (len(text) - 1)) / 2
        for t, wide in zip(text, widths):
            draw.text((x, y), t, (240, 243, 238), font, anchor='lm')
            x += wide + gap
    a = np.asarray(image, np.float32) * (1 + 0.03 * tile_noise(rng, h, w, 2, 20))[..., None]
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).resize((512, 224), Image.LANCZOS)


def headlamp(w=256, h=256):
    """Clear glass over a chrome bowl, with the orange turn signal at the outer side (left)."""
    y, x = np.mgrid[0:h, 0:w] / np.array([h, w]).reshape(2, 1, 1)
    c = np.full((h, w, 3), (150, 155, 160), np.float32) * (0.75 + 0.35 * np.sin(x * 60) ** 8)[..., None]
    r = np.hypot(x - 0.58, (y - 0.47))
    c = mix(c, (92, 97, 104), step(0.36, 0.33, r))
    c = mix(c, (236, 238, 236), step(0.3, 0.02, r) * 0.95)
    c = mix(c, (60, 62, 66), np.exp(-((r - 0.335) / 0.012) ** 2))
    c = mix(c, (214, 116, 34), step(0.2, 0.17, x) * 0.9)
    c = mix(c, (238, 240, 240), np.exp(-((y - 0.14 - x * 0.08) / 0.035) ** 2) * 0.65)
    edge = np.minimum(np.minimum(x, 1 - x), np.minimum(y, 1 - y))
    return mix(np.full((h, w, 3), 34, np.float32), c, step(0.0, 0.03, edge))


def tail_lamp(w=128, h=256):
    y, x = np.mgrid[0:h, 0:w] / np.array([h, w]).reshape(2, 1, 1)
    c = np.full((h, w, 3), (158, 22, 24), np.float32) * (0.86 + 0.2 * np.sin(y * 150) * np.sin(x * 70))[..., None]
    inner = (np.abs(x - 0.5) < 0.3) & (y > 0.4) & (y < 0.66)
    c = np.where(inner[..., None], np.array([214, 200, 196], np.float32), c)
    frame = np.exp(-((np.maximum(np.abs(x - 0.5) / 0.36, np.abs(y - 0.5) / 0.42) - 1) / 0.05) ** 2)
    c = mix(c, (228, 188, 184), frame * 0.75)
    edge = np.minimum(np.minimum(x, 1 - x) * w, np.minimum(y, 1 - y) * h)
    return c * (0.35 + 0.65 * step(0, 6, edge))[..., None]


def plate(w=128, h=64):
    image = Image.new('RGB', (w, h), (222, 224, 220))
    draw = ImageDraw.Draw(image)
    draw.rectangle([2, 2, w - 3, h - 3], outline=(60, 70, 90), width=2)
    draw.text((w / 2, 36), 'TRU-ISH', (32, 48, 84), ImageFont.truetype(FONT, 27), anchor='mm')
    draw.text((w / 2, 12), 'TALES', (150, 60, 50), ImageFont.truetype(FONT, 11), anchor='mm')
    return image


def meter(w=128, h=128):
    image = Image.new('RGB', (w, h), (150, 152, 148))
    draw = ImageDraw.Draw(image)
    draw.ellipse([14, 14, w - 14, h - 14], fill=(70, 72, 72))
    draw.ellipse([20, 20, w - 20, h - 20], fill=(196, 198, 190))
    draw.rectangle([36, 40, 92, 58], fill=(40, 42, 42))
    draw.text((64, 49), '01958', (235, 235, 225), ImageFont.truetype(FONT, 17), anchor='mm')
    draw.arc([32, 60, 96, 104], 10, 170, fill=(90, 40, 34), width=4)
    return image


def make(shared):
    rng = np.random.default_rng(5)
    sheet = Image.new('RGB', (1024, 1024), (128, 128, 128))
    put = lambda a, x, y: sheet.paste(a if isinstance(a, Image.Image) else Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)), (x, y))
    put(go_away(rng), 0, 0)
    put(road_sign(rng), 512, 0)
    put(ply(rng, 384, 448), 0, 448)
    put(headlamp(), 512, 256)
    put(tail_lamp(), 768, 256)
    put(plate(), 896, 256)
    put(meter(), 896, 320)
    put(np.full((64, 64, 3), 255), 896, 448)  # plain, for everything without a drawing
    # Rusty, scratched steel for tools, the generator and old tins.
    scratch, blotch = tile_noise(rng, 512, 512, 30, 200, 5), tile_noise(rng, 512, 512, 3, 30)
    steel = np.full((512, 512, 3), 205, np.float32) * (1 + 0.05 * scratch + 0.05 * blotch)[..., None]
    put(mix(steel, (140, 96, 66), step(1.1, 2.2, blotch + 0.3 * scratch) * 0.75), 512, 512)
    save(shared / 'sheet.webp', sheet, 90)
