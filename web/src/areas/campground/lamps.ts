import { CanvasTexture, Color, CylinderGeometry, Mesh, MeshBasicMaterial, MeshLambertMaterial, SRGBColorSpace, TorusGeometry, Vector3, type MeshPhongMaterial, Vector4, type Object3D } from 'three';
import { haloes } from '../../engine/haloes';
import type { Area, V3 } from '../../engine/area';
import { Builder } from '../../engine/build';
import { TIN, type Prop } from '../../engine/physics';
import type { Button } from '../../engine/parts/button';
import { furniturePaint, plain } from '../../objects/furniturePaint';
import { BULB, HANDLE, lantern } from '../../objects/lantern';
import { wear } from './camp';
import { LAYOUT, THINGS } from './layout';
import { DECK, POLE_END } from './models/camping';
import type { Glow, Night } from './night';
import type { Placed } from './place';

const HIGH = 0.34;
/** From the middle of a lamp to the flame, and up to the top of its handle. */
const [FLAME, TOP] = [BULB - HIGH / 2, HANDLE - HIGH / 2];
/** How near a nail or a hook a lamp has to be let go to hang there. */
const NAIL = 0.36;
/** The hook under the middle of the roof of the tent: its bend, where the handle hangs. */
const HOOK: V3 = [0, DECK + 2.13, -0.1];
/** The button on the foot of a lamp, from its middle, left of the sign with the number of the site. */
const BUTTON: V3 = [-0.0655 * Math.sin(0.9), 0.037 - HIGH / 2, 0.0655 * Math.cos(0.9)];

