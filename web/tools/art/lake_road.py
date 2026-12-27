"""
The pictures of area 2: foliage, bark, the wall of forest behind the trees, the dirt road, the cliff and the crow.
The photographs are in sources/ (see the README there) and docs/art_reference. src/areas/lake-road/pictures.ts loads them.
"""
import json
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
import lake_signs
import lake_view
import waving_man
from noise import mix, save, step, tile_noise

NATURE = Path(__file__).parent.parent.parent / 'src/nature/art'
HERE = Path(__file__).parent
REFERENCE = HERE.parents[2] / 'docs/art_reference'
CELL = 512


def photo(name):
    return Image.open(HERE / f'sources/{name}.webp')


def paint(cut, color):
    """Colours a cut-out: `color` gets its brightness from 0 to 1, and what the picture was, and gives colours."""
    a = np.asarray(cut.convert('RGBA'), np.float32)
    grey = a[..., :3] @ np.array([0.3, 0.59, 0.11], np.float32)
    inside = a[..., 3] > 60
    low, high = np.percentile(grey[inside], [2, 98])
    rgb = color(np.clip((grey - low) / (high - low), 0, 1.15), a[..., :3])
    return Image.fromarray(np.concatenate([np.clip(rgb, 0, 255), a[..., 3:]], -1).astype(np.uint8), 'RGBA')


def shaded(name, dark, light, tints, strong=0.8):
    """Leaves with a colour of their own each, lit from above. The picture of their slopes tells one leaf from the next."""
    cut = photo(name)
    n = np.asarray(photo(name + '_n').convert('RGB').resize(cut.size), np.float32) / 127.5 - 1
    sun = np.clip(0.55 + strong * (0.5 * n[..., 1] - 0.25 * n[..., 0]) + 0.2, 0.25, 1.25)
    which = (n[..., 0] * 1.7 + n[..., 1] * 2.3) % 1

    def color(t, _):
        c = mix(dark, light, np.clip(t * 0.75 + 0.2, 0, 1) * np.clip(sun, 0, 1))
        for tint, part in tints:
            c = mix(c, np.array(tint) * (0.45 + 0.75 * t[..., None] * sun[..., None]), step(1 - part, 1 - part + 0.04, which))
        return c * (0.75 + 0.35 * sun[..., None])
    return paint(cut, color)


