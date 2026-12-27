import { BULB, lantern as drawLantern } from '../../objects/lantern';
import { cot } from '../../objects/cot';
import { Group, Vector3, type IUniform, type Vector4 } from 'three';
import { BOOK, type GuestBook } from './guestBook';
import type { Area, V3 } from '../../engine/area';
import { CLOTH, METAL, type Prop } from '../../engine/physics';
import { THINGS } from './layout';
import type { Night } from './night';
import type { Placed } from './place';

const [[DX, DZ, DTURN]] = THINGS.dock;
const A = (DTURN * Math.PI) / 180;
/** A place on the dock: metres to the right of its middle line and out from the land. */
const dock = (across: number, y: number, along: number): V3 => [DX + across * Math.cos(A) + along * Math.sin(A), y, DZ - across * Math.sin(A) + along * Math.cos(A)];
const DECK = 0.17;
const CRATE = 0.45;
/** Metres that the pen has to go over the page for a signature. */
const SIGNATURE = 0.22;
/** The ring under the lake: how far out from the land its middle is, and how wide it is. */
const RING = { along: 47, wide: 27 };

/** The bed in the canvas tent of site 1, measured from the middle of its tent. */
const [[TX, TZ]] = THINGS.tent_canvas;
export const TENT = { at: [TX, 0.28, TZ + 0.35] as V3, turn: 180 };

/** Everybody else has gone to bed. The owner has to be found, the book signed, and then there is a bed. */
export function addCheckIn(area: Area, loose: Placed['loose'], night: Night, ring: IUniform<Vector4>) {
  addRadio(area, night);
  addOwner(area, loose, night, ring);
}

/** Her radio lies in front of the washroom, below the lamp that she did not get round to. */
function addRadio(area: Area, night: Night) {
  const [[x, z]] = THINGS.washroom;
  const lamp = night.glow([x, 2.25, z + 2.05], 0xffe6b4, 0, 9);
  const fixture = area.group([x, 2.3, z + 1.8]);
  const buzz = area.loop('lamp_buzz', fixture, 0.9);
  let [on, next] = [true, 0];
  area.onUpdate(() => {
    if (area.time > next) {
      // Mostly on, with fits of going on and off.
      on = !on;
      next = area.time + (on ? (Math.random() < 0.6 ? 0.04 + Math.random() * 0.2 : 1.5 + Math.random() * 4) : 0.03 + Math.random() * 0.16);
      if (on) area.sound.play('tick', fixture, 1.6, 0.12, 1);
    }
    lamp.power = on ? 2.6 : 0.12;
    buzz.set(on ? 0.35 : 0.05);
  });
  const radio = area.prop({ name: 'radio', tag: 'radio', box: [0.062, 0.032, 0.15], at: [x + 0.12, 0.118, z + 2.55], turn: [0, 28, 0], color: 0x2b2f31, material: METAL });
  area.decor({ parent: radio.mesh, cylinder: [0.007, 0.13], at: [-0.02, 0.002, -0.135], turn: [90, 0, 0], color: 0x1d1f20 });
  area.decor({ parent: radio.mesh, box: [0.044, 0.003, 0.05], at: [0, 0.017, 0.035], color: 0x15181a });
  for (let i = 0; i < 4; i++) area.decor({ parent: radio.mesh, box: [0.036, 0.003, 0.004], at: [0, 0.0185, 0.018 + i * 0.011], color: 0x5a6266 });
  area.decor({ parent: radio.mesh, box: [0.046, 0.003, 0.022], at: [0, 0.017, -0.035], color: 0x9fd06a, glow: 0.9 });
  const lit = area.decor({ parent: radio.mesh, ball: 0.005, at: [0.02, 0.017, -0.062], color: 0xff3a24, glow: 1 });
  const red = night.glow([x + 0.12, 0.3, z + 2.55], 0xff2a18, 0, 1.6);
  let called = false;
  area.onUpdate(() => {
    const blink = !called && area.time % 1.6 < 0.25;
    lit.visible = called || blink;
    red.at.copy(radio.mesh.position).y += 0.12;
    red.power = blink ? 0.12 : 0;
  });
  radio.onGrab = async () => {
    if (called) return;
    called = true;
    area.check('washroom');
    area.sound.play('radio_on', radio.mesh, 1, 0.7, 1.5);
    await area.wait(0.8);
    if (!area.marked('checked_in')) await area.say('radio');
    area.sound.play('radio_off', radio.mesh, 1, 0.6, 1.5);
    if (!area.marked('checked_in')) area.note('bring_book', 'Bev is at the end of the dock. Bring her the guest book and a pen from the front desk.');
  };
}

