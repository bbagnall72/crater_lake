import { MathUtils, Vector3 } from 'three';
import camp from '../campground/layout.json';

export const AT_LAKE = -523;
export const FORK_Z = AT_LAKE + 6;
export const DESCENT = 700;
export const CAMPGROUND_TURN = 1200;
export const SHORE_END = 780;
export const CANYON_START = 855;
export const SHORE_HIDDEN = 840;
export const CAMPGROUND_ENTRANCE = 1320;
export const CAMP_REVEAL = 1280;
export const CAMP_GATE = CAMP_REVEAL - 4;
export const GATE_AT = CAMPGROUND_TURN + 24;
export const GATE_END = GATE_AT + 33;
export const ENTRY_X = camp.roads[0].line[0][0];
export const ENTRY_Z = -62;
const [PARK_X, PARK_Z] = camp.truck;
const PARK_RADIUS = ENTRY_X - PARK_X;
const PARK_BEND = PARK_Z - PARK_RADIUS;
const PARK_START = CAMPGROUND_ENTRANCE + PARK_BEND - ENTRY_Z;
export const CAMPGROUND_END = PARK_START + PARK_RADIUS * Math.PI / 2;
export const SHORE_SHOULDER = 4.22;
export const FORK_BARRIER = { x: -4.35, z: FORK_Z - 9, width: 7.1 };

const FIRST = -14;
const LAST = Math.ceil(CAMPGROUND_END) + 8;
const CELL = 20;

const bends = [
  [0, 0], [29, 78], [108, 66], [190, 26], [275, -19], [362, 23],
  [448, 49], [531, 19], [627, -24], [DESCENT, 4], [753, 4], [824, 49],
  [888, 75], [951, 99], [1008, 152], [1064, 163], [1112, 205], [1156, 216],
  [CAMPGROUND_TURN, 237], [1238, 167], [1252, 157], [1280, 180], [CAMPGROUND_ENTRANCE, 180],
] as const;

/** Horizontal distance along the road, in metres. The heading eases into and out of each bend. */
function headingAt(at: number, gate: boolean) {
  if (at < 0) return 0;
  if (gate && at >= CAMPGROUND_TURN) {
    return -MathUtils.degToRad(237 + 24 * MathUtils.smoothstep(at, GATE_AT + 4, GATE_END));
  }
  if (at >= 1280) return -Math.PI;
  const next = bends.findIndex(([s]) => s > at);
  const [[a, from], [b, to]] = [bends[next - 1], bends[next]];
  return -MathUtils.degToRad(MathUtils.lerp(from, to, MathUtils.smoothstep(at, a, b)));
}

/** Also used by the short stretch that joins the existing lookout approach. */
export function lookoutHeight(z: number) {
  const d = Math.max(0, AT_LAKE + 10 - z);
  return -0.09 * (d < 6 ? d * d / 12 : d - 3);
}

function grade(at: number) {
  return (0.055 + 0.011 * Math.sin(at / 48) + 0.002 * Math.sin(at / 17)) *
    (1 - MathUtils.smoothstep(at, DESCENT - 15, DESCENT));
}

function trace(gate: boolean) {
  let x = 0, z = FORK_Z, y = lookoutHeight(z);
  const points = [];
  for (let at = FIRST; at <= LAST; at++) {
    const heading = headingAt(at, gate);
    points.push({ x, z: at < 0 ? FORK_Z - at : z, y: at < 0 ? lookoutHeight(FORK_Z - at) : y, heading });
    if (at < 0) continue;
    const mid = headingAt(at + 0.5, gate);
    x -= Math.sin(mid);
    z -= Math.cos(mid);
    y -= grade(at + 0.5);
  }
  return points;
}
const drive = trace(false);
const main = trace(true);
export const LAKE_LEVEL = drive[DESCENT - FIRST].y - 1.28;

const entrance = drive[CAMPGROUND_ENTRANCE - FIRST];
/** Campground coordinates in the road scene. The water is at the same elevation in both areas. */
export const CAMP_ORIGIN = new Vector3(entrance.x - ENTRY_X, LAKE_LEVEL + 0.22, entrance.z - ENTRY_Z);

