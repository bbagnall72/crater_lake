import { Vector3 } from 'three';
import type { Area, V3 } from '../../engine/area';
import { WOOD, type Prop } from '../../engine/physics';
import { EAST, FLOOR, PORCH, posts, SOUTH } from './shack';

/** A hand that is this close to a board and this fast knocks it over. */
const [NEAR, FAST] = [0.075, 0.45];
/** Metres a second from which something that hits a board knocks it over. */
const HARD = 0.7;
/** Seconds before the same hand can push the same board again. */
const AGAIN = 0.25;

type Leaning = { size: V3; at: V3; turn: V3 };

/** Boards that lean against the front wall, and a brace that has come down against its post. */
function places(): Leaning[] {
  const [wide, high, thick] = [0.12, 1.9, 0.025];
  const leaning = [[EAST - 0.75, 11], [EAST - 0.45, 14], [EAST - 0.25, 17]].map(([x, degrees]): Leaning => {
    const a = (degrees * Math.PI) / 180;
    // It stands on the floor and just touches the wall.
    const up = (high / 2) * Math.cos(a) + (thick / 2) * Math.sin(a) + (wide / 2) * 0.052;
    return { size: [wide, high, thick], at: [x, FLOOR + up + 0.003, SOUTH + (high / 2) * Math.sin(a) + (thick / 2) * Math.cos(a) + 0.004], turn: [-degrees, 0, 3] };
  });
  return [...leaning, { size: [0.09, 1.45, 0.035], at: [posts()[2] + 0.68, FLOOR + 0.447, PORCH - 0.13], turn: [0, 0, 56] }];
}

/**
 * They stand where they are until something hits them: a tool, a hand, a thing that is thrown, or the board next to them. Then
 * they fall and tumble like any other loose thing. `dress` gives a board its looks.
 */
export function addPorchBoards(area: Area, dress: (prop: Prop, size: V3, row: number) => void) {
  const { physics, sound, game: { player } } = area;
  const boards = places().map(({ size, at, turn }, i) => {
    const prop = area.prop({ name: `porch_board_${i + 1}`, tag: 'plank', box: size, at, turn, color: 0xa08c70, material: WOOD, knocks: 'board' });
    dress(prop, size, i * 4 + 3);
    physics.fix(prop, 0.04);
    return prop;
  });
  /** Pushes a board at a place, so that it also spins. Along the wall, or away from it, but not into it. */
  const push = (board: Prop, from: Vector3, speed: Vector3) => {
    const first = !!board.stuck;
    physics.free(board);
    const way = speed.clone().clampLength(0, 5);
    if (first) way.z = Math.max(0.5, Math.abs(way.z) * 0.7);
    way.y = Math.max(way.y, 0);
    const mass = board.body.mass();
    board.body.applyImpulseAtPoint(way.multiplyScalar(mass * 0.55), from, true);
    // The top comes over, to one side or the other.
    if (first) board.body.applyTorqueImpulse(new Vector3(0.9, (Math.random() - 0.5) * 0.4, Math.random() - 0.5).multiplyScalar(mass * 0.6), true);
  };
  for (const board of boards) {
    area.whenGone(board, () => boards.splice(boards.indexOf(board), 1));
    physics.onTouch(board.collider, ({ other, speed }) => {
      if (!board.stuck || !other || speed < HARD || !other.body.isValid()) return;
      const at = new Vector3().copy(other.body.translation() as Vector3);
      const spot = new Vector3().copy(board.collider.projectPoint(at, true)!.point as Vector3);
      push(board, spot, board.mesh.position.clone().sub(at).setY(0).normalize().multiplyScalar(speed));
      if (!other.held) sound.play('boards', board.mesh, 0.95 + Math.random() * 0.1, 0.6);
    });
  }
  const last = new Map<object, Vector3>();
  let quiet = 0;
  area.onUpdate((dt) => {
    for (const hand of player.hands) {
      const now = hand.hold.getWorldPosition(new Vector3());
      const speed = now.clone().sub(last.get(hand) ?? now).divideScalar(Math.max(dt, 1e-3));
      last.set(hand, now);
      if (hand.carrying || hand.grip || area.time < quiet || speed.length() < FAST || speed.length() > 12) continue;
      for (const board of boards) {
        if (board.held || board.mesh.position.distanceToSquared(now) > 1.5) continue;
        const spot = new Vector3().copy(board.collider.projectPoint(now, true)!.point as Vector3);
        if (spot.distanceTo(now) > NEAR) continue;
        push(board, spot, speed);
        quiet = area.time + AGAIN;
        sound.play('hit_wood', board.mesh, 0.8 + Math.random() * 0.15, 0.3 + Math.min(0.5, speed.length() / 6));
        player.pulse(hand.hold, 0.6, 40);
        break;
      }
    }
  });
}
