import { Float32BufferAttribute, Mesh, MeshBasicMaterial, Object3D, Vector3 } from 'three';
import type { Area, V3 } from '../../engine/area';
import { Builder } from '../../engine/build';
import { STONE, WOOD, type Prop } from '../../engine/physics';
import { BOULDER, STICK } from '../../objects/roadblock';
import { barkAt, type Grove } from './forest';
import { slopeAt } from './gorge';
import { onlyPeople } from './ground';
import { AT_TREE, dice, groundAt, lipAt, RIVER, riverAt, TREE } from './layout';
import type { Paints } from './paints';
import { THINGS } from './pictures';
import { steelPost, white } from './signs';

/** The trunk: how long it is, how thick at the sawn end and at the other, and where its middle lies. */
const LONG = 10.9;
const THICK = [0.33, 0.215] as const;
const REST: V3 = [0.5, 0.41, TREE];
/** The sawn end lies nearer to the truck. */
const YAW = 0.06;
/** Where the branch goes under it. */
const LEVER = 0.06;
const BEHIND = TREE - Math.sin(YAW) * (LEVER - REST[0]);
const GRAVITY = 9.8;

const radiusAt = (x: number) => THICK[1] + (THICK[0] - THICK[1]) * (0.5 - x / LONG);
const cut = (u: number, v: number): [number, number] => { const [x, y, w, h] = THINGS.sawn; return [x + (0.5 + u * 0.44) * w, y + (0.5 + v * 0.44) * h]; };

/** The dead tree, grey where its bark has come off, with stubs of branches. It lies along x with its sawn end at -x. */
function drawTrunk(): { bark: Builder; ends: Builder } {
  const bark = new Builder();
  const ring = (x: number, a: number): V3 => {
    const r = radiusAt(x) * (1 + 0.05 * Math.sin(x * 2.1 + a * 2) + 0.03 * Math.sin(x * 6 + a * 5));
    return [x, Math.cos(a) * r + 0.05 * Math.sin(x * 0.9), Math.sin(a) * r + 0.06 * Math.sin(x * 0.7 + 1)];
  };
  bark.surface(34, 16, (u, v) => ring((u - 0.5) * LONG, -v * Math.PI * 2), {
    uvAt: (u, v) => barkAt('bare', v * 2, u * LONG * 0.7), color: 0xabb5c2, tintAt: (_, v) => 0.34 + 1.28 * (0.5 + 0.5 * Math.cos(v * Math.PI * 2)),
  });
  const roll = dice(77);
  // Broken branches: most stick up or out, and three of them hold it off the ground.
  const stubs: [x: number, angle: number, long: number, thick: number][] = [
    [-4.1, 0.55, 0.52, 0.063], [-3.3, -0.95, 0.7, 0.061], [-2.6, 1.2, 0.4, 0.05], [-1.9, 0.1, 0.42, 0.055], [-1.2, -1.1, 0.35, 0.05], [-0.5, 0.7, 0.36, 0.06], [0.3, -0.3, 0.3, 0.06], [0.9, 1.3, 0.24, 0.06],
    [2.4, 0.3, 0.28, 0.07], [2.9, -1.0, 0.26, 0.07], [3.5, 0.9, 0.2, 0.07], [-2.2, 2.7, 0.34, 0.06], [0.4, 3.5, 0.24, 0.07], [3.2, 2.8, 0.24, 0.08], [4.35, 2.7, 0.27, 0.07], [1.65, 2.4, 0.32, 0.065], [1.8, 0.4, 0.42, 0.063], [-4.6, -0.8, 0.59, 0.048],
  ];
  for (const [x, a, long, thick] of stubs) {
    const base = -x;
    const r = radiusAt(base) * 0.8;
    const lean = -0.35 - roll() * 0.3; // toward the thin end, as branches grow
    const p = (t: number): V3 => [base - lean * long * t, Math.cos(a) * (r + long * t) + 0.04 * t * t, Math.sin(a) * (r + long * t)];

    // The third row is where it snapped, and the last one closes the torn face.
    const rows = [0, 0.5, 1, 0.93];
    bark.surface(6, 3, (u, v) => {
      const b = u * Math.PI * 2;
      const row = v * 3;
      const i = Math.min(2, Math.floor(row + 1e-6));
      const t = rows[i] + (rows[i + 1] - rows[i]) * (row - i);
      const [px, py, pz] = p(t * (1 + 0.14 * t * Math.sin(b + x * 3)));
      const w = 0.72 * thick * (1.25 - 0.45 * t) * (1 - 0.95 * Math.max(0, row - 2));
      return [px + Math.cos(b) * w, py + Math.sin(b) * w * Math.sin(a), pz - Math.sin(b) * w * Math.cos(a)];
    }, { uvAt: (u, v) => barkAt('bare', u, v * long), color: 0xa9b6be, tintAt: (u, v) => (v > 0.99 ? 1.7 : 0.95 + 0.55 * Math.cos(u * Math.PI * 2 + a)) });
  }
  const ends = new Builder();
  for (const side of [1, -1]) {
    const x = (side * LONG) / 2;
    ends.surface(16, 1, (u, v) => {
      const [px, y, z] = ring(x, side * u * Math.PI * 2);
      return [px + side * 0.004 * v, y + (0.05 * Math.sin(x * 0.9) - y) * v * 0.999, z + (0.06 * Math.sin(x * 0.7 + 1) - z) * v * 0.999];
    }, { uvAt: (u, v) => cut(Math.sin(u * Math.PI * 2) * (1 - v), -Math.cos(u * Math.PI * 2) * (1 - v)), color: side < 0 ? 0xffffff : 0x9a9288 });
  }
  return { bark, ends };
}

