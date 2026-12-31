"""Bev, in turnaround pixels."""

import numpy as np
from body import body, parts, shell
from atlas import bake, boxes
from rig import build

body()
parts[:] = [p for p in parts if p[0] not in ("beard", "hair", "shirt", "leg", "boot")]
for index, (k, r, b) in enumerate(parts):
    if k == "head":
        r[:3, :, ::2] *= 0.89
    if k == "pants":
        r[-1, :, 1] = 407
        r[:, :, 2] *= 0.58
    if k == "neck":
        r[0, :, 1] = 116
        r[:, :, ::2] *= 0.87
        r[-2:, :, 0] *= 1.25
        r[-1, :, 2] *= 1.32
        r[-1, :, 1] += 14
    if k == "sleeve":
        # Round the deltoid into the armhole before turning down the arm.
        sign = np.sign(r[0, 0, 0])
        a = np.arange(14) * np.pi / 7
        for ring, (x, y, w, d, tilt) in zip(
            r,
            [
                (58, 173, 6, 9, 0),
                (66, 181, 12, 18, 0.07),
                (74, 193, 21, 24, 0.27),
                (92, 214, 20, 21, 0.75),
                (144, 249, 17, 18, 0.9),
                (188, 281, 13, 14, 0.9),
                (204, 299, 10, 11, 0.9),
                (207, 303, 10, 11, 0.9),
                (215, 312, 9, 10, 0.9),
            ],
        ):
            ring[:, 0] = sign * x + w * np.cos(tilt) * np.sin(a)
            ring[:, 1] = y - sign * w * np.sin(tilt) * np.sin(a)
            ring[:, 2] = d * np.cos(a)
        # Round the shoulder in both directions without widening the wrist.
        cap = [r[0]]
        for start, end in zip(r[:4], r[1:5]):
            cap.extend([0.75 * start + 0.25 * end, 0.25 * start + 0.75 * end])
        rings = np.concatenate((cap, r[4:]))
        between = 0.5 * (rings + np.roll(rings, -1, axis=1))
        even = 0.5 * rings + 0.25 * (between + np.roll(between, 1, axis=1))
        parts[index] = (k, np.stack((even, between), axis=2).reshape(len(rings), 28, 3), b)
shell(
    "shirt",
    [
        (y, 0, w, d, z)
        for y, w, d, z in [
            (157, 26, 24, 1),
            (165, 49, 31, 0),
            (176, 70, 36, 0),
            (194, 73, 42, 1),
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
# Scoop the front of the armhole top down to the collarbone.
parts[-1][1][:2, :, 1] += np.maximum(0, np.cos(np.arange(24) * np.pi / 12)) ** 3 * np.array([17, 12])[:, None]
parts[-1][1][-2:, :, 1] += 6 * np.cos(np.arange(24) * np.pi / 6)
for s, side in [(-1, "R"), (1, "L")]:
    shell(
        "hair",
        [
            (82, s * 25, 7, 18, -3),
            (94, s * 29, 6, 18, -4),
            (107, s * 29, 4, 12, -10),
            (121, s * 27, 3, 10, -15),
        ],
        "head",
        12,
    )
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
parts[-1][1][:, :, 1] -= np.cos(np.arange(32) * np.pi / 16) * np.array([2, 13, 13, 4])[:, None]


def project(k, x, y, d, a, t, sample, centres):
    f, p, b = centres
    if k == "curl":
        return sample(f + x * 0.56, np.interp(y, [53, 67, 78, 86], [57, 69, 78, 79]))
    if k == "brim":
        return sample(238 + 6 * np.sin(a), 96 + 24 * t + 3 * np.cos(a))
    if k in ("hair", "bob"):
        return sample(b + 12 * np.sin(a), 129 + 9 * t)
    if k == "nose":
        return sample(f + x * 0.91, np.maximum(116, y + 8))
    mix = np.clip((abs(np.sin(a)) - 0.66) / 0.31, 0, 1)
    if k == "boot":
        x = 41 + (x - 39) * 0.76
        y = np.minimum(699, y)
    rgb = sample(np.where(np.cos(a) > 0, f + x, b - x), y)
    profile = sample(p + d * 0.91, y)
    mix[profile.min(axis=2) > 244] = 0
    rgb += (profile - rgb) * mix[..., None]
    if k == "boot":
        rgb[y < 674] = sample(f + 35 + 6 * np.sin(a), 654 + 10 * t)[y < 674]
        rgb[y > 694] = [133, 90, 64]
    rgb[rgb.min(axis=2) > 244] = [207, 152, 123]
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
