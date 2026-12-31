"""
The campground from above: where the trees stand, the ground with their shadows, fine grain to lay over it, and the sky.
Reads layout.json and things.json of the area, and writes trees.json there. Run by make.py ("campground").
"""
import json
import numpy as np
from PIL import Image
from ground import stones, straws, smooth
from noise import Field, blur, linear, mix, save, srgb, step, tile_noise

# How far things reach from their middle, and how tall they are: half width, half depth, height, how far the middle is from 0.
SIZE = {
    'office': (4.6, 5.0, 4.2, 0.9), 'cottage': (2.6, 2.9, 3.4, 0), 'trailer': (1.25, 3.9, 2.9, 0), 'garage': (2.6, 2.1, 3, 0), 'washroom': (2.4, 1.9, 3, 0),
    'tent_canvas': (2, 2.3, 2.4, 0), 'tent_large': (2.7, 2.2, 2, 0), 'tent': (1.2, 1.5, 1.3, 0), 'picnic_table': (0.9, 0.75, 0.6, 0), 'locker': (0.4, 0.3, 1.3, 0),
    'boat_trailer': (0.9, 2.5, 1.2, 0), 'hookup': (0.5, 0.3, 0.7, 0), 'canoe': (0.4, 2.2, 0.35, 0), 'kayak': (0.3, 1.6, 0.3, 0), 'trash_bins': (0.8, 0.35, 1.1, 0),
    'camp_chair': (0.35, 0.35, 0.7, 0), 'chair_beach': (0.4, 0.4, 0.8, 0), 'fire': (0.5, 0.5, 0.25, 0), 'firewood': (0.45, 0.2, 0.4, 0), 'swing_frame': (1.6, 0.8, 0.1, 0),
}
TALL = {'pine': 16, 'spruce': 12.5, 'birch': 11.5, 'maple': 10.5}
# Discs of a crown, from the ground up: how high (part of the height), and how wide (part of the height).
CROWN = {'pine': ((0.5, 0.13), (0.68, 0.15), (0.86, 0.1)), 'spruce': ((0.2, 0.16), (0.42, 0.13), (0.7, 0.08)), 'birch': ((0.5, 0.15), (0.7, 0.17), (0.88, 0.1)), 'maple': ((0.42, 0.2), (0.62, 0.24), (0.84, 0.15))}


def size_of(name):
    return next((v for k, v in SIZE.items() if name.startswith(k)), None)


def spots(things):
    return [(name, *place) for name, places in things.items() for place in places]


def to_line(line, x, z):
    d = np.full(np.shape(x), 1e9, np.float32)
    for a, b in zip(line[:-1], line[1:]):
        ab = b - a
        t = np.clip(((x - a[0]) * ab[0] + (z - a[1]) * ab[1]) / (ab @ ab), 0, 1)
        d = np.minimum(d, np.hypot(x - a[0] - t * ab[0], z - a[1] - t * ab[1]))
    return d


def inland(shore, x, z):
    """Metres from the water: above 0 on land. The land lies north of the shoreline."""
    ring = np.concatenate([shore, [[-150, -300], [150, -300]]])
    inside = np.zeros(np.shape(x), bool)
    for a, b in zip(ring, np.roll(ring, -1, 0)):
        if a[1] != b[1]:
            inside ^= ((a[1] > z) != (b[1] > z)) & (x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0])
    return np.where(inside, 1, -1) * to_line(shore, x, z)


def lines(l):
    return {r['name']: (smooth(r['line'], 3), r['half']) for r in l['roads']}, smooth(l['shore'], 2)


