import { CanvasTexture, Float32BufferAttribute, Mesh, MeshBasicMaterial, MeshLambertMaterial, Quaternion, SRGBColorSpace, Vector3, type BufferGeometry, type Object3D } from 'three';
import type { Area, V3 } from '../engine/area';
import { Builder } from '../engine/build';
import { mirror } from '../engine/mirror';
import type { Daylight } from '../engine/paint';
import { plain } from '../objects/truckInside';

/** The middle of the glass, and how far it turns toward the driver, so that the back window is seen in it. */
const AT: V3 = [0, 1.555, -0.79];
const [YAW, PITCH] = [-27, 5];
const [WIDE, HIGH] = [0.125, 0.034];
/** Where the cords of the dice are tied: to the arm, above and in front of the glass. */
const KNOT: V3 = [0, 1.605, -0.822];

const soft = (n: number) => Math.sign(n) * Math.abs(n) ** 0.45;
const outline = (u: number, part: number): [number, number] => {
  const a = u * Math.PI * 2;
  const [x, y] = [soft(Math.cos(a)), soft(Math.sin(a))];
  return [x * WIDE * part, y * HIGH * part * (1 + 0.12 * (1 - x * x))];
};

/** The housing and the arm that holds it to the windscreen. */
export function mirrorHousing(b: Builder) {
  const shell = new Builder(plain);
  const black = { color: 0x232427, gloss: 0.3 };
  shell.surface(28, 5, (u, v) => { const a = (v * Math.PI) / 2; const [x, y] = outline(1 - u, 1.06 * Math.cos(a) ** 0.45); return [x, y, 0.004 - 0.03 * Math.sin(a)]; }, black);
  shell.surface(28, 1, (u, v) => { const [x, y] = outline(u, 1.06 - 0.06 * v); return [x, y, 0.004 + 0.002 * v]; }, { color: 0x121315 });
  shell.box([0.03, 0.012, 0.008], [0, -HIGH - 0.006, -0.006], black);
  b.join(shell, AT, [PITCH, YAW, 0]);
  b.ball(0.014, [AT[0], AT[1] + 0.004, AT[2] - 0.034], { ...black, sides: 10, uv: plain });
  b.pipe([[0, AT[1] + 0.004, AT[2] - 0.034], [0, 1.592, -0.822], [0, 1.625, -0.812]], 0.0075, { sides: 8, color: 0x232427, uv: plain });
  b.box([0.034, 0.05, 0.008], [0, 1.62, -0.815], { color: 0x1a1b1d, turn: [-32, 0, 0], uv: plain });
}

function drawGlass() {
  const flat = new Builder().surface(28, 3, (u, v) => { const [x, y] = outline(u, 1 - v); return [x, y, 0.005]; });
  const turned = new Builder().join(flat, undefined, [PITCH, YAW, 0]);
  // `mirror` turns the slopes itself. They look up a little, so that the horizon is in the glass.
  turned.normals = turned.normals.map((_, i) => [0, 0.02, 1][i % 3]);
  return turned.build();
}

/** Half the size of a die, metres of fur, and how many layers the fur is made of. */
const [HALF, FUR, LAYERS] = [0.027, 0.0075, 7];
/** Points on the six sides: +x and -x, +y and -y, +z and -z. Opposite sides make seven. */
const SIDES = [3, 4, 1, 6, 2, 5];
const PIPS: Record<number, [number, number][]> = {
  1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
  5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
};
const CELL = 128;

/** Six sides in two rows of three, with the hairs in the fourth channel: how high the fur stands at each point. */
function drawFur() {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [CELL * 3, CELL * 2];
  const g = canvas.getContext('2d')!;
  const picture = g.createImageData(canvas.width, canvas.height);
  let seed = 7;
  const roll = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
  // One value for each hair, which is about two points wide.
  const hairs = Array.from({ length: (CELL * 3 * CELL * 2) / 4 }, roll);
  for (let y = 0; y < canvas.height; y++) for (let x = 0; x < canvas.width; x++) {
    const i = (y * canvas.width + x) * 4;
    const hair = hairs[Math.floor(y / 2) * ((CELL * 3) / 2) + Math.floor(x / 2)];
    const side = Math.floor(x / CELL) + 3 * Math.floor(y / CELL);
    const [u, v] = [((x % CELL) / CELL) * 2 - 1, ((y % CELL) / CELL) * 2 - 1];
    const black = PIPS[SIDES[side]].some(([px, py]) => Math.hypot(u - px * 0.48, v - py * 0.48) < 0.17 + 0.05 * hair);
    // A bit worn: the white has gone grey in places.
    const worn = 0.9 + 0.1 * Math.sin(u * 3 + side) * Math.sin(v * 4 + side * 2);
    const light = (black ? 22 + 26 * hair : 205 + 45 * hair) * worn;
    picture.data.set([light, light * 0.985, light * 0.94, 90 + 165 * hair], i);
  }
  g.putImageData(picture, 0, 0);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.flipY = false;
  texture.anisotropy = 4;
  return texture;
}

