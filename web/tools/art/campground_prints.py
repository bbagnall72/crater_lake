"""What hangs and lies in the campground office: Brian's map, the depth poster and the braided rug on one sheet (art/prints.webp)."""
import json
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).parents[3]
REF = ROOT / 'docs/art_reference'
OUT = ROOT / 'web/src/areas/campground/art/prints.webp'
FONTS = Path(__file__).parent / 'sources/fonts'
BOLD, PLAIN, MAP = (FONTS / f'{n}-normal.woff' for n in ('barlow-condensed-latin-700', 'barlow-condensed-latin-500', 'montserrat-latin-800'))
# Where each one is on the sheet: left, top, width, height. The same numbers are in campground/prints.ts.
PARTS = {'map': (0, 0, 2048, 1184), 'poster': (0, 1190, 640, 853), 'rug': (650, 1190, 1390, 853)}


def font(size, path=BOLD):
    return ImageFont.truetype(str(path), size)


def crisp(im, size, times=3):
    """Enlarges a flat drawing: after each step the soft edges are drawn together again."""
    im = im.resize(size, Image.LANCZOS)
    for _ in range(times):
        soft = im.filter(ImageFilter.GaussianBlur(1.0))
        # Never brighter or darker than what is round about, so that no pale line runs along the black ones.
        low, high = (np.asarray(soft.filter(f(7))) for f in (ImageFilter.MinFilter, ImageFilter.MaxFilter))
        im = Image.fromarray(np.clip(np.asarray(soft.filter(ImageFilter.UnsharpMask(2.6, 220, 0))), low, high))
    return im


def map_():
    # A map that Brian has made larger takes the place of the first one.
    better = sorted(REF.glob('03.crater*map*'))
    im = Image.open(better[0] if better else REF / '03.meteor-campsite-map.jpg').convert('RGB')
    k = im.width / 1328
    full = im.crop([round(n * k) for n in (232, 14, 1080, 653)])
    x, y, w, h = PARTS['map']
    s = w / full.width * k
    full = crisp(full, (w, round(full.height * w / full.width)))
    d = ImageDraw.Draw(full)
    if not better:
        for (x0, y0, x1, y1), (px, py), lines in (((1, 252, 98, 299), (124, 590), ['CRATER LAKE', 'COVE']), ((272, 548, 348, 570), (190, 548), ['CRATER LAKE'])):
            box = [round(n * s) for n in (x0, y0, x1, y1)]
            # Paper of the water covers the old words.
            [bw, bh] = [box[2] - box[0], box[3] - box[1]]
            patch = full.crop((round(px * s), round(py * s), round(px * s) + bw, round(py * s) + bh))
            soft = Image.new('L', (bw, bh))
            ImageDraw.Draw(soft).rounded_rectangle([4, 4, bw - 5, bh - 5], 10, fill=255)
            full.paste(patch, box[:2], soft.filter(ImageFilter.GaussianBlur(2)))
            f = font(round(11.4 * s), MAP)
            for i, line in enumerate(lines):
                d.text(((box[0] + box[2]) / 2, (box[1] + box[3]) / 2 + (i - (len(lines) - 1) / 2) * 13.5 * s), line, font=f, fill=(16, 16, 16), anchor='mm')
    layout = json.loads((OUT.parent.parent / 'layout.json').read_text())
    x, z, _ = layout['truck']
    lane_x = layout['roads'][0]['line'][0][0]
    px, py = (720 + x / 0.14 - 232) * s, (320 + z / 0.14 - 14) * s
    lane = (720 + lane_x / 0.14 - 232) * s
    paper, ink = (231, 221, 189), (26, 34, 29)
    d.line([(px, py), (lane, py)], fill=paper, width=round(9 * s))
    radius = 10 * s
    d.rounded_rectangle([px - radius, py - radius, px + radius, py + radius], radius=round(3 * s), fill=paper, outline=ink, width=round(1.4 * s))
    d.text((px, py), 'P', font=font(round(13 * s), MAP), fill=ink, anchor='mm')
    return full.resize((w, h), Image.LANCZOS)


