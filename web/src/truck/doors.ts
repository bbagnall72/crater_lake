import type { V3 } from '../engine/shapes';
import { BELT, BLACK, cabPane, cabX, DOORS, GAP, GLOSS, LOW, PAINT, sideAt, SILL, TRIM } from './shape';
import type { DoorSize } from './doorPanel';
import { Builder } from '../engine/build';
import { Vector3 } from 'three';

export type DoorName = 'front_left' | 'front_right' | 'rear_left' | 'rear_right';
/** The upright line that a door turns about, and where its handle is, measured from there. */
export function doorPlace(name: DoorName): { hinge: V3; handle: V3; long: number; side: 1 | -1 } {
  const i = name.startsWith('front') ? 0 : 1;
  const side = name.endsWith('right') ? 1 : -1;
  const at = [-0.27, 0.7][i];
  return { hinge: [side * 0.915, 0, DOORS[i]], handle: [side * (sideAt(1.045, at) + 0.022 - 0.915), 1.045, at - DOORS[i]], long: DOORS[i + 1] - DOORS[i], side };
}

/** Where the panel of a front door begins, behind the end of the dashboard. */
const PANEL_FROM = -0.86;
/** The space for the panel on the inside of a door. */
export const panelSize = (name: DoorName): DoorSize => {
  const front = name.startsWith('front');
  return { front: front ? PANEL_FROM : DOORS[1] + GAP, rear: DOORS[front ? 1 : 2] - GAP, inner: DOOR_INNER, bottom: SILL + GAP, top: BELT };
};
const DOOR_INNER = 0.8;

/** A door on the right-hand side, where it is when it is shut. The front window is rolled down; the rear one is dark. */
export function door(b: Builder, front: boolean) {
  const [z0, z1] = front ? [DOORS[0] + GAP, DOORS[1] - GAP] : [DOORS[1] + GAP, DOORS[2] - GAP];
  const [bottom, inner, middle] = [SILL + GAP, DOOR_INNER, (z0 + z1) / 2];
  const outer = (y: number, z: number): V3 => [sideAt(y, z), y, z];
  b.surface(8, 14, (u, v) => outer(bottom + (BELT - bottom) * v, z1 + (z0 - z1) * u), { color: PAINT, gloss: GLOSS });
  // Its edges, the inner panel with an armrest and a pocket, and the rail under the window.
  const edge = (z: number, way: number) => b.surface(1, 8, (u, v) => {
    const y = bottom + (BELT - bottom) * v;
    const t = way < 0 ? 1 - u : u;
    return [inner + (sideAt(y, z) - inner) * t, y, z];
  }, { color: 0x5a0b11 });
  edge(z0, -1);
  edge(z1, 1);
  b.box([0.1, 0.012, z1 - z0], [0.845, bottom + 0.004, middle], { color: 0x3a080c });
  // Dark liner behind the moulding, from the dashboard end to the window rail.
  b.surface(1, 1, (u, v) => [inner, bottom + (BELT - bottom) * v, z0 + (z1 - z0) * u], { color: 0x2b2c2f });
  b.box([0.104, 0.024, z1 - z0], [0.84, BELT + 0.002, middle], { color: TRIM });
  const pane = cabPane(b);
  pane([[z1, BELT], [z0, BELT], [z0 - (front ? 0.02 : 0), LOW], [z1, LOW]], TRIM);
  // The frame of the window.
  const [low, high] = front ? [[-1.22, -0.12], [-0.67, -0.12]] : [[0.03, 0.65], [0.03, 0.61]];
  const post = (y: number, z: number): V3 => [cabX(y) - 0.004, y, z];
  b.pipe([post(LOW - 0.02, low[0]), post(1.42, (low[0] + high[0]) / 2), post(1.625, high[0]), post(1.632, high[0] + 0.03), post(1.632, high[1] - 0.03), post(1.625, high[1]), post(1.42, (low[1] + high[1]) / 2), post(LOW - 0.02, low[1])], 0.013, { sides: 6, color: 0x101112, gloss: 0.15 });
  if (!front) for (const way of [1, -1]) {
    b.surface(1, 3, (u, v) => { const y = LOW - 0.005 + v * (1.632 - LOW); const t = way > 0 ? 1 - u : u; return [cabX(y) - 0.01 - (way < 0 ? 0.004 : 0), y, low[0] + (low[1] + (high[1] - low[1]) * v - low[0]) * t]; }, { color: 0x0b0f12, gloss: 0.4 });
  }
  const at = front ? -0.27 : 0.7;
  const x = sideAt(1.04, at);
  b.box([0.012, 0.075, 0.19], [x + 0.002, 1.04, at], { color: 0x1b1b1c }).box([0.028, 0.03, 0.17], [x + 0.022, 1.045, at], { color: 0x2c2d2f, gloss: 0.25 });
  if (!front) return;
  // The housing of the mirror: a foot on the door, a short arm, and a rounded shell that is open toward the driver.
  b.pipe([[0.845, 1.262, -1.075], [0.9, 1.268, -1.07], [0.965, 1.285, -1.075]], 0.021, { sides: 8, color: BLACK, gloss: 0.15 });
  b.ball(0.034, [0.858, 1.258, -1.075], { sides: 10, scale: [0.7, 0.75, 1.5], color: BLACK, gloss: 0.15 });
  const shell = mirrorShell;
  const rim = MIRROR_RIM;
  b.surface(28, 7, (u, v) => mirrorSkin(u, 1 - v), { color: 0x1d1e20, gloss: 0.3 });
  b.surface(28, 1, (u, v) => shell(u, 1.09 - 0.085 * v, rim + 0.002 * v), { color: 0x101112, gloss: 0.15 });
  b.surface(28, 1, (u, v) => shell(u, 1.005, rim + 0.002 - 0.022 * v), { color: 0x08090a });
  // The lamp that blinks, along the outer front edge.
  b.surface(6, 3, (u, v) => mirrorSkin(0.13 - u * 0.24, 0.32 + v * 0.2, 0.02), { color: 0xd0701c, gloss: 0.45 });
}

