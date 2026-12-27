import { Mesh, Vector3, type BufferGeometry, type MeshBasicMaterial, AdditiveBlending, Color, type Object3D } from 'three';
import type { Area } from '../../engine/area';
import type { Effect } from '../../engine/sound';
import { signalPaint } from '../../truck/hazards';
import { haloes } from '../../engine/haloes';
import { type Night } from './night';

/** Seconds that the lights of a truck stay on after it has been locked. */
const LEFT_ON = 20;
/** Seconds that a hot engine keeps ticking. */
const HOT = 240;
const TICKS = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `cooling_${n}` as Effect);

/** The truck was running until a moment ago: its lights go off by themselves, and its hot metal ticks as it cools. */
export function addArrival(area: Area, truck: Object3D, night: Night) {
  const corners = truck.children.find((c) => c instanceof Mesh && (c.material as MeshBasicMaterial).blending === AdditiveBlending) as Mesh<BufferGeometry>;
  const lamps = new Mesh(corners.geometry, signalPaint());
  (lamps.material as MeshBasicMaterial).color.setScalar(0.8);
  // The middle of the lamp at each corner.
  const place = corners.geometry.getAttribute('position');
  const middles = [-1, 1].flatMap((sx) => [-1, 1].map((sz) => {
    const [sum, p] = [new Vector3(), new Vector3()];
    let n = 0;
    for (let i = 0; i < place.count; i++) if (p.fromBufferAttribute(place, i).x * sx > 0 && p.z * sz > 0) { sum.add(p); n++; }
    return sum.divideScalar(Math.max(1, n));
  }));
  const glare = (sz: number, color: Color) => haloes(middles.filter((m) => m.z * sz > 0).map((m) => [m.x, m.y, m.z + 0.06 * sz, 0.26]), color);
  const shown = [lamps, glare(-1, new Color(1, 0.6, 0.2)), glare(1, new Color(1, 0.1, 0.05))];
  truck.add(...shown);
  truck.updateWorldMatrix(true, false);
  const at = (x: number, y: number, z: number) => truck.localToWorld(new Vector3(x, y, z)).toArray();
  const glows = [
    night.glow(at(0, 1.58, 0), 0xffe2b0, 5.5, 3.2), night.glow(at(0, 0.8, 3.3), 0xff2a14, 0.9, 5.5), night.glow(at(0, 0.8, -3.1), 0xffa040, 0.8, 5),
  ];
  const full = glows.map((g) => g.power);

  const state = { on: true };
  area.register('truck_lights', state);
  let left = 1;
  const cab = area.group([0.4, 1, -0.9], 0, truck);
  void area.wait(LEFT_ON).then(() => {
    state.on = false;
    area.sound.play('hazard_off', cab, 0.86, 0.8, 1.1);
  });
  const hot = area.group([0, 0.85, -1.9], 0, truck);
  let [next, last] = [3.5, -1];
  area.onUpdate((dt) => {
    if (left > 0 && !state.on) {
      // A filament takes a moment to go dark.
      left = Math.max(0, left - dt * 7);
      glows.forEach((g, i) => { g.power = full[i] * left; });
      for (const thing of shown) thing.visible = left > 0.4;
    }
    if (area.time < next || area.time > HOT) return;
    // Quick at first, sometimes two close together, and further and further apart.
    const age = area.time / HOT;
    const pair = Math.random() < 0.28;
    next = area.time + (pair ? 0.12 + Math.random() * 0.3 : (0.7 + Math.random() * 2.6) * (1 + age * 5));
    let tick = Math.floor(Math.random() * TICKS.length);
    if (tick === last) tick = (tick + 1) % TICKS.length;
    last = tick;
    hot.position.set((Math.random() - 0.5) * 0.9, 0.5 + Math.random() * 0.4, Math.random() < 0.75 ? -1.9 + (Math.random() - 0.5) * 0.7 : 0.6);
    area.sound.play(TICKS[tick], hot, 0.82 + Math.random() * 0.4, (0.3 + 0.35 * Math.random()) * (1 - 0.5 * age), 1.6);
  });
}
