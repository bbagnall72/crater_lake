import { LOT_EXIT } from './parking';
import { THINGS } from './layout';
import { Quaternion, SkinnedMesh, Vector3 } from 'three';
import type { GuestBook } from './guestBook';
import type { TillWorks } from './till';
import { Builder } from '../../engine/build';
import { tabletop, TOP } from '../../objects/canvasFurniture';
import type { V3 } from '../../engine/area';
import type { Selectable } from '../../engine/hands';
import type { Mechanism } from '../../engine/parts/mechanism';
import type { Socket } from '../../engine/parts';
import type { Prop } from '../../engine/physics';
import type { Tester } from '../../../tests/tester';
import type { Fires } from './fire';
import { CAMP } from './layout';
import type { Nature } from './sounds';
import dreamEvents from '../dream/playthrough';

const camp = (t: Tester) => (x: number, z: number) => t.walkTo(CAMP[0] + x, CAMP[1] + z);

/** Arrive at night, look for the owner, check in and go to bed. In the morning get Theo's map out of the locker and drive to town. */
export default async function play(t: Tester, arrivedByRoad = false) {
  await findTheOwner(t, arrivedByRoad);
  await goToBed(t);
  await openTheLocker(t);
}

const played = (t: Tester, effect: string) => t.game.sound.played.filter((e) => e === effect).length;
const intoOffice = async (t: Tester) => {
  await t.walkTo(29.6, 0.6);
  await t.walkTo(27.2, -0.75);
  await t.move('office_door', 1);
  await t.walkTo(23, -3);
};
const outOfOffice = async (t: Tester) => {
  await t.walkTo(25, -1.95);
  await t.move('office_door', 1);
  await t.walkTo(27.2, -0.75);
  await t.walkTo(29.6, 0.6);
};

