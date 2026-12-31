"""Draw the tiling hide of the dream's reptiles: bright rounded scales in dark seams. Run from web/."""
import numpy as np
from PIL import Image

rng = np.random.default_rng(66)
size, cells = 256, 11
ys, xs = np.mgrid[0:size, 0:size] / size * cells
near = np.full((size, size), 9.)
second = near.copy()
tone = np.zeros((size, size))
for row in range(-1, cells+1):
    for column in range(-1, cells+1):
        seed = np.random.default_rng((row % cells)*97+(column % cells))
        jx, jy, shade = seed.uniform(-.24, .24), seed.uniform(-.24, .24), seed.uniform(.80, 1.)
        d = np.hypot(xs-column-.5-jx-.5*(row % 2)+.25, ys-row-.5-jy)
        closer = d < near
        second = np.where(closer, near, np.minimum(second, d))
        tone = np.where(closer, shade, tone)
        near = np.where(closer, d, near)
seam = np.clip((second-near)/.30, 0, 1)
dome = np.clip(1-near*.55, 0, 1)
grain = rng.normal(0, .025, near.shape)
picture = np.clip((.16+.84*seam**.7)*(.55+.45*dome)*tone+grain, 0, 1)
Image.fromarray((picture*255).astype('uint8')).save('src/areas/dream/art/reptile-scales.webp', quality=82)