/** A die on its cord. The knot is at 0 and the die hangs straight down. */
function drawDie(cord: number, turn: number): BufferGeometry {
  const die = new Builder();
  const covers: number[] = [];
  for (let layer = 0; layer <= LAYERS; layer++) {
    const height = layer / LAYERS;
    const half = HALF + FUR * height;
    for (let side = 0; side < 6; side++) {
      const way = side % 2 ? -1 : 1;
      const axis = Math.floor(side / 2);
      const from = die.corners;
      die.surface(4, 4, (u, v) => {
        const [a, c] = [u * 2 - 1, v * 2 - 1];
        const cube = [[way, c, -way * a], [a, way, -way * c], [way * a, c, way]][axis];
        // Between a cube and a ball, so that its corners are round.
        const long = Math.hypot(...cube);
        return cube.map((n) => n * half * 0.62 + (n / long) * half * 0.48) as V3;
      }, {
        uvAt: (u, v) => [((side % 3) + 0.03 + 0.94 * u) / 3, (Math.floor(side / 3) + 0.97 - 0.94 * v) / 2],
        // Darker near the skin, and on the side that looks down.
        tintAt: () => 0.62 + 0.38 * height,
      });
      for (let i = from; i < die.corners; i++) covers.push(layer ? 1.15 - 0.72 * height : 9);
    }
  }
  for (let i = 0; i < die.corners; i++) {
    const shade = 0.8 + 0.25 * die.normals[i * 3 + 1];
    for (let k = 0; k < 3; k++) die.colors[i * 3 + k] *= shade;
  }
  const whole = new Builder().join(die, [0, -cord - HALF, 0], [0, turn, 0]);
  whole.pipe([[0, 0, 0], [0, -cord / 2, 0], [0, -cord - 0.004, 0]], 0.0013, { sides: 5, color: 0xd8d2c4, uv: () => [0.05, 0.05] });
  while (covers.length < whole.corners) covers.push(9);
  const geometry = whole.build();
  const colors = [];
  for (let i = 0; i < whole.corners; i++) colors.push(...whole.colors.slice(i * 3, i * 3 + 3), covers[i]);
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 4));
  return geometry;
}

let fur: CanvasTexture | undefined;

/** Seconds of one step, how fast the swing dies down, and metres in one frame that are a jump and not a movement. */
const [STEP, CALM, JUMP] = [1 / 180, 1.1, 1.2];
const GRAVITY = 9.8;
/** The most that the truck can throw them about. */
const HARDEST = 9;
/** A hand is a ball this large. */
const HAND = 0.055;
const ROUND = HALF * 1.1;

interface Die { mesh: Mesh; long: number; at: Vector3; speed: Vector3; twist: number; spin: number; knot: Vector3 }

