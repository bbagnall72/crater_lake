"""Four clumps on one see-through sheet: dry grass, green weeds, wheat, and tall stems gone to seed."""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from noise import save

W, H, BIG = 512, 256, 3


def blade(draw, rng, x, base, tall, lean, width, colour, ear=None):
    """One stem, bending further over toward its tip."""
    n = 9
    points = [(x + lean * (i / n) ** 1.8, base - tall * (i / n) * (1 - 0.12 * abs(lean) / tall * (i / n))) for i in range(n + 1)]
    for i in range(n):
        part = i / n
        shade = 0.5 + 0.62 * part
        draw.line([points[i], points[i + 1]], fill=tuple(int(min(255, c * shade)) for c in colour) + (255,), width=max(3, int(width * (1 - 0.65 * part))))
    if ear:
        long, fat, tint = ear
        (x1, y1), (x0, y0) = points[-1], points[-2]
        way = np.array([x1 - x0, y1 - y0]) / (np.hypot(x1 - x0, y1 - y0) + 1e-6)
        for i in range(12):
            at = np.array([x1, y1]) + way * long * (i / 12)
            r = fat * np.sin(np.pi * (0.15 + 0.8 * i / 12)) * rng.uniform(0.8, 1.2)
            dark = rng.uniform(0.8, 1.12)
            draw.ellipse([at[0] - r, at[1] - r * 1.4, at[0] + r, at[1] + r * 1.4], fill=tuple(int(min(255, c * dark)) for c in tint) + (255,))


def clump(rng, kind):
    w, h = W * BIG, H * BIG
    image = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)
    gold = [(203, 172, 116), (183, 149, 94), (214, 188, 137), (160, 130, 80)]
    green = [(142, 136, 78), (120, 121, 66), (160, 148, 88), (182, 158, 98)]
    count = {'dry': 230, 'green': 230, 'wheat': 150, 'seed': 90}[kind]
    for i in range(count):
        x = w * (0.5 + np.clip(rng.normal(0, 0.2), -0.42, 0.42)) if kind != 'wheat' else rng.uniform(0.03, 0.97) * w
        middle = 1 - abs(x / w - 0.5) * 1.3 if kind != 'wheat' else 1
        tall = h * rng.uniform(0.3, 0.93) * middle
        lean = rng.normal((x / w - 0.5) * 0.5, 0.22) * tall
        lean = np.clip(lean, 20 - x, w - 20 - x)
        base = h * (1 - rng.random() ** 2 * 0.14 - 0.3 * (abs(x / w - 0.5) * 2) ** 2.5) if kind != 'wheat' else h
        if kind == 'dry':
            blade(draw, rng, x, base, tall * 0.95, lean, rng.uniform(9, 17), gold[rng.integers(4)])
        elif kind == 'green':
            blade(draw, rng, x, base, tall * 0.92, lean * 1.2, rng.uniform(12, 24), green[rng.integers(4)])
        elif kind == 'wheat':
            tall = h * rng.uniform(0.72, 0.86) if i > 50 else h * rng.uniform(0.4, 0.75)
            blade(draw, rng, x, h, tall, np.clip(rng.normal(0, 26), 25 - x, w - 25 - x), rng.uniform(8, 13), gold[rng.integers(4)], (h * 0.12, 12, gold[rng.integers(3)]))
        else:
            thin = i > 40
            blade(draw, rng, x, base, tall * 0.95 if thin else tall * 0.5, lean, rng.uniform(8, 11) if thin else 16, gold[rng.integers(1, 4)] if thin else green[rng.integers(4)],
                  (h * 0.13, 11, (178, 148, 98)) if thin else None)
    return image.resize((W, H), Image.LANCZOS)


def make(out):
    rng = np.random.default_rng(11)
    sheet = Image.new('RGBA', (W * 2, H * 2), (0, 0, 0, 0))
    for i, kind in enumerate(('dry', 'green', 'wheat', 'seed')):
        cell = clump(rng, kind)
        # Spread the colour under the see-through part, or the edges go dark further away.
        a = np.asarray(cell, np.float32)
        weight = np.asarray(cell.getchannel('A').filter(ImageFilter.GaussianBlur(5)), np.float32)[..., None] / 255 + 1e-3
        pre = Image.fromarray((a[..., :3] * a[..., 3:] / 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(5))
        around = np.where(weight > 0.02, np.asarray(pre, np.float32) / weight, np.array([172.0, 143, 92]))
        solid = a[..., 3:] > 128
        rgb = np.where(solid, a[..., :3], np.clip(around, 0, 255))
        cell = Image.fromarray(np.concatenate([rgb, a[..., 3:]], -1).astype(np.uint8), 'RGBA')
        sheet.paste(cell, ((i % 2) * W, (i // 2) * H))
    save(out / 'plants.webp', sheet, 88)
