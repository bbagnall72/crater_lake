"""The plastic of the garbage bags in the campground, from the front, after docs/art_reference/03.garbage bag.jpeg. Run it in web/."""
import numpy as np
from PIL import Image, ImageFilter

WIDE, HIGH = 256, 512
source = Image.open('../docs/art_reference/03.garbage bag.jpeg').convert('RGB')
sheet = Image.new('RGB', (WIDE, HIGH * 2))
dots = np.asarray(source.crop((730, 32, 1000, 402))).astype(float)
# Green is where red is clearly lower than on the white table.
bag = dots[..., 0] < 150
rows = np.where(bag.sum(axis=1) > 12)[0]
out = np.zeros((HIGH, WIDE, 3))
edges = []
for y in range(rows[0], rows[-1] - 7):
    inside = np.where(bag[y])[0]
    edges.append((inside[0] + 4, inside[-1] - 6))
edges = np.array(edges)
# Every row is stretched from one edge of the bag to the other, so the model can take its share of the width.
for y in range(HIGH):
    at = y / (HIGH - 1) * (len(edges) - 1)
    low = min(int(at), len(edges) - 2)
    part = at - low
    for k, weight in ((low, 1 - part), (low + 1, part)):
        x = np.linspace(*edges[k], WIDE)
        for c in range(3):
            out[y, :, c] += weight * np.interp(x, np.arange(dots.shape[1]), dots[rows[0] + k, :, c])
green = Image.fromarray(out.clip(0, 255).astype('uint8')).filter(ImageFilter.UnsharpMask(1.2, 60, 2))
sheet.paste(green, (0, 0))
sheet.paste(green.convert('L').point(lambda v: int(v * 0.7)).convert('RGB'), (0, HIGH))
sheet.save('src/areas/campground/art/fabric.webp', quality=88, method=6)
