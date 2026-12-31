import { DynamicDrawUsage, Matrix3, Matrix4, Mesh, Vector3, type BufferAttribute, type Object3D } from 'three';
import type { Area, V3 } from '../../engine/area';
import { drawingGeometry, type Builder } from '../../engine/build';
import type { Daylight } from '../../engine/paint';
import type { Effect } from '../../engine/sound';
import { bounced, newSheet } from './models/buildings';
import { lightModelSteps } from './models/light';
import { modelKey, modelSteps, type PreparedModels } from './models/prepare';
import { THINGS } from './layout';
import {
  basin, ceilingLamp, CERAMIC, CHROME, FLOOR, FRONT, lining, partition, toiletBody, toiletries, urinalBody, washroomBulb, WASHROOM_KNOBS,
} from './models/washroom';
import type { Night } from './night';
import { SHEETS } from './pictures';
import { modelOf } from './place';

const FLUSH: Effect = 'flush_toilet';
const FLUSH_URINAL: Effect = 'flush_urinal';
const WATER = 0x92c1c2;
type Draw = (thing: Object3D, draw: Builder) => void;

export function* addWashroom(area: Area, house: Object3D, daylight: Daylight, night?: Night, afterExit?: Generator[], prepared?: PreparedModels) {
  const paint = daylight.paint({ map: SHEETS.buildings, gloss: true, alphaTest: 0.4 });
  house.updateWorldMatrix(true, false);
  const origin = house.getWorldPosition(new Vector3());
  const local = house.matrixWorld.clone().invert();
  const shell = (prepared?.get(modelKey('washroom', THINGS.washroom[0][2])) ?? modelOf('washroom')).blocks;
  for (const women of [true, false]) {
    const name = women ? 'women' : 'men';
    const x = women ? -1.2 : 1.2;
    const door = area.hinge({
      name: `washroom_${name}`, parent: house, at: [x - 0.45, FLOOR + 0.012, FRONT - 0.04],
      axis: 'y', degrees: -102, returns: true, ghost: 'open', knobs: WASHROOM_KNOBS,
      sounds: { start: 'screen_door_open', close: 'screen_door_shut_1' },
    });
    const variant = `washroom_door_${name}`;
    const doorModel = prepared?.get(modelKey(variant, 0)) ?? (yield* modelSteps(variant, 0));
    door.part.add(new Mesh(drawingGeometry(doorModel.looks.buildings!), paint));
    area.block({ parent: door.part, box: [0.9, 2.02, 0.059], at: [0.45, 1.01, 0] });
    area.block({ parent: door.part, box: [0.073, 0.073, 0.18], at: [WASHROOM_KNOBS[0][0], WASHROOM_KNOBS[0][1], 0] });
    house.name = 'washroom';
    if (afterExit) afterExit.push(furnish());
    else yield* furnish();

    function* furnish() {
      const room = area.group([0, 0, 0], 0, house);
      const b = roomPaint(women, !!night);
      const batch = roomBatch(b, local);
      lining(b, women);
      ceilingLamp(b, women);
      toiletries(b, women);
      yield;
      if (women) {
        stall(area, room, b, batch.add, 'women_1', -2.05, -1.08);
        stall(area, room, b, batch.add, 'women_2', -1.08, -0.105);
      } else {
        stall(area, room, b, batch.add, 'men', 1.075, 2.05);
        urinal(area, room, b, batch.add);
      }
      sink(area, room, b, batch.add, name, women);
      const geometry = yield* batch.build(() => lightModelSteps({ looks: { buildings: b }, blocks: shell }, 0));
      const mesh = new Mesh(geometry, paint);
      mesh.frustumCulled = false;
      room.add(mesh);
      area.shelter({ parent: house, at: [x, FLOOR + 1.15, 0], box: [2, 2.3, 3.1], closed: () => 0.8 - 0.35 * door.value });
      const rooms = area.rooms;
      const section = rooms.add([women ? -2.25 : 0, FLOOR, -FRONT], [women ? 0 : 2.25, 2.45, FRONT], house);
      section.openShell = true; // Keep the outside visible through the joints around the partitions.
      rooms.portal(section, rooms.outside, [x - 0.465, FLOOR, FRONT], [x + 0.465, 2.16, FRONT], house, () => door.value > 0);
      rooms.portal(section, rooms.outside, [x - 0.465, FLOOR + 0.7, FRONT], [x + 0.465, 2.16, FRONT], house);
      const wall = women ? -2.25 : 2.25;
      const window = women ? -0.75 : 0.75;
      rooms.portal(section, rooms.outside, [wall, 1.89, window - 0.31], [wall, 2.31, window + 0.31], house);
      rooms.track(room, section);
      let drawn = -1;
      rooms.onDraw(room, () => {
        if (drawn !== area.time) { drawn = area.time; batch.update(); }
      });
      room.name = `washroom interior ${name}`;

      const bulb = night?.glow(house.localToWorld(new Vector3(...washroomBulb(women))).toArray(),
        women ? 0xffdfad : 0xe4f5ef, 0, 3.5,
        [origin.x + (women ? -2.074 : 0.083), origin.z - 1.572, origin.x + (women ? -0.083 : 2.074), origin.z + 1.572]);
      let kept = false;
      const feet = new Vector3();
      area.onPreview(() => {
        feet.copy(area.eyes()).applyMatrix4(local);
        const near = Math.hypot(feet.x, feet.z);
        room.visible = near <= 14;
        if (bulb) bulb.power = near <= 6 ? (women ? 3.3 : 2.9) : 0;
      });
      area.onUpdate(() => {
        feet.copy(area.game.player.feet()).applyMatrix4(local);
        const inWay = door.value > 0.30 && !door.held && Math.abs(feet.x - x) < 0.64 && Math.abs(feet.z - FRONT) < 1.05;
        if (inWay) door.moveTo(1);
        else if (kept && !door.held) door.moveTo(0);
        kept = inWay;
      });
    }
  }
}

