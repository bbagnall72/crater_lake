import { addBev } from './bev';
import { BULB, lantern as drawLantern } from '../../objects/lantern';
import { cot, cotWidth } from '../../objects/cot';
import { Vector3, Vector4, type IUniform } from 'three';
import { BOOK, type GuestBook } from './guestBook';
import type { Area, V3 } from '../../engine/area';
import { isBuilt } from '../../engine/game';
import { addBed as sleepOn } from '../../engine/parts/bed';
import { CLOTH, METAL, type Prop } from '../../engine/physics';
import { THINGS } from './layout';
import type { Night } from './night';
import { greetOffice, type OfficeScore } from './officeScore';
import type { Placed } from './place';

const [[DX, DZ, DTURN]] = THINGS.dock;
const A = (DTURN * Math.PI) / 180;
/** A place on the dock: metres to the right of its middle line and out from the land. */
const dock = (across: number, y: number, along: number): V3 => [DX + across * Math.cos(A) + along * Math.sin(A), y, DZ - across * Math.sin(A) + along * Math.cos(A)];
const DECK = 0.17;
const CRATE = 0.45;
/** Metres that the pen has to go over the page for the whole line. */
const SIGNATURE = 0.5;
/** The ring under the lake: how far out from the land its middle is, and how wide it is. */
const RING = { along: 47, wide: 27 };

/** The bed in the canvas tent of site 1, measured from the middle of its tent. */
const [[TX, TZ]] = THINGS.tent_canvas;
export const TENT = { at: [TX, 0.28, TZ + 0.35] as V3, turn: 180 };

