"""
The man who waves by the lake, from docs/art_reference/02.waving man.orthographic.jpeg: four views of somebody with his arms
held out. The outlines of the views give the shape of each part of him, and the views themselves are laid on it from four
sides and blended into one picture. Writes waving_man.webp and waving_man.json, which waving_man.ts gives bones.

All measures here are dots of the picture. y goes down. x is to his left and z to where he looks, both from the middle of him.
"""
import json
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from noise import save

PICTURE = Path(__file__).parents[3] / 'docs/art_reference/02.waving man.orthographic.jpeg'
METRE = 1 / 606 * 1.8  # he is 1.8 m tall with his hat and boots
GROUND = 703
MID = {'front': 236, 'back': 848, 'left': 540, 'right': 1156}  # where the middle of him is in each view
SIZE = 1024
OVER = 3  # the picture is enlarged before it is read


def outline(a):
    """What is him and not the pale background with its thin lines."""
    grey = a.mean(-1)
    color = a.max(-1) - a.min(-1)
    mask = (grey < 176) | (color > 34)
    image = Image.fromarray((mask * 255).astype(np.uint8))
    image = image.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.MinFilter(5))
    # Fill what is enclosed, such as the pale beard.
    around = image.copy()
    ImageDraw.floodfill(around, (2, 100), 128)
    for x in (445, 660, 1060, 1340, 235):
        for y in (100, 600, 690):
            if around.getpixel((x, y)) == 0:
                ImageDraw.floodfill(around, (x, y), 128)
    return np.asarray(around) != 128


def smooth(v, r=2):
    v = np.asarray(v, float)
    k = np.exp(-np.linspace(-1.5, 1.5, 2 * r + 1) ** 2)
    return np.convolve(np.pad(v, r, mode='edge'), k / k.sum(), 'valid')


def spans(mask, rows, low, high):
    """The first and the last dot of him in each row, between two limits. A limit can be a number or a line of [y, x]."""
    rows = np.asarray(rows, float)
    lo, hi = (np.interp(rows, *zip(*lim)) if isinstance(lim, list) else np.full(len(rows), lim) for lim in (low, high))
    first, last = [], []
    for y, l, h in zip(rows, lo, hi):
        l, h = int(round(l)), int(round(h))
        on = np.flatnonzero(mask[int(round(min(y, GROUND - 2))), l:h + 1])
        first.append(l + (on[0] if len(on) else 0))
        last.append(l + (on[-1] if len(on) else h - l) + 1)
    return smooth(first), smooth(last)


def ring(cx, hx, cz, front, back, n, across):
    """Points round a part, from the back over his right side, the front and his left. n: 2 is an ellipse, more is squarer."""
    t = np.linspace(0, 2 * np.pi, across + 1)
    s, c = -np.sin(t), -np.cos(t)
    p = 2 / n
    x = cx + np.sign(s) * np.abs(s) ** p * hx
    z = cz + np.where(c > 0, front, back) * np.sign(c) * np.abs(c) ** p
    return x, z