function addOwner(area: Area, loose: Placed['loose'], night: Night, ring: IUniform<Vector4>) {
  // Her crate, with a lantern on it, and room for a book.
  const crate = area.group(dock(-0.36, DECK, 10.55), DTURN);
  crate.add(loose('crate', DTURN));
  area.surface = 'wood';
  area.block({ parent: crate, box: [0.86, CRATE, 0.45], at: [0, CRATE / 2, 0] });
  area.surface = 'earth';
  const { lamp: lantern } = drawLantern(true);
  lantern.position.set(-0.3, CRATE, -0.05);
  crate.add(lantern);
  night.glow(dock(-0.66, DECK + CRATE + BULB, 10.5), 0xffc070, 0.75, 7);
  area.block({ parent: crate, box: [0.16, 0.34, 0.16], at: [-0.3, CRATE + 0.17, -0.05] });

  let signed = area.marked('checked_in');
  let met = false;
  const page = area.socket({
    name: 'crate_top', parent: crate, at: [0.14, CRATE + BOOK[1] / 4 + 0.001, 0], accepts: 'guest_book', reach: 0.24,
    onFill: () => { if (!signed) { met = true; area.remark('bev_book'); } },
  });
  const fits = page.fits.bind(page);
  const up = new Vector3();
  page.fits = (prop) => fits(prop) && (
    // A deliberate click can place it on a normal screen. In VR, let it land first.
    prop.held ? area.game.player.flat :
      up.set(0, 1, 0).applyQuaternion(prop.mesh.quaternion).y > 0.995 &&
      Math.abs(prop.mesh.position.y - page.position().y) < 0.03
  );
  const bev = area.character({
    who: 'owner', at: dock(0.42, DECK, 11.05), turn: DTURN - 58, notices: false, pose: 'hold',
    onTalk: async () => {
      if (signed) return area.say('bev_after');
      if (page.prop) return area.say('bev_book');
      await area.say(met ? 'bev_waiting' : 'bev_hello');
      if (!met) area.note('bring_book', 'Bev is at the end of the dock. Bring her the guest book and a pen from the front desk.');
      met = true;
    },
  });
  // She speaks first when somebody walks up.
  area.zone({ name: 'bev_near', at: dock(0, 1, 9.2), size: [2.6, 2.4, 2.6], once: true, onEnter: () => { if (!met && !signed && !area.game.dialogue.busy) void bev.talk(); } });
  // Her rod, its line, and a red float.
  const rod = new Group();
  bev.group.add(rod);
  area.decor({ parent: rod, cylinder: [0.007, 2.1], at: [-0.15, 1.42, 1.2], turn: [66, 0, 0], color: 0x3c2f24 });
  area.decor({ parent: rod, cylinder: [0.013, 0.3], at: [-0.15, 1.0, 0.26], turn: [66, 0, 0], color: 0x8a6a48 });
  area.decor({ parent: rod, cylinder: [0.0012, 2.05], at: [-0.15, 0.82, 2.16], color: 0xc9d2d6, glow: 0.2 });
  const float = area.decor({ parent: rod, ball: 0.03, at: [-0.15, -0.2, 2.16], color: 0xd8382a, glow: 0.3 });
  area.onUpdate(() => { float.position.y = -0.2 + 0.012 * Math.sin(area.time * 1.7); });

  // A pen that goes over the page writes.
  let [ink, scratch] = [0, 0];
  const last = new Map<Prop, Vector3>();
  const tip = new Vector3();
  const book = area.find<GuestBook>('guest_book_pages');
  const sign = async () => {
    signed = true;
    book.sign();
    page.locked = true;
    area.mark('checked_in');
    for (const id of ['checkin', 'no_clerk', 'ask_fire', 'washroom', 'bring_book']) area.check(id);
    await area.wait(0.4);
    await area.say('bev_signed');
    area.note('bed', 'Checked in. The bed is in the canvas tent on site 1, on the north loop.');
    await glow(area, ring);
  };
  area.onUpdate(() => {
    if (signed || !page.prop) return;
    for (const pen of area.physics.props) {
      if (pen.tag !== 'pen' || !pen.held) { last.delete(pen); continue; }
      crate.worldToLocal(pen.mesh.localToWorld(tip.copy(pen.tip!)));
      const over = Math.abs(tip.x - 0.14) < 0.24 && Math.abs(tip.z) < 0.18 && tip.y > CRATE - 0.03 && tip.y < CRATE + 0.13;
      const from = last.get(pen);
      if (!over || !book.open) { last.delete(pen); continue; }
      if (from) {
        const moved = Math.min(0.05, from.distanceTo(tip));
        [ink, scratch] = [ink + moved, scratch + moved];
        if (scratch > 0.05) { scratch = 0; area.sound.play('scribble', pen.mesh, 0.9 + Math.random() * 0.3, 0.5, 1.5); }
      }
      last.set(pen, tip.clone());
      if (ink > SIGNATURE) { void sign(); return; }
    }
  });
  area.workSpots.push({ position: () => page.position(), takes: (prop) => prop.tag === 'pen' && !signed && !!page.prop && book.open, click: () => { area.sound.play('scribble', page.place); void sign(); } });
}

