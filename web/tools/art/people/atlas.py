"""Bake cylindrical strips with padding. Side weight peaks at the profile."""

import numpy as np
from PIL import Image, ImageFilter

boxes = dict(
    skirt=(470, 536, 288, 220),
    curl=(300, 65, 158, 80),
    bob=(640, 5, 118, 100),
    head=(5, 5, 282, 146),
    hair=(300, 5, 158, 49),
    beard=(300, 65, 158, 57),
    nose=(469, 5, 48, 42),
    ear=(469, 55, 38, 36),
    neck=(520, 5, 110, 58),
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
    atlas = Image.new("RGB", (768, 768))
    uv = []
    for k, r, b in parts:
        left, top, w, h = boxes[k]
        n = r.shape[1]
        row = r[:, :, 1].mean(axis=1)
        heights = (row - row[0]) / (row[-1] - row[0])
        uv.append(
            [[((left + i * w / n) / 768, 1 - (top + t * h) / 768) for i in range(n + 1)] for t in heights]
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
            return photo[np.rint(y).astype(int), np.rint(x).astype(int)]

        if k in ("hand", "finger", "neck", "ear"):
            # Warm cheek tones, with occlusion at the wrist and between digits.
            skin = np.array(
                {288: [213, 163, 138], 293: [212, 155, 124], 287: [221, 166, 135], 289: [234, 183, 153], 236: [209, 152, 126]}[
                    front
                ]
            )
            shade = 0.92 + 0.09 * np.sin(a) + 0.04 * np.cos(a)
            shade += 0.045 * np.sin(3 * np.pi * v / h) - 0.09 * np.exp(-abs(v) / 7)
            if k == "neck":
                shade = 0.79 + 0.15 * v / h + 0.04 * np.cos(a)
            if k == "ear":
                shade = 0.89 + 0.09 * np.cos(a) + 0.04 * np.sin(3 * np.pi * v / h)
            rgb = skin * shade[..., None]
        elif k == "sleeve" and front in (287, 289):
            # Corduroy and knit, with restrained lengthwise ribbing.
            cloth = [183, 132, 75] if front == 287 else [190, 144, 92]
            shade = 0.97 + 0.085 * np.sin(a) + 0.018 * np.cos(39 * a)
            shade += 0.027 * np.cos(0.21 * v + 3 * np.sin(a))
            rgb = shade[..., None] * cloth
            if front == 287:
                rgb[v > h * 0.965] = [225, 214, 201]
        elif project:
            rgb = project(k, x, y, d, a, v / h, sample, centres)
        else:
            rgb = None
        if rgb is not None:
            atlas.paste(Image.fromarray(np.clip(rgb, 0, 255).astype("uint8")), (left - 4, top - 4))
            continue
        if k == "boot":
            x = 47 + (x - 47) * 0.72
            y = np.clip(y, 653, 696)
        if k == "sleeve":
            cy = 193 + 119 * v / h
            cx = np.interp(
                cy, [193, 198, 209, 249, 281, 299, 303, 312], [74, 82, 94, 144, 188, 204, 207, 215]
            )
            cx = np.minimum(cx, 201)
            x = cx + 0.36 * np.clip(x - cx, -13, 13)
            y = 207 + 0.74 * (cx - 81) + 0.48 * (y - cy)
        if k == "leg":
            x = 41 + (x - 41) * 0.88
        if k == "shirt":
            y = np.maximum(y, 149 + 0.49 * abs(x))
            x = x * 0.95
        if k == "hair":
            y = np.clip(y, 62, 72)
            x = x * 0.83
        if k == "beard":
            x = x * 0.9
            y = np.minimum(y, 155 - 9 * (x / 25) ** 2)
        if k == "nose":
            x = x * 0.82
            y = np.maximum(y, 102)
        if k == "ear":
            x = 30 + 0.6 * (x - 30)
        rgb = sample(np.where(np.cos(a) > 0, front + x, back - x), y)
        mix = np.clip((abs(np.sin(a)) - 0.68) / 0.29, 0, 1)
        if k in ("finger", "hand", "sleeve", "ear", "nose", "beard"):
            mix *= 0
            rgb = sample(front + x, y)
        if k == "shirt":
            y = np.maximum(y, 149 + 0.49 * abs(x))
            mix *= np.clip((y - 250) / 35, 0, 1)
        if k == "leg":
            d -= 9
        if k == "boot":
            d -= 5
        profile = sample(side + d * 0.93, y)
        white = lambda c: c.min(axis=2) > 222
        mix = np.where(white(profile), 0, mix)
        rgb = rgb + (profile - rgb) * mix[..., None]
        fallback = {
            "hair": [55, 39, 31],
            "head": [65, 44, 34],
            "beard": [65, 44, 34],
            "boot": [78, 54, 41],
            "shirt": [49, 65, 49],
            "sleeve": [50, 66, 50],
            "pants": [132, 106, 80],
            "leg": [138, 111, 81],
        }.get(k, [211, 153, 127])
        rgb[white(rgb)] = fallback
        atlas.paste(Image.fromarray(rgb.astype("uint8")), (left - 4, top - 4))
    atlas.save("tests/out/atlas.png")
    return uv
