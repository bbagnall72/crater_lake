import { CanvasTexture, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace } from 'three';
import { SCREEN_HEIGHT, SCREEN_WIDTH, ScreenDrawing, stops, type ScreenFrame } from './screenDrawing';

export const AUTO_CONTROL = { at: [0.004, 0.080, 0.002], size: [0.062, 0.016] } as const;

/** One backlit panel. A negative volume selects navigation. */
export class TruckScreen extends Mesh<PlaneGeometry, MeshBasicMaterial> {
  private ctx: CanvasRenderingContext2D;
  private drawing: ScreenDrawing;
  private worker?: Worker;
  private pending?: ScreenFrame;
  private drawingOnWorker = false;
  private canUseWorker = typeof OffscreenCanvas !== 'undefined';
  volume = -1;
  station = '';
  title = '';
  needle = 20;
  private auto: boolean | null = null;

  constructor(private stop: keyof typeof stops) {
    const canvas = document.createElement('canvas');
    canvas.width = SCREEN_WIDTH;
    canvas.height = SCREEN_HEIGHT;
    const map = new CanvasTexture(canvas);
    map.colorSpace = SRGBColorSpace;
    super(new PlaneGeometry(0.242, 0.178), new MeshBasicMaterial({ map, fog: false }));
    this.ctx = canvas.getContext('2d')!;
    this.drawing = new ScreenDrawing(this.ctx);
    this.position.set(0.024, 0.081, 0.0125);
    this.drawing.draw(this.frame());
    this.geometry.addEventListener('dispose', () => this.worker?.terminate());
  }

  get destination() { return stops[this.stop].label; }

  moveTo(stop: keyof typeof stops) {
    if (stop === this.stop) return;
    this.stop = stop;
    this.show(this.volume, this.station, this.title, this.needle);
  }

  setAuto(on: boolean) {
    if (this.auto === on) return;
    this.auto = on;
    this.show(this.volume, this.station, this.title, this.needle);
  }

  show(volume = -1, station = '', title = '', needle = 20) {
    this.volume = volume;
    this.station = station;
    this.title = title;
    this.needle = needle;
    this.pending = this.frame();
    this.draw();
  }

  private frame(): ScreenFrame {
    return { stop: this.stop, auto: this.auto, volume: this.volume, station: this.station, title: this.title, needle: this.needle };
  }

  private draw() {
    if (!this.pending || this.drawingOnWorker) return;
    const frame = this.pending;
    this.pending = undefined;
    if (!this.canUseWorker) {
      this.drawing.draw(frame);
      this.material.map!.needsUpdate = true;
      return;
    }
    if (!this.worker) {
      const worker = this.worker = new Worker(new URL('./screen.worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data }: MessageEvent<ImageBitmap>) => {
        this.ctx.drawImage(data, 0, 0);
        data.close();
        this.material.map!.needsUpdate = true;
        this.drawingOnWorker = false;
        this.draw();
      };
      worker.onerror = () => {
        worker.terminate();
        this.worker = undefined;
        this.canUseWorker = this.drawingOnWorker = false;
        this.pending = this.frame();
        this.draw();
      };
    }
    this.drawingOnWorker = true;
    this.worker.postMessage(frame);
  }
}
