"""
Brian's pictures for the campground (docs/art_reference/03.*): the bin, the cash register, the desk bell, the food and the
two posters, packed on one sheet. src/objects/store.ts and storeThings.ts shape them after these views and carry them.
Writes src/art/store.webp with src/art/store.json, and the flags and the moon of the campground.
"""
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

from noise import tile_noise

REFERENCE = Path(__file__).parents[3] / 'docs/art_reference'
SRC = Path(__file__).parents[2] / 'src'
WIDE, HIGH = 2048, 1408
BIN, TILL, BELL, FOOD = '03.Recycle Bin.orthographic.jpeg', '03.Cash Register.orthographic.jpeg', '03.Desk bell.orthographic.jpeg', '03.Food Supplies.orthographic.jpeg'
# Name: picture, a box round it (left, top, right, bottom), scale. The exact edge is found in the picture.
VIEWS = {
    'bin_top': (BIN, (132, 136, 336, 388), 1), 'bin_front': (BIN, (572, 116, 772, 408), 1), 'bin_rear': (BIN, (1012, 116, 1206, 408), 1),
    'bin_left': (BIN, (338, 424, 560, 713), 1), 'bin_right': (BIN, (786, 424, 1006, 713), 1),
    'till_top': (TILL, (118, 50, 380, 376), 1), 'till_front': (TILL, (538, 48, 806, 384), 1), 'till_rear': (TILL, (964, 48, 1232, 384), 1),
    'till_left': (TILL, (352, 402, 620, 714), 1), 'till_right': (TILL, (722, 402, 992, 714), 1),
    'bell_top': (BELL, (82, 50, 424, 394), 0.7), 'bell_front': (BELL, (502, 66, 842, 370), 0.8), 'bell_rear': (BELL, (922, 66, 1260, 370), 0.5),
    'cereal_top': (FOOD, (272, 82, 412, 146), 1), 'cereal_front': (FOOD, (516, 46, 612, 182), 1.6), 'cereal_side': (FOOD, (760, 46, 808, 182), 1.2), 'cereal_rear': (FOOD, (954, 46, 1048, 182), 1.2),
    'oats_top': (FOOD, (288, 242, 398, 354), 0.8), 'oats_front': (FOOD, (520, 232, 606, 366), 1.6), 'oats_side': (FOOD, (740, 232, 826, 366), 1.2), 'oats_rear': (FOOD, (958, 232, 1046, 366), 1.2),
    'wine_front': (FOOD, (538, 414, 586, 550), 1.6), 'wine_rear': (FOOD, (976, 414, 1024, 550), 1.2),
    'whiskey_front': (FOOD, (524, 598, 620, 734), 1.6), 'whiskey_side': (FOOD, (764, 598, 808, 734), 1.2), 'whiskey_rear': (FOOD, (962, 598, 1040, 734), 1.2),
}
POSTERS = {'dog': ('03.missing dog.avif', (142, 49, 597, 691)), 'person': ('03.missing person.avif', (147, 55, 593, 684))}


def opened(name):
    """Pillow cannot read every kind of picture; ffmpeg can."""
    if not name.endswith('.avif'):
        return Image.open(REFERENCE / name).convert('RGB')
    import subprocess
    out = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(REFERENCE / name), '-frames:v', '1', '-f', 'image2pipe', '-c:v', 'png', '-'], capture_output=True, check=True).stdout
    import io
    return Image.open(io.BytesIO(out)).convert('RGB')


