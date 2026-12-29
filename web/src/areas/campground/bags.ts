import { Vector3, type Object3D } from 'three';
import type { Area, V3 } from '../../engine/area';
import { CLOTH } from '../../engine/physics';
import { wear } from './camp';
import { DUMPSTER_FLOOR } from './dumpster';
import { THINGS } from './layout';
import type { Placed } from './place';

export function addBags(area: Area, { loose }: Placed, dumpster: Object3D) {
  const box: V3 = [0.44, 0.75, 0.37];
  const material = { ...CLOTH, density: 6 / (box[0] * box[1] * box[2]) };
  const put = (name: string, style: string, x: number, z: number, turn: number, lying = false, floor = 0) => {
    const prop = area.prop({ name, tag: 'garbage_bag', box, material, color: 0x162f27, knocks: 'paper',
      at: [x, floor + (lying ? box[2] / 2 : box[1] / 2), z], turn: [lying ? -90 : 0, turn, 0] });
    const look = loose(style);
    look.position.y = -box[1] / 2;
    wear(prop, look);
    prop.grip = new Vector3(style === 'slouch' ? 0.12 : style === 'black' ? -0.03 : 0, 0.31, 0);
    let last = -1;
    const rustle = () => {
      if (area.time - last < 0.2) return;
      last = area.time;
      area.sound.play('bag_rustle', prop.mesh);
    };
    prop.onGrab = rustle;
    area.physics.onTouch(prop.collider, ({ speed, other }) => {
      if (other || prop.held) rustle();
      if (!prop.held && speed > 0.8) area.sound.play('bag_thud', prop.mesh, 0.9, Math.min(1, speed / 3));
    });
  };
  // Along the logs, clear of the rear steps.
  put('bag_office_1', 'sack', 18.05, -3.81, 57);
  const bag = dumpster.localToWorld(new Vector3(-0.38, DUMPSTER_FLOOR + 0.01, -0.07));
  put('bag_office_2', 'black', bag.x, bag.z, 76 + dumpster.rotation.y * 180 / Math.PI, false, bag.y);
  const [bx, bz] = THINGS.trash_bins[1];
  put('bag_bins', 'slouch', bx - 1.1, bz + 0.12, 8);
  const [[ax, az], [cx, cz]] = THINGS.trailer_a;
  put('bag_trailer', 'slouch', ax + 0.68, az - 4.38, 155);
  put('bag_under', 'sack', cx - 0.55, cz - 3.95, 20, true);
}
