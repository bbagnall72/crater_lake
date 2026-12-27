import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { V3 } from '../engine/area';
import type { Builder } from '../engine/build';
import { curve, on, plain, steps } from '../objects/truckInside';

const TONE = 1.25;
/** The level part in front of the armrest, where the levers stand. */
export const DECK = 0.83;
const LID = 0.875;
export const CONSOLE_HINGE: V3 = [0, 0.849, -0.064];
export const CONSOLE_MOUTH = { front: -0.326, rear: -0.064, top: 0.84, floor: 0.67, half: 0.108 };
export const CONSOLE_HANDLE: V3 = [0, 0.009, -0.263];
/** From the side picture to metres: the front goes in under the dashboard, and the armrest begins behind the levers. */
const ALONG = curve([[87, -0.93], [185, -0.72], [352, -0.33], [512, -0.1], [638, 0.075]]);
/** The same for the picture from above. */
const ABOVE = curve([[416, -0.93], [432, -0.82], [480, -0.7], [642, -0.33], [812, -0.1], [958, 0.075]]);
const HIGH = curve([[507, DECK + 0.004], [522, DECK], [622, 0.71], [682, 0.645]]);
const HALF = 0.122;

/** Between the front seats, after docs/art_reference/00.truck.center.console.jpeg. Its gear lever is `gearLever`. */
export function truckConsole(b: Builder) {
  const [top, side, back] = [on('console_top'), on('console_side'), on('console_back')];
  // The shelf folds inward above the raised sill, then returns to the outer wall at the rail.
  const columns = steps([87, 104, 126, 150, 190, 260, 295, 316, 340, 359, 386, 450, 540, 590, 632, 638]);
  const sill = curve([[87, 581], [104, 583], [126, 598], [150, 613], [260, 613], [295, 609], [316, 593], [359, 546], [386, 529]]);
  const roof = curve([[87, 581], [104, 572], [126, 564], [150, 564], [295, 561], [340, 553], [359, 546], [386, 529]]);
  const pocket = curve([[87, 0], [104, 0.018], [150, 0.055], [295, 0.055], [340, 0.032], [359, 0], [638, 0]]);
  const bottom = curve([[87, 661], [200, 668], [262, 660], [330, 660], [380, 678], [638, 678]]);
  const rail = curve([[87, 547], [126, 509], [178, 510], [205, 522], [352, 522], [386, 529], [590, 522], [638, 524]]);
  for (const way of [-1, 1]) {
    const along = (u: number) => columns(way > 0 ? 1 - u : u);
    const rows = (px: number) => steps([bottom(px), bottom(px), sill(px) + 6, sill(px), sill(px) - 1, roof(px) + 1, roof(px), Math.min(roof(px) - 2, rail(px) + 26), Math.min(roof(px) - 4, rail(px))]);
    b.surface(15, 8, (u, t) => {
      const px = along(u);
      const py = rows(px)(t);
      const depth = steps([0.008, 0.008, 0, 0.004, pocket(px), pocket(px), 0.004, 0.003, 0])(t);
      const y = t === 0 ? 0.645 : t === 1 ? DECK + 0.004 : HIGH(py);
      return [way * (HALF - depth), y, ALONG(px)];
    }, { uvAt: (u, t) => {
      const px = along(u);
      const py = rows(px)(t);
      return t >= 7 / 8 && px < 126 ? side(150, py - 28) : side(Math.min(px, 612), py);
    }, tintAt: () => TONE });
  }
  // Full-width nose under the dashboard, beyond the photographed mounting tabs.
  b.box([2 * HALF, 0.184, 0.19], [0, DECK - 0.088, -1.025], { uv: plain, color: 0x303133 });
  b.box([2 * HALF - 0.016, 0.015, 1.005], [0, 0.65, -0.428], { uv: plain, color: 0x303133 });

  const finish = { uv: plain, color: 0x303133, gloss: 0.16 };
  const level = DECK + 0.004;
  const edge = 0.101;
  const panel = (left: number, right: number, front: number, rear: number) => {
    b.surface(1, 1, (u, t) => [left + (right - left) * u, level, rear + (front - rear) * t], finish);
  };
  for (const way of [-1, 1]) {
    const railZ = steps([-0.99, -0.93, -0.84, -0.68, -0.48, -0.326]);
    b.surface(5, 8, (u, t) => {
      const z = railZ(way > 0 ? u : 1 - u);
      const rise = 0.004 + 0.009 * Math.min(1, (z + 0.99) / 0.18);
      return [way * (edge + (HALF - edge) * t), level + rise * Math.sin(Math.PI * t), z];
    }, { uv: plain, color: 0x858789, gloss: 0.68, tintAt: (_, t) => 0.7 + 0.44 * Math.sin(Math.PI * t) });
  }
  // The dark fascia is cut into separate wells, with the rails forming its outer edge.
  const inset = (x: number, z: number, wide: number, long: number, depth: number, cup: boolean) => {
    const profile = cup
      ? [0, -0.006, -0.013, -0.016, -0.009, 0.005, depth, depth]
      : [0, -0.004, -0.007, -0.006, 0, 0.008, depth, depth];
    b.surface(24, 7, (u, t) => {
      const a = u * Math.PI * 2;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const square = 1 / Math.max(Math.abs(c), Math.abs(s));
      const rim = cup ? 0.041 : square * 0.91;
      const r = steps([rim * 1.12, rim * 1.12, rim * 1.08, rim, rim * 0.95, rim * 0.9, rim * 0.84, 0])(t);
      const blend = Math.max(0, 1 - 7 * t);
      const rx = (cup ? r : r * wide) * (1 - blend) + square * wide * blend;
      const rz = (cup ? r : r * long) * (1 - blend) + square * long * blend;
      return [x + rx * c, level - steps(profile)(t), z - rz * s];
    }, {
      ...finish, color: cup ? 0x555759 : 0x303133, gloss: cup ? 0.35 : 0.08,
      tintAt: (_, t) => steps(cup ? [0.44, 0.55, 0.85, 1.18, 0.72, 0.32, 0.22, 0.27] : [1, 1, 1.08, 1, 0.72, 0.55, 0.56, 0.62])(t),
    });
  };
  inset(0, -0.819, edge, 0.111, 0.041, false);
  for (let i = 0; i < 19; i++) {
    b.box([0.147, 0.002, 0.003], [0, level - 0.04, -0.891 + i * 0.008],
      { ...finish, color: 0x242627 });
  }
  for (const way of [-1, 1]) {
    const x = way * edge / 2;
    inset(x, -0.651, edge / 2, 0.057, 0.056, true);
    for (let i = 0; i < 4; i++) {
      const a = (i + 0.5) * Math.PI / 2;
      b.box([0.009, 0.013, 0.014], [x + 0.035 * Math.sin(a), level - 0.006, -0.651 + 0.035 * Math.cos(a)],
        { uv: plain, color: 0x202223, turn: [0, a * 180 / Math.PI, 0] });
    }
  }
  inset(0, -0.575, edge, 0.019, 0.022, false);
  panel(-edge, edge, -0.556, ABOVE(644));
  const lidZ = steps([846, 856, 900, 946, 957]);
  const lidY = steps([0.08, 0.066, 0.066, 0.066, 0.05]);
  b.surface(10, 4, (u, t) => {
    const s = 2 * u - 1;
    return [s * (HALF + 0.004), LID + lidY(1 - t) - 0.021 * s ** 6, ABOVE(lidZ(1 - t))];
  }, { uvAt: (u, t) => top(lidZ(1 - t), 326 - 198 * u), tintAt: () => TONE });
  for (const way of [-1, 1]) {
    b.surface(4, 1, (u, t) => {
      const along = way > 0 ? 1 - u : u;
      return [way * (HALF - 0.002 + 0.006 * t), DECK + 0.002 + (LID + lidY(along) - DECK - 0.023) * t, ABOVE(lidZ(along))];
    }, { uvAt: (u, t) => side(way > 0 ? 638 - 99 * u : 539 + 99 * u, 519 - 37 * t), tintAt: () => TONE });
  }
  const { front, rear, top: rim, floor, half } = CONSOLE_MOUTH;
  const middle = (front + rear) / 2;
  const length = rear - front;
  const plastic = { uv: plain, color: 0x252628 };
  b.box([2 * half, 0.01, length], [0, floor - 0.005, middle], plastic);
  for (const way of [-1, 1]) {
    b.box([0.014, rim - floor, length], [way * (half + 0.007), (rim + floor) / 2, middle], plastic);
    b.box([2 * half, rim - floor, 0.012], [0, (rim + floor) / 2, way < 0 ? front - 0.006 : rear + 0.006], plastic);
  }
  // A rubber liner and a shallow tray set on molded ledges.
  b.box([0.205, 0.002, 0.252], [0, floor + 0.001, middle], { uv: plain, color: 0x292a2a });
  for (let i = 0; i < 9; i++) {
    b.box([0.198, 0.0015, 0.002], [0, floor + 0.002, -0.082 - i * 0.016], { uv: plain, color: 0x323333 });
  }
  const tray = { uv: plain, color: 0x37383a };
  b.box([0.202, 0.008, 0.119], [0, 0.803, -0.263], tray);
  for (const side of [-1, 1]) {
    b.box([0.016, 0.008, 0.127], [side * 0.102, 0.797, -0.263], plastic);
    b.box([0.005, 0.020, 0.119], [side * 0.1, 0.817, -0.263], tray);
    b.box([0.202, 0.019, 0.005], [0, 0.816, -0.263 + side * 0.057], tray);
    b.add(new RoundedBoxGeometry(0.015, 0.012, length, 1, 0.005), {
      at: [side * (half + 0.005), rim, middle], ...tray,
    });
    b.add(new RoundedBoxGeometry(0.224, 0.012, 0.012, 1, 0.005), {
      at: [0, rim, middle + side * length / 2], ...tray,
    });
  }
  // The end that the back seats see: cup holder lid, vents and sockets.
  b.surface(4, 6, (u, t) => {
    const y = 0.645 + (LID + 0.052 - 0.645) * t;
    return [(u - 0.5) * 2 * (HALF + 0.002), y, 0.075 - 0.03 * (1 - t) ** 2 + (t > 0.95 ? -0.002 : 0)];
  }, { uvAt: (u, t) => back(1042 + 200 * u, 330 - 208 * t), tintAt: () => TONE * 1.1 });
}

