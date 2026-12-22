import {
  BufferGeometry, Float32BufferAttribute, Points, PointsMaterial, TorusGeometry, Mesh, MeshBasicMaterial, type ColorRepresentation,
} from 'three';
import type { Area, V3 } from '../../engine/area';
import { METAL, type Prop } from '../../engine/physics';

const DECK = 5;
const TRIPOD: V3 = [0, 1.25, -1.2];
const LEVER: V3 = [2, 0.92, -0.4];
/** How far the lake has dropped away, and then how much farther. */
const RISEN: V3 = [0, -22, -55];
const HIGH: V3 = [0, -45, -120];

/**
 * Ending B. Wally records one last, very small video on a stone disc in the lake. The disc is the ship. It stands still,
 * solid under the player, and everything else drops away from it.
 */
export function buildShip(area: Area, state: { step: string }, close: (at: V3, size?: number) => Promise<void>) {
  area.indoors({ dark: 0x050a14, fog: 600, light: 0.6, ambience: 'water' });
  area.start = { at: [0, 0, 2.6], turn: 0 };
  area.lamp([0, 2.6, 0.5], { strength: 7, reach: 9 });
  const lake = buildLake(area);
  const sky = buildSky(area);
  buildDeck(area);
  area.character({ who: 'elder', at: [-2.8, 0, -1.6], turn: 50, onTalk: () => area.say('b_elder') });
  area.character({ who: 'keeper', at: [-3, 0, 0.3], turn: 80, onTalk: () => area.say('b_keeper') });

  // --- The camera ---------------------------------------------------------------------------------------------------
  area.solid({ box: [0.5, 0.7, 0.5], at: [1.3, 0.35, 1.2], color: 0x6d6558 });
  const camera = area.prop({ name: 'camera', tag: 'camera', box: [0.17, 0.11, 0.09], at: [1.3, 0.756, 1.2], color: 0x2a2d31, material: METAL });
  const lens = area.decor({ parent: camera.mesh, cylinder: [0.035, 0.05], at: [0, 0, 0.065], turn: [90, 0, 0], color: 0x111111 });
  const red = area.decor({ parent: camera.mesh, ball: 0.012, at: [0.06, 0.06, 0], color: 0x551510, glow: 1 });
  const [x, y, z] = TRIPOD;
  for (const [dx, dz] of [[-0.2, -0.15], [0.2, -0.15], [0, 0.22]]) {
    area.decor({ box: [0.03, 1.12, 0.03], at: [x + dx / 2, 0.53, z + dz / 2], turn: [-dz * 45, 0, dx * 45], color: 0x3a3f45 });
  }
  area.solid({ cylinder: [0.03, 1], at: [x, 0.5, z], color: 0x3a3f45 });
  area.decor({ box: [0.2, 0.03, 0.14], at: [x, y - 0.07, z], color: 0x8b9096 });
  area.socket({
    name: 'tripod', at: TRIPOD, accepts: 'camera', reach: 0.16, onFill: () => mounted(),
  });
  const knob = area.crank({
    name: 'knob', at: [x, y - 0.14, z], axis: 'y', turns: -1, locked: true, onOpen: () => tightened(),
  });
  area.solid({ parent: knob.part, cylinder: [0.07, 0.035], at: [0, 0, 0], color: 0xc9a25a });
  area.solid({ parent: knob.part, cylinder: [0.014, 0.07], at: [0.09, -0.02, 0], color: 0xc4352b });

  function mounted() {
    if (state.step !== 'mount') return;
    state.step = 'knob';
    area.find<{ locked: boolean }>('tripod').locked = true;
    knob.locked = false;
    area.check('mount');
    area.note('knob', 'Screw the camera down. Turn the knob under it to the right.');
    area.remark('b_wobbly');
  }

  function tightened() {
    if (state.step !== 'knob') return;
    state.step = 'cap';
    knob.locked = true;
    area.sound.play('good', knob.part);
    area.check('knob');
    area.note('cap', 'Twist off the lens cap.');
    lens.visible = false;
    const at: V3 = [x, y, z + 0.075];
    const cap = area.prop({ name: 'cap', tag: 'cap', cylinder: [0.045, 0.025], at, turn: [90, 0, 0], color: 0x1b1d20 });
    area.decor({ parent: cap.mesh, box: [0.06, 0.008, 0.012], at: [0, 0.016, 0], color: 0x8b9096 });
    const seat = area.socket({ name: 'lens', at, turn: [90, 0, 0], accepts: 'cap', holds: cap, onEmpty: () => void record(cap) });
    area.screw({ name: 'cap_thread', socket: seat, turns: 0.5 });
  }

  // --- The last video, and the lift -----------------------------------------------------------------------------------
  async function record(cap: Prop) {
    if (state.step !== 'cap') return;
    state.step = 'video';
    area.find<{ locked: boolean }>('lens').locked = true;
    cap.tag = '';
    lens.visible = true;
    red.material = new MeshBasicMaterial({ color: 0xff3020 });
    area.sound.play('click', camera.mesh);
    area.check('cap');
    await area.say('b_video');
    await area.say('b_smaller');
    await area.cutscene(async () => {
      area.sound.play('pulse');
      await area.say('b_rise');
      area.sound.play('crash');
      await area.animate(12, (part) => {
        const eased = part * part * (3 - 2 * part);
        lake.position.set(RISEN[0] * eased, RISEN[1] * eased, RISEN[2] * eased);
      });
      await area.say('b_risen');
    });
    state.step = 'lever';
    lever.locked = false;
    lamp.visible = true;
    area.sound.play('good', lamp);
    area.note('lever', 'Pull the last lever.');
    await area.say('b_lever');
  }

  // --- The last lever -------------------------------------------------------------------------------------------------
  const [lx, ly, lz] = LEVER;
  area.solid({ box: [0.4, 0.85, 0.4], at: [lx, 0.425, lz], color: 0x6d6558 });
  area.sign({ at: [lx, 0.6, lz + 0.21], width: 0.36, height: 0.16, paper: '#1c241f', line: 0.06, centred: true }, 'THE LAST\nLEVER');
  const lever = area.hinge({
    name: 'last_lever', at: LEVER, axis: 'x', degrees: 75, heavy: 0.7, locked: true,
    onOpen: () => void leave(), onLocked: () => area.remark('b_not_yet'),
  });
  area.solid({ parent: lever.part, box: [0.05, 0.5, 0.05], at: [0, 0.25, 0], color: 0x8b9096 });
  area.solid({ parent: lever.part, box: [0.2, 0.08, 0.08], at: [0, 0.52, 0], color: 0x86d8c4 });
  const lamp = area.decor({ ball: 0.045, at: [lx + 0.14, ly - 0.02, lz + 0.14], color: 0x86d8c4, glow: 1 });
  lamp.visible = false;

  async function leave() {
    if (state.step !== 'lever') return;
    state.step = 'space';
    lever.locked = true;
    lamp.visible = false;
    area.check('lever');
    await area.cutscene(async () => {
      area.sound.play('pulse');
      await area.animate(7, (part) => {
        const eased = part * part;
        lake.position.set(0, RISEN[1] + (HIGH[1] - RISEN[1]) * eased, RISEN[2] + (HIGH[2] - RISEN[2]) * eased);
        lake.scale.setScalar(1 - 0.6 * eased);
      });
      await area.say('b_lake');
      await area.game.fade(() => { lake.visible = false; sky.earth.visible = true; });
      await area.say('b_earth');
      area.sound.play('pulse');
      sky.galaxy.visible = true;
      await area.animate(4, (part) => {
        sky.earth.position.z = -90 - 90 * part;
        sky.earth.scale.setScalar(1 - 0.5 * part);
      });
      await area.say('b_galaxy');
      sky.others.visible = true;
      await area.animate(6, (part) => sky.others.geometry.setDrawRange(0, Math.ceil(part * sky.count)));
      await area.say('b_others');
    });
    await close([0, 1.95, -1.9]);
  }

  // --- Arriving -------------------------------------------------------------------------------------------------------
  state.step = 'mount';
  area.zone({
    name: 'arrive', at: [0, 1, 2], size: [DECK * 2, 2, 3], once: true,
    onEnter: () => {
      area.note('mount', 'One last video. Put the camera on the tripod.');
      void area.say('b_arrive');
    },
  });
}