def cut(whole, box, name):
    """The object itself: what differs from the paper or has a colour. Round it the paper becomes more of its edge."""
    a = np.asarray(whole.crop(box)).astype(float)
    paper = np.median(np.concatenate([a[:3].reshape(-1, 3), a[-3:].reshape(-1, 3)]), axis=0)
    light = name in ('cereal_top', 'cereal_side', 'cereal_rear')
    dark, colour = (14, 14) if light else (70, 34)
    known = (np.abs(a - paper).max(axis=2) > dark) | (np.ptp(a - paper, axis=2) > colour)
    # Only rows and columns that are well filled count, so that specks and shadows do not.
    rows, columns = np.where(known.sum(1) > known.sum(1).max() * 0.12)[0], np.where(known.sum(0) > known.sum(0).max() * 0.12)[0]
    top, bottom, left, right = rows[0], rows[-1] + 1, columns[0], columns[-1] + 1
    a, known = a[top:bottom, left:right], known[top:bottom, left:right]
    # Holes inside stay as they are: only paper that is joined to the outside goes.
    h, w = known.shape
    flood = Image.new('L', (w + 2, h + 2), 0)
    flood.paste(Image.fromarray(known.astype(np.uint8) * 255), (1, 1))
    ImageDraw.floodfill(flood, (0, 0), 128)
    known = np.asarray(flood)[1:-1, 1:-1] != 128
    if name.startswith(('cereal', 'oats')) and name != 'oats_top':  # these fill their whole picture, and have white on them
        known[:] = True
        return Image.fromarray(a.astype(np.uint8))
    for _ in range(2):
        known = known & np.roll(known, 1, 0) & np.roll(known, -1, 0) & np.roll(known, 1, 1) & np.roll(known, -1, 1)
    average = np.median(a[known], axis=0)
    a[~known] = 0
    for _ in range(140):
        total, count = np.zeros_like(a), np.zeros((h, w))
        for axis, way in ((0, 1), (0, -1), (1, 1), (1, -1)):
            k = np.roll(known, way, axis)
            total += np.roll(a, way, axis) * k[..., None]
            count += k
        new = ~known & (count > 0)
        if not new.any():
            break
        a[new] = total[new] / count[new][:, None]
        known = known | new
    a[~known] = average
    if name == 'bin_top':  # paper that shows between the handle and the lid
        a[:round(h * 0.15)][a[:round(h * 0.15)].min(2) > 170] = 30
    # No names of makers, and no flat keys where the real ones are (campground/till.ts).
    for x0, y0, x1, y1 in {'till_front': [(0.44, 0.375, 0.6, 0.425), (0.07, 0.437, 0.945, 0.695)], 'till_top': [(0.42, 0.585, 0.58, 0.63)], 'till_rear': [(0.41, 0.385, 0.59, 0.44)]}.get(name, []):
        x0, y0, x1, y1 = [round(n * m) for n, m in zip((x0, y0, x1, y1), (w, h, w, h))]
        t = np.linspace(0, 1, y1 - y0)[:, None, None]
        a[y0:y1, x0:x1] = a[y0 - 2, x0:x1] * (1 - t) + a[y1 + 1, x0:x1] * t
    return Image.fromarray(a.clip(0, 255).astype(np.uint8))


def green(picture, name):
    """The same bin for garbage: green, with a can on it instead of the arrows."""
    a = np.asarray(picture).astype(float) / 255
    high, low = a.max(2), a.min(2)
    blue = np.clip((a[..., 2] - np.maximum(a[..., 0], a[..., 1])) * 6, 0, 1)[..., None]
    tone = high[..., None] * 0.78
    a = a * (1 - blue) + tone * np.array([0.24, 0.62, 0.32]) * blue
    out = Image.fromarray((a * 255).clip(0, 255).astype(np.uint8))
    w, h = out.size
    # Where the white print is: under it goes the colour round about.
    print_ = {'bin_front': (0.28, 0.27, 0.68, 0.52), 'bin_left': (0.32, 0.2, 0.76, 0.46), 'bin_right': (0.24, 0.2, 0.66, 0.46), 'bin_top': (0.36, 0.66, 0.66, 0.9)}.get(name)
    if not print_:
        return out
    x0, y0, x1, y1 = [round(n * s) for n, s in zip(print_, (w, h, w, h))]
    a = np.asarray(out).astype(float)
    part = a[y0:y1, x0:x1]
    white = part.min(2) > 88
    for _ in range(3):
        white = white | np.roll(white, 1, 0) | np.roll(white, -1, 0) | np.roll(white, 1, 1) | np.roll(white, -1, 1)
    ys, xs = np.where(white)
    for y in range(part.shape[0]):
        if white[y].any() and not white[y].all():
            part[y][white[y]] = np.median(part[y][~white[y]], axis=0)
    a[y0:y1, x0:x1] = part
    out = Image.fromarray(a.astype(np.uint8))
    cx, top, bottom = x0 + (xs.min() + xs.max()) / 2, y0 + ys.min(), y0 + ys.max()
    # Drawn four times as large and made small, for clean edges.
    k = 4
    big = out.resize((w * k, h * k), Image.LANCZOS)
    d = ImageDraw.Draw(big)
    ink = (226, 230, 222)
    s = min(bottom - top, 62) * k * (0.52 if name != 'bin_top' else 0.95)
    x, y = cx * k, top * k
    d.rounded_rectangle((x - s * 0.4, y + s * 0.12, x + s * 0.4, y + s * 0.22), s * 0.04, fill=ink)
    d.rectangle((x - s * 0.13, y, x + s * 0.13, y + s * 0.14), outline=ink, width=round(s * 0.05))
    d.polygon([(x - s * 0.33, y + s * 0.28), (x + s * 0.33, y + s * 0.28), (x + s * 0.26, y + s), (x - s * 0.26, y + s)], fill=ink)
    for i in (-1, 0, 1):
        d.line((x + i * s * 0.16, y + s * 0.38, x + i * s * 0.13, y + s * 0.9), fill=(52, 92, 60), width=round(s * 0.055))
    if name != 'bin_top':
        font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', round(8.2 * k))
        for i, word in enumerate(('GARBAGE', 'ONLY')):
            d.text((x, y + s * 1.12 + i * 9.6 * k), word, font=font, fill=ink, anchor='ma')
    return big.resize((w, h), Image.LANCZOS)


