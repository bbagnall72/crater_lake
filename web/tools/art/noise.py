"""Noise and small helpers for the textures."""
import numpy as np
from PIL import Image, ImageFilter


def tile_noise(rng, height, width, low, high, stretch=1.0):
    """Noise that repeats without a seam. `low` and `high` are waves per tile; `stretch` above 1 draws it out sideways."""
    fy = np.fft.fftfreq(height)[:, None] * height
    fx = np.fft.rfftfreq(width)[None, :] * width * stretch
    f = np.hypot(fx, fy)
    keep = np.exp(-(np.clip(low - f, 0, None) / (low * 0.3 + 0.1)) ** 2) * np.exp(-(np.clip(f - high, 0, None) / (high * 0.3)) ** 2)
    spectrum = np.fft.rfft2(rng.standard_normal((height, width))) * keep / np.maximum(f, 1) ** 0.6
    out = np.fft.irfft2(spectrum, s=(height, width))
    return (out / out.std()).astype(np.float32)


class Field:
    """Noise over the whole world, the same at whatever scale it is looked at. About -2 to 2."""

    def __init__(self, rng, size, low, high, n=1024):
        self.data, self.size, self.n = tile_noise(rng, n, n, low, high), size, n

    def at(self, x, z):
        u, v = (x / self.size) % 1 * self.n, (z / self.size) % 1 * self.n
        i, j = np.floor(u).astype(int), np.floor(v).astype(int)
        a, b = u - i, v - j
        i, j, d, n = i % self.n, j % self.n, self.data, self.n
        i1, j1 = (i + 1) % n, (j + 1) % n
        return (d[j, i] * (1 - a) + d[j, i1] * a) * (1 - b) + (d[j1, i] * (1 - a) + d[j1, i1] * a) * b


def step(low, high, x):
    t = np.clip((x - low) / (high - low), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    return np.asarray(a, np.float32) * (1 - t[..., None]) + np.asarray(b, np.float32) * t[..., None]


def blur(a, radius):
    """Blurs an array of 0 to 1."""
    return np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(radius)), np.float32) / 255


def linear(c):
    c = np.asarray(c, np.float32) / 255
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055) * 255


def save(path, a, quality=86):
    image = a if isinstance(a, Image.Image) else Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
    image.save(path, quality=quality, method=6, exact=True)
    print(path, image.size, f'{path.stat().st_size // 1024} KB')
