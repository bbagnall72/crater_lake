"""
The sheet for the camping gear of the campground: Brian's tents and picnic table, cut out of his pictures, with wood, stone,
metal and cloth beside them. Where each piece lies stands in CUTS in src/objects/campGear.ts, which is read here too.
Writes src/areas/campground/art/gear.webp: python3 tools/art/camp_gear.py
"""
import re
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

from noise import blur, mix, save, step, tile_noise
from objects import REFERENCE, bleed, flood, largest, opened

AREA = Path(__file__).parents[2] / 'src/areas/campground'
SIZE = (2048, 1024)
PAD = 8
SMALL, LARGE, TABLE = '03.small tent.jpeg', '03.large tent.jpeg', '03.picnic tables.orthographic.jpeg'
FONT = 'DejaVuSans-Bold.ttf'
rng = np.random.default_rng(3)


def cuts():
    """Name: left, top, width and height on the sheet, and for a photograph left, top, right and bottom on that."""
    text = (AREA.parents[1] / 'objects/campGear.ts').read_text()
    table = text[text.index('export const CUTS'):text.index('} satisfies')]
    return {name: [int(n) for n in numbers.split(',')] for name, numbers in re.findall(r'(\w+): \[([\d, ]+)\]', table)}


# --- Out of the photographs -----------------------------------------------------------------------------------------

def without_line(a, points, wide=3):
    """Paints over a rope with what is to its left and right."""
    a = a.copy()
    for (x0, y0), (x1, y1) in zip(points, points[1:]):
        for y in range(round(min(y0, y1)), round(max(y0, y1)) + 1):
            x = round(x0 + (x1 - x0) * (y - y0) / (y1 - y0))
            l, r = x - wide, x + wide
            a[y, l:r + 1] = np.linspace(a[y, l - 1], a[y, r + 1], r - l + 1)
    return a


def sharp(a, size, weave=0.02):
    """Enlarged, crisper, and with the fine threads that the photograph is too small to show."""
    image = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).resize(size, Image.LANCZOS)
    a = np.asarray(image.filter(ImageFilter.UnsharpMask(2.2, 90, 2)), np.float32)
    w, h = size
    threads = tile_noise(rng, h, w, 40, 200, 0.25) + tile_noise(rng, h, w, 40, 200, 4)
    return a * (1 + weave * threads / 1.4)[..., None]


def inner(mask, by=2):
    """The outermost pixels are half paper, so they do not count."""
    for _ in range(by):
        m = np.pad(mask, 1, constant_values=True)
        mask = np.logical_and.reduce([np.roll(m, w, (0, 1)) for w in ((0, 0), (1, 0), (-1, 0), (0, 1), (0, -1))])[1:-1, 1:-1]
    return mask


def view(picture, box, size, ropes=(), weave=0.02, clean=True):
    """One piece of a photograph. The whole object around it is cut free first, so that no paper shows at its edges."""
    a = np.asarray(Image.open(REFERENCE / picture).convert('RGB'))
    for rope in ropes:
        a = without_line(a, rope)
    l, t, r, b = box
    if clean:
        around = np.s_[max(0, t - 60):b + 14, max(0, l - 60):r + 60]
        part = a[around]
        mask = inner(largest(opened(flood(Image.fromarray(part), 60))))
        part = bleed(part, mask, 70)
        a = a.astype(np.float32)
        a[around] = part
    return sharp(a[t:b, l:r], size, weave)


def cloth(size):
    """The back of the small tent without its colour: wrinkled cloth that can be dyed."""
    a = np.asarray(Image.open(REFERENCE / SMALL).convert('L'), np.float32)[236:352, 1012:1178]
    a = np.repeat((a / blur(a / 255, 26) / 255)[..., None], 3, -1) * 214
    return sharp(a, size, 0.03)


# --- Made up --------------------------------------------------------------------------------------------------------

def wood(size, base, dark, knots=5, lines=0.16, cracks=0.35):
    """A board with its grain to the right, which flows around the knots."""
    w, h = size
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    row = y + 2 * tile_noise(rng, h, w, 1, 3, 1)
    eye = np.zeros((h, w), np.float32)
    for _ in range(knots):
        kx, ky, r = rng.uniform(0.05, 0.95) * w, rng.uniform(0.1, 0.9) * h, rng.uniform(3, 6)
        d = np.hypot((x - kx) / 2.6, y - ky)
        row += np.sign(y - ky + 0.01) * -r * 1.6 * np.exp(-(d / (r * 1.9)) ** 2)
        eye = np.maximum(eye, np.exp(-(np.hypot((x - kx) / 1.5, y - ky) / r) ** 4))
    fine = tile_noise(rng, h * 4, w, 14, 150, 26)
    broad = tile_noise(rng, h * 4, w, 4, 20, 16)
    at = np.clip(np.round(row * 4), 0, h * 4 - 1).astype(int)
    fine, broad = np.take_along_axis(fine, at, 0), np.take_along_axis(broad, at, 0)
    tone = 1 + lines * (0.6 * fine + 0.6 * broad) * 0.8 + 0.05 * tile_noise(rng, h, w, 2, 8, 2)
    a = np.asarray(base, np.float32) * tone[..., None]
    a = mix(a, a * 0.45, cracks * step(1.5, 2.6, -fine - 0.4 * broad))
    return mix(a, dark, 0.75 * eye)