/** Something round and very large lies under the water. For half a minute it gives light. */
async function glow(area: Area, ring: IUniform<Vector4>) {
  const [x, , z] = dock(0, 0, RING.along);
  const hum = area.loop('lake_hum', area.group([x, -1, z]), 22);
  const show = (bright: number) => { ring.value.set(x, z, RING.wide, bright); hum.set(bright * 0.9, 0.96 + 0.04 * bright); };
  area.sound.play('radio_on', undefined, 0.5, 0.12);
  await area.animate(5, (part) => show(part * part));
  const speaking = area.say('lake_glow');
  await area.animate(9, (part) => show(0.92 + 0.08 * Math.cos(part * 20)));
  await speaking;
  await area.animate(6, (part) => show(1 - part));
  hum.set(0);
}

/** The bed. Folding back its cover is going to bed, for whoever has checked in. */
export function addBed(area: Area, loose: Placed['loose'], dark: boolean) {
  const bed = area.group([TX, 0.28, TZ - 1.23]);
  bed.add(cot());
  area.prop({ name: 'pillow', tag: 'pillow', dress: 'pillow', box: [0.54, 0.11, 0.29], at: [TX - 0.74, 0.28 + 0.47, TZ - 1.23], turn: [0, 90, 0], color: 0xd8ceb4, material: CLOTH });
  const blanket = loose('bed_cover');
  if (!dark) {
    blanket.position.set(0.9, 0.418, 0);
    bed.add(blanket);
    return;
  }
  let asleep = false;
  const cover = area.hinge({
    name: 'bed_cover', at: [TX + 0.9, 0.28 + 0.418, TZ - 1.23], axis: 'z', degrees: -140, sounds: { start: 'pillow', open: 'pillow' },
    onOpen: async () => {
      if (asleep) return;
      if (!area.marked('checked_in')) {
        area.remark('not_my_tent');
        cover.moveTo(0);
        return;
      }
      asleep = true;
      area.check('bed');
      await area.say('good_night');
      area.mark('slept');
      area.go('campground');
    },
  });
  cover.part.add(blanket);
  area.block({ parent: cover.part, box: [0.39, 0.06, 0.59], at: [-0.195, 0.03, 0] });
}
