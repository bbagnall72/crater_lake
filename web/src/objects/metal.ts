import { DataTexture, EquirectangularReflectionMapping, LinearFilter, MeshStandardMaterial, SRGBColorSpace, Vector2, type Texture } from 'three';

/** What bare metal mirrors: a hazy sky over dry fields, with the sun in it. Very small, because nothing is seen sharply in it. */
function haze() {
  const [w, h] = [64, 32];
  const data = new Uint8Array(w * h * 4);
  for (let j = 0; j < h; j++) {
    const up = ((j + 0.5) / h - 0.5) * 2;
    for (let i = 0; i < w; i++) {
      const sun = Math.exp(-(((i - 40) / 3) ** 2 + ((j - 24) / 2.5) ** 2));
      const [r, g, b] = up > 0 ? [230 - 90 * up, 224 - 66 * up, 214 - 32 * up] : [104 + 60 * up, 84 + 50 * up, 58 + 34 * up];
      data.set([r + (255 - r) * sun, g + (255 - g) * sun, b + (250 - b) * sun, 255], (j * w + i) * 4);
    }
  }
  const texture = new DataTexture(data, w, h);
  texture.colorSpace = SRGBColorSpace;
  texture.mapping = EquirectangularReflectionMapping;
  texture.magFilter = texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
export const HAZE = haze();

/**
 * Paint for something of bare metal, from three pictures: its colours, the shape of its surface (`bumps`), and how rough (green)
 * and how much metal (blue) it is. tools/art makes them.
 */
export const metalPaint = ({ colors, bumps, surface }: Record<'colors' | 'bumps' | 'surface', Texture>) => new MeshStandardMaterial({
  map: colors, normalMap: bumps, roughnessMap: surface, metalnessMap: surface, metalness: 1, roughness: 1, normalScale: new Vector2(1.2, 1.2),
  envMap: HAZE, vertexColors: false,
});
