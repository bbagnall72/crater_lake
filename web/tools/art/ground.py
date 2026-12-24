"""The ground from above: colour with baked shadows, near and far, and the small stones and straw that go over it."""
import json
import numpy as np
from noise import Field, blur, linear, mix, save, srgb, step, tile_noise


def smooth(line, times=3):
    """Rounds the corners of a line. src/areas/roadside/layout.ts does the same."""
    line = np.array(line, float)
    for _ in range(times):
        a, b = line[:-1], line[1:]
        line = np.concatenate([line[:1], np.stack([a * 0.75 + b * 0.25, a * 0.25 + b * 0.75], 1).reshape(-1, 2), line[-1:]])
    return line


def edge_x(line, z):
    return np.interp(z, line[:, 1], line[:, 0])


def inside_right(line, x, z):
    """Metres into the right-hand field, roughly. The line goes from north to south."""
    d = np.full(x.shape, 1e9, np.float32)
    for a, b in zip(line[:-1], line[1:]):
        ab = b - a
        t = np.clip(((x - a[0]) * ab[0] + (z - a[1]) * ab[1]) / (ab @ ab), 0, 1)
        d = np.minimum(d, np.hypot(x - a[0] - t * ab[0], z - a[1] - t * ab[1]))
    return np.where(x > edge_x(line, z), d, -d)


def shadow_of(planes, x, z, sun):
    """Where a convex solid, given as rows of (normal, offset), stands between the ground and the sun."""
    near, far = np.zeros(x.shape, np.float32), np.full(x.shape, 1e9, np.float32)
    for nx, ny, nz, d in planes:
        up = nx * sun[0] + ny * sun[1] + nz * sun[2]
        gap = d - (nx * x + nz * z)
        if abs(up) < 1e-6:
            far = np.where(gap < 0, -1, far)
        elif up > 0:
            far = np.minimum(far, gap / up)
        else:
            near = np.maximum(near, gap / up)
    return near < far


def box(x0, x1, y0, y1, z0, z1):
    return [(1, 0, 0, x1), (-1, 0, 0, -x0), (0, 1, 0, y1), (0, -1, 0, -y0), (0, 0, 1, z1), (0, 0, -1, -z0)]


def solids(l):
    tx, tz = l['truck']
    out = [box(tx - 0.92, tx + 0.92, 0.42, 1.2, tz - 2.7, tz + 2.7), box(tx - 0.78, tx + 0.78, 1.1, 1.8, tz - 0.9, tz + 0.9)]
    for x in (-0.8, 0.8):
        for z in (-1.8, 1.6):
            out.append(box(tx + x - 0.12, tx + x + 0.12, 0, 0.8, tz + z - 0.4, tz + z + 0.4))
    h = l['house']
    x0, x1, z0, z1 = h['x'] - h['width'] / 2, h['x'] + h['width'] / 2, h['z'] - h['depth'] / 2, h['z'] + h['depth'] / 2
    slope = (h['ridge'] - h['eave']) / (h['depth'] / 2 + 0.3)
    gable = [(1, 0, 0, x1 + 0.35), (-1, 0, 0, -(x0 - 0.35)), (0, -1, 0, -h['eave'] + 0.1), (0, 1, slope, h['ridge'] + slope * h['z']), (0, 1, -slope, h['ridge'] - slope * h['z'])]
    out += [box(x0, x1, 0, h['eave'], z0, z1), gable, box(x0 - 0.3, x1 + 0.3, 2.35, 2.5, z1, z1 + h['porch'] + 0.3), box(x0, x1, 0, h['floor'], z1, z1 + h['porch'])]
    for i in range(4):
        x = x0 + 0.1 + i * (x1 - x0 - 0.2) / 3
        out.append(box(x - 0.07, x + 0.07, 0, 2.4, z1 + h['porch'] - 0.15, z1 + h['porch']))
    for px, pz in l['poles']:
        out.append(box(px - 0.13, px + 0.13, 0, 8.6, pz - 0.13, pz + 0.13))
    sx, sz = l['sign']
    out.append(box(sx - 1.3, sx + 1.3, 2, 3.1, sz - 0.03, sz + 0.03))
    return out


