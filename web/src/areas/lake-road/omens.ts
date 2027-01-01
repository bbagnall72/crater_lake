import { AdditiveBlending, DoubleSide, Mesh, MeshBasicMaterial, Vector3 } from 'three';
import type { Area, V3 } from '../../engine/area';
import { Builder } from '../../engine/build';
import { drawBoulder, ROADBLOCK } from '../../objects/roadblock';
import { dice, groundAt } from './layout';
import type { Paints } from './paints';

/** Bounds of the steered pickup across the road and ahead of its origin, plus room between its body and the rocks. */
const [TRUCK_SIDE, TRUCK_NOSE, GAP] = [3.3, 3.4, 0.45];

/** Three boulders cross from the left and come to rest among the trees. */
export function addRockfall(area: Area, paints: Paints, z: number, fullSpeed: number, onStart: () => void) {
  const roll = dice(9);
  const geometry = drawBoulder(4).shade((_, n) => 0.75 + 0.4 * Math.max(0, n.y)).build();
  geometry.center();
  geometry.computeBoundingSphere();
  const material = paints.road({ map: ROADBLOCK });
  const stones = [0, 0.45, 0.8].map((late, i) => {
    const mesh = new Mesh(geometry, material);
    const size = [6, 3.6, 2.6][i];
    const at: V3 = [-9.5 - i, groundAt(-9.5, z) + 1.2, z - i * 1.7 + roll()];
    mesh.position.set(...at);
    mesh.scale.setScalar(size);
    area.scene.add(mesh);
    mesh.name = `road_rock_${i + 1}`;
    const spin = new Vector3(0.4 * roll(), 0.3, -1).normalize();
    const speed = 5.2 + roll();
    const rest = [6.4, 5.3, 7.6][i];
    const radius = size * geometry.boundingSphere!.radius;
    const clear = TRUCK_SIDE + radius + GAP;
    // Once the rock is this far to the right, even a truck on the verge can pass. Account for the slowing near its rest.
    const slowsAt = Math.max(rest - 3, rest - (speed - 0.4) / 2.2);
    const pace = (x: number) => 0.4 + 2.2 * (rest - x);
    // Integrate the declining pace. Frame steps use the speed at the start of each step, so this bounds their crossing time.
    const crossing = (x: number) => {
      const slowFrom = Math.max(x, slowsAt);
      const fast = Math.max(0, Math.min(clear, slowsAt) - x) / speed;
      return fast + (slowFrom < clear ? Math.log(pace(slowFrom) / pace(clear)) / 2.2 : 0);
    };
    const gate = at[2] + 0.5 * (crossing(at[0]) + 0.1) + radius + TRUCK_NOSE + GAP;
    const fullStart = z + 26 + 6.1 - late * fullSpeed;
    // Give the largest rock a head start so the smaller stones follow it into view.
    const lead = Math.max(crossing(at[0]) + [0.43, 0.15, 0.09][i], (fullStart - gate) / fullSpeed);
    return { mesh, radius, high: size * 0.1, spin, speed, fall: 0, rest, clear, crossing, gate, lead, started: false };
  });
  let started = false;
  const rollStones = (dt: number, quiet = false) => {
    for (const stone of stones) {
      const { mesh, high } = stone;
      if (!stone.started || !stone.speed) continue;
      // Across the road the rising ground takes its speed.
      const before = stone.rest - mesh.position.x;
      if (before < 3) stone.speed = before < 0.05 ? 0 : Math.min(stone.speed, 0.4 + 2.2 * before);
      mesh.position.x += stone.speed * dt;
      mesh.position.z += 0.5 * dt;
      mesh.rotateOnWorldAxis(stone.spin, (stone.speed / (high * 2.2)) * dt * 0.8);
      stone.fall -= 9.8 * dt;
      mesh.position.y += stone.fall * dt;
      const floor = groundAt(mesh.position.x, z) + high;
      if (mesh.position.y < floor) {
        mesh.position.y = floor;
        if (!quiet && stone.fall < -1.6) area.sound.play('log_hit', mesh, 1.25 + 0.2 * high, Math.min(0.9, -stone.fall / 6), 9);
        stone.fall = Math.max(0, -stone.fall * 0.42);
      }
      if (!stone.speed) mesh.position.y = floor;
    }
  };
  area.onUpdate(rollStones);
  return {
    settle() {
      started = true;
      for (const stone of stones) stone.started = true;
      while (stones.some((stone) => stone.speed > 0)) rollStones(1 / 72, true);
    },
    positions: () => stones.map(({ mesh, radius }) => ({ x: mesh.position.x, z: mesh.position.z, radius })),
    /** Keep enough time for any stone still crossing, even when the driver adds throttle. */
    speedLimit(truckZ: number, speed: number, dt: number, trigger = true) {
      let limit = Infinity;
      for (const stone of stones) {
        if (stone.mesh.position.x >= stone.clear) continue;
        const distance = Math.max(0, truckZ - stone.gate);
        if (trigger && !stone.started && distance <= speed * (stone.lead + dt)) {
          stone.started = true;
          if (!started) {
            started = true;
            area.sound.play('rocks_fall', stone.mesh, 1, 0.9, 12);
            onStart();
          }
        }
        const remaining = stone.started ? stone.crossing(stone.mesh.position.x) : 0;
        limit = Math.min(limit, distance / Math.max(dt, remaining));
      }
      return limit;
    },
  };
}

