import { InstancedMesh, Matrix4, Mesh, Quaternion, Euler, Vector3, Group } from 'three';
import type { Area, V3 } from '../../engine/area';
import { draw, grain, objectPaint, PLAIN } from '../../objects/sheet';
import type { Prop } from '../../engine/physics';
import type { Effect } from '../../engine/sound';
import { blow, Swing, type Strength, type Wind } from '../../nature/wind';

const TUBES = 6;
const RING = 0.054;
/** From the hook down: the disc that holds the tubes, the ball that strikes them, and the sail that the wind catches. */
const [DISC, BALL, SAIL] = [-0.16, -0.36, -0.68];
/** The part of it that can be hit, from the hook down. */
const [TOP, FOOT] = [-0.13, -0.64];
/** Metres from its middle at which a hand, a head and the surface of a thing touch it, and the speed that takes. */
const NEAR = { hand: 0.13, head: 0.2, thing: 0.075 };
const FAST = 0.25;
/** Metres a second from which it goes wild. For a head it takes hardly anything. */
const WILD = { hand: 1.3, head: 0.35, thing: 1.3 };
/** Seconds before the same thing sets it ringing again. */
const PAUSE = 0.55;
const SOUNDS: Record<Strength | 'wild', Effect[]> = {
  low: ['chime_low_1', 'chime_low_2', 'chime_low_3'],
  medium: ['chime_medium_1', 'chime_medium_2', 'chime_medium_3'],
  high: ['chime_high_1', 'chime_high_2'],
  wild: ['chime_wild_1', 'chime_wild_2'],
};
const LOUD = { low: 0.3, medium: 0.5, high: 0.7, wild: 1 };
const WOOD = 0x6b4527;