def colour(l, fields, x, z):
    """Colour of the ground at these places, without shadows. The road is the only grey thing: the shader tells by that."""
    big, mid, small, fine = (f.at(x, z) for f in fields)
    long = fields[1].at(x * 6, z * 0.35)  # drawn out along the road
    right, left = smooth(l['wheatRight']), smooth(l['wheatLeft'])
    in_right, in_left = inside_right(right, x, z), edge_x(left, z) - x
    off = np.abs(x - l['road']['x'])
    # Dry grass, gold with green in it, and bare dirt.
    gold, green, dirt = (178, 153, 108), (134, 124, 74), (166, 143, 114)
    c = mix(gold, (158, 133, 91), step(-0.6, 1.2, mid + small * 0.4))
    c = mix(c, green, step(0.2, 1.6, big * 0.5 + mid * 0.6 + small * 0.5) * 0.7)
    h = l['house']
    yard = np.exp(-(((x - h['x'] + 5.2) / 3.0) ** 2 + ((z - h['z'] - 3.5) / 5) ** 2))
    path = np.exp(-((z - (-1.6 - 0.12 * (x - 1.2))) / 0.8) ** 2) * step(0.5, 2, x) * step(14, 11.5, x)
    # Between the plants, where plants.ts lets them grow, the ground lies in their shade.
    grown = step(-0.9, 0.1, np.sin(x * 0.9 + np.sin(z * 0.6) * 1.7) * np.sin(z * 0.75 + np.sin(x * 0.5) * 1.3) + 0.25 * small)
    c = mix(c, (122, 104, 64), grown * 0.6)
    bare = step(0.5, 1.9, small * 0.3 + mid * 0.55 + big * 0.25 + yard * 1.3 + path * 1.5)
    c = mix(c, dirt, bare * 0.9)
    # Under the wheat and in the far fields: straw.
    broad = fields[0].at(x * 0.31 + z * 0.09, z * 0.27)
    straw = mix((200, 160, 98), (214, 176, 114), step(-2.2, 2.2, broad + small * 0.5))
    rows = 0.5 + 0.5 * np.sin((x * 0.92 + z * 0.4) * 2.1 + mid * 0.5)
    straw = straw * (0.97 + 0.03 * rows[..., None])
    c = mix(c, straw, step(-0.5, 0.5, np.maximum(in_right, in_left) + small * 0.4))
    # The road: gravel, two pairs of paler tracks, and crumbling edges.
    streak = fields[2].at(x * 2.3, z * 0.16)
    # Loose dark gravel, thrown up into low ridges between the tracks that the wheels have cleared.
    worn = l['road']['x'] + 0.07 * mid + 0.04 * np.sin(z * 0.19)
    gravel = mix((128, 115, 100), (152, 138, 120), step(-1.6, 1.6, streak + fine * 0.5))
    lines = fields[3].at(x * 1.3, z * 0.035)
    gravel = gravel * (1 + 0.055 * np.clip(lines, -2, 2))[..., None]
    tracks = sum(w * np.exp(-(np.abs((x - worn - t + 0.02 * lines) / (wide * 0.8)) ** 3)) for t, wide, w in ((-2.35, 0.2, 0.7), (-0.85, 0.26, 1), (0.72, 0.23, 0.85), (2.25, 0.24, 0.75)))
    gravel = mix(gravel, (163, 140, 114), np.clip(tracks * (0.72 + 0.1 * long + 0.1 * streak), 0, 0.92))
    ridges = sum(np.exp(-((x - worn - t) / 0.24) ** 2) for t in (-3.0, -1.6, -0.1, 1.5, 2.95))
    gravel = gravel * (1 - 0.08 * np.clip(ridges * (1 + 0.4 * streak), 0, 1.2)[..., None])
    lay = np.exp(-(((x - 1.6) / 1.6) ** 2 + ((z - 0.6) / 5.5) ** 2)) * 1.1  # gravel spread where cars pull over
    road = step(0.35, -0.45, off - l['road']['half'] + small * 0.3 + fine * 0.18 + mid * 0.2 - lay)
    c = mix(c, gravel, road)
    return c * (1 + 0.05 * fine[..., None] + 0.04 * small[..., None])


def lit(l, x, z, c, per):
    """Colours in linear light, with the shadows of everything that stands on the ground."""
    sun = np.array(l['sun']) / np.linalg.norm(l['sun'])
    dark = np.zeros(x.shape, bool)
    for planes in solids(l):
        dark |= shadow_of(planes, x, z, sun)
    soft = blur(dark, 0.07 * per)
    tx, tz = l['truck']
    under = blur((np.abs(x - tx) < 0.85) & (np.abs(z - tz) < 2.6), 0.3 * per)
    h = l['house']
    by_wall = blur((np.abs(x - h['x']) < h['width'] / 2) & (z > h['z'] - h['depth'] / 2) & (z < h['z'] + h['depth'] / 2 + h['porch']), 0.5 * per)
    light = (1 - soft[..., None] * np.array([0.68, 0.65, 0.58])) * (1 - 0.75 * under[..., None]) * (1 - 0.55 * by_wall[..., None])
    return linear(c) * light


