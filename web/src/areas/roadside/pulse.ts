import { AdditiveBlending, Color, DoubleSide, Fog, Mesh, MeshBasicMaterial, RingGeometry, Vector3 } from 'three';
import type { Area } from '../../engine/area';
import type { Daylight } from '../../engine/paint';

const HEIGHT = 60;
const RINGS = 4;

/**
 * The afternoon goes dark, as in an eclipse. Rings of pale light race across the sky from the south and close in behind the
 * hills, where the lake is. Then the daylight comes back. `middle` is the place on the ground that they pass over.
 */
export async function skyPulse(area: Area, daylight: Pick<Daylight, 'set'>, middle = new Vector3()) {
  const rings = Array.from({ length: RINGS }, () => {
    const material = new MeshBasicMaterial({ color: 0xffd9b8, transparent: true, opacity: 0, side: DoubleSide, blending: AdditiveBlending, fog: false, depthWrite: false });
    const ring = new Mesh(new RingGeometry(0.86, 1, 64), material);
    ring.rotation.x = Math.PI / 2;
    ring.renderOrder = 11; // after the sky
    area.scene.add(ring);
    return { ring, material };
  });
  const fog = area.scene.fog as Fog;
  const day = fog.color.clone();
  const [white, night, tint] = [new Color(1, 1, 1), new Color(0.62, 0.72, 1), new Color()];
  /** 1 is day, and `warm` is the light of the rings themselves. */
  const light = (part: number, warm: number) => {
    tint.lerpColors(night, white, part);
    tint.r += warm * 0.9;
    tint.g += warm * 0.35;
    const strength = 0.13 + 0.87 * part;
    daylight.set(strength, tint);
    area.dim(strength + warm * 0.2);
    fog.color.copy(day).multiply(tint).multiplyScalar(strength);
  };
  await area.animate(1.8, (part) => light(1 - part * part * (3 - 2 * part), 0));
  area.sound.play('pulse');
  void area.say('pulse');
  await area.animate(7, (part) => {
    rings.forEach(({ ring, material }, i) => {
      const own = Math.max(0, Math.min(1, part * 1.5 - i * 0.14));
      ring.position.set(0, HEIGHT - own * 30, 70 - own * 210).add(middle);
      ring.scale.setScalar(90 - own * 70);
      material.opacity = Math.sin(own * Math.PI) * 0.8;
    });
    light(Math.max(0, (part - 0.8) / 0.2) ** 2, Math.sin(part * Math.PI) ** 2 * 0.6);
  });
  light(1, 0);
  rings.forEach(({ ring }) => ring.removeFromParent());
}
