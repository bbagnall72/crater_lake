"""From web run /opt/blend/bin/python tools/art/kept/shack/shack.py. Coordinates in metres from NW corner."""

import sys
import json
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from random import Random
from math import sin, cos, pi, atan, hypot
import bpy
from mathutils import Vector, Euler

area = Path("src/areas/roadside")
art = Path(__file__).resolve().parent
layout = json.loads((area / "layout.json").read_text())
rng = Random(915)
rand = rng.uniform
outside, inside, blockers = [], [], []
parts = outside
square = [(0, 0), (1, 0), (1, 1), (0, 1)]


def box(x, y, z, w, h, d, tint=1, rx=0, rz=0, warp=None):
    size = (w, h, d)
    rot = Euler((rx, 0, rz)).to_matrix()
    row, start = rng.randrange(16), rng.random()
    for n in range(3):
        a, b = (n + 1) % 3, (n + 2) % 3
        if size[a] < size[b]:
            a, b = b, a
        for side in (-1, 1):
            corners = square if (a - n) % 3 == (1 if side > 0 else 2) else square[::-1]
            points, uv = [], []
            for u, v in corners:
                p = Vector()
                p[a], p[b], p[n] = (u - 0.5) * size[a], (v - 0.5) * size[b], side * size[n] / 2
                if warp:
                    warp(p)
                points.append(rot @ p + Vector((x, y, z)))
                uv.append((start + u * size[a] / 3.8, (row + 0.14 + 0.81 * (1 - v)) / 16))
            parts.append((points, uv, corners, size[a], size[b], tint))


unity = Path(sys.argv[2]) if len(sys.argv) == 3 and sys.argv[1] == "--unity" else None

door = (3.12, 4.02, 0.3, 2.36)
front = (5.3, 6.15, 1.15, 2.25)
side = (2.15, 3.75, 1.1, 2.3)
way = (3.6, 4.6, 0.3, 2.35)
walls = [
    (False, 5.6, 1, [door, front]),
    (False, 0, -1, []),
    (True, 0, -1, [side]),
    (True, 7.2, 1, []),
    (True, 4.44, -1, [way]),
]


def wall(a, y, out, w, h, d, tint=1, lean=0):
    c = line + sign * out
    if vertical:
        box(c, y, a, d, h, w, tint, rx=-lean, rz=sign * 0.041 if lean else 0)
        if unity and line == 4.44:
            # Fit the partition inside the siding while preserving its bake charts.
            for points, *_ in parts[-6:]:
                for point in points:
                    point.z = min(5.48, max(0.12, point.z))
    else:
        box(a, y, c, w, h, d, tint, rx=-sign * 0.041 if lean else 0, rz=lean)


def spans(lo, hi):
    left = 0
    for l, r, b, t in holes:
        if hi > b and lo < t:
            yield left, l
            left = r
    yield left, 5.6 if vertical else 7.2


for vertical, line, sign, holes in walls:
    parts = inside if line == 4.44 else outside
    levels = sorted({-0.12, 2.76, *(y for hole in holes for y in hole[2:])})
    for lo, hi in zip(levels, levels[1:]):
        for l, r in spans(lo, hi):
            wall((l + r) / 2, (lo + hi) / 2, -0.06, r - l, hi - lo, 0.097, 0.24)
parts = inside
box(3.6, 0.077, 2.8, 7.19, 0.39, 5.59, 0.35)
box(3.6, 2.784, 2.8, 7.19, 0.036, 5.59, 0.4)
parts = outside
slope = 1.8 / 2.8
for s in (-1, 1):
    run = 3.1 if s < 0 else 2.94
    box(
        3.6,
        4.59 - run * slope / 2,
        2.8 + s * run / 2,
        7.9,
        0.087,
        (run + 0.02) * hypot(1, slope),
        rx=s * atan(slope),
    )
box(3.6, 2.478, 6.68, 7.56, 0.065, 2.24, rx=atan(0.32 / 2.18))
for x in (0.1, 2.433, 4.767, 7.1):
    box(x, 1.25, 7.4, 0.113, 1.97, 0.113)
box(3.6, 0.19, 6.55, 7.17, 0.08, 1.89)