def plant(l, things):
    """Trees: those of the map, then a loose scatter between everything that stands there, and a thick forest round it."""
    rng = np.random.default_rng(12)
    roads, shore = lines(l)
    all_things = [(x, z, max(size_of(name)[:2]) if size_of(name) else 0.4) for name, x, z, *_ in spots(things)]
    trees = [[k, x, z, tall] for k, x, z, tall in l['treesAsked']]
    truck = l['truck']

    def free(x, z, crown, apart):
        if inland(shore, x, z) < 1.3:
            return False
        for line, half in roads.values():
            if to_line(line, np.array(x), np.array(z)) < half + 0.9:
                return False
        for g in l['gravel']:
            x0, z0, x1, z1 = g['box']
            if x0 - 0.8 < x < x1 + 0.8 and z0 - 0.8 < z < z1 + 0.8:
                return False
        if any(np.hypot(x - a, z - b) < r + 1.0 for a, b, r in all_things) or np.hypot(x - truck[0], z - truck[1]) < 5:
            return False
        if any(np.hypot(x - a, z - b) < r for a, b, r in l['cleared']):
            return False
        return all(np.hypot(x - t[1], z - t[2]) > apart for t in trees)

    def add(count, box, apart, kinds, where=lambda x, z: True):
        for _ in range(count):
            x, z = rng.uniform(box[0], box[2]), rng.uniform(box[1], box[3])
            if where(x, z) and free(x, z, 1, apart):
                kind = str(rng.choice(kinds))
                trees.append([kind, round(x, 2), round(z, 2), round(TALL[kind] * rng.uniform(0.78, 1.2), 1)])
    beach = lambda x, z: not (x > 16 and z > 25)
    add(700, (-61, -40, 40, 36), 4.6, ['pine', 'pine', 'birch', 'spruce', 'maple'], beach)
    west, east = -62, 41
    ring = lambda x, z: x < west or x > east or z < -40.2 or (x < -39.6 and z > -0.6)
    add(5200, (-84, -60, 62, 46), 2.7, ['pine', 'pine', 'spruce', 'spruce', 'birch', 'maple'], ring)
    # Felled later on. They are taken out last, so that all others stay where they are.
    trees = [t for t in trees if [t[1], t[2]] not in l['felled']]
    other = {(x, z): kind for x, z, kind in l['instead']}
    moved = {(x, z): (to_x, to_z) for x, z, to_x, to_z in l['moved']}
    trees = [[other.get((x, z), kind), *moved.get((x, z), (x, z)), tall] for kind, x, z, tall in trees]
    return trees


def light(l, things, trees, x, z, rng, per):
    """How much sun gets to the ground, and how much sky."""
    sun = np.array(l['sun'])
    slide = np.array([sun[0], sun[2]]) / sun[1]
    leaves = tile_noise(rng, *x.shape, 60, 330)
    clumps = tile_noise(rng, *x.shape, 24, 90)
    let = np.ones(x.shape, np.float32)
    sky = np.ones(x.shape, np.float32)
    x0, z0 = x[0, 0], z[0, 0]

    def window(cx, cz, r):
        i0, i1 = np.clip([int((cx - r - x0) * per), int((cx + r - x0) * per) + 1], 0, x.shape[1])
        j0, j1 = np.clip([int((cz - r - z0) * per), int((cz + r - z0) * per) + 1], 0, x.shape[0])
        return slice(j0, j1), slice(i0, i1)
    for kind, tx, tz, tall in trees:
        for high, wide in CROWN[kind]:
            cx, cz, r = tx - slide[0] * tall * high, tz - slide[1] * tall * high, wide * tall
            w = window(cx, cz, r * 1.4)
            if x[w].size:
                d = np.hypot(x[w] - cx, z[w] - cz) / r + 0.16 * clumps[w]
                cover = step(1.08, 0.7, d) * step(-1.5, 0.35, leaves[w] * 0.8 + clumps[w] * 0.7 + 0.25)
                let[w] *= 1 - 0.82 * cover
        w = window(tx - slide[0] * tall * 0.3, tz - slide[1] * tall * 0.3, tall * 0.4)
        if x[w].size:  # the trunk
            along = ((tx - x[w]) * slide[0] + (tz - z[w]) * slide[1]) / (slide @ slide)
            off = np.abs((tx - x[w]) * slide[1] - (tz - z[w]) * slide[0]) / np.hypot(*slide)
            let[w] *= 1 - 0.9 * ((off < tall * 0.013 * (1 - along / tall * 0.6)) & (along > 0) & (along < tall * 0.6))
        w = window(tx, tz, 3)
        if x[w].size:
            sky[w] *= 1 - 0.3 * np.exp(-(np.hypot(x[w] - tx, z[w] - tz) / 1.3) ** 2)
    solid = np.zeros(x.shape, np.float32)
    under = np.zeros(x.shape, np.float32)
    truck = [('truck', *l['truck'])]
    for name, tx, tz, turn in spots(things) + truck:
        size = (0.95, 2.7, 1.45, 0) if name == 'truck' else size_of(name)
        if not size or inland(lines(l)[1], np.array(tx), np.array(tz)) < 0.5:
            continue
        a = np.radians(turn)
        w = window(tx, tz, max(size[:2]) * 1.5 + size[2] * 1.2 + 1)
        dx, dz = x[w] - tx, z[w] - tz
        inside = np.zeros(dx.shape, bool)
        for h in np.linspace(0, size[2], 14):  # its shape at each height, slid along the sun
            px, pz = dx + slide[0] * h, dz + slide[1] * h
            u, v = px * np.cos(a) - pz * np.sin(a), px * np.sin(a) + pz * np.cos(a) - size[3]
            in_ = (np.abs(u) < size[0]) & (np.abs(v) < size[1])
            inside |= in_
            if h == 0:
                under[w] = np.maximum(under[w], in_)
        solid[w] = np.maximum(solid[w], inside)
    let *= 1 - 0.84 * blur(solid, 0.05 * per)
    let = blur(let, 0.045 * per)
    sky *= 1 - 0.55 * blur(under, 0.35 * per)
    return let, sky


