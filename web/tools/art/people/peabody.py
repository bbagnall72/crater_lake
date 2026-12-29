"""Fit the two turnaround sheets to the shared rest pose."""

from pathlib import Path

import numpy as np
from body import body, shell, parts
from atlas import bake
from rig import build


def make(woman):
    Path("tests/out").mkdir(exist_ok=True)
    body()
    parts[:] = [(k, r, b) for k, r, b in parts if k not in ("beard", "shirt", "leg", "boot", "pants")]
    for k, r, b in parts:
        if k == "hair":
            r[-1, :, 2] *= 0.86
            r[-1, :, 1] -= 8 * np.maximum(0, np.cos(np.arange(24) * np.pi / 12))
        if k == "neck":
            r[0, :, 1] = 119
            r[:, :, ::2] *= 0.9 if woman else 1
        if k == "sleeve":
            for ring in r:
                ring -= (ring - ring.mean(axis=0)) * (-0.12 if woman else -0.18)
                if ring[:, 1].mean() < 201:
                    ring[:, 1] = np.maximum(ring[:, 1], 172 if woman else 166)
        if woman and k in ("head", "nose", "ear", "hair"):
            r[:, :, 0] *= 0.88
            r[:, :, 2] *= 0.92
            r[:, :, 1] = 100 + (r[:, :, 1] - 100) * 0.88
            if k == "hair":
                r[:, :, 1] -= 5
    rows = (
        [
            (151, 24, 25),
            (162, 60, 35),
            (180, 77, 42),
            (210, 72, 47),
            (242, 60, 49),
            (291, 54, 44),
            (302, 56, 45),
            (310, 51, 42),
            (331, 54, 44),
        ]
        if woman
        else [
            (143, 25, 25),
            (159, 58, 39),
            (174, 83, 48),
            (208, 83, 54),
            (260, 70, 56),
            (293, 66, 52),
            (331, 71, 54),
            (400, 74, 56),
            (408, 73, 55),
        ]
    )
    shell("shirt", [(y, 0, w, d, 0) for y, w, d in rows], "chest", 24)
    if woman:
        for s in [-1, 1]:
            shell(
                "curl",
                [
                    (y, s * x, w, d, z)
                    for y, x, w, d, z in [
                        (65, 20, 6, 14, 0),
                        (81, 26, 10, 25, -5),
                        (105, 29, 9, 26, -10),
                        (116, 32, 13, 31, -14),
                        (129, 30, 14, 30, -15),
                        (139, 26, 8, 19, -17),
                        (140, 25, 1, 1, -20),
                    ]
                ],
                "head",
                16,
            )
        shell(
            "bob",
            [(78, 0, 30, 20, -20), (113, 0, 37, 21, -23), (130, 0, 37, 22, -23), (140, 0, 26, 14, -20)],
            "head",
            20,
        )
        shell(
            "skirt",
            [
                (y, 0, w, d, -4)
                for y, w, d in [
                    (322, 51, 41),
                    (365, 63, 53),
                    (419, 75, 61),
                    (548, 90, 69),
                    (554, 83, 62),
                    (555, 1, 1),
                ]
            ],
            "hips",
            48,
        )
        skirt = parts[-1][1]
        a = np.arange(48) * np.pi / 24
        skirt[1:, :, ::2] *= 1 + 0.034 * np.cos(12 * a)[None, :, None]
        skirt[-3, :, 1] += 5 * np.cos(a) ** 2 + 2 * np.cos(12 * a)
    else:
        shell("pants", [(380, 0, 65, 44, 0), (408, 0, 68, 47, 0), (428, 0, 52, 37, 0)], "hips", 16)
    for s, side in [(-1, "R"), (1, "L")]:
        leg = (
            [
                (509, 27, 18),
                (550, 28, 19),
                (571, 28, 19),
                (603, 26, 14),
                (635, 23, 10),
                (637, 23, 12),
                (666, 23, 11),
            ]
            if woman
            else [
                (389, 35, 34),
                (435, 35, 34),
                (493, 37, 28),
                (542, 37, 24),
                (553, 38, 25),
                (569, 38, 24),
                (620, 37, 25),
                (644, 37, 23),
                (652, 37, 21),
                (664, 37, 19),
            ]
        )
        shell("leg", [(y, s * x, w, w * 1.23, 0) for y, x, w in leg], "thigh" + side, 16)
        shell(
            "boot",
            [
                (y, s * (26 if woman else 42), w * (0.8 if woman else 1), d, z)
                for y, w, d, z in [
                    (651, 15, 19, 0),
                    (675, 19, 37, 9),
                    (684, 20, 51, 14),
                    (694, 20, 52, 14),
                    (700, 19, 51, 14),
                    (701, 1, 1, 14),
                ]
            ],
            "foot" + side,
            16,
        )
    label = "woman" if woman else "man"
    uv = bake(
        parts,
        "../docs/art_reference/03.marshmallow." + label + ".jpeg",
        (289, 673, 1055) if woman else (287, 673, 1056),
        project,
    )
    build("marshmallow_" + label, parts, uv)