function roomPaint(women: boolean, night: boolean) {
  const side = women ? -1 : 1;
  const fixtures = women ? [[-1.84, 0.84], [-1.57, -1.25], [-0.59, -1.25]] : [[1.83, 0.72], [1.56, -1.25], [0.25, 0.25], [1.87, 1.34]];
  return bounced(newSheet(), (p, n, light) => {
    if (night) return light.multiplyScalar(0.42).addScalar(n.y < -0.5 ? 0.47 : 0.52);
    const x = p.x * side;
    const window = Math.exp(-((x - 1.98) ** 2 + (p.y - 2.04) ** 2 + (p.z - side * 0.75) ** 2) / 0.80);
    const lamp = Math.exp(-((x - 1.08) ** 2 + (p.y - 2.18) ** 2 * 0.29 + (p.z - 0.15) ** 2) / 0.92);
    const wall = Math.min(x - 0.09, 2.07 - x);
    const end = 1.57 - Math.abs(p.z);
    const corner = Math.exp(-(wall ** 2 + end ** 2) / 0.22);
    const stalls = 0.16 / (1 + Math.exp((p.z + 0.39) * 12)) * (1 - 0.40 * (p.y - FLOOR));
    const divider = Math.exp(-((x - 1.08) ** 2 + (p.z + 0.93) ** 2 * 0.45) / 0.09);
    let contact = 0;
    for (const [fx, fz] of fixtures) {
      contact = Math.max(contact, Math.exp(-((p.x - fx) ** 2 + (p.z - fz) ** 2) / 0.095) * Math.exp(-(p.y - FLOOR) * 4));
    }
    const bounce = 0.59 + 0.38 * window + 0.29 * lamp - 0.20 * corner - stalls - 0.13 * divider - 0.30 * contact;
    return light.multiplyScalar(0.30).addScalar(Math.max(0.24, bounce));
  });
}

/** Merge the small moving pieces with the room. Update only the corner ranges that moved. */
function roomBatch(b: Builder, local: Matrix4) {
  const pieces: { thing: Object3D; draw: Builder; first: number; last: Matrix4 }[] = [];
  const matrix = new Matrix4(), normals = new Matrix3(), p = new Vector3(), n = new Vector3();
  let geometry: ReturnType<Builder['build']>;
  return {
    add(thing: Object3D, draw: Builder) { pieces.push({ thing, draw, first: 0, last: new Matrix4().makeScale(-1, -1, -1) }); },
    *build(light: () => ReturnType<typeof lightModelSteps>) {
      for (const piece of pieces) {
        const { thing, draw } = piece;
        piece.first = b.corners;
        for (const index of draw.indices) b.indices.push(piece.first + index);
        for (const value of draw.uvs) b.uvs.push(value);
        for (const value of draw.colors) b.colors.push(value);
        for (const value of draw.gloss) b.gloss.push(value);
        matrix.multiplyMatrices(local, world(thing));
        normals.getNormalMatrix(matrix);
        for (let i = 0; i < draw.corners; i++) {
          b.positions.push(...p.fromArray(draw.positions, i * 3).applyMatrix4(matrix).toArray());
          b.normals.push(...n.fromArray(draw.normals, i * 3).applyMatrix3(normals).normalize().toArray());
        }
        yield;
      }
      yield* light();
      geometry = b.build();
      const position = geometry.attributes.position as BufferAttribute;
      const normal = geometry.attributes.normal as BufferAttribute;
      position.setUsage(DynamicDrawUsage);
      normal.setUsage(DynamicDrawUsage);
      return geometry;
    },
    update() {
      const position = geometry.getAttribute('position') as BufferAttribute;
      const normal = geometry.getAttribute('normal') as BufferAttribute;
      for (const { thing, draw, first, last } of pieces) {
        matrix.multiplyMatrices(local, world(thing));
        if (!thing.visible) matrix.scale(p.setScalar(0));
        if (matrix.equals(last)) continue;
        last.copy(matrix);
        normals.getNormalMatrix(matrix);
        for (let i = 0; i < draw.corners; i++) {
          p.fromArray(draw.positions, i * 3).applyMatrix4(matrix);
          n.fromArray(draw.normals, i * 3).applyMatrix3(normals).normalize();
          position.setXYZ(first + i, p.x, p.y, p.z);
          normal.setXYZ(first + i, n.x, n.y, n.z);
        }
        for (const attr of [position, normal]) {
          attr.addUpdateRange(first * 3, draw.corners * 3);
          attr.needsUpdate = true;
        }
      }
    },
  };
}