def colour(l, trees, fields, x, z):
    roads, shore = lines(l)
    big, mid, small, fine = (f.at(x, z) for f in fields)
    land = inland(shore, x, z)
    # Lawn: fresh green, yellow where it is dry, bare earth where people walk.
    c = mix((112, 128, 58), (142, 146, 74), step(-1.2, 1.4, mid + 0.5 * small))
    c = mix(c, (92, 112, 48), step(0.2, 1.7, big * 0.7 + mid * 0.5) * 0.75)
    c = mix(c, (168, 150, 100), step(0.9, 2.0, mid * 0.8 + small * 0.55) * 0.7)
    # Needles and earth under the trees.
    shade = np.zeros(x.shape, np.float32)
    per = x.shape[1] / (x[0, -1] - x[0, 0])
    for kind, tx, tz, tall in trees:
        r = {'pine': 2.6, 'spruce': 2.4, 'birch': 1.0, 'maple': 1.6}[kind]
        i0, i1 = np.clip([int((tx - 2.5 * r - x[0, 0]) * per), int((tx + 2.5 * r - x[0, 0]) * per)], 0, x.shape[1])
        j0, j1 = np.clip([int((tz - 2.5 * r - z[0, 0]) * per), int((tz + 2.5 * r - z[0, 0]) * per)], 0, x.shape[0])
        w = slice(j0, j1), slice(i0, i1)
        if x[w].size:
            shade[w] += np.exp(-((x[w] - tx) ** 2 + (z[w] - tz) ** 2) / r ** 2) * 1.1
    needles = mix((132, 100, 70), (108, 80, 56), step(-1, 1.2, small + 0.6 * fine))
    c = mix(c, needles, step(0.32, 0.85, shade + 0.08 * small + 0.16 * mid))
    # The campsites: earth trodden bare.
    for sx, sz, r in [(*l['camp'], 5.2), (-58, -20.8, 3.6), (-57.8, -29.4, 3.8), (-46.4, -5.4, 2.6), (-56, -34.8, 3), (-4.2, -20.8, 3.2), (6.4, -14.6, 2.2)]:
        bare = step(1.05, 0.7, np.hypot(x - sx, (z - sz) * 1.15) / r + 0.13 * mid + 0.09 * small)
        c = mix(c, mix((150, 124, 96), (128, 100, 74), step(-1, 1.4, small + 0.5 * mid)), bare * 0.92)
    # Gravel: the roads with two worn tracks, and the lots.
    grey = mix((158, 147, 134), (184, 172, 156), step(-1.4, 1.5, mid * 0.7 + small * 0.4 + 0.15 * fine) * 0.8)
    cover = np.zeros(x.shape, np.float32)
    worn = np.zeros(x.shape, np.float32)
    for name, (line, half) in roads.items():
        d = to_line(line, x, z)
        cover = np.maximum(cover, step(0.35, -0.3, d - half + 0.12 * small + 0.16 * mid + 0.04 * fine))
        worn = np.maximum(worn, np.exp(-(np.abs(d - 0.82 + 0.1 * mid) / 0.36) ** 3) * (d < half))
    for g in l['gravel']:
        x0, z0, x1, z1 = g['box']
        d = np.maximum(np.maximum(x0 - x, x - x1), np.maximum(z0 - z, z - z1))
        cover = np.maximum(cover, step(0.3, -0.25, d + (0.03 if 'pad' in g['name'] else 0.2) * (small + mid)))
    grey = mix(grey, (196, 178, 152), np.clip(worn * (0.55 + 0.15 * small), 0, 0.8))
    tyre = step(0.9, 2.1, fields[1].at(x * 0.6 + 9, z * 0.6) + 0.5 * small)
    grey = mix(grey, (138, 116, 94), tyre * 0.45)
    c = mix(c, grey, cover)
    # A path from the red cottage to the water, and one round the office.
    for line, half in (([[22.4, 17.4], [21.4, 19.6], [20.2, 21]], 0.5), ([[27.8, -0.4], [30.2, 0.4]], 1.5), ([[27, -8], [27.6, -2], [28.8, 0.8]], 0.9)):
        d = to_line(np.array(line, float), x, z)
        c = mix(c, grey * 0.97, step(0.25, -0.2, d - half + 0.2 * small + 0.1 * mid) * 0.9)
    # Sand along the beach, narrower elsewhere, dark where the water has wetted it.
    beach = smooth(l['beach'], 2)
    sandy = step(0.5, -0.5, beach[0, 0] - x + 0.4 * mid) * step(0.4, -0.4, np.interp(x, beach[:, 0], beach[:, 1]) - z + 0.35 * mid + 0.2 * small) * step(48, 44, x)
    sand = mix((214, 192, 150), (190, 164, 122), step(-0.6, 1.6, small * 0.7 + 0.5 * mid + 0.4 * fine))
    c = mix(c, sand, sandy)
    rim = step(1.3, 0.5, land + 0.3 * small + 0.25 * mid) * (1 - sandy)
    c = mix(c, mix((138, 124, 104), (104, 96, 82), step(-0.8, 1, small + fine)), rim)
    c = c * (1 - 0.3 * step(0.5, 0.05, land + 0.1 * mid))[..., None]
    c = mix(c, (74, 84, 66), step(-0.4, -3.2, land))
    return c * (1 + 0.03 * fine + 0.03 * small)[..., None], cover


