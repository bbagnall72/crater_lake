"""Unwrap the widow's front and back photographs onto rings and pack the trailer atlas."""
from pathlib import Path
import numpy as np
from PIL import Image

WEB = Path(__file__).resolve().parents[2]
REFERENCE = WEB.parent / 'docs/art_reference'
atlas = Image.new('RGB', (1024, 1024), 'white')


def photo(name):
    return Image.open(REFERENCE / f'03.{name}.jpeg').convert('RGB')


front, back, top = [photo('Widower' + name) for name in [' front', '.back', '.top']]


def wrap(rect, front_rows, back_rows):
    """Rows give image y, centre x and safe half-width, from top to bottom."""
    x, y, w, h = rect
    f, b = np.asarray(front), np.asarray(back)
    angle = np.linspace(0, 2 * np.pi, w)
    s = np.sin(angle)
    # The side blends both views. Looking at the rear reverses left and right.
    blend = np.clip(.5 + np.cos(angle) * 1.65, 0, 1)[:, None]
    t = np.linspace(0, 1, h)
    layers = []
    for im, rows, sign in [(f, front_rows, -1), (b, back_rows, 1)]:
        at, cy, cx, hx = np.array(rows).T
        yy, xx, dx = [np.interp(t, at, a) for a in (cy, cx, hx)]
        layers.append(im[np.rint(yy).astype(int)[:, None],
                         np.rint(xx[:, None] + dx[:, None] * s * sign).astype(int)])
    atlas.paste(Image.fromarray(np.uint8(layers[0] * (1-blend) + layers[1] * blend)), (x, y))


wrap((4, 4, 392, 456),
     [(0, 309, 432, 30), (.1, 360, 432, 104), (.22, 459, 432, 106), (.65, 750, 432, 119), (1, 959, 432, 133)],
     [(0, 287, 432, 30), (.1, 325, 432, 92), (.22, 419, 432, 102), (.65, 725, 432, 116), (1, 935, 432, 129)])
wrap((4, 468, 392, 208),
     [(0, 109, 432, 15), (.14, 129, 432, 57), (.34, 161, 432, 54), (.5, 192, 432, 54), (.74, 229, 432, 46), (1, 267, 432, 21)],
     [(0, 139, 432, 15), (.14, 149, 432, 41), (.34, 174, 432, 56), (.5, 196, 432, 55), (.60, 232, 432, 50), (.74, 255, 432, 39), (.82, 272, 432, 27), (1, 281, 432, 26)])


def patch(im, bounds, rect):
    x, y, w, h = rect
    atlas.paste(im.crop(bounds).resize((w, h), Image.Resampling.LANCZOS), (x, y))


patch(back, (165, 350, 302, 389), (4, 686, 196, 80))
patch(front, (84, 528, 112, 543), (208, 686, 80, 80))
patch(front, (373, 1054, 397, 1078), (296, 686, 80, 80))
patch(top, (552, 308, 598, 330), (4, 774, 140, 70))
patch(top, (547, 315, 553, 331), (152, 774, 80, 70))

# The crop boundaries follow the outer edges of the frames.
for name, bounds, rect in [
    ('WWII.photo', (53, 98, 811, 1072), (408, 4, 216, 278)),
    ('Wedding.photo', (204, 107, 1339, 1055), (632, 4, 352, 294)),
    ('family photo', (202, 108, 1344, 1057), (632, 306, 352, 292)),
    ('husband.photo', (73, 101, 790, 1074), (408, 306, 216, 292)),
]:
    im = photo(name)
    if im.width == 1152:
        bounds = tuple(round(v * 1152 / 1536) for v in bounds)
    patch(im, bounds, rect)

# Narrow varnished boards, with grain and dark joints.
u, v = np.meshgrid(np.arange(252), np.arange(384))
grain = np.sin(u * .39 + .35 * np.sin(v * .031 + u * .42)) + .55 * np.sin(u * 1.8 + .65 * np.sin(v * .055))
shade = .92 + .052 * grain + .08 * np.cos(u * .11) - .18 * (u % 42 < 2)
wood = np.uint8(np.clip(shade[:, :, None] * np.array([156, 107, 72]), 0, 255))
atlas.paste(Image.fromarray(wood), (408, 610))
atlas.save(WEB / 'src/areas/campground/widow.webp', quality=91, method=6)