def flags():
    sheet = Image.new('RGB', (1024, 1152))
    # Up to its hem with the rings, and a little inside the edges, which are not quite straight.
    for file, box, y, h in (('03.united-states-flag.webp', (46, 298, 1148, 836), 0, 512), ('03.canadian flag.jpg', (12, 10, 1186, 708), 512, 640)):
        sheet.paste(opened(file).crop(box).resize((1024, h), Image.LANCZOS), (0, y))
    sheet.save(SRC / 'areas/campground/art/flags.webp', quality=86, method=6)


def moon():
    whole = opened('03.full_moon.jpg')
    a = np.asarray(whole).astype(float).max(2)
    ys, xs = np.where(a > 40)
    left, right, top, bottom = np.percentile(xs, 0.02), np.percentile(xs, 99.98), np.percentile(ys, 0.02), np.percentile(ys, 99.98)
    whole.crop((round(left), round(top), round(right), round(bottom))).resize((512, 512), Image.LANCZOS).save(SRC / 'areas/campground/art/moon.webp', quality=88, method=6)
    print('moon', left, top, right, bottom)


def clouds():
    """Thin clouds that go past the moon: how thick they are, 256 dots that fit on to themselves."""
    rng = np.random.default_rng(12)
    a = sum(tile_noise(rng, 256, 256, low, high) * much for low, high, much in ((1, 4, 1), (4, 10, 0.55), (10, 28, 0.32), (28, 60, 0.14)))
    a = (a - a.mean()) / a.std()
    Image.fromarray(np.clip(128 + a * 52, 0, 255).astype(np.uint8)).save(SRC / 'areas/campground/art/clouds.webp', quality=90, method=6)


def main():
    parts = {}
    for name, (file, box, scale) in VIEWS.items():
        part = cut(opened(file), box, name)
        if name.startswith('bin'):
            parts[name.replace('bin', 'garbage')] = green(part, name)
        if scale != 1:
            part = part.resize((round(part.width * scale), round(part.height * scale)), Image.LANCZOS)
            if scale > 1:
                part = part.filter(ImageFilter.UnsharpMask(1.6, 90, 2))
        parts[name] = part
    for name, (file, box) in POSTERS.items():
        part = opened(file).crop(box)
        parts[name] = part.resize((round(part.width * 0.8), round(part.height * 0.8)), Image.LANCZOS)
    parts['camp_map'] = opened('03.meteor-campsite-map.jpg').crop((225, 10, 1040, 645)).resize((734, 572), Image.LANCZOS)
    parts['white'] = Image.new('RGB', (24, 24), (255, 255, 255))

    sheet = Image.new('RGB', (WIDE, HIGH), (60, 58, 54))
    cuts = {}
    x = y = row = 0
    for name in sorted(parts, key=lambda n: -parts[n].height):
        part = parts[name]
        if x + part.width + 6 > WIDE:
            x, y, row = 0, y + row, 0
        if y + part.height + 6 > HIGH:
            raise SystemExit(f'{name} does not fit')
        # Its edge goes on for a few dots, so that nothing else shines in from the side.
        sheet.paste(part.resize((part.width + 6, part.height + 6)), (x, y))
        sheet.paste(part, (x + 3, y + 3))
        cuts[name] = [round(n, 6) for n in ((x + 3) / WIDE, (y + 3) / HIGH, part.width / WIDE, part.height / HIGH)]
        print(name, part.size, end='; ')
        x += part.width + 6
        row = max(row, part.height + 6)
    print('\nused down to', y + row)
    sheet.save(SRC / 'art/store.webp', quality=88, method=6)
    (SRC / 'art/store.json').write_text(json.dumps(cuts, indent=1) + '\n')
    flags()
    moon()
    clouds()


main()
