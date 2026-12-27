import { addChair } from '../../objects/chair';
import { CylinderGeometry, Mesh, TorusGeometry, Vector3, type Object3D } from 'three';
import type { Area } from '../../engine/area';
import type { Daylight } from '../../engine/paint';
import { METAL } from '../../engine/physics';
import { turnOf } from '../../engine/shapes';
import type { Wind } from '../roadside/wind';
import { wear } from './camp';
import { addDesk } from './desk';
import { addFlags } from './flags';
import { addGoods } from './goods';
import { THINGS } from './layout';
import { SWING_BAR } from './models/camping';
import { TAPS, TAP_TURNS, WOOD_SIGN } from './models/lakeside';
import { FLOOR, OFFICE_BACK_DOOR, OFFICE_DOOR } from './models/office';
import type { Night } from './night';
import type { Placed } from './place';

/** Small things are only drawn within so many metres. */
const SEEN = 26;

/** What a campground needs besides its looks: a door and a front desk, running water, swings, horseshoes, a flag and signs. */
export function addWorkingThings(area: Area, { places, loose }: Placed, daylight: Daylight, wind: Wind, night?: Night) {
  const small: { thing: Object3D; at: Vector3 }[] = [];
  const nearby = (thing: Object3D) => { small.push({ thing, at: thing.getWorldPosition(new Vector3()) }); };
  area.onUpdate(() => {
    const eyes = area.game.player.head();
    for (const { thing, at } of small) thing.visible = at.distanceTo(eyes) < SEEN;
  });
  addOffice(area, places['office 0'], loose, night);
  addDesk(area, places['office 0'], loose, daylight, night);
  addGoods(area, places['office 0'], night);
  addTaps(area, places, loose, daylight, nearby);
  addSwings(area, places['swing_frame 0'], loose, wind);
  addHorseshoes(area, daylight);
  addFlags(area, places['flagpole 0'], daylight, wind);
  const board = (i: number, text: string) => {
    const { wide, high, y, front } = WOOD_SIGN;
    const sign = area.sign({ parent: places[`wood_sign ${i}`], at: [0, y, front + 0.004], width: wide - 0.08, height: high - 0.08, ink: '#3a2110', paper: '#c89c68', line: 0.085, centred: true }, text);
    nearby(sign);
  };
  board(0, 'MAIN STREET\n↑');
  board(1, '← BOAT LAUNCH');
  board(2, '↑ TENT SITES\n1 to 10');
  board(3, 'BEACH\nand dock');
}

function addOffice(area: Area, office: Object3D, loose: Placed['loose'], night?: Night) {
  const [[, , turn]] = THINGS.office;
  office.updateWorldMatrix(true, false);
  const chair = addChair(area, office.localToWorld(new Vector3(-3, FLOOR, 2.55)).toArray(), turn + 65);
  night?.lightOffice(chair.material);
  let slam = false;
  const door = area.hinge({
    name: 'office_door', parent: office, at: OFFICE_DOOR, axis: 'y', degrees: -98, handle: [0.89, 1, 0.03], ghost: 'open', returns: true,
    onClose: () => { slam = !slam; area.sound.play(slam ? 'screen_door_shut_1' : 'screen_door_shut_2', door.part, 1, 0.6); }, sounds: { start: 'screen_door_open' },
  });
  door.part.add(loose('office_door', turn));
  area.block({ parent: door.part, box: [0.91, 2.02, 0.04], at: [0.465, 1.01, 0] });
  // The back door, behind the counter. It swings into the room, and stays where it is left.
  const rear = area.group(OFFICE_BACK_DOOR, 180, office);
  const back = area.hinge({ name: 'office_back_door', parent: rear, at: [0, 0, 0], axis: 'y', degrees: 96, handle: [0.7, 0.96, 0], ghost: 'open', heavy: 0.15, sounds: { start: 'latch' } });
  back.part.add(loose('office_back_door', turn + 180));
  area.block({ parent: back.part, box: [0.76, 2, 0.045], at: [0.385, 1.01, 0] });
  // Whoever stands in the doorway keeps it from falling shut, on them or on what they carry.
  const middle = new Vector3(OFFICE_DOOR[0] + 0.46, OFFICE_DOOR[1], OFFICE_DOOR[2]).applyMatrix4(office.matrixWorld);
  let kept = false;
  area.onUpdate(() => {
    const feet = area.game.player.feet();
    const inWay = door.value > 0.35 && !door.held && Math.hypot(feet.x - middle.x, feet.z - middle.z) < 0.95;
    if (inWay) door.moveTo(Math.max(door.value, 0.8));
    else if (kept && !door.held) door.moveTo(0);
    kept = inWay;
  });
}

