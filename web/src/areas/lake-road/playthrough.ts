import { Vector3 } from 'three';
import type { Tester } from '../../../tests/tester';
import { AT_TREE, TREE_APPROACH } from './layout';
import type { Pickup } from './truck';

const ON_THE_ROAD = 240;

/** Everything the player does in area 2: drive, get out, lever the tree off with a rock and a branch, drive on. */
export default async function play(t: Tester) {
  const drive = () => t.area.find<{ stopped: boolean; speed: number }>('drive');
  const truck = t.area.find<Pickup>('pickup');
  // The key, and the pulse that comes over the sky.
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
  await t.crank('ignition_key');
  await t.flag('pulse.seen', 60);
  await t.until('the engine to run', () => !drive().stopped, 60);
  await t.quiet();
  const screen = t.area.find<{ volume: number; destination: string }>('truck_screen');
  const checkMap = (expected: string) => {
    if (screen.destination !== expected) throw new Error(`Expected ${expected}, got ${screen.destination}`);
  };
  checkMap('Crater Lake 9 mi');
  const checkVolume = (expected: number) => {
    if (screen.volume !== expected) throw new Error(`Expected volume ${expected} (-1 for map), got ${screen.volume}`);
  };
  checkVolume(-1);
  await t.crank('radio_knob', 0);
  checkVolume(100);
  await t.run(9.8);
  checkVolume(100);
  await t.run(0.4);
  checkVolume(-1);
  await t.move('gas', 1);
  await t.until('the truck to move', () => drive().speed > 3, 10);
  // Pulling the lever back stops it, and nothing is lost by stopping.
  await t.move('gas', 0);
  await t.until('the truck to stop', () => drive().speed < 0.01, 10);
  await t.move('gas', 1);
  await t.until('the truck to move again', () => drive().speed > 6, 10);
  // The wheel turns the truck a little to both sides, and never off the road.
  const across = () => truck.group.position.x;
  await t.until('the truck to drive up onto the road', () => Math.abs(across()) < 0.2, 20);
  const middle = across();
  await t.crank('steering_wheel', 1, 1.5);
  if (across() > middle - 0.3) throw new Error(`turning left moved the truck ${(across() - middle).toFixed(2)} m`);
  await t.crank('steering_wheel', 0, 4);
  if (across() < middle + 0.3) throw new Error(`turning right moved the truck ${(across() - middle).toFixed(2)} m`);
  await t.until('the truck to come back to the middle', () => Math.abs(across()) < 0.25, 15);
  await t.until('the weather report on the radio', () => screen.volume === 100, ON_THE_ROAD);
  checkMap('Crater Lake 3 mi');
  await t.until('navigation after the report', () => screen.volume === -1, 30);
  const z = () => truck.group.position.z;
  await t.until('the road before the tree approach', () => z() < TREE_APPROACH + 18, ON_THE_ROAD);
  await t.move('gas', 0);
  await t.until('the truck to stand still outside the approach', () => drive().speed === 0, 10);
  await t.run(1.2);
  if (drive().stopped || z() <= TREE_APPROACH || !truck.driver.locked) throw new Error('The truck arrived outside the tree approach');
  await t.move('gas', 1);
  await t.until('the walkable approach', () => z() < TREE_APPROACH - 1, 15);
  await t.move('gas', 0);
  await t.until('the truck to stand still in the approach', () => drive().speed === 0, 10);
  const parked = z();
  await t.run(0.6);
  if (drive().stopped) throw new Error('The truck arrived too soon after braking');
  await t.until('arrival after a short stop', () => drive().stopped, 2);
  if (z() !== parked || parked > TREE_APPROACH || parked < AT_TREE + 20) throw new Error(`The truck did not park early: z = ${z()}`);
  const door = truck.group.localToWorld(new Vector3(-1.95, 0, -0.35));
  await t.quiet();

  // Opening the driver's door puts the player beside the truck.
  await t.move('truck_door_front_left', 1);
  await t.until('standing beside the truck', () => !truck.riding && t.game.player.feet().distanceTo(door) < 0.15, 10);
  await t.run(1);
  await t.walkTo(-2, -15.8);

  // The boulder goes by the trunk, then the branch on top of it and under the trunk.
  await t.walkTo(1.7, -16.3);
  await t.hold('rock');
  await t.walkTo(1.7, -18.2);
  await t.fill('rock', 'pivot');
  await t.walkTo(0.5, -17.4);
  await t.pry('branch', 'lever_spot');

  // The second look, while the trunk goes over the cliff: the stump.
  await t.walkTo(3, -17.6);
  await t.select('stump');
  await t.quiet();

  // Back to the wheel, by the door.
  await t.walkTo(1.5, -16);
  await t.walkTo(-2, -15.9);
  await t.walkTo(-2, door.z);
  await t.walkTo(door.x, door.z);
  await t.move('truck_door_front_left', 1);
  await t.until('back at the wheel', () => !drive().stopped, 30);
  await t.move('gas', 1);
  await t.flag('town.reached', ON_THE_ROAD);
  checkMap('Arrived');
  await t.quiet();
  await t.until('driving into town', () => t.leftFor === 'campground', 20);
}
