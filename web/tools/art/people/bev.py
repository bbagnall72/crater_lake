"""Bev, in turnaround pixels."""

import numpy as np
from body import body, parts, shell
from atlas import bake, boxes
from rig import build

body()
parts[:] = [p for p in parts if p[0] not in ("beard", "hair", "shirt", "leg", "boot")]
for k, r, b in parts:
    if k == "head":
        r[:3, :, ::2] *= 0.89
    if k == "pants":
        r[-1, :, 1] = 407
        r[:, :, 2] *= 0.58
    if k == "neck":
        r[0, :, 1] = 131
        r[:, :, ::2] *= 0.87
    if k == "sleeve":
        for ring in r:
            ring[:, 1] = ring[:, 1].mean() + 0.66 * (ring[:, 1] - ring[:, 1].mean())
            ring[:, 2] *= 0.9
        for ring in r:
            if ring[:, 1].mean() < 230:
                ring += 0.24 * (ring - ring.mean(axis=0))
                ring[:, 1] = np.maximum(173, ring[:, 1] - 4)
shell(
    "shirt",
    [
        (y, 0, w, d, z)
        for y, w, d, z in [
            (159, 25, 25, 1),
            (173, 65, 36, 0),
            (194, 70, 42, 1),
            (230, 68, 51, 5),
            (252, 67, 55, 6),
            (292, 65, 55, 3),
            (342, 72, 57, 0),
            (380, 78, 62, 0),
            (383, 77, 61, 0),
        ]
    ],
    "chest",
    24,
)
parts[-1][1][-2:, :, 1] += 6 * np.cos(np.arange(24) * np.pi / 6)
for s, side in [(-1, "R"), (1, "L")]:
    shell(
        "leg",
        [
            (y, s * 36, w, d, z)
            for y, w, d, z in [
                (363, 37, 40, 0),
                (404, 39, 48, 0),
                (438, 36, 43, 0),
                (515, 28, 34, 0),
                (538, 27, 32, 2),
                (549, 25, 30, 0),
                (562, 26, 32, -2),
                (629, 23, 28, -5),
                (640, 23, 28, -5),
                (641, 13, 16, -5),
                (662, 12, 15, -4),
            ]
        ],
        "thigh" + side,
        16,
    )
    shell(
        "boot",
        [
            (y, s * 39, w, d, z)
            for y, w, d, z in [
                (653, 11, 14, -4),
                (675, 14, 24, 2),
                (684, 17, 45, 12),
                (693, 19, 49, 15),
                (695, 20, 50, 15),
                (700, 20, 50, 15),
                (701, 1, 1, 15),
            ]
        ],
        "foot" + side,
        16,
    )
shell(
    "hair",
    [(85, 0, 30, 30, -5), (110, 0, 34, 28, -15), (132, 0, 23, 12, -28)],
    "head",
    20,
)
shell(
    "bob",
    [
        (113, 0, 7, 8, -39),
        (127, 0, 20, 16, -40),
        (138, 0, 17, 14, -40),
        (146, 0, 2, 2, -40),
    ],
    "head",
    14,
)
shell(
    "curl",
    [
        (53, 0, 1, 1, 0),
        (55, 0, 20, 24, 0),
        (61, 0, 29, 35, 0),
        (72, 0, 32, 40, 0),
        (86, 0, 35, 45, 0),
    ],
    "head",
    24,
)
boxes["brim"] = boxes["skirt"]
shell(
    "brim",
    [(79, 0, 32, 37, 0), (89, 0, 70, 75, 0), (93, 0, 70, 75, 0), (94, 0, 30, 36, 0)],
    "head",
    32,
)
parts[-1][1][:, :, 1] -= (
    np.cos(np.arange(32) * np.pi / 16) * np.array([2, 13, 13, 4])[:, None]
)


def project(k, x, y, d, a, t, sample, centres):
    f, p, b = centres
    if k == "curl":
        return sample(f + x * 0.56, np.interp(y, [53, 67, 78, 86], [57, 69, 78, 79]))
    if k == "brim":
        return sample(238 + 6 * np.sin(a), 96 + 24 * t + 3 * np.cos(a))
    if k in ("hair", "bob"):
        return sample(b + x * 0.45, 127 + 13 * t)
    if k == "sleeve":
        u = 79 + 128 * t
        return sample(
            f + u,
            np.interp(u, [75, 109, 140, 170, 207], [206, 236, 258, 278, 301])
            + (11 - 7 * t) * np.sin(a),
        )
    if k == "neck":
        return sample(f + x * 0.78, 157 + 18 * t)
    if k in ("nose", "ear"):
        return sample(f + x * 0.91, np.maximum(116, y + 8))
    mix = np.clip((abs(np.sin(a)) - 0.66) / 0.31, 0, 1)
    if k == "head":
        y = np.interp(y, [52, 99, 104, 127, 157], [62, 108, 113, 135, 155])
        d += 3
        x *= 0.96
    if k == "shirt":
        x *= 0.92
        y = np.maximum(182, y - 4)

        mix *= np.clip((y - 245) / 55, 0, 1)
    if k == "pants":
        y = np.clip(y, 394, 410)
    if k == "leg":
        x = 36 + (x - 36) * 0.79
        y = np.clip(y, 395, 661)
        d -= 7
    if k == "boot":

        x = 41 + (x - 39) * 0.76
        y = np.minimum(699, y)
    rgb = sample(np.where(np.cos(a) > 0, f + x, b - x), y)
    profile = sample(p + d * 0.91, y)
    mix[profile.min(axis=2) > 244] = 0
    rgb += (profile - rgb) * mix[..., None]
    if k == "shirt":
        collar = (t < 0.12 - 0.00012 * x * x) & (np.cos(a) > 0)
        rgb[collar] = sample(f + x * 0.69, 166 + 90 * t)[collar]
    if k == "boot":
        rgb[y < 674] = sample(f + 35 + 6 * np.sin(a), 654 + 10 * t)[y < 674]
        rgb[y > 694] = [133, 90, 64]
    rgb[rgb.min(axis=2) > 244] = (
        [217, 214, 211] if k in ("pants", "leg") else [207, 152, 123]
    )
    return rgb


build(
    "bev",
    parts,
    bake(
        parts,
        "../docs/art_reference/03.camp manager.T-pose.jpeg",
        (288, 672, 1055),
        project,
    ),
)
