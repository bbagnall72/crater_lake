import { addKeys } from './keys';
import { addGuestBook, BOOK } from './guestBook';
import { addTill } from './till';
import { penModel } from './models/keys';
import { PICTURES } from './pictures';
import { litPaint, type Daylight } from '../../engine/paint';
import { Group, Mesh, MeshLambertMaterial, Vector3, type Object3D } from 'three';
import type { Area, V3 } from '../../engine/area';
import type { Knocks } from '../../engine/knock';
import { WOOD, type Material } from '../../engine/physics';
import { turnOf } from '../../engine/shapes';
import { BELL, drawBellCap, drawBellFoot, drawBellKnob, MAP, storePaint, TILL } from '../../objects/store';
import { wear } from './camp';
import { THINGS } from './layout';
import { COUNTER_TOP, RACK, rackBlocks, type DeskThing } from './models/office';
import type { Night } from './night';
import type { Placed } from './place';

/** The cup for the pens: half its width, height and the thickness of its wall. */
const JAR = { r: 0.045, high: 0.11, wall: 0.007, x: 1.02, z: -0.98 };
const PEN = 0.15;
const PAPER: Material = { density: 90, bounce: 0.05, friction: 0.7 };
/** Metres a second at which a hand has to come down on the bell, and how near. */
const [SLAP, NEAR] = [0.45, 0.095];

interface OnDesk { name: DeskThing | 'pen_blue' | 'pen_red' | 'pen_yellow'; tag?: string; size: V3; x: number; z: number; turn: number; material?: Material; knocks?: Knocks; color: number }
const DESK: OnDesk[] = [
  { name: 'pen_blue', tag: 'pen', size: [0.013, 0.013, 0.15], x: 0.92, z: -0.72, turn: 65, knocks: 'small', color: 0x2a3d8a },
  { name: 'pen_red', tag: 'pen', size: [0.013, 0.013, 0.15], x: 1.12, z: -0.7, turn: 20, knocks: 'small', color: 0xb23a2c },
  { name: 'pen_yellow', tag: 'pen', size: [0.013, 0.013, 0.15], x: 1.2, z: -0.86, turn: -50, knocks: 'small', color: 0xd8b23c },
  { name: 'postcards', size: [0.15, 0.031, 0.1], x: -1.22, z: -0.8, turn: 14, material: PAPER, knocks: 'paper', color: 0xe8e2d2 },
];

/** The front desk: a bell to slap, and everything else is there to be picked up. */
export function* addDesk(area: Area, office: Object3D, loose: Placed['loose'], daylight: Daylight, night?: Night) {
  const [[, , turn]] = THINGS.office;
  const at = (x: number, y: number, z: number): V3 => office.localToWorld(new Vector3(x, COUNTER_TOP[1] + y, z)).toArray();
  office.updateWorldMatrix(true, false);
  const keys = addKeys(area, office, daylight);
  yield 'desk pens';
  const penPaint = night ? litPaint(PICTURES.office, 0.1) : daylight.paint({ map: PICTURES.office, gloss: true });
  if (penPaint instanceof MeshLambertMaterial) night?.lightOffice(penPaint);
  const pen = new Mesh(penModel().build(), penPaint);
  for (const { name, tag, size, x, z, turn: askew, material = WOOD, knocks, color } of DESK) {
    yield `desk ${name}`;
    const prop = area.prop({ name, tag: tag ?? name, box: size, at: at(x, size[1] / 2 + 0.001, z), turn: [0, turn + askew, 0], color, material, knocks });
    if (tag === 'pen') {
      prop.tip = new Vector3(0, 0, 0.08);
      wear(prop, pen.clone());
      continue;
    }
    const look = loose(name, turn + askew);
    look.position.y = -size[1] / 2;
    wear(prop, look);
  }
  yield 'guest book';
  addGuestBook(area, at(0.60, BOOK[1] / 2 + 0.001, -0.83), turn + 6, night);
  yield 'till';
  addTill(area, at(-1.62, TILL[1] / 2 + 0.001, -0.9), turn + 180, night);
  yield 'pen jar';
  const { jar, pens } = addPenJar(area, at, loose);
  yield 'map rack';
  yield* addMaps(area, office, at, turn, night);
  yield 'desk bell';
  addBell(area, office, at, night);
  if (night) {
    yield 'office note';
    const note = area.page({ name: 'office_note', at: at(-0.24, 0.004, -0.74), turn: [-90, turn - 9, 0], size: [0.16, 0.2] }, 'GONE TO FIX THE LIGHT.\nBack in 5 min.\n   - Bev\n\n(Longer? Ask at the fire, site 9.)');
    let known = false;
    note.onGrab = () => {
      if (known) return;
      known = true;
      area.note('ask_fire', 'Bev owns the campground. Ask about her at the campfire, site 9.');
      void area.say('office_note');
    };
  }
  return { keys, jar, pens };
}