/** Everybody else has gone to bed. The owner has to be found, the book signed, and then there is a bed. */
export function addCheckIn(area: Area, loose: Placed['loose'], night: Night, ring: IUniform<Vector4>, score: () => OfficeScore) {
  addRadio(area, night);
  addOwner(area, loose, night, ring, score);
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

function addOwner(area: Area, loose: Placed['loose'], night: Night, ring: IUniform<Vector4>, score: () => OfficeScore) {
  // Her crate, with a lantern on it, and room for a book.
  const crate = area.group(dock(-0.36, DECK, 10.55), DTURN);
  crate.add(loose('crate', DTURN));
  area.surface = 'wood';
  area.block({ parent: crate, box: [0.86, CRATE, 0.45], at: [0, CRATE / 2, 0] });
  area.surface = 'earth';
  const { lamp: lantern } = drawLantern(true);
  lantern.position.set(-0.3, CRATE, -0.05);
  crate.add(lantern);
  const wick = dock(-0.66, DECK + CRATE + BULB, 10.5);
  night.glow(wick, 0xffc070, 0.75, 7);
  night.follow(new Vector4(...wick, 0.42));
  area.block({ parent: crate, box: [0.16, 0.34, 0.16], at: [-0.3, CRATE + 0.17, -0.05] });

  let signed = area.marked('checked_in');
  let met = false;
  let greeting: Promise<void> | undefined;
  // The crate is low. This is the moment to learn how to kneel.
  let shown = -Infinity;
  const kneel = () => {
    const { player } = area.game;
    if (signed || player.crouched || !page.prop || area.time - shown < 20) return;
    shown = area.time;
    area.game.toast(player.flat ? 'Press C to kneel beside the crate, then sign with the pen. C again: stand up.'
      : 'Press B on the right controller to kneel beside the crate, then sign with the pen. B again: stand up.', 9);
  };
  const greet = () => greeting ??= greetOffice(area, score());
  const page = area.socket({
    name: 'crate_top', parent: crate, at: [0.14, CRATE + BOOK[1] / 4 + 0.001, 0], turn: [0, 180, 0], accepts: 'guest_book', reach: 0.3, outline: [BOOK[0], BOOK[2]],
    sound: { effect: 'bag_thud', pitch: 0.93, volume: 0.23 },
    onFill: () => {
      if (signed) return;
      if (met) {
        area.remark('bev_book');
        kneel();
      } else void bev.talk();
    },
  });
  const { bev, reel } = addBev(area, {
    dock, talk: async () => {
      if (signed) return area.say('bev_after');
      if (!met) await greet();
      if (signed) return;
      if (page.prop) {
        met = true;
        kneel();
        return area.say('bev_book');
      }
      await area.say(met ? 'bev_waiting' : 'bev_hello');
      if (!met) area.note('bring_book', 'Bev is at the end of the dock. Bring her the guest book and a pen from the front desk.');
      met = true;
    },
  });
  // She speaks first when somebody walks up.
  area.zone({ name: 'bev_near', at: dock(0, 1, 9.2), size: [2.6, 2.4, 2.6], once: true, onEnter: () => { if (!met && !signed) void bev.talk(); } });
  if (signed) reel();

  // A pen that goes over the page writes.
  let [ink, scratch] = [0, 0];
  const last = new Map<Prop, Vector3>();
  const tip = new Vector3();
  const guestBook = () => area.find<GuestBook>('guest_book_pages');
  const sign = async () => {
    signed = true;
    guestBook().write(1);
    page.locked = true;
    area.mark('checked_in');
    for (const id of ['checkin', 'no_clerk', 'ask_fire', 'washroom', 'bring_book']) area.check(id);
    await area.wait(0.4);
    await greet();
    await area.say('bev_signed');
    area.note('bed', 'Checked in. The bed is in the canvas tent on site 1, on the north loop.');
    await glow(area, ring);
    reel();
  };
  let standing = 0;
  area.onUpdate((dt) => {
    if (signed || !page.prop) return;
    // Told again when somebody goes on standing there with the pen.
    standing = !area.game.player.crouched && area.game.player.feet().distanceTo(page.position()) < 2 ? standing + dt : 0;
    if (standing > 22) { standing = 0; kneel(); }
    for (const pen of area.physics.props) {
      if (pen.tag !== 'pen' || !pen.held) { last.delete(pen); continue; }
      page.place.worldToLocal(pen.mesh.localToWorld(tip.copy(pen.tip!)));
      const over = Math.abs(tip.x) < BOOK[0] / 2 + 0.02 && Math.abs(tip.z) < BOOK[2] / 2 + 0.02 && tip.y > -0.045 && tip.y < 0.11;
      const from = last.get(pen);
      if (!over || !guestBook().open) { last.delete(pen); continue; }
      if (from) {
        const moved = Math.min(0.05, from.distanceTo(tip));
        [ink, scratch] = [ink + moved, scratch + moved];
        guestBook().write(Math.min(1, ink / SIGNATURE));
        if (scratch > 0.05) { scratch = 0; area.sound.play('scribble', pen.mesh, 0.9 + Math.random() * 0.3, 0.5, 1.5); }
      }
      last.set(pen, tip.clone());
      if (ink > SIGNATURE) { void sign(); return; }
    }
  });
  area.workSpots.push({ position: () => page.position(), takes: (prop) => prop.tag === 'pen' && !signed && !!page.prop && guestBook().open, click: () => {
    signed = true;
    area.sound.play('scribble', page.place);
    void area.animate(1.6, (part) => guestBook().write(part)).then(sign);
  } });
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

/** The canvas cot in the check-in tent. */
export function addBed(area: Area, loose: Placed['loose'], dark: boolean, closed?: (closed: boolean) => void) {
  const place: V3 = [TX, 0.28, TZ - 1.23];
  const bed = area.group(place);
  bed.add(cot());
  const surface = area.surface;
  area.surface = 'wood';
  area.block({ parent: bed, box: [1.95, 0.414, 0.62], at: [0, 0.207, 0] });
  area.surface = surface;
  area.prop({ name: 'pillow', tag: 'pillow', dress: 'pillow', box: [0.54, 0.11, 0.29], at: [TX - 0.74, 0.28 + 0.47, TZ - 1.23], turn: [0, 90, 0], color: 0xd8ceb4, material: CLOTH });
  const blanket = loose('bed_cover');
  blanket.position.set(0.9, 0.418, 0);
  bed.add(blanket);
  area.rooms.sort(bed);
  sleepOn(area, {
    parent: bed,
    mattress: { at: [0, 0.42, 0], size: [1.91, 0.616], widthAt: cotWidth },
    pillow: { at: [-0.74, 0.52, 0], size: [0.29, 0.54] },
    reach: 3.2,
    aimSize: [2.05, 0.95],
    available: () => dark,
    ready: () => area.marked('checked_in'),
    denied: () => { void area.say('not_my_tent'); },
    beforeSleep: () => {
      area.check('bed');
      if (isBuilt('dream') && !area.progress.marked('dream.completed')) {
        void import('../dream/index');
        area.sound.fetch('dream');
      }
      return area.say('good_night');
    },
    closed,
    sleep: async (lying) => {
      if (isBuilt('dream') && !area.progress.marked('dream.completed')) {
        await area.game.load('dream', lying);
      } else {
        area.mark('slept');
        await area.game.load('campground', lying);
      }
    },
  });
}
