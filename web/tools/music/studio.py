"""The band and the old transmitter of the 1958 radio station: what the songs in this folder share."""
import wave
import numpy as np

RATE = 24000
hz = lambda note: 440 * 2 ** ((note - 69) / 12)


def filtered(sound, bumps, floor=0.02):
    """Lets through what lies round the given frequencies: the mouth of a singer."""
    spectrum = np.fft.rfft(sound)
    f = np.fft.rfftfreq(len(sound), 1 / RATE)
    shape = floor + sum(a * np.exp(-0.5 * ((f - at) / wide) ** 2) for at, wide, a in bumps)
    return np.fft.irfft(spectrum * shape, len(sound))


def piano(note, long, hard=1.0):
    t = np.arange(int(long * RATE)) / RATE
    s = sum(np.sin(2 * np.pi * hz(note) * k * np.sqrt(1 + 0.0004 * k * k) * t) * np.exp(-t * (1.6 + 0.9 * k)) / k ** (1.5 - 0.3 * hard) for k in range(1, 9))
    return s * np.minimum(1, t / 0.004) * np.minimum(1, (long - t) / 0.03)


def bass(note, long):
    t = np.arange(int(long * RATE)) / RATE
    s = sum(np.sin(2 * np.pi * hz(note) * k * t) * np.exp(-t * (2 + k)) / k for k in range(1, 7))
    return s * np.minimum(1, t / 0.006) * np.minimum(1, (long - t) / 0.05)


def brush(rng, long, high):
    t = np.arange(int(long * RATE)) / RATE
    return filtered(rng.normal(0, 1, len(t)) * np.exp(-t / (long * 0.3)) * np.minimum(1, t / 0.008), [(high, high * 0.4, 1)], 0)


def finish(out, path, rng):
    """A little room, then the needle and the old transmitter."""
    for late, loud in ((0.031, 0.25), (0.057, 0.18), (0.089, 0.13), (0.137, 0.1), (0.19, 0.07)):
        k = int(late * RATE)
        out[k:] += out[:-k] * loud
    t = np.arange(len(out)) / RATE
    out = np.interp(t + 0.0011 * np.sin(2 * np.pi * 0.55 * t) + 0.00012 * np.sin(2 * np.pi * 6 * t), t, out)
    out = np.tanh(1.5 * out / np.percentile(np.abs(out), 99.5))
    spectrum = np.fft.rfft(out)
    f = np.fft.rfftfreq(len(out), 1 / RATE)
    out = np.fft.irfft(spectrum / (1 + (280 / np.maximum(f, 1)) ** 4) / (1 + (f / 3600) ** 6), len(out))
    clicks = np.where(rng.random(len(out)) < 5 / RATE, rng.normal(0, 0.22, len(out)), 0)
    out += np.convolve(clicks, np.exp(-np.arange(30) / 6), 'same') + rng.normal(0, 0.006, len(out))
    out *= 0.8 / np.abs(out).max()
    with wave.open(path, 'wb') as file:
        file.setnchannels(1); file.setsampwidth(2); file.setframerate(RATE)
        file.writeframes((out * 32767).astype('<i2').tobytes())
    print(f'{len(out) / RATE:.1f} s')
