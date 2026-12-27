import { CanvasTexture, Color, CylinderGeometry, Group, Mesh, MeshBasicMaterial, SRGBColorSpace, Vector3, Vector4, type Object3D } from 'three';
import { haloes } from '../../engine/haloes';
import type { Area, V3 } from '../../engine/area';
import { Builder } from '../../engine/build';
import { TIN, type Prop } from '../../engine/physics';
import { BULB, HANDLE, lantern } from '../../objects/lantern';
import { wear } from './camp';
import { LAYOUT, THINGS } from './layout';
import { POLE_END } from './models/camping';
import type { Glow, Night } from './night';
import type { Placed } from './place';

const HIGH = 0.34;
/** From the middle of a lamp to the flame, and up to the top of its handle. */
const [FLAME, TOP] = [BULB - HIGH / 2, HANDLE - HIGH / 2];
/** How near its nail a lamp has to be let go to hang there again. */
const NAIL = 0.32;

/** The lamp posts: frosted glass that shines by itself, all in one draw. */
export function addPostLights(area: Area, night: boolean) {
  const glass = new Builder();
  for (const [x, z] of THINGS.lamp_post) {
    const at: V3 = [x, LAYOUT.lampHeight - 0.14, z];
    glass.lathe([[0, 0], [0.05, 0], [0.068, 0.05], [0.074, 0.13], [0.066, 0.21], [0.045, 0.27], [0, 0.28]], at, { sides: 10 });
  }
  const paint = new MeshBasicMaterial({ color: night ? new Color(1.5, 1.2, 0.78) : new Color(0.72, 0.71, 0.66) });
  paint.userData.shines = true;
  area.scene.add(new Mesh(glass.build(), paint));
}

/** A label round the foot of a lamp, on its front and on its back. */
function decal(site: number, night: boolean) {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [256, 128];
  const pen = canvas.getContext('2d')!;
  pen.fillStyle = '#f1e6c6';
  pen.fillRect(0, 0, 256, 128);
  pen.strokeStyle = pen.fillStyle = '#7d1f1a';
  pen.lineWidth = 7;
  pen.strokeRect(9, 9, 238, 110);
  pen.textAlign = 'center';
  pen.textBaseline = 'middle';
  pen.font = '700 42px sans-serif';
  pen.fillText('SITE', 78, 68);
  pen.font = '700 96px sans-serif';
  pen.fillText(String(site), 186, 70);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  const paint = new MeshBasicMaterial({ map, color: night ? 0xb9a27c : 0xe8e8e8 });
  paint.userData.shines = true;
  const half = 0.42;
  return [0, Math.PI].map((turn) => new Mesh(new CylinderGeometry(0.0675, 0.0695, 0.036, 8, 1, true, turn - half, 2 * half).translate(0, 0.036, 0), paint));
}

/** A battery lamp with the number of a campsite. It gives light wherever it is carried. */
export class CampLamp {
  readonly prop: Prop;
  private handle: Object3D;
  private glow?: Glow;
  private near?: Vector4;
  private halo?: Object3D;
  private last = new Vector3();
  private swing = 0;

  constructor(private area: Area, name: string, site: number, at: V3, turn: number, private night?: Night) {
    const prop = this.prop = area.prop({ name, tag: 'lantern', cylinder: [0.08, HIGH], at, turn: [0, turn, 0], color: 0xaa362b, material: TIN, knocks: 'tin' });
    const { lamp, handle } = lantern(!!night);
    lamp.add(...decal(site, !!night));
    lamp.position.y = -HIGH / 2;
    wear(prop, lamp);
    this.handle = handle;
    this.last.copy(prop.mesh.position);
    if (night) {
      this.halo = haloes([[0, FLAME, 0, 0.55]], new Color(0.9, 0.5, 0.2), true);
      prop.mesh.add(this.halo);
      this.glow = night.glow([0, 0, 0], 0xff9c4a, 0, 8);
      this.near = night.follow(new Vector4(0, -99, 0, 0));
    }
    area.onUpdate((dt) => this.update(dt));
  }

  /** Hangs it on a nail, by its handle. Whoever lets go of it near there hangs it up again. */
  hang(nail: Vector3) {
    const { prop } = this;
    const { physics } = this.area;
    const place = nail.clone().setY(nail.y - TOP);
    const up = () => { physics.moveTo(prop, place, prop.homeTurn); physics.fix(prop, 0.05); };
    prop.home.copy(place);
    prop.onRelease = () => { if (!prop.stuck && prop.mesh.position.distanceTo(place) < NAIL) up(); };
    up();
  }

  /** Not there yet, or brought by somebody. */
  show(there: boolean) {
    const { physics } = this.area;
    this.prop.mesh.visible = there;
    if (there) physics.unshelve(this.prop);
    else physics.shelve(this.prop);
  }

  private update(dt: number) {
    const { prop, handle, glow, area } = this;
    // The bail pivots about x. Only movement across its plane pushes it.
    const forward = new Vector3(0, 0, 1).applyQuaternion(prop.mesh.quaternion);
    const moved = prop.mesh.position.clone().sub(this.last);
    this.last.copy(prop.mesh.position);
    this.swing += (-32 * handle.rotation.x - 5 * this.swing - 18 * forward.y) * dt - 14 * moved.dot(forward);
    handle.rotation.x = prop.stuck ? 0 : Math.max(-1.5, Math.min(1.5, handle.rotation.x + this.swing * dt));
    if (!glow || !this.near) return;
    prop.mesh.localToWorld(glow.at.set(0, FLAME, 0));
    const on = prop.body.isEnabled();
    glow.power = on ? 0.85 * (1 + 0.02 * Math.sin(area.time * 11)) : 0;
    this.near.set(glow.at.x, on ? glow.at.y : -99, glow.at.z, on ? 0.6 : 0);
    if (!on) { this.near.x = this.near.z = 9999; }
  }
}

/**
 * The lamps that belong to campsites. The owner hangs one on the tent of whoever checks in: that is how they find it, and it is
 * theirs to take inside or to leave there. The other one is on site 9.
 */
export function addCampLamps(area: Area, { places }: Placed, night?: Night) {
  new CampLamp(area, 'lantern', 9, [-46, HIGH / 2 + 0.002, -21.4], 25, night);
  const tent = places['tent_canvas 0'];
  tent.updateWorldMatrix(true, false);
  const nail = tent.localToWorld(new Vector3(...POLE_END));
  const own = new CampLamp(area, 'own_lantern', 1, nail.toArray(), 0, night);
  own.hang(nail);
  if (!night || area.marked('checked_in')) return;
  own.show(false);
  let there = false;
  area.onUpdate(() => { if (!there && area.marked('checked_in')) { there = true; own.show(true); } });
}
