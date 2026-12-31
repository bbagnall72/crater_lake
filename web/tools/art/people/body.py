"""Lofts in turnaround pixels. Rows are height from top, centre, half width, depth radius, forward offset."""

import numpy as np
from math import pi, sin, cos

parts = []


def shell(kind, rows, bone, n=12, slope=0):
    rings = []
    for y, x, w, r, d in rows:
        ring = []
        for a in np.arange(n) * 2 * pi / n:
            u = w * sin(a)
            ring.append((x + u, y - slope * u, d + r * cos(a)))
        rings.append(ring)
    parts.append((kind, np.array(rings), bone))


def body(width=1, face=1):
    parts.clear()
    shell(
        "shirt",
        [
            (y, 0, w * width, r, d)
            for y, w, r, d in [
                (146, 26, 26, 0),
                (163, 64, 38, 0),
                (177, 82, 44, 0),
                (203, 84, 49, 0),
                (247, 77, 52, 0),
                (320, 76, 54, 1),
                (378, 80, 55, 1),
                (397, 77, 54, 0),
            ]
        ],
        "chest",
        24,
    )
    shell(
        "neck",
        [
            (y, 0, w, r, d)
            for y, w, r, d in [
                (111, 23, 24, -5),
                (130, 22, 24, -5),
                (144, 21, 23, -4),
                (153, 22, 24, -3),
                (161, 25, 26, -2),
                (176, 34, 31, -1),
            ]
        ],
        "neck",
        24,
    )
    # Cross sections measured from the brow plane toward the occiput.
    shell(
        "head",
        [
            (y, 0, w, (front - back) / 2, (front + back) / 2)
            for y, w, front, back in [
                (53, 5, 6, -10),
                (60, 21, 26, -32),
                (72, 30, 36, -42),
                (84, 32, 39, -44),
                (93, 32, 40, -43),
                (97, 31, 39, -42),
                (99, 31, 38, -42),
                (101, 31, 37, -41),
                (104, 31, 38, -41),
                (108, 32, 39, -40),
                (114, 31, 40, -37),
                (120, 30, 39, -33),
                (125, 29, 40, -28),
                (130, 28, 41, -20),
                (134, 27, 40, -14),
                (139, 25, 39, -6),
                (145, 21, 40, 4),
                (150, 16, 39, 14),
                (154, 10, 36, 21),
                (155, 2, 30, 27),
            ]
        ],
        "head",
        28,
    )
    shell("pants", [(370, 0, 65, 40, 0), (402, 0, 70, 46, 0), (428, 0, 54, 38, 0)], "hips", 16)
    for s in [-1, 1]:
        side = "L" if s > 0 else "R"
        shell(
            "leg",
            [
                (y, s * x, w, r, 0)
                for y, x, w, r in [
                    (386, 35, 35, 45),
                    (420, 35, 35, 44),
                    (467, 39, 30, 36),
                    (518, 41, 24, 28),
                    (532, 42, 22, 26),
                    (540, 42, 25, 27),
                    (548, 43, 22, 25),
                    (556, 43, 24, 26),
                    (611, 44, 24, 26),
                    (621, 44, 20, 22),
                    (628, 44, 22, 24),
                    (650, 45, 19, 24),
                    (653, 45, 18, 23),
                ]
            ],
            "thigh" + side,
            16,
        )
        shell(
            "boot",
            [
                (y, s * 47, w, r, d)
                for y, w, r, d in [
                    (634, 17, 21, 0),
                    (664, 20, 27, 3),
                    (674, 21, 45, 9),
                    (683, 22, 54, 13),
                    (693, 22, 54, 13),
                    (695, 22, 55, 13),
                    (700, 22, 54, 13),
                    (701, 1, 1, 13),
                ]
            ],
            "foot" + side,
            16,
        )
        shell(
            "sleeve",
            [
                (y, s * x, w, w * 1.16, 0)
                for y, x, w in [
                    (182, 63, 6),
                    (188, 71, 13),
                    (198, 80, 17),
                    (215, 99, 18),
                    (249, 144, 18),
                    (281, 188, 15),
                    (299, 204, 12),
                    (303, 207, 13),
                    (312, 215, 10),
                ]
            ],
            "arm" + side,
            14,
            s * 1.23,
        )

        # Length along the hand, then offset toward the palm and across the knuckles.
        def hand(kind, rows, joint, n):
            rings = []
            for length, bend, across, thick, wide in rows:
                ring = []
                for angle in np.arange(n) * 2 * pi / n:
                    h = thick * sin(angle) - bend
                    ring.append(
                        (
                            s * (215 + 0.78 * length + 0.625 * h),
                            312 + 0.625 * length - 0.78 * h,
                            across + wide * cos(angle),
                        )
                    )
                rings.append(ring)
            parts.append((kind, np.array(rings), joint + side))

        hand(
            "hand",
            [(-4, 0, 0, 8, 10), (6, 0, 0, 8, 12), (17, 1, 0, 8, 15), (26, 0, 0, 6, 16), (29, 0, 0, 4, 14)],
            "hand",
            12,
        )
        for i, length in enumerate((23, 26, 27, 25)):
            d = (i - 1.5) * 7.7
            hand(
                "finger",
                [
                    (24, 0, d, 4, 4),
                    (31, 0, d, 3.9, 3.7),
                    (27 + length * 0.52, 0.6, d * 1.05, 3.5, 3.35),
                    (25 + length, 2, d * 1.03, 3, 3),
                    (28 + length, 2.5, d * 1.03, 0.6, 0.6),
                ],
                "index" if i == 3 else "digits",
                7,
            )
        hand(
            "finger",
            [(6, 2, 7, 6, 6), (15, 6, 12, 6, 6), (23, 9, 17, 5, 5), (33, 8, 17, 4, 4), (36, 8, 17, 1, 1)],
            "hand",
            8,
        )
        shell(
            "ear",
            [
                (y, s * x, w, r, d)
                for y, x, w, r, d in [
                    (99, 31, 1, 2, 0),
                    (102, 32, 3, 6, 0),
                    (107, 32, 4, 7, 0),
                    (114, 31, 3.5, 6, 1),
                    (120, 30, 3, 4, 2),
                    (122, 30, 1, 2, 2),
                ]
            ],
            "head",
            10,
        )
    shell(
        "nose",
        [
            (y, 0, w, r, d)
            for y, w, r, d in [
                (94, 3, 2, 37),
                (101, 3, 3, 38),
                (109, 3.5, 5, 39),
                (115, 5, 7, 41),
                (118, 7, 7, 42),
                (120, 7, 5, 41),
                (122, 4, 3, 39),
            ]
        ],
        "head",
        12,
    )
    shell(
        "hair",
        [
            (51, 5, 0.1, 0.1, 7),
            (54, 4, 17, 23, 8),
            (62, 2, 28, 36, 4),
            (73, 0, 35, 41, 1),
            (83, 0, 35, 38, -4),
        ],
        "head",
        24,
    )
    shell(
        "beard",
        [
            (120, 0, 25, 13, 28),
            (127, 0, 26, 19, 24),
            (130, 0, 26, 20, 24),
            (133, 0, 27, 22, 23),
            (145, 0, 23, 21, 23),
            (155, 0, 15, 14, 27),
            (158, 0, 0.3, 0.3, 29),
        ],
        "head",
        20,
    )
    for k, r, b in parts:
        if k == "head":
            # A more horizontal underside between the chin and throat.
            r[-3:, :, 2] -= np.maximum(0, 34 - r[-3:, :, 2]) * 0.38
        if k == "hair":
            a = np.arange(24) * pi / 12
            # Tuck the hairline into the temples and nape.
            r[-1, :, 0] *= 0.9
            r[-1, :, 1] += 9 * (1 - np.cos(a)) + 2 * np.sin(3 * a)
            r[-1, :, 2] *= 0.92
        if k == "head":
            for ring in r:
                for v in ring:
                    x, y, d = v
                    if d > 0:
                        cheek = np.exp(-(((y - 113) / 8) ** 2))
                        brow = np.exp(-(((y - 94) / 4) ** 2))
                        socket = np.exp(-(((y - 101) / 4) ** 2))
                        v[2] += (3 + 2 * cheek + brow - socket) * sin(abs(x) * pi / 32)
                    if y > 120:
                        v[1] -= min(1, (y - 120) / 20) * max(0, 27 - d) * 0.34
                    v[0] *= face
        if k == "shirt":
            r[-1, :, 1] -= 15 * np.abs(np.sin(np.arange(24) * pi / 12)) ** 6


def fit_arm(rings, widths, depths):
    """Turnaround diameters normal to the upper arm and forearm axes."""
    s = np.sign(rings[0, 0, 0])
    a = np.arange(rings.shape[1]) * 2 * pi / rings.shape[1]
    for ring, width, depth in zip(rings, widths, depths):
        x, y, _ = ring.mean(axis=0)
        if width > 44 and y < 200:
            x -= s * 2
            y += 2
        offset = width * np.sin(a) / 2
        ring[:, 0] = x + 0.625 * offset
        ring[:, 1] = y - s * 0.781 * offset
        ring[:, 2] = depth * np.cos(a) / 2