def ground(l, things, trees):
    rng = np.random.default_rng(5)
    fields = [Field(rng, 90, 2, 12), Field(rng, 34, 3, 18), Field(rng, 11, 4, 26), Field(rng, 3.1, 6, 60)]
    x0, z0, wide, deep = l['near']
    w, h = 2048, 1536
    x, z = np.meshgrid((x0 + (np.arange(w) + 0.5) / w * wide).astype(np.float32), (z0 + (np.arange(h) + 0.5) / h * deep).astype(np.float32))
    c, _ = colour(l, trees, fields, x, z)
    let, sky = light(l, things, trees, x, z, rng, w / wide)
    lit = np.array([0.94, 0.86, 0.68]) * 0.82 * let[..., None] + np.array([0.36, 0.42, 0.5]) * sky[..., None]
    return srgb(linear(c) * lit)


def fine(rng, n=1024):
    """Laid over the ground close to the eyes. Red: gravel. Green: grass from above. Blue: needles and sand."""
    from PIL import Image, ImageDraw
    out = []
    grit = stones(rng, n, 9500, 1.8, 18)
    needles = Image.new('L', (n, n), 90)
    draw = ImageDraw.Draw(needles)
    for i in range(26000):
        x, y, a, long = rng.random() * n, rng.random() * n, rng.random() * 6.3, rng.uniform(4, 13)
        for ox in (-n, 0, n):
            for oy in (-n, 0, n):
                if -20 < x + ox < n + 20 and -20 < y + oy < n + 20:
                    draw.line([(x + ox, y + oy), (x + ox + np.cos(a) * long, y + oy + np.sin(a) * long)], fill=int(np.clip(rng.normal(60 + 90 * i / 26000, 36), 10, 240)), width=1)
    for a, wide in ((grit, 50), (straws(rng, n, 15000), 44), (np.asarray(needles, np.float32), 38)):
        out.append(np.clip(128 + (a - a.mean()) / a.std() * wide, 0, 255))
    return np.stack(out, -1)


