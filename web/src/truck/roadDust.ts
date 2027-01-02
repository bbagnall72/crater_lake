import { BufferAttribute, BufferGeometry, CanvasTexture, Points, PointsMaterial, type Matrix4, type Vector3 } from 'three';
import type { Area } from '../engine/area';

const MOST = 24;
const LIFE = 0.72;

/** A single draw for the loose dirt lifted around the tyres. */
export class RoadDust {
  private positions = new BufferAttribute(new Float32Array(MOST * 3), 3);
  private opacity = new BufferAttribute(new Float32Array(MOST), 1);
  private puffs = Array.from({ length: MOST }, () => ({ left: 0, x: 0, y: 0, z: 0, dx: 0, dz: 0 }));
  private next = 0;
  private cloud: Points;

  constructor(area: Area) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 32;
    const ctx = canvas.getContext('2d')!;
    const soft = ctx.createRadialGradient(16, 16, 1, 16, 16, 15);
    soft.addColorStop(0, '#fff');
    soft.addColorStop(0.58, '#ffffff70');
    soft.addColorStop(1, '#ffffff00');
    ctx.fillStyle = soft;
    ctx.fillRect(0, 0, 32, 32);
    const material = new PointsMaterial({ color: 0xc4ac8c, map: new CanvasTexture(canvas), size: 0.73, depthWrite: false, transparent: true });
    material.onBeforeCompile = (shader) => {
      shader.vertexShader = 'attribute float dustOpacity; varying float vDustOpacity;\n' + shader.vertexShader
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvDustOpacity = dustOpacity;');
      shader.fragmentShader = 'varying float vDustOpacity;\n' + shader.fragmentShader
        .replace('#include <map_particle_fragment>', '#include <map_particle_fragment>\ndiffuseColor.a *= vDustOpacity;');
    };
    const geometry = new BufferGeometry().setAttribute('position', this.positions).setAttribute('dustOpacity', this.opacity);
    this.cloud = new Points(geometry, material);
    this.cloud.name = 'tyre_dust';
    this.cloud.frustumCulled = false;
    this.cloud.visible = false;
    area.scene.add(this.cloud);
    area.onUpdate((dt) => this.update(dt));
  }

  transfer(area: Area, transform: Matrix4) {
    this.cloud.applyMatrix4(transform);
    area.scene.add(this.cloud);
    area.onUpdate((dt) => this.update(dt));
  }

  puff(at: Vector3, dx: number, dz: number) {
    const puff = this.puffs[this.next];
    this.next = (this.next + 1) % MOST;
    puff.left = LIFE;
    puff.x = at.x + (Math.random() - 0.5) * 0.22;
    puff.y = at.y;
    puff.z = at.z + (Math.random() - 0.5) * 0.22;
    puff.dx = dx * 0.5 + (Math.random() - 0.5) * 0.65;
    puff.dz = dz * 0.5 + (Math.random() - 0.5) * 0.65;
    this.cloud.visible = true;
  }

  private update(dt: number) {
    if (!this.cloud.visible) return;
    let shown = false;
    this.puffs.forEach((puff, i) => {
      puff.left = Math.max(0, puff.left - dt);
      if (puff.left) {
        shown = true;
        puff.x += puff.dx * dt;
        puff.y += (0.27 + 0.26 * puff.left / LIFE) * dt;
        puff.z += puff.dz * dt;
        this.positions.setXYZ(i, puff.x, puff.y, puff.z);
      }
      this.opacity.setX(i, 0.72 * Math.sin(Math.PI * (puff.left / LIFE) ** 0.65));
    });
    this.cloud.visible = shown;
    this.positions.needsUpdate = this.opacity.needsUpdate = true;
  }
}
