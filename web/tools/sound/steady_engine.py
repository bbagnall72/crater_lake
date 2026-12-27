"""Makes engine loops that hold one speed out of a recording in which the engine speeds up and slows down.

python3 tools/sound/steady_engine.py <in> <out> <from seconds> <to seconds> <lowest Hz> <highest Hz> [seconds]

The beat of the engine is followed between the two frequencies and evened out, and so is the loudness. Then short pieces of it
are laid over each other, each where it fits the one before best, until it is long enough. Needs numpy, scipy and ffmpeg.
"""
import subprocess
import sys

import numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.signal import butter, sosfiltfilt

SR = 44100


def load(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).astype(float)


def beat(x, low, high, step=0.05, wide=0.3):
    """The frequency of the engine at every `step` seconds."""
    n = int(wide * SR)
    y = np.pad(sosfiltfilt(butter(3, [low * 0.7, high * 3], 'band', fs=SR, output='sos'), x), n // 2, mode='reflect')
    found = []
    for i in range(0, len(x), int(step * SR)):
        spectrum = abs(np.fft.rfft(y[i:i + n] * np.hanning(n), 4 * n)) ** 2
        together = np.fft.irfft(spectrum)
        a, b = int(SR / high), int(SR / low)
        found.append(SR / (a + np.argmax(together[a:b])))
    return gaussian_filter1d(np.array(found), 2, mode='nearest')


def even(x, low, high):
    hz = np.interp(np.arange(len(x)), np.arange(len(beat(x, low, high))) * 0.05 * SR, beat(x, low, high))
    middle = np.median(hz)
    turns = np.cumsum(hz / middle)
    x = np.interp(np.arange(turns[0], turns[-1]), turns, x)
    loud = np.sqrt(gaussian_filter1d(x ** 2, 0.12 * SR, mode='nearest'))
    return x * np.median(loud) / loud, middle


def longer(x, seconds, seed=4):
    piece, over, search = int(0.8 * SR), int(0.16 * SR), int(0.045 * SR)
    dice = np.random.default_rng(seed)
    fade = np.sin(np.linspace(0, np.pi / 2, over)) ** 2
    out = x[:piece].copy()
    while len(out) < seconds * SR:
        start = dice.integers(0, len(x) - piece - search)
        tail = out[-over:]
        fits = [np.dot(tail, x[start + k:start + k + over]) for k in range(0, search, 4)]
        start += 4 * int(np.argmax(fits))
        out[-over:] = tail * (1 - fade) + x[start:start + over] * fade
        out = np.concatenate([out, x[start + over:start + piece]])
    return out


if __name__ == '__main__':
    source, target, begin, end, low, high, *rest = sys.argv[1:]
    x, middle = even(load(source)[int(float(begin) * SR):int(float(end) * SR)], float(low), float(high))
    x = longer(x, float(rest[0]) if rest else 9)
    x *= 0.13 / np.sqrt(np.mean(x ** 2))
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-b:a', '96k', target], input=np.clip(x, -1, 1).astype(np.float32).tobytes(), check=True)
    print(f'{target}: {middle:.1f} Hz')