def project(k, x, y, d, a, t, sample, centres):
    front, side, back = centres
    woman = front == 289
    mix = np.clip((abs(np.sin(a)) - 0.68) / 0.29, 0, 1)
    base = [209, 151, 124]
    if k in ("head", "nose", "ear", "hair", "bob", "curl"):
        if woman:
            y = y + 24
            d += 6
        if k in ("hair", "bob", "curl"):
            base = [123, 70, 42] if woman else [62, 48, 39]
            if k == "hair":
                y = np.clip(y, 86 if woman else 60, 94 if woman else 68)
                x *= 0.78
            if k == "curl":
                face = sample(front + 32 + 4 * np.sin(a), 101 + 53 * t)
                profile = sample(653 + d * 0.48, y)
                blend = np.clip((abs(np.sin(a)) - 0.23) / 0.52, 0, 1)[..., None]
                curls = face * (1 - blend) + profile * blend
                mask = curls[:, :, 1] > 142
                curls[mask] = sample(back + x * 0.73, np.clip(y, 96, 154))[mask]
                return curls
            if k == "bob":
                return sample(back + x * 0.84, y)
        if k == "head":
            x *= 0.97
            base = [135, 80, 48] if woman else [61, 45, 37]
        if k in ("nose", "ear"):
            return sample(front + x * 0.88, np.maximum(y, 126 if woman else 102))
    if k == "neck":
        if woman:
            return sample(front + x * 0.57, 171 + 3 * np.sin(a))
        y = np.clip(y, 135, 151)
        x *= 0.76
    if k == "shirt":
        x *= 0.96
        y = np.maximum(y, 146 + .50 * abs(x))
        if woman:
            y = np.interp(y, [151, 180, 210, 331], [172, 187, 210, 330])
        mix *= np.clip((y - 237) / 46, 0, 1) * np.clip((303 - y) / 20, 0, 1)
        base = [193, 147, 95] if woman else [181, 129, 72]
    if k == "skirt":
        x *= 0.948
        y = np.clip(y, 336, 540)
        base = [186, 111, 106]
    if k == "leg":
        if woman:
            x = 27 + (x - 27) * 0.78
            y = np.maximum(y, 559)
            d -= 14
        else:
            x = 37 + (x - 37) * 0.87
            y = np.clip(y, 410, 661)
            base = [109, 90, 75]
            d -= 8
    if k == "boot":
        x = (25 if woman else 42) + (x - (26 if woman else 42)) * 0.69
        y = np.clip(y, 665, 697)
        base = [230, 227, 220] if woman else [68, 43, 35]
    if k == "sleeve":
        if woman:
            return sample(front + 72 + t * 127, 210 + np.sin(a) * (17 - 9 * t))
        return sample(front + 85 + 119 * t, 204 + 96 * t + np.sin(a) * (12 - 5 * t))
    rgb = sample(np.where(np.cos(a) > 0, front + x, back - x), y)
    profile = sample(side + d * 0.94, y)
    white = lambda rgb: rgb.min(axis=2) > 239
    mix[white(profile)] = 0
    rgb = rgb + (profile - rgb) * mix[..., None]
    if k == "shirt":
        edge = (rgb[:, :, 2] > 150) & (abs(x) > 26)
        rgb[edge] = sample(front + 39 + 6 * np.sin(a), 205 + 8 * np.cos(a))[edge]
    else:
        rgb[white(rgb)] = base
    return rgb