class Man:
    def __init__(self):
        self.a = np.asarray(Image.open(PICTURE).convert('RGB'), np.float32)
        self.mask = outline(self.a)
        self.parts = {}

    def loft(self, name, rows, x, z, n=2.3, across=16, views='fblr', bulge=None):
        """A part made of level rings. x and z are the first and last dot in each row, already from the middle."""
        grid = []
        for i, y in enumerate(rows):
            k = n[i] if isinstance(n, (list, np.ndarray)) else n
            middle = z[2][i] if len(z) > 2 else (z[0][i] + z[1][i]) / 2
            px, pz = ring((x[0][i] + x[1][i]) / 2, (x[1][i] - x[0][i]) / 2, middle, z[1][i] - middle, middle - z[0][i], k, across)
            py = np.full(across + 1, float(y))
            if bulge:
                px, py, pz = bulge(i, y, px, py, pz)
            grid.append(np.stack([px, py, pz], -1))
        self.parts[name] = {'grid': np.array(grid), 'views': views}

    def side(self, rows, low, high):
        """Back and front from his left side, measured from the middle. There he looks to the left."""
        first, last = spans(self.mask, rows, low, high)
        return MID['left'] - last, MID['left'] - first

    def front(self, rows, low, high):
        first, last = spans(self.mask, rows, low, high)
        return first - MID['front'], last - MID['front']

    # --- The parts ------------------------------------------------------------------------------------------------------
    def head(self):
        rows = np.concatenate([np.arange(118, 196, 3.2), [196, 198, 199]])
        x0, x1 = self.front(rows, [[118, 208], [146, 200], [199, 205]], [[118, 262], [146, 271], [199, 265]])
        z0, z1 = self.side(rows, [[118, 490], [199, 480]], [[118, 565], [165, 562], [186, 545], [199, 527]])
        # The pale beard is nearly lost against the background: its edge is given here.
        low = rows > 160
        x0 = np.where(low, np.interp(rows, [160, 170, 180, 190, 197, 199], [207, 209, 211, 215, 224, 227]) - MID['front'], x0)
        x1 = np.where(low, np.interp(rows, [160, 170, 180, 190, 197, 199], [265, 263, 262, 258, 248, 245]) - MID['front'], x1)
        z1 = np.where(rows > 168, MID['left'] - np.interp(rows, [168, 173, 180, 188, 194, 199], [495, 492, 490.5, 492, 497, 504]), z1)
        high = rows < 146  # under the hat
        x0, x1 = np.where(high, np.maximum(x0, -30), x0), np.where(high, np.minimum(x1, 30), x1)
        z1, z0 = np.where(high, np.minimum(z1, 43), z1), np.where(high, np.maximum(z0, -26), z0)
        end = np.clip((199.5 - rows) / 9, 0.02, 1) ** 0.5  # the beard closes below
        mx, mz = (x0 + x1) / 2, np.where(rows > 170, 24, 8)
        x0, x1 = mx + (x0 - mx) * end, mx + (x1 - mx) * end
        z0, z1 = mz + (z0 - mz) * end, mz + (z1 - mz) * end
        # The nose stands out of the face; the outline from the side has it all the way across.
        cheek = np.where((rows > 138) & (rows < 172), np.minimum(z1, np.interp(rows, [138, 150, 160, 172], [43, 41.5, 42, 45])), z1)
        nose = z1 - cheek

        def face(i, y, px, py, pz):
            ahead = np.clip((pz - 12) / 18, 0, 1)
            pz = pz + nose[i] * np.exp(-(px / (3.2 + 2.6 * np.clip((y - 145) / 14, 0, 1))) ** 2) * ahead
            for ex in (-12.5, 12.5):  # the sockets of the eyes, and brows above them
                pz = pz - 2.6 * np.exp(-((px - ex) / 6.5) ** 2 - ((y - 147) / 4.2) ** 2) * ahead + 1.2 * np.exp(-((px - ex) / 8) ** 2 - ((y - 140.5) / 2.6) ** 2) * ahead
            return px, py, pz
        self.loft('head', rows, (x0, x1), (z0, cheek, np.full(len(rows), 10.0)), 2.15, 32, bulge=face)

    def hat(self):
        rows = np.array([97.2, 97.8, 99.5, 102.5, 107, 113, 120, 127, 134, 140])
        x0, x1 = self.front(rows, 206, 266)
        z0, z1 = self.side(rows, [[97, 505], [122, 494], [140, 494]], 568)
        x0, x1 = np.maximum(x0, -33), np.minimum(x1, 33)
        shrink = np.array([0.02, 0.5, 1, 1, 1, 1, 1, 1, 1, 1])
        mz = 7.0
        x0, x1, z0, z1 = x0 * shrink, x1 * shrink, mz + (z0 - mz) * shrink, mz + (z1 - mz) * shrink
        self.loft('crown', rows, (x0, x1), (z0, z1), 2.2, 24)
        # The brim hangs down at the back and stands up at the front.
        t = np.linspace(0, 2 * np.pi, 33)
        s, c = -np.sin(t), -np.cos(t)
        inner = np.stack([s * 31, 131 - 9 * c, 7 + c * 37], -1)
        outer = np.stack([s * 47, 146.5 - 15.5 * c - 1.5 * np.abs(s) ** 3, 12.5 + c * 50], -1)
        rim = outer + [0, 1.8, 0]
        under = np.stack([s * 23, 136 - 9 * c, 7 + c * 28], -1)  # as far as into his head
        mid = (inner + outer) / 2 + [0, -1.0, 0]
        self.parts['brim'] = {'grid': np.array([inner, mid, outer]), 'views': 'fblr'}
        cloth = np.array([np.stack([s * 22, np.full(33, y), np.full(33, 50.0)], -1) for y in (128, 127, 120)])
        self.parts['under_brim'] = {'grid': np.array([outer, rim, under]), 'views': 'f', 'dark': 0.62, 'seen': cloth, 'flat': True}

    def torso(self):
        rows = np.concatenate([[184, 188, 192, 196], np.arange(200, 224, 4), np.arange(226, 380, 9), [380, 382.5, 383]])
        x0, x1 = self.front(rows, [[184, 212], [200, 196], [215, 167], [290, 166], [330, 160], [383, 160]], [[184, 262], [200, 278], [215, 304], [290, 305], [330, 306], [383, 306]])
        z0, z1 = self.side(rows, [[184, 503], [204, 500], [216, 498], [240, 488], [300, 478], [340, 471], [383, 471]], [[184, 562], [200, 572], [215, 584], [300, 590], [383, 588]])
        n = np.interp(rows, [184, 205, 230, 300, 383], [2, 2.2, 2.6, 2.6, 2.6])
        inward = np.where(rows == 383, 0.8, 1)
        x0, x1, z0, z1 = x0 * inward, x1 * inward, z0 * inward, z1 * inward
        self.loft('torso', rows, (x0, x1), (z0, z1), n, 28, 'fb')

    def legs(self):
        rows = np.array([368, 378, 390, 402, 414, 428, 442, 452, 460])
        x0, x1 = self.front(rows, 164, 306)
        x1 = np.minimum(x1, -x0 + 1)
        z0, z1 = self.side(rows, [[368, 485], [460, 488]], [[368, 584], [402, 580], [460, 572]])
        self.loft('hips', rows, (x0, x1), (z0, z1), 2.6, 24, 'fb')
        for name, low, high in (('leg_right', 160, [[430, 236], [452, 235], [470, 231], [580, 222]]), ('leg_left', [[430, 236], [452, 237], [470, 241], [580, 250]], 312)):
            rows = np.concatenate([np.arange(430, 578, 8.6), [578]])
            x = self.front(rows, low, high)
            z0, z1 = self.side(rows, 485, 582)
            self.loft(name, rows, x, (z0, z1), 2.25, 16, 'fblr')
        for name, low, high in (('boot_right', 150, [[570, 222], [704, 216]]), ('boot_left', [[570, 250], [704, 256]], 322)):
            rows = np.concatenate([[575], np.arange(577, 655, 11), np.arange(656, 700, 4), [701, 702.5, 702.6]])
            x0, x1 = self.front(rows, low, high)
            z0, z1 = self.side(rows, 474, 580)
            flat = np.where(rows > 702.55, 0.05, 1)
            mx, mz = (x0 + x1) / 2, (z0 + z1) / 2
            n = np.interp(rows, [575, 650, 690, 703], [2.2, 2.2, 2.7, 3])
            self.loft(name, rows, (mx + (x0 - mx) * flat, mx + (x1 - mx) * flat), (mz + (z0 - mz) * flat, mz + (z1 - mz) * flat), n, 18, 'fblr')

    def arms(self):
        """Along a line from the shoulder to the wrist, with rings across it."""
        line = np.array([[-50, 224, -9], [-66, 240, -10], [-88, 266, -9], [-117, 298, -4], [-143, 327, 4], [-166, 352, 11], [-174, 361, 13], [-178, 366, 14]], float)
        t = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))])
        steps = np.linspace(0, t[-1], 17)
        path = np.stack([np.interp(steps, t, line[:, k]) for k in range(3)], -1)
        for sign, name in ((1, 'arm_right'), (-1, 'arm_left')):
            grid = []
            for i, p in enumerate(path):
                way = path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]
                way[2] = 0
                way /= np.linalg.norm(way)
                across = np.array([way[1], -way[0], 0])  # to the upper left of the picture
                p = p * [sign, 1, 1]
                across = across * [sign, 1, 1]
                # How far the sleeve goes to both sides of the line.
                ends = []
                for s in (1, -1):
                    far = 0
                    while far < 34:
                        q = p + across * s * (far + 0.5)
                        inside = self.mask[int(round(q[1])), int(round(q[0] + MID['front']))]
                        near_body = abs(q[0]) < 70 and q[1] > 214
                        if not inside or (s * across[1] > 0 and near_body and far > 18):
                            break
                        far += 0.5
                    ends.append(far)
                grid.append([p, across, ends[0], ends[1]])
            up, down = smooth([g[2] for g in grid], 2), smooth([g[3] for g in grid], 2)
            up[0], down[0] = min(up[0], 14), min(down[0], 20)
            points = []
            for (p, across, _, _), u, d in zip(grid, up, down):
                middle = p + across * (u - d) / 2
                half = (u + d) / 2
                a = np.linspace(0, 2 * np.pi, 15) * sign
                points.append(middle + across * (np.sin(a)[:, None] * half) + np.array([0, 0, 1]) * (-np.cos(a)[:, None] * half * 1.04))
            points = np.array(points)
            inner = points[-1].mean(0)
            points = np.concatenate([points, [inner + (points[-1] - inner) * 0.8]])  # the end of the cuff turns in
            self.parts[name] = {'grid': points, 'views': 'fb'}

    def hands(self):
        """The hand is seen flat from the side. Its fingers are a little apart, which they are not in the picture."""
        for sign, name in ((-1, 'right'), (1, 'left')):
            ox = sign * 191.0
            lean = lambda y: ox - sign * (18 - (y - 360) * 0.45)  # it hangs a little outward
            def flat(part, rows, z0, z1, thick, across=10, shift=0.0, look=None):
                grid = []
                for y, a, b, k in zip(rows, z0, z1, thick):
                    c = np.linspace(0, 2 * np.pi, across + 1)
                    s, q = -np.sin(c), -np.cos(c)
                    grid.append(np.stack([lean(y) + s * k, np.full(across + 1, float(y)), (a + b) / 2 + shift * (y - rows[0]) + q * (b - a) / 2], -1))
                grid = np.array(grid)
                seen = grid.copy()
                seen[..., 2] -= shift * (seen[..., 1] - rows[0])
                if part != 'palm':  # keep to the middle of the finger, away from its neighbours
                    seen[..., 2] = seen[..., 2].mean(1, keepdims=True) + (seen[..., 2] - seen[..., 2].mean(1, keepdims=True)) * 0.6
                    seen[..., 1] = np.minimum(seen[..., 1], rows[-1] - 3)
                self.parts[f'{part}_{name}'] = {'grid': grid, 'views': 'lr', 'seen': seen if look is None else look(seen)}
            z = lambda x: MID['left'] - np.asarray(x, float)
            flat('palm', [355, 366, 378, 388, 400, 411, 419, 421], z([538, 539, 539, 539, 538, 537, 534, 530]), z([519, 518, 514, 508, 504, 501, 500, 505]), [9, 9, 8.5, 8, 7.5, 7, 6, 2])
            for i, (x, tip, wide) in enumerate(((503.4, 436, 4.0), (511.6, 443, 4.3), (519.6, 442, 4.2), (526.8, 436, 3.7))):
                rows = np.array([413, 420, 428, tip - 4, tip - 1, tip])
                size = np.array([1, 1, 0.95, 0.86, 0.6, 0.05]) * wide
                flat(f'finger{i}', rows, z(x + size), z(x - size), size * 1.05, 8, (1.5 - i) * 0.17)
            rows = np.array([388, 396, 405, 412, 416, 417.5])
            size = np.array([6.5, 6.2, 5.2, 4.6, 3, 0.2])
            # The thumb, from the front of the hand outward. It takes its skin from the first finger.
            flat('thumb', rows, z(508 + size), z(508 - size), size * 0.95, 8, 0.62, lambda seen: seen * [1, 0, 1] + [0, 1, 0] * (seen * 0.55 + 188))

    def basket(self):
        rows = np.array([343, 344, 350, 358, 370, 390, 408, 416, 418])
        x0 = np.interp(rows, [343, 350, 418], [298, 293, 296]) - MID['front']
        x1 = np.interp(rows, [343, 352, 380, 410, 418], [330, 340, 346, 349, 344]) - MID['front']
        z0 = np.interp(rows, [343, 352, 400, 412, 418], [1090, 1080, 1075, 1078, 1086]) - MID['right']
        z1 = np.interp(rows, [343, 352, 400, 412, 418], [1135, 1146, 1152, 1151, 1144]) - MID['right']
        shut = np.array([0.03, 0.75, 1, 1, 1, 1, 1, 0.95, 0.6])
        mx, mz = (x0 + x1) / 2, (z0 + z1) / 2
        self.loft('basket', rows, (mx + (x0 - mx) * shut, mx + (x1 - mx) * shut), (mz + (z0 - mz) * shut, mz + (z1 - mz) * shut), 3, 18, 'fbr')

    def lids(self):
        """Closed eyelids, which are shown for a moment now and then. Their skin is that under the eyes."""
        for ex, name in ((-12.5, 'right'), (12.5, 'left')):
            grid, seen = [], []
            for y in np.linspace(143.2, 150.2, 4):
                xs = np.linspace(ex - 6.4, ex + 6.4, 7)
                bow = 1 - ((xs - ex) / 6.6) ** 2
                zs = 39.6 + 3.2 * bow * (1 - ((y - 146.8) / 6) ** 2) - np.abs(xs) * 0.11
                grid.append(np.stack([xs, np.full(7, y), zs], -1))
                seen.append(np.stack([xs * 1.0, np.full(7, 153 + (y - 143) * 0.35), zs], -1))
            self.parts[f'lid_{name}'] = {'grid': np.array(grid), 'views': 'f', 'seen': np.array(seen), 'flat': True}


