"""Two more original songs of the radio station of 1958: python3 tools/music/jukebox.py deep|lights out.wav
"Nineteen Hundred Feet Deep", a jukebox shuffle with a saxophone, and "Lights on the Rim", a slow guitar with a theremin.
Tunes, chords and instruments are all worked out here, so nobody else has rights in them."""
import sys
import numpy as np
from studio import RATE, bass, brush, filtered, finish, hz, piano

song, path = sys.argv[1:]
rng = np.random.default_rng(1943 if song == 'deep' else 606)
BEAT = 60 / (150 if song == 'deep' else 100)
BAR = 4 * BEAT
THIRD = BEAT / 3
FIFTHS = {'': (0, 4, 7, 9), '7': (0, 4, 7, 10), 'm': (0, 3, 7, 10)}
NOTES = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}


def chord(name):
    return NOTES[name[0]], FIFTHS[name[1:]]


def tuned(phase, count, fall):
    return sum(np.sin(k * phase) / k ** fall for k in range(1, count + 1))


def sax(note, long, hard=1.0):
    t = np.arange(int(long * RATE)) / RATE
    bend = -1.1 * np.exp(-t / 0.045) + 0.16 * np.clip((t - 0.22) / 0.3, 0, 1) * np.sin(2 * np.pi * 5.6 * t)
    phase = 2 * np.pi * np.cumsum(hz(note) * 2 ** (bend / 12)) / RATE
    growl = 1 + 0.22 * hard * np.sin(2 * np.pi * 31 * t)
    s = tuned(phase, int(4800 / hz(note)), 0.75) * growl + rng.normal(0, 0.25, len(t)) * np.exp(-t / 0.05)
    s = filtered(s, [(560, 200, 1), (1250, 330, 0.8), (2500, 500, 0.3)], 0.05)
    s *= np.minimum(1, t / 0.025) * np.minimum(1, (long - t) / 0.05) * (0.75 + 0.25 * np.exp(-t / 0.15))
    return s / (np.abs(s).max() + 1e-9)


