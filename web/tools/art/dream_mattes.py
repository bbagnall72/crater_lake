"""Extract Brian's photographs into the dream's projection plates. Run from web/."""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.ndimage import gaussian_filter, map_coordinates

REF = Path('../docs/art_reference')
ART = Path('src/areas/dream/art')
Y, X = np.mgrid[:756, :1344]


def read(name):
    return np.asarray(Image.open(REF / f'0A.{name}.jpeg').convert('RGB'), dtype=np.float32)


def sample(image, x, y):
    return np.stack([map_coordinates(channel, [y, x], order=1, mode='reflect')
                     for channel in np.moveaxis(image, -1, 0)], axis=-1)


def mix(a, b, amount):
    return a + (b - a) * np.clip(amount, 0, 1)[..., None]


def save(name, image, size, quality=88):
    pic = Image.fromarray(np.clip(image, 0, 255).astype('uint8'))
    pic.resize(size, Image.Resampling.LANCZOS).save(ART / f'{name}.webp', quality=quality, method=6)


def polygon(points, softness):
    mask = Image.new('L', (1344, 756))
    ImageDraw.Draw(mask).polygon(points, fill=255)
    return np.asarray(mask.filter(ImageFilter.GaussianBlur(softness)), dtype='float32') / 255


meteor = read('Dream.Meteorite')
strike = read('Meteorite.Strike')
# The two pictures share the landscape and most of the sky. Borrow the
# corresponding pixels up to the lit blast, then clone from its cool flank.
smoke = polygon([(120, 0), (429, 0), (521, 46), (666, 107), (802, 185),
                 (950, 235), (951, 317), (871, 358), (763, 321), (686, 253),
                 (565, 207), (462, 139), (311, 86)], 27)
clear = polygon([(0, 0), (392, 0), (442, 66), (394, 125), (0, 255)], 36)
donor_x = np.where(X < 509, 448 - X * .63, 1006 + (X - 550) * .32)
clone = sample(meteor, donor_x, Y + 8 * np.sin(X * .013))
clean = mix(meteor, mix(clone, strike, clear), smoke)
front = np.interp(X, [0, 160, 295, 326, 366, 455, 570, 662, 782, 920, 1100, 1344],
                  [442, 445, 446, 455, 447, 452, 455, 458, 451, 449, 445, 443])
save('meadow-matte', clean, (912, 513), 92)
save('meadow-mask', np.clip((Y - front + 2) / 4, 0, 1) * 255, (384, 216), 96)

# The fireball and its oblique plume, straightened around the core so that the
# card can be rolled into the trajectory. Keep the diffuse, dark smoke as well.
v, u = np.mgrid[0:224, 0:640]
along, cross = (u - 567) / .73, (v - 112) / .83
mx = 817 + along * .853 - cross * .522
my = 268 + along * .522 + cross * .853
fire = sample(meteor, mx, my)
delta = np.max(np.abs(fire - sample(clean, mx, my)), axis=-1)
silhouette = np.clip((96 - abs(cross)) / 42, 0, 1) * np.clip((90 - along) / 40, 0, 1)
alpha = silhouette * np.clip(delta / 70 + .19, 0, 1)
alpha *= np.minimum(1, np.minimum(u, 639 - u) / 11)
save('meteor', np.dstack((fire, 255 * alpha)), (512, 180))

# Base, rising column, toroidal ring, cap. The coordinates are also the projection
# coordinates used for the animated cards. Hand masks retain the darker smoke.
ash = np.maximum(0, strike - clean)
warm = np.clip((ash[..., 0] + .35 * ash[..., 1] - 17) / 87, 0, 1)
cap = polygon([(510, 196), (526, 153), (552, 121), (574, 93), (627, 72), (665, 82),
               (706, 69), (747, 85), (764, 117), (802, 118), (819, 159), (835, 182),
               (825, 226), (806, 256), (762, 270), (720, 249), (616, 277), (552, 257)], 11)
stem = polygon([(601, 224), (735, 224), (737, 284), (760, 322), (738, 361), (741, 397),
                (776, 441), (565, 450), (608, 381), (608, 351), (590, 317), (615, 271)], 11)
base = polygon([(367, 449), (451, 421), (490, 413), (528, 378), (576, 398), (608, 421),
                (737, 414), (781, 378), (821, 398), (848, 420), (954, 455), (946, 476),
                (778, 479), (650, 488), (507, 476)], 12)
