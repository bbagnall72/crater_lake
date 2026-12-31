import { DoubleSide, Mesh, Vector3, type Object3D } from 'three';
import type { Area } from '../../engine/area';
import { Cloth, CLOTH_STEP } from '../../engine/cloth';
import type { Daylight } from '../../engine/paint';
import { change } from '../../engine/shaders';
import type { Wind } from '../../nature/wind';
import { SUN } from './models/light';
import { PICTURES } from './pictures';

/** The flags on the pole: size in metres, height of the middle, and where each is on art/flags.webp, from its top to its foot. */
const FLAGS = [{ wide: 1.35, high: 0.68, y: 0.37, from: 0.003, to: 0.441 }, { wide: 1.35, high: 0.8, y: -0.4, from: 0.448, to: 0.997 }];

export function* addFlags(area: Area, pole: Object3D, daylight: Daylight, wind: Wind) {
  const material = daylight.paint({ map: PICTURES.flags, side: DoubleSide, vertexColors: false });
  change(material, 'camp nylon', { lightWay: { value: new Vector3(...SUN).normalize() } }, {
    head: 'uniform vec3 lightWay;',
    varying: 'varying float vSun;',
    place: 'vSun = dot(mat3(modelMatrix) * normalize(normal), lightWay);',
    paint: `float facing = gl_FrontFacing ? vSun : -vSun;
      diffuseColor.rgb *= 0.42 + 0.72 * max(0., facing) + 0.32 * max(0., -facing);`,
  });
  const { camera, hands } = area.game.player;
  const touches = hands.map(() => new Vector3());
  const flags = FLAGS.map(({ wide, high, y, from, to }) => {
    // A tangent plane just outside the pole keeps even the triangles between
    // particles clear. Both hoists follow the east strand of the halyard.
    const cloth = new Cloth({
      width: wide, height: high, columns: 10, rows: 5,
      barrier: { x: 0.8, z: 0.6, offset: 0 },
    });
    const uv = cloth.geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.004 + 0.99 * uv.getX(i), to + (from - to) * uv.getY(i));
    const mesh = new Mesh(cloth.geometry, material);
    mesh.position.set(0.012, 5.5 + y, 0.065);
    pole.add(mesh);
    return { cloth, mesh, origin: mesh.getWorldPosition(new Vector3()) };
  });
  const flap = area.loop('flag', flags[0].mesh, 2.2);
  const toward = new Vector3(), gaze = new Vector3();
  let elapsed = 0, direction = 0, loud = 0;
  function step(near: boolean) {
    direction += CLOTH_STEP;
    const speed = wind.force * (8 + 2 * wind.force);
    const cross = speed * (0.14 * Math.sin(direction * 0.75) + 0.08 * Math.sin(direction * 1.73));
    for (let i = 0; i < flags.length; i++) {
      const { cloth, origin } = flags[i];
      if (near) for (let h = 0; h < hands.length; h++) hands[h].hold.getWorldPosition(touches[h]).sub(origin);
      cloth.step(speed, cross, i * 0.32, near ? touches : undefined);
    }
  }
  // Let gravity take up the slack before the first view.
  for (let i = 0; i < 90; i++) {
    step(false);
    if (i % 3 === 2) yield;
  }
  flags[0].cloth.draw(); flags[1].cloth.draw();
  area.onUpdate((dt) => {
    camera.getWorldPosition(toward).sub(flags[0].origin);
    const distance = toward.length();
    const away = camera.getWorldDirection(gaze).dot(toward) > 2;
    const rate = distance > 42 || away ? 0.125 : distance > 23 ? 0.5 : 1;
    // Drop missed ticks on a slow frame or after resuming.
    elapsed += Math.min(dt, 0.05) * rate;
    if (elapsed >= CLOTH_STEP) {
      elapsed %= CLOTH_STEP;
      step(distance < 4);
    } else if (rate < 1) return;
    const fraction = rate === 1 ? elapsed / CLOTH_STEP : 1;
    flags[0].cloth.draw(fraction); flags[1].cloth.draw(fraction);
    const motion = flags[0].cloth.motion + flags[1].cloth.motion;
    loud += (Math.min(1, motion * 0.22) - loud) * 0.22;
    flap.set(0.85 * loud, 0.85 + 0.35 * loud);
  });
}
