import { Mesh, Vector3, type Material } from 'three';
import type { Area, V3 } from '../../engine/area';
import { Builder } from '../../engine/build';
import { WOOD, type Prop } from '../../engine/physics';
import { Splinters } from '../../engine/splinters';
import { dice } from './layout';
import { board } from './wood';

export interface Timber {
  size: V3;
  /** Which board on the picture it looks like, and its colour. */
  row: number;
  tint: number;
  paint: Material;
  /** Whether it can be broken now. */
  free?(): boolean;
}

/** Shorter than twice this, a piece does not break again, in metres. */
const SHORT = 0.35;
/** Metres a second at the head of the axe. A slower blow only knocks. */
const SWING = 3.2;
/** Seconds before a fresh piece can break, so that one swing does not go through all of them. */
const FRESH_SECONDS = 0.7;
/** A break goes along the grain: this far, at the most, to either side of where the axe hit. */
const RAGGED = 0.13;
const SLIVERS = 5;
/** Bare wood, where it has torn. */
const FRESH = 0xffe9c4;
/** Only so many broken pieces lie about; the oldest go. */
const PIECES = 10;
const litter = new WeakMap<Area, { pieces: Prop[]; splinters: Splinters }>();
/** Made when the area is, so that nothing has to be prepared at the first blow. */
const litterOf = (area: Area) => {
  let mess = litter.get(area);
  if (!mess) litter.set(area, mess = { pieces: [], splinters: new Splinters(area) });
  return mess;
};
let count = 0;

/** One blow with the axe breaks this board where it hits: two pieces with long splinters at their ends, and bits that fly off. */
export function breaks(area: Area, prop: Prop, timber: Timber) {
  const long = timber.size.indexOf(Math.max(...timber.size));
  if (timber.size[long] < SHORT * 2) return;
  const number = ++count;
  const from = area.time + (/^board_piece/.test(prop.name) ? FRESH_SECONDS : 0);
  litterOf(area);
  const chop = area.chop({
    name: `break_${prop.name}`, speed: SWING,
    target: () => (area.time >= from && (timber.free?.() ?? true) && area.physics.props.includes(prop) ? prop : null),
    onChop: (_, axe) => snap(area, prop, axe, timber, long, number),
  });
  area.whenGone(prop, () => chop.remove());
}

function snap(area: Area, prop: Prop, axe: Prop, timber: Timber, long: number, number: number) {
  const { physics, sound } = area;
  const { size, row, tint, paint } = timber;
  const { pieces, splinters } = litterOf(area);
  const roll = dice(number * 31 + 5);
  const [wide, thick] = [0, 1, 2].filter((i) => i !== long).sort((a, b) => size[b] - size[a]);
  const at = prop.mesh.position.clone();
  const turn = prop.mesh.quaternion.clone();
  const edge = axe.mesh.localToWorld((axe.tip ?? new Vector3()).clone());
  const reach = size[long] / 2 - SHORT * 0.7;
  const cut = Math.max(-reach, Math.min(reach, edge.clone().sub(at).applyQuaternion(turn.clone().invert()).getComponent(long)));
  // The blow drives both pieces away from the axe, and they fold round the place where it went in.
  const blow = at.clone().add(new Vector3().setComponent(long, cut).applyQuaternion(turn)).sub(area.game.player.head()).setY(0).normalize();
  physics.takeAway(prop);
  if (prop.stuck) physics.free(prop);
  area.remove(prop);
  if (pieces.includes(prop)) pieces.splice(pieces.indexOf(prop), 1);
  // How far each sliver goes past the cut. What one piece keeps, the other lacks.
  const tears = Array.from({ length: SLIVERS }, (_, i) => (roll() * 2 - 1) * RAGGED * (i % 2 ? 1 : 0.55));
  for (const side of [-1, 1]) {
    const length = size[long] / 2 + side * -cut;
    const box = [...size] as V3;
    box[long] = length;
    const middle = new Vector3().setComponent(long, cut + (side * length) / 2);
    const piece = area.prop({ name: `board_piece_${number}_${side < 0 ? 'a' : 'b'}`, tag: 'plank', box, at: [0, -5, 0], color: 0xa08c70, material: WOOD, knocks: 'board' });
    const look = new Builder();
    const solid = [...size] as V3;
    solid[long] = length - RAGGED;
    const place: V3 = [0, 0, 0];
    place[long] = (side * RAGGED) / 2;
    board(look, solid, place, { row, color: tint, along: 0.2 });
    const from = side * (RAGGED - length / 2);
    tears.forEach((tear, i) => {
      const far = Math.max(0.012, RAGGED - side * tear);
      const sliver = [...size] as V3;
      sliver[wide] = size[wide] / SLIVERS;
      sliver[thick] = size[thick] * (0.55 + 0.45 * roll());
      sliver[long] = far;
      const spot: V3 = [0, 0, 0];
      spot[wide] = ((i + 0.5) / SLIVERS - 0.5) * size[wide];
      spot[thick] = (roll() - 0.5) * (size[thick] - sliver[thick]);
      spot[long] = from - (side * far) / 2;
      const first = look.corners;
      board(look, sliver, spot, { row, color: FRESH, along: 0.2 });
      // Each one runs out in a point.
      for (let k = first; k < look.corners; k++) {
        const along = (look.positions[k * 3 + long] - spot[long]) * -side;
        if (along < 0) continue;
        look.positions[k * 3 + wide] += (spot[wide] - look.positions[k * 3 + wide]) * 0.75;
        look.positions[k * 3 + thick] += (spot[thick] - look.positions[k * 3 + thick]) * 0.5;
      }
    });
    const mesh = piece.mesh as Mesh;
    mesh.geometry = look.shade(() => 0.8).build();
    mesh.material = paint;
    area.whenGone(piece, () => mesh.geometry.dispose());
    pieces.push(piece);
    piece.body.enableCcd(false);
    physics.moveTo(piece, middle.applyQuaternion(turn).add(at), turn);
    piece.body.setLinvel(blow.clone().multiplyScalar(1.1 + roll() * 0.5).setY(0.6), true);
    const lengthwise = new Vector3().setComponent(long, side).applyQuaternion(turn);
    piece.body.setAngvel(lengthwise.cross(blow).multiplyScalar(-3.5).add(new Vector3(roll() - 0.5, roll() - 0.5, roll() - 0.5)), true);
    breaks(area, piece, { size: box, row, tint, paint });
  }
  splinters.fly(edge, 6, blow.clone().multiplyScalar(-0.8), Math.max(0, area.game.player.rig.position.y));
  while (pieces.length > PIECES) {
    const old = pieces.findIndex((piece) => !piece.held);
    if (old < 0) break;
    const [piece] = pieces.splice(old, 1);
    if (physics.props.includes(piece)) area.remove(piece);
  }
  sound.play(number % 2 ? 'plank_break_1' : 'plank_break_2', axe.mesh, 0.94 + 0.12 * roll(), 1);
}