/** A round stone deck with a rail all round, so there is no way to fall off. */
function buildDeck(area: Area) {
  area.solid({ cylinder: [DECK + 0.2, 0.5], at: [0, -0.25, 0], color: 0x56524a });
  for (const [radius, color] of [[1.9, 0x3b8f86], [1.8, 0x56524a]] as const) {
    area.decor({ cylinder: [radius, 0.01], at: [0, radius > 1.85 ? 0.002 : 0.008, 0], color, glow: 0.25 });
  }
  const side = 2 * DECK * Math.tan(Math.PI / 8) + 0.1;
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4;
    const rail = area.group([Math.sin(angle) * DECK, 0, Math.cos(angle) * DECK], (i * 45));
    area.solid({ parent: rail, box: [side, 0.07, 0.08], at: [0, 1, 0], color: 0x86d8c4 });
    area.solid({ parent: rail, box: [side, 0.07, 0.08], at: [0, 0.55, 0], color: 0x56524a });
    area.solid({ parent: rail, box: [0.1, 1, 0.1], at: [side / 2, 0.5, 0], color: 0x56524a });
  }
}

/** The lake with its ring of light, the shore, the trees and the town. It is only looked at. */
function buildLake(area: Area) {
  const lake = area.group();
  const flat = (radius: number, y: number, color: ColorRepresentation, glow = 0.2) =>
    area.decor({ parent: lake, cylinder: [radius, 0.05], at: [0, y, 0], color, glow });
  flat(34, -0.8, 0x2c3b2c);
  flat(26, -0.7, 0x12324a, 0.35);
  const ring = new Mesh(new TorusGeometry(9, 0.25, 8, 64), new MeshBasicMaterial({ color: 0x86d8c4 }));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = -0.55;
  lake.add(ring);
  for (let i = 0; i < 24; i++) {
    const angle = (i * Math.PI * 2) / 24;
    area.decor({ parent: lake, cylinder: [0.9, 3 + (i % 3)], at: [Math.sin(angle) * 29, 0.8, Math.cos(angle) * 29], color: 0x1d2b22 });
  }
  for (let i = 0; i < 8; i++) {
    area.decor({ parent: lake, box: [1, 0.8, 1], at: [-6 + (i % 4) * 2.2, -0.3, -29.5 + Math.floor(i / 4) * 1.8], color: 0xffd9a0, glow: 0.8 });
  }
  return lake;
}