function world(thing: Object3D) {
  thing.updateWorldMatrix(true, false);
  return thing.matrixWorld;
}

function stall(area: Area, room: Object3D, b: Builder, draw: Draw, name: string, left: number, right: number) {
  const women = name.startsWith('women');
  const z = -0.36;
  const x = (left + right) / 2;
  for (const end of [left, right]) {
    // The end walls and the shared partition are already built from the other bay.
    if (end === -2.05 || end === -0.105 || end === 2.05 || (name === 'women_2' && end === left)) continue;
    partition(b, 1.22, [end, 1.1, z - 0.61], true, women);
    area.block({ parent: room, box: [0.034, 1.65, 1.22], at: [end, 1.1, z - 0.61] });
  }
  const wide = 0.81;
  const side = (right - left - wide) / 2;
  for (const end of [left + side / 2, right - side / 2]) {
    partition(b, side, [end, 1.1, z], false, women);
    area.block({ parent: room, box: [side, 1.65, 0.035], at: [end, 1.1, z] });
  }
  const door = area.hinge({
    parent: room, name: `washroom_stall_${name}`, at: [x - wide / 2, 0.275, z], axis: 'y', degrees: 100,
    ghost: 'open', knobs: [[0.708, 0.80, -0.029], [0.708, 0.80, 0.029]], sounds: { start: 'latch', move: 'squeak', close: 'latch' },
  });
  const leaf = newSheet();
  partition(leaf, wide - 0.018, [wide / 2, 0.825, 0], false, women);
  for (const s of [-1, 1]) leaf.box([0.078, 0.026, 0.033], [0.708, 0.80, s * 0.029], { color: CHROME, gloss: 0.4 });
  area.block({ parent: door.part, box: [wide - 0.018, 1.65, 0.045], at: [wide / 2, 0.825, 0] });
  draw(door.part, leaf);
  toilet(area, room, b, draw, name, x);
}

function lever(area: Area, parent: Object3D, draw: Draw, name: string, at: V3, effect: Effect, activate: () => boolean) {
  const handle = area.hinge({
    name, parent, at, axis: 'z', degrees: -44, pull: [0, -0.055, 0], returns: true,
    onOpen: () => { if (activate()) area.sound.play(effect, handle.part, 1, 0.8, 5); },
    sounds: { move: 'tick' },
  });
  const b = newSheet();
  b.box([0.082, 0.020, 0.022], [0.04, 0, 0], { color: CHROME, gloss: 0.55 });
  b.box([0.037, 0.026, 0.036], [0.082, 0, 0], { color: CHROME, gloss: 0.6 });
  area.block({ parent: handle.part, box: [0.104, 0.033, 0.039], at: [0.051, 0, 0] });
  draw(handle.part, b);
}

