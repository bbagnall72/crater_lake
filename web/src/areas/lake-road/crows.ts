import { InstancedMesh, Matrix4, Mesh, Object3D, Quaternion, Vector3 } from 'three';
import type { Area } from '../../engine/area';
import { Builder } from '../../engine/build';
import type { Daylight } from '../../engine/paint';
import { barkAt } from '../../nature/bark';
import { crowFlight, flightBird } from './crowFlight';
import { dice, groundAt } from './layout';
import type { Paints } from './paints';
import { drawCrow, TURNS } from './crowLook';
import { PICTURES } from './pictures';

const RAIL = 1.12;
const POST = 2.44;

/** An old split-rail fence on the left of the road, and thirteen crows on it. They take flight as the truck reaches them. */
export function addCrows(area: Area, daylight: Daylight, paints: Paints, middle: number, watch: () => Vector3 | null): Object3D {
  const roll = dice(31);
  const wood = new Builder();
  const x = -3.55;
  const count = 14;
  const from = middle + (count / 2) * POST;
  const ground = (z: number) => groundAt(x, z);
  const rail = (z: number, high: number) => {
    const ends = [roll() * 0.05 - 0.025, roll() * 0.05 - 0.025];
    wood.surface(6, 4, (u, v) => {
      const a = (u + 0.08) * Math.PI * 2;
      const zz = z + 0.12 - (POST + 0.24) * v;
      const thick = 1 + 0.12 * Math.sin(v * 9 + high * 5);
      return [x + Math.cos(a) * 0.035 * thick, ground(zz) + high + ends[0] * (1 - v) + ends[1] * v + Math.sin(a) * 0.062 * thick, zz];
    }, { uvAt: (u, v) => barkAt('bare', u, v * POST * 0.8 + z), tintAt: (u) => 1.0 + 0.4 * Math.max(0, Math.sin((u + 0.08) * Math.PI * 2)), color: 0x9fb0b6 });
  };
  for (let i = 0; i <= count; i++) {
    const z = from - i * POST;
    const lean = (roll() - 0.5) * 0.05;
    wood.surface(4, 3, (u, v) => {
      const a = (u + 0.125) * Math.PI * 2;
      return [x + Math.cos(a) * 0.105 + lean * v, ground(z) - 0.1 + v * (RAIL + 0.2), z - Math.sin(a) * 0.105];
    }, { uvAt: (u, v) => barkAt('bare', u, v * 1.4 + i * 0.3), tintAt: (_, v) => 0.75 + 0.6 * v, color: 0x9fb0b6 });
    wood.box([0.15, 0.02, 0.15], [x + lean, ground(z) + RAIL + 0.095, z], { uv: (p) => barkAt('bare', p.x * 2, p.z), color: 0xb4c4c8 });
    if (i < count) { rail(z, RAIL - 0.085); rail(z, 0.52); }
  }
  area.scene.add(new Mesh(wood.build(), paints.bark));

  // Some sit on the posts and some on the rails, no two in the same way.
  const places: { at: Vector3; turn: number; size: number; head: number }[] = [];
  for (const [along, size] of [[1, 1.12], [1.62, 0.95], [2.45, 1], [3, 1.1], [3.55, 0.92], [4.3, 0.98], [5, 1.06], [5.7, 0.95], [7, 1], [7.6, 0.93], [8.35, 1.02], [9, 1.05], [10, 0.96]]) {
    const post = Number.isInteger(along);
    const z = from - along * POST;
    places.push({ at: new Vector3(x, ground(z) + (post ? RAIL + 0.103 : RAIL - 0.024), z), turn: (roll() - 0.5) * 1.1 + (roll() < 0.25 ? Math.PI : 0), size, head: (roll() - 0.5) * 1.6 });
  }
  const { body, head, flying, look } = drawCrow();
  const paint = daylight.paint({ map: PICTURES.things, color: 0xb8b8c0 });
  const bodies = new InstancedMesh(body.build(), paint, places.length);
  const heads = new InstancedMesh(head.build(), paint, places.length);
  const flight = crowFlight(area, places.length, flying, paint, look);
  const birds = places.map(({ at, size }, i) => flightBird(at, size, i, roll));
  const [m, q, s, p, up] = [new Matrix4(), new Quaternion(), new Vector3(), new Vector3(), new Vector3(0, 1, 0)];
  const air = new Vector3();
  const hidden = new Matrix4().makeScale(0, 0, 0);
  const shift = new Matrix4().makeTranslation(-TURNS[0], 0, 0);
  const angles = places.map(({ turn, head: h }) => turn + h);
  let lastNose: number | null = null;
  let clock = 0;
  let left = birds.length;
  const show = (dt: number, at: Vector3 | null) => {
    if (!left) return;
    clock += dt;
    const nose = at ? at.z - 2.9 : null;
    // Only a crossing on the approach side starts a new take-off.
    if (nose !== null && lastNose !== null && nose < lastNose) {
      for (let i = 0; i < birds.length; i++) {
        const bird = birds[i];
        const edge = bird.at.z + 3;
        if (bird.leaves !== Infinity || lastNose < bird.at.z - 3 || nose > edge) continue;
        const when = clock - dt * Math.min(1, (edge - nose) / (lastNose - nose));
        bird.leaves = when + bird.delay;
        for (let j = 0; j < birds.length; j++) {
          const neighbour = birds[j];
          if (neighbour.leaves === Infinity && neighbour.at.distanceToSquared(bird.at) <= 0.8 ** 2 && j % 2) {
            neighbour.leaves = when + neighbour.delay;
          }
        }
      }
    }
    lastNose = nose;
    flight.begin();
    for (let i = 0; i < places.length; i++) {
      const bird = places[i];
      const flying = birds[i];
      if (flying.gone) continue;
      const t = clock - flying.leaves;
      if (t >= flying.life) {
        flying.gone = true;
        heads.setMatrixAt(i, hidden);
        left--;
        continue;
      }
      if (t >= 0) {
        if (!flying.airborne) {
          flying.turn = bird.turn;
          flying.y -= 0.028 * bird.size;
        }
        flight.draw(flying, i, t, Math.min(t, dt), air, q);
        m.compose(air, q, s.setScalar(bird.size));
        heads.setMatrixAt(i, m);
        bodies.setMatrixAt(i, t < 0.10 ? m : hidden);
        continue;
      }
      // Now and then one looks somewhere else, until they all look at the same thing.
      const idle = bird.turn + bird.head * Math.sin(Math.floor(area.time / (2.1 + i * 0.37)) * 2.7 + i * 1.9);
      let wish = at ? Math.atan2(-(at.z - bird.at.z), at.x - bird.at.x) : idle;
      wish = angles[i] + Math.atan2(Math.sin(wish - angles[i]), Math.cos(wish - angles[i]));
      angles[i] += (wish - angles[i]) * Math.min(1, dt * (at ? 7 : 12));
      // The body follows when the head would have to turn too far.
      const twist = Math.atan2(Math.sin(angles[i] - bird.turn), Math.cos(angles[i] - bird.turn));
      if (Math.abs(twist) > 1.9) bird.turn += (twist - Math.sign(twist) * 1.9) * Math.min(1, dt * 5);
      const crouch = Math.max(0, 1 + t / 0.1);
      if (crouch) {
        const turn = Math.PI / 2 - flying.direction;
        const step = Math.atan2(Math.sin(turn - bird.turn), Math.cos(turn - bird.turn)) * Math.min(1, dt * 25);
        bird.turn += step;
        angles[i] += step;
      }
      s.set(bird.size, bird.size * (1 - 0.18 * crouch), bird.size);
      bodies.setMatrixAt(i, m.compose(bird.at, q.setFromAxisAngle(up, bird.turn), s));
      p.set(TURNS[0], 0, 0).multiplyScalar(bird.size).applyQuaternion(q).add(bird.at);
      heads.setMatrixAt(i, m.compose(p, q.setFromAxisAngle(up, angles[i]), s).multiply(shift));
    }
    flight.end();
    bodies.instanceMatrix.needsUpdate = heads.instanceMatrix.needsUpdate = true;
  };
  show(1, watch());
  bodies.computeBoundingSphere();
  heads.frustumCulled = false;
  area.scene.add(bodies, heads);
  area.onUpdate((dt) => {
    const at = watch();
    if (at || area.game.player.head().distanceToSquared(places[5].at) < 70 ** 2) show(dt, at);
  });
  // Where their voices come from.
  return area.group([x, 1.4, middle]);
}
