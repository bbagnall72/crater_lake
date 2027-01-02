import { MathUtils, Matrix4, Quaternion, Vector3 } from 'three';
import camp from '../campground/layout.json';

export const AT_LAKE = -523;
export const FORK_Z = AT_LAKE + 6;
export const DESCENT = 700;
export const SHORE_END = 780;
export const BEND_ONE_END = SHORE_END + 55;
export const STRAIGHT_END = BEND_ONE_END + 110;
export const CAMPGROUND_TURN = STRAIGHT_END;
export const TURN_END = CAMPGROUND_TURN + 46;
export const CAMPGROUND_ENTRANCE = TURN_END + 55;
export const CAMP_LOAD = 0;
export const CANYON_START = SHORE_END + 27;
export const SHORE_HIDDEN = BEND_ONE_END;
export const CAMP_REVEAL = TURN_END;
export const CAMP_GATE = CAMPGROUND_TURN - 5;
export const GATE_AT = CAMPGROUND_TURN + 24;
export const GATE_END = GATE_AT + 27;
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
  [448, 49], [531, 19], [627, -24], [DESCENT, 4], [SHORE_END, 4],
  [BEND_ONE_END, 42], [STRAIGHT_END, 42], [TURN_END, -38],
] as const;

/** Horizontal distance along the road, in metres. The heading eases into and out of each bend. */
function headingAt(at: number, gate: boolean) {
  if (at < 0) return 0;
  if (gate && at >= CAMPGROUND_TURN) return -MathUtils.degToRad(42);
  if (at >= TURN_END) return MathUtils.degToRad(38);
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
/** The campground's +z entry points down the last straight in the road scene. */
export const CAMP_YAW = entrance.heading - Math.PI;
const campRotation = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), CAMP_YAW);
export const CAMP_HEIGHT = LAKE_LEVEL + 0.22;
export const CAMP_TRANSFORM = new Matrix4().makeRotationFromQuaternion(campRotation).setPosition(
  new Vector3(entrance.x, CAMP_HEIGHT, entrance.z).sub(new Vector3(ENTRY_X, 0, ENTRY_Z).applyQuaternion(campRotation)),
);
export const ROAD_TO_CAMP = CAMP_TRANSFORM.clone().invert();
export const campPoint = (point: Vector3) => point.applyMatrix4(ROAD_TO_CAMP);
export const roadFromCamp = (point: Vector3) => point.applyMatrix4(CAMP_TRANSFORM);
export const campHeading = (heading: number) => heading - CAMP_YAW;

const local = new Vector3();
export function inCampRoad(x: number, z: number) {
  campPoint(local.set(x, 0, z));
  return (Math.abs(local.x - ENTRY_X) < 2.83 && local.z >= ENTRY_Z - 2 && local.z <= -6.6) ||
    (local.x >= 26.6 && local.x <= ENTRY_X + 2.83 && local.z >= -19.6 && local.z <= -6.6);
}

export function inCampLot(x: number, z: number) {
  campPoint(local.set(x, 0, z));
  return local.x >= 26.6 && local.x <= 35 && local.z >= -19.6 && local.z <= -6.6;
}

export function roadPoint(at: number, side = 0, gate = false) {
  if (!gate && at >= CAMPGROUND_ENTRANCE) {
    const bend = MathUtils.clamp((at - PARK_START) / PARK_RADIUS, 0, Math.PI / 2);
    const heading = Math.PI - bend;
    const x = PARK_X + PARK_RADIUS * Math.cos(bend) - Math.max(0, at - CAMPGROUND_END);
    const z = at < PARK_START ? ENTRY_Z + at - CAMPGROUND_ENTRANCE : PARK_BEND + PARK_RADIUS * Math.sin(bend);
    roadFromCamp(local.set(x + side * Math.cos(heading), 0, z - side * Math.sin(heading)));
    return { x: local.x, y: local.y, z: local.z, heading: heading + CAMP_YAW };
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
    y: MathUtils.lerp(MathUtils.lerp(a.y, b.y, part), CAMP_HEIGHT, gate ? 0 : MathUtils.smoothstep(at, CAMPGROUND_TURN, TURN_END)),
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
  const width = left
    ? 13.8 + 13 * MathUtils.smoothstep(at, 25, 82) - 15.4 * MathUtils.smoothstep(at, 570, 687)
    : 24 - 14.5 * MathUtils.smoothstep(at, 0, 14) + 22 * MathUtils.smoothstep(at, 34, 90);
  return MathUtils.lerp(width, 20.5, MathUtils.smoothstep(at, SHORE_END, CANYON_START));
}

/** The automatic driver eases off before each junction. The long bends use the usual road speed. */
export function junctionSpeed(at: number, speed: number) {
  const fork = MathUtils.smoothstep(at, -21, 1) * (1 - MathUtils.smoothstep(at, 24, 43));
  const camp = MathUtils.smoothstep(at, CAMPGROUND_TURN - 22, CAMPGROUND_TURN + 1) * (1 - MathUtils.smoothstep(at, TURN_END - 8, TURN_END + 10));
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
  const backOfBend = MathUtils.smoothstep(at, SHORE_END, SHORE_END + 8)
    * (1 - MathUtils.smoothstep(at, SHORE_END + 33, BEND_ONE_END + 7));
  // The rear view follows the inside shoulder before it crosses back over the road toward the lake.
  const insideBend = MathUtils.smoothstep(at, SHORE_END + 10, SHORE_END + 20)
    * (1 - MathUtils.smoothstep(at, SHORE_END + 38, BEND_ONE_END));
  const banks = 4.1 * backOfBend * MathUtils.smoothstep(-side, 2.65, 3.65)
    + 3.9 * insideBend * MathUtils.smoothstep(side, 2.6, 3.55);
  return y - 0.012 + rut + banks + MathUtils.lerp(MathUtils.lerp(verge, bank * slope, first), rise, woods) * (1 - opening);
}