/** The lamp posts: frosted glass that shines by itself, all in one draw. */
export function* addPostLights(area: Area, night: boolean) {
  const glass = new Builder();
  for (const [x, z] of THINGS.lamp_post) {
    const at: V3 = [x, LAYOUT.lampHeight - 0.14, z];
    glass.lathe([[0, 0], [0.05, 0], [0.068, 0.05], [0.074, 0.13], [0.066, 0.21], [0.045, 0.27], [0, 0.28]], at, { sides: 10 });
    yield;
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
  private button: Button;
  private handle: Object3D;
  private glow?: Glow;
  private near?: Vector4;
  private halo?: Object3D;
  private last = new Vector3();
  private swing = 0;
  /** Where it can hang: the places of its middle. */
  private hooks: Vector3[] = [];
  private shine: { bulb: MeshPhongMaterial; globe: MeshPhongMaterial; lit: [number, number] };
  private hint: Mesh;
  on: boolean;

  constructor(private area: Area, name: string, labels: Mesh[], at: V3, turn: number, night?: Night) {
    const prop = this.prop = area.prop({ name, tag: 'lantern', cylinder: [0.08, HIGH], at, turn: [0, turn, 0], color: 0xaa362b, material: TIN, knocks: 'tin' });
    const { lamp, handle } = lantern(!!night);
    lamp.add(...labels);
    lamp.position.y = -HIGH / 2;
    wear(prop, lamp);
    this.handle = handle;
    const [bulb, globe] = [1, 3].map((i) => (lamp.children[i] as Mesh).material as MeshPhongMaterial);
    this.shine = { bulb, globe, lit: [0xfff6c0, 0xffbd68] };
    this.on = !!night;
    // The trigger of the hand that holds it, or a fingertip on the button in its foot.
    prop.use = (down) => { if (down) this.button.click(); };
    this.button = area.button({
      name: `${name}_button`, parent: prop.mesh, at: BUTTON, turn: [0, -0.9 * (180 / Math.PI), 0], size: [0.022, 0.022], travel: 0.005, on: this.on, fingerOnly: true,
      sounds: { in: 'switch_in', out: 'switch_out' }, onChange: (on) => this.light(on),
    });
    const knob = new Builder(plain).rod(0.0105, 0.012, [0, 0, -0.004], { turn: [90, 0, 0], sides: 12, color: 0xffffff });
    this.button.cap.add(new Mesh(knob.build(), new MeshLambertMaterial({ color: 0xd9a441, emissive: 0x6b4a12 })));
    this.hint = new Mesh(new TorusGeometry(0.035, 0.004, 6, 20), new MeshBasicMaterial({ color: 0xffd27a }));
    area.scene.add(this.hint);
    this.hint.visible = false;
    this.last.copy(prop.mesh.position);
    if (night) {
      this.halo = haloes([[0, FLAME, 0, 0.55]], new Color(0.9, 0.5, 0.2), true);
      prop.mesh.add(this.halo);
      this.glow = night.glow([0, 0, 0], 0xff9c4a, 0, 8);
      this.near = night.follow(new Vector4(0, -99, 0, 0));
    }
    this.light(this.on);
    area.onUpdate((dt) => this.update(dt));
  }

  private light(on: boolean) {
    this.on = on;
    const { bulb, globe, lit } = this.shine;
    bulb.emissive.setHex(on ? lit[0] : 0x191714);
    globe.emissive.setHex(on ? lit[1] : 0x111111);
    if (this.halo) this.halo.visible = on;
  }

  /** One more place to hang it: let go near there, it hangs by its handle. */
  hook(at: Vector3) {
    const { prop, area: { physics }, hooks } = this;
    hooks.push(at.clone().setY(at.y - TOP));
    prop.onRelease = () => {
      if (prop.stuck) return;
      const place = this.nearest();
      if (!place) return;
      physics.moveTo(prop, place, prop.homeTurn);
      physics.fix(prop, 0.05);
      this.area.sound.play('tick', prop.mesh, 0.8, 0.7);
    };
  }

  private nearest() {
    const { position } = this.prop.mesh;
    return this.hooks.filter((place) => place.distanceTo(position) < NAIL).sort((a, b) => a.distanceTo(position) - b.distanceTo(position))[0];
  }

  /** Hangs it on a nail, by its handle, and that is where it belongs. */
  hang(nail: Vector3) {
    const { prop } = this;
    const { physics } = this.area;
    const place = nail.clone().setY(nail.y - TOP);
    prop.home.copy(place);
    this.hook(nail);
    physics.moveTo(prop, place, prop.homeTurn);
    physics.fix(prop, 0.05);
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
    const near = prop.held && !prop.stuck ? this.nearest() : null;
    this.hint.visible = !!near;
    if (near) this.hint.position.copy(near).y += TOP;
    if (!glow || !this.near) return;
    prop.mesh.localToWorld(glow.at.set(0, FLAME, 0));
    const on = this.on && prop.body.isEnabled();
    glow.power = on ? 0.85 * (1 + 0.02 * Math.sin(area.time * 11)) : 0;
    this.near.set(glow.at.x, on ? glow.at.y : -99, glow.at.z, on ? 0.6 : 0);
    if (!on) { this.near.x = this.near.z = 9999; }
  }
}

/**
 * The lamps that belong to campsites. The owner hangs one on the tent of whoever checks in: that is how they find it, and it is
 * theirs to take inside or to leave there. The other one is on site 9.
 */
export function* addCampLamps(area: Area, { places }: Placed, night?: Night) {
  const site9 = decal(9, !!night);
  yield;
  const found = new CampLamp(area, 'lantern', site9, [-46, HIGH / 2 + 0.002, -21.4], 25, night);
  yield;
  const site1 = decal(1, !!night);
  yield;
  const tent = places['tent_canvas 0'];
  tent.updateWorldMatrix(true, false);
  const nail = tent.localToWorld(new Vector3(...POLE_END));
  const own = new CampLamp(area, 'own_lantern', site1, nail.toArray(), 0, night);
  own.hang(nail);
  yield;
  // A hook hangs from the ridge in the middle of the tent.
  const iron = { color: 0x8d8a82, gloss: 0.4, sides: 6 };
  const [hx, hy, hz] = HOOK;
  const bend = Array.from({ length: 9 }, (_, i): V3 => { const a = (i / 8) * Math.PI * 1.25; return [hx, hy + 0.016 - 0.016 * Math.sin(a), hz - 0.016 * Math.cos(a)]; });
  tent.add(new Mesh(new Builder(plain).pipe([[hx, DECK + 2.29, hz - 0.016], [hx, hy + 0.05, hz - 0.016], ...bend], 0.0032, iron).rod(0.022, 0.006, [hx, DECK + 2.265, hz - 0.016], iron).build(), furniturePaint()));
  const middle = tent.localToWorld(new Vector3(...HOOK));
  for (const lamp of [own, found]) lamp.hook(middle);
  if (!night || area.marked('checked_in')) return;
  own.show(false);
  let there = false;
  area.onUpdate(() => { if (!there && area.marked('checked_in')) { there = true; own.show(true); } });
}
