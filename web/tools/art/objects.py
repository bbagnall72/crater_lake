"""
Brian's pictures of the small objects, cut out and packed on one sheet, with the outlines that the models are made from.
Writes src/art/objects.webp and src/art/objects.json.
"""
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

from noise import save, tile_noise

REFERENCE = Path(__file__).parents[3] / 'docs/art_reference'
SIZE = (2048, 1792)
# Name: picture, box on it (left, top, right, bottom), width on the sheet, how different from the paper an object is, and
# whether the box is to be drawn in to the edges of the object.
VIEWS = {
    'engine_side': ('00.V8 Engine Orthographic Sheet.png', (697, 608, 1263, 1127), 330, 120),
    'engine_front': ('00.V8 Engine Orthographic Sheet.png', (71, 10, 580, 530), 220, 120),
    'toolbox_front': ('00.toolbox.png', (48, 62, 823, 464), 300, 130),
    'toolbox_side': ('00.toolbox.png', (987, 62, 1406, 469), 176, 130),
    'toolbox_top': ('00.toolbox.png', (868, 594, 1507, 950), 264, 130),
    'generator_top': ('01.Generator.jpeg', (541, 39, 803, 237), 262, 0),
    'generator_front': ('01.Generator.jpeg', (541, 276, 803, 475), 262, 0),
    'generator_side': ('01.Generator.jpeg', (541, 515, 803, 714), 262, 0),
    'frame_front': ('01.Picnic Frame.png', (21, 85, 870, 716), 400, 0),
    'frame_back': ('01.Picnic Frame.png', (1068, 89, 1901, 716), 200, 0),
    'vise_top': ('01.bench vice.jpeg', (489, 44, 854, 233), 300, 110),
    'vise_front': ('01.bench vice.jpeg', (588, 281, 756, 474), 150, 110),
    'vise_side': ('01.bench vice.jpeg', (489, 526, 854, 705), 300, 110),
    'crowbar_side': ('01.crowbar.jpeg', (114, 131, 1081, 317), 484, 120),
    'crowbar_top': ('01.crowbar.jpeg', (113, 489, 1084, 567), 400, 120),
    'flashlight': ('01.flashlight.jpeg', (699, 309, 1069, 448), 320, 110),
    'flashlight_lens': ('01.flashlight.jpeg', (85, 309, 229, 451), 112, 110),
    'flashlight_cap': ('01.flashlight.jpeg', (1115, 308, 1259, 451), 96, 110),
    'gas_top': ('01.gas can.jpeg', (541, 39, 803, 267), 200, 110),
    'gas_front': ('01.gas can.jpeg', (540, 282, 804, 475), 264, 110),
    'gas_side': ('01.gas can.jpeg', (547, 515, 767, 714), 180, 110),
    'bulb': ('01.light bulb.jpeg', (461, 78, 643, 617), 130, 110),
    'oil': ('01.oil can.jpeg', (547, 237, 897, 452), 280, 110),
    'plug': ('01.spark plug.jpeg', (442, 79, 588, 648), 100, 60),
    'hose': ('01.wall hose coil.jpeg', (570, 222, 780, 459), 200, 0),
    'wrench': ('01.wrench.jpeg', (114, 70, 1085, 305), 484, 110),
    'wrench_edge': ('01.wrench.jpeg', (115, 605, 1086, 673), 400, 110),
    'phone_dim': ('00.mobile phone.jpeg', (98, 133, 330, 608), 150, 60, True),
    'phone_lit': ('00.mobile phone.jpeg', (838, 133, 1070, 608), 190, 60, True),
    'phone_back': ('00.mobile phone.jpeg', (367, 133, 600, 608), 130, 60, True),
    'lock': ('00.truck key and slot.jpeg', (498, 62, 679, 242), 110, 60, True),
    'key_side': ('00.truck key and slot.jpeg', (786, 287, 1100, 468), 220, 60, True),
    'key_top': ('00.truck key and slot.jpeg', (786, 105, 1104, 203), 160, 60, True),
    'battery_top': ('00.truck.battery.jpeg', (502, 51, 842, 233), 250, 110, True),
    'battery_front': ('00.truck.battery.jpeg', (502, 264, 842, 495), 230, 110, True),
    'battery_side': ('00.truck.battery.jpeg', (932, 264, 1116, 495), 110, 110, True),
    'handle_top': ('00.truck.hood.handle.jpeg', (380, 58, 963, 231), 240, 110, True),
    'handle_side': ('00.truck.hood.handle.jpeg', (381, 275, 963, 506), 280, 110, True),
    'washer_front': ('00.truck.washer.reservoir.jpeg', (329, 324, 721, 674), 230, 40, True),
    'washer_side': ('00.truck.washer.reservoir.jpeg', (834, 324, 1035, 674), 110, 40, True),
    'washer_top': ('00.truck.washer.reservoir.jpeg', (329, 60, 721, 265), 230, 40, True),
    'bed_top': ('01.bed.jpeg', (430, 47, 917, 308), 440, 30, True),
    'bed_side': ('01.bed.jpeg', (430, 353, 914, 625), 380, 30, True),
    'beans_top': ('01.canned.beans.jpeg', (161, 49, 334, 223), 110, 110, True),
    'beans': ('01.canned.beans.jpeg', (695, 262, 1219, 493), 512, 0, True),
    'corn': ('01.canned.corn.jpeg', (672, 265, 1222, 492), 512, 0, True),
    'ham_top': ('01.canned.ham.jpeg', (161, 49, 382, 195), 150, 110, True),
    'ham_front': ('01.canned.ham.jpeg', (161, 224, 382, 531), 200, 110, True),
    'ham_side': ('01.canned.ham.jpeg', (494, 226, 612, 531), 80, 110, True),
    'tuna_top': ('01.canned.tuna.jpeg', (365, 52, 589, 273), 130, 110, True),
    'tuna_front': ('01.canned.tuna.jpeg', (365, 303, 589, 451), 210, 110, True),
    'tuna_side': ('01.canned.tuna.jpeg', (755, 303, 979, 451), 150, 110, True),
    'stove_top': ('01.wood stove.jpeg', (328, 52, 656, 313), 220, 110, True),
    'stove_front': ('01.wood stove.jpeg', (322, 353, 663, 690), 320, 110, True),
    'stove_side': ('01.wood stove.jpeg', (802, 353, 1085, 690), 230, 110, True),
    'bench_top': ('01.work bench.jpeg', (99, 64, 899, 323), 620, 110, True),
    'bench_front': ('01.work bench.jpeg', (99, 385, 899, 690), 560, 110, True),
    'bench_side': ('01.work bench.jpeg', (962, 385, 1245, 690), 150, 110, True),
    'dresser_top': ('01.dresser drawers.jpeg', (113, 74, 703, 318), 330, 110, True),
    'dresser_front': ('01.dresser drawers.jpeg', (113, 390, 703, 787), 480, 110, True),
    'dresser_side': ('01.dresser drawers.jpeg', (792, 390, 1038, 787), 190, 110, True),
    'cup_top': ('01.drinking cup.jpeg', (381, 59, 697, 301), 180, 110, True),
    'cup_front': ('01.drinking cup.jpeg', (381, 351, 697, 581), 220, 110, True),
    'meter_glass': ('01.electric meter.glass.jpeg', (425, 321, 727, 623), 180, 30, True),
    'meter_front': ('01.electric meter.jpeg', (464, 302, 687, 552), 240, 110, True),
    'meter_side': ('01.electric meter.jpeg', (464, 581, 684, 820), 150, 110, True),
    'pillow_top': ('01.pillow.jpeg', (328, 62, 826, 350), 360, 30, True),
    'plate_top': ('01.table plate.jpeg', (411, 47, 742, 379), 220, 30, True),
    'plate_under': ('01.table plate.jpeg', (411, 490, 742, 817), 130, 30, True),
}
CROSSED = ['plate_top', 'plate_under', 'tuna_top', 'beans_top', 'pillow_top', 'dresser_top', 'cup_top', 'lock']
OUTLINES = ['wrench', 'crowbar_side', 'ham_front']  # their edges are traced; everything else is built from simple shapes


