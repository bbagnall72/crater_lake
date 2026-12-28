import { BufferGeometry, Float32BufferAttribute, IcosahedronGeometry, Line, LineBasicMaterial, LineSegments, Vector3 } from 'three';
import type { Area } from '../../engine/area';
import type { Baker } from '../../engine/bake';
import type { Builder } from '../../engine/build';
import type { Daylight } from '../../engine/paint';
import type { V3 } from '../../engine/shapes';
import { edgeAt, dice, LAYOUT, WHEAT_LEFT, WHEAT_RIGHT } from './layout';
import { onSheet, PLAIN, STEEL } from '../../objects/truckSheet';
import type { Wind } from '../../nature/wind';
import { board } from './wood';

export const POLE_HEIGHT = 8.4;
const STONE = [0x9a8b7b, 0x857769, 0xab9a86, 0x766a5f];

/** The pole with the transformer: the one beside the house, from which its wire comes. They run from south to north. */
const HOUSE_POLE = LAYOUT.poles.findIndex(([, z]) => z < LAYOUT.house.z);

/** The post and the crossbar of a telephone pole. Returns where its three wires hang. */
export function drawPole(wood: Builder, x: number, z: number, sides = 5): V3[] {
  wood.rod(0.15, POLE_HEIGHT, [x, POLE_HEIGHT / 2, z], { top: 0.1, sides, color: 0xab8f78, uv: (p, f) => [p.y * 0.12, 0.02 + (Math.atan2(f.z, f.x) / 6.28 + 0.5) * 0.03] });
  board(wood, [2.3, 0.12, 0.1], [x, POLE_HEIGHT - 0.55, z + 0.13], { row: 3, color: 0x9c8570 });
  return [-1.05, -0.35, 1.05].map((dx): V3 => [x + dx, POLE_HEIGHT - 0.36, z + 0.13]);
}

/** A wire between two places, as short lines: thinner things flicker in the headset. It gets paler away from `near`. */
export function hangWire(points: number[], colors: number[], a: V3, b: V3, sag: number, { pieces = 20, dark = 0.3, near = new Vector3(0, 2, 0) } = {}) {
  const at = (t: number) => new Vector3(...a).lerp(new Vector3(...b), t).setY(a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t));
  for (let i = 0; i < pieces; i++) {
    for (const p of [at(i / pieces), at((i + 1) / pieces)]) {
      points.push(...p.toArray());
      const pale = Math.min(0.52, dark + p.distanceTo(near) * 0.004);
      colors.push(pale, pale, pale * 1.02);
    }
  }
}

