import { CanvasTexture, SRGBColorSpace, DoubleSide, Mesh, MeshBasicMaterial } from 'three';
import type { Area, V3 } from '../../engine/area';
import { Builder } from '../../engine/build';
import { tileSurfaceSteps } from './batches';
import { dice, WATER } from './layout';

/** Looking south from the beach, east is on the left. */
export function* addShore(area: Area, night: boolean) {
  const land = new Builder(), lights = new Builder();
  const trees = new Builder(), random = dice(42);
  // Continue the original scatter at the untouched east shore.
  const eastRandom = dice(1413087775);
  type Hill = (u: number, r: number) => V3;
  type House = { at: V3; turn: number };
  const houses: House[] = [];
  function hill(x: number, z: number, width: number, depth: number, height: number, color: number, dome = false): Hill {
    const point: Hill = (u, r) => {
      const a = u * Math.PI * 2;
      const edge = r * (1 + (dome ? 0.027 : 0.06) * Math.sin(5 * a) + (dome ? 0.015 : 0.04) * Math.cos(9 * a));
      const rise = dome ? (1 - r * r) * (1 + 0.045 * r * Math.sin(7 * a)) : (1 - r ** 1.35) * (1 + 0.14 * r * Math.sin(7 * a));
      return [x + width * edge * Math.cos(a), WATER - 0.65 + height * rise, z + depth * edge * Math.sin(a)];
    };
    land.surface(48, dome ? 12 : 7, point, { color, tintAt: (u, r) => dome
      ? 0.77 + 0.13 * Math.sin(u * 18 + r * 16) + 0.17 * Math.cos(r * 24 - u * 39) + 0.19 * Math.cos(u * 6.28)
      : 1 - 0.45 * r + 0.18 * Math.sin(u * 73) });
    return point;
  }
  function* forest(point: Hill, kind: 'dome' | 'flat' | 'east' | 'west', count: number) {
    const east = kind === 'east', west = kind === 'west', dome = kind === 'dome';
    const next = east ? eastRandom : random;
    for (let i = 0; i < count; i++) {
      if (i && i % 96 === 0) yield;
      const r = Math.sqrt(next()) * 0.96;
      const u = next();
      const [px, y, pz] = point(u, r);
      if (y < WATER - 0.1 || (dome && r < 0.49 + 0.11 * Math.sin(31 * u) + next() * 0.22)) continue;
      if (west && houses.some(({ at: [x, , z] }) => Math.hypot(px - x, pz - z) < 2.8)) continue;
      const size = next();
      const h = (east ? 2 + size * 9 : west ? 2 + (2 + Math.max(0, 0.082 * (-px - 42))) * size + 4.5 * size ** 3 :
        dome ? (2 + 2 * size) / (0.55 + r * 0.55) : 1.25 + 3.2 * size ** 2) * (0.55 + r * 0.55);
      const w = h * (east ? 0.19 : dome ? 0.21 + next() * 0.10 : 0.16 + next() * 0.17);
      const tile = Math.floor(next() * 4);
      const tint = east ? 0.48 + next() * 0.8 : 0.64 + next() * 0.65;
      const color = east ? 0x405648 : dome ? 0x5c684b : [0x65734e, 0x52674c, 0x748052, 0x5d704e][tile];

      trees.surface(1, 1, (s, v) => [px + (s - 0.5) * w * 2, y - 0.4 + h * v, pz + (s - 0.5) * w * (10 - px) / (pz - 29)], {
        color, uvAt: (s, v) => [(tile + s) / 4, v], tintAt: (_, v) => tint * (0.4 + v),
      });
    }
  }

  const rocky = hill(4, 209, 32, 22, 16, 0x625c58, true);
  yield;
  const flat = hill(57, 201, 13, 8, 2.6, 0x354440);
  const east = hill(92, 107, 45, 50, 10, 0x253831);
  yield;
  const headland = hill(-111, 119, 48, 66, 19, 0x414d34);
  const bay = hill(-82, 195, 46, 33, 11, 0x485541);
  // The settlement bends around the bay and continues along the near headland.
  for (const [shore, first, last, count, inner] of [
    [bay, 0.55, 0.94, 18, 0.91],
    [headland, 0.92, 1.13, 12, 0.91],
    [bay, 0.59, 0.91, 5, 0.64],
  ] as const) {
    for (let i = 0; i < count; i++) {
      const u = first + (last - first) * (i + 0.16 + random() * 0.68) / count;
      houses.push({ at: shore(u, inner + (random() - 0.5) * 0.11), turn: (i % 3 === 0 ? Math.PI / 2 : 0) + (random() - 0.5) * 0.42 });
    }
  }
  yield* forest(rocky, 'dome', 1320);
  yield* forest(flat, 'flat', 920);
  yield* forest(east, 'east', 1150);
  yield* forest(headland, 'west', 995);
  yield* forest(bay, 'west', 900);

  for (const [i, { at, turn }] of houses.entries()) {
    if (i && i % 8 === 0) yield;
    const [x, y, z] = at;
    const scale = 0.94 + 0.12 * Math.min(1, Math.max(0, (z - 105) / 50));
    const w = scale * (1.35 + random() * 0.85), d = scale * (1.5 + random() * 0.8);
    const eave = scale * (1.65 + random() * 0.8), peak = eave + scale * (0.9 + random() * 0.55);
    const wall = [0x604b3c, 0x70675d, 0x544840, 0x776e65][i % 4];
    const roof = [0x945b47, 0x798b93, 0x55785d, 0xa8aaa2][Math.floor(i / 2) % 4];
    const local = (a: number, b: number, c: number): V3 => [x + a * Math.cos(turn) + c * Math.sin(turn), y + b, z - a * Math.sin(turn) + c * Math.cos(turn)];
    land.box([2 * w, eave + 1.6, 2 * d], local(0, (eave - 1.6) / 2, 0), { turn: [0, turn * 180 / Math.PI, 0], color: wall });
    for (const side of [-1, 1]) {
      land.quad([local(0, peak, -d - 0.27), local(side * (w + 0.26), eave - 0.13, -d - 0.27),
        local(side * (w + 0.26), eave - 0.13, d + 0.27), local(0, peak, d + 0.27)], { color: roof, tintAt: () => side > 0 ? 1.08 : 0.84 });
      land.surface(1, 1, (u, v) => local((u * 2 - 1) * w * (1 - v), eave + v * (peak - eave), side * d), { color: wall });
      const lit = random() > 0.34 && night;
      const glass = { color: lit ? 0xffc573 : 0xa8aaa1 };
      (lit ? lights : land).surface(1, 1, (u, v) => local(side * w * 0.5 + (u - 0.5) * 0.94, 0.76 + v * 0.71, -d - 0.033), glass);
      (lit ? lights : land).surface(1, 1, (u, v) => local(-w - 0.033, 0.76 + v * 0.71, side * d * 0.54 + (u - 0.5) * 0.94), glass);
    }
  }
  // Keep the lamp positions paired with their four water highlights in ground.ts.
  for (const [x, z] of [[-96, 164], [-80, 164], [-64, 165], [-48, 170]]) {
    land.box([0.18, 4, 0.18], [x, 2, z], { color: 0x524739 });
    (night ? lights : land).box([0.64, 0.65, 0.64], [x, 4, z], { color: 0xffdc95 });
  }
  for (const [x, z, w, d] of [[-96, 162, 2.6, 9], [-72, 164, 19, 3], [-48, 169, 2.8, 8]]) {
    land.box([w, 0.32, d], [x, 0.12, z], { color: 0x958779 });
    for (const side of [-1, 1]) {
      for (const end of [-1, 1]) {
        land.box([0.24, 0.92, 0.24], [x + side * (w / 2 - 0.22), 0.08, z + end * (d / 2 - 0.45)], { color: 0x65594c });
      }
    }
  }
  const boatX = -96, boatZ = 168;
  land.box([6, 3, 7], [boatX, 1.4, boatZ], { color: 0x685244 });
  land.box([4, 2.6, 0.1], [boatX, 1.25, boatZ - 3.52], { color: 0x282621 });
  for (const side of [-1, 1]) {
    land.box([3.9, 0.24, 8], [boatX + side * 1.7, 3.7, boatZ], { turn: [0, 0, -side * 25], color: 0xa8aaa2 });
  }
  if (night) {
    const glow = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide, fog: false });
    glow.userData.shines = true;
    area.scene.add(new Mesh(lights.build(), glow));
  }
  const paint = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide, fog: false });
  const hills = new Mesh(land.build(), paint);
  area.scene.add(hills);
  yield* tileSurfaceSteps(area, hills, 24);
  const needles = new MeshBasicMaterial({ map: pineSheet(), vertexColors: true, side: DoubleSide, alphaTest: 0.32, fog: false });
  const forestLine = new Mesh(trees.build(), needles);
  area.scene.add(forestLine);
  yield* tileSurfaceSteps(area, forestLine, 16);
}
// Four cutouts share one small sheet. Branches droop further down the trunk.
function pineSheet() {
  const random = dice(853);
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ink = canvas.getContext('2d')!;
  for (let i = 0; i < 4; i++) {
    const x = i * 128 + 64;
    ink.fillStyle = '#857266';
    ink.fillRect(x - 2, 8, 4, 248);
    for (let j = 0; j < 205; j++) {
      const y = 225 - j * 1.08;
      const span = (j % 2 ? 1 : -1) * (0.1 + random() * 0.9) * (4 + 54 * (y / 225) ** 1.14);
      const shade = 80 + random() * 94 + (span > 0 ? 42 : 0);
      ink.fillStyle = `rgb(${shade},${shade},${shade})`;
      for (let k = 0; k < 19; k++) {
        const t = k / 19;
        ink.fillRect(x + span * t - 2, y + t * Math.abs(span) * 0.39 - random() * 8, 5, 5 + random() * 8);
      }
    }
  }
  const sheet = new CanvasTexture(canvas);
  sheet.colorSpace = SRGBColorSpace;
  return sheet;
}
