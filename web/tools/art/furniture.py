"""Samples of the seat, stained wood, canvas and enamel from Brian's four views."""
from pathlib import Path
from PIL import Image

web = Path(__file__).resolve().parents[2]
sheet = Image.new('RGB', (512, 512), 'white')


def patch(name, crop, at, size):
    source = web.parent / 'docs/art_reference' / f'03.{name}.jpeg'
    sheet.paste(Image.open(source).crop(crop).resize(size, Image.Resampling.LANCZOS), at)


patch('wooden chair', (224, 184, 381, 315), (0, 0), (256, 256))
patch('wooden chair', (232, 457, 375, 489), (256, 0), (256, 96))
patch('battery.lamp', (708, 372, 797, 410), (256, 96), (256, 128))
patch('glam camping tent cot', (69, 175, 750, 343), (0, 256), (512, 256))
# Alternating warp and weft. At a distance the mipmaps blend them back into the cloth.
pixels = sheet.load()
for y in range(256, 512):
    for x in range(512):
        thread = (5 if x % 2 else -5) + (3 if (x // 2 + y) % 2 else -3)
        pixels[x, y] = tuple(max(0, min(255, c + thread)) for c in pixels[x, y])
sheet.save(web / 'src/art/furniture.webp', quality=93)
