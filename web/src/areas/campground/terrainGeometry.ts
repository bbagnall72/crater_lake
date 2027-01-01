import type { V3 } from '../../engine/shapes';
import { Builder } from '../../engine/build';
import { dice, inland, LAYOUT, SHORE, WATER } from './layout';

const [X0, Z0, WIDE, DEEP] = LAYOUT.near;
const RAISED = -0.012; // the engine's floor is at 0; the picture lies just under the feet
export const FAR = 320;
/** Metres from the water at which the land begins to go down to it. */
const BANK = 2.5;

function heightAt(x: number, z: number) {
  const d = inland(x, z);
  if (d >= BANK) return RAISED;
  if (d > 0) { const t = 1 - d / BANK; return RAISED + (WATER - RAISED) * t * t * (1.6 - 0.6 * t); }
  return WATER + Math.max(-1.3, d * 0.24);
}

export function* terrainLand() {
  const near = new Builder((p) => [(p.x - X0) / WIDE, (p.z - Z0) / DEEP]);
  const patch = (x: number, z: number, size: number, cells: number) => near.surface(cells, cells, (u, v): V3 => {
    const [px, pz] = [x + u * size, z + (1 - v) * size];
    return [px, cells > 1 ? heightAt(px, pz) : RAISED, pz];
  });
  const SIZE = 4;
  for (let x = X0; x < X0 + WIDE; x += SIZE) {
    for (let z = Z0; z < Z0 + DEEP; z += SIZE) {
      const d = inland(x + SIZE / 2, z + SIZE / 2);
      if (d < -8) continue; // too deep to be seen
      patch(x, z, SIZE, d > BANK + SIZE * 0.75 ? 1 : 5);
    }
    yield;
  }
  return near.build();
}

export function terrainForestFloor(entrance: number) {
  const rest = new Builder();
  const quad = (x0: number, z0: number, x1: number, z1: number, color = 0x3f3b28, y = -0.02) => rest.quad([[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]], { color });
  quad(-FAR, entrance, FAR, Z0);
  if (entrance > -FAR) {
    quad(-FAR, entrance - 33, 8, entrance, 0x3f3b28, -0.49);
    quad(65, entrance - 33, FAR, entrance, 0x3f3b28, -0.49);
  }
  // On both sides the land goes on up to the water.
  for (const [i, [x1, z1]] of SHORE.entries()) {
    const [x0, z0] = SHORE[Math.min(SHORE.length - 1, i + 1)];
    for (const [from, to] of [[X0 + WIDE, FAR], [-FAR, X0]]) {
      const [west, east] = [Math.max(x0, from), Math.min(x1, to)];
      if (west >= east) continue;
      const at = (x: number) => z0 + ((z1 - z0) * (x - x0)) / (x1 - x0);
      rest.quad([[west, -0.02, at(west)], [east, -0.02, at(east)], [east, -0.02, Z0], [west, -0.02, Z0]], { color: 0x3f3b28 });
    }
  }
  return rest.build();
}

export function* terrainStones() {
  const stones = new Builder(), random = dice(382);
  for (let i = 0; i < 300; i++) {
    if (i % 40 === 0) yield;
    const x = random() * 65 - 36;
    const j = SHORE.findIndex(([east]) => east < x);
    const [x0, z0] = SHORE[j - 1], [x1, z1] = SHORE[j];
    const z = z0 + (x - x0) / (x1 - x0) * (z1 - z0) + random() * 2.7 - 0.2;
    const y = heightAt(x, z), size = 0.05 + random() ** 3 * 0.19;
    stones.surface(5, 1, (u, v) => {
      const r = size * (1 - v);
      return [x + r * Math.cos(6.283 * u), y + size * (0.78 * v - 0.14), z + r * 0.74 * Math.sin(-6.283 * u)];
    }, { color: random() > 0.5 ? 0x746353 : 0x434345, tintAt: (u, v) => 0.45 + v + 0.3 * Math.sin(u * 6.283) });
  }
  return stones.build();
}

export function* terrainWater() {
  const water = new Builder();
  const cell = (x: number, z: number, size: number, cells: number) => water.surface(cells, cells, (u, v): V3 => [x + u * size, WATER, z + (1 - v) * size]);
  for (let x = -96; x < 96; x += 4) {
    for (let z = -20; z < 76; z += 4) {
      const d = inland(x + 2, z + 2);
      if (d < 3.4) cell(x, z, 4, d > -7 ? 2 : 1);
    }
    yield;
  }
  const fine = water.corners;
  const wide = (x0: number, z0: number, x1: number, z1: number) => water.quad([[x0, WATER, z1], [x1, WATER, z1], [x1, WATER, z0], [x0, WATER, z0]]);
  wide(-FAR, 76, FAR, FAR);
  wide(-FAR, -20, -96, 76);
  wide(96, 44, FAR, 76);
  for (let i = 0; i < water.corners; i++) {
    if (i % 400 === 0) yield;
    water.gloss[i] = i >= fine ? 12 : Math.min(12, -inland(water.positions[i * 3], water.positions[i * 3 + 2])) + 0.001;
  }
  return water.build();
}
