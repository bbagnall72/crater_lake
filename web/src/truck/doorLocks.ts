import { MathUtils, Vector3, type Mesh, type Object3D } from 'three';
import type { Area } from '../engine/area';
import type { Builder } from '../engine/build';
import { HandLook } from '../engine/handLook';
import type { Hinge } from '../engine/parts/mechanism';
import type { V3 } from '../engine/shapes';
import { doorPlace, panelSize, type DoorName } from './doors';
import { BELT } from './shape';

const RAIL = BELT + 0.014;
const HEIGHT = 0.022;
const TRAVEL = 0.020;
const nubAt = (name: DoorName): V3 => [doorPlace(name).side * 0.811, RAIL, panelSize(name).rear - 0.043 - (name.startsWith('front') ? 0.1524 : 0.3048)];

/** Share the panel draw. The collar stays on the sill while just the stem and cap move. */
export function drawLockNub(panel: Builder, name: DoorName) {
  const at = nubAt(name);
  panel.lathe([[0.008, -0.014], [0.008, -0.001], [0.0074, 0.001], [0.0046, 0.001]], at, { sides: 12, color: 0x28292b, gloss: 0.22 });
  const start = panel.corners;
  panel.lathe([[0.0033, -0.003], [0.0033, 0.014], [0.0047, 0.016], [0.0047, 0.019]],
    at, { sides: 12, color: 0x343638, gloss: 0.28 });
  panel.lathe([[0.0047, 0.019], [0.0036, HEIGHT], [0, HEIGHT]],
    at, { sides: 12, color: 0x545759, gloss: 0.32 });
  return start;
}

export function addLockNub(area: Area, door: Hinge, panel: Mesh, name: DoorName, start: number, mayUnlock: () => boolean) {
  const base = new Vector3(...nubAt(name)).sub(new Vector3(...doorPlace(name).hinge));
  const point = new Vector3();
  let height = HEIGHT;
  const pos = panel.geometry.getAttribute('position');
  if (!panel.geometry.boundingSphere) panel.geometry.computeBoundingSphere(); // The full range is inside the raised panel's bounds.
  const raised = Array.from({ length: pos.count - start }, (_, i) => pos.getY(start + i));
  const top = (into: Vector3) => into.copy(base).setY(base.y + height);
  let held = false;
  const set = (locked: boolean) => {
    if (door.locked === locked || (!locked && !mayUnlock())) return;
    door.locked = locked;
    area.sound.play('latch', door.part, locked ? 0.95 : 1.05, 0.35);
  };
  const gripPoint = (hold: Object3D, into: Vector3) => {
    const hand = area.game.player.hands.find((hand) => hand.hold === hold);
    return hand?.look ? hold.localToWorld(into.copy(HandLook.pinchPoint(hand.look.side, hand.rest))) : hold.getWorldPosition(into);
  };
  area.handles.unshift({
    meshes: [],
    distance(at) {
      const tip = area.game.player.hands.find((hand) => hand.source && hand.hold.getWorldPosition(point).distanceToSquared(at) < 1e-8);
      const grip = tip ? gripPoint(tip.hold, point) : at;
      return door.part.localToWorld(top(new Vector3())).distanceToSquared(grip) < 0.024 ** 2 ? 0 : Infinity;
    },
    grab(hand) {
      if (held) return { update() {}, release() {} };
      held = true;
      let from = door.part.worldToLocal(gripPoint(hand, point)).y;
      return {
        update() {
          const y = door.part.worldToLocal(gripPoint(hand, point)).y;
          if (Math.abs(y - from) > 0.009) {
            set(y < from);
            from = y;
          }
        },
        release() { held = false; },
      };
    },
    click() {},
  });
  area.onUpdate((dt) => {
    if (!held) {
      for (const hand of area.game.player.hands) {
        if (door.locked || hand.grip || hand.carrying) continue;
        const tip = hand.fingertip();
        if (!tip) continue;
        door.part.worldToLocal(tip).sub(base);
        if (Math.hypot(tip.x, tip.z) < 0.010 && tip.y >= 0.004 && tip.y <= 0.014) set(true);
      }
    }
    const target = HEIGHT - (door.locked ? TRAVEL : 0);
    if (height === target) return;
    height += MathUtils.clamp(target - height, -0.3 * dt, 0.3 * dt);
    for (const [i, y] of raised.entries()) pos.setY(start + i, y + height - HEIGHT);
    pos.needsUpdate = true;
  });
  area.register(`truck_lock_nub_${name}`, {
    position: () => door.part.localToWorld(top(new Vector3())),
    get height() { return height; },
  });
}
