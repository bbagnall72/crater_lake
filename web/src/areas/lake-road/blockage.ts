import { Float32BufferAttribute, Mesh, MeshBasicMaterial, Object3D, Vector3 } from 'three';
import type { Area, V3 } from '../../engine/area';
import { Builder } from '../../engine/build';
import { STONE, WOOD, type Prop } from '../../engine/physics';
import { BOULDER, STICK } from '../../objects/roadblock';
import { barkAt } from '../../nature/bark';
import type { Grove } from './forest';
import { FOOT, RIVER_HALF, slopeAt } from './gorge';
import { Splinters } from '../../engine/splinters';
import { CliffFall, Splash } from './cliffFall';
import { onlyPeople } from './ground';
import { BEHIND_STUMP, dice, GORGE_ZONE, groundAt, lipAt, RIVER, riverAt, TREE, TREE_APPROACH } from './layout';
import type { Paints } from './paints';
import { THINGS } from './pictures';
import { steelPost, white } from './signs';

/** The trunk: how long it is, how thick at the sawn end and at the other, and where its middle lies. */
const LONG = 10.9;
const THICK = [0.33, 0.215] as const;
const REST: V3 = [0.5, 0.41, TREE];
/** The sawn end lies nearer to the truck. */
const YAW = 0.06;
/** The middle of the trunk at some place along the road's width. */
const middleAt = (x: number) => TREE - Math.sin(YAW) * (x - REST[0]);
/** Where the branch goes under it: near the sawn end, over a rock, or right at the end, over the stump. */
const BY_ROCK = -3.35;
const BY_STUMP = -4.88;
const STUMP: V3 = [-5.55, 0.36, TREE + 0.65];
/** It lies on the broken edge of the road here, and turns about this. */
const LIP = lipAt(TREE) - 0.1;
const FAR = LIP - REST[0];
const LEAN = -0.014;
/** Something this large seems to fall slowly. */
const GRAVITY = 7.6;