/** Stars, the earth, the Milky Way and the other lights. */
function buildSky(area: Area) {
  // Fixed numbers that look scattered.
  const spread = (n: number, seed: number) => (Math.sin(n * 12.9898 + seed * 78.233) * 43758.5453) % 1;
  const points = (count: number, size: number, color: number, place: (n: number) => V3) => {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(Array.from({ length: count }, (_, n) => place(n)).flat(), 3));
    const cloud = new Points(geometry, new PointsMaterial({ color, size, sizeAttenuation: false, fog: false }));
    cloud.frustumCulled = false;
    area.scene.add(cloud);
    return cloud;
  };
  const dome = (radius: number, turn: number, up: number): V3 =>
    [radius * Math.cos(up) * Math.sin(turn), radius * Math.sin(up), radius * Math.cos(up) * Math.cos(turn)];
  points(700, 2, 0xdfe6ff, (n) => dome(200, spread(n, 1) * Math.PI * 2, Math.abs(spread(n, 2)) * 1.4));
  const galaxy = points(2500, 2, 0xb9b0e0, (n) => {
    const turn = spread(n, 3) * Math.PI * 2;
    return dome(190, turn, 0.35 + 0.3 * Math.sin(turn + 2) + spread(n, 4) * spread(n, 5) * 0.35);
  });
  const count = 60;
  const others = points(count, 7, 0xffc46a, (n) => dome(180, Math.PI + spread(n, 6) * 1.3, 0.05 + Math.abs(spread(n, 7)) * 0.6));
  galaxy.visible = others.visible = false;

  const earth = area.group([0, -12, -90]);
  area.decor({ parent: earth, ball: 20, at: [0, 0, 0], color: 0x2456a8, glow: 0.45 });
  for (let i = 0; i < 9; i++) {
    const [turn, up] = [spread(i, 8) * 1.1, spread(i, 9) * 1.1];
    area.decor({ parent: earth, ball: 3 + Math.abs(spread(i, 10)) * 3, at: dome(16, turn, up), color: 0x4f8a52, glow: 0.45 });
  }
  earth.visible = false;
  return { earth, galaxy, others, count };
}
