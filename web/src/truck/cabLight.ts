import { PointLight, type Object3D } from 'three';

const DELAY = 8;

export class CabLight {
  private lamp = new PointLight(0xffcc90, 0, 2.3, 2);
  remaining = 0;

  constructor(cab: Object3D) {
    this.lamp.position.set(0, 1.7, -0.08);
    cab.add(this.lamp);
  }

  resume(seconds: number) {
    this.remaining = seconds;
    this.lamp.intensity = 3 * Math.min(1, seconds / 0.7);
  }

  update(dt: number, on = false) {
    if (on || this.remaining > 0) this.resume(on ? DELAY : Math.max(0, this.remaining - dt));
  }
}
