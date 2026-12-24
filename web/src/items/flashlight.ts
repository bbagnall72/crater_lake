import { Quaternion, Vector3 } from 'three';
import type { Item } from '../engine/items';
import { TIN } from '../engine/physics';

const BRIGHT = 60;

/** Trigger, or F, switches it on and off. It is on when it is picked up in the dark for the first time. */
export default {
  name: 'Flashlight',
  make(area) {
    const light = area.prop({ tag: 'flashlight', dress: 'flashlight', box: [0.055, 0.055, 0.22], at: [0, 0, 0], color: 0xd9482b, material: TIN });
    const glass = area.decor({ parent: light.mesh, cylinder: [0.026, 0.001], at: [0, 0, -0.1362], turn: [90, 0, 0], color: 0xfff0c4, glow: 1 });
    light.hold = { offset: new Vector3(0, 0, -0.03), turn: new Quaternion() };
    let on = true;
    light.use = (pressed) => {
      if (!pressed) return;
      on = !on;
      area.sound.play('click', light.mesh);
    };
    area.onUpdate(() => {
      if (!area.physics.props.includes(light)) {
        if (area.beam.userData.owner === light) area.beam.intensity = 0;
        return;
      }
      area.beam.userData.owner = light;
      glass.visible = on && light.held;
      area.beam.intensity = on && light.held ? BRIGHT : 0;
      light.mesh.updateWorldMatrix(true, false);
      area.beam.position.copy(light.mesh.localToWorld(new Vector3(0, 0, -0.14)));
      area.beam.target.position.copy(light.mesh.localToWorld(new Vector3(0, 0, -2)));
    });
    return light;
  },
} satisfies Item;
