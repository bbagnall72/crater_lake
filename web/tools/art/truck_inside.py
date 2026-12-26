"""
Brian's pictures of the seats, the console and the door panel of the truck, packed on one sheet. The models in
src/objects (truckSeats.ts, truckConsole.ts, doorPanel.ts) are shaped after them and carry them.
Writes src/art/truck_inside.webp and src/art/truck_inside.json, which says where each picture is.
"""
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

REFERENCE = Path(__file__).parents[3] / 'docs/art_reference'
OUT = Path(__file__).parents[2] / 'src/art'
SIZE = (2048, 1024)
DOOR, FRONT, BACK, CONSOLE = '00.truck door panel front driver.jpeg', '00.truck.front.seat.jpeg', '00.truck back seats.jpeg', '00.truck.center.console.jpeg'
# Name: picture, box on it (left, top, right, bottom), place on the sheet, scale.
VIEWS = {
    'door': (DOOR, (92, 106, 860, 670), (0, 0), 1),
    'bench': (BACK, (74, 104, 786, 598), (772, 0), 1),
    'bench_side': (BACK, (864, 98, 1262, 598), (772, 498), 1),
    'seat': (FRONT, (212, 68, 550, 688), (1488, 0), 1),
    'seat_side': (FRONT, (734, 68, 1168, 688), (1176, 498), 0.7),
    'console_top': (CONSOLE, (384, 100, 962, 356), (0, 568), 1),
    'console_side': (CONSOLE, (54, 454, 642, 688), (0, 828), 0.83),
    'console_back': (CONSOLE, (1026, 106, 1256, 352), (1488, 624), 1),
    'handle': (DOOR, (440, 266, 656, 322), (1488, 880), 1),
}


def smooth(n):
    """Fine grain, so that a painted-over place does not look empty."""
    return np.random.default_rng(3).normal(0, 1.6, n)[..., None]


def without(name, picture):
    """Takes away what moves on its own in the game."""
    a = np.asarray(picture).astype(float)
    if name == DOOR:  # the silver handle: what is above and below it runs on behind it
        top, bottom, left, right = 259, 331, 436, 662
        for y in range(top, bottom):
            t = np.clip((y - top) / (bottom - top) * 1.6 - 0.3, 0, 1)
            a[y, left:right] = a[top - 2, left:right] * (1 - t) + a[bottom + 2, left:right] * t
        a[top:bottom, left:right] += smooth((bottom - top, right - left))
    if name == CONSOLE:  # the gear lever, seen from above
        top, bottom, left, right = 238, 300, 520, 610
        a[top:bottom, left:right] = np.array([50, 51, 53]) + smooth((bottom - top, right - left))
        a[top:top + 2, left:right] = 30
    return Image.fromarray(a.clip(0, 255).astype(np.uint8))


def filled(picture):
    """The white paper round an object becomes more of its edge, so that no light seam shows on the model."""
    a = np.asarray(picture).astype(float)
    paper = ((a.min(axis=2) > (196 if a.shape[1] > 560 else 160)) & (np.ptp(a, axis=2) < 16)).astype(np.uint8) * 255
    h, w = paper.shape
    flood = Image.new('L', (w + 2, h + 2), 255)
    flood.paste(Image.fromarray(paper), (1, 1))
    ImageDraw.floodfill(flood, (0, 0), 128)
    known = np.asarray(flood)[1:-1, 1:-1] != 128
    for _ in range(4):  # the edge itself is mixed with the paper
        known = known & np.roll(known, 1, 0) & np.roll(known, -1, 0) & np.roll(known, 1, 1) & np.roll(known, -1, 1)
    average = np.median(a[known], axis=0)
    a[~known] = 0
    for _ in range(60):
        total, count = np.zeros_like(a), np.zeros((h, w))
        for axis, way in ((0, 1), (0, -1), (1, 1), (1, -1)):
            k = np.roll(known, way, axis)
            total += np.roll(a, way, axis) * k[..., None]
            count += k
        new = ~known & (count > 0)
        a[new] = total[new] / count[new][:, None]
        known = known | new
    a[~known] = average
    return a


def main():
    sheet = Image.new('RGB', SIZE, (40, 41, 44))
    cuts = {}
    for name, (file, box, (x, y), scale) in VIEWS.items():
        whole = Image.open(REFERENCE / file).convert('RGB')
        part = filled((whole if name == 'handle' else without(file, whole)).crop(box))
        # Lighter in the dark parts: in the cab there is far less light than in the studio.
        part = 255 * (part / 255) ** 0.86
        part = Image.fromarray(part.clip(0, 255).astype(np.uint8))
        size = (round(part.width * scale), round(part.height * scale))
        sheet.paste(part.resize(size, Image.LANCZOS), (x, y))
        # Where point (0, 0) of the whole picture would be on the sheet, and how large one of its points is there.
        cuts[name] = [round((x - box[0] * scale) / SIZE[0], 6), round((y - box[1] * scale) / SIZE[1], 6), round(scale / SIZE[0], 8), round(scale / SIZE[1], 8)]
    ImageDraw.Draw(sheet).rectangle((2000, 980, 2047, 1023), fill=(255, 255, 255))
    cuts['white'] = [2024 / SIZE[0], 1002 / SIZE[1], 0, 0]
    sheet.save(OUT / 'truck_inside.webp', quality=86, method=6)
    (OUT / 'truck_inside.json').write_text(json.dumps(cuts, indent=1) + '\n')


main()
