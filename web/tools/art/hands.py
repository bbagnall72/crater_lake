"""Skin for src/art/hand.glb: the colour of every spot follows from where it is on the hand."""
import json
import struct
from pathlib import Path

import numpy as np
from PIL import Image

from noise import mix, save, step, tile_noise

MODEL = Path(__file__).parents[2] / 'src/art/hand.glb'
FINGERS = ['thumb', 'index-finger', 'middle-finger', 'ring-finger', 'pinky-finger']
KINDS = {5121: 'u1', 5123: '<u2', 5125: '<u4', 5126: '<f4'}


def turned(q):
    x, y, z, w = q
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                     [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                     [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])


def load():
    data = MODEL.read_bytes()
    size = struct.unpack('<I', data[12:16])[0]
    model, binary = json.loads(data[20:20 + size]), data[28 + size:]

    def read(index):
        a = model['accessors'][index]
        view = model['bufferViews'][a['bufferView']]
        wide = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}[a['type']]
        start = view.get('byteOffset', 0) + a.get('byteOffset', 0)
        return np.frombuffer(binary, KINDS[a['componentType']], a['count'] * wide, start).reshape(-1, wide)

    part = model['meshes'][0]['primitives'][0]
    joints = {n['name']: (np.array(n['translation']), turned(n['rotation'])) for n in model['nodes'] if 'translation' in n}
    at = part['attributes']
    return [read(at[k]) for k in ('POSITION', 'NORMAL', 'TEXCOORD_0')] + [read(part['indices']).reshape(-1, 3), joints]


def unfold(size):
    """The place and direction on the hand that belongs to every pixel, and where there is any."""
    places, normals, uvs, faces, joints = load()
    out = np.zeros((size, size, 6), np.float32)
    known = np.zeros((size, size), bool)
    both = np.concatenate([places, normals], 1)
    for face in faces:
        a, b, c = uvs[face] * size
        low, high = np.floor(np.minimum(np.minimum(a, b), c)).astype(int) - 1, np.ceil(np.maximum(np.maximum(a, b), c)).astype(int) + 1
        low, high = np.maximum(low, 0), np.minimum(high, size)
        y, x = np.mgrid[low[1]:high[1], low[0]:high[0]] + 0.5
        area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if not area or not x.size:
            continue
        v = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / area
        w = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / area
        inside = (v >= -0.02) & (w >= -0.02) & (v + w <= 1.02)
        value = both[face[0]] * (1 - v - w)[..., None] + both[face[1]] * v[..., None] + both[face[2]] * w[..., None]
        out[low[1]:high[1], low[0]:high[0]][inside] = value[inside]
        known[low[1]:high[1], low[0]:high[0]] |= inside
    return out[..., :3], out[..., 3:], known, joints