export function inCampRoad(x: number, z: number) {
  x -= CAMP_ORIGIN.x;
  z -= CAMP_ORIGIN.z;
  return (Math.abs(x - ENTRY_X) < 2.83 && z >= ENTRY_Z - 2 && z <= -6.6) ||
    (x >= 26.6 && x <= ENTRY_X + 2.83 && z >= -19.6 && z <= -6.6);
}

export function inCampLot(x: number, z: number) {
  x -= CAMP_ORIGIN.x;
  z -= CAMP_ORIGIN.z;
  return x >= 26.6 && x <= 35 && z >= -19.6 && z <= -6.6;
}

export function roadPoint(at: number, side = 0, gate = false) {
  if (!gate && at >= CAMPGROUND_ENTRANCE) {
    const bend = MathUtils.clamp((at - PARK_START) / PARK_RADIUS, 0, Math.PI / 2);
    const heading = Math.PI - bend;
    const x = PARK_X + PARK_RADIUS * Math.cos(bend) - Math.max(0, at - CAMPGROUND_END);
    const z = at < PARK_START ? ENTRY_Z + at - CAMPGROUND_ENTRANCE : PARK_BEND + PARK_RADIUS * Math.sin(bend);
    return { x: CAMP_ORIGIN.x + x + side * Math.cos(heading), y: CAMP_ORIGIN.y, z: CAMP_ORIGIN.z + z - side * Math.sin(heading), heading };
  }
  const samples = gate ? main : drive;
  const station = MathUtils.clamp(at, FIRST, LAST - 0.001);
  const i = Math.floor(station) - FIRST;
  const [a, b] = [samples[i], samples[i + 1]];
  const part = station % 1 < 0 ? 1 + station % 1 : station % 1;
  const heading = MathUtils.lerp(a.heading, b.heading, part);
  return {
    x: MathUtils.lerp(a.x, b.x, part) + side * Math.cos(heading),
    z: MathUtils.lerp(a.z, b.z, part) - side * Math.sin(heading),
    y: MathUtils.lerp(MathUtils.lerp(a.y, b.y, part), CAMP_ORIGIN.y, gate ? 0 : MathUtils.smoothstep(at, CAMPGROUND_TURN, CAMPGROUND_ENTRANCE)),
    heading,
  };
}

interface Span { at: number; step: number; gate: boolean; x: number; z: number; dx: number; dz: number; square: number }
const cells = new Map<number, Span[]>();
const key = (x: number, z: number) => x * 4096 + z;
for (const gate of [false, true]) {
  const start = gate ? CAMPGROUND_TURN : FIRST;
  const end = gate ? GATE_END : CAMPGROUND_END + 5;
  for (let at = start; at < end; at += 2) {
    const step = Math.min(2, end - at);
    const a = roadPoint(at, 0, gate), b = roadPoint(at + step, 0, gate);
    const dx = b.x - a.x, dz = b.z - a.z;
    const span = { at, step, gate, x: a.x, z: a.z, dx, dz, square: dx * dx + dz * dz };
    const col = Math.floor(a.x / CELL), row = Math.floor(a.z / CELL);
    for (let cx = col - 1; cx <= col + 1; cx++) for (let cz = row - 1; cz <= row + 1; cz++) {
      const id = key(cx, cz);
      const nearby = cells.get(id);
      if (nearby) nearby.push(span);
      else cells.set(id, [span]);
    }
  }
}

function project(x: number, z: number, gate?: boolean) {
  const spans = cells.get(key(Math.floor(x / CELL), Math.floor(z / CELL)));
  if (!spans) return;
  let best: Span | undefined, part = 0, distance = Infinity;
  for (const span of spans) {
    if (gate !== undefined && span.gate !== gate) continue;
    const a = x - span.x, b = z - span.z;
    const t = MathUtils.clamp((a * span.dx + b * span.dz) / span.square, 0, 1);
    const dx = a - t * span.dx, dz = b - t * span.dz;
    const square = dx * dx + dz * dz;
    if (square < distance) { best = span; part = t; distance = square; }
  }
  if (!best) return;
  const at = best.at + best.step * part;
  const center = roadPoint(at, 0, best.gate);
  const dx = x - center.x, dz = z - center.z;
  const c = Math.cos(center.heading), s = Math.sin(center.heading);
  return { ...center, at: at - dx * s - dz * c, side: dx * c - dz * s, distance, gate: best.gate };
}