/** The middle of the glass of the right-hand mirror, on the truck, and half of its width and height. */
export const MIRROR: V3 = [1.045, 1.335, -1.02];
const MIRROR_SIZE = [0.088, 0.074];
/** The outline of a mirror: `u` once round, anticlockwise from the right as seen from the driver's seat. */
function mirrorEdge(u: number, part: number): [number, number] {
  const a = u * Math.PI * 2;
  const soft = (n: number) => Math.sign(n) * Math.abs(n) ** 0.55;
  const [x, y] = [soft(Math.cos(a)), soft(Math.sin(a))];
  // Lower and narrower on the side of the door.
  return [x * MIRROR_SIZE[0] * part, y * MIRROR_SIZE[1] * part * (1 + 0.1 * x) + 0.006 * x];
}

/** The housing of the right-hand mirror. */
function mirrorShell(u: number, part: number, back: number): V3 {
  const [x, y] = mirrorEdge(u, part);
  return [MIRROR[0] + x, MIRROR[1] + y, MIRROR[2] + back];
}
const [MIRROR_RIM, MIRROR_REAR] = [0.006, -0.098];
/** Over its outside, from the rim (0) to the back (1). */
export function mirrorSkin(u: number, over: number, out = 0): V3 {
  const a = (over * Math.PI) / 2;
  return mirrorShell(u, 1.09 * Math.cos(a) ** 0.42 + out, MIRROR_RIM + (MIRROR_REAR - MIRROR_RIM) * Math.sin(a));
}

/** The glass of a mirror, a little rounded, and turned toward the driver. Its middle is at 0. */
export function drawMirror(side: 1 | -1): Builder {
  const b = new Builder();
  b.surface(28, 4, (u, v) => {
    const [x, y] = mirrorEdge(side > 0 ? u : 0.5 - u, 1 - v);
    return [side * x, y, x * 0.05 - 0.006 * (1 - v) ** 2];
  });
  // Rounder for the light than it really is, so that more is seen in it.
  for (let i = 0; i < b.normals.length; i += 3) {
    const way = new Vector3(b.positions[i] * 2, b.positions[i + 1] * 2, 1).normalize();
    [b.normals[i], b.normals[i + 1], b.normals[i + 2]] = way.toArray();
  }
  return b;
}
