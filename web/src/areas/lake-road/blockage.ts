import { Mesh, Object3D, Vector3 } from 'three';
import type { Area, V3 } from '../../engine/area';
import { Builder } from '../../engine/build';
import { STONE, WOOD, type Prop } from '../../engine/physics';
import { BOULDER, STICK } from '../../objects/roadblock';
import { barkAt, type Grove } from './forest';
import { slopeAt } from './gorge';
import { onlyPeople } from './ground';
import { AT_TREE, dice, lipAt, RIVER, riverAt, TREE } from './layout';
import type { Paints } from './paints';
import { THINGS } from './pictures';
import { steelPost, white } from './signs';

/** The trunk: how long it is, how thick at the sawn end and at the other, and where its middle lies. */
const LONG = 9.9;
const THICK = [0.37, 0.15] as const;
const REST: V3 = [-0.3, 0.46, TREE];
/** The sawn end lies nearer to the truck. */
const YAW = -0.12;
/** Where the branch goes under it. */
const LEVER = 1.6;
const BEHIND = TREE - Math.sin(YAW) * (LEVER - REST[0]);
const GRAVITY = 9.8;

const radiusAt = (x: number) => THICK[1] + (THICK[0] - THICK[1]) * (x / LONG + 0.5);
const cut = (u: number, v: number): [number, number] => { const [x, y, w, h] = THINGS.sawn; return [x + (0.5 + u * 0.44) * w, y + (0.5 + v * 0.44) * h]; };

/** The dead tree, grey where its bark has come off, with stubs of branches. It lies along x with its sawn end at +x. */
function drawTrunk(): { bark: Builder; ends: Builder } {
  const bark = new Builder();
  const ring = (x: number, a: number): V3 => {
    const r = radiusAt(x) * (1 + 0.05 * Math.sin(x * 2.1 + a * 2) + 0.03 * Math.sin(x * 6 + a * 5));
    return [x, Math.cos(a) * r + 0.05 * Math.sin(x * 0.9), Math.sin(a) * r + 0.06 * Math.sin(x * 0.7 + 1)];
  };
  bark.surface(34, 16, (u, v) => ring((u - 0.5) * LONG, -v * Math.PI * 2), {
    uvAt: (u, v) => barkAt('bare', v * 2, u * LONG * 0.7), color: 0xa9b6be, tintAt: (_, v) => 0.95 + 0.6 * (0.5 + 0.5 * Math.cos(v * Math.PI * 2)),
  });
  const roll = dice(77);
  // Broken branches: most stick up or out, and three of them hold it off the ground.
  const stubs: [x: number, angle: number, long: number, thick: number][] = [
    [-4.1, 0.4, 0.7, 0.04], [-3.3, -0.9, 0.9, 0.045], [-2.6, 1.2, 0.4, 0.05], [-1.9, 0.1, 0.42, 0.055], [-1.2, -1.1, 0.35, 0.05], [-0.5, 0.7, 0.36, 0.06], [0.3, -0.3, 0.3, 0.06], [0.9, 1.3, 0.24, 0.06],
    [2.4, 0.3, 0.28, 0.07], [2.9, -1.0, 0.26, 0.07], [3.5, 0.9, 0.2, 0.07], [-2.2, 2.7, 0.34, 0.06], [0.4, 3.5, 0.24, 0.07], [3.2, 2.8, 0.2, 0.08], [-4.6, -0.2, 0.8, 0.03],
  ];
  for (const [x, a, long, thick] of stubs) {
    const r = radiusAt(x) * 0.8;
    const lean = -0.35 - roll() * 0.3; // toward the thin end, as branches grow
    const p = (t: number): V3 => [x + lean * long * t, Math.cos(a) * (r + long * t) + 0.04 * t * t, Math.sin(a) * (r + long * t)];
    const steps = [0, 0.4, 0.75, 1];
    bark.surface(6, 3, (u, v) => {
      const [i, b] = [steps[Math.round(v * 3)] ?? v, u * Math.PI * 2];
      const [px, py, pz] = p(v < 0.99 ? i : 1);
      const w = thick * (1.25 - 0.5 * v) * (v > 0.99 ? 0.55 : 1);
      return [px + Math.cos(b) * w, py + Math.sin(b) * w * Math.abs(Math.sin(a)), pz - Math.sin(b) * w * Math.abs(Math.cos(a))];
    }, { uvAt: (u, v) => barkAt('bare', u, v * long), color: 0xa9b6be, tintAt: (_, v) => 1 + 0.45 * v });
  }
  const ends = new Builder();
  for (const side of [1, -1]) {
    const x = (side * LONG) / 2;
    ends.surface(16, 1, (u, v) => {
      const [px, y, z] = ring(x, side * -u * Math.PI * 2);
      return [px + side * 0.004 * v, y + (0.05 * Math.sin(x * 0.9) - y) * v * 0.999, z + (0.06 * Math.sin(x * 0.7 + 1) - z) * v * 0.999];
    }, { uvAt: (u, v) => cut(Math.sin(u * Math.PI * 2) * (1 - v), -Math.cos(u * Math.PI * 2) * (1 - v)), color: side > 0 ? 0xffffff : 0x9a9288 });
  }
  return { bark, ends };
}