def poster():
    im = Image.open(REF / '03.Crater Lake Poster.jpeg').convert('RGB')
    d = ImageDraw.Draw(im)
    # The first box: the Old Man of the Lake, a true story of Crater Lake in Oregon (nps.gov/crla).
    paper = im.getpixel((242, 742))
    d.rectangle([112, 588, 250, 663], fill=paper)
    ink = (28, 42, 58)
    d.text((114, 588), 'THE OLD MAN', font=font(17.5), fill=ink)
    d.text((114, 606), 'OF THE LAKE', font=font(17.5), fill=ink)
    small = font(14, PLAIN)
    for i, line in enumerate(('A log. Upright, afloat', 'since 1896. Tied up in', '1988: storms came.')):
        d.text((114, 624 + i * 13), line, font=small, fill=ink)
    # Its picture: the stump of a hemlock standing in deep blue water, and the rest of it below.
    big = Image.new('RGB', (280, 280), (236, 196, 134))
    b = ImageDraw.Draw(big)
    b.polygon([(0, 130), (0, 92), (60, 70), (120, 96), (190, 62), (280, 100), (280, 130)], fill=(92, 104, 122))
    b.rectangle([0, 128, 280, 280], fill=(28, 74, 138))
    b.polygon([(122, 128), (116, 280), (166, 280), (160, 128)], fill=(58, 92, 128))
    b.polygon([(120, 132), (124, 60), (132, 72), (138, 46), (148, 66), (156, 54), (162, 132)], fill=(150, 126, 100))
    b.line([(134, 76), (132, 130)], fill=(104, 84, 66), width=5)
    b.line([(149, 74), (150, 130)], fill=(104, 84, 66), width=4)
    b.ellipse([96, 122, 186, 142], outline=(196, 220, 236), width=5)
    mask = Image.new('L', (280, 280))
    ImageDraw.Draw(mask).ellipse([4, 4, 276, 276], fill=255)
    size = 59
    im.paste(big.resize((size, size), Image.LANCZOS), (75 - size // 2, 625 - size // 2), mask.resize((size, size), Image.LANCZOS))
    return im.resize(PARTS['poster'][2:], Image.LANCZOS)


def rug():
    """Cut out of its picture along its edge, and laid on its side."""
    im = Image.open(REF / '03.coiled braided rug.jpeg').convert('RGB')
    a = np.asarray(im).astype(float)
    # The floor is dark brown: red over blue, and nothing bright.
    soft = np.asarray(im.filter(ImageFilter.GaussianBlur(5))).astype(float)
    floor = (soft.max(2) < 125) & (soft[..., 0] > soft[..., 2] * 1.25)
    h, w = floor.shape
    # Its outline: how far out it reaches in each direction from the middle, made smooth.
    cx, cy = 426, 575
    turns = np.linspace(0, 2 * np.pi, 720, endpoint=False)
    far = []
    for t in turns:
        r = np.arange(200, 640)
        x, y = np.clip((cx + r * np.cos(t)).astype(int), 0, w - 1), np.clip((cy + r * np.sin(t)).astype(int), 0, h - 1)
        out = floor[y, x] | (cx + r * np.cos(t) >= w) | (cx + r * np.cos(t) < 0)
        run = np.convolve(out, np.ones(14), 'valid') >= 12
        far.append(r[np.argmax(run)] if run.any() else 0)
    far = np.array(far, float)
    # Where the light confuses it, it keeps to an oval.
    oval = 1 / ((np.abs(np.cos(turns)) / 340) ** 2.7 + (np.abs(np.sin(turns)) / 540) ** 2.7) ** (1 / 2.7)
    far = np.where(np.abs(far / oval - 1) < 0.05, far, oval * 0.985)
    k = np.array([np.mean(far.take(range(i - 9, i + 10), mode='wrap')) for i in range(720)]) - 6
    mask = Image.new('L', (w, h))
    ImageDraw.Draw(mask).polygon([(cx + r * np.cos(t), cy + r * np.sin(t)) for r, t in zip(k, turns)], fill=255)
    left, top, right, bottom = mask.getbbox()
    print('rug', mask.getbbox())
    lit = Image.fromarray((np.clip(a, 0, 255)).astype(np.uint8))
    lit.putalpha(mask)
    # Beyond its edge the colour goes on, so that no dark line shows.
    body = lit.crop((left, top, right, bottom)).rotate(90, expand=True).resize(PARTS['rug'][2:], Image.LANCZOS)
    return body


def make():
    sheet = Image.new('RGBA', (2048, 2048), (255, 255, 255, 255))
    for name, draw in (('map', map_), ('poster', poster)):
        sheet.paste(draw(), PARTS[name][:2])
    x, y, w, h = PARTS['rug']
    sheet.paste(Image.new('RGBA', (w, h), (190, 170, 160, 0)), (x, y))
    sheet.paste(rug(), (x, y))
    sheet.save(OUT, quality=86, method=6, exact=True)
    print(OUT.stat().st_size // 1024, 'KB')
    return sheet


if __name__ == '__main__':
    make()