def lay(cell, cut, x, y, size, turn=0, flip=False, light=1.0):
    """Puts a cut-out down with the middle of its lower edge at x, y (0 to 1), leaning by `turn` degrees."""
    w, h = cut.size
    scale = size * cell.height / h
    part = cut.resize((max(1, int(w * scale)), max(1, int(h * scale))), Image.LANCZOS)
    if flip:
        part = part.transpose(Image.FLIP_LEFT_RIGHT)
    if light != 1:
        part = Image.merge('RGBA', [c.point(lambda v: min(255, int(v * light))) for c in part.split()[:3]] + [part.getchannel('A')])
    around = Image.new('RGBA', (part.height * 2 + part.width, part.height * 2 + part.width), (0, 0, 0, 0))
    around.paste(part, (around.width // 2 - part.width // 2, around.height // 2 - part.height))
    around = around.rotate(turn, Image.BICUBIC)
    left, top = int(x * cell.width) - around.width // 2, int(y * cell.height) - around.height // 2
    if left >= cell.width or top >= cell.height or left + around.width <= 0 or top + around.height <= 0:
        return
    cell.alpha_composite(around.crop((max(0, -left), max(0, -top), min(around.width, cell.width - left), min(around.height, cell.height - top))), (max(0, left), max(0, top)))


def spread(image):
    """Carries the colour on under the see-through part, or the edges go dark further away."""
    a = np.asarray(image, np.float32)
    solid = a[..., 3:] / 255
    color, weight = a[..., :3] * solid, solid
    out = np.where(solid > 0.5, a[..., :3], 0)
    done = solid[..., 0] > 0.5
    for radius in (2, 6, 20, 60):
        w = np.asarray(Image.fromarray((weight[..., 0] * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(radius)), np.float32)[..., None] / 255
        c = np.asarray(Image.fromarray(color.astype(np.uint8)).filter(ImageFilter.GaussianBlur(radius)), np.float32)
        fill = ~done & (w[..., 0] > 0.04)
        out[fill] = (c / np.maximum(w, 0.01))[fill]
        done |= fill
    out[~done] = a[..., :3][solid[..., 0] > 0.5].mean(0)
    return Image.fromarray(np.concatenate([np.clip(out, 0, 255), a[..., 3:]], -1).astype(np.uint8), 'RGBA')


def cuts():
    green, deep = (152, 166, 92), (24, 34, 18)
    return {
        'maple': shaded('maple', deep, (134, 156, 80), [((164, 172, 92), 0.3)]),
        'oak': shaded('maple', (26, 36, 18), (146, 160, 82), [((176, 170, 86), 0.35), ((176, 128, 64), 0.07)]),
        'pine': shaded('pine', (22, 32, 20), (124, 146, 92), [((146, 156, 96), 0.25)], 0.6),
        'spruce': paint(photo('spruce'), lambda t, _: mix((16, 26, 18), (104, 126, 82), t ** 0.8)),
        'fern': paint(photo('fern'), lambda t, _: mix((40, 58, 22), (150, 172, 88), t)),
        'gold': paint(photo('fern'), lambda t, _: mix((92, 66, 30), (196, 160, 92), t)),
        'herb': paint(photo('herb'), lambda t, _: mix((32, 48, 20), green, t)),
        'sapling': paint(photo('sapling'), lambda t, _: mix((30, 44, 18), (146, 164, 84), t)),
        'twig': paint(photo('twig'), lambda t, _: mix((26, 40, 18), (128, 150, 78), t)),
        'grass': paint(photo('grass'), lambda t, _: mix((58, 66, 28), (186, 178, 104), t)),
        'straw': paint(photo('grass'), lambda t, _: mix((104, 88, 52), (212, 190, 134), t)),
        'dead': paint(photo('dead'), lambda t, _: mix((62, 46, 36), (156, 128, 104), t)),
        'leaf': photo('leaf').convert('RGBA'),
    }


def foliage(rng, c):
    """Eight cells: maple, oak, pine, spruce, and below them ferns, shrub, grass and dead brush."""
    cells = [Image.new('RGBA', (CELL * 2, CELL * 2), (0, 0, 0, 0)) for _ in range(8)]
    for i, name in enumerate(('maple', 'oak', 'pine')):
        for x, y, size, turn, light in ((0.3, 0.98, 0.7, 30, 0.6), (0.72, 0.98, 0.7, -32, 0.6), (0.5, 0.75, 0.72, 4, 0.75), (0.5, 0.99, 0.86, 0, 1)):
            lay(cells[i], c[name], x, y, size, turn, rng.random() > 0.5, light)
    lay(cells[3], c['spruce'], 0.5, 0.99, 0.97)
    for i in range(17):  # fronds that bend outward all round
        a = (i - 8) * 9.5 + rng.normal(0, 3)
        lay(cells[4], c['gold' if i in (3, 12) else 'fern'], 0.5 + a * 0.0012, 0.98, 0.9 - abs(a) * 0.0035 + rng.normal(0, 0.04), -a, i % 2, 0.62 + 0.4 * (i % 3) / 2)
    for i in range(34):
        x = rng.uniform(0.2, 0.8)
        lay(cells[5], c[('sapling', 'herb', 'twig')[i % 3]], x, 0.99 - rng.random() * 0.36 * (1 - i / 34), rng.uniform(0.36, 0.6), (0.5 - x) * 110 + rng.normal(0, 14), i % 2, 0.5 + 0.55 * i / 34)
    for i in range(9):
        lay(cells[6], c['straw' if i % 3 == 0 else 'grass'], rng.uniform(0.3, 0.7), 1.0, rng.uniform(0.6, 0.95), rng.normal(0, 13), i % 2, rng.uniform(0.7, 1.05))
    for i in range(5):
        lay(cells[6], c['herb'], rng.uniform(0.2, 0.8), 1.0, rng.uniform(0.3, 0.45), rng.normal(0, 25), i % 2, 0.9)
    for i in range(9):
        lay(cells[7], c['dead'], rng.uniform(0.3, 0.7), 1.0, rng.uniform(0.6, 0.98), rng.normal(0, 30), i % 2, rng.uniform(0.55, 1.05))
    sheet = Image.new('RGBA', (CELL * 4, CELL * 2), (0, 0, 0, 0))
    for i, cell in enumerate(cells):
        ImageDraw.Draw(cell).rectangle([0, 0, CELL * 2 - 1, 5], fill=(0, 0, 0, 0))
        small = spread(cell.resize((CELL, CELL), Image.LANCZOS))
        sheet.paste(small, ((i % 4) * CELL, (i // 4) * CELL))
    return sheet


def even(a, radius=60):
    """Takes the slow changes of light out of a photograph."""
    a = np.asarray(a, np.float32)
    slow = np.asarray(Image.fromarray(a.astype(np.uint8)).filter(ImageFilter.GaussianBlur(radius)), np.float32)
    return a * (slow.mean((0, 1)) / np.maximum(slow, 8)) ** 0.8


def seamless(a, edge, axis):
    """Blends the end into the beginning, so that it repeats."""
    a = np.asarray(a, np.float32)
    n = a.shape[axis]
    a = np.moveaxis(a, axis, 0)
    t = np.linspace(0, 1, edge).reshape(-1, *[1] * (a.ndim - 1))
    out = a[: n - edge].copy()
    out[:edge] = out[:edge] * t + a[n - edge:] * (1 - t)
    return np.moveaxis(out, 0, axis)


def bark(rng):
    """Four strips that repeat upward: pine, oak, birch, and an old trunk without bark. Below 1/8: its sawn end."""
    strips = []
    for name, tint, dark in (('bark_pine', (134, 118, 106), 0.9), ('bark_oak', (112, 104, 94), 0.9), ('bark_birch', (178, 176, 166), 0.55), ('bark_bare', (150, 134, 120), 1.0)):
        a = even(photo(name).convert('RGB').resize((128, 1100), Image.LANCZOS), 40)
        a = seamless(a, 76, 0)
        grey = a.mean(-1) / a.mean()
        c = np.array(tint, np.float32) * (0.75 * grey + 0.25)[..., None] ** (1.25 * dark) * (0.65 + 0.35 * a / a.mean(-1, keepdims=True))
        if name == 'bark_bare':  # silver with long black cracks
            grain = tile_noise(rng, 128, 1024, 3, 60, 14).T
            c = mix(c, (174, 166, 158), step(-0.4, 1.4, tile_noise(rng, 128, 1024, 1, 12, 6).T) * 0.5)
            c = c * (1 + 0.1 * grain)[..., None]
            c = mix(c, (38, 28, 24), step(1.5, 2.1, grain) * 0.85)
        else:  # lichen
            c = mix(c, (138, 146, 118), step(0.9, 2.0, tile_noise(rng, 1024, 128, 3, 24)) * 0.4)
        strips.append(c)
    return np.concatenate(strips, 1)


def sawn(size=256):
    y, x = (np.mgrid[0:size, 0:size] + 0.5) / size * 2 - 1
    rng = np.random.default_rng(3)
    wobble = tile_noise(rng, size, size, 1, 5) * 0.03
    r = np.hypot(x - 0.06, y + 0.04) + wobble
    c = mix((226, 188, 134), (188, 140, 88), 0.5 + 0.5 * np.sin(r * 74 + 3 * wobble))
    c = mix(c, (196, 138, 84), step(0.4, 0.0, r) * 0.6)
    c = c * (1 + 0.05 * tile_noise(rng, size, size, 4, 60, 20))[..., None]  # the marks of the saw
    a = np.arctan2(y + 0.04, x - 0.06)
    c = mix(c, (92, 60, 38), np.exp(-((a - 0.7) / (0.02 / np.maximum(r, 0.05))) ** 2) * step(0.85, 0.3, r))
    return mix(c, (84, 66, 54), step(0.9, 0.96, r))


def forest(rng, c, w=2048, h=1024):
    """28 m of forest, 14 m high: trunks and crowns, the furthest first and palest. It repeats sideways."""
    big = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    veil = np.array([150, 164, 140], np.float32)
    barks = np.asarray(Image.fromarray(np.clip(bark(rng), 0, 255).astype(np.uint8)))

    def put(cut, x, y, size, turn, flip, light, haze):
        for shift in (-1, 0, 1):
            if -0.35 < x + shift < 1.35:
                part = lay_hazy(cut, light, haze)
                lay(big, part, x + shift, y, size, turn, flip)

    known = {}

    def lay_hazy(cut, light, haze):
        key = (id(cut), round(light, 1), haze)
        if key not in known:
            a = np.asarray(cut.resize((cut.width // 2, cut.height // 2), Image.LANCZOS), np.float32)
            rgb = a[..., :3] * round(light, 1) * (1 - haze) + veil * haze
            known[key] = Image.fromarray(np.concatenate([np.clip(rgb, 0, 255), a[..., 3:]], -1).astype(np.uint8), 'RGBA')
        return known[key]

    names = ('maple', 'oak', 'pine', 'spruce', 'maple')
    for layer, (count, haze, thick, crowns) in enumerate(((36, 0.55, 8, 170), (26, 0.32, 13, 170), (15, 0.12, 20, 130))):
        # A dark ground between the trunks: the shade deep in the forest.
        shade = np.array([30, 38, 26], np.float32) * (1 - haze) + veil * haze * 0.55
        ripple = tile_noise(rng, 4, w, 2, 30)[0] * 0.05
        yy = np.linspace(0, 1, h)[:, None]
        cover = step(0, 0.08, yy - (0.3 + layer * 0.14 + ripple)[None, :]) * (0.92 if layer == 0 else 0.55)
        fade = (0.55 + 0.75 * (1 - yy))[..., None] * np.ones((1, w, 1))
        wall = np.concatenate([np.clip(shade * fade, 0, 255), (cover * 255)[..., None]], -1).astype(np.uint8)
        big.alpha_composite(Image.fromarray(wall, 'RGBA'))
        for i in range(count):
            x, lean = (i + rng.uniform(0.1, 0.9)) / count, rng.normal(0, 0.012)
            r = thick * rng.uniform(0.6, 1.3)
            strip = int(rng.choice([0, 0, 1, 1, 2]))
            from_top = int(rng.uniform(0.02, 0.14) * h)
            for shift in (-w, 0, w):
                left = int(x * w + shift - r)
                if left > w or left < -2 * r:
                    continue
                part = Image.fromarray(barks[from_top:h, strip * 128:(strip + 1) * 128]).resize((int(r * 2), h - from_top))
                a = np.asarray(part, np.float32)
                round_ = 0.35 + 0.65 * np.sqrt(np.clip(1 - np.linspace(-0.8, 1.1, a.shape[1]) ** 2 * 0.8, 0, 1))
                a = a * round_[None, :, None] * 0.62 * (1 - haze) + veil * haze
                part = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).convert('RGBA')
                part = part.transform((part.width + 40, part.height), Image.AFFINE, (1, lean, -20 - lean * part.height / 2, 0, 1, 0))
                big.alpha_composite(part.crop((max(0, -left), 0, part.width, part.height)), (max(0, left), from_top))
            kind = ('pine', 'maple', 'oak')[strip]
            for k in range(4):  # its own crown, so that no trunk ends in the open
                put(c[kind], x + rng.normal(0, 0.012), from_top / h + 0.08 + k * 0.05, rng.uniform(0.11, 0.17), (k - 1.5) * 38, k % 2, rng.uniform(0.85, 1.1), haze)
        for i in range(crowns):
            y = rng.uniform(0.1, 0.78)
            put(c[names[rng.integers(5)]], rng.random(), y + 0.1, rng.uniform(0.09, 0.19) * (0.8 + layer * 0.2), rng.normal(0, 55), i % 2, (0.9 - 0.42 * y) * rng.uniform(0.75, 1.15), haze)
        for i in range(40 if layer else 26):
            put(c[('herb', 'sapling', 'twig', 'fern', 'maple')[i % 5]], rng.random(), rng.uniform(0.94, 1.02), rng.uniform(0.07, 0.17) * (0.7 + layer * 0.25), rng.normal(0, 28), i % 2, rng.uniform(0.5, 0.85), haze)
    a = np.asarray(big, np.float32)
    return spread(Image.fromarray(np.concatenate([a[..., :3], np.clip((a[..., 3:] - 60) * 1.6, 0, 255)], -1).astype(np.uint8), 'RGBA'))


HALF, LONG = 6, 48  # metres: the road picture is 12 wide and repeats every 48


def road(rng, w=512, h=2048):
    """From above: two pale tracks in brown dirt, ridges of loose earth, and leaves toward the trees."""
    x = np.linspace(-HALF, HALF, w)[None, :]
    big, mid, small = (tile_noise(rng, h, w, *k) for k in ((2, 12), (8, 60), (40, 240)))
    long = tile_noise(rng, w, h, 1, 14, 0.3).T
    lines = tile_noise(rng, w, h, 3, 120, 14).T
    bend = 0.10 * long[:, w // 2:w // 2 + 1] + 0.06 * mid
    off = x + bend
    dirt = mix((122, 97, 78), (152, 125, 101), step(-1.4, 1.6, mid + 0.5 * lines))
    dirt = dirt * (1 + 0.06 * lines + 0.05 * small)[..., None]
    tracks = sum(p * np.exp(-np.abs((off - at) / wide) ** 3) for at, wide, p in ((-1.02, 0.34, 1), (0.98, 0.34, 1), (0.1, 0.24, 0.35)))
    c = mix(dirt, (188, 158, 128), np.clip(tracks * (0.72 + 0.14 * lines + 0.12 * mid), 0, 0.95))
    ridge = sum(np.exp(-((off - at) / 0.13) ** 2) for at in (-1.62, -0.42, 0.5, 1.6, 2.05))
    c = mix(c, (92, 70, 56), np.clip(ridge * (0.45 + 0.25 * lines), 0, 0.75))
    # The tread of tyres in the soft edge.
    z = np.linspace(0, LONG, h, endpoint=False)[:, None]
    tread = np.exp(-((off - 1.78) / 0.13) ** 2) * (0.5 + 0.5 * np.sin(z * 2 * np.pi * 7)) * step(0, 0.8, big)
    c = c * (1 - 0.2 * tread)[..., None]
    # Beside it: dead leaves with grass growing through them.
    away = np.abs(off)
    n = 256
    tile = seamless(seamless(even(np.asarray(photo('litter').convert('RGB').resize((n + 40, n + 40), Image.LANCZOS))), 40, 0), 40, 1)
    litter = np.tile(tile, (h // n, w // n, 1))
    grey = litter.mean(-1, keepdims=True)
    litter = np.clip((grey * 0.55 + litter * 0.45) / litter.mean(), 0.05, 2.2) ** 0.72 * np.array([134, 116, 96]) * (1 + 0.1 * mid)[..., None]
    c = mix(c, litter, step(2.0, 2.75, away + 0.22 * mid + 0.12 * small))
    grass = mix((74, 86, 44), (118, 126, 68), step(-1, 1.4, small + 0.5 * mid))
    tuft = step(0.2, 1.3, mid + 0.5 * big + 0.4 * small) * step(2.1, 2.7, away) * step(6.4, 4.4, away)
    c = mix(c, grass, tuft * 0.8)
    c = c * (1 - 0.32 * step(3.4, 5.8, away))[..., None]  # the shade of the trees
    # Single fallen leaves.
    image = Image.fromarray(np.clip(c, 0, 255).astype(np.uint8)).resize((w * 2, h * 2), Image.LANCZOS)
    draw = ImageDraw.Draw(image)
    for i in range(5200):
        px, py = rng.normal(0, 0.33) * w * 2 + w, rng.random() * h * 2
        if abs(px - w) < w * 0.36 and rng.random() < 0.8:
            continue
        r, a = rng.uniform(2, 5), rng.random() * 6.3
        tone = np.array([(176, 134, 88), (146, 100, 62), (112, 80, 54), (196, 164, 108), (128, 124, 66)][rng.integers(5)]) * rng.uniform(0.75, 1.1)
        draw.polygon([(px + np.cos(a + k) * r * s, py + np.sin(a + k) * r * s) for k, s in ((0, 1.3), (1.2, 0.6), (3.14, 1.3), (4.6, 0.6))], fill=tuple(int(v) for v in tone))
    return np.asarray(image.resize((w, h), Image.LANCZOS), np.float32)


def grit(rng, n=512):
    """Red: gravel. Green: leaves on the ground. Blue: blotches. Laid over the road close to the eyes."""
    from ground import stones
    image = Image.new('L', (n * 2, n * 2), 60)
    draw = ImageDraw.Draw(image)
    for i in range(2600):
        x, y, r, a = rng.random() * 2 * n, rng.random() * 2 * n, rng.uniform(9, 26), rng.random() * 6.3
        tone = int(np.clip(rng.normal(90 + 60 * i / 2600, 38), 15, 240))
        for ox in (-2 * n, 0, 2 * n):
            for oy in (-2 * n, 0, 2 * n):
                p = [(x + ox + np.cos(a + k) * r * s, y + oy + np.sin(a + k) * r * s) for k, s in ((0, 1.25), (0.6, 0.72), (1.57, 0.5), (2.5, 0.7), (3.14, 1.15), (3.8, 0.7), (4.7, 0.5), (5.6, 0.72))]
                draw.polygon([(q + 2, s + 3) for q, s in p], fill=int(tone * 0.35))
                draw.polygon(p, fill=tone)
                draw.line([p[0], p[4]], fill=int(tone * 0.7), width=1)
    leaves = np.asarray(image.resize((n, n), Image.BOX), np.float32)
    out = []
    for a, wide in ((stones(rng, n, 2600, 1.5, 16), 50), (leaves, 42), (tile_noise(rng, n, n, 2, 20), 30)):
        out.append(np.clip(128 + (a - a.mean()) / a.std() * wide, 0, 255))
    return np.stack(out, -1)


def rock(rng, n=1024):
    """14 m of cliff: beds of grey and rusty sandstone with dark cracks. Repeats both ways."""
    crag = np.asarray(photo('rock').convert('RGB').resize((n // 2 + 60, n // 2 + 60), Image.LANCZOS))
    tile = seamless(seamless(even(crag, 50), 60, 0), 60, 1)
    tile = np.concatenate([np.concatenate([tile, tile[:, ::-1]], 1), np.concatenate([tile[::-1], tile[::-1, ::-1]], 1)], 0)
    grey = tile.mean(-1) / tile.mean()
    warp = tile_noise(rng, n, n, 1, 6) * 9 + tile_noise(rng, n, n, 6, 40) * 3
    y = np.arange(n)[:, None] + warp
    beds = np.concatenate([[0], np.sort(rng.choice(np.arange(3, 61), 15, replace=False)) * 16, [n]])
    line = np.min([np.abs(y - b) for b in beds], 0)
    which = np.clip(np.searchsorted(beds, np.clip(y, 0, n - 1), 'right') - 1, 0, len(beds) - 2)
    tone = rng.uniform(0.78, 1.14, len(beds))[which]
    warm = np.clip(rng.uniform(-0.3, 0.9, len(beds))[which] + 0.35 * tile_noise(rng, n, n, 2, 10), 0, 1)
    c = mix((142, 136, 128), (178, 136, 92), warm * 0.75) * (tone * (0.45 + 0.55 * grey) * (1 + 0.06 * tile_noise(rng, n, n, 60, 300)))[..., None]
    c = mix(c, (44, 40, 38), np.exp(-(line / 4.5) ** 2) * 0.8)
    c = c * (1 + 0.16 * np.exp(-((line - 9) / 6) ** 2))[..., None]
    up = tile_noise(rng, n, n, 3, 26, 0.35)
    crack = step(0.055, 0.0, np.abs(up)) * step(0.1, 0.9, tile_noise(rng, n, n, 2, 9))
    c = mix(c, (42, 38, 36), crack * 0.75)
    streaks = step(0.7, 2, tile_noise(rng, n, n, 2, 60, 5).T)
    c = mix(c, (74, 72, 70), streaks * 0.35)
    return mix(c, (96, 104, 62), step(1.3, 2.4, tile_noise(rng, n, n, 5, 50) + 0.8 * np.exp(-(line / 14) ** 2)) * 0.6)


def canyon(out):
    """Unroll the face from cap to talus. Below it, keep four separate crowns for the slope."""
    edge = Image.open(REFERENCE / '02.Canyon edge.jpeg').convert('RGB')
    forest = Image.open(REFERENCE / '02.Canyon top view.jpeg').convert('RGB')
    tile = seamless(seamless(forest.crop((1030, 0, 1334, 304)), 48, 0), 48, 1)
    save(NATURE / 'canopy.webp', tile, 92)
    atlas = Image.new('RGBA', (1024, 512))
    x = np.arange(500, 1190)
    cap = np.interp(x, [500, 560, 690, 750, 851, 945, 1040, 1189], [235, 214, 222, 242, 228, 237, 252, 257])
    foot = np.interp(x, [500, 560, 680, 740, 850, 937, 1020, 1189], [318, 351, 325, 344, 370, 395, 347, 361])
    y = cap + (foot - cap) * np.linspace(0, 1, 160)[:, None]
    face = np.asarray(edge)[y.astype(int), x]
    atlas.paste(Image.fromarray(seamless(face, 26, 1).astype('uint8')).resize((1024, 256)), (0, 0))
    rng = np.random.default_rng(133)
    y, x = np.mgrid[-1:1:256j, -1:1:256j]
    for i, (cx, cy) in enumerate([(555, 452), (809, 466), (1032, 503), (1225, 480)]):
        crown = edge.crop((cx - 60, cy - 66, cx + 60, cy + 66)).resize((256, 256))
        light = np.asarray(crown).mean(-1)
        radius = 0.81 + tile_noise(rng, 256, 256, 3, 55) * 0.045 + (light - 65) / 550
        crown.putalpha(Image.fromarray((np.hypot(x, y) < np.minimum(radius, 0.98)).astype('uint8') * 255))
        atlas.paste(crown, (i * 256, 256))
    atlas.save(out / 'bluff.webp', quality=92)
    # Bank gravel. The colours come from the exposed bar inside the bend.
    palette = np.asarray(forest.crop((649, 260, 666, 284))).reshape(-1, 3)
    bed = Image.new('RGB', (256, 256), (66, 54, 44))
    draw = ImageDraw.Draw(bed)
    for i in range(1900):
        x, y = rng.integers(0, 256, 2)
        r = rng.uniform(1, 4 + 6 * i / 1900)
        rgb = palette[rng.integers(len(palette))].astype(float)
        for dx in (0, -256 if x > 128 else 256):
            for dy in (0, -256 if y > 128 else 256):
                for offset, light in [(2, 0.45), (0, 1)]:
                    a, b = x + dx, y + dy + offset
                    draw.polygon([(a - r, b), (a - 0.6*r, b - 0.6*r), (a + 0.8*r, b - 0.4*r),
                                  (a + r, b + 0.3*r), (a, b + 0.65*r)], tuple((rgb * light).astype(int)))
    bed.save(out / 'gravel.webp', quality=90)


def crow():
    """The left side of the crow, on a sheet of 512 by 512, and brighter than drawn: a crow is black, but it shines."""
    picture = Image.open(REFERENCE / '02.Crows.orthogonal.jpeg').convert('RGB').crop((292, 340, 692, 672)).resize((512, 425), Image.LANCZOS)
    a = np.asarray(picture, np.float32)
    body = (a.mean(-1) < 128)
    body = np.asarray(Image.fromarray((body * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(7)), np.float32) / 255
    a = np.concatenate([a, body[..., None] * 255], -1)
    out = Image.new('RGB', (512, 512), (30, 31, 38))
    out.paste(spread(Image.fromarray(a.astype(np.uint8), 'RGBA')).convert('RGB'), (0, 0))
    return out


def detour(w=512, h=384):
    """The sign from the picture, with GO BACK sprayed under the arrow."""
    from paint import FONT, brush, curve
    from PIL import ImageFont
    rng = np.random.default_rng(8)
    image = Image.new('RGB', (w * 2, h * 2), (32, 26, 22))
    draw = ImageDraw.Draw(image)
    draw.rounded_rectangle([8, 8, w * 2 - 9, h * 2 - 9], 46, fill=(240, 96, 30))
    draw.rounded_rectangle([26, 26, w * 2 - 27, h * 2 - 27], 34, outline=(30, 24, 22), width=11)
    font = ImageFont.truetype(FONT, 176)
    gap, x = 14, 0
    wide = [draw.textlength(t, font) for t in 'DETOUR']
    x = (w * 2 - sum(wide) - gap * 5) / 2
    for t, one in zip('DETOUR', wide):
        draw.text((x, 172), t, (28, 23, 22), font, anchor='lm')
        x += one + gap
    draw.rectangle([190, 352, 720, 402], fill=(28, 23, 22))
    draw.polygon([(690, 286), (850, 377), (690, 468)], fill=(28, 23, 22))
    spray = Image.new('L', image.size, 0)
    pen = ImageDraw.Draw(spray)
    strokes = {
        'G': [[(0.95, 0.15), (0.5, 0), (0.05, 0.4), (0.15, 0.9), (0.6, 1), (0.95, 0.75), (0.95, 0.52), (0.55, 0.52)]],
        'o': [[(0.5, 0.4), (0.1, 0.55), (0.1, 0.9), (0.5, 1), (0.9, 0.85), (0.88, 0.5), (0.5, 0.4)]],
        'b': [[(0.12, 0), (0.12, 1)], [(0.12, 0.6), (0.5, 0.42), (0.9, 0.62), (0.8, 0.95), (0.12, 0.98)]],
        'a': [[(0.85, 0.48), (0.4, 0.4), (0.08, 0.7), (0.3, 1), (0.85, 0.85)], [(0.87, 0.42), (0.95, 1)]],
        'c': [[(0.9, 0.5), (0.45, 0.4), (0.08, 0.7), (0.4, 1), (0.9, 0.92)]],
        'k': [[(0.12, 0), (0.14, 1)], [(0.85, 0.4), (0.16, 0.72)], [(0.3, 0.66), (0.92, 1)]],
    }
    for t, x, wide in (('G', 90, 150), ('o', 262, 120), ('b', 470, 110), ('a', 602, 115), ('c', 736, 100), ('k', 850, 110)):
        for stroke in strokes[t]:
            brush(pen, rng, [tuple(q) for q in curve(stroke) * [wide, 190] + [x, 498 + rng.uniform(-8, 8)]], 25)
    image.paste((22, 19, 20), (0, 0), spray.filter(ImageFilter.GaussianBlur(3)))
    a = np.asarray(image.resize((w, h), Image.LANCZOS), np.float32) * (1 + 0.04 * tile_noise(rng, h, w, 1, 14))[..., None]
    return mix(a, (112, 78, 56), step(1.7, 2.6, tile_noise(rng, h, w, 3, 40)) * 0.6)


def make(out, shared):
    out.mkdir(exist_ok=True)
    c = cuts()
    save(NATURE / 'foliage.webp', foliage(np.random.default_rng(2), c), 86)
    strips = bark(np.random.default_rng(4))
    save(NATURE / 'bark.webp', strips, 86)
    save(NATURE / 'forest.webp', forest(np.random.default_rng(6), c), 82)
    save(out / 'road.webp', road(np.random.default_rng(7)), 86)
    save(out / 'grit.webp', grit(np.random.default_rng(8)), 84)
    save(out / 'rock.webp', rock(np.random.default_rng(9)), 84)
    canyon(out)
    # Small things on one sheet: crow, sawn wood, the sign.
    things = Image.new('RGB', (1024, 512), (128, 128, 128))
    things.paste(crow(), (0, 0))
    things.paste(Image.fromarray(np.clip(detour(), 0, 255).astype(np.uint8)).resize((512, 256), Image.LANCZOS), (512, 0))
    things.paste(Image.fromarray(np.clip(sawn(), 0, 255).astype(np.uint8)), (512, 256))
    things.paste((255, 255, 255), (768, 256, 1024, 512))
    save(out / 'things.webp', things, 90)
    lake_signs.make(out)
    lake_view.make(out)
    waving_man.make(out)
    roadblock(shared)


def roadblock(shared):
    """The boulder from four sides and the stick from two, with their two ends. src/objects/roadblock.ts lays them on."""
    sheet = Image.new('RGB', (1024, 512), (128, 122, 114))
    places, shape = {}, {}
    stone = Image.open(REFERENCE / '02.rock orthogonal views.jpeg').convert('RGB')
    stick = Image.open(REFERENCE / '02.stick.orthogonal views.jpeg').convert('RGB')

    def put(name, picture, box, at, size, away):
        part = picture.crop(box)
        a = np.asarray(part, np.float32)
        # The stick is brown on white with a grey shadow, and the stone is grey on blue.
        solid = a[..., 0] - a[..., 2] > away if name.startswith('stick') else np.abs(a - a[1, 1]).sum(-1) > away
        solid = np.asarray(Image.fromarray((solid * 255).astype(np.uint8)).filter(ImageFilter.MedianFilter(5)).filter(ImageFilter.MinFilter(5)), np.float32)
        cut = spread(Image.fromarray(np.concatenate([a, solid[..., None]], -1).astype(np.uint8), 'RGBA')).convert('RGB')
        sheet.paste(cut.resize(size, Image.LANCZOS), at)
        if name in ('stick_front', 'stick_top'):  # where its middle is and how thick it is, along its length
            columns = [np.where(solid[:, int(x)] > 0)[0] for x in np.linspace(3, solid.shape[1] - 4, 49)]
            columns = [c if len(c) else columns[min(range(49), key=lambda k: abs(k - i) if len(columns[k]) else 99)] for i, c in enumerate(columns)]
            shape[name] = [[round(float(c.min() + c.max()) / 2 / solid.shape[0], 3), round(float(c.max() - c.min() + 3) / 2 / solid.shape[0], 3)] for c in columns]
        places[name] = [at[0] / 1024, at[1] / 512, size[0] / 1024, size[1] / 512]
    put('front', stone, (461, 311, 691, 527), (0, 0), (256, 256), 60)
    put('back', stone, (461, 596, 691, 811), (256, 0), (256, 256), 60)
    put('side', stone, (135, 311, 298, 527), (512, 0), (192, 256), 60)
    put('top', stone, (461, 69, 691, 230), (704, 0), (256, 192), 60)
    put('stick_front', stick, (223, 234, 1121, 334), (0, 256), (1024, 112), 26)
    put('stick_top', stick, (223, 66, 1121, 166), (0, 368), (1024, 112), 26)
    put('stick_end', stick, (74, 240, 160, 330), (960, 0), (64, 64), 26)
    save(shared / 'roadblock.webp', sheet, 90)
    (shared / 'roadblock.json').write_text(json.dumps({'cuts': places, 'shape': shape}) + '\n')