def flood(picture, threshold):
    """True where the object is: everything that cannot be reached from the edge over paper."""
    soft = picture.convert('RGB')
    a = np.asarray(soft)
    edge = np.concatenate([a[0], a[-1], a[:, 0], a[:, -1]])
    paper = np.median(edge[edge.min(1) > 200], 0)
    wide = Image.new('RGB', (soft.width + 8, soft.height + 8), tuple(int(v) for v in paper))
    wide.paste(soft, (4, 4))
    mark = (255, 0, 255)
    ImageDraw.floodfill(wide, (0, 0), mark, thresh=threshold)
    hit = (np.asarray(wide)[4:-4, 4:-4] == mark).all(-1)
    return ~hit


def opened(mask, by=2):
    """Takes away the thin lines of the drawing paper."""
    def grow(m, value):
        for _ in range(by):
            m = np.pad(m, 1, constant_values=False)
            near = [np.roll(m, w, (0, 1)) for w in ((1, 0), (-1, 0), (0, 1), (0, -1))]
            m = (np.logical_or.reduce([m, *near]) if value else np.logical_and.reduce([m, *near]))[1:-1, 1:-1]
        return m
    return grow(grow(mask, False), True)


def largest(mask):
    """Only the piece around the middle of the most."""
    image = Image.fromarray(mask.astype(np.uint8) * 255)
    best, most = mask, 0
    for x, y in zip(*[iter(np.argwhere(mask)[:: max(1, mask.sum() // 60)][:, ::-1].flatten().tolist())] * 2):
        if image.getpixel((x, y)) != 255:
            continue
        ImageDraw.floodfill(image, (x, y), 128)
        piece = np.asarray(image) == 128
        if piece.sum() > most:
            best, most = piece, piece.sum()
        image = Image.fromarray(np.where(piece, 1, np.asarray(image)).astype(np.uint8))
    return best


def bleed(a, mask, rounds=26):
    """Lets the colours of the object run out over the paper, so that no paper shows at its edges."""
    full = mask.astype(np.float32)[..., None]
    c = a.astype(np.float32) * full
    for _ in range(rounds):
        c, full = np.pad(c, ((1, 1), (1, 1), (0, 0))), np.pad(full, ((1, 1), (1, 1), (0, 0)))
        ways = [(1, 0), (-1, 0), (0, 1), (0, -1)]
        near = sum(np.roll(full, w, (0, 1)) for w in ways)
        spread = sum(np.roll(c, w, (0, 1)) for w in ways) / np.maximum(near, 1)
        grow = (full == 0) & (near > 0)
        c, full = np.where(grow, spread, c)[1:-1, 1:-1], np.where(grow, 1, full)[1:-1, 1:-1]
    return np.where(full > 0, c, a[mask].mean(0))


def trace(mask):
    """Walks around the largest piece, clockwise as seen on the picture."""
    m = np.pad(mask, 1)
    y, x = np.argwhere(m)[0]
    ways = [(1, 0), (1, 1), (0, 1), (-1, 1), (-1, 0), (-1, -1), (0, -1), (1, -1)]
    path, at, way = [(x, y)], (x, y), 0
    for _ in range(20000):
        for k in range(8):
            w = (way + 6 + k) % 8
            to = (at[0] + ways[w][0], at[1] + ways[w][1])
            if m[to[1], to[0]]:
                at, way = to, w
                break
        if at == (x, y):
            break
        path.append(at)
    return np.array(path, float) - 1


def simpler(points, slack):
    """Leaves out every point that is less than `slack` from the line between the others."""
    if len(points) < 3:
        return points
    a, b = points[0], points[-1]
    d = b - a
    long = np.hypot(*d)
    far = np.abs(d[0] * (points[:, 1] - a[1]) - d[1] * (points[:, 0] - a[0])) / long if long > 1e-6 else np.hypot(*(points - a).T)
    i = int(far.argmax())
    if far[i] <= slack:
        return np.array([a, b])
    return np.concatenate([simpler(points[:i + 1], slack)[:-1], simpler(points[i:], slack)])


def without_cross(a):
    """Some pictures have thin measuring lines through the middle. They are painted over with what is beside them."""
    a = np.asarray(a).astype(np.float32).copy()
    for b in (a, a.swapaxes(0, 1)):
        n = b.shape[0]
        tone = b[:, b.shape[1] // 5:-b.shape[1] // 5].mean(-1)
        near = range(round(n * 0.44), round(n * 0.56))
        line = max(near, key=lambda i: np.median((tone[i - 5] + tone[i + 5]) / 2 - tone[i]))
        for i in range(-4, 5):
            t = (i + 5) / 10
            b[line + i] = b[line - 5] * (1 - t) + b[line + 5] * t
    return a


def other_caller(picture):
    """In the story it is not Wally's mother who calls, but his boss Dot."""
    a = np.asarray(picture).astype(np.float32).copy()
    top, bottom, left, right = [round(v * picture.height / 343) for v in (75, 99, 38, 124)]
    for y in range(top, bottom):
        a[y, left:right] = np.linspace(a[y, left - 2], a[y, right + 2], right - left)
    picture = Image.fromarray(a.astype(np.uint8))
    font = ImageFont.truetype('DejaVuSans-Bold.ttf', round(picture.height * 0.052))
    ImageDraw.Draw(picture).text((picture.width / 2, (top + bottom) / 2), 'DOT', fill=(245, 248, 250), font=font, anchor='mm')
    return picture


def make(out):
    cuts, outlines, tiles = {}, {}, []
    for name, (file, box, width, threshold, *snug) in VIEWS.items():
        picture = Image.open(REFERENCE / file).convert('RGB').crop(box)
        a = np.asarray(picture)
        if threshold:
            mask = largest(opened(flood(picture, threshold)))
            if snug:
                rows, columns = np.argwhere(mask.any(1)).ravel(), np.argwhere(mask.any(0)).ravel()
                around = np.s_[rows[0]:rows[-1] + 1, columns[0]:columns[-1] + 1]
                a, mask = a[around], mask[around]
            if name in OUTLINES:
                path = trace(mask)
                half = len(path) // 2
                p = np.concatenate([simpler(path[:half + 1], 1.3)[:-1], simpler(np.concatenate([path[half:], path[:1]]), 1.3)[:-1]])
                outlines[name] = (p / mask.shape[::-1]).round(4).tolist()
            a = bleed(a, mask)
            if name in CROSSED:
                a = without_cross(a)
            picture = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
            if name == 'phone_lit':
                picture = other_caller(picture)
        elif 'enerator' in file:
            # Paper also shows through the frame, where it cannot be reached from the edge.
            mask = a.min(-1) < 229
            picture = Image.fromarray(np.clip(bleed(a, opened(mask, 1)), 0, 255).astype(np.uint8))
        tiles.append((name, picture.resize((width, round(width * picture.height / picture.width)), Image.LANCZOS)))
    rng = np.random.default_rng(5)
    iron = np.full((96, 96, 3), 235, np.float32) * (1 + 0.05 * tile_noise(rng, 96, 96, 3, 9) + 0.05 * tile_noise(rng, 96, 96, 12, 40))[..., None]
    tiles.append(('rough', Image.fromarray(np.clip(iron, 0, 255).astype(np.uint8))))
    grain = np.full((64, 256, 3), 225, np.float32) * (1 + 0.09 * tile_noise(rng, 64, 256, 3, 28, 7))[..., None]
    tiles.append(('grain', Image.fromarray(np.clip(grain, 0, 255).astype(np.uint8))))
    tiles.append(('plain', Image.new('RGB', (16, 16), (255, 255, 255))))

    sheet = Image.new('RGB', SIZE, (128, 128, 128))
    # The largest first, each in the first place from the top where it fits. Counted in steps of 4 pixels.
    taken = np.zeros((SIZE[1] // 4, SIZE[0] // 4), bool)
    for name, image in sorted(tiles, key=lambda t: -t[1].height):
        w, h = (image.width + 9) // 4, (image.height + 9) // 4
        total = np.pad(taken.cumsum(0).cumsum(1), ((1, 0), (1, 0)))
        free = np.argwhere(total[h:, w:] - total[:-h, w:] - total[h:, :-w] + total[:-h, :-w] == 0)
        assert len(free), f'No room for {name}'
        row, column = free[0]
        taken[row:row + h, column:column + w] = True
        x, y = int(column) * 4 + 3, int(row) * 4 + 3
        edge = Image.fromarray(np.pad(np.asarray(image), ((3, 3), (3, 3), (0, 0)), mode='edge'))
        sheet.paste(edge, (x - 3, y - 3))
        cuts[name] = [round(v, 5) for v in (x / SIZE[0], y / SIZE[1], image.width / SIZE[0], image.height / SIZE[1])]
    print({name: image.size for name, image in tiles})
    print('used', taken.any(1).nonzero()[0].max() * 4, 'of', SIZE[1])
    save(out / 'objects.webp', sheet, 88)
    (out / 'objects.json').write_text(json.dumps({'cuts': cuts, 'outlines': outlines}) + '\n')
