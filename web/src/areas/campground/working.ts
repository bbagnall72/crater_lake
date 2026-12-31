import { addStove } from '../../objects/stove';
import { addChair } from '../../objects/chair';
import { CylinderGeometry, DoubleSide, Mesh, MeshBasicMaterial, PlaneGeometry, Vector3, type Object3D } from 'three';
import type { Area } from '../../engine/area';
import type { Daylight } from '../../engine/paint';
import { turnOf } from '../../engine/shapes';
import type { Wind } from '../../nature/wind';
import { addCottageDoors } from './cottageDoors';
import { addDesk } from './desk';
import { addAppliances } from './appliances';
import { addOfficeBins } from './officeBins';
import { addFlags } from './flags';
import type { Fires } from './fire';
import { addGoods } from './goods';
import { addPrints } from './prints';
import { addHorseshoes } from './horseshoes';
import { THINGS } from './layout';
import { SWING_BAR } from './models/camping';
import type { PreparedModels } from './models/prepare';
import { TAPS, TAP_TURNS, WOOD_SIGN } from './models/lakeside';
import { BACK_KNOBS, FLOOR, FRONT_GRIPS, OFFICE_BACK_DOOR, OFFICE_DOOR, OFFICE_ROOM, OFFICE_STOVE } from './models/office';
import type { Night } from './night';
import { watchOffice } from './officeScore';
import { PICTURES } from './pictures';
import type { Placed } from './place';
import { addWashroom } from './washroom';

/** Small things are only drawn within so many metres. */
const SEEN = 26;

/** What a campground needs besides its looks: a door and a front desk, running water, swings, horseshoes, a flag and signs. */
export function* addWorkingThings(area: Area, { places, loose }: Placed, daylight: Daylight, wind: Wind, night?: Night, afterExit?: Generator[], prepared?: PreparedModels) {
  const small: { thing: Object3D; at: Vector3 }[] = [];
  const nearby = (thing: Object3D) => { small.push({ thing, at: thing.getWorldPosition(new Vector3()) }); };
  area.onPreview(() => {
    const eyes = area.eyes();
    const reach = area.scene.parent ? 12 : SEEN;
    for (const { thing, at } of small) thing.visible = at.distanceToSquared(eyes) < reach ** 2;
  });
  const opening = addOffice(area, places['office 0'], loose, night);
  yield 'cottage doors';
  yield* addCottageDoors(area, places, daylight);
  yield 'office porch';
  addOfficeBins(area, places['office 0'], daylight);
  addPrints(area, { places, loose }, daylight);
  let score: ReturnType<typeof watchOffice> | undefined;
  const interior = furnish();
  if (afterExit) {
    yield 'washroom doors';
    yield* addWashroom(area, places['washroom 0'], daylight, night, afterExit, prepared);
    afterExit.push(interior);
  } else yield* interior;
  yield 'campground fixtures';
  yield* addTaps(area, places, loose, daylight, nearby);
  addSwings(area, places['swing_frame 0'], loose, wind);
  yield;
  addHorseshoes(area, loose, daylight);
  yield 'flags';
  yield* addFlags(area, places['flagpole 0'], daylight, wind);
  yield 'signs';
  [PICTURES.board0, PICTURES.board1, PICTURES.board2, PICTURES.board3].forEach((map, i) => {
    const { wide, high, y, front } = WOOD_SIGN;
    const sign = new Mesh(new PlaneGeometry(wide - 0.08, high - 0.08), new MeshBasicMaterial({ map, side: DoubleSide }));
    sign.position.set(0, y, front + 0.004);
    places[`wood_sign ${i}`].add(sign);
    nearby(sign);
  });
  return (fires: Fires) => {
    if (!score) for (const _ of interior) { /* Finish before an immediate scripted visit. */ }
    return score!(fires);
  };

  function* furnish() {
    yield 'office appliances';
    addAppliances(area, places['office 0'], opening, night);
    if (!afterExit) {
      yield 'washroom';
      yield* addWashroom(area, places['washroom 0'], daylight, night);
    }
    yield 'front desk';
    const desk = yield* addDesk(area, places['office 0'], loose, daylight, night);
    yield 'office goods';
    const firstGood = area.physics.props.length;
    addGoods(area, places['office 0'], night);
    score = watchOffice(area, desk, area.physics.props.slice(firstGood));
  }
}

