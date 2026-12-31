import { SCREEN_HEIGHT, SCREEN_WIDTH, ScreenDrawing, type ScreenFrame } from './screenDrawing';

const canvas = new OffscreenCanvas(SCREEN_WIDTH, SCREEN_HEIGHT);
const drawing = new ScreenDrawing(canvas.getContext('2d')!);
self.onmessage = ({ data }: MessageEvent<ScreenFrame>) => {
  drawing.draw(data);
  const bitmap = canvas.transferToImageBitmap();
  self.postMessage(bitmap, { transfer: [bitmap] });
};
