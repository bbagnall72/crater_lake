export type ImageRequest = {
  source: string | ImageBitmap;
  flipY: boolean;
  premultiplyAlpha: boolean;
};

const UPLOAD_BYTES = 512 * 1024;
export interface ImageStrip { x: number; y: number; bitmap: ImageBitmap }
export type ImageUpload = ImageBitmap | ImageStrip[] | null;

self.onmessage = ({ data }: MessageEvent<{ index: number; request: ImageRequest }>) => {
  void decode(data.index, data.request);
};

async function decode(index: number, request: ImageRequest) {
  const { source, flipY, premultiplyAlpha } = request;
  let image: ImageBitmap | undefined;
  const strips: ImageStrip[] = [];
  const reply = (upload: ImageUpload, transfer: ImageBitmap[]) => self.postMessage({ index, upload }, { transfer });
  try {
    if (typeof source === 'string') {
      const response = await fetch(source);
      if (!response.ok) throw new Error(response.statusText);
      image = await createImageBitmap(await response.blob(), {
        imageOrientation: flipY ? 'flipY' : 'from-image',
        premultiplyAlpha: premultiplyAlpha ? 'premultiply' : 'none',
        colorSpaceConversion: 'none',
      });
    } else image = source;
    if (image.width * image.height * 4 <= UPLOAD_BYTES) {
      reply(image, [image]);
      image = undefined;
      return;
    }
    const width = Math.min(image.width, UPLOAD_BYTES / 4);
    const rows = Math.floor(UPLOAD_BYTES / (width * 4));
    for (let y = 0; y < image.height; y += rows) for (let x = 0; x < image.width; x += width) {
      const bitmap = await createImageBitmap(image, x, y, Math.min(width, image.width - x), Math.min(rows, image.height - y), {
        premultiplyAlpha: premultiplyAlpha ? 'premultiply' : 'none',
        colorSpaceConversion: 'none',
      });
      strips.push({ x, y, bitmap });
    }
    reply(strips, strips.map(({ bitmap }) => bitmap));
  } catch {
    for (const { bitmap } of strips) bitmap.close();
    reply(null, []);
  } finally {
    image?.close();
  }
}
