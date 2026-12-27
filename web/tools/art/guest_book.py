"""
The guest book on the counter of the campground, after Brian's pictures (docs/art_reference/03.guest.book*): both covers, a page
of guests, and a page of an old hotel register that now belongs to the campground. The last strip is what Wally writes.
Writes src/art/guestBook.webp with src/art/guestBook.json. Fonts: Old Standard and Caveat, both under the Open Font License:
    python3 tools/art/guest_book.py <folder with OldStandard-Bold.ttf, OldStandard-Regular.ttf and Caveat.ttf>
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

WEB = Path(__file__).resolve().parents[2]
ART = WEB.parent / 'docs/art_reference'
FONTS = Path(sys.argv[1])
PAGE = (512, 624)
WRITING = 26  # height of the strip with Wally's line


def opened(name):
    return Image.open(ART / name).convert('RGB')


def font(name, size):
    return ImageFont.truetype(str(FONTS / f'{name}.ttf'), size)


def cover(box):
    """One cover. The white of the table behind its round corners becomes wood."""
    dots = np.array(opened('03.guest.book.front back.jpeg').crop(box))
    high, wide = dots.shape[:2]
    y, x = np.mgrid[0:high, 0:wide]
    edge = np.minimum(np.minimum(x, wide - 1 - x), np.minimum(y, high - 1 - y))
    corner = (np.minimum(x, wide - 1 - x) < 26) & (np.minimum(y, high - 1 - y) < 26)
    dots[(dots.min(axis=2) > 110) & (corner | (edge < 4))] = (74, 42, 24)
    return Image.fromarray(dots)


def guests():
    """The flat page is wide and ours is tall, so its lines and columns go on below."""
    wide, high = PAGE
    page = opened('03.guest.book.pages.a.jpg').crop((2, 0, 526, 393)).resize((wide, 452), Image.LANCZOS).filter(ImageFilter.UnsharpMask(1.2, 60, 2))
    dots = np.array(page).astype(float)
    columns = np.percentile(dots[60:], 62, axis=0)  # paper with the lines between the columns, without the writing
    rest = np.repeat(columns[None], high - 452 + 24, axis=0)
    rest += np.random.default_rng(4).normal(0, 2.2, rest.shape[:2])[..., None]
    step = 22.7
    for i in range(12):
        y = int(12 + i * step)
        if y < len(rest):
            rest[y] -= 26
    out = np.zeros((high, wide, 3))
    out[:452] = dots
    fade = np.linspace(0, 1, 24)[:, None, None]
    out[428:452] = out[428:452] * (1 - fade) + rest[:24] * fade
    out[452:] = rest[24:]
    return Image.fromarray(out.clip(0, 255).astype('uint8'))


def register():
    """The left page of the open register, laid flat. Its hotel is a campground now."""
    wide, high = PAGE
    photo = opened('03.guest.book.pages.jpg')
    # Along the top and the bottom edge of the page as it bends, from left to right.
    top = [(186, 74), (300, 66), (410, 64), (520, 68), (626, 84)]
    low = [(134, 792), (260, 797), (385, 799), (505, 798), (624, 791)]
    mesh = []
    for i in range(4):
        box = (i * wide // 4, 0, (i + 1) * wide // 4, high)
        mesh.append((box, (*top[i], *low[i], *low[i + 1], *top[i + 1])))
    page = photo.transform(PAGE, Image.MESH, mesh, Image.BICUBIC).filter(ImageFilter.UnsharpMask(1.0, 50, 2))
    dots = np.array(page).astype(float)
    # The gutter was in the shade.
    light = np.percentile(dots, 75, axis=0).mean(axis=1)
    light = np.convolve(np.pad(light, 20, mode='edge'), np.ones(41) / 41, 'valid')
    dots *= (np.percentile(light, 70) / light).clip(0.8, 1.5)[None, :, None]
    dots *= (1.3, 1.24, 1.08)  # as warm as the other page
    # The name of the hotel and its town go.
    for y0, y1 in [(6, 48)]:
        above, below = dots[2:6].mean(axis=0), dots[48:51].mean(axis=0)
        smooth = lambda row: np.stack([np.convolve(np.pad(row[:, k], 30, mode='edge'), np.ones(61) / 61, 'valid') for k in range(3)], axis=1)
        part = np.linspace(0, 1, y1 - y0)[:, None, None]
        paper = smooth(above)[None] * (1 - part) + smooth(below)[None] * part
        paper = np.maximum(paper, np.percentile(dots[100:], 60, axis=(0, 1)) * 0.96)
        dots[y0:y1, 30:wide - 14] = (paper + np.random.default_rng(2).normal(0, 2, paper.shape[:2])[..., None])[:, 30:wide - 14]
    page = Image.fromarray(dots.clip(0, 255).astype('uint8'))
    pen = ImageDraw.Draw(page)
    pen.text((wide / 2, 22), 'METEOR CAMPGROUND.', font=font('OldStandard-Bold', 33), fill=(44, 40, 40), anchor='mm')
    pen.text((wide / 2, 43), 'CRATER LAKE.', font=font('OldStandard-Regular', 12), fill=(60, 54, 52), anchor='mm')
    return page


def main():
    page = register()
    # The guest before him, and then the same strip once more with his own line.
    ink = ImageDraw.Draw(page)
    ink.text((44, 588), 'B. Ames    Boise     nice lake, too round', font=font('Caveat', 25), fill=(46, 52, 96), anchor='lm')
    last = page.crop((0, PAGE[1] - WRITING, *PAGE))
    ImageDraw.Draw(last).text((40, 11), 'Wally Finch    on the road     needs a bed', font=font('Caveat', 25), fill=(24, 32, 84), anchor='lm')
    parts = {'guests': guests(), 'register': page, 'front': cover((73, 147, 546, 716)), 'back': cover((606, 147, 1079, 716)), 'signed': last}
    wide, high = 1036, 624 + 572 + WRITING + 18
    sheet = Image.new('RGB', (wide, high), (92, 54, 30))
    places = {'guests': (3, 3), 'register': (521, 3), 'front': (3, 633), 'back': (521, 633), 'signed': (3, 1211)}
    cuts = {}
    for name, (x, y) in places.items():
        part = parts[name]
        sheet.paste(part.resize((part.width + 6, part.height + 6)), (x - 3, y - 3))
        sheet.paste(part, (x, y))
        cuts[name] = [round(n, 6) for n in (x / wide, y / high, part.width / wide, part.height / high)]
    ImageDraw.Draw(sheet).rectangle((560, 1213, 700, high), fill=(255, 255, 255))
    cuts['white'] = [round(n, 6) for n in (590 / wide, 1218 / high, 60 / wide, 12 / high)]
    sheet.save(WEB / 'src/art/guestBook.webp', quality=88, method=6)
    (WEB / 'src/art/guestBook.json').write_text(json.dumps(cuts, indent=1) + '\n')


main()