def rings(n):
    """The sawn end of a log."""
    y, x = np.mgrid[0:n, 0:n] / (n - 1) * 2 - 1
    r = np.hypot(x, y) + 0.03 * tile_noise(rng, n, n, 1, 4)
    a = np.asarray((186, 164, 132), np.float32) * (1 + 0.12 * np.sin(r * 34) + 0.05 * tile_noise(rng, n, n, 6, 30))[..., None]
    crack = np.exp(-(np.sin(np.arctan2(y, x) * 1.5 + 0.7) / 0.05) ** 2) * step(0.1, 0.5, r)
    return mix(mix(a, (92, 70, 50), 0.5 * crack), (104, 80, 58), step(0.86, 0.98, r))


def bark(size):
    w, h = size
    ridge = tile_noise(rng, h, w, 5, 24, 3.4)
    a = np.asarray((122, 98, 78), np.float32) * (1 + 0.24 * ridge + 0.1 * tile_noise(rng, h, w, 20, 90))[..., None]
    return mix(a, (48, 36, 30), 0.8 * step(0.5, 1.5, -ridge))


def stone(n):
    a = np.asarray((168, 162, 152), np.float32) * (1 + 0.11 * tile_noise(rng, n, n, 2, 9) + 0.09 * tile_noise(rng, n, n, 14, 80))[..., None]
    a = mix(a, (206, 202, 192), 0.6 * step(1.2, 2.0, tile_noise(rng, n, n, 6, 26)))
    return mix(a, (96, 90, 82), 0.5 * step(1.5, 2.2, tile_noise(rng, n, n, 10, 50)))


def rust(n):
    patch, fine = tile_noise(rng, n, n, 2, 10), tile_noise(rng, n, n, 14, 70)
    a = mix(np.broadcast_to(np.float32([78, 62, 54]), (n, n, 3)), (116, 74, 50), step(-0.4, 1.4, patch + 0.4 * fine))
    a = mix(a, (52, 45, 42), step(0.6, 1.6, tile_noise(rng, n, n, 2, 14)))
    return a * (1 + 0.13 * fine)[..., None]


def metal(n):
    """Painted or galvanised steel, almost white, with stains that run down."""
    runs = tile_noise(rng, n, n, 3, 30, 0.14)
    a = np.full((n, n, 3), 222, np.float32) * (1 + 0.035 * tile_noise(rng, n, n, 2, 10) + 0.03 * runs + 0.03 * tile_noise(rng, n, n, 30, 90))[..., None]
    return mix(a, (170, 166, 158), 0.35 * step(1.7, 2.4, tile_noise(rng, n, n, 5, 40)))


def rough(n):
    """Concrete, sand and plastic, almost white."""
    a = np.full((n, n, 3), 214, np.float32) * (1 + 0.05 * tile_noise(rng, n, n, 2, 8) + 0.07 * tile_noise(rng, n, n, 24, 90))[..., None]
    return mix(a, (120, 116, 110), 0.55 * step(1.9, 2.5, tile_noise(rng, n, n, 24, 70)))


def table(size):
    """The five boards of the table top, with their length to the right."""
    a = np.asarray(Image.open(REFERENCE / TABLE).convert('RGB'))[184:670, 152:328]
    a = np.rot90(bleed(a, inner(np.asarray(a).min(-1) < 205, 1), 20))
    w, h = size
    return sharp(a, size, 0) * (1 + 0.05 * tile_noise(rng, h, w, 20, 160, 14))[..., None]