/** A wind chime under the porch: six tubes round a wooden ball. It swings in the wind and sounds as strong as the gust. A hand, a head or anything loose that runs into it sets it going. */
export function addChime(area: Area, at: V3) {
  const paint = objectPaint();
  const hook = area.group(at);
  const top = draw();
  top.pipe([[0, 0.03, 0], [0.012, 0.018, 0], [0.008, 0.002, 0], [0, 0, 0]], 0.0022, { sides: 5, color: 0x4a4744, uv: PLAIN });
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; top.pipe([[0, 0, 0], [Math.cos(a) * 0.05, DISC, Math.sin(a) * 0.05]], 0.0009, { sides: 4, color: 0xb9a78a, uv: PLAIN }); }
  top.rod(0.066, 0.013, [0, DISC, 0], { sides: 20, color: WOOD, uv: grain('x') });
  const frame = new Group();
  frame.add(new Mesh(top.shade((_, n) => 0.75 + 0.25 * n.y).build(), paint));
  hook.add(frame);

  // One tube of one metre, hanging from 0; each gets its own length. The strings are part of it.
  const tube = draw().rod(0.0112, 1, [0, -0.5, 0], { sides: 10, color: 0xa9adb0, uv: PLAIN, gloss: 0.7 }).rod(0.0115, 0.02, [0, -0.06, 0], { sides: 9, color: 0x7a6a45, uv: PLAIN, gloss: 0.4 });
  const tubes = new InstancedMesh(tube.build(), paint, TUBES);
  tubes.frustumCulled = false;
  frame.add(tubes);
  const strings = draw();
  const hung = [...Array(TUBES)].map((_, i) => {
    const a = (i / TUBES) * Math.PI * 2 + 0.3;
    const from = new Vector3(Math.cos(a) * RING, DISC - 0.035, Math.sin(a) * RING);
    strings.pipe([[from.x, DISC, from.z], from.toArray()], 0.0011, { sides: 4, color: 0xb9a78a, uv: PLAIN });
    return { from, long: 0.23 + i * 0.026, swing: new Swing(8 - i * 0.35, 1.1, 0.95) };
  });
  frame.add(new Mesh(strings.build(), paint));

  const striker = draw();
  striker.pipe([[0, 0, 0], [0, (SAIL - DISC) / 2, 0], [0, SAIL - DISC + 0.05, 0]], 0.0011, { sides: 4, color: 0xb9a78a, uv: PLAIN });
  striker.lathe([[0, -0.011], [0.024, -0.009], [0.028, 0], [0.024, 0.009], [0, 0.011]], [0, BALL - DISC, 0], { sides: 16, color: WOOD, uv: grain('x') });
  striker.box([0.052, 0.1, 0.005], [0, SAIL - DISC, 0], { color: 0x86603a, uv: grain('y') });
  const beater = new Group();
  beater.position.y = DISC;
  beater.add(new Mesh(striker.build(), paint));
  frame.add(beater);

  const wind = area.find<Wind>('wind');
  const whole = new Swing(4.2, 0.9, 0.85);
  const ball = new Swing(5.2, 0.7, 0.9);
  /** Only its first half is used: how far the whole thing is wrung round its hook. */
  const twist = new Swing(3.1, 0.6, 2.2);
  const place = new Matrix4();
  const lean = new Quaternion();
  const { player } = area.game;
  const last = new Map<object, Vector3>();
  const rang = new Map<object, number>();
  const played: Partial<Record<Strength | 'wild', Effect>> = {};
  const state = { whole, ball, twist, wild: 0 };
  let stop = () => {};

  const ring = (kind: Strength | 'wild', loud = LOUD[kind]) => {
    const others = SOUNDS[kind].filter((s) => s !== played[kind]); // never the same one twice in a row
    const sound = others[Math.floor(Math.random() * others.length)];
    played[kind] = sound;
    return area.sound.play(sound, beater, 0.97 + Math.random() * 0.06, loud);
  };
  /** Something runs into it at this speed. */
  const strike = (what: object, kind: keyof typeof NEAR, speed: Vector3) => {
    const pace = speed.length();
    if (pace < FAST || area.time < (rang.get(what) ?? -1) + PAUSE) return false;
    rang.set(what, area.time);
    const wild = pace > WILD[kind];
    const hard = Math.min(1, pace / 2.5);
    const [east, south] = [speed.x / pace, speed.z / pace];
    const push = wild ? 3 + 2.5 * hard : 0.6 + 1.6 * hard;
    whole.push(east * push * 0.75, south * push * 0.75);
    ball.push(east * push, south * push);
    twist.push((Math.random() < 0.5 ? -1 : 1) * push * 1.4, 0);
    if (!wild) { ring(hard > 0.35 ? 'medium' : 'low', 0.35 + hard); return true; }
    // Every tube flies its own way.
    for (const { swing } of hung) swing.push(east * 4 + (Math.random() - 0.5) * 11, south * 4 + (Math.random() - 0.5) * 11);
    stop();
    stop = ring('wild');
    const turn = ++state.wild;
    // It rings on, softer and softer, until it hangs still.
    void area.wait(2.4).then(() => { if (state.wild === turn) ring('high', 0.6); });
    void area.wait(5).then(() => { if (state.wild === turn) ring('medium', 0.35); });
    return true;
  };
  const middle = new Vector3();
  const spot = new Vector3();
  const near = (point: Vector3, reach: number) => point.y > at[1] + FOOT - reach * 0.6 && point.y < at[1] + TOP + reach * 0.6 && Math.hypot(point.x - middle.x, point.z - middle.z) < reach;
  /** A head or a hand: a point that is followed from one frame to the next. */
  const follow = (who: object, kind: 'hand' | 'head', now: Vector3, dt: number) => {
    const speed = now.clone().sub(last.get(who) ?? now).divideScalar(Math.max(dt, 1e-3));
    last.set(who, now);
    // Faster than this is not a movement but a jump to another place.
    if (speed.length() < 12 && near(now, NEAR[kind])) strike(who, kind, speed);
  };
  const touch = (prop: Prop) => {
    if (prop.stuck || prop.mesh.position.distanceToSquared(middle) > 1.4) return;
    for (const collider of [prop.collider, prop.head]) {
      if (!collider) continue;
      // The place on the thing that is closest to the line down the middle of the chime.
      spot.copy(prop.mesh.position);
      for (let i = 0; i < 2; i++) {
        spot.set(middle.x, Math.max(at[1] + FOOT, Math.min(at[1] + TOP, spot.y)), middle.z);
        spot.copy(collider.projectPoint(spot, true)!.point as Vector3);
      }
      if (!near(spot, NEAR.thing)) continue;
      const { body } = prop;
      const speed = new Vector3().copy(body.angvel() as Vector3).cross(spot.sub(body.translation() as Vector3)).add(body.linvel() as Vector3);
      if (strike(prop, 'thing', speed) && !prop.held) body.setLinvel(new Vector3().copy(body.linvel() as Vector3).multiplyScalar(0.7), true);
      return;
    }
  };
  wind.onGust((strength) => {
    if (area.time < (rang.get(wind) ?? -9) + 4) return;
    rang.set(wind, area.time);
    ring(strength);
    if (strength === 'high') void area.wait(3.4).then(() => ring('medium'));
  });

  area.register('wind_chime', state);
  area.onUpdate((dt) => {
    middle.set(at[0] + 0.35 * whole.east, 0, at[2] + 0.35 * whole.south);
    blow(wind, area.time, whole, dt, 1.1, 1);
    blow(wind, area.time, ball, dt, 3.4, 4);
    blow(wind, area.time, twist, dt, 0.8, 7);
    for (const { hold } of player.hands) follow(hold, 'hand', hold.getWorldPosition(new Vector3()), dt);
    follow(player, 'head', player.head(), dt);
    middle.y = at[1] - 0.38;
    for (const prop of area.physics.props) touch(prop);
    for (const swing of [whole, ball, twist]) swing.update(dt);
    frame.rotation.set(-whole.south, twist.east, whole.east, 'YXZ');
    beater.rotation.set(-ball.south, 0, ball.east);
    // The ball touches the tubes on the side it swings to, and they swing on by themselves.
    const [bx, bz] = [ball.east * (DISC - BALL), ball.south * (DISC - BALL)];
    hung.forEach(({ from, long, swing }, i) => {
      const reach = (bx * from.x + bz * from.z) / RING;
      if (reach > 0.015) swing.push((from.x / RING) * ball.pace * 0.25, (from.z / RING) * ball.pace * 0.25);
      blow(wind, area.time, swing, dt, 0.7, i);
      swing.update(dt);
      place.compose(from, lean.setFromEuler(new Euler(-swing.south, 0, swing.east)), new Vector3(1, long, 1));
      tubes.setMatrixAt(i, place);
    });
    tubes.instanceMatrix.needsUpdate = true;
  });
}