def make(out, l):
    rng = np.random.default_rng(7)
    fields = [Field(rng, 160, 2, 12), Field(rng, 40, 3, 16), Field(rng, 13, 4, 24), Field(rng, 3.7, 6, 60)]
    # Name, size in pixels, and the piece of the world: west, north, width, depth. The road far away is a narrow strip.
    for name, w, h, x0, z0, wide, deep in (
        ('near', 1024, 1024, *l['near'], l['near'][2]), ('far', 512, 512, *l['far'], l['far'][2]), ('road', 256, 1024, *l['strip']),
    ):
        x, z = np.meshgrid((x0 + (np.arange(w * 2) + 0.5) / (w * 2) * wide).astype(np.float32), (z0 + (np.arange(h * 2) + 0.5) / (h * 2) * deep).astype(np.float32))
        c = colour(l, fields, x, z)
        # Grit: single pebbles and stems are smaller than a dot of this picture, but they make it uneven.
        rough = np.clip(blur(0.5 + 0.17 * rng.standard_normal(x.shape), 0.9) - 0.5, -0.2, 0.2)[..., None]
        c = c * (1 + rough * np.where(np.ptp(c, -1)[..., None] < 45, 1.5, 1.2))
        c = lit(l, x, z, c, w * 2 / wide) if name == 'near' else linear(c)
        if name == 'far':  # the grain of the fields, and the lines that a combine leaves
            grain = blur(rng.random((h * 2, w * 2)), 1.2)
            across = 0.5 + 0.5 * np.sin((z + 14 * np.sin(x * 0.012)) * 0.72)
            c = c * (1 + 0.5 * (grain - 0.5) - 0.07 * across ** 6)[..., None]
        save(out / f'ground_{name}.webp', srgb(c.reshape(h, 2, w, 2, 3).mean((1, 3))), 88)
    save(out / 'ground_detail.webp', detail(rng), 88)


def stones(rng, n, count, small, large):
    """Grit, with single stones of every size on it, lit from the upper left. Repeats without a seam."""
    grit = tile_noise(rng, n, n, 60, 420) + 0.5 * tile_noise(rng, n, n, 200, 500)
    out = 1 + 0.3 * grit
    sizes = small * (1 - rng.random(count) * (1 - (small / large) ** 1.9)) ** (-1 / 1.9)
    for r in np.sort(sizes):
        cx, cy, a, tone = rng.integers(n), rng.integers(n), rng.random() * np.pi, rng.normal(1.12, 0.17)
        k = int(r * 1.5) + 3
        yy, xx = np.mgrid[-k:k + 1, -k:k + 1].astype(np.float32)
        u, v = xx * np.cos(a) + yy * np.sin(a), -xx * np.sin(a) + yy * np.cos(a)
        wide = r * rng.uniform(0.6, 0.95)
        corner = rng.uniform(1.7, 3)
        far = (np.abs(u / r) ** corner + np.abs(v / wide) ** corner) ** (1 / corner)
        ys, xs = (cy + yy.astype(int)) % n, (cx + xx.astype(int)) % n
        shadow = (np.abs((xx - r * 0.3) / r) ** 2 + np.abs((yy - r * 0.2) / r) ** 2) ** 0.5
        out[ys, xs] *= 1 - 0.5 * np.clip((1.2 - shadow) * 3, 0, 1) * (far >= 1)
        side = np.clip(tone * (1 - 0.33 * (xx * 0.85 + yy * 0.5) / r), 0.45, 1.75)  # flat top, one bright side
        cover = np.clip((1 - far) * r + 0.5, 0, 1)
        out[ys, xs] = out[ys, xs] * (1 - cover) + side * cover
    return out


def straws(rng, n, count):
    """Short dry stems lying every which way."""
    from PIL import Image, ImageDraw
    image = Image.new('L', (n * 2, n * 2), 70)
    draw = ImageDraw.Draw(image)
    for i in range(count):
        x, y, a, long = rng.random() * 2 * n, rng.random() * 2 * n, rng.normal(0.9, 0.9), rng.uniform(15, 90)
        dx, dy = np.cos(a) * long, np.sin(a) * long
        shade = int(np.clip(rng.normal(70 + 90 * i / count, 34), 15, 235))
        for ox in (-2 * n, 0, 2 * n):
            for oy in (-2 * n, 0, 2 * n):
                if -100 < x + ox < 2 * n + 100 and -100 < y + oy < 2 * n + 100:
                    draw.line([(x + ox, y + oy), (x + ox + dx * 0.5 + 2, y + oy + dy * 0.5 - 2), (x + ox + dx, y + oy + dy)], fill=shade, width=int(rng.integers(2, 6)))
    return np.asarray(image.resize((n, n), Image.BOX), np.float32)


def even(a, spread):
    a = (a - a.mean()) / a.std()
    return np.clip(128 + a * spread, 0, 255)


def detail(rng, n=1024):
    """Red: gravel. Green: straw. Blue: soft blotches, looked at in a larger size to hide that the others repeat."""
    gravel = stones(rng, n, 8500, 1.7, 22)
    grass = straws(rng, n, 9000)
    return np.stack([even(gravel, 52), even(grass, 38), even(tile_noise(rng, n, n, 2, 30), 30)], -1)
