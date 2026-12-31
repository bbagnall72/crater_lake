import { Builder } from '../engine/build';
import { along, BELT, BLACK, both, cabPane, cabX, DOORS, ease, GLOSS, LOW, PAINT, ROOF, TRIM } from './shape';
import type { V3 } from '../engine/shapes';
import { DASH_UP, dashboard, gloveDoor } from './dashboard';
import { onSheet, PLAIN } from '../objects/truckSheet';

export function cabSide(b: Builder) {
  const pane = cabPane(b);
  const low = LOW;
  pane([[-1.1, BELT], [-1.29, BELT], [-0.69, 1.695], [-0.58, 1.63]], PAINT, GLOSS); // front pillar
  pane([[DOORS[0], BELT], [-1.3, BELT], [-1.26, low], [DOORS[0], low]], TRIM); // in front of the window
  pane([[0.7, 1.63], [-0.64, 1.63], [-0.72, 1.695], [0.76, 1.695]], PAINT, GLOSS); // over them
  pane([[0.02, low], [-0.1, low], [-0.1, 1.64], [0.02, 1.64]], 0x111213, 0.2, 0.002); // between the doors
  pane([[0.925, low], [0.66, low], [0.62, 1.63], [0.785, 1.695]], PAINT, GLOSS); // rear pillar
  // Body-side jambs sit inboard of the moving frames. Bevel the visible face into the rubber lips.
  const jamb = (edges: (v: number) => [number, number]) => {
    const profile = along([0, 0.12, 0.22, 0.78, 0.88, 1]);
    const depth = along([0.022, 0.029, 0.038, 0.038, 0.029, 0.022]);
    b.surface(5, 6, (u, v) => {
      const y = BELT + 0.465 * v;
      const [rear, front] = edges(v);
      return [cabX(y) - depth(u), y, front + (rear - front) * profile(u)];
    }, { color: 0x3c3b39, tintAt: (u) => u <= 0.2 || u >= 0.8 ? 0.45 : 1 });
    b.surface(1, 6, (u, v) => {
      const y = BELT + 0.465 * v;
      const [rear, front] = edges(v);
      return [cabX(y) - 0.022, y, rear + (front - rear) * u];
    }, { color: BLACK });
  };
  jamb((v) => [-1.192 + 0.602 * v, -1.35 + 0.627 * v]);
  jamb(() => [0.052, -0.142]);
  jamb((v) => [0.925 - 0.14 * v, 0.629 - 0.054 * v]);
  // Continue the rear jamb behind the shut line where the back wall meets the belt.
  b.box([0.12, 0.19, 0.055], [0.735, 1.11, 0.914], { color: BLACK });
}

