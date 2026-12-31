import { Texture, Vector2, type WebGLRenderer } from 'three';
import type { ImageRequest, ImageUpload } from './campTextures.worker';

const UPLOAD_BYTES = 512 * 1024;
const DECODE_AHEAD = 2;

// A source can have multiple Three.js samplers. Decode per upload so the strips
// can be closed as soon as they have been submitted.
export function* uploadCampTextures(renderer: WebGLRenderer, textures: Set<Texture>): Generator<string> {
  const decoded: (ImageUpload | undefined)[] = [];
  const targets: Texture[] = [];
  const worker = new Worker(new URL('./campTextures.worker.ts', import.meta.url), { type: 'module' });
  const source = new Texture();
  const offset = new Vector2();
  let failed = false, closed = false;
  worker.onmessage = ({ data }: MessageEvent<{ index: number; upload: ImageUpload }>) => { decoded[data.index] = data.upload; };
  worker.onerror = () => { failed = true; };
  try {
    for (const texture of textures) {
      if (renderer.properties.has(texture)) continue;
      const image = texture.image as TexImageSource | undefined;
      if (!image || !('width' in image) || !image.width || !image.height) continue;
      targets.push(texture);
      yield 'collecting upload sources';
    }
    const decode = (index: number) => {
      const texture = targets[index];
      const image = texture.image as TexImageSource;
      const { flipY, premultiplyAlpha } = texture;
      const send = (source: ImageRequest['source']) => {
        if (closed) {
          if (source instanceof ImageBitmap) source.close();
          return;
        }
        worker.postMessage({ index, request: { source, flipY, premultiplyAlpha } }, source instanceof ImageBitmap ? [source] : []);
      };
      if (image instanceof HTMLImageElement && image.currentSrc) send(image.currentSrc);
      else if ('width' in image && image.width * image.height * 4 > UPLOAD_BYTES) {
        void createImageBitmap(image, {
          imageOrientation: flipY ? 'flipY' : 'from-image',
          premultiplyAlpha: premultiplyAlpha ? 'premultiply' : 'none',
          colorSpaceConversion: 'none',
        }).then(send, () => { decoded[index] = null; });
      } else decoded[index] = null;
    };
    for (let index = 0; index < Math.min(DECODE_AHEAD, targets.length); index++) decode(index);
    for (let index = 0; index < targets.length; index++) {
      while (decoded[index] === undefined && !failed) yield 'decoding textures';
      const texture = targets[index];
      const upload = decoded[index];
      if (!Array.isArray(upload)) {
        yield 'uploading textures';
        if (upload) {
          const image = texture.image;
          texture.image = upload;
          renderer.initTexture(texture);
          texture.image = image;
          upload.close();
          decoded[index] = null;
        } else renderer.initTexture(texture);
      } else {
        const { source: pixels, mipmapsAutoUpdate } = texture;
        // Allocate all levels, then keep the original CPU source for future
        // uploads after a context restore. No pixels are submitted by initTexture.
        yield 'uploading texture strips';
        try {
          pixels.dataReady = false;
          renderer.initTexture(texture);
        } finally {
          pixels.dataReady = true;
        }
        for (let i = 0; i < upload.length; i++) {
          const { x, y, bitmap } = upload[i];
          yield 'uploading texture strips';
          source.image = bitmap;
          offset.set(x, y);
          try {
            texture.mipmapsAutoUpdate = mipmapsAutoUpdate && i === upload.length - 1;
            renderer.copyTextureToTexture(source, texture, null, offset);
          } finally {
            texture.mipmapsAutoUpdate = mipmapsAutoUpdate;
            bitmap.close();
          }
        }
        decoded[index] = null;
      }
      if (index + DECODE_AHEAD < targets.length && !failed) decode(index + DECODE_AHEAD);
    }
  } finally {
    closed = true;
    worker.terminate();
    for (const upload of decoded) {
      if (Array.isArray(upload)) for (const { bitmap } of upload) bitmap.close();
      else upload?.close();
    }
  }
}