const radiusAt = (x: number) => THICK[1] + (THICK[0] - THICK[1]) * (0.5 - x / LONG);
const FALL_SECTIONS = [-LONG / 2, 0, LONG / 2].map((reach) => ({ reach, radius: radiusAt(reach) }));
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
export function buildBlockage(area: Area, paints: Paints, grove: Grove, cleared: () => void, pastTree = 0) {
  const { bark: barkPaint, things: thingsPaint } = paints;
  const trunk = area.group(REST);
  trunk.name = 'fallen_tree';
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
  const wall = (tall: number, wide: number) => {
    const place = new Object3D();
    place.position.set(REST[0], tall / 2, TREE);
    place.rotation.y = YAW;
    return area.makeSolid(place, { box: [wide, tall, 0.5] });
  };
  area.surface = 'wood';
  const barrier = [wall(0.62, LONG), wall(5, 12)];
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
  addStump(area, paints, litter, pastTree > 0);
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

  // Sticks that broke off, and boulders to rest one of them on: three of each, so that a few may go over the cliff.
  const boulders = ([[2.75, 2.6, 25], [-3.9, 4.2, 70], [3.5, 5.4, 130]] as const).map(([x, z, turn], i) =>
    area.prop({ name: i ? `rock_${i + 1}` : 'rock', tag: 'rock', dress: 'boulder', box: BOULDER, at: [x, groundAt(x, TREE + z) + BOULDER[1] / 2 + 0.014, TREE + z], turn: [0, turn, 0], color: 0x8d857a, material: STONE }));
  const branches = ([[-1.1, 2.3, 14], [1.2, 4.6, 74], [-4.2, 2.9, -38]] as const).map(([x, z, turn], i) =>
    area.prop({ name: i ? `branch_${i + 1}` : 'branch', tag: 'branch', dress: 'stick', box: [STICK.thick, STICK.thick, STICK.long], at: [x, groundAt(x, TREE + z) + STICK.thick / 2 + 0.016, TREE + z], turn: [0, turn, 0], color: 0x7a5b3a, material: WOOD, tip: [0, 0, -STICK.long / 2] }));
  for (const branch of branches) branch.onGrab = () => area.remark('branch');

  /** The sawn end comes up, and the trunk turns about the edge of the road. */
  const lift = (part: number) => {
    lay(trunk, 0, LEAN - 0.036 * part);
    trunk.rotation.x = -0.05 * part;
    shadow.material.opacity = 1 - 0.3 * part;
  };
  let falling = false;
  const levers = [
    area.pry({
      name: 'lever_spot', at: [BY_ROCK, 0.345, middleAt(BY_ROCK) + 0.49], axis: [1, 0, 0], tool: 'branch', degrees: 19, rest: [0, 0.56, 0.83], fulcrum: 0.44, pole: true,
      onPush: lift, onDone: () => void topple(),
    }),
    area.pry({
      name: 'stump_lever', at: [BY_STUMP - 0.313, 0.444, middleAt(BY_STUMP) + 0.144], axis: [0.37, 0, 0.93], tool: 'branch', degrees: 21, rest: [-0.93 * 0.73, 0.683, 0.37 * 0.73], fulcrum: 0.46, pole: true,
      onPush: lift, onDone: () => void topple(),
    }),
  ];
  levers[0].done = true; // nothing to push against until a rock is there
  const pivot = area.socket({
    locked: pastTree > 0,
    name: 'pivot', at: [BY_ROCK, BOULDER[1] / 2, middleAt(BY_ROCK) + 0.49], accepts: 'rock', reach: 0.4,
    onFill: () => {
      pivot.locked = true;
      levers[0].done = falling;
      area.remark('rock_set');
    },
  });
  area.zone({
    name: 'at_trunk', at: [0.6, 1, TREE + 1.2], size: [5.6, 2, 1.6],
    onEnter: () => { if (levers[0].done && !falling && area.game.player.held.some((prop) => prop.tag === 'branch')) area.remark('branch_early'); },
  });
  keepThings(area, [...boulders, ...branches], () => barrier.length > 0);

  if (pastTree) {
    finishLevers();
    clearRoad();
    lift(1);
    new Tumble(area, trunk, pastTree);
  }

  function finishLevers() {
    falling = true;
    for (const lever of levers) lever.done = true;
    for (const branch of branches) area.physics.free(branch);
  }

  function clearRoad() {
    shadow.visible = false;
    for (const collider of barrier.splice(0)) area.physics.removeCollider(collider);
  }

  async function topple() {
    if (falling) return;
    finishLevers();
    area.check('tree');
    const fall = new Tumble(area, trunk);
    await area.animate(3.5, (part) => { shadow.material.opacity = 0.7 * (1 - part); });
    shadow.visible = false;
    await area.until(() => fall.over);
    clearRoad();
    await area.until(() => fall.wet);
    area.sound.play('good');
    await area.wait(1.2);
    cleared();
  }
}