/** The sawn tree across the road, the sign that points over the cliff, and what it takes to send the trunk after it. */
export function buildBlockage(area: Area, paints: Paints, grove: Grove, cleared: () => void) {
  const { bark: barkPaint, things: thingsPaint } = paints;
  const trunk = area.group(REST);
  trunk.rotation.set(0, YAW, 0.015, 'YZX');
  const drawn = drawTrunk();
  trunk.add(new Mesh(drawn.bark.build(), barkPaint), new Mesh(drawn.ends.build(), thingsPaint));
  // Nobody climbs over it, and nothing rolls under it.
  const wall = (tall: number) => {
    const place = new Object3D();
    place.position.set(REST[0], tall / 2, TREE);
    place.rotation.y = YAW;
    return area.makeSolid(place, { box: [12, tall, 0.5] });
  };
  area.surface = 'wood';
  const barrier = [wall(0.62), wall(5)];
  area.surface = 'earth';
  onlyPeople(barrier[1]);
  area.physics.markEdge(barrier[1]);

  // Its dead top, in the bushes on the left, and what broke off when it fell.
  for (let i = 0; i < 13; i++) {
    const [x, z] = [-4.9 - grove.roll() * 2.6, TREE - 0.7 + (grove.roll() - 0.3) * 3];
    grove.plant('dead', x, 0, z, 1.7, 1 + grove.roll() * 0.9, 3, 0xb9a48e, 0.9);
  }
  const litter = new Builder();
  const roll = dice(41);
  for (let i = 0; i < 22; i++) {
    const [x, z, a, long] = [-3.6 + roll() * 7, TREE + 0.5 + roll() * 2.1 - (roll() < 0.35 ? 2.8 : 0), roll() * 6.3, 0.25 + roll() * 0.6];
    const [dx, dz] = [Math.cos(a) * long, Math.sin(a) * long];
    litter.pipe([[x, 0.012, z], [x + dx * 0.5, 0.03 + roll() * 0.03, z + dz * 0.5 + 0.03], [x + dx, 0.012, z + dz]], 0.007 + roll() * 0.008, { sides: 4, color: 0xa3978a, uv: (p) => barkAt('bare', p.x * 3, p.z * 2) });
  }
  addStump(area, paints, litter);
  litter.shade((_, n) => 0.65 + 0.4 * Math.max(0, n.y));
  area.scene.add(new Mesh(litter.build(), barkPaint));

  // A detour sign that points over the cliff. Turned by hand, it swings straight back.
  const at: V3 = [4.05, 0, TREE + 3.1];
  const post = area.group(at, -8);
  post.add(new Mesh(steelPost(1.5).build(), thingsPaint));
  area.block({ box: [0.07, 1.5, 0.07], at: [at[0], 0.75, at[2]] });
  const detour = area.hinge({ name: 'detour', parent: post, at: [0, 1.72, 0], axis: 'y', degrees: 160, returns: true, onOpen: () => area.remark('detour') });
  const [x, y, w, h] = THINGS.detour;
  const board = white().box([0.05, 0.62, 0.012], [0, -0.05, 0], { color: 0x9aa29c });
  board.quad([[-0.46, -0.25, 0.022], [0.46, -0.25, 0.022], [0.46, 0.25, 0.022], [-0.46, 0.25, 0.022]], { uvAt: (u, v) => [x + w * (0.004 + u * 0.992), y + h * (0.996 - v * 0.992)] });
  board.box([0.92, 0.5, 0.008], [0, 0, 0.0165], { color: 0xa9aeac });
  detour.part.add(new Mesh(board.build(), thingsPaint));
  area.block({ parent: detour.part, box: [0.92, 0.5, 0.03], at: [0, 0, 0.012] });

  // The stick that broke off, and a boulder to rest it on.
  const rock = area.prop({ name: 'rock', tag: 'rock', dress: 'boulder', box: BOULDER, at: [2.75, BOULDER[1] / 2 + 0.002, TREE + 2.6], turn: [0, 25, 0], color: 0x8d857a, material: STONE });
  const branch = area.prop({ name: 'branch', tag: 'branch', dress: 'stick', box: [STICK.thick, STICK.thick, STICK.long], at: [-1.1, STICK.thick / 2 + 0.004, TREE + 2.3], turn: [0, 14, 0], color: 0x7a5b3a, material: WOOD, tip: [0, 0, -STICK.long / 2] });
  branch.onGrab = () => area.remark('branch');

  const lever = area.pry({
    name: 'lever_spot', at: [LEVER, 0.33, BEHIND + 0.35], axis: [1, 0, 0], tool: 'branch', degrees: 30,
    onPush: (part) => {
      trunk.position.y = REST[1] + 0.13 * part;
      trunk.rotation.x = -0.12 * part;
    },
    onDone: () => void topple(),
  });
  lever.done = true; // nothing to push against until the rock is there
  const pivot = area.socket({
    name: 'pivot', at: [LEVER, BOULDER[1] / 2, BEHIND + 0.62], accepts: 'rock', reach: 0.35,
    onFill: () => {
      pivot.locked = true;
      lever.done = false;
      area.remark('rock_set');
    },
  });
  area.zone({
    name: 'at_trunk', at: [LEVER, 1, TREE + 1.2], size: [6, 2, 1.6],
    onEnter: () => { if (lever.done && area.game.player.held.includes(branch)) area.remark('branch_early'); },
  });
  keepThings(area, [rock, branch], () => barrier.length > 0);

  async function topple() {
    area.sound.play('log_crash', trunk, 1.15, 0.7);
    area.check('tree');
    const fall = new Tumble(area, trunk);
    await area.until(() => fall.over);
    for (const collider of barrier.splice(0)) area.physics.removeCollider(collider);
    await area.until(() => fall.wet);
    area.sound.play('good');
    await area.wait(1.2);
    cleared();
  }
}

