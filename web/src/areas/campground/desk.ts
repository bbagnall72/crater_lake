import { Group, Vector3, type Object3D } from 'three';
import type { Area, V3 } from '../../engine/area';
import type { Knocks } from '../../engine/knock';
import { METAL, WOOD, type Material, type Prop } from '../../engine/physics';
import { wear } from './camp';
import { THINGS } from './layout';
import { COUNTER_TOP, type DeskThing } from './models/office';
import type { Placed } from './place';

const PAPER: Material = { density: 90, bounce: 0.05, friction: 0.7 };
/** Metres a second at which a hand has to come down on the bell, and how near. */
const [SLAP, NEAR] = [0.45, 0.095];

interface OnDesk { name: DeskThing; tag?: string; size: V3; x: number; z: number; turn: number; material?: Material; knocks?: Knocks; color: number }
const DESK: OnDesk[] = [
  { name: 'guest_book', size: [0.34, 0.034, 0.24], x: 0.62, z: -0.83, turn: 6, material: PAPER, knocks: 'board', color: 0x6b2d26 },
  { name: 'pen_blue', tag: 'pen', size: [0.013, 0.013, 0.15], x: 0.92, z: -0.72, turn: 65, knocks: 'small', color: 0x2a3d8a },
  { name: 'pen_red', tag: 'pen', size: [0.013, 0.013, 0.15], x: 1.12, z: -0.7, turn: 20, knocks: 'small', color: 0xb23a2c },
  { name: 'pen_yellow', tag: 'pen', size: [0.013, 0.013, 0.15], x: 1.2, z: -0.86, turn: -50, knocks: 'small', color: 0xd8b23c },
  { name: 'pen_jar', size: [0.085, 0.11, 0.085], x: 1.02, z: -0.98, turn: 0, material: METAL, knocks: 'tin', color: 0x4d6d8a },
  { name: 'map_1', size: [0.12, 0.012, 0.21], x: -0.62, z: -0.76, turn: 8, material: PAPER, knocks: 'paper', color: 0xe8e2d2 },
  { name: 'map_2', size: [0.12, 0.012, 0.21], x: -0.8, z: -0.8, turn: -12, material: PAPER, knocks: 'paper', color: 0xe8e2d2 },
  { name: 'map_3', size: [0.12, 0.012, 0.21], x: -0.98, z: -0.76, turn: 3, material: PAPER, knocks: 'paper', color: 0xe8e2d2 },
  { name: 'postcards', size: [0.15, 0.031, 0.1], x: -1.22, z: -0.8, turn: 14, material: PAPER, knocks: 'paper', color: 0xe8e2d2 },
  { name: 'till', size: [0.42, 0.22, 0.4], x: -1.75, z: -0.9, turn: 0, material: { density: 140, bounce: 0.05, friction: 0.8 }, knocks: 'tool', color: 0x3f4446 },
];

/** The front desk: a bell to slap, and everything else is there to be picked up. */
export function addDesk(area: Area, office: Object3D, loose: Placed['loose'], night: boolean) {
  const [[, , turn]] = THINGS.office;
  const at = (x: number, y: number, z: number): V3 => office.localToWorld(new Vector3(x, COUNTER_TOP[1] + y, z)).toArray();
  office.updateWorldMatrix(true, false);
  for (const { name, tag, size, x, z, turn: askew, material = WOOD, knocks, color } of DESK) {
    const prop = area.prop({ name, tag: tag ?? name, box: size, at: at(x, size[1] / 2 + 0.001, z), turn: [0, turn + askew, 0], color, material, knocks });
    if (tag === 'pen') prop.tip = new Vector3(0, 0, 0.08);
    const look = loose(name, turn + askew);
    look.position.y = -size[1] / 2;
    wear(prop, look);
  }
  const book = area.find<Prop>('guest_book');
  book.slip = 1.2; // doors swing shut on it
  let read = false;
  book.onGrab = () => { if (!read && night) area.remark('book'); read = true; };
  addBell(area, office, at, night);
  if (!night) return;
  const note = area.page({ name: 'office_note', at: at(-0.24, 0.004, -0.74), turn: [-90, turn - 9, 0], size: [0.16, 0.2] }, 'GONE TO FIX THE LIGHT.\nBack in 5 min.\n   - Bev\n\n(Longer? Ask at the fire, site 9.)');
  let known = false;
  note.onGrab = () => {
    if (known) return;
    known = true;
    area.note('ask_fire', 'Bev owns the campground. Ask about her at the campfire, site 9.');
    void area.say('office_note');
  };
}

/** It rings when a hand comes down on it, or when something falls on it. */
function addBell(area: Area, office: Object3D, at: (x: number, y: number, z: number) => V3, night: boolean) {
  const bell = area.group(COUNTER_TOP, 0, office);
  area.decor({ parent: bell, cylinder: [0.045, 0.012], at: [0, 0.006, 0], color: 0x2a2a2a });
  const cap = new Group();
  bell.add(cap);
  const dome = area.decor({ parent: cap, ball: 0.038, at: [0, 0.016, 0], color: 0xd9dcdf, glow: night ? 0.08 : 0.35 });
  const knob = area.decor({ parent: bell, cylinder: [0.006, 0.016], at: [0, 0.06, 0], color: 0xb9bdc0, glow: night ? 0.05 : 0.2 });
  const top = new Vector3(...at(COUNTER_TOP[0], 0.06, COUNTER_TOP[2]));
  let [since, rings, said, swing] = [9, 0, 0, 0];
  const ring = (loud: number) => {
    if (since < 0.12) return;
    since = 0;
    swing = Math.min(1, loud);
    rings++;
    area.sound.play('desk_bell', bell, 0.98 + 0.04 * Math.random(), 0.35 + 0.65 * Math.min(1, loud));
  };
  const state = { get rings() { return rings; } };
  area.register('office_bell', state);
  const collider = area.makeSolid(area.block({ parent: bell, box: [0.07, 0.05, 0.07], at: [0, 0.025, 0] }), { box: [0.072, 0.052, 0.072] });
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
    knob.position.y = 0.06 - 0.006 * Math.max(0, 1 - since * 12);
    cap.rotation.z = Math.sin(area.time * 70) * 0.02 * swing;
    area.game.player.hands.forEach((hand, i) => {
      hand.hold.getWorldPosition(spot);
      const fall = (before[i].y - spot.y) / Math.max(dt, 0.004);
      // The palm, or the tip of a finger.
      const tip = hand.fingertip();
      const near = Math.min(spot.distanceTo(top), tip ? tip.distanceTo(top) + 0.05 : 9);
      if (near > NEAR * 1.5) inside[i] = false;
      else if (near < NEAR && !inside[i] && fall > SLAP && fall < 20) {
        inside[i] = true;
        ring(fall / 2.2);
        hand.pulse(0.7, 45);
      }
      before[i].copy(spot);
    });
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