/** The stump it was cut from, with fresh sawdust around it. */
function addStump(area: Area, paints: Paints, wood: Builder, looked: boolean) {
  const [x, tall, z] = STUMP;
  const radius = 0.4;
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

/**
 * Whatever goes over the edge tumbles down the cliff into the river. Nothing can be lost that way: what the player owns goes in
 * the backpack, and in place of what is needed here another one lies behind the truck, once nobody looks there.
 */
function keepThings(area: Area, needed: Prop[], blocked: () => boolean) {
  area.physics.outOfWorld = RIVER - 6;
  const cliff = new CliffFall(area);
  const waiting: Prop[] = [];
  const away = (prop: Prop) => {
    if (prop.item) area.game.sack.stow(prop);
    else if (needed.includes(prop)) waiting.push(prop);
    else area.remove(prop);
  };
  area.onUpdate(() => {
    for (const prop of [...area.physics.props]) {
      if (prop.held || cliff.has(prop) || waiting.includes(prop)) continue;
      const { x, y, z } = prop.mesh.position;
      if (z < GORGE_ZONE[0] && z > GORGE_ZONE[1] && y < -0.7 && x > lipAt(z) - 0.4) cliff.take(prop, () => away(prop));
      // Thrown where the player cannot go while the tree is there.
      else if (blocked() && needed.includes(prop) && prop.body.isSleeping() && (z < TREE - 0.7 || z > TREE_APPROACH + 3 || x < BEHIND_STUMP - 0.4)) { cliff.hide(prop); away(prop); }
    }
    if (!waiting.length || !blocked()) return;
    const { player } = area.game;
    const truck = area.find<{ group: Object3D }>('pickup').group.position;
    const spot = new Vector3([-2.1, 2.4, -2.7, 2.9, -1.7, 2][needed.indexOf(waiting[0])], 0, Math.min(TREE_APPROACH - 1, truck.z + 3.4 + needed.indexOf(waiting[0]) * 0.5));
    const to = spot.clone().sub(player.head());
    if (to.length() < 5 || player.camera.getWorldDirection(new Vector3()).setY(0).normalize().dot(to.setY(0).normalize()) > 0.35) return;
    const prop = waiting.shift()!;
    cliff.show(prop);
    area.physics.moveTo(prop, spot.setY(groundAt(spot.x, spot.z) + 0.16), prop.homeTurn);
  });
}

/** Lays the trunk over the edge: slid along itself by so many metres, and leaning by so much. */
function lay(trunk: Object3D, gone: number, lean: number) {
  const left = FAR - gone;
  trunk.rotation.z = lean;
  trunk.position.set(LIP - left * Math.cos(lean) + FAR * (Math.cos(LEAN) - 1), REST[1] + FAR * Math.sin(LEAN) - left * Math.sin(lean), TREE - gone * Math.sin(YAW));
}

const ease = (from: number, to: number, t: number) => { const s = Math.max(0, Math.min(1, (t - from) / (to - from))); return s * s * (3 - 2 * s); };
/** Seconds: it grinds toward the edge in two pulls, hangs there, begins to tip, and lets go. */
const [FIRST, SECOND, HANGS, TIPS, GOES] = [2.1, 4.6, 5.6, 7.6, 11.4];
/** Metres that it is over the edge when it lets go, and how far it has tipped by then. */
const [OUT, TIPPED] = [2.7, 1.02];

/**
 * The trunk grinds along itself toward the cliff until its middle is over the edge, hangs there, and tips: slowly at first and
 * then faster and faster, with its sawn end high in the air. It falls, bounces down the slope and drifts away in the river.
 * Worked out here and not by the physics, so that it goes the same way every time.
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
  private tilt: number;
  private roll: number;
  private axis = new Vector3();
  private entry = new Vector3();
  private afloat = 0;
  private hush: () => void = () => {};
  private gravel?: Splinters;
  private wood?: Splinters;
  private splash?: Splash;
  private next = 0;
  private events: [number, () => void][] = [];

  constructor(private area: Area, private trunk: Object3D, pastTree = 0) {
    this.tilt = trunk.rotation.z;
    this.roll = trunk.rotation.x;
    if (pastTree) {
      for (let t = 0; t < GOES + pastTree; t += 1 / 90) this.step(1 / 90);
      area.onUpdate((dt) => this.step(dt));
      return;
    }
    this.gravel = new Splinters(area, 0x9a8a78);
    this.wood = new Splinters(area, 0xa3937f);
    this.splash = new Splash(area);
    const { sound } = area;
    const edge = area.group([LIP, 0, TREE]);
    const play = (...[effect, pitch, loud, reach]: [Parameters<typeof sound.play>[0], number, number, number]) => sound.play(effect, edge, pitch, loud, reach);
    this.events = [
      [0, () => { play('creak', 0.4, 1, 7); this.hush = sound.play('log_slide', trunk, 0.7, 0.8, 7); }],
      [0.9, () => play('split', 0.6, 0.6, 7)],
      [FIRST, () => { this.hush(); play('creak', 0.33, 1, 8); }],
      [FIRST + 0.7, () => { this.hush = sound.play('log_slide', trunk, 0.8, 1, 8); this.crumble(4); }],
      [SECOND, () => { this.hush(); play('rocks_fall', 1.3, 0.4, 8); this.crumble(5); }],
      [HANGS - 0.4, () => play('creak', 0.28, 1, 9)],
      [HANGS + 0.7, () => play('creak', 0.36, 1, 9)],
      [TIPS - 0.6, () => { play('split', 0.5, 1, 10); this.crumble(6); }],
      [TIPS + 0.3, () => { play('rocks_fall', 1, 0.7, 12); this.hush = sound.play('log_slide', trunk, 0.6, 1, 10); }],
      [TIPS + 1.2, () => { this.snap(2); play('split', 0.75, 1, 12); this.crumble(6); }],
      [TIPS + 1.9, () => { this.snap(-1); play('split', 0.6, 1, 12); play('creak', 0.25, 1, 10); }],
      [TIPS + 2.5, () => { this.snap(1); play('split', 0.85, 1, 12); this.crumble(8); }],
      [TIPS + 3, () => { play('log_crash', 0.75, 1, 14); this.snap(0); }],
      [GOES - 0.15, () => { this.hush(); play('rocks_fall', 0.85, 1, 16); this.crumble(10); }],
    ];
    area.onUpdate((dt) => { for (let left = Math.min(dt, 0.1); left > 0; left -= 1 / 90) this.step(Math.min(left, 1 / 90)); });
  }

  /** Gravel runs over the edge. */
  private crumble(count: number) { this.gravel?.fly(new Vector3(LIP + 0.1, 0.02, TREE + (Math.random() - 0.5) * 1.6), count, new Vector3(1.1, -0.9, 0), -20); }

  /** A branch breaks off, so far from the middle of the trunk. */
  private snap(x: number) { this.wood?.fly(this.trunk.localToWorld(new Vector3(x, -0.2, 0.2)), 6, new Vector3(0.6, 0.4, 0.8), -20); }

  private step(dt: number) {
    if (!this.trunk.visible) return;
    this.time += dt;
    this.quiet -= dt;
    while (this.next < this.events.length && this.time >= this.events[this.next][0]) this.events[this.next++][1]();
    if (!this.over) this.slide();
    else if (!this.wet) this.fall(dt);
    else this.drift(dt);
  }

  private slide() {
    const { trunk } = this;
    const time = Math.min(this.time, GOES);
    const tipping = Math.max(0, (time - SECOND) / (GOES - SECOND));
    const sliding = Math.max(0, (time - TIPS) / (GOES - TIPS));
    const gone = FAR * 1.02 * (0.42 * ease(0.2, FIRST, time) + 0.58 * ease(FIRST + 0.7, SECOND, time)) + (OUT - FAR) * sliding ** 2.8;
    // It rocks on the edge before it makes up its mind.
    const rocks = 0.014 * Math.sin((time - SECOND) * 2.6) * ease(SECOND, HANGS, time) * (1 - ease(TIPS - 0.6, TIPS + 0.6, time));
    lay(trunk, gone, this.tilt - (TIPPED + this.tilt) * tipping ** 3.4 + rocks);
    trunk.rotation.x = this.roll + 0.5 * sliding ** 2;
    if (time < GOES) return;
    this.over = true;
    // It goes on just as it was moving.
    const slidingSpeed = (OUT - FAR) * 2.8 / (GOES - TIPS);
    this.turning = -(TIPPED + this.tilt) * 3.4 / (GOES - SECOND);
    const left = FAR - gone;
    const lean = trunk.rotation.z;
    this.speed.set(
      slidingSpeed * Math.cos(lean) + left * Math.sin(lean) * this.turning,
      slidingSpeed * Math.sin(lean) - left * Math.cos(lean) * this.turning,
      -slidingSpeed * Math.sin(YAW),
    );
    const remaining = this.time - GOES;
    if (remaining > 0) this.fall(remaining);
  }

  private fall(dt: number) {
    const { trunk, speed } = this;
    speed.y -= GRAVITY * dt;
    trunk.position.addScaledVector(speed, dt);
    trunk.rotation.z += this.turning * dt;
    trunk.rotation.x += dt * 1.1;
    trunk.rotation.y += dt * 0.12;
    const { x, y, z } = trunk.position;
    const axis = this.axis.set(1, 0, 0).applyQuaternion(trunk.quaternion);
    let depth = 0;
    let contact = 0;
    for (const { reach, radius } of FALL_SECTIONS) {
      const ex = x + axis.x * reach;
      const ez = z + axis.z * reach;
      if (ex >= riverAt(ez) - RIVER_HALF) continue;
      const deep = slopeAt(Math.max(ex, lipAt(ez) + FOOT.out), ez) - (y + axis.y * reach - radius);
      if (deep <= depth) continue;
      depth = deep;
      contact = reach;
    }
    if (depth > 0) {
      trunk.position.y += depth;
      if (speed.y < 0) {
        const hard = -speed.y;
        this.bang(hard);
        // A hit sends it downhill, but flexing wood and loose gravel take energy out of each rebound.
        speed.set(Math.min(5.8, speed.x * 0.92 + hard * 0.19 + 0.75), hard * 0.25, speed.z * 0.9);
        this.turning = this.turning * 0.5 - 0.5 + Math.sign(contact) * 0.35;
      }
    }
    for (const { reach, radius } of FALL_SECTIONS) {
      const ex = x + axis.x * reach;
      const ez = z + axis.z * reach;
      if (Math.abs(ex - riverAt(ez)) >= RIVER_HALF || trunk.position.y + axis.y * reach - radius > RIVER) continue;
      this.wet = true;
      if (this.splash) {
        this.area.sound.play('log_splash', trunk, 0.75, 1, 30);
        this.splash.at(this.entry.set(ex, RIVER, ez), 5.5);
      }
      break;
    }
  }

  private bang(hard: number) {
    if (!this.gravel || this.quiet > 0 || hard < 2) return;
    this.quiet = 0.35;
    this.gravel.fly(this.trunk.position, 8, new Vector3(1.5, 1, 0), RIVER);
    this.area.sound.play('log_hit', this.trunk, 0.7 + (hard % 0.25), Math.min(1, hard / 9), 22);
    this.area.sound.play('rocks_fall', this.trunk, 0.9, 0.7, 18);
  }

  /** It comes up, swings round with the stream and floats down it, southward and out of sight, as fast as the water. */
  private drift(dt: number) {
    const { trunk, speed } = this;
    const settle = Math.min(1, dt * 1.4);
    const { z } = trunk.position;
    // Water absorbs the remaining impact speed over the first moments of immersion.
    const impact = Math.max(0, 1 - this.afloat);
    this.afloat += dt;
    speed.y += ((RIVER + 0.05 - trunk.position.y) * 6 - speed.y * (2.4 + impact * 4)) * dt;
    speed.x += ((riverAt(z) - trunk.position.x) * 0.25 - speed.x) * (settle + dt * impact * 2.1);
    speed.z += (2.1 - speed.z) * settle;
    trunk.position.addScaledVector(speed, dt);
    const flat = Math.round(trunk.rotation.z / Math.PI) * Math.PI;
    this.turning += ((flat - trunk.rotation.z) * 1.4 - this.turning) * Math.min(1, dt * 5);
    trunk.rotation.z += this.turning * dt;
    const bend = riverAt(z + 1) - riverAt(z - 1); // two metres of river
    trunk.rotation.y += (0.12 * impact + (Math.atan2(2, -bend) - trunk.rotation.y) * 0.56 * (1 - impact)) * dt;
    trunk.rotation.x += dt * (0.15 + 0.95 * impact);
    if (z > 104) trunk.visible = false;
  }
}