/** The stump it was cut from, with fresh sawdust around it. */
function addStump(area: Area, paints: Paints, wood: Builder) {
  const [x, z] = [4.0, TREE + 1.45];
  const [tall, radius] = [0.36, 0.4];
  const rim = (a: number, grow = 0): V3 => [x + Math.cos(a) * (radius + grow) * (1 + 0.05 * Math.sin(a * 5)), 0, z - Math.sin(a) * (radius + grow) * (1 + 0.05 * Math.sin(a * 5))];
  wood.surface(16, 3, (u, v) => { const [px, , pz] = rim(u * Math.PI * 2, 0.16 * (1 - v) ** 2); return [px, -0.03 + v * (tall + 0.03), pz]; }, { uvAt: (u, v) => barkAt('oak', u * 2, v * 0.6), color: 0xd8cfc4 });
  const top = new Builder();
  top.surface(16, 1, (u, v) => { const [px, , pz] = rim(u * Math.PI * 2); return [(px - x) * (1 - v * 0.999), 0, (pz - z) * (1 - v * 0.999)]; }, { uvAt: (u, v) => cut(Math.cos(u * 6.2832) * (1 - v), Math.sin(u * 6.2832) * (1 - v)) });
  const [wx, wy, ww, wh] = THINGS.white;
  top.surface(18, 2, (u, v) => {
    const a = u * Math.PI * 2;
    const r = (0.72 + 0.2 * Math.sin(a * 3 + 1) + 0.12 * Math.sin(a * 7)) * (1 - v * 0.7);
    return [Math.cos(a) * r - 0.15, 0.006 + 0.02 * v - tall, -0.25 - Math.sin(a) * r * 0.75];
  }, { uvAt: () => [wx + ww / 2, wy + wh / 2], color: 0x9a8262, tintAt: (u, v) => 0.75 + 0.25 * v + 0.1 * Math.sin(u * 40) });
  const face = new Mesh(top.build(), paints.things);
  face.position.set(x, tall, z);
  area.scene.add(face);
  area.surface = 'wood';
  area.block({ cylinder: [radius, tall], at: [x, tall / 2, z] });
  area.surface = 'earth';
  let looked = false;
  area.selectable({
    name: 'stump', object: face, label: 'Look at the stump',
    action: () => {
      if (looked) return;
      looked = true;
      area.note('sawn', 'Who sawed down the tree?');
      void area.say('sawn');
    },
  });
}

