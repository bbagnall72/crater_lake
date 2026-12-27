"""Ribbed cotton above, creases in polyethylene below. Run from web/."""
import numpy as np
from PIL import Image

rng = np.random.default_rng(33)
y, x = np.mgrid[:256, :512]
phase = x + 1.5 * np.sin(y / 16 + x / 25)
loops = np.cos(phase * np.pi / 2 + abs(y % 6 - 3))
ribs = np.cos(phase * np.pi / 8)
cotton = 240 + 9 * loops + np.where(y < 89, 19, 5) * ribs + rng.normal(0, 6, x.shape)
plastic = np.full(x.shape, 193.)
for _ in range(230):
    u, v = rng.uniform(0, 512), rng.uniform(0, 256)
    angle = rng.normal(0, .34) + (np.pi / 2 if 130 < v < 211 else 0)
    along = (x-u)*np.cos(angle) + (y-v)*np.sin(angle)
    cross = (y-v)*np.cos(angle) - (x-u)*np.sin(angle) + .005*along**2
    ridge = cross / rng.uniform(.6, 3)
    plastic += 120 * ridge * np.exp(-ridge**2 - (along / rng.uniform(6, 34))**2)
Image.fromarray(np.clip(np.vstack((cotton, plastic)), 0, 255).astype('uint8')).save(
    'src/areas/campground/art/fabric.webp', quality=92)
