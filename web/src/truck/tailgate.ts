import { BoxGeometry, Mesh, MeshBasicMaterial, Vector3, type Object3D } from 'three';
import type { Area, V3 } from '../engine/area';
import { GATE, GATE_HANDLE } from './bed';

/** The straps that it hangs from when it is open: where they hold on to the truck, and to the shut tailgate as seen from its hinge. */
const [HOOK, EYE]: [V3, V3] = [[0.742, 1.17, 2.5], [0.738, 0.42, -0.043]];
/** Let go below this it falls shut, and above it it comes down. */
const TIPS = 0.1;

/**
 * The tailgate. Pull the flap in its middle and it comes loose: lower it with the same hand, or let go and it drops. Lift it
 * and it clicks shut again. Nobody is pushed over by it.
 */
export function addTailgate(area: Area, truck: Object3D, look: Mesh, flap: Mesh) {
  const gate = area.hinge({
    name: 'tailgate', parent: truck, at: GATE, axis: 'x', degrees: 90, heavy: 0.25, locked: true, ghost: 'open',
    sounds: { start: 'tailgate_groan', open: 'tailgate_down', close: 'tailgate_shut' },
  });
  gate.part.add(look);
  area.surface = 'metal';
  area.block({ parent: gate.part, box: [1.5, 0.55, 0.085], at: [0, 0.265, -0.0025] });
  const handle = area.latch({
    name: 'tailgate_handle', parent: gate.part, at: GATE_HANDLE.map((n, i) => n - GATE[i]) as V3, axis: 'x', degrees: -30, pull: [0, 0, 0.035],
    door: gate, sounds: { move: 'tick', open: 'tailgate_handle' }, onOpen: () => { gate.locked = false; },
  });
  flap.name = 'truck_chrome';
  handle.part.add(flap);
  area.block({ parent: handle.part, box: [0.16, 0.055, 0.03], at: [0, -0.027, 0.008] });

  const webbing = new MeshBasicMaterial({ color: 0x17181a });
  const straps = [-1, 1].map((side) => ({ side, halves: [0, 1].map(() => new Mesh(new BoxGeometry(0.006, 0.022, 1), webbing)) }));
  for (const { halves } of straps) truck.add(...halves);
  const [hook, eye] = ends(1, 1);
  const hung = hook.distanceTo(eye);
  let held = false;
  let shown = -1;
  area.onUpdate(() => {
    if (held && !gate.held) gate.moveTo(gate.value > TIPS ? 1 : 0);
    held = gate.held;
    if (gate.value < 0.002 && !gate.held && handle.value < 0.5) gate.locked = true;
    if (gate.value === shown) return;
    shown = gate.value;
    for (const { side, halves } of straps) {
      const [from, to] = ends(side, shown);
      // Too long for the way between its ends, a strap hangs down in the middle.
      const middle = from.clone().lerp(to, 0.5);
      middle.y -= Math.sqrt(Math.max(0, hung ** 2 - from.distanceToSquared(to))) / 2;
      [[from, middle], [middle, to]].forEach(([a, b], i) => {
        const half = halves[i];
        half.visible = shown > 0.02;
        half.position.copy(a).lerp(b, 0.5);
        half.scale.z = a.distanceTo(b);
        half.lookAt(truck.localToWorld(b.clone()));
      });
    }
  });
}

/** The two ends of a strap on the truck, with the tailgate this far open. */
function ends(side: number, value: number): [Vector3, Vector3] {
  const eye = new Vector3(EYE[0] * side, EYE[1], EYE[2]).applyAxisAngle(new Vector3(1, 0, 0), (value * Math.PI) / 2);
  return [new Vector3(HOOK[0] * side, HOOK[1], HOOK[2]), eye.add(new Vector3(...GATE))];
}
