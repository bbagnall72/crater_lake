import type { BufferGeometry, Mesh } from 'three';
import type { Builder } from './engine/build';
import { objectPaint } from './objects/sheet';
import { drawAxe, drawCrowbar, drawFlashlight, drawFrame, drawPlug, drawWrench } from './objects/tools';

const tinted = (builder: Builder, tint: [number, number, number]) => {
  for (let i = 0; i < builder.colors.length; i++) builder.colors[i] *= tint[i % 3];
  return builder;
};

/** What loose things look like. For the physics they are a plain box or tube, so they can be made again by name anywhere. */
const LOOKS = {
  wrench: drawWrench,
  crowbar: drawCrowbar,
  flashlight: drawFlashlight,
  picnic_photo: drawFrame,
  axe: drawAxe,
  plug: () => drawPlug(),
  long_plug: () => drawPlug(true),
  /** Cracked, and black with soot. */
  burnt_plug: () => tinted(drawPlug(), [0.3, 0.24, 0.2]),
};
export type LookName = keyof typeof LOOKS;
const GLOSS: Partial<Record<LookName, number>> = { axe: 0.5, picnic_photo: 0.3 };
const drawn = new Map<LookName, BufferGeometry>();

/** Puts a drawing in the place of the plain shape. */
export function dress(mesh: Mesh, name: LookName) {
  const geometry = drawn.get(name) ?? LOOKS[name]().build();
  drawn.set(name, geometry);
  mesh.geometry = geometry;
  mesh.material = objectPaint(GLOSS[name]);
}
