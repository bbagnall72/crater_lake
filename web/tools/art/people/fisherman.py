"""Run from web with /opt/blend/bin/python tools/art/people/fisherman.py."""

from pathlib import Path
import numpy as np
from body import body, shell, parts
from atlas import bake, boxes
from rig import build

Path("tests/out").mkdir(exist_ok=True)
body()
parts[:] = [(k, r, b) for k, r, b in parts if k not in ("hair", "shirt", "boot")]
for k, r, b in parts:
    if k == "head":
        r[:3, :, ::2] *= 0.85
    if k == "neck":
        r[0, :, 1] = 118
        r[0, :, ::2] *= 0.82
    if k == "nose":
        r[:, :, 2] -= 2
    if k == "sleeve":
        r += np.linspace(0.18, 0.02, len(r))[:, None, None] * (r - r.mean(axis=1, keepdims=True))
    if k == "leg":
        # Tuck the trouser hems inside the boot shafts.
        r[8, :, 1] = 576
        r[8, :, 0] = np.sign(r[8, :, 0]) * 49 + (r[8, :, 0] - np.sign(r[8, :, 0]) * 44) * 0.8
        r[8, :, 2] *= 0.8
        r[0, :, 1] = 369
        r[1, :, 1] = 405
    if k == "pants":
        r[:, :, 0] *= 1.10
        r[:, :, 1] -= 24
parts[:] = [(k, r[:9] if k == "leg" else r, b) for k, r, b in parts]
shell(
    "shirt",
    [
        (y, 0, w, d, 0)
        for y, w, d in [
            (143, 25, 27),
            (159, 61, 38),
            (180, 76, 46),
            (215, 75, 53),
            (284, 76, 58),
            (331, 80, 61),
            (352, 78, 59),
            (356, 73, 54),
            (358, 63, 42),
        ]
    ],
    "chest",
    24,
)
shell(
    "hat",
    [
        (51, 0, 0.1, 0.1, 0),
        (53, 0, 21, 25, 0),
        (61, 0, 30, 37, 0),
        (80, 0, 32, 39, 0),
        (83, 0, 35, 42, 0),
        (88, 0, 35, 40, 0),
        (99, 0, 50, 56, 0),
        (102, 0, 49, 55, 0),
        (103, 0, 29, 35, 0),
    ],
    "head",
    28,
)
parts[-1][1][-4:, :, 1] -= np.maximum(0, parts[-1][1][-4:, :, 2]) * 0.23
shell(
    "basket",
    [
        (314, 89, 1, 1, -33),
        (318, 89, 26, 32, -33),
        (325, 89, 28, 35, -33),
        (329, 89, 25, 31, -33),
        (385, 89, 31, 40, -33),
        (390, 89, 29, 38, -33),
        (391, 89, 1, 1, -33),
    ],
    "hips",
    16,
)
for s, side in [(-1, "R"), (1, "L")]:
    shell(
        "boot",
        [
            (y, s * 49, w, r, d)
            for y, w, r, d in [
                (562, 25, 30, 0),
                (569, 27, 32, 0),
                (575, 26, 31, 0),
                (638, 18, 24, 0),
                (654, 18, 25, 1),
                (674, 22, 45, 11),
                (685, 22, 55, 15),
                (693, 23, 56, 15),
                (700, 23, 56, 15),
                (701, 1, 1, 15),
            ]
        ],
        "foot" + side,
        16,
    )
boxes.update(hat=(470, 536, 284, 100), basket=(470, 648, 280, 104))


def project(k, x, y, d, a, t, sample, centres):
    front, side, back = centres
    y = 50 + 0.93 * y
    mix = np.clip((abs(np.sin(a)) - 0.65) / 0.32, 0, 1)
    if k == "hat":
        rgb = sample(front + x * 0.76, np.clip(y, 104, 129))
        rgb[y > 132] *= 0.82
        rgb[rgb[:, :, 2] > 170] = [127, 117, 91]
        return rgb
    if k == "basket":
        return sample(320 + (x - 89) * 0.59, np.clip(y, 355, 409))
    if k == "sleeve":
        cx = np.interp(t, [0, 0.4, 0.78, 1], [311, 350, 389, 404])
        cy = np.interp(t, [0, 0.4, 0.78, 1], [232, 281, 333, 358])
        rgb = sample(cx + np.sin(a) * (10 - 5 * t), cy - np.sin(a) * (11 - 6 * t))
        bad = rgb[:, :, 2] > 160
        rgb[bad] = sample(cx, cy)[bad]
        return rgb
    if k == "neck":
        return sample(236 + x * 0.63, np.clip(y, 183, 207))
    if k in ("nose", "ear", "beard"):
        return sample(236 + x * 0.87, np.minimum(y, 194 - 0.018 * x * x))
    if k == "head":
        x *= 0.94
        y = np.clip(y, 141, 193 - 0.016 * x * x)
    if k == "shirt":
        x *= 0.94
        y = np.maximum(y, 189 + 0.36 * abs(x))
        mix *= 0
    if k == "pants":
        y = np.clip(y, 380, 431)
        x *= 0.84
        mix *= 0
    if k == "leg":
        x = 45 + (x - 42) * 0.86
        y = np.clip(y, 388, 576)
        mix *= 0
    if k == "boot":
        x = 47 + (x - 49) * 0.76
        y = np.clip(y, 579, 699)
        d -= 16
    rgb = sample(np.where(np.cos(a) > 0, front + x, back - x), y)
    profile = sample(side + d * 0.88, y)
    mix[profile[:, :, 2] > 180] = 0
    rgb += (profile - rgb) * mix[..., None]
    rgb[rgb[:, :, 2] > 180] = [99, 90, 69]
    return rgb


uv = bake(parts, "../docs/art_reference/02.waving man.orthographic.jpeg", (236, 1162, 848), project)
build("fisherman", parts, uv)
