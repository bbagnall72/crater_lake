"""Bake cylindrical strips with padding. Side weight peaks at the profile."""

import numpy as np
from surface import portrait, cloth
from PIL import Image, ImageFilter

boxes = dict(
    skirt=(470, 536, 288, 220),
    head=(6, 6, 564, 292),
    curl=(582, 6, 206, 108),
    beard=(582, 6, 206, 108),
    bob=(802, 6, 210, 108),
    hair=(582, 126, 210, 80),
    nose=(805, 126, 96, 80),
    ear=(916, 126, 96, 80),
    neck=(582, 218, 220, 80),
    shirt=(5, 161, 500, 257),
    pants=(514, 161, 240, 60),
    leg=(513, 232, 246, 294),
    boot=(5, 429, 252, 92),
    sleeve=(5, 536, 451, 219),
    hand=(270, 429, 105, 70),
    finger=(385, 429, 50, 60),
)


def cutout(path):
    photo = np.asarray(Image.open(path), float)
    # The fisherman sheet has a blue-grey background, the others white.
    pale = photo.min(2) > 242
    if "waving" in path:
        pale = (photo.min(2) > 174) & (photo[:, :, 2] >= photo[:, :, 0] - 9)
    mask = Image.fromarray((~pale).astype("uint8") * 255)
    valid = np.asarray(mask.filter(ImageFilter.MinFilter(5))) > 0
    # Grow the surviving colours, copying a neighbour rather than taking
    # per-channel maxima (which would lighten the jaw).
    for _ in range(32):
        border = np.asarray(Image.fromarray(valid.astype("uint8")).filter(ImageFilter.MaxFilter(3)))
        y, x = np.where((border > 0) & ~valid)
        if not len(y):
            break
        for dy, dx in [(0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (-1, 1), (1, -1), (-1, -1)]:
            yy = np.clip(y + dy, 0, len(photo) - 1)
            xx = np.clip(x + dx, 0, photo.shape[1] - 1)
            take = valid[yy, xx]
            photo[y[take], x[take]] = photo[yy[take], xx[take]]
        valid = border > 0
    photo[~valid] = [142, 101, 77]
    return photo


def bake(parts, path, centres, project=None):
    photo = cutout(path)
    front, side, back = centres
    atlas = Image.new("RGB", (1024, 1024))
    uv = []
    for k, r, b in parts:
        left, top, w, h = boxes[k]
        if k not in ("head", "curl", "beard", "bob", "hair", "nose", "ear", "neck"):
            left, top = round(left * 1.33), round(top * 1.17) + 122
            w, h = round(w * 1.33), round(h * 1.17)
        n = r.shape[1]
        row = r[:, :, 1].mean(axis=1)
        heights = (row - row[0]) / (row[-1] - row[0])
        uv.append(
            [[((left + i * w / n) / 1024, 1 - (top + t * h) / 1024) for i in range(n + 1)] for t in heights]
        )
        v, u = np.mgrid[-4 : h + 4, -4 : w + 4]
        a = (u + 0.5) / w * 2 * np.pi
        t = np.interp((v + 0.5) / h, heights, np.arange(len(r)))
        j = np.minimum(t.astype(int), len(r) - 2)
        f = t - j
        i = (a * n / (2 * np.pi)) % n

        def at(j):
            return (
                r[j, i.astype(int)] * (1 - i % 1)[..., None]
                + r[j, (i.astype(int) + 1) % n] * (i % 1)[..., None]
            )

        x, y, d = (at(j) * (1 - f[..., None]) + at(j + 1) * f[..., None]).T
        x, y, d = x.T, y.T, d.T

        def sample(x, y):
            # Bilinear reconstruction keeps oblique views free of pixel steps.
            ix, iy = x.astype(int), y.astype(int)
            u, v = (x - ix)[..., None], (y - iy)[..., None]
            return ((1 - u) * photo[iy, ix] + u * photo[iy, ix + 1]) * (1 - v) + (
                (1 - u) * photo[iy + 1, ix] + u * photo[iy + 1, ix + 1]
            ) * v

        fabric = cloth(k, x, y, d, a, v / h, sample, centres)
        if k in ("head", "ear") or (k == "hair" and front != 288):
            rgb = portrait(k, x, y, d, a, sample, centres)
        elif fabric is not None and (k == "sleeve" or front == 288):
            rgb = fabric
        elif k in ("hand", "finger", "neck"):
            # Warm cheek tones, with occlusion at the wrist and between digits.
            skin = np.array(
                {
                    288: [213, 163, 138],
                    293: [212, 155, 124],
                    287: [221, 166, 135],
                    289: [234, 183, 153],
                    236: [209, 152, 126],
                }[front]
            )
            shade = 0.92 + 0.09 * np.sin(a) + 0.04 * np.cos(a)
            shade += 0.045 * np.sin(3 * np.pi * v / h) - 0.09 * np.exp(-abs(v) / 7)
            if k == "neck":
                shade = 0.70 + 0.29 * v / h + 0.04 * np.cos(a)
                shade += 0.058 * np.cos(4 * a) * np.sin(np.pi * v / h) - 0.048 * np.cos(2 * a)
                shade -= 0.08 * np.exp(-(((y - 137) / 8) ** 2))
                shade += 0.018 * np.sin(0.58 * y + np.cos(a) * 3)
            rgb = skin * shade[..., None]
        elif k == "sleeve" and front in (287, 289):
            # Corduroy and knit, with restrained lengthwise ribbing.
            colour = [183, 132, 75] if front == 287 else [190, 144, 92]
            shade = 0.97 + 0.085 * np.sin(a) + 0.018 * np.cos(39 * a)
            shade += 0.027 * np.cos(0.21 * v + 3 * np.sin(a))
            rgb = shade[..., None] * colour
            if front == 287:
                rgb[v > h * 0.965] = [225, 214, 201]
        elif front == 288 and k in ("leg", "pants"):
            # The turnaround hand overlaps the waistband in the side view.
            rgb = sample(
                np.where(np.cos(a) > 0, front + 35, back - 35) + 21 * np.sin(a), 403 + (y - 363) * 0.85
            )
        elif project:
            rgb = project(k, x, y, d, a, v / h, sample, centres)
        else:
            rgb = None

        def yoke(rgb):
            if fabric is None or k != "shirt" or front == 288:
                return rgb
            edge = np.clip((abs(np.sin(a)) - 0.52) / 0.29, 0, 1)
            if front == 236:
                edge = np.maximum(edge, np.clip(-np.cos(a) * 3, 0, 1) * np.clip((0.34 - v / h) * 8, 0, 1))
            return rgb + (fabric - rgb) * edge[..., None]

        if rgb is not None:
            atlas.paste(Image.fromarray(np.clip(yoke(rgb), 0, 255).astype("uint8")), (left - 4, top - 4))
            continue
        if k == "boot":
            x = 47 + (x - 47) * 0.72
            y = np.clip(y, 653, 696)
        if k == "leg":
            x = 41 + (x - 41) * 0.88
        if k == "shirt":
            y = np.maximum(y, 149 + 0.49 * abs(x))
            x = x * 0.95
        if k == "beard":
            x = x * 0.9
            y = np.minimum(y, 155 - 9 * (x / 25) ** 2)
        if k == "nose":
            x = x * 0.82
            y = np.maximum(y, 102)
        rgb = sample(np.where(np.cos(a) > 0, front + x, back - x), y)
        mix = np.clip((abs(np.sin(a)) - 0.68) / 0.29, 0, 1)
        if k in ("nose", "beard"):
            mix *= 0
            rgb = sample(front + x, y)
        if k == "shirt":
            y = np.maximum(y, 149 + 0.49 * abs(x))
            mix *= 0
        if k == "leg":
            d -= 9
        if k == "boot":
            d -= 5
        profile = sample(side + d * 0.93, y)
        white = lambda c: c.min(axis=2) > 222
        mix = np.where(white(profile), 0, mix)
        rgb = rgb + (profile - rgb) * mix[..., None]
        fallback = {
            "beard": [65, 44, 34],
            "boot": [78, 54, 41],
            "shirt": [49, 65, 49],
            "pants": [132, 106, 80],
            "leg": [138, 111, 81],
        }.get(k, [211, 153, 127])
        rgb[white(rgb)] = fallback
        atlas.paste(Image.fromarray(yoke(rgb).astype("uint8")), (left - 4, top - 4))
    name = {288: "bev", 293: "camping", 236: "fisherman", 287: "marshmallow_man", 289: "marshmallow_woman"}[
        front
    ]
    for band, color in enumerate(((34, 15, 14), (134, 107, 89), (37, 15, 15), (87, 41, 42), (41, 18, 18))):
        left = 12 + band * 20
        atlas.paste(color, (left, 1011, left + 16, 1024))
    atlas.save(f"tests/out/atlas-{name}.png")
    return uv