VIEWS = {'f': ('front', 0, 1, (0, 1)), 'b': ('back', 0, -1, (0, -1)), 'l': ('left', 2, -1, (1, 0)), 'r': ('right', 2, 1, (-1, 0))}


def texture(man, places):
    """Every part unrolled: each dot of the sheet looks up its place in the views that see it."""
    big = Image.fromarray(man.a.astype(np.uint8)).resize((man.a.shape[1] * OVER, man.a.shape[0] * OVER), Image.LANCZOS).filter(ImageFilter.UnsharpMask(3, 70, 2))
    # Outside of him the colour of his edge goes on, so that no background is picked up.
    source = np.asarray(big, np.float32)
    solid = np.asarray(Image.fromarray((man.mask * 255).astype(np.uint8)).resize(big.size, Image.BICUBIC).filter(ImageFilter.MinFilter(9))) > 127
    filled, known = source * solid[..., None], solid.astype(np.float32)
    out = np.where(solid[..., None], source, 0)
    for r in (3, 8, 20, 48):
        c = np.asarray(Image.fromarray(filled.astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)), np.float32)
        w = np.asarray(Image.fromarray((known * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)), np.float32)[..., None] / 255
        todo = (out.sum(-1) == 0) & (w[..., 0] > 0.03)
        out[todo] = (c / np.maximum(w, 0.01))[todo]
    sheet = np.full((SIZE, SIZE, 3), 90, np.float32)
    for name, (left, top, w, h) in places.items():
        part = man.parts[name]
        grid = part['grid']
        seen = part.get('seen', grid)
        rows, across = grid.shape[:2]
        v, u = np.meshgrid(np.linspace(0, rows - 1, h), np.linspace(0, across - 1, w), indexing='ij')
        i, k = np.minimum(v.astype(int), rows - 2), np.minimum(u.astype(int), across - 2)
        fv, fu = (v - i)[..., None], (u - k)[..., None]
        at = lambda g: (g[i, k] * (1 - fu) + g[i, k + 1] * fu) * (1 - fv) + (g[i + 1, k] * (1 - fu) + g[i + 1, k + 1] * fu) * fv
        # Which way it faces, softened over the corners.
        du, dv = np.gradient(grid, axis=1), np.gradient(grid, axis=0)
        if name not in ('lid_left', 'lid_right'):
            du[:, 0] = du[:, -1] = (grid[:, 1] - grid[:, -2]) / 2
        normal = np.cross(du, dv)
        middle = grid.mean(1, keepdims=True)
        normal *= np.sign((normal * (grid - middle)).sum((1, 2), keepdims=True) + 1e-9) if name != 'brim' and name != 'under_brim' else 1
        if name in ('brim', 'under_brim'):
            normal = grid - np.array([0, 140, 10])
        n, p = at(normal), at(seen)
        n = n / np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-6)
        total, weight = np.zeros((h, w, 3), np.float32), np.full((h, w, 1), 1e-6, np.float32)
        for view in part['views']:
            key, axis, sign, (nx, nz) = VIEWS[view]
            facing = np.clip(n[..., 0] * nx + n[..., 2] * nz, 0, 1)
            power = np.ones_like(facing) if part.get('flat') else facing ** 5
            px = p[..., axis]
            if name in ('torso', 'hips'):
                # His arms and the basket hide his sides. The cloth of his back, which is plain, is folded round them.
                edge = 52
                if view == 'f':
                    power = np.clip((edge + 6 - np.abs(px)) / 8, 0, 1) * np.clip(n[..., 2] * 4, 0, 1)
                else:
                    power = 1 - np.clip((edge + 6 - np.abs(px)) / 8, 0, 1) * np.clip(n[..., 2] * 4, 0, 1)
                    corner = np.where(np.abs(px) > edge, np.clip(p[..., 2] - np.where(np.abs(px) > edge, p[..., 2], 1e9).min(1, keepdims=True), 0, 90), 0)
                    folded = np.minimum(np.abs(px), edge) - corner * 0.45
                    px = np.where((p[..., 1] > 326) | (corner > 0), -folded, np.sign(px) * folded)
            if name == 'head' and view == 'f':
                power = np.clip((facing - 0.35) / 0.4, 0, 1) ** 2 * 3  # the face is all from the front
            if name.startswith('leg') and view in 'lr':
                power = power * np.clip((p[..., 1] - 448) / 14, 0, 1)  # above that the hand is in the way
            sx = np.clip((MID[key] + sign * px) * OVER, 0, source.shape[1] - 2)
            sy = np.clip(p[..., 1] * OVER, 0, source.shape[0] - 2)
            x0, y0 = sx.astype(int), sy.astype(int)
            fx, fy = (sx - x0)[..., None], (sy - y0)[..., None]
            c = (out[y0, x0] * (1 - fx) + out[y0, x0 + 1] * fx) * (1 - fy) + (out[y0 + 1, x0] * (1 - fx) + out[y0 + 1, x0 + 1] * fx) * fy
            total += c * power[..., None]
            weight += power[..., None]
        done = total / weight * part.get('dark', 1)
        low = weight[..., 0] < 1e-3
        if low.any() and not low.all():
            for row in range(h):
                good = np.flatnonzero(~low[row])
                if len(good) and low[row].any():
                    for c in range(3):
                        done[row, :, c] = np.interp(np.arange(w), good, done[row, good, c])
        sheet[top:top + h, left:left + w] = done
        # A margin, so that smaller versions of the sheet do not mix with their neighbours.
        for m in range(1, 4):
            if left - m >= 0: sheet[top:top + h, left - m] = done[:, 0]
            if left + w + m - 1 < SIZE: sheet[top:top + h, left + w + m - 1] = done[:, -1]
            if top - m >= 0: sheet[top - m, left:left + w] = done[0]
            if top + h + m - 1 < SIZE: sheet[top + h + m - 1, left:left + w] = done[-1]
    return sheet