ellipse = np.hypot((X - 677) / 298, (Y - 194) / 58)
ring = np.exp(-((ellipse - 1) / .20) ** 2) * (1 - .98 * cap)
for name, bounds, mask, size in [
    ('cap', (492, 58, 848, 288), cap, (272, 176)),
    ('ring', (334, 113, 1023, 277), ring, (416, 100)),
    ('stem', (552, 205, 789, 460), stem, (168, 180)),
    ('base', (348, 365, 972, 500), base, (352, 76)),
]:
    l, t, r, b = bounds
    edge = np.minimum.reduce([X - l, r - 1 - X, Y - t, b - 1 - Y])
    alpha = mask * np.clip(edge / 8, 0, 1) * (.42 + .58 * warm)
    if name == 'ring':
        alpha *= warm * .88
    save(name, np.dstack((strike, alpha * 255))[t:b, l:r], size)

lake = read('new lake island')
ridge = np.interp(X, [0, 25, 56, 83, 98, 108, 119, 137, 152, 169, 192, 208, 229, 253, 287,
                     315, 351, 392, 430, 469, 502, 522, 548, 587, 621, 669, 706, 762, 817, 832,
                     864, 894, 909, 921, 937, 960, 987, 1009, 1047, 1098, 1130, 1150, 1184,
                     1205, 1240, 1260, 1305, 1344],
                  [215, 211, 204, 189, 195, 201, 194, 214, 228, 238, 227, 232, 241, 245, 257,
                   259, 271, 278, 283, 282, 293, 283, 294, 286, 285, 280, 273, 266, 275, 289,
                   310, 319, 304, 316, 317, 330, 333, 332, 342, 347, 352, 343, 342,
                   355, 360, 366, 375, 375])
foot = np.interp(X, [0, 108, 209, 318, 430, 522, 670, 841, 923, 1091, 1220, 1344],
                 [403, 393, 387, 383, 374, 376, 380, 383, 389, 398, 407, 412])
# Inpaint underneath the island from neighbouring strips. The central relief
# covers the corresponding part of the shore from the player's starting view.
island = polygon([(277, 399), (335, 386), (428, 385), (488, 371), (534, 359),
                  (577, 333), (611, 318), (648, 313), (686, 315), (728, 338),
                  (761, 358), (800, 379), (831, 389), (858, 420), (787, 426),
                  (673, 434), (547, 431), (459, 423), (385, 426), (373, 416),
                  (408, 412), (391, 404), (337, 407)], 1.6)
behind = sample(lake, 874 + (X - 550) * .41, Y + 4)
wall = mix(lake, behind, gaussian_filter(island, 3))
wall_water = sample(lake, X, 440 + 11 * np.sin(X * .018) + (Y - foot) * .52)
wall = mix(wall, wall_water, (Y - foot + 2) / 11)
wall_alpha = np.clip((Y - ridge + 1) / 2.5, 0, 1)
save('crater-wall', np.dstack((wall, wall_alpha * 255))[178:434], (896, 170))

below_ridge = np.maximum(0, Y - ridge + 6)
cloud_donor = sample(lake, X + 6 * np.sin(Y * .033), np.maximum(18, ridge - 8 - below_ridge * .82))
sky = mix(lake, gaussian_filter(cloud_donor, (7, 13, 0)), (Y - ridge + 8) / 7)
save('lake-sky', sky[:392], (896, 262))
save('island-relief', np.dstack((lake, 255 * island))[305:438, 259:873], (480, 104))