def sky(rng, w=2048, h=1024):
    """A summer sky, all round and from the horizon (below) to straight up: fair-weather clouds, smaller and paler far away."""
    up = (1 - (np.arange(h) + 0.5) / h)[:, None] * np.pi / 2
    around = (np.arange(w) + 0.5)[None, :] / w * 2 * np.pi
    c = mix((196, 214, 226), (28, 117, 190), step(0.0, 0.5, np.sin(up) * np.ones((1, w))))
    c = mix(c, (12, 69, 148), step(0.35, 1.0, np.sin(up) * np.ones((1, w))) * 0.85)
    # Azimuth, base elevation, half-span and height in degrees. The southward
    # beach view has larger banks to the east and low clouds on the horizon.
    banks = [(113, 24, 16, 7.2), (100, 20, 9, 4.8), (126, 14, 8, 3.5),
             (95, 12, 7, 3.2), (85, 8.6, 4.6, 2.1), (62, 24, 8.5, 5.1),
             (61, 16, 6.5, 3.3), (73, 10, 5, 2.3), (79, 4.7, 3.3, 1.3),
             (104, 5.3, 3.8, 1.5), (28, 19, 10, 4.5), (351, 27, 13, 7),
             (304, 12, 7.5, 4), (253, 24, 12, 6), (201, 14, 7, 3.4),
             (160, 27, 9, 6)]
    azimuth, elevation = np.rad2deg(around), np.rad2deg(up)
    for angle, base, span, tall in banks:
        delta = (azimuth - angle + 180) % 360 - 180
        columns = np.abs(delta[0]) < 1.25 * span
        rows = np.abs(elevation[:, 0] - base - tall * 0.45) < tall
        x, y = delta[:, columns] / span, (elevation[rows] - base) / tall
        body = 1 - (x / 0.99) ** 2 - ((y - 0.28 - 0.06 * x) / 0.34) ** 2
        for centre in np.linspace(-0.76, 0.74, 7):
            cx = centre + rng.uniform(-0.15, 0.14)
            radius = rng.uniform(0.15, 0.37)
            top = rng.uniform(0.50, 1.16) * (1 - 0.45 * abs(cx) ** 2)
            cy = top * 0.57
            lobe = 1 - ((x - cx) / radius) ** 2 - ((y - cy) / (top - cy)) ** 2
            body = np.logaddexp(body * 9, lobe * 9) / 9
        # Warp the density at six scales, then sample toward the sun for self-shadow.
        seed = angle / 13
        field = Field(np.random.default_rng(angle), 8, 3, 8, n=256)
        slope_y, slope_x = np.gradient(body, float(y[0, 0] - y[1, 0]), float(x[0, 1] - x[0, 0]))

        def density(dx, dy):
            detail = sum(0.36 * 0.57 ** octave * field.at(
                seed + (x + dx) * 2 ** octave, seed + (y + dy) * 0.52 * 2 ** octave)
                for octave in range(6))
            # Outside the main bank the same field can leave detached wisps.
            soft_body = np.maximum(body + dx * slope_x - dy * slope_y, -0.80 - 0.7 * np.abs(x) ** 4)
            return (soft_body + detail) * step(-0.27, 0.13, y + dy + 0.05 * x)

        local = density(0, 0)
        cover = step(0.025, 0.72, local)
        toward_sun = density(-0.085, 0.125)
        light = step(-0.30, 0.68, local - toward_sun + 0.38 * y)
        cloud = mix((177, 193, 212), (251, 252, 248), light)
        patch = np.ix_(rows, columns)
        c[patch] = mix(c[patch], cloud, cover * (0.74 + 0.26 * step(3.5, 15, elevation[rows])))
    return mix(c, (206, 219, 226), step(0.2, 0.0, up * np.ones((1, w))) * 0.8)