/** Nothing can be lost: what the player needs comes back, and what they own goes in the backpack. Everything else may go over the cliff. */
function keepThings(area: Area, needed: Prop[], blocked: () => boolean) {
  area.physics.outOfWorld = RIVER - 1;
  const gone = new Map<Prop, number>();
  area.onUpdate((dt) => {
    for (const prop of [...area.physics.props]) {
      const { y, z } = prop.mesh.position;
      const past = needed.includes(prop) && blocked() && (z < TREE - 0.5 || z > AT_TREE + 8.4);
      if (prop.held || (y > -2.5 && !past)) { gone.delete(prop); continue; }
      const since = (gone.get(prop) ?? 0) + dt;
      gone.set(prop, since);
      if (since < 3.5) continue;
      gone.delete(prop);
      if (prop.item) area.game.sack.stow(prop);
      else area.physics.moveTo(prop, prop.home, prop.homeTurn);
    }
  });
}

/** How far the trunk slides before its middle is over the edge, and how long that takes. */
const SLIDE = 2.6;

/**
 * The trunk slides along itself toward the cliff, tips over the edge, falls, bounces down the slope and drifts away in the
 * river. Worked out here and not by the physics, so that it goes the same way every time.
 */
class Tumble {
  /** It has left the road. */
  over = false;
  /** It lies in the river. */
  wet = false;
  private time = 0;
  private speed = new Vector3();
  private turning = 0;
  private quiet = 0;
  private from: Vector3;
  private tilt: number;
  private hush: () => void;

  constructor(private area: Area, private trunk: Object3D) {
    this.from = trunk.position.clone();
    this.tilt = trunk.rotation.z;
    this.hush = area.sound.play('log_slide', trunk, 0.95, 1, 7);
    area.onUpdate((dt) => { for (let left = Math.min(dt, 0.1); left > 0; left -= 1 / 90) this.step(Math.min(left, 1 / 90)); });
  }

  private step(dt: number) {
    if (!this.trunk.visible) return;
    this.time += dt;
    this.quiet -= dt;
    if (!this.over) this.slide(dt);
    else if (!this.wet) this.fall(dt);
    else this.drift(dt);
  }