/** Five animals among the trees: metres from the middle of the road, along it, and how high. Each place is one that the driver can see between the trunks. */
const PLACES = [[-7.4, 24, 0.71], [7.7, -4, 1.05], [-9, -8, 2.4], [8.8, -36, 0.82], [-7.8, -28, 0.63]];
/** Their eyes. They blink, each pair in its own time, and are gone when the truck comes near. */
export function addEyes(area: Area, paints: Paints, middle: number) {
  const roll = dice(66);
  const material = paints.eyes(new MeshBasicMaterial({ vertexColors: true, blending: AdditiveBlending, transparent: true, depthWrite: false, fog: false, side: DoubleSide }));
  const pairs = PLACES.map(([out, along, high]) => {
    const apart = 0.055 + roll() * 0.025;
    const pair = new Builder();
    for (const side of [-1, 1]) for (const [r, tone] of [[0.09, 0x5a4010], [0.03, 0xffcc60]] as const) {
      pair.surface(10, 1, (u, v) => { const a = u * Math.PI * 2; return [side * apart + Math.cos(a) * r * (1 - v), Math.sin(a) * r * (1 - v) * 0.8, r === 0.03 ? 0.004 : 0]; }, { color: tone, tintAt: (_, v) => (r === 0.03 ? 1 : v) });
    }
    const mesh = new Mesh(pair.build(), material);
    const z = middle + along;
    mesh.position.set(out, groundAt(out, z) + high, z);
    mesh.renderOrder = 11;
    area.scene.add(mesh);
    return { mesh, blink: roll() * 3, shut: 0, open: 1 };
  });
  area.onUpdate((dt) => {
    const head = area.game.player.head();
    for (const pair of pairs) {
      const { mesh } = pair;
      const away = mesh.position.z - head.z; // negative in front
      const watching = paints.beam.power > 0 && away < -9 && away > -75;
      if (!watching && pair.open < 0.05) { mesh.visible = false; continue; }
      if (area.time > pair.blink) {
        pair.shut = area.time + 0.17 + roll() * 0.12;
        // Every few seconds, and now and then twice in a row.
        pair.blink = pair.shut + (roll() < 0.25 ? 0.22 : 1.4 + roll() * 3.2);
      }
      const blink = area.time < pair.shut;
      pair.open += ((watching && !blink ? 1 : 0) - pair.open) * Math.min(1, dt * 26);
      mesh.visible = pair.open > 0.05;
      mesh.lookAt(head);
      // Shining eyes seem larger from far away than they are.
      const large = Math.max(1, -away / 11);
      mesh.scale.set(large, large * pair.open, 1);
    }
  });
}

/** Water that already stands on the road. */
export function addPuddle(area: Area, paints: Paints, z: number, long: number) {
  const water = new Builder();
  water.surface(24, 5, (u, v) => {
    const a = u * Math.PI * 2;
    const out = 1 - v;
    const ragged = 1 + 0.14 * Math.sin(a * 3 + 1) + 0.09 * Math.sin(a * 7) + 0.05 * Math.sin(a * 11 + 2);
    return [Math.cos(a) * 2.5 * ragged * out - 0.1, 0.012, z - Math.sin(a) * (long / 2) * ragged * out];
  }, { tintAt: (_, v) => Math.min(1, v * 3.2) });
  const mesh = new Mesh(water.build(), paints.puddle);
  mesh.renderOrder = 7;
  area.scene.add(mesh);
}