/** The sawn tree across the road, the sign that points over the cliff, and what it takes to send the trunk after it. */
export function buildBlockage(area: Area, paints: Paints, grove: Grove, cleared: () => void) {
  const { bark: barkPaint, things: thingsPaint } = paints;
  const trunk = area.group(REST);
  trunk.rotation.set(0, YAW, -0.014, 'YZX');
  const drawn = drawTrunk();
  trunk.add(new Mesh(drawn.bark.build(), barkPaint), new Mesh(drawn.ends.build(), thingsPaint));
  // A soft contact shadow stays on the road as the butt lifts.
  const shade = new Builder();
  shade.surface(16, 6, (u, v) => {
    const x = -5.23 + 6.48 * u;
    const z = TREE - (x - REST[0]) * Math.sin(YAW) + (0.5 - v) * 1.25;
    return [x, groundAt(x, z) + 0.012, z];
  }, { tintAt: (u, v) => 1 - 0.77 * Math.min(1, u * 12, (1 - u) * 12) * Math.sin(Math.PI * v) ** 2 });
  const geometry = shade.build();
  const colors = [];
  for (let i = 0; i < shade.corners; i++) colors.push(0, 0, 0, 1 - shade.colors[i * 3]);
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 4));
  const shadow = new Mesh(geometry, new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, fog: false }));
  area.scene.add(shadow);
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

  // Keep the cut visible from the road.
  for (const z of [TREE - 1, TREE + 1.8]) grove.plant('fern', -5.6, 0, z, 1.2, 0.7, 4, 0xbebd91);
  const litter = new Builder();
  const roll = dice(41);
  for (let i = 0; i < 22; i++) {
    const [x, z, a, long] = [-3.6 + roll() * 4.2, TREE + 0.5 + roll() * 2.1 - (roll() < 0.35 ? 2.8 : 0), roll() * 6.3, 0.25 + roll() * 0.6];
    const [dx, dz] = [Math.cos(a) * long, Math.sin(a) * long];
    litter.pipe([[x, 0.012, z], [x + dx * 0.5, 0.03 + roll() * 0.03, z + dz * 0.5 + 0.03], [x + dx, 0.012, z + dz]], 0.007 + roll() * 0.008, { sides: 4, color: 0xa3978a, uv: (p) => barkAt('bare', p.x * 3, p.z * 2) });
  }
  addStump(area, paints, litter);
  // Cracks follow the broken edge and taper off into the wheel track.
  const cracks = new Builder();
  const [cx, cy, cw, ch] = THINGS.white;
  for (let i = 0; i < 12; i++) {
    const start = TREE + (roll() - 0.5) * 6;
    const length = 0.4 + roll() * 0.9;
    const x = lipAt(start) - 0.05;
    const dir = (roll() - 0.5) * 0.9;
    // Each corner lies somewhat to the side of the line, and the crack is a hair wide at its end.
    const bends = Array.from({ length: 10 }, () => (roll() - 0.5) * 0.12);
    cracks.surface(1, 9, (u, v) => {
      const at = v * 9;
      const k = Math.min(8, Math.floor(at + 1e-6));
      const px = x - length * v;
      const pz = start + dir * v + bends[k] + (bends[k + 1] - bends[k]) * (at - k) + (0.5 - u) * (0.026 * (1 - v) + 0.003);
      return [Math.min(px, lipAt(pz) - 0.02), groundAt(px, pz) + 0.008, pz];
    }, { uvAt: () => [cx + cw / 2, cy + ch / 2], color: 0x17110c });
  }
  area.scene.add(new Mesh(cracks.build(), thingsPaint));
  litter.shade((_, n) => 0.65 + 0.4 * Math.max(0, n.y));
  area.scene.add(new Mesh(litter.build(), barkPaint));

  // A detour sign that points over the cliff. Turned by hand, it swings straight back.
  const at: V3 = [3.78, 0, TREE + 2.94];
  const post = area.group(at, -8);
  post.add(new Mesh(steelPost(1.26).build(), thingsPaint));
  area.block({ box: [0.07, 1.26, 0.07], at: [at[0], 0.63, at[2]] });
  const detour = area.hinge({ name: 'detour', parent: post, at: [0, 1.45, 0], axis: 'y', degrees: 160, returns: true, onOpen: () => area.remark('detour') });
  const [x, y, w, h] = THINGS.detour;
  const board = white().box([0.05, 0.62, 0.012], [0, -0.05, 0], { color: 0x9aa29c });
  board.quad([[-0.4, -0.28, 0.022], [0.4, -0.28, 0.022], [0.4, 0.28, 0.022], [-0.4, 0.28, 0.022]], { uvAt: (u, v) => [x + w * (0.004 + u * 0.992), y + h * (0.996 - v * 0.992)] });
  board.box([0.8, 0.56, 0.008], [0, 0, 0.0165], { color: 0xa9aeac });
  detour.part.add(new Mesh(board.build(), thingsPaint));
  area.block({ parent: detour.part, box: [0.8, 0.56, 0.03], at: [0, 0, 0.012] });

  // The stick that broke off, and a boulder to rest it on.
  const rock = area.prop({ name: 'rock', tag: 'rock', dress: 'boulder', box: BOULDER, at: [2.75, BOULDER[1] / 2 + 0.002, TREE + 2.6], turn: [0, 25, 0], color: 0x8d857a, material: STONE });
  const branch = area.prop({ name: 'branch', tag: 'branch', dress: 'stick', box: [STICK.thick, STICK.thick, STICK.long], at: [-1.1, STICK.thick / 2 + 0.004, TREE + 2.3], turn: [0, 14, 0], color: 0x7a5b3a, material: WOOD, tip: [0, 0, -STICK.long / 2] });
  branch.onGrab = () => area.remark('branch');

  const lever = area.pry({
    name: 'lever_spot', at: [LEVER, 0.33, BEHIND + 0.35], axis: [1, 0, 0], tool: 'branch', degrees: 12,
    onPush: (part) => {
      trunk.position.y = REST[1] + 0.045 * part;
      trunk.rotation.z = -0.014 - 0.065 * part;
      trunk.rotation.x = -0.09 * part;
      shadow.material.opacity = 1 - 0.22 * part;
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
    await area.animate(1.2, (part) => { shadow.material.opacity = 0.78 * (1 - part); });
    shadow.visible = false;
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
  const [x, z] = [-5.55, TREE + 0.65];
  const [tall, radius] = [0.36, 0.4];
  const rim = (a: number, grow = 0): V3 => [x + Math.cos(a) * (radius + grow) * (1 + 0.05 * Math.sin(a * 5)), 0, z - Math.sin(a) * (radius + grow) * (1 + 0.05 * Math.sin(a * 5))];
  wood.surface(16, 3, (u, v) => { const [px, , pz] = rim(u * Math.PI * 2, 0.16 * (1 - v) ** 2); return [px, -0.03 + v * (tall + 0.03), pz]; }, { uvAt: (u, v) => barkAt('oak', u * 2, v * 0.6), color: 0xd8cfc4 });
  const top = new Builder();
  top.surface(16, 1, (u, v) => { const [px, , pz] = rim(u * Math.PI * 2); return [(px - x) * (1 - v * 0.999), 0, (pz - z) * (1 - v * 0.999)]; }, { uvAt: (u, v) => cut(Math.cos(u * 6.2832) * (1 - v), Math.sin(u * 6.2832) * (1 - v)) });
  const [wx, wy, ww, wh] = THINGS.white;
  const roll = dice(621);
  for (let i = 0; i < 350; i++) {
    const a = roll() * Math.PI * 2;
    const r = 0.48 + roll() ** 2 * 0.66;
    const dx = Math.cos(a) * r;
    const dz = Math.sin(a) * r;
    const y = groundAt(x + dx, z + dz) + 0.025 - tall;
    top.quad([[dx, y, dz], [dx + 0.015, y, dz], [dx + 0.032, y + 0.006, dz - 0.033], [dx + 0.018, y, dz - 0.04]],
      { uvAt: () => [wx + ww / 2, wy + wh / 2], color: i % 3 ? 0xe7ba79 : 0xb88854 });
  }
  const face = new Mesh(top.build(), paints.things);
  face.position.set(x, tall, z);
  area.scene.add(face);
  area.surface = 'wood';
  area.block({ cylinder: [radius, tall], at: [x, tall / 2, z] });
  area.surface = 'earth';
  let looked = false;
  area.selectable({
    name: 'stump', object: face, range: 10, label: 'Look at the stump',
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
const SLIDE = 1.85;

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
    const part = Math.min(1, this.time / SLIDE);
    const gone = (far + 1.85) * part ** 2.25;
    const left = far - gone;
    // Pivot on the broken lip. The butt rises as the crown pulls the trunk downhill.
    const tilt = this.tilt - 0.86 * part ** 2.6;
    trunk.rotation.z = tilt;
    trunk.rotation.x += dt * 0.35;
    trunk.position.set(lip - left * Math.cos(tilt), this.from.y - 0.08 * part - left * Math.sin(tilt) + far * Math.sin(this.tilt), TREE - gone * Math.sin(YAW));
    if (part < 1) return;
    this.over = true;
    this.speed.set(2.2, -3.7, 0.5);
    this.turning = -1.18;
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
