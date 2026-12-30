"""Paint the dream's upper lake dome and near terrain from Brian's pictures."""
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates

REF = Path('../docs/art_reference')
ART = Path('src/areas/dream/art')


def read(name):
    return np.asarray(Image.open(REF / f'0A.{name}.jpeg').convert('RGB'), dtype=np.float32)


def save(name, pixels):
    image = Image.fromarray(np.clip(pixels, 0, 255).astype('uint8'))
    image.save(ART / f'{name}.webp', quality=91, method=6)


def sample(image, x, y):
    return np.stack([map_coordinates(channel, [y, x], order=1, mode='reflect')
                     for channel in np.moveaxis(image, -1, 0)], axis=-1)


def mix(a, b, weight):
    return a + (b - a) * np.clip(weight, 0, 1)[..., None]


def tile(image):
    h, w = image.shape[:2]
    y, x = np.mgrid[:h, :w]
    u = np.clip((np.abs(x - w/2) - w*.28) / (w*.22), 0, 1)
    v = np.clip((np.abs(y - h/2) - h*.28) / (h*.22), 0, 1)
    return mix(mix(image, np.roll(image, w//2, axis=1), u),
               mix(np.roll(image, h//2, axis=0), np.roll(image, (h//2, w//2), axis=(0, 1)), u), v)


lake = read('new lake island')
meadow = read('Dream.Meteorite')
backshore = read('tuba.mammoth.on.beach')
rng = np.random.default_rng(1734)

# Work in direction space, so the cloud sizes close up naturally at the zenith
# and the east/west join is continuous. The donor clouds come from both sides
# of the lake's sun. Rotated projections keep their lit edges off the same axis.
v, u = np.mgrid[:256, :1024]
az = (u + .5) / 1024 * 2*np.pi - np.pi
el = (v + .5) / 256 * np.pi/2
x, y, z = np.sin(az)*np.cos(el), np.sin(el), np.cos(az)*np.cos(el)
warp = rng.normal(0, 1, (22, 22, 22))


def weather(f, seed):
    return map_coordinates(warp, [x*f+10, y*f+seed, z*f+10], order=3, mode='wrap')


w = weather(4, 8)
a = weather(6.1, 11)
b = weather(12, 3)
west = sample(lake, 301 + 215*(.44*x + .89*z) + 11*w,
              90 + 85*(.74*x - .42*z - .41*y) + 5*a + 2*b)
east = sample(lake, 1065 + 195*(-.81*x + .48*z) + 12*a,
              75 + 78*(.41*x + .41*z - .81*y) + 7*w + 2*b)
wisps = sample(lake, 977 + 120*(x + z*.56) + 7*b,
               164 - 64*y + 37*z + 6*a + 2*b)
clouds = mix(west, east, .64 + 1.05*x - .79*z + .39*w)
clouds = mix(clouds, wisps, np.clip(-.04 + .75*z - .43*x + .25*a, 0, .85))
warmth = np.maximum(0, .27*x + .68*z - .28*y)**2
deep = 1 - .18*y - .14*np.maximum(0, -z)
clouds = clouds*deep[..., None] + warmth[..., None]*[32, 24, 13]
save('lake-dome', clouds)

# The meadow picture ends partway up the sky. Carry its blue and charcoal
# clouds overhead and place small stars in angular space beyond the picture.
night = np.asarray(Image.open(ART / 'meadow-matte.webp').convert('RGB'), dtype=np.float32)
bank = sample(night, 741 + 133*(.85*x+.51*z) + 7*a, 84 + 62*(z-y*.85) + 6*w)
drift = sample(night, 165 + 111*(.92*z-.36*x) + 8*w, 66 + 49*(x-y*.46) + 4*b)
nightfall = mix(bank, drift, .38 + .82*x - .63*z + .21*a)
veil = np.exp(-((.74*x+.48*z+.47*y)*4.4)**2) * np.clip(.72 + .43*b, .18, 1.0)
nightfall = nightfall*(.92-.24*y[..., None]) + veil[..., None]*[12, 14, 20]
for _ in range(1750):
    elevation, longitude = np.arcsin(rng.uniform(.13, .9997)), rng.uniform(-np.pi, np.pi)
    col, row = (longitude/(2*np.pi)+.5)*1024, elevation/(np.pi/2)*256
    stretch = min(8, 1/np.cos(elevation))
    for j in range(max(0, int(row)-1), min(256, int(row)+3)):
        k = np.arange(int(col-stretch*2), int(col+stretch*2)+1)
        intensity = np.exp(-((k+.5-col)/stretch)**2*2.3-(j+.5-row)**2*2.3)
        nightfall[j,k % 1024] += intensity[:,None] * rng.uniform(.22, 1)**3 * [54, 63, 75]
save('meadow-dome', nightfall)

# Fine grass detail from the reference hill, balanced toward the green half of
# the meadow. The larger gold patches are laid out in world space by the game.
base = tile(meadow[676:756, 135:455])
v, u = np.mgrid[:160, :160]
grain = base - gaussian_filter(base, (2.2, 2.2, 0))
grass = (.65*sample(grain, u*1.46 + v*.22, v*.52 + u*.16) +
         .35*sample(grain, 258 - u*.97 + v*.45, 67 - v*.55 + u*.17))
grass = np.array([63, 77, 32]) + tile(grass) * [.72, .83, .63]
save('meadow-grass', grass)

sand = backshore[1041:1103, 517:797]
sand = np.array([147, 131, 108]) + .84*(sand - gaussian_filter(sand, (3, 3, 0)))
sand = np.asarray(Image.fromarray(np.clip(tile(sand), 0, 255).astype('uint8')).resize((256, 64), Image.Resampling.LANCZOS))
save('dune-sand', sand)

# Four pine silhouettes with broken, drooping branch tiers. Give the branches
# the cool greens and the warm upper edges sampled behind the mammoth.
v, u = np.mgrid[:128, :64]
dx = (u-31.5)/31.5
h = 1-v/128
atlas = np.zeros((128, 256, 4), dtype='float32')
for i in range(4):
    pixels = sample(backshore, 813+u*.66+5*np.sin(v*.18+i), 679+v*.62+i*22)
    foliage = np.zeros_like(h)
    for j in range(7):
        apex = .995-j*.109 + rng.uniform(-.019, .019)
        length = .20+j*.013
        width = (.23+j*.104)*rng.uniform(.82, 1.12)
        branch = (apex-h)/length
        center = rng.uniform(-.13, .13)*branch + .045*np.sin(v*.08+i)
        ragged = .070*np.sin(u*.57+v*.72+i) + .04*np.sin(u*1.14-v*.26)
        edge = width*np.maximum(0, branch)**.73 - np.abs(dx-center) + ragged
        foliage = np.maximum(foliage, np.clip(edge*24, 0, 1)*(branch>=0)*(branch<1))
    trunk = (np.abs(dx+.025*np.sin(v*.05+i)) < .041) * (h<.66)
    light = np.clip(.74+.30*h + .13*np.sin(v*.48+i) + .08*np.sin(u*.42+v*.19), .6, 1)
    crowns = mix(pixels*[.44, .53, .48], pixels*[.68, .76, .63], light)
    crowns = mix(np.broadcast_to([43, 37, 27], crowns.shape), crowns, foliage)
    atlas[:, i*64:(i+1)*64] = np.dstack((crowns, 255*np.maximum(foliage, trunk)))
save('dune-pines', atlas)