def lamps(l, things):
    """How much light each place on the ground gets from the lamps at night, and from which side: two small pictures."""
    x0, z0, wide, deep = l['near']
    w, h = 512, 384
    x, z = np.meshgrid((x0 + (np.arange(w) + 0.5) / w * wide).astype(np.float32), (z0 + (np.arange(h) + 0.5) / h * deep).astype(np.float32))
    tall = np.zeros((h, w), np.float32)
    within = {}
    for name, tx, tz, turn in spots(things) + [('truck', *l['truck'])]:
        size = (0.95, 2.7, 1.45, 0) if name == 'truck' else size_of(name)
        if not size:
            continue
        a = np.radians(turn)
        u, v = (x - tx) * np.cos(a) - (z - tz) * np.sin(a), (x - tx) * np.sin(a) + (z - tz) * np.cos(a) - (0 if name == 'office' else size[3])
        half = (3.9, 3.75) if name == 'office' else size[:2]  # the porch is open
        inside = (np.abs(u) < half[0]) & (np.abs(v) < half[1])
        tall[inside] = np.maximum(tall[inside], size[2])
        within.setdefault(name, []).append(inside)
    for _, tx, tz, high in json_trees(l):
        tall[np.hypot(x - tx, z - tz) < max(0.16, high * 0.014)] = high
    posts = [(px, pz, l['lampHeight'], 1.0) for px, pz, _ in things['lamp_post']]
    total = np.zeros((h, w), np.float32)
    way = np.zeros((h, w, 2), np.float32)
    for lx, lz, up, power in posts + [tuple(v) for v in l['lamps'] + l['windows']]:
        dx, dz = lx - x, lz - z
        d = np.hypot(dx, dz)
        near = d < 17
        light = power * 9.5 * (up + 0.35) / (d ** 2 + (up + 0.35) ** 2) ** 1.5 * step(17, 11, d)
        free = np.ones(near.sum(), np.float32)
        for t in np.linspace(0.04, 0.93, 60):  # along the way to the lamp: is something in between?
            i = np.clip(((x[near] + dx[near] * t - x0) / wide * w).astype(int), 0, w - 1)
            j = np.clip(((z[near] + dz[near] * t - z0) / deep * h).astype(int), 0, h - 1)
            far = d[near] * (1 - t) > 0.45
            free[(tall[j, i] > up * t + 0.12) & far] = 0
        gain = np.zeros((h, w), np.float32)
        gain[near] = light[near] * free
        total += gain
        way += gain[..., None] * np.stack([dx, dz], -1) / (d + 0.01)[..., None]
    way /= total[..., None] + 0.02
    for name, much in l['inside']:
        for inside in within[name][:1]:
            total[inside], way[inside] = much, 0
    total = blur(total, 0.6)
    warm = np.array([1.0, 0.74, 0.43])
    light = np.sqrt(np.clip(total[..., None] * warm / 1.4, 0, 1)) * 255
    side = np.concatenate([way * 0.5 + 0.5, np.zeros((h, w, 1))], -1) * 255
    return light, side


def json_trees(l):
    return l['trees']


def night(rng, w=2048, h=512):
    """The sky at night: nearly black above, a little lighter over the hills, and the haze of the Milky Way. The stars are points of their own."""
    v, u = np.mgrid[0:h, 0:w].astype(np.float32)
    v, u = 1 - v / h, u / w
    c = mix((13, 19, 38), (3, 5, 14), step(0, 0.6, v))
    c = mix(c, (30, 40, 62), np.exp(-v * 11) * 0.8)
    band = np.abs(v - 0.42 - 0.34 * np.sin((u + 0.1) * 2 * np.pi))
    clouds = tile_noise(rng, h, w, 5, 40) * 0.5 + tile_noise(rng, h, w, 20, 120) * 0.35
    milk = np.exp(-(band / 0.13) ** 2) * np.clip(0.55 + 0.42 * clouds, 0, 1.3)
    c = c + milk[..., None] * np.array([26, 28, 38])
    c = c + rng.normal(0, 0.8, (h, w, 1))  # against bands
    return np.clip(c, 0, 255)


def make(area, only_lamps=False):
    l, things = (json.loads((area / f'{name}.json').read_text()) for name in ('layout', 'things'))
    trees = plant(l, things)
    print(len(trees), 'trees')
    (area / 'trees.json').write_text('[\n' + ',\n'.join(json.dumps(t) for t in trees) + '\n]\n')
    if not only_lamps:
        pictures(area, l, things, trees)
    light, side = lamps({**l, 'trees': trees}, things)
    save(area / 'art/lamps.webp', light, 92)
    save(area / 'art/lampsides.webp', side, 92)



def ground_sample(out):
    # The forest samples a small sRGB copy of the finished ground.
    with Image.open(out / 'ground.webp') as image:
        sample = image.convert('RGB').resize((256, 192), Image.Resampling.BOX)
        (out / 'ground-sample.bin').write_bytes(sample.tobytes())


def pictures(area, l, things, trees):
    save(area / 'art/ground.webp', ground(l, things, trees), 86)
    ground_sample(area / 'art')
    save(area / 'art/fine.webp', fine(np.random.default_rng(8)), 84)
    save(area / 'art/sky.webp', sky(np.random.default_rng(3)), 95)
    save(area / 'art/night.webp', night(np.random.default_rng(4)), 92)


if __name__ == '__main__':
    import sys
    from pathlib import Path
    make(Path(__file__).parents[2] / 'src/areas/campground', 'lamps' in sys.argv[1:])
