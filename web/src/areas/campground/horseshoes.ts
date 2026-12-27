import RAPIER from '@dimforge/rapier3d-compat';
import { Mesh, Quaternion, Vector3 } from 'three';
import type { Area, V3 } from '../../engine/area';
import { Builder } from '../../engine/build';
import type { Daylight } from '../../engine/paint';
import { METAL, type Prop } from '../../engine/physics';
import { wear } from './camp';
import { THINGS } from './layout';
import type { Placed } from './place';

/** Half the thickness of the iron, and how flat it is. */
const [IRON, FLAT] = [0.0115, 0.62];
/** One shoe from heel to heel, round the toe at -z. Between the heels there is room for the stake. */
const SHOE: V3[] = [
  [-0.044, 0, 0.089], [-0.056, 0, 0.08], ...Array.from({ length: 13 }, (_, i): V3 => { const a = (-14 + (i * 208) / 12) * (Math.PI / 180); return [-0.076 * Math.cos(a), 0, 0.004 - 0.088 * Math.sin(a)]; }), [0.056, 0, 0.08], [0.044, 0, 0.089],
];
const STAKE = { r: 0.014, high: 0.44 };
const CRATE = 0.45;

/** Two pairs of horseshoes on a crate, to throw at the stakes. They are really open, so that one can land around a stake. */
export function addHorseshoes(area: Area, loose: Placed['loose'], daylight: Daylight) {
  const [[px, pz]] = THINGS.horseshoe_pit.slice(1);
  const table = area.group([px + 1.25, 0, pz + 0.5], 8);
  table.add(loose('crate', 8));
  area.block({ parent: table, box: [0.86, CRATE, 0.45], at: [0, CRATE / 2, 0] });
  table.updateWorldMatrix(true, false);
  const paint = daylight.paint({ gloss: true });
  const shoes = [0xa9bccb, 0xa9bccb, 0xe0745a, 0xe0745a].map((color, i) => {
    const at = table.localToWorld(new Vector3(-0.3 + 0.2 * i, CRATE + 0.012, 0.02 - 0.04 * (i % 2)));
    // The toe is the first solid part, and the rest of the bow is added piece by piece.
    const toe = SHOE.reduce((a, b) => (b[2] < a[2] ? b : a));
    const prop = area.prop({ name: `horseshoe_${i + 1}`, tag: 'horseshoe', box: [0.03, 2 * IRON * FLAT, 0.018], at: at.toArray(), turn: [0, 8, 0], color, material: METAL });
    prop.collider.setTranslationWrtParent({ x: toe[0], y: 0, z: toe[2] });
    SHOE.slice(1).forEach((to, k) => {
      const [from, end] = [new Vector3(...SHOE[k]), new Vector3(...to)];
      const middle = from.clone().add(end).multiplyScalar(0.5);
      const way = end.sub(from);
      const shape = RAPIER.ColliderDesc.cuboid(way.length() / 2 + 0.003, IRON * FLAT, IRON * 0.85);
      shape.setTranslation(middle.x, 0, middle.z).setRotation(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.atan2(-way.z, way.x)));
      area.physics.addPart(prop, shape, METAL);
    });
    const look = new Builder().pipe(SHOE, IRON, { sides: 8, color, gloss: 0.35 });
    const mesh = new Mesh(look.build(), paint);
    mesh.scale.y = FLAT;
    wear(prop, mesh);
    return prop;
  });

  const stakes = THINGS.horseshoe_pit.map(([x, z], i) => {
    const stake = area.group([x, 0, z]);
    const post = area.block({ parent: stake, cylinder: [STAKE.r, STAKE.high], at: [0, STAKE.high / 2, 0] });
    const collider = area.makeSolid(post, { cylinder: [STAKE.r + 0.001, STAKE.high] });
    // The ring of iron on iron.
    area.physics.onTouch(collider, ({ other, push }) => {
      if (other?.tag === 'horseshoe') area.sound.play(Math.random() < 0.5 ? 'horseshoe_1' : 'horseshoe_2', stake, 0.95 + 0.1 * Math.random(), Math.min(1, 0.3 + push * 0.2));
    });
    area.register(`stake_${i + 1}`, stake);
    return stake.position;
  });
  watchForRingers(area, shoes, stakes);
}

/** A shoe that comes to rest around a stake is a ringer. */
function watchForRingers(area: Area, shoes: Prop[], stakes: Vector3[]) {
  const count = { ringers: 0 };
  area.register('horseshoes', count);
  const thrown = new Set<Prop>();
  const at = new Vector3();
  const around = (shoe: Prop) => stakes.some((stake) => {
    // The stake as the shoe sees it: between its sides, and in front of its heels.
    shoe.mesh.worldToLocal(at.copy(stake).setY(shoe.mesh.position.y));
    return shoe.mesh.position.y < STAKE.high && Math.abs(at.x) < 0.07 && at.z > -0.09 && at.z < 0.085;
  });
  area.onUpdate(() => {
    for (const shoe of shoes) {
      if (shoe.held) { thrown.add(shoe); continue; }
      if (!thrown.has(shoe) || new Vector3().copy(shoe.body.linvel() as Vector3).length() > 0.05 || shoe.mesh.position.y > 0.25) continue;
      thrown.delete(shoe);
      if (!around(shoe)) continue;
      count.ringers++;
      area.toast(count.ringers > 1 ? `Ringer! That makes ${count.ringers}.` : 'Ringer!');
      if (count.ringers === 1) area.remark('ringer');
    }
  });
}