/** Armrest alone, measured in the truck before it is moved to its hinge. */
export function consoleLid(b: Builder) {
  const [, y, rear] = CONSOLE_HINGE;
  const rounded = (size: V3, at: V3, radius: number, color: number, gloss = 0.08) => {
    b.add(new RoundedBoxGeometry(...size, 1, radius), { at, color, gloss });
  };
  rounded([0.25, 0.045, 0.266], [0, y + 0.019, rear - 0.134], 0.013, 0x353638);
  rounded([0.245, 0.010, 0.238], [0, y + 0.039, rear - 0.146], 0.004, 0x272729);
  rounded([0.249, 0.061, 0.235], [0, y + 0.068, rear - 0.149], 0.024, 0x525254);
  rounded([0.248, 0.082, 0.030], [0, y + 0.043, rear - 0.016], 0.012, 0x87888a, 0.53);
  rounded([0.104, 0.004, 0.013], [0, y + 0.084, rear - 0.009], 0.002, 0x353639);
  rounded([0.230, 0.009, 0.244], [0, y - 0.004, rear - 0.132], 0.004, 0x454649);
  rounded([0.208, 0.004, 0.224], [0, y - 0.010, rear - 0.132], 0.002, 0x6b6c6f);
  const thread = { uv: plain, color: 0x8a7c6e };
  const stitch = (x: number, z: number, wide: number, long: number) => {
    b.surface(1, 1, (u, v) => [x + (u - 0.5) * wide, y + 0.094, z - (v - 0.5) * long], thread);
  };
  for (const side of [-1, 1]) {
    for (let i = 0; i < 27; i++) {
      stitch(side * 0.108, rear - 0.247 + i * 0.0073, 0.0012, 0.0034);
    }
    for (let i = -12; i <= 12; i++) {
      stitch(i * 0.008, rear - 0.149 + side * 0.104, 0.0034, 0.0012);
    }
  }
  rounded([0.061, 0.016, 0.022], [0, y + 0.003, rear - 0.263], 0.005, 0x252629);
}

/** The gear lever of the picture. Where the player drives, the gas lever stands there instead. */
export function gearLever(b: Builder) {
  const at = [-0.052, -0.5] as const;
  b.box([0.07, 0.006, 0.1], [at[0], DECK - 0.006, at[1]], { uv: plain, color: 0x26272a });
  b.rod(0.011, 0.1, [at[0], DECK + 0.045, at[1] + 0.006], { sides: 10, uv: plain, color: 0xb9bdc0, turn: [8, 0, 0] });
  b.ball(0.03, [at[0], DECK + 0.108, at[1] + 0.012], { sides: 12, scale: [0.85, 0.8, 1.25], uv: () => on('console_top')(700, 220), color: 0xc8c8c8 });
}
