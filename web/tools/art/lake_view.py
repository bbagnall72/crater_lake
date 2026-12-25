"""
The lake at the end of area 2, from docs/art_reference/02.crater lake overview.jpeg: turned to dusk, without its sky and its
boats, with lamps in the town. The island is cut out and lies below the rest, because it stands in front of the far shore.
src/areas/lake-road/lake.ts lays the picture over the lake and the land from the place where it was taken.
"""
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from noise import mix, save, step, tile_noise

PICTURE = Path(__file__).parents[3] / 'docs/art_reference/02.crater lake overview.jpeg'
TOP, END = 90, 640  # the rows that are used
ISLAND = (536, 180, 952, 304)  # left, top, right, bottom
SCALE = 2048 / 1344
# Where the water ends, from left to right. lake.ts has the same line.
SHORE = [(0, 262), (75, 281), (100, 263), (150, 247), (210, 228), (300, 211), (400, 192), (500, 188), (600, 183), (744, 184), (844, 188), (934, 194), (944, 260), (994, 266), (1054, 275), (1066, 300), (1090, 420), (1344, 440)]
OUTLINE = [(538, 264), (546, 240), (600, 222), (636, 196), (672, 187), (722, 187), (752, 201), (796, 213), (830, 218), (834, 230), (896, 229), (948, 240), (950, 264), (850, 272), (842, 284), (796, 290), (746, 300), (694, 298), (648, 296), (622, 280), (548, 271)]


def grow(mask, r):
    """Bigger by r dots, or smaller when r is negative."""
    image = Image.fromarray((mask * 255).astype(np.uint8))
    return np.asarray(image.filter((ImageFilter.MaxFilter if r > 0 else ImageFilter.MinFilter)(abs(r) * 2 + 1))) > 127


def without_specks(mask, least):
    """Only the parts of at least `least` dots."""
    import cv2
    count, which, stats, _ = cv2.connectedComponentsWithStats(mask.astype(np.uint8), connectivity=8)
    return (stats[:, cv2.CC_STAT_AREA] >= least)[which] & mask


def blur(a, r):
    if a.ndim == 2:
        return np.asarray(Image.fromarray(np.clip(a * 255, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)), np.float32) / 255
    return np.asarray(Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)), np.float32)


