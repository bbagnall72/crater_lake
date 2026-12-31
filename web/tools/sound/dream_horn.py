"""The mammoth's note in the dream: three CC0 recordings from Freesound, tuned to G and held, in a huge space.
Usage: python3 dream_horn.py <folder with the previews 345830, 479310, 679472, 886007> <out.mp3>"""
import subprocess, sys
import numpy as np

RATE, LONG, HELD = 44100, 11.0, 7.4
folder, out = sys.argv[1:]
rng = np.random.default_rng(7)

def read(name):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{folder}/{name}-hq.mp3', '-ac', '1', '-ar', str(RATE), '-f', 'f32le', '-'], capture_output=True).stdout
    return np.frombuffer(raw, '<f4').astype(float)

def held(a, start, steady, end, ratio, seconds):
    """Plays a[start:] at another pitch, and repeats the steady part with soft joins until the note is long enough."""
    at = lambda s, e: np.interp(np.arange(int((e - s) * RATE / ratio)) * ratio + s * RATE, np.arange(len(a)), a)
    note, loop, join = at(start, end), at(steady, end), int(0.45 * RATE)
    fade = np.sqrt(np.linspace(0, 1, join))
    while len(note) < seconds * RATE:
        part = loop[int(rng.uniform(0, 0.12) * len(loop)):].copy()
        part[:join] = part[:join] * fade + note[-join:] * fade[::-1]
        note = np.concatenate([note[:-join], part])
    return note[:int(seconds * RATE)] / np.sqrt(np.mean(note ** 2))

G = 98.0
layers = [
    (held(read('679472_4819210'), 11.3, 12.0, 18.2, G / 98, HELD), 1.0, 0.0),      # low war horn
    (held(read('886007_16860678'), 0.45, 1.0, 3.8, 2 * G / 203, HELD), 0.85, 0.02),  # battle horn, an octave above
    (held(read('345830_4519159'), 5.6, 5.9, 7.2, 2 * G / 195, HELD - 0.1), 0.8, 0.10),  # choir of horns
    (held(read('479310_9802687'), 1.5, 2.2, 3.7, 4 * G / 496.5, HELD - 0.05), 0.75, 0.0),  # shofar, two octaves above
]
dry = np.zeros(int(LONG * RATE))
for note, loud, late in layers:
    i = int(late * RATE)
    dry[i:i + len(note)] += note * loud
t = np.arange(len(dry)) / RATE
swell = np.clip(t / 0.05, 0, 1) * (0.72 + 0.28 * np.clip(t / 2.2, 0, 1)) * np.clip((HELD - t) / 0.35, 0, 1)
dry *= swell
sides = []
for side in range(2):
    # The walls of a crater: dense and dark, five seconds long.
    s = np.arange(int(5 * RATE)) / RATE
    tail = rng.standard_normal(len(s)) * np.exp(-s * 1.35)
    spectrum = np.fft.rfft(tail)
    q = np.fft.rfftfreq(len(tail), 1 / RATE)
    tail = np.fft.irfft(spectrum * (q > 90) / (1 + (q / 2600) ** 2), len(tail))
    tail[:int(0.03 * RATE)] = 0
    tail /= np.sqrt(np.sum(tail ** 2))
    n = 2 ** int(np.ceil(np.log2(len(dry) + len(tail))))
    sides.append(dry + 0.62 * np.fft.irfft(np.fft.rfft(dry, n) * np.fft.rfft(tail, n), n)[:len(dry)])
both = np.stack(sides, 1)
both = np.tanh(both / np.sqrt(np.mean(both[RATE:6 * RATE] ** 2)) * 0.5)
both *= (np.clip((LONG - t) / 1.2, 0, 1) * 0.97 / np.abs(both).max())[:, None]
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(RATE), '-ac', '2', '-i', '-', '-b:a', '128k', out], input=both.astype('<f4').tobytes(), check=True)