def tile(strip):
    """Cross-fade shifted pixels at each border without making a mirror axis."""
    h, w = strip.shape[:2]
    y, x = np.mgrid[:h, :w]
    edge_x = np.clip((abs(x - w/2) - w*.30) / (w*.20), 0, 1)
    edge_y = np.clip((abs(y - h/2) - h*.30) / (h*.20), 0, 1)
    a = mix(strip, np.roll(strip, w // 2, axis=1), edge_x * edge_x)
    return mix(a, np.roll(a, h // 2, axis=0), edge_y * edge_y)


save('pebbles', tile(lake[685:756, 110:416]), (304, 72), 93)
reflection = sample(lake, X, np.maximum(Y, 435 + 3 * np.sin(X * .01)))
save('lake-reflection', reflection[425:652], (672, 118))
save('lake-ripple', tile(lake[472:607, 973:1237]), (256, 128))
save('meadow-grass', tile(meteor[685:756, 118:497]), (320, 64))

# Cut irregular crowns from the forest atlas and the photographed hill.
forest = np.asarray(Image.open('src/nature/art/forest.webp').convert('RGB'), dtype='float32')
atlas = np.zeros((136, 384, 4), dtype='float32')
cy, cx = np.mgrid[:136, :96]
for i, (center, width, rise) in enumerate([(120, 47, 95), (300, 44, 105), (194, 44, 82), (345, 46, 101)]):
    sx = (center + (cx - 48) * .91) * forest.shape[1] / 384
    sy = (cy + 11) * forest.shape[0] / 165
    pixels = sample(forest, sx, sy)
    if i > 1:
        px = (382 if i == 2 else 1032) + (cx - 48) * .66
        py = (468 if i == 2 else 462) + (cy - 20) * .36
        pixels = mix(pixels, sample(meteor, px, py), .65 * np.exp(-((cy - 48) / 45) ** 2))
    trunk = (cx - (48 + 2 * np.sin(cy * .045))) / (4 + cy * .021)
    crown = np.hypot((cx - 48 + 7 * np.sin((cy + i * 13) * .057)) / width, (cy - 52) / (rise * .49))
    tufts = .077 * np.sin(cx * .48 + cy * .24) + .059 * np.sin(cy * .47 - cx * .18)
    alpha = np.maximum(np.clip((1 - crown + tufts) * 15, 0, 1),
                       np.clip((1 - abs(trunk)) * 4, 0, 1) * np.clip((cy - 56) / 21, 0, 1))
    atlas[:, i*96:(i+1)*96] = np.dstack((pixels, 255 * alpha))
save('dream-trees', atlas, (384, 136), 92)
for name, source, size in [
    ('dream-canvas', 'areas/campground/art/gear.webp', (640, 320)),
    ('dream-furniture', 'art/furniture.webp', (256, 256)),
    ('dream-trailers', 'areas/campground/art/buildings.webp', (512, 256)),
    ('dream-crow', 'areas/lake-road/art/things.webp', (320, 160)),
    ('dream-truck', 'art/sheet.webp', (256, 256)),
]:
    image = Image.open(Path('src') / source)
    image.resize(size, Image.Resampling.LANCZOS).save(ART / f'{name}.webp', quality=94, method=6)

# Orthographic projections onto a longitude/latitude atlas. Each pixel prefers
# the photograph that sees it most directly. The centre of the face is front-only.
moon = read('Moon.Man')
v, u = np.mgrid[0:320, 0:640]
lon = (u + .5) / 640 * 2 * np.pi - np.pi
lat = (v + .5) / 320 * np.pi
x, y, z = np.sin(lat) * np.sin(lon), np.cos(lat), np.sin(lat) * np.cos(lon)
rgb = np.zeros((320, 640, 3), dtype='float32')
total = np.zeros((320, 640), dtype='float32')
for normal, horizontal, vertical, h, k in [
    (z, x, y, 262, 189), (-z, -x, y, 672, 189),
    (x, -z, y, 1081, 189), (-x, z, y, 262, 554),
    (y, x, z, 672, 554), (-y, x, z, 1081, 554),
]:
    weight = np.maximum(0, normal) ** 9
    if h != 262 or k != 189:
        weight *= 1 - np.clip((z - .67) * 10, 0, 1)
    pixels = sample(moon, h + 150 * horizontal, k - 150 * vertical)
    rgb += pixels * weight[..., None]
    total += weight
save('moon-face', rgb / total[..., None], (640, 320), 94)

# Keep only the fibres from the reference coats. The mesh paint supplies the
# species colours and broad shading, including the pale throats and dark legs.
def coat_detail(name, patch, size, blur, contrast):
    grey = patch @ np.array([.24, .68, .08])
    detail = grey - gaussian_filter(grey, blur)
    detail = np.clip(127.5 + detail * contrast, 25, 230)
    save(name, tile(np.repeat(detail[..., None], 3, axis=2)), size, 94)


parade = read('animals.flying.past')
coat_detail('parade-coat', parade[477:506, 339:365], (128, 128), 2.1, 8.)
mammoth = read('tuba.mammoth.on.beach')
coat_detail('mammoth-wool', mammoth[529:740, 553:694], (192, 256), 4.1, 5.)