function toilet(area: Area, room: Object3D, b: Builder, draw: Draw, name: string, x: number) {
  const z = -1.52;
  toiletBody(b, [x, 0, z]);
  area.block({ parent: room, box: [0.34, 0.39, 0.49], at: [x, FLOOR + 0.195, z + 0.32] });
  area.block({ parent: room, box: [0.39, 0.67, 0.18], at: [x, FLOOR + 0.335, z + 0.09] });
  const lid = area.hinge({ name: `washroom_lid_${name}`, parent: room, at: [x, FLOOR + 0.435, z + 0.17], axis: 'x', degrees: -94 });
  const cover = newSheet();
  cover.rod(0.185, 0.023, [0, 0.011, 0.18], { scale: [1, 1, 1.22], sides: 16, color: CERAMIC, gloss: 0.22 });
  area.block({ parent: lid.part, box: [0.33, 0.025, 0.4], at: [0, 0.011, 0.17] });
  draw(lid.part, cover);
  const water = area.group([x, FLOOR + 0.287, z + 0.34], 0, room);
  const whirl = area.group([0, 0.003, 0], 0, water);
  whirl.visible = false;
  const pool = newSheet();
  pool.rod(0.126, 0.003, [0, 0, 0], { scale: [1, 1, 1.22], color: WATER, sides: 16, gloss: 0.55 });
  draw(water, pool);
  const foam = newSheet();
  for (let arm = 0; arm < 2; arm++) foam.surface(11, 1, (u, v) => {
    const a = arm * Math.PI + 5 * u;
    const r = 0.018 + 0.104 * u + v * 0.008;
    return [Math.cos(a) * r, 0, Math.sin(a) * r];
  }, { color: 0xd4e5df });
  draw(whirl, foam);
  let start = -Infinity;
  lever(area, room, draw, `washroom_flush_${name}`, [x - 0.15, FLOOR + 0.59, z + 0.196], FLUSH, () => {
    if (area.time - start < 6) return false;
    start = area.time;
    return true;
  });
  area.onUpdate(() => {
    if (start === -Infinity) return;
    const t = area.time - start;
    const level = t < 2.2 ? 1 - t / 2.2 : Math.min(1, (t - 2.2) / 3.8);
    water.position.y = FLOOR + 0.23 + 0.057 * level;
    water.scale.set(0.38 + 0.62 * level, 1, 0.38 + 0.62 * level);
    whirl.visible = t < 3.1;
    whirl.rotation.y = -t * 7;
    if (t >= 6) start = -Infinity;
  });
}

function urinal(area: Area, room: Object3D, b: Builder, draw: Draw) {
  const z = 0.25;
  urinalBody(b, [0.10, 0, z]);
  area.block({ parent: room, box: [0.31, 0.62, 0.35], at: [0.25, 0.80, z] });
  const water = area.group([0.179, 1.07, z], 0, room);
  water.visible = false;
  const sheet = newSheet();
  sheet.surface(4, 5, (u, v) => [0.005 - 0.029 * (1 - v) ** 4, -0.397 * (1 - v), (0.5 - u) * (0.066 + 0.043 * (1 - v))], {
    tintAt: (u) => Math.round(u * 4) % 2 ? 0xaad3d2 : 0x7bacb0,
  });
  draw(water, sheet);
  let until = -Infinity;
  lever(area, room, draw, 'washroom_flush_urinal', [0.19, 1.31, z], FLUSH_URINAL, () => {
    if (area.time < until) return false;
    until = area.time + 3;
    return true;
  });
  area.onUpdate(() => {
    water.visible = area.time < until;
    if (water.visible) water.scale.z = 0.93 + 0.07 * Math.sin(area.time * 19);
  });
}

function sink(area: Area, room: Object3D, b: Builder, draw: Draw, name: string, women: boolean) {
  const at = basin(b, [women ? -2.062 : 2.062, 0, women ? 0.84 : 0.72], women ? 90 : -90, women);
  area.block({ parent: room, at: at(0, 0.53, 0.23), box: [0.46, 0.72, women ? 0.77 : 0.47] });
  const stream = area.group(at(0, 1.005, 0.22), 0, room);
  stream.visible = false;
  const water = newSheet();
  water.rod(0.008, 0.20, [0, -0.10, 0], { top: 0.012, color: WATER, gloss: 0.65, sides: 7 });
  draw(stream, water);
  const running = area.loop('tap_water', stream, 1.4);
  const tap = area.crank({
    name: `washroom_tap_${name}`, parent: room, at: at(0, 1.057, 0.078), axis: 'y', turns: 0.75, heavy: 0.18,
    onTurn: (value) => {
      stream.visible = value > 0.04;
      stream.scale.set(0.38 + value * 0.62, 1, 0.38 + value * 0.62);
      running.set(stream.visible ? 0.25 + 0.5 * value : 0, 0.92 + 0.12 * value);
    },
  });
  const handle = newSheet();
  handle.rod(0.014, 0.022, [0, 0, 0], { sides: 7, color: CHROME, gloss: 0.52 });
  handle.box([0.088, 0.015, 0.019], [0, 0.015, 0], { color: CHROME, gloss: 0.6 });
  area.block({ parent: tap.part, box: [0.089, 0.028, 0.025], at: [0, 0.01, 0] });
  draw(tap.part, handle);
}