/** The mirror in the middle of the windscreen, and two fuzzy dice that swing from it as the truck moves. */
export function rearMirror(area: Area, truck: Object3D, daylight?: Daylight) {
  const glass = mirror(area, drawGlass(), (YAW * Math.PI) / 180);
  glass.name = 'rear_mirror';
  glass.position.set(...AT);
  truck.add(glass);

  fur ??= drawFur();
  const look = { map: fur, alphaTest: 0.5, vertexColors: true };
  const paint = daylight ? daylight.follow(new MeshBasicMaterial(look)) : new MeshLambertMaterial(look);
  const dice: Die[] = ([[0.1, 28, -0.012], [0.155, -24, 0.014]] as const).map(([cord, turn, x]) => {
    const mesh = new Mesh(drawDie(cord, turn), paint);
    const knot = new Vector3(KNOT[0] + x, KNOT[1] - 0.006, KNOT[2]);
    mesh.position.copy(knot);
    truck.add(mesh);
    const long = cord + HALF;
    return { mesh, long, at: new Vector3(0, -long, 0), speed: new Vector3(), twist: 0, spin: 0, knot };
  });
  const state = { swing: 0 };
  area.register('fuzzy_dice', state);

  const [last, velocity, push, pull, hand, gap] = Array.from({ length: 6 }, () => new Vector3());
  const [turned, down] = [new Quaternion(), new Vector3(0, -1, 0)];
  const middle = new Vector3(...KNOT);
  let known = false;
  let travelled = 0;
  area.onUpdate((dt) => {
    if (dt <= 0) return;
    const here = truck.localToWorld(middle.clone());
    const size = truck.getWorldScale(gap).x;
    truck.getWorldQuaternion(turned).invert();
    // What the truck does to them: the change of its speed, felt the other way.
    const moved = here.clone().sub(last);
    last.copy(here);
    if (!known || moved.length() > JUMP) { known = true; velocity.set(0, 0, 0); push.set(0, 0, 0); return; }
    const now = moved.divideScalar(dt);
    const change = now.clone().sub(velocity).divideScalar(dt).clampLength(0, HARDEST);
    velocity.copy(now);
    push.lerp(change, 1 - Math.exp(-dt * 14));
    // The road is not smooth. Metres on the road decide where the bumps are, so they stop with the truck.
    const speed = now.length();
    travelled += speed * dt;
    const rough = Math.min(1, speed / 4);
    pull.set(
      rough * (1.1 * Math.sin(travelled * 1.7) + 0.7 * Math.sin(travelled * 4.3 + 1)),
      rough * 1.4 * Math.sin(travelled * 5.9),
      rough * (0.8 * Math.sin(travelled * 2.3 + 2) + 0.5 * Math.sin(travelled * 5.1)),
    ).applyQuaternion(turned);
    const force = push.clone().negate().add(gap.set(0, -GRAVITY, 0)).applyQuaternion(turned).add(pull).divideScalar(size);

    const hands = area.game.player.hands.map(({ hold }) => truck.worldToLocal(hold.getWorldPosition(new Vector3())));
    for (let left = Math.min(dt, 0.1); left > 1e-6; left -= STEP) {
      const h = Math.min(STEP, left);
      for (const die of dice) {
        const before = die.at.clone();
        die.speed.addScaledVector(force, h).multiplyScalar(Math.exp(-CALM * h));
        die.at.addScaledVector(die.speed, h);
        for (const place of hands) {
          hand.copy(place).sub(die.knot);
          gap.copy(die.at).sub(hand);
          const near = HAND + ROUND - gap.length();
          if (near > 0) { die.at.addScaledVector(gap.normalize(), near); die.spin += near * 40 * Math.sign(gap.x || 1); }
        }
        hold(die);
        die.speed.copy(die.at).sub(before).divideScalar(h).clampLength(0, 3);
        // The cord twists as it swings, and turns back.
        die.spin += (-die.twist * 5 - die.spin * 0.9 + (die.speed.x - die.speed.z) * 1.6) * h;
        die.twist += die.spin * h;
      }
      // They bump into each other, softly.
      const [a, b] = dice;
      gap.copy(b.at).add(b.knot).sub(a.at).sub(a.knot);
      const deep = ROUND * 2 - gap.length();
      if (deep > 0) {
        gap.normalize();
        for (const [die, way] of [[a, -1], [b, 1]] as const) {
          die.at.addScaledVector(gap, (way * deep) / 2);
          hold(die);
          die.speed.addScaledVector(gap, Math.max(0, -way * die.speed.dot(gap)) * way * 1.3);
        }
      }
    }
    state.swing = 0;
    for (const { mesh, at, twist, long } of dice) {
      mesh.quaternion.setFromUnitVectors(down, gap.copy(at).normalize());
      mesh.rotateY(twist);
      state.swing = Math.max(state.swing, Math.acos(Math.min(1, -at.y / long)));
    }
  });

  /** The cord keeps its length, and the die stays under the knot, off the windscreen. */
  function hold(die: Die) {
    const { at, long } = die;
    at.setLength(long);
    const aside = Math.hypot(at.x, at.z);
    if (aside < long * 0.8 && at.y < 0) return;
    at.x *= (long * 0.8) / aside;
    at.z *= (long * 0.8) / aside;
    at.y = -long * 0.6;
  }
}