# Each course stops at the jamb. The dark core behind the laps continues to the next course.
for vertical, line, sign, holes in walls:
    for inner in (False, True):
        parts = inside if inner or line == 4.44 else outside
        base = 0.3 if inner or line == 4.44 else 0.12
        rows = 19 if base == 0.3 else 16
        for i in range(rows):
            bottom = base + i * (2.76 - base) / rows
            top = base + (i + 1) * (2.76 - base) / rows
            cuts = sorted({bottom, top, *(y for hole in holes for y in hole[2:] if bottom < y < top)})
            for lo, hi in zip(cuts, cuts[1:]):
                for l, r in spans(lo, hi):
                    ends = [l, rand(max(l + 2, r - 4), min(r - 2, l + 4)), r] if r - l > 4 else [l, r]
                    for a, b in zip(ends, ends[1:]):
                        wall(
                            (a + b) / 2,
                            (lo + hi) / 2,
                            (-0.109 if inner else -0.011) + rand(-0.003, 0.003),
                            b - a - 0.004,
                            hi - lo - 0.003,
                            0.025,
                            rand(0.83, 1.08) if inner else rand(0.92, 1.0),
                            rand(-0.0016, 0.0016),
                        )
        for l, r, b, t in holes:
            width, mid = r - l, (l + r) / 2
            out = -0.14 if inner else 0.021
            for end in (l - 0.046, r + 0.046):
                wall(end, (b + t) / 2, out, 0.096, t - b + 0.12, 0.052, 0.85)
                wall(end - 0.028, (b + t) / 2, out + (-0.03 if inner else 0.03), 0.019, t - b + 0.04, 0.016, 1.1)
            wall(mid, t + 0.062, out, width + 0.27, 0.116, 0.06, 0.9)
            wall(mid, t + 0.122, out, width + 0.31, 0.022, 0.082, 1.15)
            if b > 0.31:
                wall(mid, b - 0.04, out, width + 0.31, 0.074, 0.16, 0.87)
                wall(mid, b - 0.102, out, width + 0.14, 0.055, 0.065, 0.69)
            if inner:
                for end in (l + 0.01, r - 0.01):
                    wall(end, (b + t) / 2, -0.06, 0.03, t - b, 0.136, 0.75)
                wall(mid, t - 0.01, -0.06, width, 0.032, 0.14, 0.74)
        for pos in ([0.16, 1.28, 2.02, 3.89, 5.43] if vertical else [0.16, 1.02, 2.84, 4.26, 5.08, 6.39, 7.04]):
            if inner and not any(l - 0.1 < pos < r + 0.1 for l, r, _, _ in holes):
                wall(pos, 1.525, -0.145, 0.075, 2.45, 0.065, 0.78)
    if vertical and line != 4.44:
        parts = outside
        for i in range(15):
            h = 2.76 + 0.12 * i + 0.06
            half = (4.56 - h) / slope

            def taper(p):
                p.z *= (half - p.y / slope) / half

            box(line - sign * 0.038, h, 2.8, 0.09, 0.121, 2 * half, rand(0.90, 1.0), warp=taper)
    if line != 4.44:
        parts = outside
        length = 5.6 if vertical else 7.2
        for end in (0.04, length - 0.04):
            wall(end, 1.41, 0.015, 0.128, 2.64, 0.035, 0.86)
        wall(length / 2, 0.047, 0.002, length + 0.04, 0.23, 0.057, 0.57)

parts = inside
for i in range(36):
    for y in (0.288, 2.764):
        box(3.6, y, 0.1 + (i + 0.5) * 0.15, 7.02, 0.03, 0.146, rand(0.69, 1.1))
for i in range(6):
    box(0.62 + i * 1.25, 2.69, 2.8, 0.092, 0.125, 5.4, 0.73)
box(5.725, 1.7, 5.487, 0.88, 1.14, 0.025, 0.08)
for i in range(6):
    box(5.72 + (i % 2) * 0.05, 1.18 + i * 0.205, 5.455, 1.15, 0.19, 0.027, 0.93, rz=(i % 3 - 1) * 0.017)

parts = outside
box(-0.006, 1.7, 2.95, 0.082, 1.2, 0.083)
box(-0.005, 1.75, 3.37, 0.05, 0.045, 0.75)
box(5.725, 1.72, 5.56, 0.85, 0.045, 0.04)
for s in (-1, 1):
    run = 3.1 if s < 0 else 2.94
    for x in [-0.323, 7.523] + [0.06 + i * 0.885 for i in range(9)]:
        box(
            x,
            4.47 - run * slope / 2,
            2.8 + s * run / 2,
            0.067,
            0.146,
            run * hypot(1, slope),
            0.85,
            s * atan(slope),
        )
for i in range(10):
    box(-0.1 + i * 7.4 / 9, 2.40, 6.68, 0.065, 0.12, 2.18, 0.76, atan(0.32 / 2.18))
