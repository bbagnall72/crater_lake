import { Group, Mesh, type BufferGeometry } from 'three';
import type { Area } from '../../engine/area';
import { Builder } from '../../engine/build';
import type { V3 } from '../../engine/shapes';
import type { Paints } from './paints';
import { SIGNS, THINGS, type SignName } from './pictures';

/** How far right of the middle of the road the signs stand, and by how many degrees they face the driver. */
const [BESIDE, FACING] = [2.95, -14];
/** Metres for one dot of the picture. */
const DOT = 1.62 / 768;
export const white = (): Builder => { const [x, y, w, h] = THINGS.white; return new Builder(() => [x + w / 2, y + h / 2]); };
const at = (name: SignName, u: number, v: number): [number, number] => { const [x, y, w, h] = SIGNS[name]; return [(x + u * w) / SIGNS.size[0], (y + v * h) / SIGNS.size[1]]; };
const blank = () => new Builder(() => at('white', 0.5, 0.5));

/** A post of steel with holes in it, as signs along the road have. It stands on 0 and looks to the south. */
export function steelPost(tall: number, post = white()): Builder {
  post.box([0.05, tall + 0.1, 0.012], [0, tall / 2 - 0.05, 0], { color: 0x9aa29c });
  for (const side of [-1, 1]) post.box([0.012, tall + 0.1, 0.028], [side * 0.025, tall / 2 - 0.05, -0.014], { color: 0x848c87 });
  for (let y = 0.15; y < tall; y += 0.09) post.box([0.012, 0.022, 0.002], [0, y, 0.0065], { color: 0x3a3f3c });
  return post;
}

/** The front of a sign, with its middle at `y`. A diamond has only the corners that show. */
function face(name: SignName, y: number, scale = 1, z = 0.02): BufferGeometry {
  const [, , w, h] = SIGNS[name];
  const [x, up] = [(w * DOT * scale) / 2, (h * DOT * scale) / 2];
  const board = blank();
  const diamond = name === 'rocks' || name === 'flood';
  const corners: V3[] = diamond ? [[0, y - up, z], [x, y, z], [0, y + up, z], [-x, y, z]] : [[-x, y - up, z], [x, y - up, z], [x, y + up, z], [-x, y + up, z]];
  const [a, b, c, d] = corners;
  board.quad([a, b, c, d], { uvAt: diamond ? (u, v) => at(name, 0.5 + (u - v) / 2, 1 - (u + v) / 2) : (u, v) => at(name, u, 1 - v) });
  board.quad([[b[0], b[1], z - 0.006], [a[0], a[1], z - 0.006], [d[0], d[1], z - 0.006], [c[0], c[1], z - 0.006]], { color: 0x9aa09b });
  return board.build();
}

/** A sign on a post. It shows the first of its faces, until `turn` shows the next one: right in front of the driver, or behind their back. */
export function addSign(area: Area, paints: Paints, z: number, faces: SignName[], { high = 1.95, scale = 1, posts = 1 } = {}) {
  const group = area.group([BESIDE, 0, z], FACING);
  const [, , w] = SIGNS[faces[0]];
  const post = blank();
  for (let i = 0; i < posts; i++) post.join(steelPost(high + 0.3, blank()), [posts > 1 ? (i - 0.5) * w * DOT * scale * 0.7 : 0, 0, 0]);
  group.add(new Mesh(post.build(), paints.signs));
  const shown = faces.map((name) => new Mesh(face(name, high, scale), paints.signs));
  group.add(...shown);
  let now = 0;
  const show = () => shown.forEach((mesh, i) => { mesh.visible = i === now; });
  show();
  return { group, turn() { now = Math.min(now + 1, shown.length - 1); show(); } };
}

/** The fire danger board. Its arrow points at LOW, and swings all the way over when `rise` is called. */
export function addFireBoard(area: Area, paints: Paints, z: number) {
  const high = 1.75;
  const { group } = addSign(area, paints, z, ['fire'], { high, posts: 2 });
  const hand = new Group();
  // The middle of the half circle on the picture.
  hand.position.set(0, high + (192 - 340) * DOT, 0.026);
  const arrow = blank();
  arrow.quad([[-0.014, 0, 0], [0.014, 0, 0], [0.011, 0.36, 0], [-0.011, 0.36, 0]], { color: 0xf0e4c4 });
  arrow.quad([[-0.034, 0.34, 0.001], [0.034, 0.34, 0.001], [0.001, 0.43, 0.001], [-0.001, 0.43, 0.001]], { color: 0xf0e4c4 });
  arrow.rod(0.034, 0.012, [0, 0, 0.004], { turn: [90, 0, 0], sides: 12, color: 0xb9ae90 });
  hand.add(new Mesh(arrow.build(), paints.signs));
  const point = (part: number) => { hand.rotation.z = 1.27 - part * 2.58; };
  point(0);
  group.add(hand);
  return {
    group,
    raised: () => point(1),
    rise: () => area.animate(1.6, (part) => point(part + 0.07 * Math.sin(part * 26) * (1 - part))),
  };
}

/** A staff that shows how high the water comes: much higher than the truck. */
export function addGauge(area: Area, paints: Paints, z: number) {
  const group = area.group([-3.0, 0, z], 12);
  const [wide, tall] = [0.22, 5.4];
  const staff = blank();
  staff.box([0.14, tall + 0.1, 0.09], [0, tall / 2, -0.06], { color: 0x8d8272 });
  const feet = wide * (320 / 96); // the picture is two feet high
  for (let y = 0.1; y < tall - 0.01; y += feet) {
    const top = Math.min(tall, y + feet);
    staff.quad([[-wide / 2, y, 0], [wide / 2, y, 0], [wide / 2, top, 0], [-wide / 2, top, 0]], { uvAt: (u, v) => at('gauge', u, 1 - (v * (top - y)) / feet) });
  }
  // How far the last flood came: everything below is brown.
  staff.shade((p) => (p.y < 3.3 + 0.05 * Math.sin(p.x * 60) ? 0.62 : 1));
  staff.box([0.34, 0.05, 0.02], [0, 3.32, 0.012], { color: 0xb8322a });
  group.add(new Mesh(staff.build(), paints.signs));
  return group;
}
