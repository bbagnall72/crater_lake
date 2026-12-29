import type { Object3D } from 'three';
import type { Area, V3 } from '../../engine/area';
import type { Hinge, Slider } from '../../engine/parts';
import { COTTAGE_LEAF, wallOf } from './models/buildings';
import { BACK_DOOR, OFFICE_ROOM, WINDOWS } from './models/office';
import { FLAP } from './models/camping';

/** Only openings in the actual models count. Painted cottage windows and closed trailer shells are opaque. */
export function buildingRooms(area: Area) {
  const rooms = area.rooms;
  const open = (name: string) => () => area.find<Hinge | Slider>(name).value > 0;
  return (name: string, i: number, frame: Object3D) => {
    if (name.startsWith('cottage_')) {
      const room = rooms.add([-2.2, 0.36, -2.6], [2.2, 2.88, 1.1], frame);
      room.openShell = true;
      const { at: [x, y, z], wide, high } = COTTAGE_LEAF;
      rooms.portal(room, rooms.outside, [x, y, z], [x + wide, y + high, z], frame, open(`${name}_door`));
      // The rough opening is wider than the leaf. Keep the lining visible through the jamb gaps.
      for (const edge of [x, x + wide]) {
        rooms.portal(room, rooms.outside, [edge - 0.025, y, z], [edge + 0.025, y + high, z], frame);
      }
      rooms.occluder([-2.17, 0.4, -2.59], [2.17, 2.71, -2.48], frame);
      return { room };
    }
    if (name === 'tent_canvas') {
      const { foot, top, z, half } = FLAP;
      const room = rooms.add([-1.6, foot, -1.95], [1.6, 2.58, z], frame);
      room.openShell = true; // The sewn walls and gable leave gaps beyond the flap opening.
      const left = open(`tent_${i + 1}_door_1`), right = open(`tent_${i + 1}_door_2`);
      rooms.portal(room, rooms.outside, [-half, foot, z], [half, top, z], frame,
        () => left() || right());
      // The two curtains meet loosely in the middle, with a slit that moves in the wind.
      rooms.portal(room, rooms.outside, [-0.035, foot, z], [0.035, top, z], frame);
      return { room };
    }
    if (name !== 'office') return null;
    // The counter leaves a full-width opening above it and a passage beside it.
    const { outside: half, floor, ceiling } = OFFICE_ROOM;
    const counter = -0.9;
    const room = rooms.add([-half, floor, counter], [half, ceiling, half], frame);
    const back = rooms.add([-half, floor, -half], [half, ceiling, counter], frame);
    rooms.portal(room, back, [-half, floor, counter], [half, ceiling, counter], frame);
    const hole = (side: number, x0: number, x1: number, y0: number, y1: number, open?: () => boolean) => {
      const wall = wallOf(side, [half, half]);
      const a = wall.at(x0, y0, 0), b = wall.at(x1, y1, 0);
      const lo: V3 = [Math.min(a[0], b[0]), y0, Math.min(a[2], b[2])];
      const hi: V3 = [Math.max(a[0], b[0]), y1, Math.max(a[2], b[2])];
      if (lo[2] <= counter) rooms.portal(back, rooms.outside, lo, hi, frame, open);
      if (hi[2] >= counter) rooms.portal(room, rooms.outside, lo, hi, frame, open);
    };
    WINDOWS.forEach((windows, side) => {
      for (const { from, to, low, high } of windows) hole(side, from, to, low, high);
    });
    hole(0, half - 0.51, half + 0.51, floor, 2.44); // The front leaf is a screen.
    const { from, to, low, high } = BACK_DOOR;
    hole(2, from, to, low, high, open('office_back_door'));
    hole(2, from, to, low + 0.65, high); // Glazed upper part of the closed back door.
    return { room, back };
  };
}