/** The cup for the pens. One that is let go above it slides in, and it can be carried about with the pens in it. */
function addPenJar(area: Area, at: (x: number, y: number, z: number) => V3, loose: Placed['loose']) {
  const jar = area.prop({ name: 'pen_jar', tag: 'pen_jar', cylinder: [JAR.r, JAR.high], hollow: JAR.wall, at: at(JAR.x, JAR.high / 2 + 0.001, JAR.z), color: 0x4d6d8a, material: { density: 900, bounce: 0.05, friction: 0.6 }, knocks: 'tin' });
  const look = loose('pen_jar');
  look.position.y = -JAR.high / 2;
  wear(jar, look);
  const pens = area.physics.props.filter((p) => p.tag === 'pen');
  const [up, off] = [new Vector3(), new Vector3()];
  pens.forEach((pen, i) => {
    pen.onRelease = () => {
      up.set(0, 1, 0).applyQuaternion(jar.mesh.quaternion);
      if (jar.held || up.y < 0.9) return;
      const mouth = jar.mesh.position.clone().addScaledVector(up, JAR.high / 2);
      off.copy(pen.mesh.position).sub(mouth);
      // Its middle, or its tip, is over the opening.
      const tip = pen.mesh.localToWorld(pen.tip!.clone()).sub(mouth);
      const near = (v: Vector3) => Math.hypot(v.x, v.z) < 0.085 && v.y > -0.09 && v.y < 0.24;
      if (!near(off) && !near(tip)) return;
      const a = i * 2.1;
      const stand = mouth.addScaledVector(up, PEN / 2 - 0.03).add(new Vector3(Math.cos(a) * 0.012, 0, Math.sin(a) * 0.012));
      area.physics.moveTo(pen, stand, turnOf([90, a * 57, 0]));
    };
  });
  return { jar, pens };
}

/** Maps to take along, in a wooden rack of three pockets that stand one behind the other. One that is let go by its pocket slips back in. */
function* addMaps(area: Area, office: Object3D, at: (x: number, y: number, z: number) => V3, turn: number, night?: Night) {
  const { x, z, pockets, step, lean, lift } = RACK;
  area.surface = 'wood';
  const rack = area.group([x, COUNTER_TOP[1], z], 0, office);
  for (const block of rackBlocks()) area.block({ parent: rack, ...block });
  area.surface = 'earth';
  const a = (lean * Math.PI) / 180;
  const slots = Array.from({ length: pockets * 2 }, (_, i) => {
    const [pocket, second] = [Math.floor(i / 2), i % 2];
    // Upright, leaning on the board behind it: its middle is half its height up along that board.
    const up = MAP[2] / 2 + 0.004;
    const out = 0.004 + 0.0062 * second + MAP[1] / 2;
    const y = pocket * lift + 0.012 + up * Math.cos(a) + out * Math.sin(a);
    const back = -pocket * step + RACK.foot - up * Math.sin(a) + out * Math.cos(a);
    return new Vector3(...at(x + (second ? 0.004 : -0.003), y, z + back));
  });
  const full = new Set(slots);
  const rotation = turnOf([90 - lean, turn, 0]);
  for (const [i, home] of slots.entries()) {
    yield 'desk maps';
    const prop = area.prop({ name: `map_${i + 1}`, tag: 'map', dress: 'camp_map', box: MAP, at: home.toArray(), turn: [90 - lean, turn, 0], color: 0xe8e2d2, material: PAPER, knocks: 'paper', pinch: 'page' });
    const { material } = prop.mesh as Mesh;
    if (material instanceof MeshLambertMaterial) night?.lightOffice(material);
    let slot = home;
    area.physics.fix(prop, 0.012);
    prop.onFree = () => { full.delete(slot); };
    prop.onRelease = () => {
      if (prop.stuck) return;
      const near = slots.filter((p) => !full.has(p) && prop.mesh.position.distanceTo(p) < 0.12).sort((p, q) => prop.mesh.position.distanceTo(p) - prop.mesh.position.distanceTo(q))[0];
      if (!near) return;
      slot = near;
      full.add(slot);
      area.physics.moveTo(prop, slot, rotation);
      area.physics.fix(prop, 0.012);
    };
  }
}