def guitar(note, long, bright=0.5, shake=0.0):
    """A plucked string, picked near the bridge; `shake` is the amplifier's tremolo."""
    size = max(2, int(round(RATE / hz(note))))
    pick = rng.uniform(-1, 1, size)
    pick -= np.roll(pick, max(1, size // 7))
    for _ in range(int(3 - 2 * bright)):
        pick = (pick + np.roll(pick, 1)) / 2
    n = int(long * RATE)
    ring = np.zeros(n + size)
    ring[:size] = pick
    for i in range(size, n + size, size):  # one round of the string at a time
        before = ring[i - size:i]
        rubbed = 0.997 * (0.5 * before + 0.5 * np.roll(before, 1)) if bright < 1 else before
        ring[i:i + size] = rubbed[:len(ring[i:i + size])]
    t = np.arange(n) / RATE
    # The string on its own is a little flat, by the length of the rubbing: it is played that much faster.
    s = np.interp(t * hz(note) * (size + 0.5), np.arange(n + size), ring) * np.minimum(1, (long - t) / 0.04)
    s *= 1 - shake * (0.5 + 0.5 * np.sin(2 * np.pi * 6.1 * t))
    return s / (np.abs(s).max() + 1e-9)


def vibes(note, long):
    t = np.arange(int(long * RATE)) / RATE
    s = np.sin(2 * np.pi * hz(note) * t) * np.exp(-t * 1.1) + 0.28 * np.sin(2 * np.pi * hz(note) * 4 * t) * np.exp(-t * 5)
    return s * (0.75 + 0.25 * np.sin(2 * np.pi * 4.6 * t)) * np.minimum(1, t / 0.003) * np.minimum(1, (long - t) / 0.1)


def theremin(notes):
    """One tone that glides from note to note without ever letting go."""
    steps = np.concatenate([np.full(int(long * THIRD * RATE), float(note)) for note, long in notes])
    wide = np.hanning(int(0.16 * RATE))
    slid = np.convolve(np.pad(steps, len(wide), 'edge'), wide / wide.sum(), 'same')[len(wide):-len(wide)]
    t = np.arange(len(slid)) / RATE
    phase = 2 * np.pi * np.cumsum(hz(slid + 0.32 * np.sin(2 * np.pi * 6.2 * t))) / RATE
    return tuned(phase, 4, 2.1) * np.minimum(1, t / 0.4) * np.minimum(1, (t[-1] - t) / 0.6)


def drum(low, long):
    t = np.arange(int(long * RATE)) / RATE
    return np.sin(2 * np.pi * (low * t + 9 * (1 - np.exp(-t / 0.02)) * 0.1)) * np.exp(-t / (long * 0.3))


def clap():
    return sum(np.pad(brush(rng, 0.1, 1500), (int(late * RATE), int((0.03 - late) * RATE)))[:int(0.125 * RATE)] for late in (0, 0.009, 0.021))


def put(sound, at, loud, human=0.006):
    i = max(0, int((at + rng.normal(0, human)) * RATE))
    n = min(len(sound), len(out) - i)
    out[i:i + n] += sound[:n] * loud * (1 + rng.normal(0, 0.06))


def play(tune, at, instrument, loud, up=0):
    """Notes and lengths in thirds of a beat; 0 is a rest."""
    step = 0
    for note, long in tune:
        if note:
            put(instrument(note + up, long * THIRD * 0.95), at + step * THIRD, loud * (1.1 if step % 6 == 0 else 1))
        step += long


if song == 'deep':
    VERSE = ['C', 'C', 'F', 'F', 'C', 'A7', 'D7 G7', 'C']
    BRIDGE = ['E7', 'E7', 'A7', 'A7', 'D7', 'D7', 'G7', 'G7']
    FORM = ['C', 'A7', 'D7', 'G7'] + VERSE * 2 + BRIDGE + VERSE + ['D7 G7', 'C A7', 'D7 G7', 'C']
    LOW, NIGHT = 36, 0
    RIFF = [[(67, 2), (69, 1), (72, 3), (72, 2), (69, 1), (72, 3)], [(76, 2), (74, 1), (72, 3), (0, 6)],
            [(69, 2), (72, 1), (77, 3), (77, 2), (76, 1), (74, 3)], [(72, 6), (0, 6)],
            [(67, 2), (69, 1), (72, 3), (76, 3), (79, 3)], [(76, 2), (73, 1), (69, 3), (0, 3), (76, 3)],
            [(74, 2), (72, 1), (69, 3), (71, 2), (74, 1), (77, 3)], [(72, 6), (0, 6)]]
    AGAIN = RIFF[:4] + [[(79, 3), (79, 2), (76, 1), (79, 3), (81, 3)], [(79, 2), (76, 1), (73, 3), (0, 3), (76, 3)], RIFF[6], [(72, 5), (75, 1), (76, 3), (72, 3)]]
    MIDDLE = [[(76, 3), (80, 3), (83, 6)], [(83, 2), (80, 1), (76, 3), (0, 6)], [(76, 3), (79, 3), (81, 6)], [(81, 2), (79, 1), (76, 3), (0, 6)],
              [(74, 3), (78, 3), (81, 6)], [(81, 2), (78, 1), (74, 3), (0, 6)], [(79, 2), (77, 1), (74, 3), (71, 3), (74, 3)], [(79, 9), (0, 3)]]
    TUNE = [[(0, 12)]] * 4 + RIFF + AGAIN + MIDDLE + RIFF + [RIFF[6], [(76, 2), (74, 1), (72, 3), (76, 3), (73, 3)], RIFF[6], [(72, 2), (0, 1), (72, 9)]]
else:
    VERSE = ['Am', 'Am', 'F', 'F', 'Dm', 'E7', 'Am', 'E7']
    FORM = ['Am', 'F', 'Dm', 'E7'] + VERSE + ['F', 'G', 'C', 'Am', 'Dm', 'Am', 'B7', 'E7'] + VERSE[:7] + ['Dm', 'E7', 'Am', 'Am']
    LOW, NIGHT = 33, 1
    RIFF = [[(57, 3), (60, 3), (64, 6)], [(0, 3), (65, 3), (64, 3), (60, 3)], [(57, 3), (60, 3), (65, 6)], [(0, 3), (67, 3), (65, 3), (60, 3)],
            [(62, 3), (65, 3), (69, 6)], [(68, 3), (69, 3), (71, 3), (68, 3)], [(69, 9), (0, 3)], [(64, 6), (62, 3), (59, 3)]]
    TUNE = [[(0, 12)]] * 4 + RIFF + [[(0, 12)]] * 8 + RIFF[:7] + [[(62, 3), (65, 3), (69, 6)], [(68, 6), (64, 6)], [(57, 3), (60, 3), (64, 3), (69, 3)], [(57, 12)]]
    GLIDE = [(72, 9), (69, 3), (71, 9), (67, 3), (67, 3), (72, 3), (76, 6), (76, 6), (74, 3), (72, 3), (74, 9), (69, 3), (72, 9), (69, 3), (71, 6), (66, 6), (68, 12)]

out = np.zeros(int((len(FORM) * BAR + 3) * RATE))
for i, names in enumerate(FORM):
    at = i * BAR
    halves = [chord(n) for n in (names.split() * 2)[:2]]
    last = i == len(FORM) - 1
    root, shape = halves[0]
    voiced = lambda r, s: sorted((r + step - 57) % 12 + 57 for step in s)
    if last:
        for k, n in enumerate(voiced(root, shape) + [root + 72]):
            put(piano(n, 3) if not NIGHT else vibes(n, 3.5), at + (0.05 * k if NIGHT else BEAT), 0.16)
        put(bass(root + LOW - (12 if root > 7 else 0), 2.5), at + (0 if NIGHT else BEAT), 0.5)
        if not NIGHT:
            put(piano(root + 60, 0.2), at, 0.3)
            put(brush(rng, 0.9, 5200), at + BEAT, 0.3)
    elif NIGHT:
        r = root + LOW - 9 if root >= 9 else root + LOW + 3
        for beat, step, long in ((0, 0, 1.6), (2, 7, 0.9), (3, 0, 0.9)):
            put(bass(r + step, long * BEAT), at + beat * BEAT, 0.42)
        broken = voiced(root, shape)
        for beat, n in enumerate((broken[0], broken[1], broken[2], broken[3], broken[2] + 0, broken[1])):
            put(vibes(n + 12, 1.6), at + beat * 2 * THIRD, 0.075)
        for beat in range(4):
            put(brush(rng, 0.16, 4300), at + beat * BEAT, 0.12 if beat % 2 == 0 else 0.28)
            put(brush(rng, 0.05, 7000), at + (beat + 2 / 3) * BEAT, 0.06)
        put(drum(70, 0.35), at, 0.3)
        put(drum(95, 0.3), at + 2.667 * BEAT, 0.2)
        if i < 4 or 12 <= i < 20:  # low strings, once over the chord
            for k, n in enumerate(broken):
                put(guitar(n - 12, 1.8, 0.4, 0.5), at + k * 0.03, 0.12)
    else:
        for beat in range(4):
            r, s = halves[beat // 2]
            walk = (0, 4 if 4 in s else 3, 7, 9) if halves[0] == halves[1] else (0, s[1], 0, s[1])
            low = r + LOW - (12 if r > 7 else 0)
            put(bass(low + walk[beat] + (12 if i % 2 and beat == 2 and halves[0] == halves[1] else 0), BEAT * 0.9), at + beat * BEAT, 0.5)
            put(brush(rng, 0.07, 6800), at + beat * BEAT, 0.13)
            put(brush(rng, 0.05, 7600), at + (beat + 2 / 3) * BEAT, 0.1)
            if beat % 2:
                put(brush(rng, 0.2, 2400), at + beat * BEAT, 0.42)
                put(clap(), at + beat * BEAT, 0.2)
            else:
                put(drum(62, 0.22), at + beat * BEAT, 0.42)
            for n in voiced(r, s):  # the piano answers off the beat
                put(piano(n, BEAT * 0.3, 0.8), at + (beat + 2 / 3) * BEAT, 0.075)
        for n in voiced(root, shape)[1:]:  # and two more horns hold the chord behind the tune
            if i >= 12:
                put(sax(n, BEAT * 0.35, 0.2), at + 1.667 * BEAT, 0.05)
                put(sax(n, BEAT * 1.2, 0.2), at + 2.667 * BEAT, 0.045)
        empty = TUNE[i][-1][0] == 0
        if empty and (i > 3 or i % 2):  # a guitar fills in where the tune takes a breath
            r, s = halves[1]
            for k, step in enumerate((s[2], s[3], 12, s[2])):
                put(guitar((r + step - 64) % 12 + 64, 0.4, 0.9), at + (6 + (0, 2, 3, 5)[k]) * THIRD, 0.24)
    if NIGHT:
        play(TUNE[i], at, lambda n, long: guitar(n, min(3.0, long * 1.6), 0.8, 0.45), 0.85)
    else:
        play(TUNE[i], at, sax, 0.3)
if NIGHT:
    put(theremin(GLIDE), 12 * BAR, 0.17)
    put(theremin([(76, 12), (76, 6), (81, 18)]), (len(FORM) - 3) * BAR, 0.08)
    for late, loud in ((0.041, 0.3), (0.083, 0.24), (0.127, 0.2), (0.211, 0.14), (0.33, 0.09)):  # the spring in the amplifier
        k = int(late * RATE)
        out[k:] += out[:-k] * loud
finish(out, path, rng)