box(3.6, 2.262, 7.4, 7.48, 0.145, 0.094, 0.8)
box(3.6, 0.185, 7.46, 7.2, 0.135, 0.06, 0.76)
for x in (0.1, 2.433, 4.767, 7.1):
    box(x, 0.09, 7.4, 0.245, 0.31, 0.215, 0.53)
box(2.193, 1.98, 7.4, 0.07, 0.75, 0.035, 0.82, rz=pi / 4)
box(3.57, 0.15, 7.66, 1.5, 0.04, 0.28)
for x in (2.92, 4.22):
    box(x, 0.05, 7.66, 0.065, 0.19, 0.26, 0.71)
for i in range(46):
    if i == 38:
        continue
    length = rand(1.88, 1.98)

    # Irregular end grain and corners chipped away at the nosing.
    def weather(p):
        if p.z > 0:
            p.z -= (0.034 if p.x < 0 else 0.009) * (1 if p.y > 0 else 0.28)
            if p.y > 0:
                p.y -= 0.006

    box(
        (i + 0.5) * 7.2 / 46,
        0.276 - 0.018 * sin(i * pi / 45) ** 2,
        5.6 + length / 2,
        0.149,
        0.043,
        length,
        rand(0.68, 1.12),
        warp=weather,
    )

# Galvanised sheets. Share a single light chart across the flutes of each sheet.
for start, high, run, fall, width in [
    (2.8, 4.65, -3.16, slope, 8),
    (2.8, 4.65, 2.99, slope, 8),
    (5.715, 2.663, 2.125, 0.32 / 2.18, 7.72),
]:
    for panel in range(10):
        tint = rand(0.83, 1.04)
        lift = rand(0.002, 0.025)
        for j in range(40):
            corners = square if run < 0 else square[::-1]
            pts, uv, light = [], [], []
            for u, v in corners:
                f = (j + u) / 40
                x = (panel + f) * width / 10
                y = high - abs(run) * fall * v + 0.009 * sin((j + u) * pi / 2) + lift * f * v
                pts.append(Vector((3.6 - width / 2 + x, y, start + run * v)))
                uv.append((10 + x / 8, (0.43 if start > 3 else 0.01) + v * (0.54 if start > 3 else 0.98)))
                light.append((v, f))
            parts.append((pts, uv, light, abs(run), width / 10, tint))
for x in (-0.18, 7.38):
    box(x, 2.439, 6.703, 0.062, 0.137, 2.23, 0.85, atan(0.32 / 2.18))
box(3.6, 2.312, 7.77, 7.62, 0.077, 0.044, 0.65)
box(3.6, 4.673, 2.8, 8.02, 0.047, 0.16, 0.98)

# Iron spikes on the casing and splintered ends at the foot of the west wall.
for vertical, line, sign, holes in walls[:3]:
    for l, r, b, t in holes:
        for a in (l - 0.024, r + 0.024):
            for y in (b + 0.06, (b + t) / 2, t - 0.05):
                wall(a, y, 0.049, 0.015, 0.015, 0.006, 0.095)
for i in range(12):

    def chip(p):
        if p.z > 0:
            p.z += 0.026 if p.y > 0 else -0.02

    box(
        -0.014,
        0.17 + i * 0.122,
        1.2 + rand(-0.23, 0.23),
        0.028,
        0.047,
        rand(0.27, 0.65),
        rand(0.52, 0.97),
        rx=rand(-0.04, 0.04),
        warp=chip,
    )

# Shadow casters only. The game supplies the corresponding furniture and movable door.
parts = blockers
box(3.6, -0.08, 2.8, 40, 0.14, 40)
box(3.57, 1.33, 5.55, 0.89, 2.06, 0.05)
for x, y, z, w, h, d in [
    (1.7, 1.03, 1.3, 1.1, 0.05, 0.7),
    (4.19, 0.7, 0.68, 0.42, 0.8, 1.05),
    (5.85, 0.63, 2.2, 0.9, 0.66, 0.6),
    (0.64, 0.55, 4.52, 0.88, 0.5, 1.85),
    (6.05, 1.1, 0.38, 1.5, 0.06, 0.45),
    (0.55, 0.56, 0.55, 0.55, 0.52, 0.36),
]:
    box(x, y, z, w, h, d)
for y in (1.2, 1.4, 1.72, 1.95, 2.2):
    box(-0.06, y, 2.51, 0.026, 0.15, 1)

from shack_bake import build

build(art, layout, outside, inside, blockers, unity)