/** It rings when a hand comes down on it, or when something falls on it. */
function addBell(area: Area, office: Object3D, at: (x: number, y: number, z: number) => V3, night?: Night) {
  const bell = area.group(COUNTER_TOP, 0, office);
  const paint = storePaint();
  night?.lightOffice(paint);
  bell.rotation.y = 0.12;
  bell.add(new Mesh(drawBellFoot().build(), paint));
  const cap = new Group();
  bell.add(cap);
  const dome = new Mesh(drawBellCap().build(), paint);
  cap.add(dome);
  const knob = new Mesh(drawBellKnob().build(), paint);
  bell.add(knob);
  const top = new Vector3(...at(COUNTER_TOP[0], BELL.high, COUNTER_TOP[2]));
  let [since, rings, said, swing, lift] = [9, 0, 0, 0, 1];
  const ring = (loud: number) => {
    if (since < 0.12) return;
    since = 0;
    swing = Math.min(1, loud);
    lift = 0;
    knob.position.y = -0.010;
    rings++;
    area.sound.play('desk_bell', bell, 0.98 + 0.01 * (rings % 5), 0.35 + 0.65 * Math.min(1, loud));
  };
  const state = { get rings() { return rings; } };
  area.register('office_bell', state);
  const collider = area.makeSolid(area.block({ parent: bell, box: [0.09, 0.09, 0.09], at: [0, 0.045, 0] }), { box: [0.092, 0.092, 0.092] });
  area.physics.onTouch(collider, ({ push, other }) => { if (other) ring(0.3 + push * 0.4); });
  const headset = () => area.game.player.renderer.xr.isPresenting;
  area.selectable({ name: 'office_bell.ring', object: dome, label: 'Hit the bell', range: 1.6, enabled: () => !headset(), action: () => ring(0.8) });

  const before = area.game.player.hands.map(() => new Vector3(0, -9, 0));
  const inside = [false, false];
  const spot = new Vector3();
  area.onUpdate((dt) => {
    since += dt;
    // The knob goes down with the blow and the dome shivers.
    swing = Math.max(0, swing - dt * 2.5);
    cap.rotation.z = Math.sin(area.time * 70) * 0.02 * swing;
    let pressed = false;
    area.game.player.hands.forEach((hand, i) => {
      hand.hold.getWorldPosition(spot);
      const fall = (before[i].y - spot.y) / Math.max(dt, 0.004);
      // The palm, or the tip of a finger.
      const tip = hand.fingertip();
      const near = Math.min(spot.distanceTo(top), tip ? tip.distanceTo(top) + 0.05 : 9);
      const over = (p: Vector3) => Math.hypot(p.x - top.x, p.z - top.z) < 0.058 &&
        p.y < top.y + 0.067 && p.y > top.y - 0.11;
      if (near > NEAR * 1.5) inside[i] = false;
      else if (near < NEAR && !inside[i] && fall > SLAP && fall < 20) {
        inside[i] = true;
        ring(fall / 2.2);
        hand.pulse(0.7, 45);
      }
      pressed ||= inside[i] && (over(spot) || !!tip && over(tip));
      before[i].copy(spot);
    });
    lift = pressed ? 0 : Math.min(1, lift + dt / 0.5);
    knob.position.y = -0.010 * (1 - lift * lift * (3 - 2 * lift));
    cap.position.y = knob.position.y * 0.35;
    // Nobody comes. Wally says so, once the bell has died away.
    if (since < 1.5 || since - dt >= 1.5 || !rings) return;
    if (!night) { if (!said++) area.remark('bell_day'); return; }
    if (!said) {
      said = 1;
      area.note('no_clerk', 'Nobody is at the front desk. Find out who runs this place.');
      area.remark('bell_nobody');
    } else if (said === 1) { said = 2; area.remark('bell_again'); }
  });
}