async function findTheOwner(t: Tester, arrivedByRoad: boolean) {
  const walk = camp(t);
  // A scene jump starts with the truck already locked. The drive playthrough checks the live cab light.
  if (!arrivedByRoad) {
    const lights = t.area.find<{ on: boolean }>('truck_lights');
    await t.run(15);
    if (!lights.on) throw new Error('The lights of the truck went off too soon');
    await t.until('the lights of the truck going off', () => !lights.on, 6);
    if (![1, 2, 3, 4, 5, 6, 7, 8].some((n) => played(t, `cooling_${n}`))) throw new Error('The truck does not tick while it cools');
  }
  await t.quiet();

  const area = t.area;
  const meshes = new Set<number>();
  area.scene.traverse((object) => {
    if (object.type === 'Mesh' || object.type === 'SkinnedMesh') meshes.add(object.id);
  });
  for (let trip = 0; trip < 3; trip++) {
    for (const [x, z] of LOT_EXIT) await t.walkTo(x, z);
    for (const [x, z] of LOT_EXIT.slice(0, -1).reverse()) await t.walkTo(x, z);
    await t.walkTo(33.8, -14.5);
    for (const id of meshes) {
      if (!area.scene.getObjectById(id)) throw new Error('A campground mesh disappeared on returning to the lot');
    }
  }
  for (let tent = 0; tent < 3; tent++) {
    const furniture = new Builder();
    tabletop(furniture, 0, 0, tent);
    if (tent === 0 && furniture.positions.length || furniture.positions.some((y, i) => i % 3 === 1 && y > TOP + 0.035)) {
      throw new Error('A lantern is standing on the tent table');
    }
  }

  // Into the office. A hand comes down on the bell, and nobody comes.
  for (const [x, z] of LOT_EXIT) await t.walkTo(x, z);
  await t.walkTo(30.1, -5);
  await intoOffice(t);
  const bell = t.area.find<{ rings: number }>('office_bell');
  await slap(t);
  if (bell.rings !== 1) throw new Error(`One slap rang the bell ${bell.rings} times`);
  await t.run(1.6);
  if (!t.game.dialogue.busy) throw new Error('Wally says nothing when nobody comes');
  await t.quiet();
  // Everything on the desk can be picked up.
  for (const name of ['pen_red', 'map_1', 'map_2', 'map_3', 'postcards', 'pen_jar']) {
    const at = t.area.find<Prop>(name).mesh.position.clone();
    await t.carry(name, at.clone().setY(at.y + 0.2), at.setY(at.y + 0.02));
  }
  // A pen that is let go over the cup stands in it, also when the cup is moved.
  const cup = t.area.find<Prop>('pen_jar').mesh.position;
  await t.carry('pen_red', cup.clone().setY(cup.y + 0.35), cup.clone().setY(cup.y + 0.17));
  await t.run(1);
  await t.carry('pen_jar', cup.clone().setY(cup.y + 0.25), cup.clone().setY(cup.y + 0.02));
  await t.run(0.8);
  const inCup = t.area.find<Prop>('pen_red').mesh.position.clone().sub(cup);
  if (Math.hypot(inCup.x, inCup.z) > 0.045 || inCup.y > 0.07) throw new Error(`The pen is not in the cup but ${inCup.toArray().map((n) => n.toFixed(2))} from it`);
  // What stands on the shelves is loose too.
  const stock = t.area.physics.props.filter((p) => p.name.startsWith('store_'));
  const bottles = stock.filter((p) => p.tag === 'wine' || p.tag === 'whiskey');
  if (stock.length !== 26 || bottles.length !== 4 || new Set(stock.map((p) => p.tag)).size !== 8) {
    throw new Error('The office needs 22 foods and four bottles, with at least one of every kind');
  }
  await t.hold('office_note');
  await t.quiet();
  // Behind the counter: ring up a dollar, shut the drawer again, and look out of the back door.
  const inOffice = (x: number, z: number) => { const [[ox, oz, turn]] = THINGS.office; const a = (turn * Math.PI) / 180; return t.walkTo(ox + x * Math.cos(a) + z * Math.sin(a), oz - x * Math.sin(a) + z * Math.cos(a)); };
  await inOffice(-2.9, 0.2);
  await inOffice(-2.9, -2);
  await inOffice(-1.62, -1.75);
  await ringUp(t);
  await inOffice(-0.9, -2.2);
  await t.move('office_back_door', 1);
  await inOffice(-0.47, -2.4);
  await inOffice(-0.47, -5.6);
  await inOffice(-0.47, -2.4);
  await inOffice(-2.9, -2);
  await inOffice(-2.9, 0.2);
  await outOfOffice(t);

  // To the people at the fire.
  await t.walkTo(12, 9.8);
  await t.walkTo(-11.3, 10);
  await t.walkTo(-12, -9.7);
  await t.walkTo(-38, -9.9);
  await walk(-0.9, 1.6);
  await walk(-0.9, 0);
  await t.select('camper.talk');
  await t.choose(1);
  await t.quiet();
  await walk(0.6, 0.6);
  await t.select('camper_dad.talk');
  await t.quiet();
  await playWithFire(t);
  if (!t.area.find<Mechanism>('locker').locked) throw new Error('The locker can be opened at night');

  // The washroom with the lamp that flickers, and her radio.
  await walk(-0.9, 1.6);
  await t.walkTo(-38, -9.9);
  await t.walkTo(-12, -9.7);
  await t.walkTo(-8, -8.6); // round the map board
  await t.walkTo(-5.6, -10.6);
  await t.hold('radio');
  await t.quiet();

  // Back for the book and a pen, and out to the end of the dock.
  await t.walkTo(-8, -8.6);
  await t.walkTo(-12, -9.7);
  await t.walkTo(-11.3, 10);
  await t.walkTo(12, 9.8);
  await intoOffice(t);
  const book = t.area.find<GuestBook>('guest_book_pages');
  const guestBook = t.area.find<Prop>('guest_book');
  if (book.value !== 1) throw new Error('The guest book starts shut on the desk');
  const leftEdge = guestBook.mesh.localToWorld(new Vector3(-0.33, 0, 0));
  if (t.area.physics.nearest(leftEdge, 0.025) !== guestBook) throw new Error('The left half cannot be picked up');
  t.game.player.camera.rotation.y = (-119 * Math.PI) / 180; // out of the door with the book in front, as anybody would
  const lifts = played(t, 'book_lift');
  await t.hold('guest_book');
  if (played(t, 'book_lift') !== lifts + 1) throw new Error('Picking up the book should play its paper rustle once');
  await t.until('the guest book folding shut in hand', () => book.value === 0, 0.16);
  await t.run(0.4);
  await outOfOffice(t);
  t.game.player.camera.rotation.y = 0;
  if (!t.area.find<Prop>('guest_book').held) throw new Error(`The guest book got stuck at ${t.area.find<Prop>('guest_book').mesh.position.toArray().map((n) => n.toFixed(1))}`);
  await t.walkTo(12.4, 10.6);
  await t.walkTo(14.6, 28.6);
  await t.walkTo(19.7, 30.2);
  await t.walkTo(21.4, 40.4);
  await t.quiet();
  let mouthOpened = false;
  const watchMouth = () => {
    const dialogue = t.game.dialogue;
    if (!dialogue.speaker) return;
    dialogue.speaker.group.traverse((part) => {
      if (!(part instanceof SkinnedMesh)) return;
      const shape = part.morphTargetDictionary?.mouth;
      if (shape === undefined) return;
      const bite = part.morphTargetInfluences?.[shape] ?? 0;
      mouthOpened ||= bite > 0.1;
    });
  };
  t.area.onUpdate(watchMouth);
  const page = t.area.find<Socket>('crate_top');
  const landing = page.position();
  const above = landing.clone().add(new Vector3(0, 0.20, 0));
  const thuds = played(t, 'bag_thud');
  const carried = t.take('guest_book');
  await t.reach(carried.mesh.position.clone().setY(Math.max(above.y, carried.mesh.position.y)));
  await t.reach(above);
  // Near its outline it lies down by itself, out of the hand, however it is held.
  await t.reach(landing.clone().add(new Vector3(0, 0.02, 0)), () => page.prop === carried);
  await t.until('the guest book opening on the crate', () => page.prop === carried && book.value === 1, 1.2);
  const reader = t.game.player.feet().sub(landing).setY(0).normalize();
  const bottom = new Vector3(0, 0, 1).applyQuaternion(carried.mesh.quaternion);
  if (reader.dot(bottom) < 0.5) throw new Error('The guest book does not face the reader on land');
  if (played(t, 'bag_thud') !== thuds + 1) throw new Error('The book should land with one soft thud');
  await t.quiet();
  if (!mouthOpened) throw new Error('Bev’s voice did not open her mouth');
  // The pen is still in the office. Another trip would take a minute, so it flies.
  const pen = t.area.find<Prop>('pen_blue');
  t.area.physics.moveTo(pen, page.position().add(new Vector3(0, 0.12, 0.3)), new Quaternion());
  const over = page.position();
  const stroke = (x: number): V3 => [over.x + x, over.y + 0.05, over.z - 0.08];
  await t.carry('pen_blue', stroke(0), stroke(0.1), stroke(-0.08), stroke(0.1), stroke(-0.08), stroke(0.1), stroke(-0.08));
  await t.until('being checked in', () => t.area.marked('checked_in'), 5);
  await t.until('something glowing in the lake', () => played(t, 'radio_on') > 1, 40);
  await t.run(22);
  await t.quiet();
  await t.walkTo(19.7, 30.2);
  await t.walkTo(14.6, 28.6);
  await t.walkTo(12.4, 10.6);
}

