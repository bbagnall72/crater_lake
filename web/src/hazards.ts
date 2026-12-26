import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { AdditiveBlending, Mesh, MeshBasicMaterial, MeshLambertMaterial, type Object3D } from 'three';
import type { Area } from './engine/area';
import { Builder } from './engine/build';
import type { V3 } from './engine/shapes';
import { HAZARD, PANEL_TILT } from './truckLook';

/** Seconds from one flash to the next, and how long a flash lasts. */
const [BLINK, FLASH] = [0.71, 0.36];
/** Width, height and depth of the button. */
const [WIDE, HIGH, DEEP] = [0.057, 0.022, 0.014];
/** The relay is under the dashboard: it is heard in and beside the cab. */
const RELAY = 0.4;

/** What shines is added to what is behind it. */
export const signalPaint = () => new MeshBasicMaterial({ vertexColors: true, blending: AdditiveBlending, transparent: true, depthWrite: false, fog: false });

const triangle = (b: Builder, size: number, thick: number, color: number) => {
  const corner = (i: number): V3 => { const a = Math.PI / 2 + (i * Math.PI * 2) / 3; return [Math.cos(a) * size, Math.sin(a) * size - size * 0.2, DEEP / 2 + 0.0004]; };
  for (let i = 0; i < 3; i++) b.pipe([corner(i), corner(i + 1)], thick, { sides: 4, color });
  return b;
};

/** Hazard lights: `lamps` flash together until the button with the red triangle on the dashboard is pressed, and again after the next press. */
export function addHazards(area: Area, truck: Object3D, lamps: Object3D[], on: boolean) {
  let since = 0;
  const button = area.button({
    name: 'hazard_button', parent: truck, at: HAZARD, turn: [PANEL_TILT, 0, 0], size: [WIDE, HIGH], travel: 0.009, on,
    sounds: { in: 'switch_in', out: 'switch_out' },
    onChange: () => { since = 0; }, // the first flash comes at once
  });
  const look = new Builder().add(new RoundedBoxGeometry(WIDE, HIGH, DEEP, 1, 0.003), { color: 0x34363b, gloss: 0.2 });
  triangle(triangle(look, 0.009, 0.0013, 0xf52b31), 0.0045, 0.0009, 0xf52b31);
  const cap = new Mesh(look.build(), new MeshLambertMaterial({ vertexColors: true }));
  // Its triangle lights up with the lamps.
  const lit = new Mesh(triangle(triangle(new Builder(), 0.009, 0.0016, 0xff3a2a), 0.0045, 0.0011, 0xff3a2a).build(), signalPaint());
  for (const part of [cap, lit]) part.position.z = -DEEP / 2 + 0.004;
  button.cap.add(cap, lit);
  const all = [...lamps, lit];
  const state = { shining: false };
  area.register('hazards', state);
  for (const lamp of all) lamp.visible = false;
  area.onUpdate((dt) => {
    since += dt;
    const shine = button.on && since % BLINK < FLASH;
    if (shine === state.shining) return;
    state.shining = shine;
    for (const lamp of all) lamp.visible = shine;
    area.sound.play(shine ? 'hazard_on' : 'hazard_off', button.cap, 1, 0.7, RELAY);
  });
}
