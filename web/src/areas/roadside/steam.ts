import { CanvasTexture, Mesh, MeshBasicMaterial, PlaneGeometry, type Object3D } from 'three';
import type { Area } from '../../engine/area';
import { dice } from './layout';

/** A soft, uneven wisp. */
function wisp() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const g = canvas.getContext('2d')!;
  const roll = dice(3);
  for (let i = 0; i < 26; i++) {
    const [a, r] = [roll() * 6.28, roll() * 30];
    const [x, y, size] = [64 + Math.cos(a) * r, 64 + Math.sin(a) * r, 12 + roll() * 20];
    const soft = g.createRadialGradient(x, y, 0, x, y, size);
    soft.addColorStop(0, 'rgba(255,255,255,0.13)');
    soft.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = soft;
    g.fillRect(0, 0, 128, 128);
  }
  return new CanvasTexture(canvas);
}

/** Steam from the hot engine: a few soft wisps that grow, turn and fade. `on` says whether there is any now. */
export function addSteam(area: Area, truck: Object3D, on: () => boolean) {
  const map = wisp();
  const plane = new PlaneGeometry(1, 1);
  const puffs = [0, 1, 2, 3, 4].map((i) => {
    const material = new MeshBasicMaterial({ map, color: 0xf4f1ec, transparent: true, depthWrite: false });
    const puff = new Mesh(plane, material);
    puff.name = 'radiator_steam';
    puff.userData.at = i / 5;
    truck.add(puff);
    return puff;
  });
  area.onUpdate(() => {
    const show = on();
    puffs.forEach((puff, i) => {
      puff.visible = show;
      if (!show) return;
      const age = (area.time * 0.22 + puff.userData.at) % 1;
      puff.position.set(-0.42 + i * 0.2 + age * 0.3, 1.16 + age * 1.15, -2.3 + age * 0.45);
      puff.scale.setScalar(0.22 + age * 0.75);
      puff.material.opacity = Math.min(1, age * 6) * (1 - age) ** 1.4 * 0.85;
      puff.quaternion.copy(area.game.player.camera.getWorldQuaternion(puff.quaternion));
      puff.rotateZ(i * 1.3 + age * 0.7);
    });
  });
}