def skin(size=512):
    rng = np.random.default_rng(7)
    place, normal, known, joints = unfold(size)
    back = joints['wrist'][1][:, 1]
    away = normal @ back  # 1 on the back of the hand, -1 in the palm
    c = np.full((size, size, 3), (205, 152, 124), np.float32)
    c = mix(c, (222, 164, 142), step(0.1, -0.5, away))
    c *= (1 + 0.03 * tile_noise(rng, size, size, 4, 6) + 0.014 * tile_noise(rng, size, size, 60, 60))[..., None]

    # Which finger every spot belongs to, and how far along it is.
    best = np.full((size, size), 9.0, np.float32)
    owner = np.zeros((size, size), int)
    for i, name in enumerate(FINGERS):
        chain = [joints[f'{name}-{j}'][0] for j in ('phalanx-proximal', 'phalanx-distal', 'tip')]
        for a, b in zip(chain, chain[1:]):
            t = np.clip(((place - a) @ (b - a)) / ((b - a) @ (b - a)), 0, 1)
            far = np.linalg.norm(place - a - t[..., None] * (b - a), axis=-1)
            owner = np.where(far < best, i, owner)
            best = np.minimum(best, far)

    def local(joint):
        at, turn = joints[joint]
        q = (place - at) @ turn
        return q[..., 0], q[..., 1], -q[..., 2]

    # Between the fingers it is redder and darker.
    for i, name in enumerate(FINGERS):
        mine = owner == i
        x, y, along = local(f'{name}-phalanx-proximal')
        facing = normal @ joints[f'{name}-phalanx-proximal'][1]
        side = np.abs(facing[..., 0])
        web = mine * step(0.35, 0.95, side) * step(0.035, 0.012, along) * step(-0.02, 0.0, along)
        c = mix(c, (150, 88, 72), web * (0.0 if i == 0 else 0.55))
        for joint, red, wide in (('phalanx-proximal', 0.22, 0.012), ('phalanx-intermediate', 0.3, 0.008), ('phalanx-distal', 0.2, 0.006)):
            if f'{name}-{joint}' not in joints:
                continue
            x, y, along = local(f'{name}-{joint}')
            facing = normal @ joints[f'{name}-{joint}'][1]
            top, under = step(0.2, 0.75, facing[..., 1]), step(-0.1, -0.5, facing[..., 1])
            near = np.exp(-(along / wide) ** 2) * mine
            c = mix(c, (196, 112, 94), near * top * red * 1.6)
            wobble = 0.0006 * np.sin(x * 900 + i)
            if joint != 'phalanx-proximal':
                for shift in (-0.0042, -0.0022, 0.0, 0.0021, 0.0044):
                    line = np.exp(-((along - shift * (1 + 14 * np.abs(x)) + wobble) / 0.0005) ** 2) * step(0.008, 0.004, np.abs(x))
                    c = mix(c, (138, 82, 66), line * mine * top * 0.42)
            for shift in (0.0, 0.0022):
                line = np.exp(-((along - shift + wobble) / 0.0006) ** 2)
                c = mix(c, (158, 92, 78), line * mine * under * (0.6 if shift == 0 else 0.3))
        # Redder toward the tip, then the nail.
        x, y, along = local(f'{name}-tip')
        facing = normal @ joints[f'{name}-tip'][1]
        c = mix(c, (218, 134, 114), mine * step(-0.02, 0.006, along) * 0.4)
        size_ = 1.25 if i == 0 else 0.85 if i == 4 else 1.0
        nx, ny = x / (0.0062 * size_), (along + 0.0005) / (0.0072 * size_)
        round_ = (np.abs(nx) ** 2.6 + np.abs(ny) ** 2.6) ** (1 / 2.6)
        up = mine * step(0.1, 0.3, facing[..., 1])
        c = mix(c, (142, 82, 68), np.exp(-((round_ - 1.03) / 0.09) ** 2) * up * 0.7)
        nail = step(1.02, 0.94, round_) * up
        pink = mix(np.full_like(c, (232, 176, 160)), (240, 206, 192), step(-0.45, -0.75, ny) * 0.8)
        pink = mix(pink, (238, 226, 210), step(0.62, 0.74, ny))
        pink = mix(pink, (255, 238, 230), np.exp(-((nx + 0.35) / 0.16) ** 2) * 0.45)
        c = mix(c, pink, nail)

    # Tendons and veins on the back, lines in the palm.
    x, y, along = local('middle-finger-metacarpal')
    top, under = step(0.3, 0.7, away), step(-0.25, -0.6, away)
    hand = step(0.066, 0.05, along)
    for a, b, amount in ((0.012, 0.25, 0.2), (-0.006, -0.12, 0.17), (-0.02, -0.3, 0.2)):
        vein = np.exp(-((x - a - b * (along - 0.03) - 0.003 * np.sin(along * 130 + a * 400)) / 0.0016) ** 2)
        c = mix(c, (134, 122, 122), vein * top * hand * amount)
    for path, amount in (
        (lambda p: 0.052 - 0.35 * np.abs(p - 0.03) ** 1.2, 0.45),
        (lambda p: 0.040 + 0.32 * p, 0.45),
    ):
        c = mix(c, (150, 86, 72), np.exp(-((along - path(x)) / 0.0008) ** 2) * under * step(0.036, 0.026, np.abs(x)) * amount)
    r = np.hypot(x - 0.034, along - 0.008)
    c = mix(c, (150, 86, 72), np.exp(-((r - 0.036) / 0.0008) ** 2) * under * 0.5)

    # The gaps between the pieces take the colour of their neighbours, so that no seams show.
    full = known.astype(np.float32)[..., None]
    c = c * full
    for _ in range(10):
        around = [(1, 0), (-1, 0), (0, 1), (0, -1)]
        near = sum(np.roll(full, w, (0, 1)) for w in around)
        spread = sum(np.roll(c, w, (0, 1)) for w in around) / np.maximum(near, 1)
        grow = (full == 0) & (near > 0)
        c = np.where(grow, spread, c)
        full = np.where(grow, 1, full)
    c = np.where(full == 0, (205, 152, 124), c)
    return Image.fromarray(np.clip(c, 0, 255).astype(np.uint8))


def make(out):
    save(out / 'hand.webp', skin(), 84)