def make(out):
    a = np.asarray(Image.open(PICTURE).convert('RGB'), np.float32)
    h, w = a.shape[:2]
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    grey = a @ np.array([0.3, 0.59, 0.11], np.float32)
    shore = np.interp(np.arange(w), *zip(*SHORE))[None, :]

    # The sky: from the top down until something is darker than the sky just above it, or less blue.
    sky = np.zeros((h, w), bool)
    for column in range(w):
        base = a[60:80, column].mean(0)
        last = 80
        for row in range(80, 185):
            base = base * 0.93 + a[row, column] * 0.07
            if np.abs(a[row, column] - base).max() > 13 and grey[row, column] < base @ [0.3, 0.59, 0.11]:
                break
            last = row
        sky[:last, column] = True
    sky = grow(grow(sky, 2), -2)

    blue = (a[..., 2] - a[..., 0] > 26) & (a[..., 2] > a[..., 1] * 1.02)
    bluish = (a[..., 2] - a[..., 0] > 8) & (a[..., 2] > a[..., 1] * 0.92)
    blue |= bluish & (x > 1030) & (x < 1100) & (y > 292) & (y < 440)
    blue |= bluish & (y > 470) & (y < 612) & (x > 330) & (x < 1000)  # shallow water below us
    outline = Image.new('L', (w, h), 0)
    ImageDraw.Draw(outline).polygon(OUTLINE, fill=255)
    outline = np.asarray(outline) > 0
    island = without_specks(outline & ~blue, 500)
    island = ~without_specks(~island, 60)
    behind = (x > 928) & (x < 1046) & (y < 250) & (y > np.interp(x, [930, 994, 1046], [194, 206, 224])) & bluish  # the lake beyond the town
    under = y > shore - 1
    # Boats and their wakes go: they are small and lie in the water. So does everything else that small.
    water = under & ~without_specks(under & ~without_specks(blue & under, 300), 900) | behind
    water |= grow(outline, 5) & (y > shore) & (x < 948)
    water &= ~((x > 990) & (y < 284) & ~blue)  # the piers of the town stay

    # Dusk. The sun has gone down behind the cliffs on the left, and the last of it lies on the land on the right.
    side = np.clip(x / w, 0, 1)
    full = grey[..., None] * 0.45 + a * 0.55
    light = mix((0.33, 0.35, 0.50), (0.64, 0.47, 0.45), step(0.25, 0.95, side))
    land = 275 * (full / 255) ** 1.1 * light
    far = step(210, 140, y) * (y < shore)
    land = mix(land, mix((128, 100, 110), (108, 106, 132), side), far * 0.34)
    deep = np.clip((y - 183) / 230, 0, 1) ** 0.55
    glow = mix((232, 158, 118), (150, 128, 146), step(0.05, 0.62, side))
    lake = mix(glow * 0.86, mix((66, 72, 104), (48, 62, 96), side), deep)
    lake = lake * (1 + 0.012 * tile_noise(np.random.default_rng(5), 1024, 2048, 5, 60, 1)[:h, :w])[..., None]
    shade = np.exp(-np.clip(y - shore, 0, 99) / np.where(x > 940, 16, 5)) * ((y >= shore - 2) & ~behind)
    lake = lake * (1 - 0.5 * shade)[..., None]  # the land is mirrored along the shore
    wet = blur(water.astype(np.float32), 0.8)
    whole = mix(land, lake, wet)

    # Lamps: in the town, on its piers, and in a few houses on the shore, each with its light on the water.
    rng = np.random.default_rng(21)
    lamps = [(rng.uniform(985, 1165), 0, rng.uniform(0.5, 1.0)) for _ in range(74)]
    lamps = [(px, 232 + abs(rng.normal(0, 1)) * 13 + max(0, px - 1050) * 0.16, s) for px, _, s in lamps]
    lamps = [(px, py, s) for px, py, s in lamps if py > 262 - (px - 985) * 0.35]  # not on the lake
    lamps += [(990 + i * 11, 279 + i * 0.7 + rng.uniform(-3, 3), 0.7) for i in range(9)]
    lamps += [(1212, 311, 1.0), (1218, 316, 0.8), (1206, 319, 0.7), (1140, 292, 0.6), (228, 320, 0.4), (316, 494, 0.9), (322, 499, 0.7), (902, 524, 1.0), (912, 530, 0.8), (892, 533, 0.7), (850, 560, 0.7), (988, 508, 0.6), (745, 540, 0.6), (418, 512, 0.6), (490, 570, 0.6), (612, 178, 0.35), (700, 184, 0.5)]
    shine = np.zeros((h, w, 3), np.float32)
    for px, py, s in lamps:
        color = np.array([(255, 196, 110), (255, 214, 146), (255, 172, 88)][rng.integers(3)], np.float32)
        d = np.hypot(x - px, y - py)
        shine += color * (s * (1.8 * np.exp(-(d / 1.0) ** 2) + 0.2 * np.exp(-(d / 5) ** 1.3)))[..., None]
        if px > 960 and py > 236:
            edge = float(np.interp(px, *zip(*SHORE)))
            below = y - max(edge, py)
            streak = np.exp(-((x - px) / 1.5) ** 2) * (below > 0) * np.exp(-below / 17) * (0.8 + 0.2 * np.sin(y * 1.3 + px * 9))
            shine += color * (0.42 * s * streak * wet)[..., None]
    whole = whole + shine

    def big(picture, box, mode='RGB'):
        part = picture[box[1]:box[3], box[0]:box[2]]
        image = Image.fromarray(np.clip(part, 0, 255).astype(np.uint8), mode)
        return image.resize((round((box[2] - box[0]) * SCALE), round((box[3] - box[1]) * SCALE)), Image.LANCZOS)

    rows = round((END - TOP) * SCALE)
    sheet = Image.new('RGBA', (2048, rows + round((ISLAND[3] - ISLAND[1]) * SCALE) + 4), (0, 0, 0, 0))
    # The edge of the sky is drawn at the final size, so that it has no steps.
    edge = Image.fromarray((sky[TOP:END] * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.1)).resize((2048, rows), Image.BICUBIC)
    alpha = np.full((h, w), 255.0)
    # Under the edge of the sky the colour of the land goes on.
    for column in range(w):
        first = int(np.argmin(sky[:, column]))
        whole[:first + 2, column] = whole[min(h - 1, first + 3), column]
    view = big(np.dstack([whole, alpha]), (0, TOP, w, END), 'RGBA').filter(ImageFilter.UnsharpMask(1.2, 60, 2))
    view.putalpha(edge.point(lambda v: int(np.clip(255 - (v - 70) * 2.6, 0, 255))))
    sheet.paste(view, (0, 0))
    solid = island & grow(island, 1)
    spread = land.copy()
    inner = grow(solid, -2)
    weight = blur(inner.astype(np.float32), 3)[..., None]
    around = blur(land * inner[..., None], 3) / np.maximum(weight, 0.02)
    spread = np.where(inner[..., None], land, np.where(weight > 0.02, around, land.mean((0, 1)) * 0.6))
    sheet.paste(big(np.dstack([spread, blur(solid.astype(np.float32), 0.6) * 255]), ISLAND, 'RGBA'), (0, rows + 4))
    save(out / 'lake.webp', sheet, 88)
    return sheet