  private slide(dt: number) {
    const { trunk } = this;
    const lip = lipAt(TREE) - 0.1;
    const far = lip - this.from.x;
    const part = this.time / SLIDE;
    const gone = (far + 0.5) * part ** 2.3;
    // Once enough of it is past the edge, the sawn end goes down.
    const nose = Math.max(0, gone - far + 1.6);
    trunk.rotation.z = this.tilt * (1 - part) - 0.17 * nose ** 1.7;
    trunk.rotation.y = YAW * (1 - part);
    trunk.rotation.x += dt * 0.35;
    const left = far - gone; // from its middle to the edge
    const settle = Math.min(1, part * 5);
    trunk.position.set(this.from.x + gone * Math.cos(trunk.rotation.z), 0, this.from.z);
    trunk.position.y = this.from.y + (0.33 - this.from.y) * settle - left * Math.sin(trunk.rotation.z) * (nose > 0 ? 1 : 0);
    if (part < 1) return;
    this.over = true;
    this.speed.set(2.9, -1.9, 0.5);
    this.turning = -0.95;
    this.hush();
    this.area.sound.play('rocks_fall', trunk, 1, 1, 14);
  }

  private fall(dt: number) {
    const { trunk, speed } = this;
    speed.y -= GRAVITY * dt;
    trunk.position.addScaledVector(speed, dt);
    trunk.rotation.z += this.turning * dt;
    trunk.rotation.x += dt * 2.2;
    trunk.rotation.y += dt * 0.12;
    const { x, y, z } = trunk.position;
    const shore = riverAt(z) - 7;
    for (const end of [-1, 1]) {
      const reach = (LONG / 2) * end;
      const [ex, ey] = [x + Math.cos(trunk.rotation.z) * reach, y + Math.sin(trunk.rotation.z) * reach];
      if (ex > shore) continue;
      const deep = slopeAt(Math.max(ex, lipAt(z) + 2.5), z) + 0.3 - ey;
      if (deep <= 0) continue;
      trunk.position.y += deep;
      if (speed.y > 0) continue;
      const hard = -speed.y;
      this.bang(hard);
      speed.set(Math.min(8, speed.x + hard * 0.2 + 0.8), hard * 0.33, speed.z * 0.9);
      this.turning = this.turning * 0.5 - 0.5 + end * 0.35;
    }
    if (trunk.position.y > RIVER + 0.4 || trunk.position.x < shore - 1) return;
    this.wet = true;
    this.area.sound.play('log_splash', trunk, 0.9, 1, 26);
    speed.set(1.2, -2, 0.9);
  }

  private bang(hard: number) {
    if (this.quiet > 0 || hard < 2) return;
    this.quiet = 0.35;
    this.area.sound.play('log_hit', this.trunk, 0.85 + (hard % 0.3), Math.min(1, hard / 9), 22);
    this.area.sound.play('rocks_fall', this.trunk, 0.9, 0.7, 18);
  }

  /** It comes up, swings round with the stream and floats down it, southward and out of sight, as fast as the water. */
  private drift(dt: number) {
    const { trunk, speed } = this;
    const settle = Math.min(1, dt * 1.4);
    const { z } = trunk.position;
    speed.y += ((RIVER + 0.05 - trunk.position.y) * 6 - speed.y * 2.4) * dt;
    speed.x += ((riverAt(z) - trunk.position.x) * 0.25 - speed.x) * settle;
    speed.z += (2.1 - speed.z) * settle;
    trunk.position.addScaledVector(speed, dt);
    const flat = Math.round(trunk.rotation.z / Math.PI) * Math.PI;
    trunk.rotation.z += (flat - trunk.rotation.z) * settle;
    const bend = riverAt(z + 1) - riverAt(z - 1); // two metres of river
    trunk.rotation.y += (Math.atan2(2, -bend) - trunk.rotation.y) * settle * 0.4;
    trunk.rotation.x += dt * 0.15;
    if (z > 104) trunk.visible = false;
  }
}
