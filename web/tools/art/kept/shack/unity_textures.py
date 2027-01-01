"""Run from web with Blender's Python to generate the Unity roadside textures."""
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

art = Path("src/areas/roadside/art")
bakes = Path(__file__).resolve().parent
out = Path("../Assets/Game/CraterLake/Roadside/Art")
out.mkdir(parents=True, exist_ok=True)


def image(pixels, name):
    Image.fromarray(np.uint8(np.clip(pixels, 0, 1) * 255 + 0.5)).save(out / (name + ".png"), optimize=True)


def detail(source, name, size, strength, rough, spread, rng_channel=0):
    colour = Image.open(art / source).convert("RGB").resize(size, Image.Resampling.LANCZOS)
    rgb = np.asarray(colour, dtype=np.float32) / 255
    if name == "Wood":
        # Leave the deepest contrast to the modeled gaps and the grain normal.
        image(rgb * 0.82 + np.array([.092, .080, .060]), name)
    elif name != "Gravel":
        colour.save(out / (name + ".png"), optimize=True)
    height = np.asarray(colour.getchannel(rng_channel).filter(ImageFilter.GaussianBlur(0.55)), dtype=np.float32) / 255
    dx = (np.roll(height, 1, axis=1) - np.roll(height, -1, axis=1)) * strength
    dy = (np.roll(height, -1, axis=0) - np.roll(height, 1, axis=0)) * strength
    length = np.sqrt(1 + dx * dx + dy * dy)
    oxidation = np.maximum(0, rgb[:, :, 0] - rgb[:, :, 2])
    image(np.stack((0.5 + 0.5 * dx / length, 0.5 + 0.5 * dy / length,
                    rough + spread * (0.35 - height) + oxidation * 0.17), axis=-1), name + "Detail")


detail("boards.webp", "Wood", (512, 512), 3.1, 0.77, 0.24)
detail("tin.webp", "Tin", (512, 512), 3.8, 0.43, 0.54)
Image.open(art / "ground_detail.webp").convert("RGB").save(out / "GroundDetail.png", optimize=True)
detail("ground_detail.webp", "Gravel", (1024, 1024), 4.7, 0.84, 0.19)
for name in ("day", "room"):
    src = Image.open(bakes / ("shack-" + name + ".webp")).convert("RGB")
    src.resize((512, 512), Image.Resampling.LANCZOS).save(out / (name.capitalize() + "Bake.png"), optimize=True)

rng = np.random.default_rng(47)
width, height = 512, 256
cloud = np.zeros((height, width))
for cells, weight in [(8, 0.62), (19, 0.25), (40, 0.09), (81, 0.04)]:
    tile = rng.uniform(0, 255, (max(2, cells // 3), cells)).astype("uint8")
    wrapped = np.pad(tile, ((1, 1), (1, 1)), mode="wrap")
    field = Image.fromarray(wrapped).resize((width, height), Image.Resampling.BICUBIC,
                                            box=(1, 1, cells + 1, tile.shape[0] + 1))
    cloud += weight * np.asarray(field) / 255
u, v = np.meshgrid((np.arange(width) + .5) / width, (np.arange(height) + .5) / height)
up = np.cos(np.pi * v)
air = np.clip(up * 2.9, 0, 1)[..., None]
dusk = np.array([226, 218, 198]) / 255
zenith = np.array([153, 177, 207]) / 255
sky = dusk + (zenith - dusk) * air
cover = np.clip((cloud - .47) * 4.7, 0, .83) * np.clip(up * 9, 0, 1)
sky += (np.array([.923, .918, .90]) - sky) * cover[..., None]
hill = -.003 + .021 * (np.sin(u * np.pi * 6) + .65 * np.cos(u * np.pi * 14))
hills = np.stack((.55 + cloud * .16, .56 + cloud * .15, .51 + cloud * .13), axis=-1)
ground = np.array([.57, .46, .30]) + ((cloud - .5) * .18)[..., None]
image(np.where((up > hill)[..., None], sky, np.where((up > -.14)[..., None], hills, ground)), "Reflection")
# Sample a continuous cloud field on the sphere. Longitude and the pole do
# not enter the cloud function, and the vertical scale keeps the cirrus thin.
u, v = np.meshgrid((np.arange(2048) + .5) / 2048, (np.arange(1024) + .5) / 1024)
up = np.cos(np.pi * v)
x = np.sin(2 * np.pi * (u - .5)) * np.sin(np.pi * v)
z = np.cos(2 * np.pi * (u - .5)) * np.sin(np.pi * v)
cross, along = .82 * x + .57 * z, -.57 * x + .82 * z
lattice = rng.random((32, 32, 32)).astype(np.float32)


def noise(x, y, z):
    a, b, c = (np.floor(axis).astype(np.int32) for axis in (x, y, z))
    fx, fy, fz = (axis - low for axis, low in ((x, a), (y, b), (z, c)))
    fx, fy, fz = (t * t * (3 - 2 * t) for t in (fx, fy, fz))
    value = np.zeros_like(x)
    for i in range(2):
        for j in range(2):
            for k in range(2):
                value += lattice[(a+i) % 32, (b+j) % 32, (c+k) % 32] * (
                    (fx if i else 1-fx) * (fy if j else 1-fy) * (fz if k else 1-fz))
    return value


warp = noise(x * 4 + 7, up * 5, z * 4) - .5
cirrus = (.56 * noise(cross * 16 + warp, up * 23 + warp * 2, along * 6) +
          .29 * noise(cross * 33, up * 53 + warp * 2, along * 11) +
          .15 * noise(cross * 71, up * 113 + warp * 2, along * 24))
haze = np.exp(-np.maximum(0, up) * 5.1)
blue = np.array([183, 198, 218]) / 255
cream = np.array([232, 228, 214]) / 255
sky = blue + (cream - blue) * haze[..., None]
cover = np.clip((cirrus - .52) * 1.45, 0, .36) * np.clip(up * 19, 0, 1)
sky += (np.array([.924, .926, .929]) - sky) * cover[..., None]
# Keep the far side of the ground silhouette muted where the terrain ends.
below = np.clip(-up * 170, 0, 1)
below *= below * (3 - 2 * below)
sky += (np.array([.62, .56, .43]) - sky) * below[..., None]
image(sky, "Sky")

n = 128
x, y = np.meshgrid((np.arange(n) + .5) / n * 2 - 1, (np.arange(n) + .5) / n * 2 - 1)
r = np.hypot(x, y)
beam = np.clip((1 - r) / .53, 0, 1) ** 1.5 * (.83 + .11 * np.cos(10 * r) + .06 * np.cos(21 * r))
image(np.repeat(beam[..., None], 3, axis=-1), "Flashlight")