/** Each hookup has a tap that runs. */
function addTaps(area: Area, places: Placed['places'], loose: Placed['loose'], daylight: Daylight, nearby: (thing: Object3D) => void) {
  const water = daylight.paint({ color: 0xc4dbe4, transparent: true, opacity: 0.55, vertexColors: false });
  const stream = new CylinderGeometry(0.009, 0.013, 1, 6).translate(0, -0.5, 0);
  THINGS.hookup.forEach((_, i) => {
    TAPS.forEach((at, side) => {
      const stem = area.group(at, 0, places[`hookup ${i}`]);
      stem.quaternion.copy(turnOf(TAP_TURNS[side]));
      const wheel = loose('tap_handle');
      nearby(wheel);
      if (!side) { stem.add(wheel); return; }
      const falling = new Mesh(stream, water);
      falling.position.set(at[0] + 0.03, 0.675, at[2]);
      falling.scale.y = 0.6;
      falling.visible = false;
      places[`hookup ${i}`].add(falling);
      const running = area.loop('tap_water', falling, 1.4);
      const tap = area.crank({
        name: `tap_${i + 1}`, parent: stem, at: [0, 0, 0], axis: 'z', turns: 0.75, heavy: 0.2,
        onTurn: (value) => {
          falling.visible = value > 0.04;
          falling.scale.set(0.4 + value, 0.6, 0.4 + value);
          running.set(value > 0.04 ? 0.25 + 0.5 * value : 0, 0.92 + 0.12 * value);
        },
      });
      tap.part.add(wheel);
      area.block({ parent: tap.part, box: [0.075, 0.075, 0.016], at: [0, 0, 0] });
    });
  });
}

/** Two swings that a hand can push, and that the wind moves a little. */
function addSwings(area: Area, frame: Object3D, loose: Placed['loose'], wind: Wind) {
  const LONG = 1.73;
  const creaks = ['swing_1', 'swing_2', 'swing_3'] as const;
  for (const x of [-0.62, 0.62]) {
    const seat = loose('swing_seat');
    seat.position.set(x, SWING_BAR - 0.06, 0);
    frame.add(seat);
    let [out, speed, side, count] = [0, 0, 1, 0];
    const seatAt = new Vector3();
    const before = area.game.player.hands.map(() => new Vector3());
    const hand = new Vector3();
    area.onUpdate((dt) => {
      const step = Math.min(dt, 0.04);
      const pull = 9.8 / LONG;
      speed += (-pull * Math.sin(out) - speed * 0.12 + (wind.force - 0.15) * 0.16 * Math.sin(area.time * 2.35 + x)) * step;
      seatAt.set(0, -LONG, 0).applyMatrix4(seat.matrixWorld);
      const along = new Vector3(0, 0, 1).transformDirection(frame.matrixWorld);
      area.game.player.hands.forEach(({ hold }, i) => {
        hold.getWorldPosition(hand);
        const moved = hand.clone().sub(before[i]);
        before[i].copy(hand);
        if (hand.distanceTo(seatAt) > 0.3 || moved.length() > 0.5) return;
        const push = -moved.dot(along) / Math.max(dt, 0.001) / LONG; // turning forward about x moves the seat back
        if (Math.abs(push) > 0.15) speed += (push - speed) * Math.min(1, step * 18);
      });
      out = Math.max(-1, Math.min(1, out + speed * step));
      seat.rotation.x = out;
      if (Math.sign(speed) !== side) {
        side = Math.sign(speed);
        if (Math.abs(out) > 0.09) area.sound.play(creaks[count++ % 3], seat, 0.95 + 0.1 * Math.random(), Math.min(0.5, Math.abs(out)), 2.5);
      }
    });
    area.register(`swing_${x < 0 ? 1 : 2}`, { push: (by: number) => { speed += by; }, get out() { return out; } });
  }
}

/** Two pairs of horseshoes to throw at the stakes. */
function addHorseshoes(area: Area, daylight: Daylight) {
  const [[px, pz]] = THINGS.horseshoe_pit.slice(1);
  const shape = new TorusGeometry(0.062, 0.011, 5, 12, Math.PI * 1.45).rotateZ(Math.PI * -0.225).rotateX(-Math.PI / 2).scale(1, 0.7, 1.12);
  [0x5c6a78, 0x5c6a78, 0x9a4a38, 0x9a4a38].forEach((color, i) => {
    const prop = area.prop({ name: `horseshoe_${i + 1}`, tag: 'horseshoe', box: [0.15, 0.022, 0.15], at: [px + 1.2 + 0.19 * (i % 2), 0.012, pz + 0.3 + 0.2 * Math.floor(i / 2)], color, material: METAL });
    wear(prop, new Mesh(shape, daylight.paint({ color, vertexColors: false })));
  });
  // The ring of iron on iron.
  THINGS.horseshoe_pit.forEach(([x, z], i) => {
    const stake = area.group([x, 0, z]);
    const post = area.block({ parent: stake, box: [0.03, 0.42, 0.03], at: [0, 0.21, 0] });
    const collider = area.makeSolid(post, { box: [0.034, 0.42, 0.034] });
    area.physics.onTouch(collider, ({ other, push }) => {
      if (other?.tag === 'horseshoe') area.sound.play(Math.random() < 0.5 ? 'horseshoe_1' : 'horseshoe_2', stake, 0.95 + 0.1 * Math.random(), Math.min(1, 0.3 + push * 0.2));
    });
    area.register(`stake_${i + 1}`, stake);
  });
}
