"""An original slow-dance song in the style of 1958, for the old radio station of area 2: python3 tools/music/doowop.py out.wav
Voices, piano, bass and brushes are all worked out here, so nobody else has rights in it."""
import sys
import wave
import numpy as np

RATE = 24000
BEAT = 60 / 74
rng = np.random.default_rng(58)
hz = lambda note: 440 * 2 ** ((note - 69) / 12)

# I - vi - IV - V, the chords of every slow dance of the time. Roots and three upper voices, as MIDI notes.
C, AM, F, G = (36, 60, 64, 67), (33, 57, 60, 64), (29, 57, 60, 65), (31, 55, 59, 65)
FM, E7 = (29, 56, 60, 65), (28, 56, 59, 62)
VERSE = [C, AM, F, G] * 2
BRIDGE = [F, FM, C, C, F, E7, G, G]
END = [C, AM, F, G, C, FM, C, C]
FORM = VERSE[:4] + VERSE + BRIDGE + VERSE + END
# The tune: for each bar notes and lengths in thirds of a beat; 0 is a rest.
A1 = [[(72, 6), (71, 2), (69, 4)], [(69, 5), (67, 1), (64, 6)], [(65, 3), (67, 3), (69, 3), (72, 3)], [(71, 8), (0, 4)],
      [(76, 5), (74, 1), (72, 6)], [(72, 3), (71, 3), (69, 6)], [(69, 3), (67, 3), (65, 3), (64, 3)], [(62, 7), (67, 5)]]
B1 = [[(69, 3), (72, 3), (77, 6)], [(77, 3), (75, 3), (72, 6)], [(76, 8), (74, 1), (72, 3)], [(67, 9), (0, 3)],
      [(69, 3), (72, 3), (77, 6)], [(76, 3), (74, 3), (71, 6)], [(74, 12)], [(79, 9), (0, 3)]]
E1 = [[(76, 5), (74, 1), (72, 6)], [(72, 3), (71, 3), (69, 6)], [(69, 3), (67, 3), (65, 3), (64, 3)], [(62, 7), (71, 5)],
      [(72, 12)], [(75, 6), (77, 6)], [(76, 12)], [(0, 12)]]
TUNE = [[(0, 12)]] * 4 + A1 + B1 + A1 + E1

BAR = 4 * BEAT
out = np.zeros(int((len(FORM) * BAR + 3) * RATE))


def put(sound, at, loud):
    i = max(0, int(at * RATE))
    n = min(len(sound), len(out) - i)
    out[i:i + n] += sound[:n] * loud


def filtered(sound, bumps, floor=0.02):
    """Lets through what lies round the given frequencies: the mouth of a singer."""
    spectrum = np.fft.rfft(sound)
    f = np.fft.rfftfreq(len(sound), 1 / RATE)
    shape = floor + sum(a * np.exp(-0.5 * ((f - at) / wide) ** 2) for at, wide, a in bumps)
    return np.fft.irfft(spectrum * shape, len(sound))


MOUTH = {'oo': [(330, 90, 1), (800, 120, 0.35), (2300, 250, 0.05)], 'ah': [(720, 130, 1), (1150, 160, 0.7), (2600, 300, 0.22)],
         'oh': [(480, 110, 1), (880, 130, 0.6), (2450, 280, 0.12)]}


def voice(note, long, mouth, singers=1, slide=0.0, shake=0.011):
    t = np.arange(int(long * RATE)) / RATE
    total = np.zeros(len(t))
    for _ in range(singers):
        drift = 1 + rng.normal(0, 0.0025) + shake * np.clip((t - 0.28) / 0.4, 0, 1) * np.sin(2 * np.pi * (5.3 + rng.normal(0, 0.3)) * t + rng.random() * 6)
        f = hz(note) * drift * 2 ** (-slide * np.exp(-t / 0.06) / 12)
        phase = 2 * np.pi * np.cumsum(f) / RATE
        total += sum(np.sin(k * phase + rng.random() * 6) / k ** 1.15 for k in range(1, int(4200 / hz(note)) + 1))
    total += rng.normal(0, 0.03 * singers, len(t))
    env = np.minimum(1, t / 0.07) * np.minimum(1, (long - t) / 0.1)
    s = filtered(total * env, MOUTH[mouth])
    return s / (np.abs(s).max() + 1e-9)