def sockets(size):
    """The front of the hookup under its door: two round sockets, one double one and the breaker."""
    s = 4
    image = Image.fromarray(np.clip(metal(max(size)) * (0.62, 0.65, 0.68), 0, 255).astype(np.uint8)).crop((0, 0, *size)).resize((size[0] * s, size[1] * s), Image.LANCZOS)
    d = ImageDraw.Draw(image)
    w, h = image.size
    at = lambda x, y: (x * w, y * h)
    ink, black, dark = (30, 32, 35), (44, 46, 49), (18, 19, 21)
    for y, slots in ((0.27, 3), (0.63, 4)):
        x, r = 0.21, 0.105 * w
        cx, cy = at(x, y)
        d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=ink)
        d.ellipse((cx - r * 0.88, cy - r * 0.88, cx + r * 0.88, cy + r * 0.88), fill=(70, 73, 77))
        d.ellipse((cx - r * 0.74, cy - r * 0.74, cx + r * 0.74, cy + r * 0.74), fill=black)
        for k in range(slots):
            angle = k * 2 * np.pi / slots - np.pi / 2
            px, py = cx + np.cos(angle) * r * 0.42, cy + np.sin(angle) * r * 0.42
            d.line((px - np.sin(angle) * r * 0.16, py + np.cos(angle) * r * 0.16, px + np.sin(angle) * r * 0.16, py - np.cos(angle) * r * 0.16), fill=(205, 198, 170), width=9)
    d.rounded_rectangle((*at(0.41, 0.12), *at(0.6, 0.78)), 14, fill=ink)
    d.rounded_rectangle((*at(0.422, 0.135), *at(0.588, 0.765)), 10, fill=(232, 228, 214))
    for y in (0.29, 0.61):
        cx, cy = at(0.505, y)
        d.rounded_rectangle((cx - 52, cy - 62, cx + 52, cy + 62), 26, fill=(214, 209, 194), outline=(150, 146, 134), width=4)
        d.rectangle((cx - 26, cy - 34, cx - 17, cy + 4), fill=dark)
        d.rectangle((cx + 17, cy - 30, cx + 26, cy + 2), fill=dark)
        d.ellipse((cx - 11, cy + 16, cx + 11, cy + 40), fill=dark)
    d.rectangle((*at(0.485, 0.425), *at(0.525, 0.445)), fill=(170, 48, 40))
    d.rectangle((*at(0.485, 0.46), *at(0.525, 0.48)), fill=dark)
    d.rounded_rectangle((*at(0.7, 0.12), *at(0.88, 0.78)), 8, fill=ink)
    for y in (0.15, 0.47):
        d.rectangle((*at(0.72, y), *at(0.86, y + 0.28)), fill=black)
        d.rectangle((*at(0.75, y + 0.05), *at(0.83, y + 0.19)), fill=(96, 98, 102))
        d.rectangle((*at(0.75, y + 0.05), *at(0.83, y + 0.1)), fill=(150, 152, 155))
        d.rectangle((*at(0.75, y + 0.225), *at(0.83, y + 0.25)), fill=(205, 205, 205))
    for x, y in ((0.21, 0.07), (0.505, 0.07), (0.79, 0.07), (0.21, 0.9), (0.505, 0.9), (0.79, 0.9)):
        cx, cy = at(x, y)
        d.ellipse((cx - 14, cy - 14, cx + 14, cy + 14), fill=(74, 77, 80))
        d.line((cx - 9, cy - 6, cx + 9, cy + 6), fill=(190, 194, 198), width=4)
    return np.asarray(image.resize(size, Image.LANCZOS))


def papers(size):
    """What hangs on the notice board: a map, rules and small notes, next to each other on brown cork."""
    s = 3
    w, h = size[0] * s, size[1] * s
    image = Image.fromarray(np.clip(np.float32([150, 112, 72]) * (1 + 0.1 * tile_noise(rng, h, w, 40, 300))[..., None], 0, 255).astype(np.uint8))
    d = ImageDraw.Draw(image)
    font = lambda n: ImageFont.truetype(FONT, n * s)

    def sheet(x, y, wide, high, paper, title, lines, size_of=8):
        x, y, wide, high = x * s, y * s, wide * s, high * s
        d.rectangle((x + 6, y + 6, x + wide + 6, y + high + 6), fill=(96, 70, 44))
        d.rectangle((x, y, x + wide, y + high), fill=paper)
        d.text((x + wide / 2, y + 12 * s), title, fill=(38, 44, 40), font=font(size_of), anchor='mm')
        for i in range(lines):
            long = rng.uniform(0.6, 0.84) * wide
            d.line((x + wide * 0.08, y + (24 + i * 8) * s, x + wide * 0.08 + long, y + (24 + i * 8) * s), fill=(110, 112, 110), width=2 * s)
        for px in (x + 4 * s, x + wide - 4 * s):
            d.ellipse((px - 5, y + 3 * s, px + 5, y + 3 * s + 10), fill=(178, 52, 44))

    sheet(8, 8, 132, 150, (238, 234, 218), 'METEOR CAMPGROUND', 0, 11)
    m = lambda points: [(x * s, y * s) for x, y in points]
    d.polygon(m([(14, 34), (134, 34), (134, 150), (14, 150)]), fill=(172, 194, 138))
    d.polygon(m([(14, 34), (58, 34), (50, 60), (62, 88), (42, 116), (48, 150), (14, 150)]), fill=(120, 170, 200))
    d.line(m([(126, 38), (112, 74), (76, 86), (72, 120), (108, 136), (124, 104), (112, 74)]), fill=(236, 226, 196), width=5 * s, joint='curve')
    for x, y in ((84, 74), (62, 112), (84, 134), (98, 146), (118, 124), (92, 100), (128, 84)):
        d.rectangle((x * s, y * s, (x + 7) * s, (y + 6) * s), fill=(150, 78, 52))
    sheet(152, 10, 66, 84, (244, 242, 236), 'RULES', 7)
    sheet(228, 14, 64, 58, (240, 214, 96), 'BEARS', 3)
    sheet(156, 106, 60, 48, (206, 224, 232), 'FISHING', 3)
    sheet(230, 84, 60, 74, (244, 242, 236), 'BINGO', 6)
    return np.asarray(image.resize(size, Image.LANCZOS))