/** Brings a hand down on the bell from half a metre above it. */
async function slap(t: Tester) {
  const { hold } = t.game.player.hands[0];
  const bell = t.area.find<Selectable>('office_bell.ring').object.getWorldPosition(new Vector3());
  const home = hold.position.clone();
  for (let i = 0; i <= 20; i++) {
    hold.position.copy(hold.parent!.worldToLocal(bell.clone().setY(bell.y + 0.5 - 0.023 * i)));
    await t.run(1 / 144);
  }
  hold.position.copy(home);
}

/** A finger presses keys of the cash register, and pushes the drawer shut. */
async function ringUp(t: Tester) {
  const till = t.area.find<Prop>('till').mesh;
  const works = t.area.find<TillWorks>('till_works');
  const hand = t.game.player.hands[0];
  // Without a headset no hand is seen, so the finger is put where it should be.
  let tip = new Vector3();
  hand.fingertip = () => tip.clone();
  const touch = async (from: Vector3, to: Vector3) => {
    for (let i = 0; i <= 24; i++) {
      tip = till.localToWorld(from.clone().lerp(to, i / 24));
      await t.run(1 / 72);
    }
  };
  const press = async (n: number) => {
    const key = t.area.find<Selectable>(`till.key_${n}`).object.position;
    await touch(key.clone().add(new Vector3(0, 0.06, 0.07)), key);
    await touch(key, key.clone().add(new Vector3(0, 0.06, 0.07)));
  };
  await press(20);
  await press(2);
  if (works.shown !== '1.20') throw new Error(`The cash register shows ${works.shown} instead of 1.20`);
  await press(22);
  await t.until('the drawer of the cash register', () => works.open > 0.17, 3);
  await t.run(0.5);
  // Slowly by half, and the rest with a push.
  const front = new Vector3(0, -0.17, 0.5);
  await touch(front, front.clone().setZ(0.31));
  if (works.open < 0.03 || works.open > 0.17) throw new Error(`Half pushed in, the drawer is ${works.open.toFixed(2)} m open`);
  await touch(front.clone().setZ(0.31), front.clone().setZ(0.2));
  await t.run(0.3);
  delete (hand as Partial<typeof hand>).fingertip; // the real one again
  if (works.open) throw new Error(`The drawer is still ${works.open.toFixed(2)} m open`);
}

