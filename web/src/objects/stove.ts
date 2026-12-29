import { MathUtils, Mesh, Vector3, type Object3D } from 'three';
import type { Area, V3 } from '../engine/area';
import type { Grip, Handle } from '../engine/hands';
import { TurnTracker } from '../engine/parts/motion';
import { drawStoveDoor, STOVE_HINGE, STOVE_LATCH } from './furniture';
import { draw, objectPaint } from './sheet';

const TURN = MathUtils.degToRad(85);
const SWING = MathUtils.degToRad(105);
const GIVE = MathUtils.degToRad(1);
const SPRING = MathUtils.degToRad(3);
const gripAt = new Vector3(-0.028, -0.059, 0.024);

export function addStove(area: Area, at: V3, turn = 0, parent?: Object3D) {
  area.recordings('stove');
  const base = area.group(at, turn, parent);
  const door = area.group(STOVE_HINGE, 0, base);
  const latch = area.group(STOVE_LATCH.map((n, i) => n - STOVE_HINGE[i]) as V3, 0, door);
  const paint = objectPaint();
  const leaf = draw().join(drawStoveDoor(), STOVE_HINGE.map((n) => -n) as V3);
  door.add(new Mesh(leaf.shade(() => 0.68).build(), paint));
  const iron = draw().pipe([[0, 0, 0], [0, 0, 0.023], gripAt.toArray(), [-0.04, -0.085, 0.024]], 0.009,
    { sides: 8, color: 0x554d43, gloss: 0.32 });
  latch.add(new Mesh(iron.build(), paint));

  // Boxes form a hollow shell. The lip and the moving leaf keep props in the firebox.
  const surface = area.surface;
  area.surface = 'metal';
  const box = (size: V3, position: V3) => area.block({ parent: base, box: size, at: position });
  box([0.66, 0.283, 0.42], [0, 0.1415, -0.01]);
  box([0.62, 0.38, 0.04], [0, 0.413, -0.18]);
  box([0.68, 0.096, 0.42], [0, 0.592, -0.013]);
  for (const x of [-0.246, 0.246]) box([0.128, 0.38, 0.34], [x, 0.413, 0.004]);
  box([0.44, 0.02, 0.13], [0, 0.212, 0.235]);
  area.mover(door);
  area.block({ parent: door, box: [0.4, 0.17, 0.034], at: [-0.205, 0.34, 0.001] });
  area.block({ parent: door, box: [0.31, 0.085, 0.034], at: [-0.205, 0.468, 0.001] });
  area.surface = surface;

  let angle = 0;
  let swing = 0;
  let held = false;
  let spring = 0;
  const show = () => {
    latch.rotation.z = -angle - spring;
    door.rotation.y = swing;
  };
  const play = (effect: 'stove_latch' | 'stove_door' | 'clang', loud: number) =>
    area.sound.play(effect, latch, 1, loud, 4);
  area.onUpdate((dt) => {
    if (held || (!spring && (angle >= TURN || !swing || swing > GIVE))) return;
    spring = Math.max(0, spring - dt * 0.7);
    if (angle < TURN && swing <= GIVE) swing = Math.max(0, swing - dt * 0.2);
    show();
  });
  const handle: Handle = {
    meshes: [latch, door],
    distance: (at) => held ? Infinity : Math.max(0, latch.localToWorld(gripAt.clone()).distanceTo(at) - 0.018),
    click: (_, point) => {
      if (held) return;
      const onLatch = point && point.distanceTo(latch.localToWorld(gripAt.clone())) < 0.04;
      if (swing > GIVE) {
        swing = 0;
        play('clang', 0.8);
      } else if (angle < TURN && point && !onLatch) {
        swing = GIVE;
        play('clang', 0.95);
      } else if (angle < TURN || onLatch) {
        angle = angle < TURN ? TURN : 0;
        swing = 0;
        spring = angle ? SPRING : 0;
        play('stove_latch', 1);
      } else {
        swing = SWING;
        play('stove_door', 0.9);
      }
      show();
    },
    grab: (hand): Grip => {
      held = true;
      spring = 0;
      const centre = () => latch.getWorldPosition(new Vector3());
      const axis = base.getWorldDirection(new Vector3());
      let tracker: TurnTracker | null = null;
      const measure = () => {
        const p = base.worldToLocal(hand.getWorldPosition(new Vector3())).sub(new Vector3(...STOVE_HINGE));
        return Math.atan2(-p.z, p.x);
      };
      const delta = (to: number, from: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
      let from = measure() - swing;
      let turnFrom = angle;
      let lastCreakDirection = 0;
      let quietAngle = angle;
      let knocked = false;
      let movedDoor = false;
      return {
        on: latch,
        at: gripAt,
        fist: true,
        update: () => {
          const position = measure();
          let locking = false;
          if (swing <= GIVE) {
            if (!tracker) {
              tracker = new TurnTracker(hand, centre, axis);
              turnFrom = angle;
            }
            tracker.update();
            const next = MathUtils.clamp(turnFrom - tracker.total, 0, TURN);
            const direction = Math.sign(next - angle);
            if (direction && direction !== lastCreakDirection && Math.abs(next - quietAngle) > 0.024) {
              play('stove_latch', 1);
              area.game.player.pulse(hand, 0.44, 32);
              lastCreakDirection = direction;
            }
            if (direction === lastCreakDirection) quietAngle = next;
            if (angle < TURN && next === TURN) from = position - swing;
            locking = next < angle;
            if (locking) from = position;
            angle = next;
          } else tracker = null;
          const wish = delta(position, from);
          const before = swing;
          swing = MathUtils.clamp(wish > GIVE / 3 ? wish : 0, 0, angle >= TURN ? SWING : GIVE);
          if (angle < TURN && wish >= GIVE && !knocked) {
            play('clang', 0.95);
            area.game.player.pulse(hand, 0.55, 35);
            knocked = true;
          }
          if (angle >= TURN && before <= GIVE && swing > GIVE && !movedDoor) {
            play('stove_door', 0.9);
            movedDoor = true;
          }
          if (before > 0 && swing === 0 && (before > GIVE || locking)) play('clang', 0.8);
          show();
        },
        release: () => {
          held = false;
          if (angle >= TURN) spring = SPRING;
          show();
        },
      };
    },
  };
  area.handles.push(handle);
  area.register('stove_door', { handle, base, door, latch, gripAt });
  return paint;
}
