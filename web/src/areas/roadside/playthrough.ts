import type { Tester } from '../../../tests/tester';

/** Everything the player does in area 1, from the ditch to driving off. */
export default async function play(t: Tester) {
  await t.quiet();

  // The phone rings once the song is over. It is answered from the passenger's seat.
  const area = t.game.area;
  const song = area.find<{ over: boolean }>('opening_song');
  const phone = area.find<{ ringing: boolean }>('phone_state');
  const seats = area.find<{ side: number }>('truck_seats');
  await t.until('the phone rings', () => phone.ringing, 60);
  if (!song.over) throw new Error('The phone rings while the song still plays');
  await t.walkTo(1.8, -1.9);
  await t.move('truck_door_front_right', 1);
  await t.select('sit_passenger');
  await t.until('the player sits on the right', () => seats.side === 1, 5);
  await t.run(0.5);
  await t.select('phone');
  await t.choose(0);
  await t.quiet();
  await t.select('get_out_passenger');
  await t.until('the player stands again', () => seats.side === 0, 5);
  await t.run(0.5);
  await t.move('truck_door_front_right', 0);

  // The wrench and the crowbar are in the toolbox, behind the tailgate.
  await t.walkTo(1.8, 2.6);
  await t.walkTo(0.4, 2.4);
  await t.lower('tailgate_handle', 'tailgate');
  await t.move('toolbox', 1);
  await t.stow('crowbar');
  await t.hold('wrench');
  await t.move('tailgate', 0);
  await t.run(0.3);
  if (!area.find<{ locked: boolean }>('tailgate').locked) throw new Error('The tailgate does not stay shut');
  // The release under the dashboard, through the driver's door. Before that the red lever is not to be had.
  if (area.find<{ distance(at: object): number }>('hood_latch').distance(t.game.player.head()) < Infinity) throw new Error('The red lever is in reach of a shut hood');
  await t.walkTo(-1.8, 2.6);
  await t.walkTo(-1.45, -1.2);
  await t.move('hood_release', 1);
  await t.run(0.8);
  if (area.find<{ value: number }>('hood').value > 0.06) throw new Error('The hood opened without the red lever');
  await t.walkTo(-1.6, -4.6);
  await t.walkTo(1.3, -4.8);
  await t.move('hood_latch', 1);
  await t.run(0.8); // it clicks and jumps up
  await t.move('hood', 1);
  await t.unscrew('radiator_thread');
  await t.fill('radiator_cap', 'radiator_neck');
  await t.unscrew('plug_thread', 'wrench');
  await t.carry('old_plug', [0.6, 1.4, -3.6], [1.4, 1, -3.8]);
  await t.quiet();

  // The house.
  await t.walkTo(1.8, -5);
  await t.stow('wrench');
  await t.walkTo(6, -1.4);
  // Round the back for the axe, then the boards.
  await t.walkTo(17, -1.4);
  await t.walkTo(17.6, -6.2);
  // A piece of firewood goes on the block, and the axe through it. Then the axe comes along.
  await t.walkTo(17.6, -7.6);
  await t.fill('firewood_6', 'stump');
  await t.chop('axe', 'split');
  await t.quiet();
  await t.walkTo(17.6, -6.1);
  await t.walkTo(17, -1.4);
  await t.walkTo(12.2, -1.6);
  await t.walkTo(12.2, -3.4);
  await t.chop('axe', 'chop_3');
  await t.run(1.5);
  // The board that has come off breaks in two.
  await t.chop('axe', 'break_plank_3');
  t.game.player.letGoOfAll();
  await t.unpack('crowbar');
  for (const board of [1, 2]) await t.pry('crowbar', `nails_${board}`);
  await t.stow('crowbar');
  await t.move('house_door', 1);
  await t.walkTo(11.9, -5.6);
  await t.quiet();
  await t.walkTo(11.6, -8);
  await t.carry('hermit_note', [10.4, 1.5, -8.6], [11.2, 1.1, -8.2]);
  await t.walkTo(11.8, -8.8);
  await t.stow('picnic_photo');
  await t.move('drawer_1', 1);
  await t.carry('long_plug', [12, 1.4, -9.4], [11.8, 1, -8.6]);
  await t.walkTo(12.2, -6.3);
  await t.stow('flashlight');
  await t.walkTo(13.9, -6.1);
  await t.walkTo(14.7, -6.9);
  // The drawer of the workbench, with the other wrench in it.
  for (const [x, z] of [[15.3, -7], [15.3, -8.7], [14.7, -8.9]]) await t.walkTo(x, z);
  await t.move('bench_drawer', 1);
  await t.hold('spare_wrench');
  t.game.player.letGoOfAll();
  for (const [x, z] of [[15.3, -8.7], [15.3, -7], [14.7, -6.9]]) await t.walkTo(x, z);
  // A look into the dry tank.
  await t.unscrew('tank_thread');
  await t.fill('tank_cap', 'tank_filler');
  // Light off, light on.
  await t.move('light_string', 1);
  await t.run(1);
  await t.move('light_string', 1);
  await t.unpack('wrench');
  await t.unscrew('generator_thread', 'wrench');
  await t.stow('wrench');
  await t.hold('good_plug');
  await t.quiet();

  // Back in the dark, with the plug in one hand.
  for (const [x, z] of [[14, -6.1], [12.3, -6], [12.3, -3.4], [12.2, -1.6], [6, -1.8], [1.9, -5], [1.3, -4.8]]) await t.walkTo(x, z);
  await t.fill('good_plug', 'plug_socket');
  await t.unpack('wrench');
  await t.screw('plug_thread', 'wrench');
  await t.stow('wrench');
  await t.quiet();
  await t.move('hood', 0);
  // Opening the driver's door is getting in.
  await t.walkTo(-1.3, -4.8);
  await t.walkTo(-1.35, -2.1);
  await t.move('truck_door_front_left', 1);
  await t.until('driving off', () => t.leftFor === 'lake-road');
}