/** A log burns up and there is another one, and a hand in the flames hurts until it is out. */
async function playWithFire(t: Tester) {
  const fires = t.area.find<Fires>('fires');
  const log = t.area.find<Prop>('log_1');
  const [x, z] = [CAMP[0], CAMP[1] - 1];
  t.area.physics.moveTo(log, new Vector3(x, 0.6, z));
  await t.until('the log catching fire', () => fires.flameOf(log) > 0.9, 8);
  const { hold } = t.game.player.hands[0];
  const home = hold.position.clone();
  for (let i = 0; i < 300; i++) {
    hold.position.copy(hold.parent!.worldToLocal(new Vector3(x, 0.3, z + 0.1)));
    await t.run(1 / 72);
  }
  hold.position.copy(home);
  if (fires.ouches < 3) throw new Error(`A hand in the fire hurt ${fires.ouches} times in four seconds`);
  const { ouches } = fires;
  await t.run(3);
  if (fires.ouches !== ouches) throw new Error('The hand still hurts outside the fire');
  await t.until('another log on the pile', () => fires.flameOf(log) === 0 && log.mesh.visible && log.mesh.position.distanceTo(log.home) < 0.3, 180);
  await t.quiet();
}

async function goToBed(t: Tester) {
  await t.walkTo(-11.3, 10);
  await t.walkTo(-12, -9.7);
  await t.walkTo(-13, -30.5);
  await t.walkTo(-29.3, -31.6);
  await t.walkTo(-29.3, -33.6);
  for (const side of [1, 2]) await t.move(`tent_1_door_${side}`, 1);
  await t.walkTo(-29.3, -36);
  await t.select('go_to_sleep');
  await t.until('entering the dream', () => t.area.id === 'dream', 40);
  t.through.add('campground');
  await dreamEvents(t);
  await t.until('morning', () => t.area.id === 'campground' && t.area.marked('slept'), 15);
  t.through.delete('campground');
  await t.until("Bev's bugle", () => t.area.marked('reveille'), 8);
  await t.quiet();
}

