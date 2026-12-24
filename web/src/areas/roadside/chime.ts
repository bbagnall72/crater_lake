import { InstancedMesh, Matrix4, Mesh, Quaternion, Euler, Vector3, Group } from 'three';
import type { Area, V3 } from '../../engine/area';
import { draw, grain, objectPaint, PLAIN } from '../../objects/sheet';
import { blow, gust, Swing } from './wind';

const TUBES = 6;
const RING = 0.054;
/** From the hook down: the disc that holds the tubes, the ball that strikes them, and the sail that the wind catches. */
const [DISC, BALL, SAIL] = [-0.16, -0.36, -0.68];
/** Metres round it in which a hand sets it going, and the speed that takes. */
const [NEAR, FAST] = [0.17, 0.25];
/** Seconds between two rings: a gust that lasts is heard once. */
const PAUSE = 9.6;
const WOOD = 0x6b4527;

/** A wind chime under the porch: six tubes round a wooden ball. It swings in the wind, sounds from where it hangs, and can be pushed. */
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
    return { from, long: 0.23 + i * 0.026, swing: new Swing(8 - i * 0.35, 1.1) };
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

  const whole = new Swing(4.2, 0.9);
  const ball = new Swing(5.2, 0.7);
  const place = new Matrix4();
  const lean = new Quaternion();
  const middle = new Vector3(...at).setY(at[1] - 0.34);
  const hands = new Map<object, Vector3>();
  let next = 4;
  const ring = (loud: number) => {
    next = area.time + PAUSE;
    area.sound.play('chime', beater, 0.97 + Math.random() * 0.06, loud);
  };
  area.register('wind_chime', { whole, ball });
  area.onUpdate((dt) => {
    blow(area, whole, dt, 1.1, 1);
    blow(area, ball, dt, 3.4, 4);
    for (const { hold } of area.game.player.hands) {
      const now = hold.getWorldPosition(new Vector3());
      const speed = now.clone().sub(hands.get(hold) ?? now).divideScalar(Math.max(dt, 1e-3));
      hands.set(hold, now);
      if (Math.hypot(now.x - middle.x, now.z - middle.z) > NEAR || Math.abs(now.y - middle.y) > 0.42 || speed.length() < FAST) continue;
      const hard = Math.min(1, speed.length() / 1.5);
      ball.push(Math.sign(speed.x) * hard * 0.9, Math.sign(speed.z) * hard * 0.9);
      whole.push(Math.sign(speed.x) * hard * 0.3, Math.sign(speed.z) * hard * 0.3);
      if (area.time > next - PAUSE * 0.7) ring(0.45 + 0.4 * hard);
    }
    whole.update(dt);
    ball.update(dt);
    frame.rotation.set(-whole.south, 0, whole.east);
    beater.rotation.set(-ball.south, 0, ball.east);
    // The ball touches the tubes on the side it swings to, and they swing on by themselves.
    const [bx, bz] = [ball.east * (DISC - BALL), ball.south * (DISC - BALL)];
    hung.forEach(({ from, long, swing }, i) => {
      const reach = (bx * from.x + bz * from.z) / RING;
      if (reach > 0.015) swing.push((from.x / RING) * ball.pace * 0.25, (from.z / RING) * ball.pace * 0.25);
      blow(area, swing, dt, 0.7, i);
      swing.update(dt);
      place.compose(from, lean.setFromEuler(new Euler(-swing.south, 0, swing.east)), new Vector3(1, long, 1));
      tubes.setMatrixAt(i, place);
    });
    tubes.instanceMatrix.needsUpdate = true;
    if (area.time > next && gust(area.time) > 0.45) ring(0.35 + 0.5 * gust(area.time));
  });
}