export function wires(points: number[], colors: number[], daylight: Daylight) {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(points, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  return new LineSegments(geometry, daylight.follow(new LineBasicMaterial({ vertexColors: true })));
}

/** Poles with their wires, the road sign, the fence and loose stones. `wood` and `sheet` are the drawings they become part of. */
export function addVerge(area: Area, wood: Builder, sheet: Builder, baker: Baker, daylight: Daylight) {
  const roll = dice(21);
  const fromWood = wood.corners;
  const fromSheet = sheet.corners;
  const ends: V3[][] = [];
  const fence: [V3, V3][] = [];
  LAYOUT.poles.forEach(([x, z], i) => {
    const near = Math.abs(z) < 30;
    const tops = drawPole(wood, x, z, near ? 9 : 5);
    if (near) for (const [tx, ty, tz] of tops) sheet.rod(0.035, 0.12, [tx, ty - 0.07, tz], { sides: 6, color: 0x8d9a94, uv: onSheet(PLAIN) });
    ends.push(tops);
    if (near) {
      for (const s of [-1, 1]) sheet.box([0.72, 0.03, 0.02], [x + s * 0.32, POLE_HEIGHT - 0.82, z + 0.17], { turn: [0, 0, s * 38], color: 0x6d6a64, uv: onSheet(PLAIN) });
      area.block({ cylinder: [0.15, 3], at: [x, 1.5, z] });
    }
    if (i === HOUSE_POLE) {
      sheet.rod(0.2, 0.62, [x - 0.05, POLE_HEIGHT - 1.5, z + 0.32], { color: 0xa9acaa, uv: onSheet(STEEL) });
      sheet.rod(0.21, 0.05, [x - 0.05, POLE_HEIGHT - 1.17, z + 0.32], { color: 0x8c8f8d, uv: onSheet(PLAIN) });
      sheet.rod(0.03, 0.2, [x - 0.05, POLE_HEIGHT - 1.06, z + 0.32], { color: 0x5c4a40, sides: 6, uv: onSheet(PLAIN) });
    }
  });

  // The road sign, on two steel posts.
  const [sx, sz] = LAYOUT.sign;
  for (const dx of [-0.95, 0.95]) {
    sheet.box([0.09, 2.95, 0.06], [sx + dx, 1.47, sz - 0.06], { color: 0x8f918c, uv: onSheet(STEEL) });
    area.block({ box: [0.12, 3, 0.12], at: [sx + dx, 1.5, sz - 0.06] });
  }
  sheet.box([2.7, 1.2, 0.02], [sx, 2.42, sz - 0.015], { color: 0x777b78, uv: onSheet(PLAIN) });
  sheet.quad([[sx - 1.35, 1.82, sz], [sx + 1.35, 1.82, sz], [sx + 1.35, 3.02, sz], [sx - 1.35, 3.02, sz]], { uvAt: (u, v) => [0.5 + u * 0.5, (1 - v) * 0.21875], cells: [2, 1] });

  // A sagging fence between the road and the wheat.
  for (const [line, side, from, to] of [[WHEAT_RIGHT, -0.7, -58, -21], [WHEAT_LEFT, 0.7, -58, 30]] as const) {
    let last: V3 | null = null;
    for (let z = from; z <= to; z += 3.4) {
      const x = edgeAt(line, z) + side;
      const high = 1.05 + roll() * 0.2;
      const lean = (roll() - 0.5) * 9;
      wood.rod(0.045, high, [x, high / 2 - 0.02, z], { sides: 5, turn: [lean, 0, lean * 0.6], color: 0xa89078, uv: (p) => [p.y * 0.2 + z, 0.27] });
      const top: V3 = [x, high - 0.15, z];
      if (last) fence.push([last, top], [[last[0], last[1] - 0.4, last[2]], [top[0], top[1] - 0.4, top[2]]]);
      last = top;
    }
  }

  // Stones: along the edges of the road and in the bare spots.
  for (let i = 0; i < 230; i++) {
    const z = -20 + roll() * 34;
    const edge = roll() < 0.5 ? LAYOUT.road.x + LAYOUT.road.half : LAYOUT.road.x - LAYOUT.road.half;
    const x = roll() < 0.7 ? edge + (roll() + roll() - 1) * 1.3 : 2 + roll() * 6;
    const size = 0.016 + roll() ** 4 * 0.055;
    if (size > 0.05 && Math.hypot(x - 1.6, z + 2) < 3.4) continue;
    sheet.add(new IcosahedronGeometry(size, 0), {
      at: [x, size * 0.25, z], turn: [roll() * 360, roll() * 360, 0], scale: [1 + roll() * 0.6, 0.6 + roll() * 0.3, 1], color: STONE[i % 4], uv: onSheet(PLAIN),
    });
  }
  addWires(area, daylight, ends, fence);
  wood.shade(baker.light, fromWood);
  sheet.shade(baker.light, fromSheet);
}

function addWires(area: Area, daylight: Daylight, ends: V3[][], fence: [V3, V3][]) {
  const points: number[] = [];
  const colors: number[] = [];
  for (let i = 1; i < ends.length; i++) ends[i].forEach((b, j) => hangWire(points, colors, ends[i - 1][j], b, 1.1));
  const { house } = LAYOUT;
  addHouseWire(area, daylight, new Vector3(ends[HOUSE_POLE][1][0] + 0.45, POLE_HEIGHT - 1.2, ends[HOUSE_POLE][1][2]), new Vector3(house.x - house.width / 2 - 0.25, house.ridge - 0.45, house.z - 0.2));
  for (const [a, b] of fence) hangWire(points, colors, a, b, 0.05, { pieces: 2, dark: 0.22 });
  area.scene.add(wires(points, colors, daylight));
}

/** The wire from the pole to the house. It hangs loose, so the wind gets hold of it. */
function addHouseWire(area: Area, daylight: Daylight, a: Vector3, b: Vector3) {
  const pieces = 24;
  const [sag, sway] = [0.55, 0.44];
  const wind = area.find<Wind>('wind');
  const across = new Vector3().subVectors(b, a).cross(new Vector3(0, 1, 0)).normalize();
  const points = new Float32BufferAttribute(new Float32Array((pieces + 1) * 3), 3);
  const at = new Vector3();
  const hang = () => {
    const { force } = wind;
    // It hangs a little to leeward, and swings to and fro about that, all of it together. A slow wave runs along it.
    for (let i = 0; i <= pieces; i++) {
      const t = i / pieces;
      const belly = 4 * t * (1 - t);
      const out = sway * ((0.3 * force) + (0.24 + 0.76 * force) * Math.sin(area.time * 1.75 - t * 0.7)) + 0.08 * force * Math.sin(area.time * 1.1 - t * 2.4) + 0.03 * Math.sin(area.time * 4.1 + t * 9);
      at.lerpVectors(a, b, t).addScaledVector(across, belly * out);
      points.setXYZ(i, at.x, at.y - belly * (Math.sqrt(Math.max(0.02, sag * sag - out * out)) + 0.02 * force * Math.sin(area.time * 2.9)), at.z);
    }
    points.needsUpdate = true;
  };
  hang();
  const geometry = new BufferGeometry().setAttribute('position', points);
  geometry.computeBoundingSphere();
  geometry.boundingSphere!.radius += sway * 1.5;
  const wire = new Line(geometry, daylight.follow(new LineBasicMaterial({ color: 0x24242a })));
  area.scene.add(wire);
  area.register('house_wire', wire);
  area.onUpdate(hang);
}
