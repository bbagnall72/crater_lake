import { Vector3 } from 'three';
import type { Tester } from '../../../tests/tester';
import type { Prop } from '../../engine/physics';
import { groundAt, AT_LAKE, AT_TREE, lipAt, RIVER, TREE_APPROACH } from './layout';
import type { Pickup } from './truck';
import type { TruckScreen } from '../../truck/screen';
import type { Radio } from './radio';
import { DESCENT, inCampLot, shorePosition } from './shoreRoute';

const ON_THE_ROAD = 240;

/** Everything the player does in area 2: drive, get out, lever the tree off with a rock and a branch, drive on. */
export default async function play(t: Tester, manual = false) {
  const road = t.area;
  const drive = () => road.find<{ stopped: boolean; speed: number; engine: boolean; stopAt: number }>('drive');
  const screen = t.area.find<TruckScreen>('truck_screen');
  const radio = t.area.find<Radio>('truck_radio');
  const truck = t.area.find<Pickup>('pickup');
  const { player } = t.game;
  const faceDoor = (outside = false) => { player.camera.rotation.y = truck.heading + (outside ? -1 : 1) * Math.PI / 2; };
  await t.run(0.5);
  const eye = truck.group.worldToLocal(t.game.player.head());
  const rightShoulder = eye.clone().add(new Vector3(0.2, -0.25, 0.15));
  const fromSeat = (point: Vector3) => truck.group.worldToLocal(point);
  const rim = fromSeat(truck.wheel.part.parent!.localToWorld(new Vector3(0.147, 0.085, 0)));
  const reach = rightShoulder.z - rim.z;
  if (reach < 0.45 || reach > 0.50) throw new Error(`Wheel is ${reach.toFixed(3)} m in front of the shoulders`);
  for (const [name, part, grip] of [
    ['Gas lever', truck.gas.part, new Vector3(0, 0.24, 0.087)],
    ['Radio knob', truck.radio.part.parent!, new Vector3(-0.008, 0.009, 0.02)],
    ['Ignition key', truck.key.part, new Vector3(0, 0, 0.075)],
  ] as const) {
    const far = fromSeat(part.localToWorld(grip)).distanceTo(rightShoulder);
    if (far > 0.65) throw new Error(`${name} is ${far.toFixed(3)} m from the right shoulder`);
  }
  const checkMap = (expected: string) => {
    if (screen.destination !== expected) throw new Error(`Expected ${expected}, got ${screen.destination}`);
  };
  const checkVolume = (expected: number) => {
    if (screen.volume !== expected) throw new Error(`Expected volume ${expected} (-1 for map), got ${screen.volume}`);
  };
  const subtitle = () => t.game.dialogue.subtitle;
  const waitForLine = (words: string, seconds = 30) => t.until(words, () => subtitle().includes(words), seconds);

  checkMap('Crater Lake 9 mi');
  checkVolume(-1);
  await t.crank('radio_knob', 1);
  checkVolume(100);
  await t.crank('radio_knob', 0);
  checkVolume(0);
  if (radio.powered || subtitle().startsWith('AM announcer:')) throw new Error('Radio played before ignition');
  await t.run(9.8);
  checkVolume(0);
  await t.run(0.4);
  checkVolume(-1);
  await t.crank('radio_knob', 1);

  // The key, the pulse over the sky, then the present-day broadcast.
  await t.crank('ignition_key', 1);
  await t.flag('pulse.seen', 60);
  await t.until('the engine to run', () => !drive().stopped, 60);
  await waitForLine('twenty twenty-six');
  await t.until('the FM song', () => radio.program === 'fm', 15);
  if (screen.station !== '98.7 FM' || !screen.title) throw new Error('FM station and song missing');
  await t.crank('radio_knob', 0);
  checkVolume(0);
  if (screen.title !== 'Radio off' || subtitle().startsWith('AM announcer:')) throw new Error('FM should turn off silently');
  await t.crank('radio_knob', 1);
  checkVolume(100);
  await t.until('the map again', () => screen.volume === -1, 12);
  await t.move('gas', 1);
  await t.until('the truck to move', () => drive().speed > 3, 10);
  // Pulling the lever back stops it, and nothing is lost by stopping.
  await t.move('gas', 0);
  await t.until('the truck to stop', () => drive().speed < 0.01, 10);
  await t.move('gas', 1);
  await t.until('the truck to move again', () => drive().speed > 6, 10);
  // Off with the key while it rolls: the engine and the radio stop, and nothing else happens. Then it goes on.
  await t.crank('ignition_key', 0);
  await t.until('the truck to roll to a stop', () => drive().speed === 0, 12);
  if (drive().engine || radio.powered) throw new Error('The engine runs without the key');
  await t.crank('ignition_key', 1);
  await t.until('the engine to run again', () => drive().engine, 5);
  await t.until('the truck to drive on', () => drive().speed > 6, 10);
  // The wheel turns the truck a little to both sides, and never off the road.
  const across = () => truck.group.position.x;
  await t.until('the truck to drive up onto the road', () => Math.abs(across()) < 0.2, 20);
  if (!manual) {
    const middle = across();
    await t.crank('steering_wheel', 0.69, 1.5);
    if (across() > middle - 0.3) throw new Error(`turning left moved the truck ${(across() - middle).toFixed(2)} m`);
    await t.crank('steering_wheel', 0.31, 4);
    if (across() < middle + 0.3) throw new Error(`turning right moved the truck ${(across() - middle).toFixed(2)} m`);
    await t.until('the truck to come back to the middle', () => Math.abs(across()) < 0.25, 15);
    if (!truck.auto) throw new Error('A gentle nudge took over from AUTO');
  }
  await t.until('the radio to lose its FM signal', () => radio.program === 'tuning', ON_THE_ROAD);
  checkMap('Crater Lake 3 mi');
  const tuning = t.area.time;
  await waitForLine('Well, howdy');
  if (t.area.time - tuning < 3.9 || t.area.time - tuning > 5) throw new Error('AM should follow four seconds of tuning');
  await t.until('the AM station display', () => screen.station === '580 AM', 1);
  await waitForLine('seventy years ago');
  await t.until('the AM song on the display', () => radio.program === 'am' && screen.title === 'Hold Me at the Rim', 1);
  await t.crank('radio_knob', 0);
  checkVolume(0);
  await waitForLine('Drive safely');
  await t.quiet();
  await t.crank('radio_knob', 1);
  await t.crank('radio_knob', 0);
  checkVolume(0);
  await t.run(0.5);
  if (subtitle().includes('Drive safely')) throw new Error('The AM sign-off repeated');
  await t.crank('radio_knob', 1);
  await t.until('navigation after the report', () => screen.volume === -1, 30);
  const z = () => truck.group.position.z;
  await t.until('the road before the tree approach', () => z() < TREE_APPROACH + 18, ON_THE_ROAD);
  await t.move('gas', 0);
  await t.until('the truck to stand still outside the approach', () => drive().speed === 0, 10);
  await t.run(1.2);
  if (!truck.parked) throw new Error('The lever is back and the truck is not in park');
  if (drive().stopped || z() <= TREE_APPROACH || truck.driver.locked) throw new Error('The stopped truck still locks the door outside the tree approach');
  await t.pullOpen('inner_handle_front_left', 'truck_door_front_left');
  await t.until('the driver door opens outside the approach', () => truck.driver.value > 0.5, 5);
  await t.move('truck_door_front_left', 0);
  await t.until('the door closes before driving', () => truck.driver.value === 0 && !truck.gas.locked, 5);
  await t.move('gas', 1);
  await t.until('the walkable approach', () => z() < TREE_APPROACH - 1, 15);
  await t.move('gas', 0);
  await t.until('the truck to stand still in the approach', () => drive().speed === 0, 10);
  const parked = z();
  const dice = t.area.find<{ swing: number }>('fuzzy_dice');
  if (dice.swing < 0.06) throw new Error(`The dice hang still while the truck brakes: ${dice.swing}`);
  await t.run(3.5);
  if (z() !== parked || parked > TREE_APPROACH || parked < AT_TREE + 20) throw new Error(`The truck did not park early: z = ${z()}`);
  if (drive().stopped || truck.driver.locked) throw new Error('Standing here one can neither drive on nor get out');
  // Wally has spoken of getting out. One can still drive on, and stop again.
  await t.move('gas', 1);
  await t.until('driving on after a stop far back', () => z() < parked - 4, 8);
  if (!truck.driver.locked) throw new Error('The door opens while the truck drives');
  await t.move('gas', 0);
  await t.until('the second stop', () => drive().speed === 0 && !truck.driver.locked, 10);
  let door = truck.group.localToWorld(new Vector3(-1.95, 0, -0.35));
  await t.quiet();
  if (!radio.powered) throw new Error('The radio went off at the tree');
  checkVolume(-1);

  // An open door waits for a forward step. A sidestep at the same opening stays seated.
  await t.until('the dice to hang still', () => dice.swing < 0.03, 12);
  // The inner handle lets the door go.
  await t.pullOpen('inner_handle_front_left', 'truck_door_front_left');
  await t.run(0.7);
  player.camera.rotation.y = truck.heading;
  await t.stick(-1, 0, 0.6);
  if (!truck.riding) throw new Error('Opening the door or strafing out unseated the player');
  await t.stick(0, 0, 0.1);
  faceDoor();
  await t.stick(0, -1, 0.5);
  await t.until('standing beside the truck', () => !truck.riding && t.game.player.feet().distanceTo(door) < 0.15, 10);
  await t.run(1);
  // In again and closer, with the tree still there.
  const further = z();
  faceDoor(true);
  await t.stick(0, -1, 0.65);
  if (truck.riding) throw new Error('One forward push stepped out and boarded again');
  await t.stick(0, 0, 0.1);
  await t.stick(0, -1, 0.8);
  await t.stick(0, 0, 0.1);
  await t.until('in the truck again', () => truck.riding && !drive().stopped && !truck.gas.locked, 10);
  await t.move('gas', 1);
  await t.until('the truck to drive up closer', () => z() < further - 5, 10);
  await t.move('gas', 0);
  await t.until('the third stop', () => drive().speed === 0 && !truck.driver.locked, 10);
  await t.pullOpen('inner_handle_front_left', 'truck_door_front_left');
  faceDoor();
  await t.stick(0, -1, 0.5);
  await t.stick(0, 0, 0.1);
  await t.until('out again', () => !truck.riding, 10);
  door = truck.group.localToWorld(new Vector3(-1.95, 0, -0.35));
  await t.run(1);
  await t.walkTo(-2, -15.8);

  // Three songs, with the announcer after each, and round again.
  for (const next of [1, 2, 0]) {
    (radio as unknown as { media: HTMLMediaElement }).media.dispatchEvent(new Event('ended'));
    if (radio.program !== 'break') throw new Error('No announcer after the song');
    await t.until(`song ${next}`, () => radio.program === 'am' && radio.song === next, 60);
  }

  // Leaning over the edge in one's own room is no fall, and a step too far leads back.
  await t.walkTo(4.2, -16.2);
  for (const step of [0.7, 0.9]) {
    player.rig.position.x += step;
    await t.run(1);
    if (player.feet().y < -0.1) throw new Error('The player fell off the cliff');
  }
  if (player.feet().x > lipAt(-16.2)) throw new Error('The player stayed out over the cliff');
  await t.walkTo(-2, -15.8);

  // One stick goes over the cliff: it lands in the river, and another lies behind the truck later.
  const lost = t.area.find<Prop>('branch_2');
  t.area.physics.moveTo(lost, new Vector3(lipAt(-12) + 0.6, 0.4, -12));
  await t.until('the stick to splash into the river', () => lost.mesh.position.y < RIVER + 0.6, 20);

  // The boulder goes by the sawn end, then the branch on top of it and under the trunk.
  await t.walkTo(1.7, -16.3);
  await t.hold('rock');
  await t.walkTo(-2.6, -17.6);
  await t.fill('rock', 'pivot');
  // All the way round behind the stump and back. A branch goes in there with either end, also with the rock in its place.
  await t.walkTo(-5, -18);
  await t.hold('branch_3');
  await t.walkTo(-6.2, -18.4);
  await t.backEnd('branch_3', 'stump_lever');
  await t.walkTo(-6.6, -18.1);
  await t.walkTo(-6.8, -19.7);
  if (t.game.player.feet().y < groundAt(-6.8, -19.7) - 0.1) throw new Error('The player stands in the ground behind the stump');
  await t.walkTo(-6.6, -18.1);
  await t.walkTo(-3, -18.1);
  await t.pry('branch', 'lever_spot');

  // The second look, while the trunk goes over the cliff: the stump.
  await t.walkTo(-2.6, -17.6);
  await t.select('stump');
  await t.quiet();

  // Back to the wheel, by the door.
  await t.walkTo(1.5, -16);
  await t.walkTo(-2, -15.9);
  await t.walkTo(-2, door.z);
  await t.walkTo(door.x, door.z);
  if (truck.driver.value <= 0.5) await t.move('truck_door_front_left', 1);
  faceDoor(true);
  await t.stick(0, -1, 0.9);
  await t.stick(0, 0, 0.1);
  await t.until('back at the wheel, with the engine and the AM song still on', () => !drive().stopped && !truck.gas.locked && drive().engine && radio.powered && radio.program === 'am', 30);
  if (manual) await t.until('the fallen tree to clear the road', () => drive().stopAt === AT_LAKE, 15);
  await t.move('gas', 1);
  await t.until('the end of the descent', () => {
    const { x, z } = truck.group.position;
    return (shorePosition(x, z, false)?.at ?? 0) >= DESCENT;
  }, ON_THE_ROAD);
  if (!drive().engine || !radio.powered || t.leftFor || t.game.progress.has('town.reached')) {
    throw new Error('The drive and radio should continue from the lookout to the shore');
  }
  await t.until('stopped in the campground lot', () => {
    const { x, z } = truck.group.position;
    return inCampLot(x, z) && drive().speed === 0;
  }, 170);
  if (t.area.id === 'campground') {
    const { compiled, uploaded } = road.find<{ compiled: number; uploaded: number }>('camp_stream');
    if (!compiled || !uploaded || !t.area.find('washroom_lid_men') || !t.area.find('store_tuna_5')
      || !t.area.find<{ side: number }>('truck_seats').side) throw new Error('The complete camp must be ready before the driver gets out');
  }
  await t.crank('ignition_key', 0);
  await t.flag('town.reached');
  checkMap('Arrived');
  if (t.area.id === 'campground') {
    if (t.area.find<TruckScreen>('truck_screen').destination !== 'Arrived') throw new Error('The parked map has the wrong location');
    if (!t.area.truck?.parent?.children.some((part) => 'isPointLight' in part && Number(Reflect.get(part, 'intensity')) > 0)) throw new Error('The cab light went out with the ignition');
  } else if (truck.cabLight.remaining <= 0) throw new Error('The cab light went out with the ignition');
  await t.pullOpen('inner_handle_front_left', 'truck_door_front_left');
  faceDoor();
  await t.stick(0, -1, 0.5);
  await t.stick(0, 0, 0.1);
  await t.until('standing in the campground lot', () => t.leftFor === 'campground' || t.area.id === 'campground', 20);
}