export function shorePosition(x: number, z: number, gate?: boolean) {
  return z < FORK_Z + 11 ? project(x, z, gate) : undefined;
}

export function onShoreRoad(x: number, z: number, min = -Infinity, max = Infinity) {
  if (Math.abs(z - FORK_BARRIER.z) < 0.28 && Math.abs(x - FORK_BARRIER.x) < FORK_BARRIER.width / 2) return false;
  const path = shorePosition(x, z, false);
  if (path && (path.at < min || path.at > max)) return false;
  if (inCampRoad(x, z)) return true;
  if (path && path.at >= -5 && path.at <= CAMPGROUND_ENTRANCE + 0.2 && path.distance < SHORE_SHOULDER ** 2) return true;
  if (!path || path.at < CAMPGROUND_TURN - 8) return false;
  const gate = shorePosition(x, z, true);
  return !!gate && gate.at < GATE_AT - 0.14 && gate.distance < SHORE_SHOULDER ** 2;
}

export function bankWidth(at: number, left: boolean) {
  if (left) return 15 * MathUtils.smoothstep(at, SHORE_END, CANYON_START) + 13.8 + 13 * MathUtils.smoothstep(at, 25, 82) - 15.4 * MathUtils.smoothstep(at, 570, 687);
  return 24 - 14.5 * MathUtils.smoothstep(at, 0, 14) + 22 * MathUtils.smoothstep(at, 34, 90);
}

/** The automatic driver eases off before each junction. The long bends use the usual road speed. */
export function junctionSpeed(at: number, speed: number) {
  const fork = MathUtils.smoothstep(at, -21, 1) * (1 - MathUtils.smoothstep(at, 24, 43));
  const camp = MathUtils.smoothstep(at, CAMPGROUND_TURN - 22, CAMPGROUND_TURN + 1) * (1 - MathUtils.smoothstep(at, CAMPGROUND_TURN + 5, CAMPGROUND_TURN + 22))
    + MathUtils.smoothstep(at, CAMP_GATE - 20, CAMP_GATE + 1);
  return Math.min(MathUtils.lerp(speed, Math.min(speed, 5.5), fork), MathUtils.lerp(speed, Math.min(speed, 4.7), camp));
}

/** The crown and ruts keep their profile. The bluff widens, then joins the gravel bank beside the lake. */
export function shoreHeight(at: number, side: number, y: number) {
  const out = Math.abs(side);
  const rut = out < 2.2 ? -0.012 * Math.exp(-(((out - 0.85) / 0.3) ** 2)) : 0;
  const bank = MathUtils.smoothstep(out, 4.7, 12);
  const bumps = 0.43 * Math.sin(at * 0.19 + side * 0.41) * Math.sin(at * 0.071 + 2);
  const coast = MathUtils.smoothstep(at, 555, 696);
  const distantSlope = MathUtils.smoothstep(at, 38, 104) * (1 - MathUtils.smoothstep(at, 630, 717))
    * MathUtils.smoothstep(out, 11, 29) * (2.2 + 1.1 * Math.sin(at * 0.029) ** 2);
  const slope = side < 0 ? MathUtils.lerp(-1.1 + bumps, -2.65 + bumps * 0.35, coast) : 0.95 + bumps + distantSlope;
  const first = MathUtils.smoothstep(at, 0, 10);
  const verge = (side < 0 ? 1 : 0.6) * MathUtils.smoothstep(out, 4.7, 11.7) * 0.2;
  const woods = MathUtils.smoothstep(at, SHORE_END, CANYON_START);
  const opening = MathUtils.smoothstep(at, CAMPGROUND_ENTRANCE - 21, CAMPGROUND_ENTRANCE);
  const rise = MathUtils.smoothstep(out, 4.6, 13) * (2.7 + 1.1 * Math.sin(at * 0.16 + side * 0.34) + 0.7 * Math.sin(at * 0.053));
  return y - 0.012 + rut + MathUtils.lerp(MathUtils.lerp(verge, bank * slope, first), rise, woods) * (1 - opening);
}