def piano(note, long, hard=1.0):
    t = np.arange(int(long * RATE)) / RATE
    s = sum(np.sin(2 * np.pi * hz(note) * k * np.sqrt(1 + 0.0004 * k * k) * t) * np.exp(-t * (1.6 + 0.9 * k)) / k ** (1.5 - 0.3 * hard) for k in range(1, 9))
    return s * np.minimum(1, t / 0.004) * np.minimum(1, (long - t) / 0.03)


def bass(note, long):
    t = np.arange(int(long * RATE)) / RATE
    s = sum(np.sin(2 * np.pi * hz(note) * k * t) * np.exp(-t * (2 + k)) / k for k in range(1, 7))
    return s * np.minimum(1, t / 0.006) * np.minimum(1, (long - t) / 0.05)


def brush(long, high):
    t = np.arange(int(long * RATE)) / RATE
    return filtered(rng.normal(0, 1, len(t)) * np.exp(-t / (long * 0.3)) * np.minimum(1, t / 0.008), [(high, high * 0.4, 1)], 0)


for i, (root, *chord) in enumerate(FORM):
    at = i * BAR
    last = i == len(FORM) - 1
    sung = i >= 4
    if last:
        for n in (root + 12, *chord, 72, 76):
            put(piano(n, 3.5), at + 0.03 * (n % 5), 0.12)
        for n in chord:
            put(voice(n + 12, 3.2, 'oo', 3), at, 0.1)
        continue
    third = BEAT / 3
    for beat in range(4):  # piano in triplets, high up, leaning on the beat
        for k in range(3):
            for n in chord:
                put(piano(n + 12, third * 1.15, 0.6), at + (beat * 3 + k) * third + rng.normal(0, 0.004), 0.075 if k == 0 else 0.05)
        put(brush(0.09, 6500), at + beat * BEAT, 0.12)
        put(brush(0.06, 7500), at + (beat + 2 / 3) * BEAT, 0.07)
    for beat in (1, 3):
        put(brush(0.24, 2600), at + beat * BEAT, 0.42)
    for beat, step, long in ((0, 0, 1.5), (1.667, 7, 0.33), (2, 12 if i % 2 else 7, 1.4), (3.667, 0, 0.33)):
        put(bass(root + step, long * BEAT), at + beat * BEAT, 0.42)
    # The group behind the singer: "ooh" in long notes, "sha-doo" on the last beats, "bom" from the deepest one.
    for n in chord:
        put(voice(n + (12 if n < 58 else 0), 2.6 * BEAT, 'oo' if sung else 'ah', 2), at, 0.085 if sung else 0.13)
        put(voice(n + (12 if n < 58 else 0), 0.3 * BEAT, 'ah', 2), at + 2.667 * BEAT, 0.1)
        put(voice(n + (12 if n < 58 else 0), 0.85 * BEAT, 'oo', 2), at + 3 * BEAT, 0.1)
    if not sung or (i - 4) % 8 > 5:
        for beat, step in ((0, 12), (1, 12), (1.667, 16 if (root, *chord) in (C, F, G) else 15), (2, 19), (3, 12)):
            put(voice(root + step, 0.5 * BEAT, 'oh', 1, 2), at + beat * BEAT, 0.2)
    step = 0
    for n, long in TUNE[i]:
        if n:
            put(voice(n, long * third * 0.98, 'ah' if long > 4 else 'oh', 1, 1.2, 0.014), at + step * third + 0.015, 0.34)
        step += long

# A little room, then the needle and the old transmitter.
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
with wave.open(sys.argv[1], 'wb') as file:
    file.setnchannels(1); file.setsampwidth(2); file.setframerate(RATE)
    file.writeframes((out * 32767).astype('<i2').tobytes())
print(f'{len(out) / RATE:.1f} s')
