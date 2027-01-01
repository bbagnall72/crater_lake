import { Vector3, type Camera } from 'three';
import { settings } from './settings';
import { Panel } from './text';

/** A small view-fixed readout, sampled at half-second intervals. */
export class FrameRate {
  private panel: Panel;

  private corner = document.createElement('div');
  private frames = 0;
  private elapsed = 0;

  constructor(camera: Camera, private stats?: () => string) {
    this.panel = new Panel({ width: stats ? 0.79 : 0.09, height: 0.052, line: stats ? 0.026 : 0.038,
      ink: '#b3bec0', paper: 'rgba(16, 23, 27, 0.52)', centred: true, onTop: true });
    const { panel, corner } = this;
    panel.name = 'frame_rate';
    panel.position.set(-0.335, -0.208, -0.919);
    panel.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), panel.position.clone().negate().normalize());
    panel.material.depthTest = false;
    panel.material.forceSinglePass = true;
    panel.renderOrder = 980;
    panel.visible = false;
    camera.add(panel);

    corner.id = 'frame-rate';
    corner.hidden = true;
    corner.style.cssText = 'position:fixed;bottom:12px;left:12px;color:#aeb9bc;font:14px system-ui;text-shadow:0 1px 3px #000;pointer-events:none';
    document.body.append(corner);
  }

  update(seconds: number, playing: boolean, vr: boolean, frames = 1) {
    const show = playing && settings.fps;
    const { panel, corner } = this;
    if (this.stats && show && vr && !panel.visible) {
      panel.position.set(0, 0.46, -0.919);
      panel.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), panel.position.clone().negate().normalize());
    }
    panel.visible = show && vr;
    const hideCorner = !show || vr;
    if (corner.hidden !== hideCorner) corner.hidden = hideCorner;
    if (!show) {
      this.frames = this.elapsed = 0;
      return;
    }
    if (seconds <= 0) return;
    this.frames += frames;
    this.elapsed += seconds;
    if (this.elapsed < 0.5) return;
    const number = String(Math.round(this.frames / this.elapsed));
    const metrics = this.stats?.();
    const label = metrics ? `${number} FPS   ${metrics}` : number;
    panel.write(label);
    if (corner.textContent !== label) corner.textContent = label;
    this.frames = this.elapsed = 0;
  }
}
