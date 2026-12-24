"""
The axe: its colours, the shape of its surface (normals), and where it is rough, smooth or bare metal. Writes src/art/axe*.webp.
On the left the handle, unrolled: all round it from left to right, and from the head down to the knob. On the right the two
sides of the head, one above the other, with the cutting edge at the bottom.
"""
import numpy as np
from noise import mix, save, step, tile_noise

HIGH, HANDLE, HEAD = 1024, 192, 320


def normals(height, strength):
    dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * strength
    dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * strength
    n = np.stack([-dx, -dy, np.ones_like(height)], -1)
    return (n / np.linalg.norm(n, axis=-1, keepdims=True) * 0.5 + 0.5) * 255


def handle(rng):
    grain = tile_noise(rng, HANDLE, HIGH, 2, 60, 22).T
    fine = tile_noise(rng, HANDLE, HIGH, 20, 90, 40).T
    blotch = tile_noise(rng, HIGH, HANDLE, 1, 5)
    along = np.linspace(0, 1, HIGH)[:, None]
    # Dark lines run along it, and a few of them have opened into cracks.
    crack = step(1.55, 2.3, grain)
    height = 0.45 * grain + 0.3 * fine - 2.6 * crack
    color = mix((190, 140, 86), (120, 78, 42), step(-0.8, 1.8, grain + 0.35 * fine))
    color = mix(color, (142, 112, 84), 0.5 * step(0.2, 1.6, blotch))  # grey with age
    color = mix(color, (44, 28, 18), crack * 0.85)
    color = mix(color, (62, 40, 26), 0.75 * step(0.2, 0.05, along + 0.03 * blotch))  # oil and rust near the head
    worn = step(0.62, 0.8, along + 0.04 * blotch)  # polished by hands
    color = mix(color, (150, 100, 58), 0.4 * worn)
    rough = np.clip(0.82 - 0.36 * worn + 0.1 * fine * (1 - worn) + 0.2 * crack, 0.3, 1)
    return color, height * (1 - 0.35 * worn), rough, np.zeros_like(rough)


def head(rng, high):
    cloud = tile_noise(rng, high, HEAD, 1, 9)
    spots = tile_noise(rng, high, HEAD, 8, 50)
    grit = tile_noise(rng, high, HEAD, 40, 140)
    scratch = tile_noise(rng, high, HEAD, 6, 90, 14)
    down = np.linspace(0, 1, high)[:, None]
    # The edge has been ground bright, and the top is bright from hammering. Between them it is rust, with bare patches.
    bare = np.maximum(step(0.70, 0.76, down + 0.02 * cloud + 0.006 * spots), step(0.075, 0.03, down + 0.012 * cloud))
    bare = np.maximum(bare, 0.75 * step(1.0, 1.5, cloud + 0.35 * spots))
    pits = step(0.7, 1.9, spots)
    rust = mix((70, 46, 36), (134, 68, 30), step(-0.6, 1.4, cloud * 0.6 + spots * 0.7))
    rust = mix(rust, (40, 30, 28), step(0.6, 1.8, -cloud + 0.4 * grit))
    steel = np.array([196, 199, 203], np.float32) * (1 + 0.05 * scratch + 0.02 * grit)[..., None]
    color = mix(rust, steel, bare)
    color = mix(color, (84, 50, 34), bare * pits * 0.5)
    height = (1 - bare) * (0.9 * spots + 0.6 * grit) + bare * (0.16 * scratch - 0.8 * pits)
    rough = np.clip((1 - bare) * (0.92 + 0.05 * grit) + bare * (0.2 + 0.05 * scratch + 0.4 * pits), 0.08, 1)
    metal = np.clip(bare * (1 - 0.7 * pits) + 0.12, 0, 1)
    return color, height, rough, metal


def make(out):
    rng = np.random.default_rng(12)
    half = HIGH // 2
    parts = [handle(rng), *(head(rng, half) for _ in range(2))]
    def lay(i):
        return np.concatenate([parts[0][i], np.concatenate([parts[1][i], parts[2][i]])], 1)
    save(out / 'axe.webp', lay(0), 88)
    bumps = np.concatenate([normals(parts[0][1], 0.42), np.concatenate([normals(p[1], 0.3) for p in parts[1:]])], 1)
    save(out / 'axe_bumps.webp', bumps, 90)
    save(out / 'axe_surface.webp', np.stack([np.full((HIGH, HANDLE + HEAD), 1.0), lay(2), lay(3)], -1) * 255, 88)