def lettered(size, letters):
    """Burnt into wood: the letters next to each other, and how much of the wood they cover."""
    w, h = size
    s, each = 4, w // len(letters)
    cover = Image.new('L', (w * s, h * s))
    d = ImageDraw.Draw(cover)
    for i, letter in enumerate(letters):
        d.text(((i + 0.5) * each * s, h * s / 2), letter, fill=255, font=ImageFont.truetype(FONT, int(h * s * 0.98)), anchor='mm')
    return np.dstack([np.broadcast_to(np.float32([46, 28, 18]), (h, w, 3)), np.asarray(cover.resize(size, Image.LANCZOS), np.float32)])


def make():
    where = cuts()
    sheet = np.full((SIZE[1], SIZE[0], 4), 128, np.float32)
    sheet[..., 3] = 255
    left_ropes = [[(585, 262), (518, 393)]]
    side_ropes = [[(496, 545), (418, 662)]]
    pieces = {
        'small_side': lambda s, box: view(SMALL, box, s, side_ropes),
        'small_back': lambda s, box: view(SMALL, box, s),
        'small_wing': lambda s, box: view(SMALL, box, s),
        'large_top': lambda s, box: view(LARGE, box, s),
        'large_end': lambda s, box: view(LARGE, box, s),
        'large_front': lambda s, box: view(LARGE, box, s, left_ropes),
        'large_back': lambda s, box: view(LARGE, box, s),
        'large_backside': lambda s, box: view(LARGE, box, s, [[(597, 567), (644, 690)]]),
        'large_porch': lambda s, box: view(LARGE, box, s),
        'table': lambda s, _: table(s),
        'cloth': lambda s, _: cloth(s),
        'wood': lambda s, _: wood(s, (164, 148, 128), (86, 66, 50)),
        'log': lambda s, _: wood(s, (190, 164, 126), (120, 82, 52), 4, 0.09, 0.3),
        'bark': lambda s, _: bark(s),
        'rings': lambda s, _: rings(s[0]),
        'stone': lambda s, _: stone(s[0]),
        'rust': lambda s, _: rust(s[0]),
        'metal': lambda s, _: metal(s[0]),
        'rough': lambda s, _: rough(s[0]),
        'sockets': lambda s, _: sockets(s),
        'papers': lambda s, _: papers(s),
        'digits': lambda s, _: lettered(s, '0123456789'),
        'white': lambda s, _: np.full((s[1], s[0], 3), 255, np.float32),
    }
    assert pieces.keys() == where.keys(), pieces.keys() ^ where.keys()
    taken = np.zeros(sheet.shape[:2], bool)
    for name, (x, y, w, h, *box) in where.items():
        a = np.asarray(pieces[name]((w, h), box), np.float32)
        a = np.pad(a, ((PAD, PAD), (PAD, PAD), (0, 0)), mode='edge')
        spot = np.s_[y - PAD:y + h + PAD, x - PAD:x + w + PAD]
        assert taken[spot].shape == a.shape[:2] and not taken[spot].any(), f'{name} does not fit'
        taken[spot] = True
        sheet[spot][..., :a.shape[2]] = a
    print(f'{taken.mean():.0%} used')
    save(AREA / 'art/gear.webp', Image.fromarray(np.clip(sheet, 0, 255).astype(np.uint8)), 90)


if __name__ == '__main__':
    make()
