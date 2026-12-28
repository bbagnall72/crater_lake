import { InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, Object3D, Quaternion, Vector3 } from 'three';
import type { Area } from '../../engine/area';
import type { Daylight } from '../../engine/paint';
import type { Prop } from '../../engine/physics';
import { Builder } from '../../engine/build';
import { keyModel } from './models/keys';
import { COUNTER_TOP, RACK } from './models/office';
import { THINGS } from './layout';
import { OCCUPIED } from './litWindows';
import { PICTURES } from './pictures';

export function addKeys(area: Area, office: Object3D, daylight: Daylight) {
  const fittings = new Builder(() => [0.98, 0.98]);
  const gold = { color: 0xd8ae64, gloss: 0.6 };
  const hooks = Array.from({ length: 8 }, (_, i) => {
    const x = -1.4 + ((i % 4) - 1.5) * 0.116;
    const y = i < 4 ? 1.907 : 1.735;
    fittings.box([0.049, 0.026, 0.003], [x, y + 0.034, -3.562], gold);
    fittings.quad(
      [
        [x - 0.007, y + 0.024, -3.56],
        [x + 0.007, y + 0.024, -3.56],
        [x + 0.007, y + 0.044, -3.56],
        [x - 0.007, y + 0.044, -3.56],
      ],
      {
        color: gold.color,
        uvAt: (u, v) => [(964 + 38 * u) / 1024, (i * 80 + 57 - 53 * v) / 1024],
      },
    );
    fittings.pipe(
      [
        [x, y, -3.565],
        [x, y, -3.525],
        [x, y + 0.008, -3.521],
      ],
      0.0024,
      gold,
    );
    return office.localToWorld(new Vector3(x, y - 0.058, -3.537));
  });
  const lip = COUNTER_TOP[1] + 0.0195;
  const face = RACK.z + 0.08;
  fittings.quad(
    [
      [RACK.x - 0.081, lip - 0.009, face],
      [RACK.x + 0.081, lip - 0.009, face],
      [RACK.x + 0.081, lip + 0.009, face],
      [RACK.x - 0.081, lip + 0.009, face],
    ],
    {
      uvAt: (u, v) => [(10 + 680 * u) / 1024, (1015 - 62 * v) / 1024],
    },
  );
  office.add(new Mesh(fittings.build(), daylight.paint({ map: PICTURES.office, gloss: true, alphaTest: 0.4 })));

  // Each tag uses one cell. Metal and fittings sample the white corner of the sheet.
  const paint = daylight.paint({ map: PICTURES.office, gloss: true });
  const before = paint.onBeforeCompile;
  paint.onBeforeCompile = (shader, renderer) => {
    before.call(paint, shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
      if (uv.x < 0.25) vMapUv += vec2(float(gl_InstanceID % 4) * 240., float(gl_InstanceID / 4) * 400.) / 1024.;`,
      )
      .replace('mat3(modelMatrix) * normal', 'mat3(modelMatrix * instanceMatrix) * normal')
      .replace('modelMatrix * vec4(transformed, 1.0)', 'modelMatrix * instanceMatrix * vec4(transformed, 1.0)');
  };
  const keys = new InstancedMesh(keyModel().build(), paint, hooks.length);

  area.scene.add(keys);
  const occupied = new Set(hooks);
  const upright = office.getWorldQuaternion(new Quaternion());
  const matrix = new Matrix4();
  const hidden = new MeshBasicMaterial({ visible: false });
  const officeKeys: { prop: Prop; readonly wasOff: boolean }[] = [];
  const update = hooks.map((home, i) => {
    const prop = area.prop({ name: `cabin_key_${i + 1}`, tag: 'cabin_key', box: [0.049, 0.101, 0.012], at: home.toArray(), color: 0xd9b571, knocks: 'small', pinch: 'top' });
    (prop.mesh as Mesh).material = hidden;
    let hook = home;
    const hang = (at: Vector3) => {
      hook = at;
      occupied.add(hook);
      area.physics.moveTo(prop, at, upright);
      area.physics.fix(prop, 0.018);
    };
    // Where somebody lives the key is with them, in the cottage.
    const cottage = OCCUPIED[i + 1];
    if (cottage) {
      const [[x, z]] = THINGS[cottage];
      occupied.delete(home);
      area.physics.moveTo(prop, new Vector3(x, 1.2, z), upright);
      area.physics.fix(prop, Infinity);
      prop.home.copy(prop.mesh.position);
    } else hang(home);
    let wasOff = false;
    if (!cottage) officeKeys.push({ prop, get wasOff() { return wasOff; } });
    prop.onFree = () => {
      wasOff = true;
      occupied.delete(hook);
    };
    prop.onRelease = () => {
      if (prop.stuck) return;
      const nearest = hooks.filter((h) => !occupied.has(h)).sort((a, b) => a.distanceTo(prop.mesh.position) - b.distanceTo(prop.mesh.position))[0];
      if (nearest && nearest.distanceTo(prop.mesh.position) < 0.09) hang(nearest);
    };
    let last = -1;
    area.physics.onTouch(prop.collider, ({ speed }) => {
      if (speed > 0.55 && area.time - last > 0.18) {
        area.sound.play('clang', prop.mesh, 2, 0.12);
        last = area.time;
      }
    });
    const ring = new Vector3();
    const previous = home.clone();
    const down = new Vector3(0, -1, 0);
    const tilt = new Quaternion();
    const velocity = new Vector3();
    const start = new Vector3();
    const one = new Vector3(1, 1, 1);
    let resting = false;
    return (dt: number) => {
      const still = !prop.held && (!!prop.stuck || prop.body.isSleeping());
      if (still && resting && previous.equals(prop.mesh.position)) return false;
      resting = still;
      const { position, quaternion } = prop.mesh;
      const hand = prop.held && !prop.stuck && area.physics.handOf(prop);
      if (hand && dt > 0) {
        prop.mesh.localToWorld(ring.set(0, 0.0375, 0));
        // It hangs from the fingertips. The weight follows them, lagging behind as the hand changes direction.
        start.copy(previous);
        velocity.y -= 9.81 * dt;
        previous.addScaledVector(velocity, dt);
        previous.sub(ring).normalize();
        tilt.setFromUnitVectors(down, previous).multiply(upright);
        previous.multiplyScalar(0.0375).add(ring);
        velocity.subVectors(previous, start).multiplyScalar(Math.exp(-6 * dt) / dt);
        matrix.compose(previous, tilt, one);
      } else {
        velocity.set(0, 0, 0);
        previous.copy(position);
        matrix.compose(position, quaternion, one);
      }
      keys.setMatrixAt(i, matrix);
      return true;
    };
  });
  const sync = (dt: number) => {
    let changed = false;
    for (const move of update) if (move(dt)) changed = true;
    if (!changed) return;
    keys.instanceMatrix.needsUpdate = true;
    keys.computeBoundingSphere();
  };
  sync(0);
  area.onUpdate(sync);
  return officeKeys;
}
