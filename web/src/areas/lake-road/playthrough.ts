import type { Tester } from '../../../tests/tester';

const ON_THE_ROAD = 240;

/** Everything the player does in area 2: drive, get out, lever the tree off with a rock and a branch, drive on. */
export default async function play(t: Tester) {
  const drive = () => t.area.find<{ stopped: boolean; speed: number }>('drive');
  // The key, and the pulse that comes over the sky.
  await t.run(0.5);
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
  const across = () => t.area.find<{ group: { position: { x: number } } }>('pickup').group.position.x;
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
  await t.until('the fallen tree', () => drive().stopped, ON_THE_ROAD);
  await t.quiet();

  // Opening the driver's door puts the player beside the truck.
  await t.move('truck_door_front_left', 1);
  await t.until('standing beside the truck', () => t.game.player.feet().x < -1.5, 10);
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
  await t.walkTo(-2, -13.4);
  await t.move('truck_door_front_left', 1);
  await t.until('back at the wheel', () => !drive().stopped, 30);
  await t.move('gas', 1);
  await t.flag('town.reached', ON_THE_ROAD);
  checkMap('Arrived');
  await t.quiet();
  await t.until('driving into town', () => t.leftFor === 'campground', 20);
}