export function cab(b: Builder, glass: Builder) {
  const low = (x: number) => -1.42 + 0.13 * (x / 0.84) ** 2;
  const high = (x: number) => -0.74 + 0.05 * (x / 0.68) ** 2;
  // Windshield, with a black edge, and the back window.
  const shield = (u: number, v: number, out = 0): V3 => {
    const x = (0.5 - u) * 2 * (0.868 - 0.176 * v);
    return [x, 1.225 + v * 0.475 + out * 0.7, low(x) + (high(x) - low(x)) * v - 0.035 * Math.sin(v * Math.PI) - out * 0.7];
  };
  glass.surface(12, 6, (u, v) => shield(0.03 + u * 0.94, 0.05 + v * 0.91), { color: 0x10161a, gloss: 0.46 });
  const strip = (u0: number, v0: number, u1: number, v1: number) => {
    b.surface(12, 6, (u, v) => shield(u0 + (u1 - u0) * u, v0 + (v1 - v0) * v, 0.001), { color: 0x121314, gloss: 0.2 });
    b.surface(12, 6, (u, v) => shield(u1 + (u0 - u1) * u, v0 + (v1 - v0) * v, -0.004), { color: 0x1a1b1c });
  };
  strip(0, 0, 1, 0.06);
  strip(0, 0.95, 1, 1);
  strip(0, 0, 0.035, 1);
  strip(0.965, 0, 1, 1);
  // Cowl and wipers.
  b.surface(12, 1, (u, v) => { const x = (0.5 - u) * 1.72; return [x, 1.2 + v * 0.02, -1.45 + v * 0.3]; }, { color: 0x131415 });
  for (const x of [-0.45, 0.25]) {
    const [p, q] = [shield(0.5 - (x + 0.28) / 1.69, 0.03, 0.02), shield(0.5 - (x - 0.28) / 1.6, 0.13, 0.02)];
    b.pipe([p, q], 0.008, { sides: 4, color: 0x0c0c0d });
  }
  // Roof with its ribs, rounded over at the edges. Its lining underneath.
  const roof = (u: number, v: number, thin = 0): V3 => {
    const x = (u - 0.5) * 2 * 0.705;
    const t = Math.abs(u - 0.5) * 2;
    const front = high(x);
    const rear = 0.785 + 0.03 * (1 - t * t);
    const z = rear + (front - rear) * v;
    const rib = Math.abs(x) < 0.5 && v > 0.1 && v < 0.82 ? -0.007 * Math.max(0, Math.cos(x * 34)) ** 6 : 0;
    // Down to the glass in front and behind.
    const end = Math.max((1 - ease(0, 0.14, v)) ** 2, (1 - ease(0, 0.14, 1 - v)) ** 2);
    const top = ROOF + 0.052 - 0.066 * t ** 3.2 + rib;
    return [x, top + (1.7 - 0.008 * t ** 3 - top) * end - thin, z];
  };
  const acrossRoof = along([0, 0.03, 0.08, 0.14, ...Array.from({ length: 23 }, (_, i) => 0.17 + (i / 22) * 0.66), 0.86, 0.92, 0.97, 1]);
  const downRoof = along([0, 0.04, 0.1, 0.105, 0.4, 0.815, 0.82, 0.92, 0.97, 1]);
  b.surface(30, 9, (u, v) => roof(acrossRoof(u), downRoof(v)), { color: PAINT, gloss: GLOSS });
  b.surface(4, 4, (u, v) => roof(1 - u, v, 0.05), { color: 0x5d5a55 });
  // Roll the headliner down behind the door frames. Turn the outer lip back up
  // behind the painted roof rail so the seal also reads from outside the cab.
  both(b, (side) => {
    const edge = along([0.785, 0.745, 0.64, 0.59, 0.05, -0.14, -0.64, -0.69, high(0.705)]);
    const yAt = along([1.665, 1.652, 1.621, 1.608, 1.608, 1.608, 1.612, 1.632, 1.667]);
    side.surface(8, 5, (u, v) => {
      const z = edge(u);
      const y = yAt(u);
      const x = cabX(y) - 0.024;
      const xs = along([0.635, 0.665, x - 0.009, x, x + 0.003, 0.686]);
      const ys = along([1.667, 1.655, y + 0.007, y, y + 0.006, 1.695]);
      return [xs(v), ys(v), z];
    }, { color: 0x5d5a55, tintAt: (_u, v) => v < 0.4 ? 1 : 0.3 });
  });
  // Back wall: window with a frame, the third brake lamp, and the wall behind the bed.
  const wall = (u: number, v: number, out = 0): V3 => [(u - 0.5) * 2 * (cabX(BELT + v * 0.5) + 0.002), BELT + v * 0.5, 0.92 - 0.14 * v + out + 0.03 * (1 - (2 * u - 1) ** 2)];
  // Fold the painted corner into the glazing surround at each end of the cab.
  both(b, (side) => {
    for (const rear of [false, true]) {
      const corner = (u: number, v: number): V3 => {
        const [x, y, z] = rear ? wall(1, v) : shield(0, v);
        const height = BELT + 0.495 * v;
        const end = rear ? 0.921 - 0.14 * v : -1.285 + 0.6 * v;
        return [x - 0.007 + (cabX(height) - 0.004 - (x - 0.007)) * u,
          y + (height - y) * u, z + (end - z) * u];
      };
      for (const reverse of [false, true]) side.surface(1, 12, (u, v) => corner(reverse ? 1 - u : u, v), { color: BLACK });
    }
  });
  const frame = (u0: number, v0: number, u1: number, v1: number, color = PAINT) => b.surface(10, 3, (u, v) => wall(u0 + (u1 - u0) * u, v0 + (v1 - v0) * v), { color, gloss: GLOSS });
  frame(0, 0, 0.09, 1);
  frame(0.91, 0, 1, 1);
  frame(0.09, 0, 0.91, 0.14);
  frame(0.09, 0.86, 0.91, 1);
  glass.surface(10, 3, (u, v) => wall(0.09 + u * 0.82, 0.14 + v * 0.72, -0.008), { color: 0x0b0f12, gloss: 0.36 });
  b.box([0.24, 0.02, 0.02], [0, 1.678, 0.818], { color: 0x6a1216 });
  b.surface(8, 2, (u, v) => [(u - 0.5) * 1.74, 0.75 + v * (BELT - 0.75), 0.92], { color: PAINT, gloss: 0.2 });
}

/** Where the starter key goes in: right of the steering wheel, for whoever sits behind it. */
export const LOCK: V3 = [-0.205, 1 + DASH_UP, -0.945];
/** The button of the hazard lights, above the screen, and how far the panel leans back. */
export const HAZARD: V3 = [0.024, 1.1989 + DASH_UP, -0.9845];
export const PANEL_TILT = -14;

/** Dashboard, wheel, seats and floor. */
export function inside(b: Builder, movingRelease: boolean, floor = b) {
  floor.box([1.7, 0.05, 2.3], [0, 0.62, -0.25], { color: 0x2f2d2b });
  dashboard(b, onSheet(PLAIN), LOCK, PANEL_TILT, movingRelease);
}

export function drawGloveDoor() {
  const uv = onSheet(PLAIN);
  const door = new Builder(uv);
  gloveDoor(door, uv, PANEL_TILT);
  return door;
}

/** Where the steering wheel turns, and how many degrees it leans back. */
export const STEERING = { at: [-0.42, 1.05 + DASH_UP, -0.78] as V3, tilt: -24 };