function addOffice(area: Area, office: Object3D, loose: Placed['loose'], night?: Night) {
  const [[, , turn]] = THINGS.office;
  office.updateWorldMatrix(true, false);
  const chair = addChair(area, office.localToWorld(new Vector3(-3, FLOOR, 2.55)).toArray(), turn + 65);
  night?.lightOffice(chair.material);
  const stovePaint = addStove(area, OFFICE_STOVE, -90, office);
  night?.lightOffice(stovePaint);
  let slam = false;
  const door = area.hinge({
    name: 'office_door', parent: office, at: OFFICE_DOOR, axis: 'y', degrees: -98, knobs: FRONT_GRIPS, ghost: 'open', returns: true,
    onClose: () => { slam = !slam; area.sound.play(slam ? 'screen_door_shut_1' : 'screen_door_shut_2', door.part, 1, 0.6); }, sounds: { start: 'screen_door_open' },
  });
  door.part.add(loose('office_door', turn));
  area.block({ parent: door.part, box: [0.91, 2.02, 0.04], at: [0.465, 1.01, 0] });
  // The back door, behind the counter. It swings into the room, and stays where it is left.
  const rear = area.group(OFFICE_BACK_DOOR, 180, office);
  const back = area.hinge({ name: 'office_back_door', parent: rear, at: [0, 0, 0], axis: 'y', degrees: 96, knobs: BACK_KNOBS, ghost: 'open', heavy: 0.15, sounds: { start: 'latch' } });
  back.part.add(loose('office_back_door', turn + 180));
  area.block({ parent: back.part, box: [0.76, 2, 0.045], at: [0.385, 1.01, 0] });
  const { inside, floor, ceiling } = OFFICE_ROOM;
  area.shelter({ parent: office, at: [0, (floor + ceiling) / 2, 0], box: [2 * inside, ceiling - floor, 2 * inside], closed: () => 1 - 0.45 * Math.max(door.value, back.value) });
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
  return () => Math.max(door.value, back.value);
}

/** Each hookup has a tap that runs. */
function* addTaps(area: Area, places: Placed['places'], loose: Placed['loose'], daylight: Daylight, nearby: (thing: Object3D) => void) {
  const water = daylight.paint({ color: 0xc4dbe4, transparent: true, opacity: 0.55, vertexColors: false });
  const stream = new CylinderGeometry(0.009, 0.013, 1, 6).translate(0, -0.5, 0);
  for (const i of THINGS.hookup.keys()) {
    TAPS.forEach((at, side) => {
      const stem = area.group(at, 0, places[`hookup ${i}`]);
      stem.quaternion.copy(turnOf(TAP_TURNS[side]));
      const wheel = loose('tap_handle');
      if (!side) {
        stem.add(wheel);
        nearby(wheel);
        area.rooms.track(wheel, area.rooms.outside);
        return;
      }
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
      nearby(wheel);
      area.rooms.track(wheel, area.rooms.outside, true);
      area.block({ parent: tap.part, box: [0.075, 0.075, 0.016], at: [0, 0, 0] });
    });
    yield;
  }
}

/** Two swings that a hand can push, and that the wind moves a little. */
function addSwings(area: Area, frame: Object3D, loose: Placed['loose'], wind: Wind) {
  const LONG = 1.73;
  const creaks = ['swing_1', 'swing_2', 'swing_3'] as const;
  for (const x of [-0.62, 0.62]) {
    const seat = loose('swing_seat');
    seat.position.set(x, SWING_BAR - 0.06, 0);
    frame.add(seat);
    area.rooms.track(seat, area.rooms.outside, true);
    let [out, speed, side, count] = [0, 0, 1, 0];
    const seatAt = new Vector3();
    const before = area.game.player.hands.map(() => new Vector3());
    const hand = new Vector3(), along = new Vector3(), moved = new Vector3();
    area.onUpdate((dt) => {
      const step = Math.min(dt, 0.04);
      const pull = 9.8 / LONG;
      speed += (-pull * Math.sin(out) - speed * 0.12 + (wind.force - 0.15) * 0.16 * Math.sin(area.time * 2.35 + x)) * step;
      seatAt.set(0, -LONG, 0).applyMatrix4(seat.matrixWorld);
      along.set(0, 0, 1).transformDirection(frame.matrixWorld);
      area.game.player.hands.forEach(({ hold }, i) => {
        hold.getWorldPosition(hand);
        moved.copy(hand).sub(before[i]);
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
