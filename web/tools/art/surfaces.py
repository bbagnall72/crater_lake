"""Weathered boards and rusty corrugated tin."""
import numpy as np
from PIL import Image, ImageDraw
from noise import blur, mix, save, step, tile_noise

ROWS = 16


def boards(rng, n=1024):
    """Sixteen boards on top of each other, each lapped over the one below. Each is a board of its own when cut out."""
    grain = tile_noise(rng, n, n, 60, 330, 26)
    streak = tile_noise(rng, n, n, 10, 120, 14)
    blotch = tile_noise(rng, n, n, 2, 14, 1.6)
    c = np.zeros((n, n, 3), np.float32)
    high = n // ROWS
    tones = [(158, 146, 131), (134, 120, 106), (182, 171, 156), (112, 97, 84), (152, 137, 120), (170, 156, 139), (138, 128, 117), (143, 122, 101)]
    marks = Image.new('L', (n, n), 0)
    draw = ImageDraw.Draw(marks)
    for row in range(ROWS):
        y0 = row * high
        cut = int(rng.integers(0, n))
        tone = np.zeros((high, n, 3), np.float32)
        a, b = rng.choice(len(tones), 2, replace=False)
        for tint, xs in ((tones[a], (np.arange(n) - cut) % n < n * 0.55), (tones[b], (np.arange(n) - cut) % n >= n * 0.55)):
            tone[:, xs] = tint
        shift = int(rng.integers(0, n))
        g, s, b2 = (np.roll(f[y0:y0 + high], shift, 1) for f in (grain, streak, blotch))
        t = tone * (1 + 0.07 * g + 0.05 * s + 0.06 * b2)[..., None]
        t = mix(t, (192, 181, 164), step(0.7, 2.2, s + b2 * 0.5) * 0.38)  # what is left of the paint
        t = mix(t, (62, 47, 36), step(1.0, 2.4, -s - 0.5 * g) * 0.75)  # cracks
        y = np.arange(high)[:, None]
        lap = np.clip(1 - (y - 2) / 11, 0, 1) ** 1.2 * 0.78  # shadow of the board above
        lip = np.exp(-((y - (high - 4)) / 2.2) ** 2) * 0.16
        t = t * (1 - lap + lip)[..., None] * np.where(y < 4, 0.25, 1)[..., None]
        c[y0:y0 + high] = t
        for x in (cut, (cut + int(n * 0.55)) % n):
            draw.line([(x, y0 + 2), (x, y0 + high)], fill=190, width=3)
            for dx in (-14, 16):
                for dy in (18, high - 14):
                    draw.ellipse([x + dx - 3, y0 + dy - 3, x + dx + 3, y0 + dy + 3], fill=200)
                    draw.line([(x + dx, y0 + dy), (x + dx, y0 + dy + 22)], fill=60, width=3)
        for _ in range(rng.integers(0, 3)):  # knots
            x, dy, r = rng.integers(n), rng.integers(18, high - 14), rng.integers(4, 9)
            draw.ellipse([x - r * 1.6, y0 + dy - r, x + r * 1.6, y0 + dy + r], fill=130)
    return c * (1 - 0.8 * blur(np.asarray(marks) / 255, 1)[..., None])


def tin(rng, width=2048, height=1024):
    """8 metres of roof by 4 down the slope: sheets, ribs, and rust that runs down."""
    x, y = np.meshgrid((np.arange(width) + 0.5) / width, (np.arange(height) + 0.5) / height)
    ribs = np.sin(x * 2 * np.pi * 96)
    sheets = 10
    which = np.floor(x * sheets).astype(int)
    tone = rng.uniform(0.9, 1.06, sheets)[which] * np.where(y > 0.52, rng.uniform(0.95, 1.05, sheets)[which], 1)
    cloud = tile_noise(rng, height, width, 3, 30)
    c = np.array([200, 203, 206], np.float32) * (tone * (1 + 0.05 * cloud))[..., None]
    run = np.swapaxes(tile_noise(rng, width, height, 6, 90, 9), 0, 1)
    patch = np.swapaxes(tile_noise(rng, width, height, 2, 12, 2.2), 0, 1)
    dirt = step(0.2, 2.4, run + 0.8 * patch)
    c = mix(c, (150, 132, 112), dirt * 0.45)
    lean = np.array([0, 0.5, 0, 0.1, 0, 0.35, 0, 0, 0.6, 0.1])[which]
    rust = step(1.35, 2.3, run * 0.75 + patch * 0.95 + lean * 0.8)
    c = mix(c, np.array([146, 88, 55]) * (1 + 0.12 * run)[..., None], rust * 0.88)
    whole = (which == 6) & (y > 0.5)  # one sheet has gone altogether
    c = np.where(whole[..., None], np.array([126, 74, 50]) * (1 + 0.14 * run + 0.1 * cloud)[..., None], c)
    c *= (1 + 0.12 * ribs)[..., None]
    seam = np.abs(x * sheets - np.round(x * sheets)) < 0.012
    c *= np.where(seam, 0.62, 1)[..., None]
    for line in (0.02, 0.27, 0.5, 0.52, 0.77, 0.98):  # nails along the battens, and where the upper sheets end
        at = (np.abs(y - line) < 0.004) & (np.abs((x * 24) % 1 - 0.5) < 0.03)
        c = np.where(at[..., None], c * 0.4, c)
    c *= np.where(np.abs(y - 0.51) < 0.004, 0.55, 1)[..., None]
    return c


def make(out):
    rng = np.random.default_rng(3)
    save(out / 'boards.webp', boards(rng), 84)
    wide = Image.fromarray(np.clip(tin(rng), 0, 255).astype(np.uint8)).resize((1024, 512), Image.LANCZOS)
    save(out / 'tin.webp', wide, 86)
