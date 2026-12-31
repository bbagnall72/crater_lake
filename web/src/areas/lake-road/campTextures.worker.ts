export interface ImageRequest {
  url: string;
  flipY: boolean;
  premultiplyAlpha: boolean;
}

self.onmessage = async ({ data }: MessageEvent<ImageRequest[]>) => {
  const bitmaps = await Promise.all(data.map(async ({ url, flipY, premultiplyAlpha }) => {
    try {
      const response = await fetch(url);
      if (!response.ok) return null;
      return await createImageBitmap(await response.blob(), {
        imageOrientation: flipY ? 'flipY' : 'from-image',
        premultiplyAlpha: premultiplyAlpha ? 'premultiply' : 'none',
        colorSpaceConversion: 'none',
      });
    } catch {
      return null;
    }
  }));
  self.postMessage(bitmaps, { transfer: bitmaps.filter((bitmap) => bitmap !== null) });
};
