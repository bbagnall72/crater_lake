import { ExtrudeGeometry, Group, Mesh, Shape } from 'three';
import type { Area, V3 } from '../../engine/area';
import { Builder } from '../../engine/build';
import type { Daylight } from '../../engine/paint';
import { SHEET } from '../../truck';
import { onSheet, PLAIN } from '../../truckLook';
import { LAYOUT } from './layout';
import type { Wind } from '../../nature/wind';

const { house } = LAYOUT;
/** On the ridge, at the end toward the road. */
const AT: V3 = [house.x - house.width / 2 + 0.95, house.ridge + 0.09, house.z];
const BLACK = 0x17181a;
/** Radians that the arrow points to when it is calm: into the wind, which comes from the west and a little from the north. */
const INTO_WIND = Math.PI - 0.35;
/** How high the letters and the arrow are above the ridge. */
const [LETTERS, ARROW] = [0.5, 0.78];
const IRON = { color: BLACK, gloss: 0.32 };

/** An old iron weather vane: a rooster on an arrow over the four letters. It mostly points into the wind, and swings about when it gusts. */
export function addVane(area: Area, wind: Wind, daylight: Daylight) {
  const paint = daylight.paint({ map: SHEET, gloss: true });
  const vane = area.group(AT);
  const base = new Builder(onSheet(PLAIN));
  base.lathe([[0.085, -0.06], [0.07, 0.03], [0.03, 0.07], [0.02, 0.1]], [0, 0, 0], { sides: 12, ...IRON }).rod(0.014, ARROW, [0, ARROW / 2, 0], { sides: 8, ...IRON });
  for (const y of [0.2, LETTERS, ARROW - 0.1]) base.ball(0.034, [0, y, 0], { sides: 12, ...IRON });
  // The cross with its letters, and curls in the corners.
  const arm = 0.36;
  base.rod(0.009, arm * 2, [0, LETTERS, 0], { turn: [0, 0, 90], sides: 6, ...IRON }).rod(0.009, arm * 2, [0, LETTERS, 0], { turn: [90, 0, 0], sides: 6, ...IRON });
  for (const [i, strokes] of Object.values(STROKES).entries()) {
    const letter = new Builder(onSheet(PLAIN));
    for (const line of strokes) letter.pipe(line.map(([x, y]): V3 => [x * 0.1, y * 0.15, 0]), 0.011, { sides: 5, ...IRON });
    // North is -z, and the letters stand crosswise at the ends of the arms, so that each is read from its own side.
    const a = (i * Math.PI) / 2;
    base.join(letter, [Math.sin(a) * (arm + 0.02), LETTERS + 0.02, -Math.cos(a) * (arm + 0.02)], [0, 180 - i * 90, 0]);
  }
  for (let i = 0; i < 4; i++) {
    const a = ((i + 0.5) * Math.PI) / 2;
    const curl = Array.from({ length: 9 }, (_, k): V3 => { const t = (k / 8) * Math.PI * 1.5; const r = 0.05 * (1 - k / 14); return [Math.cos(a) * (0.03 + Math.sin(t) * r + 0.06), LETTERS - 0.09 + Math.cos(t) * r, Math.sin(a) * (0.03 + Math.sin(t) * r + 0.06)]; });
    base.pipe(curl, 0.006, { sides: 4, ...IRON });
  }
  vane.add(new Mesh(base.build(), paint));

  // The arrow points along x.
  const top = new Group();
  top.position.y = ARROW;
  vane.add(top);
  const flat = (shape: Shape, scale: number, lift: number, shift = 0) => new ExtrudeGeometry(shape, { depth: 0.012, bevelEnabled: false, curveSegments: 4 }).translate(0, 0, -0.006).scale(scale, scale, 1).translate(shift, lift, 0);
  const look = new Builder(onSheet(PLAIN));
  look.rod(0.011, 0.86, [0, 0, 0], { turn: [0, 0, 90], sides: 6, ...IRON });
  look.add(flat(outline([[0.62, 0], [0.42, 0.085], [0.455, 0], [0.42, -0.085]]), 1, 0), IRON);
  look.add(flat(outline([[-0.36, 0], [-0.44, 0.1], [-0.6, 0.1], [-0.52, 0], [-0.6, -0.1], [-0.44, -0.1]]), 1, 0), IRON);
  look.add(flat(rooster(), 0.42, 0.005, -0.02), IRON).rod(0.02, 0.06, [0, 0, 0], { sides: 8, ...IRON });
  top.add(new Mesh(look.build(), paint));

  let [turn, speed] = [INTO_WIND, 0];
  const state = { get turn() { return turn; }, rest: INTO_WIND };
  area.register('vane', state);
  area.onUpdate((dt) => {
    const step = Math.min(dt, 0.05);
    const { time } = area;
    // The wind never comes from quite the same side. The harder it blows, the more the vane is thrown about.
    const side = INTO_WIND + 0.16 * Math.sin(time * 0.13) + wind.force * (0.3 * Math.sin(time * 0.9) + 0.22 * Math.sin(time * 2.1 + 1));
    speed += ((side - turn) * (1.5 + 7 * wind.force) - speed * 1.1) * step;
    turn += speed * step;
    top.rotation.y = turn;
  });
}

