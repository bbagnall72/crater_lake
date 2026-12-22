import type { Tester } from '../../../tests/tester';

const ON_THE_ROAD = 90;

/** Everything the player does in area 2: drive, get out, lever the tree off with a rock and a branch, drive on. */
export default async function play(t: Tester) {
  const drive = () => t.area.find<{ stopped: boolean; speed: number }>('drive');
  await t.quiet();
  await t.move('gas', 1);
  await t.until('the truck to move', () => drive().speed > 3, 10);
  // Pulling the lever back stops it, and nothing is lost by stopping.
  await t.move('gas', 0);
  await t.until('the truck to stop', () => drive().speed < 0.01, 10);
  await t.move('gas', 1);
  await t.until('the fallen tree', () => drive().stopped, ON_THE_ROAD);
  await t.quiet();

  // Out by the driver's door.
  await t.move('truck_door', 1);
  await t.walkTo(-2.6, -13);
  await t.walkTo(-2.6, -15.5);

  // The rock goes by the trunk, then the branch across it.
  await t.walkTo(1.6, -16.5);
  await t.walkTo(1.6, -17.8);
  await t.hold('rock');
  await t.walkTo(0.6, -18.2);
  await t.fill('rock', 'pivot');
  await t.walkTo(0, -17.6);
  await t.pry('branch', 'lever_spot');
  await t.quiet();

  // The second look: the stump.
  await t.walkTo(3, -18);
  await t.select('stump');
  await t.quiet();

  // Back to the wheel.
  await t.walkTo(1.5, -15.5);
  await t.walkTo(-2.6, -15);
  await t.walkTo(-2.6, -13);
  await t.walkTo(-0.4, -13);
  await t.until('back at the wheel', () => !drive().stopped, 15);
  await t.move('gas', 1);
  await t.flag('town.reached', ON_THE_ROAD);
  await t.quiet();
  await t.until('driving into town', () => t.leftFor === 'campground', 20);
}