/** Weigh down the plate with Theo's cooler and a log, take the map and drive to town. */
async function openTheLocker(t: Tester) {
  const walk = camp(t);
  const here = (x: number, y: number, z: number): V3 => [CAMP[0] + x, y, CAMP[1] + z];
  await t.walkTo(-29.3, -31.6);
  await t.walkTo(-13, -30.5);
  await t.walkTo(-12, -9.7);
  await t.walkTo(-38, -9.9);
  await walk(-0.9, 1.6);
  await walk(-0.9, 0);
  await t.select('camper.talk');
  await t.choose(0);
  await t.quiet();
  if (!t.area.marked('told_dream')) throw new Error('Wally could not tell Theo about the dream');
  await t.select('camper.talk');
  await t.quiet();
  await walk(0.6, 0.6);
  await t.select('camper_dad.talk');
  await t.quiet();
  // Theo's cooler onto the plate.
  await walk(-0.9, 0.8);
  await walk(-2.2, 0.6);
  await t.hold('theo_cooler');
  await walk(-0.9, 0.6);
  await walk(-0.9, -2.8);
  await walk(0, -3.6);
  await t.carry('theo_cooler', here(0, 0.8, -4.5), here(0, 0.22, -4.51));
  await t.quiet();

  // Not quite enough. One log beside it.
  await walk(-0.9, -2.8);
  await walk(-0.9, 0.8);
  await walk(-2.4, 1.3);
  await t.hold('log_6');
  await walk(-0.9, 0.8);
  await walk(-0.9, -2.8);
  await walk(0, -3.6);
  await t.carry('log_6', here(0, 0.8, -4.23), here(0, 0.15, -4.23));
  await t.until('the latch letting go', () => !t.area.find<{ locked: boolean }>('latch').locked);
  await t.crank('latch');
  await t.move('locker', 1);
  await t.quiet();

  await t.carry('theo_map', here(0, 1.05, -4.95), here(0, 1.1, -4.2));
  await t.flag('campers.odd');
  await t.quiet();

  // Animals call, never two of the same within a short while, and nothing calls from right beside the player.
  const { heard } = t.area.find<Nature>('nature');
  await t.until('eight animals', () => heard.length >= 8, 200);
  for (let i = 1; i < heard.length; i++) if (heard[i].call === heard[i - 1].call) throw new Error(`${heard[i].call} was heard twice in a row`);
  if (heard.some(({ at }) => new Vector3(...at).distanceTo(new Vector3(CAMP[0], 1.5, CAMP[1])) > 160)) throw new Error('An animal called from outside the world');

  // Back past the RV pads, with a drink of water, and out along the dock.
  await walk(-0.9, -2.8);
  await walk(-0.9, 1.6);
  await t.walkTo(-38, -9.9);
  await t.walkTo(-12, -9.7);
  await t.walkTo(-11.3, 10);
  await t.walkTo(-13.1, 14);
  await t.walkTo(-11.4, 23);
  await t.crank('tap_2');
  await t.walkTo(-11.4, 14);
  await t.walkTo(12, 10.6);
  await t.walkTo(14.6, 28.6);
  await t.walkTo(19.7, 30.2);
  await t.walkTo(21.4, 40);
  await t.walkTo(19.7, 30.2);
  await t.walkTo(14.6, 28.6);
  await t.walkTo(12.4, 10.6);

  // The truck stands ready.
  await t.walkTo(29.6, 0.6);
  await t.walkTo(30.1, -5);
  for (const point of [...LOT_EXIT].reverse()) await t.walkTo(...point);
  await t.walkTo(31, -12.65);
  await t.select('truck.drive');
  await t.until('driving to town', () => t.leftFor === 'main-street');
}
