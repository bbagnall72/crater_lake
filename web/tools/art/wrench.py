"""
The wrench: its colours, the shape of its surface (normals), and where it is rough or smooth. Writes src/art/wrench*.webp.
From top to bottom: the front with its raised words, the back, and the edge. All three are cut from the reference picture;
the hollow in the handle and the words that stand up in it are found there too.
"""
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from axe import normals
from noise import blur, save, step, tile_noise

SOURCE = Path(__file__).parents[3] / 'docs/art_reference/01.wrench.jpeg'
WIDE = 1024
SIDE, EDGE = 248, 80  # rows for each side, and for the edge; src/objects/tools.ts knows these
VIEWS = [((114, 70, 1085, 305), SIDE), ((114, 323, 1085, 558), SIDE), ((115, 605, 1086, 673), EDGE)]
# The hollow in the handle on the front and the back, as corners on the cut-out piece from 0 to 1.
HOLLOWS = [[(0.302, 0.335), (0.32, 0.31), (0.895, 0.36), (0.898, 0.62), (0.885, 0.655), (0.32, 0.69), (0.302, 0.66)],
           [(0.302, 0.345), (0.32, 0.325), (0.88, 0.35), (0.895, 0.375), (0.898, 0.65), (0.32, 0.70), (0.302, 0.665)]]

# Where the words are, in pixels on the finished piece: left, top, right, bottom.
WORDS = [[(343, 104, 420, 141), (450, 104, 760, 142), (794, 100, 882, 150)], [(458, 108, 738, 146)]]


def side(picture, box, high, hollow, words_at, rng):
    piece = picture.crop(box).resize((WIDE, high), Image.LANCZOS)
    rgb = np.asarray(piece, np.float32)
    light = rgb.mean(-1) / 255
    paper = step(0.86, 0.93, light)
    light = np.where(light > 0.86, 0.45, light)  # the paper round it must not become a ridge
    wide = blur(light, 14)
    fine = light - blur(light, 3)
    grit = tile_noise(rng, high, WIDE, 60, 220)
    height = 5.5 * np.clip(fine, -0.12, 0.12) + 0.05 * grit
    words = np.zeros_like(light)
    if hollow:
        mask = Image.new('L', (WIDE * 2, high * 2), 0)
        ImageDraw.Draw(mask).polygon([(u * WIDE * 2, v * high * 2) for u, v in hollow], fill=255)
        mask = np.asarray(mask.resize((WIDE, high), Image.LANCZOS), np.float32) / 255
        deep = blur(mask, 2.5)
        inner = step(0.97, 1.0, blur(mask, 7))
        near = np.zeros_like(light)
        for left, top, right, bottom in words_at:
            near[top:bottom, left:right] = 1
        # The words are lighter than the hollow they stand in.
        words = blur(step(0.045, 0.10, blur(light, 0.8) - blur(light, 16)) * inner * near, 0.9)
        height = height * (1 - 0.6 * deep) - 3.2 * deep + 4.5 * words
    # Its own light and shadow are mostly taken out of the colours: the lamps of the game make them.
    even = rgb * np.clip(0.52 / np.maximum(0.6 * wide + 0.4 * 0.45, 0.2), 0.7, 1.7)[..., None]
    color = np.where(paper[..., None] > 0.5, (118, 114, 108), even * 1.12 + 10 + 26 * words[..., None])
    rough = np.clip(0.52 - 0.5 * (light - 0.42) + 0.03 * grit - 0.16 * words, 0.24, 0.85)
    return color, height, rough


def make(out):
    rng = np.random.default_rng(5)
    picture = Image.open(SOURCE).convert('RGB')
    parts = [side(picture, box, high, HOLLOWS[i] if i < 2 else None, WORDS[i] if i < 2 else [], rng) for i, (box, high) in enumerate(VIEWS)]
    save(out / 'wrench.webp', np.concatenate([p[0] for p in parts]), 88)
    save(out / 'wrench_bumps.webp', np.concatenate([normals(p[1], 0.5) for p in parts]), 92)
    rough = np.concatenate([p[2] for p in parts])
    save(out / 'wrench_surface.webp', np.stack([np.ones_like(rough), rough, np.full_like(rough, 0.85)], -1) * 255, 88)