def make(out):
    man = Man()
    for draw in (man.head, man.hat, man.torso, man.legs, man.arms, man.hands, man.basket, man.lids):
        draw()
    places = {'torso': (4, 4, 500, 330), 'head': (512, 4, 508, 260), 'crown': (512, 272, 330, 70), 'brim': (850, 272, 170, 32), 'under_brim': (850, 312, 170, 30), 'hips': (4, 342, 380, 120),
              'arm_right': (392, 350, 170, 300), 'arm_left': (570, 350, 170, 300), 'basket': (748, 350, 270, 130), 'leg_right': (4, 470, 186, 190), 'leg_left': (198, 470, 186, 190),
              'boot_right': (4, 668, 230, 190), 'boot_left': (242, 668, 230, 190)}
    x = 480
    for name in ('palm_right', 'palm_left'):
        places[name] = (x, 660, 110, 110)
        x += 118
    x, y = 720, 660
    for name in man.parts:
        if name.startswith(('finger', 'thumb')):
            places[name] = (x, y, 50, 70)
            x += 58
            if x > SIZE - 54: x, y = 720, y + 78
    places['lid_right'], places['lid_left'] = (480, 790, 40, 30), (530, 790, 40, 30)
    save(out / 'waving_man.webp', np.clip(texture(man, places) * 1.0, 0, 255), 90)
    data = {}
    for name, part in man.parts.items():
        g = part['grid']
        points = np.stack([g[..., 0] * METRE, (GROUND - g[..., 1]) * METRE, g[..., 2] * METRE], -1)
        left, top, w, h = places[name]
        data[name] = {'across': g.shape[1], 'place': [round(n / SIZE, 5) for n in (left + 0.5, top + 0.5, w - 1, h - 1)], 'points': [int(n) for n in np.round(points.reshape(-1) * 10000)]}
    (out / 'waving_man.json').write_text(json.dumps(data, separators=(',', ':')))
    return man
