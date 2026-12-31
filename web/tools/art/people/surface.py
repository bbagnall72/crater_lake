"""Register the profile at the ear, then blend toward the front and nape."""

import numpy as np


def portrait(kind, x, y, d, a, sample, centres):
    f, side, back = centres
    # Ear canal, tragus to nose, and vertical registration in each turnaround.
    ear, reach, scale, shift = {
        288: (-9, 55, 0.93, 15),
        287: (-8, 51, 0.99, 1),
        289: (-7, 53, 1, 24),
        293: (-3, 51, 1, 0),
        236: (0, 48, 0.93, 50),
    }[f]
    v = y * scale + shift
    if f == 288:
        v += 3 * np.minimum(1, (x / 12) ** 2) * np.exp(-(((v - 136) / 7) ** 2))
    if f == 236:
        v = np.maximum(v, 140)
    profile = sample(side + ear + d * np.where(d > 0, reach / 49, 0.83), v)
    if kind == "hair":
        # Follow the direction of the locks in the side and rear views.
        offset = 24 if f == 289 else 0
        front = sample(f + 0.8 * x, offset + 57 + 0.36 * (y - 51))
        rear = sample(back - 0.82 * x, offset + 60 + 0.74 * (y - 51))
        rgb = np.where((np.cos(a) > 0)[..., None], front, rear)
        strand = sample(side + 0.76 * d, offset + 58 + 0.63 * (y - 51))
        return rgb + (strand - rgb) * np.sin(a)[..., None] ** 2
    if kind == "ear":
        return profile
    facing = np.cos(a)
    front = sample(f + x * 0.96, v)
    rear = sample(back - x * 0.92, v)
    rgb = np.where((facing > 0)[..., None], front, rear)
    weight = np.clip((0.79 - abs(facing)) / 0.39, 0, 1)
    weight = weight * weight * (3 - 2 * weight)
    return rgb + (profile - rgb) * weight[..., None]


def cloth(kind, x, y, d, a, t, sample, centres):
    f, side, back = centres

    def fold(u, width):
        return width - abs(u % (2 * width) - width)

    def plaid(across, height, depth):
        return sample(
            back + fold(across + 48, 96) - 48,
            225 + 0.76 * (height - 180) + np.clip((222 - height) / 46, 0, 1) * (abs(depth) - 31) * 0.51,
        )

    if kind == "sleeve":
        if f == 288:
            # Bare arms. Vary the light around the limb, soften the elbow.
            light = 0.94 + 0.06 * np.cos(a) - 0.04 * np.exp(-(((t - 0.5) / 0.05) ** 2))
            return light[..., None] * [220, 169, 144]
        if f == 236:
            # Bias-cut plaid on the fisherman's sleeve.
            u = fold(32 * a / np.pi, 16) - 8
            length = 20 + fold(t * 158, 92)
            return sample(311 + 0.74 * length + u, 232 + length - 0.74 * u)
        if f == 293:
            # Register both panels in the same coordinates over the cap.
            cap = plaid(abs(x), np.maximum(y, 144 + 0.46 * abs(x)), d)
            arm = sample(back + fold(66 * a / np.pi, 66) - 33, 202 + t * 165)
            return cap + (arm - cap) * np.clip((t - 0.12) / 0.15, 0, 1)[..., None]
    if kind == "shirt":
        if f == 288:
            # Continue checks over the yoke and around the side, avoiding
            # the hand covering the hip in profile.
            u = np.arctan2(np.sin(a), abs(np.cos(a)))
            top = np.clip((213 - y) / 39, 0, 1)
            across = fold(63 * u * (1 - top) + x * top + 50, 100) - 50
            along = 217 + 0.84 * (y - 204) + top * (abs(d) - 35) * 0.54
            return sample(back - across, along)
        if f in (293, 287, 289, 236):
            # Front fastenings and lapels stay in the centre panel.
            if f == 236:
                # Canvas clear of the diagonal strap.
                return sample(back - 47 + fold(52 * a, 22), 254 + fold(y - 153 + 0.5 * abs(d), 62))
            if f == 293:
                top = np.clip((222 - y) / 46, 0, 1)
                across = 68 * np.arctan2(np.sin(a), abs(np.cos(a)))
                return plaid(abs(across) * (1 - top) + abs(x) * top, np.maximum(y, 143 + 0.56 * abs(x)), d)
            u = fold(40 * a, 23)
            return sample(back + 24 + u, 200 + fold(y - 190 + 0.38 * abs(d), 88))
    return None
