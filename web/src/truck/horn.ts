import { Group, MathUtils, Vector3, type Mesh, type Object3D } from 'three';
import type { Area } from '../engine/area';
import type { Grip } from '../engine/hands';
import recording from '../sounds/truck_horn.wav?url';
import { STEERING } from './cab';
import { noseAt } from './shape';

const TRAVEL = 0.008;
// These sample positions delimit the phase-matched sustain in the mono recording.
const LOOP: [number, number] = [4090 / 24000, 5943 / 24000];

export function addHorn(area: Area, truck: Object3D, wheel: Object3D, pad: Mesh) {
  const hub = new Group();
  hub.position.set(...STEERING.at);
  hub.rotation.x = MathUtils.degToRad(STEERING.tilt);
  wheel.add(hub, pad);
  pad.name = 'horn_pad';
  const inward = new Vector3(0, 0, -1).applyEuler(hub.rotation);
  const emitter = new Group();
  emitter.name = 'truck_horn_emitter';
  emitter.position.set(0.19, 0.88, noseAt(0.19) + 0.095);
  truck.add(emitter);
  const sound = area.sound.heldRecording(recording, emitter, LOOP, 3.5, 0.65);
  area.onLeave(sound.stop);

  let clickTime = 0;
  let pressed = false;
  const point = new Vector3();
  const touching = (at: Vector3, radius: number) => {
    hub.worldToLocal(at);
    const outline = (Math.abs(at.x) / 0.084) ** 3.57 + (Math.abs(at.y + 0.005) / 0.072) ** 3.57;
    if (outline > 0.93) return false;
    const face = 0.035 * (1 - outline) ** 0.28 - 0.004;
    return at.z >= -0.02 && at.z <= face + radius + (pressed ? 0.004 : 0);
  };
  const padGrips = new WeakSet<Grip>();
  area.handles.unshift({
    meshes: [pad],
    distance: (at) => touching(point.copy(at), 0.043) ? 0 : Infinity,
    grab() {
      const grip = { update() {}, release() {} };
      padGrips.add(grip);
      return grip;
    },
    click() { clickTime = 0.23; },
  });
  area.onUpdate((dt) => {
    let by = null;
    for (const hand of area.game.player.hands) {
      if (!hand.source || !hand.hold.visible || (hand.grip && !padGrips.has(hand.grip)) || hand.carrying) continue;
      const tip = hand.fingertip();
      const closed = (hand.source.gamepad?.buttons[1]?.value ?? 0) > 0.5;
      if ((tip && touching(tip, 0.006)) || touching(hand.hold.getWorldPosition(point), closed ? 0.033 : 0.023)) {
        by = hand;
        break;
      }
    }
    const on = !!by || clickTime > 0;
    if (on !== pressed) {
      pressed = on;
      pad.position.copy(inward).multiplyScalar(on ? TRAVEL : 0);
      if (on) by?.pulse(0.33, 25);
    }
    sound.set(on);
    clickTime = Math.max(0, clickTime - dt);
  });
  area.register('truck_horn', {
    pad,
    emitter,
    surface: () => hub.localToWorld(new Vector3(0, 0, 0.034)),
    get pressed() { return pressed; },
  });
}
