import { Vector3, type Camera } from 'three';
import { Panel } from '../engine/text';

/** A red dot and a running clock beside the frame rate, so that there is no doubt that it records. */
export class RecordingClock {
  private panel = new Panel({ width: 0.125, height: 0.052, line: 0.036, ink: '#ff4a3d', paper: 'rgba(16, 23, 27, 0.72)', centred: true, onTop: true });
  private corner = document.createElement('div');
  private started = 0;

  constructor(camera: Camera) {
    const { panel, corner } = this;
    panel.name = 'recording_clock';
    panel.position.set(-0.222, -0.208, -0.919);
    panel.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), panel.position.clone().negate().normalize());
    panel.material.depthTest = false;
    panel.material.forceSinglePass = true;
    panel.renderOrder = 980;
    camera.add(panel);
    corner.style.cssText = 'position:fixed;bottom:12px;left:48px;color:#ff4a3d;font:14px system-ui;text-shadow:0 1px 3px #000;pointer-events:none';
    document.body.append(corner);
    this.stop();
  }

  start() { this.started = performance.now(); this.panel.visible = true; this.corner.hidden = false; this.update(); }
  stop() { this.panel.visible = false; this.corner.hidden = true; }

  update() {
    const seconds = Math.floor((performance.now() - this.started) / 1000);
    const text = `● ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
    this.panel.write(text);
    if (this.corner.textContent !== text) this.corner.textContent = text;
  }
}
