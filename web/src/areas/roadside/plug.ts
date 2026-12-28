import { Vector3 } from 'three';
import type { Area } from '../../engine/area';
import { METAL, type Prop } from '../../engine/physics';

/** A spark plug: the burnt one, the one that is too long, or the right one. */
export function plug(area: Area, name: string, tag: string, look: 'plug' | 'long_plug' | 'burnt_plug', at = new Vector3()): Prop {
  const part = area.prop({ name, tag, dress: look, cylinder: [0.016, look === 'long_plug' ? 0.2 : 0.11], at: at.toArray(), color: 0xe8e4d4, material: { ...METAL, bounce: 0 }, pinch: 'top' });
  part.body.setLinearDamping(1);
  part.body.setAngularDamping(6);
  return part;
}
