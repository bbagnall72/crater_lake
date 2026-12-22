import { AdditiveBlending, DirectionalLight, DoubleSide, Fog, Mesh, MeshBasicMaterial, RingGeometry, type Color } from 'three';
import type { Area } from '../../engine/area';

const HEIGHT = 60;
const RINGS = 4;

/** Rings of pale light race across the sky from the south and close in behind the hills, where the lake is. */
export async function skyPulse(area: Area) {
  const flash = new DirectionalLight(0xffc9a0, 0);
  flash.position.set(0, 10, 4);
  area.scene.add(flash);
  const rings = Array.from({ length: RINGS }, () => {
    const material = new MeshBasicMaterial({ color: 0xffd9b8, transparent: true, opacity: 0, side: DoubleSide, blending: AdditiveBlending, fog: false, depthWrite: false });
    const ring = new Mesh(new RingGeometry(0.86, 1, 64), material);
    ring.rotation.x = Math.PI / 2;
    area.scene.add(ring);
    return { ring, material };
  });
  const sky = area.scene.background as Color;
  const fog = area.scene.fog as Fog;
  const [calm, bright] = [sky.clone(), sky.clone().setHex(0xc98f7a)];
  area.sound.play('pulse');
  void area.say('pulse');
  await area.animate(7, (part) => {
    rings.forEach(({ ring, material }, i) => {
      const own = Math.max(0, Math.min(1, part * 1.5 - i * 0.14));
      ring.position.set(0, HEIGHT - own * 30, 70 - own * 210);
      ring.scale.setScalar(90 - own * 70);
      material.opacity = Math.sin(own * Math.PI) * 0.8;
    });
    const glow = Math.sin(part * Math.PI) ** 2;
    flash.intensity = glow * 3;
    flash.position.z = 60 - part * 120;
    sky.lerpColors(calm, bright, glow);
    fog.color.copy(sky);
  });
  rings.forEach(({ ring }) => ring.removeFromParent());
  flash.intensity = 0;
}