/** Lines of the letters, from -0.5 to 0.5 wide and 0 to 1 high: north, east, south and west. */
const STROKES: Record<'N' | 'E' | 'S' | 'W', [number, number][][]> = {
  N: [[[-0.4, 0], [-0.4, 1]], [[-0.4, 1], [0.4, 0]], [[0.4, 0], [0.4, 1]]],
  E: [[[-0.35, 0], [-0.35, 1]], [[-0.35, 0], [0.35, 0]], [[-0.35, 0.5], [0.22, 0.5]], [[-0.35, 1], [0.35, 1]]],
  S: [[[-0.38, 0.12], [-0.15, 0], [0.2, 0.02], [0.38, 0.24], [0.2, 0.46], [-0.2, 0.56], [-0.36, 0.76], [-0.18, 0.98], [0.15, 1], [0.36, 0.88]]],
  W: [[[-0.5, 1], [-0.25, 0]], [[-0.25, 0], [0, 0.75]], [[0, 0.75], [0.25, 0]], [[0.25, 0], [0.5, 1]]],
};

function outline(points: [number, number][]) {
  const shape = new Shape();
  shape.moveTo(...points[0]);
  for (const point of points.slice(1)) shape.lineTo(...point);
  shape.closePath();
  return shape;
}

/** A rooster from the side, one unit high, looking along x. */
function rooster() {
  const s = new Shape();
  s.moveTo(-0.02, 0);
  s.lineTo(0.12, 0).lineTo(0.05, 0.05).lineTo(0.06, 0.2); // foot and leg
  s.quadraticCurveTo(0.28, 0.26, 0.31, 0.48); // breast
  s.quadraticCurveTo(0.32, 0.6, 0.35, 0.66);
  s.quadraticCurveTo(0.41, 0.6, 0.41, 0.68).lineTo(0.4, 0.74); // wattle
  s.lineTo(0.5, 0.755).lineTo(0.4, 0.81); // beak
  s.lineTo(0.42, 0.93).lineTo(0.355, 0.875).lineTo(0.33, 1).lineTo(0.28, 0.885).lineTo(0.215, 0.955).lineTo(0.205, 0.84); // comb
  s.quadraticCurveTo(0.17, 0.62, 0.02, 0.53); // neck
  s.quadraticCurveTo(-0.12, 0.47, -0.2, 0.62); // back
  s.quadraticCurveTo(-0.26, 0.88, -0.5, 0.93); // the long feathers of the tail
  s.quadraticCurveTo(-0.44, 0.88, -0.42, 0.82).quadraticCurveTo(-0.54, 0.83, -0.62, 0.74);
  s.quadraticCurveTo(-0.5, 0.74, -0.46, 0.68).quadraticCurveTo(-0.58, 0.64, -0.62, 0.52);
  s.quadraticCurveTo(-0.48, 0.58, -0.42, 0.52).quadraticCurveTo(-0.5, 0.44, -0.5, 0.33);
  s.quadraticCurveTo(-0.38, 0.44, -0.3, 0.38);
  s.quadraticCurveTo(-0.2, 0.24, -0.02, 0.2);
  s.closePath();
  return s;
}
