import type { BufferGeometry, Material, Mesh } from 'three';
import { litPaint } from './engine/paint';
import { CABIN_LOOKS } from './objects/cabinContents';
import { Builder } from './engine/build';
import { axePaint, drawAxe } from './objects/axe';
import { drawGasCan, drawOilCan } from './objects/cans';
import { drawBeans, drawCorn, drawCup, drawHam, drawPillow, drawPlate, drawTuna } from './objects/pantry';
import { drawBoulder, drawStick, roadblockPaint } from './objects/roadblock';
import { objectPaint } from './objects/sheet';
import { drawCereal, drawMap, drawOats, drawTill, drawWhiskey, drawWine, storePaint } from './objects/store';
import { drawHalfLog, drawLog } from './objects/timber';
import { drawWasherCap } from './objects/truckParts';
import { drawCrowbar, drawDipstick, drawFlashlight, drawFrame, drawPlug, drawRadiatorCap, drawTankCap, drawWrench, wrenchPaint } from './objects/tools';

const tinted = (builder: Builder, tint: [number, number, number]) => {
  for (let i = 0; i < builder.colors.length; i++) builder.colors[i] *= tint[i % 3];
  return builder;
};
/** For drawings that stand on 0: the middle of the solid shape has to be at 0. */
const lowered = (builder: Builder, by: number) => new Builder().join(builder, [0, -by, 0]);

/** What loose things look like. For the physics they are a plain box or tube, so they can be made again by name anywhere. */
const LOOKS = {
  ...CABIN_LOOKS,
  wrench: drawWrench,
  crowbar: drawCrowbar,
  flashlight: drawFlashlight,
  picnic_photo: drawFrame,
  axe: drawAxe,
  plug: () => drawPlug(),
  long_plug: () => drawPlug(true),
  /** Cracked, and black with soot. */
  burnt_plug: () => tinted(drawPlug(), [0.3, 0.24, 0.2]),
  dipstick: drawDipstick,
  radiator_cap: drawRadiatorCap,
  washer_cap: drawWasherCap,
  tank_cap: drawTankCap,
  oil_can: () => lowered(drawOilCan(), 0.05),
  gas_can: () => lowered(drawGasCan(), 0.106),
  beans: drawBeans,
  corn: drawCorn,
  tuna: drawTuna,
  ham: drawHam,
  cup: drawCup,
  plate: drawPlate,
  pillow: drawPillow,
  log: drawLog,
  half_log: drawHalfLog,
  boulder: () => drawBoulder(),
  stick: drawStick,
  cereal: drawCereal,
  oats: drawOats,
  wine: drawWine,
  whiskey: drawWhiskey,
  till: drawTill,
  camp_map: drawMap,
};
export type LookName = keyof typeof LOOKS;
const GLOSS: Partial<Record<LookName, number>> = { picnic_photo: 0.3 };
const PAINTS: Partial<Record<LookName, () => Material>> = { axe: axePaint, wrench: wrenchPaint, boulder: roadblockPaint, stick: roadblockPaint, cereal: storePaint, oats: storePaint, wine: storePaint, whiskey: storePaint, till: storePaint, camp_map: storePaint };
const drawn = new Map<LookName, BufferGeometry>();

/** Puts a drawing in the place of the plain shape. */
export function dress(mesh: Mesh, name: LookName) {
  let geometry = drawn.get(name);
  if (!geometry) {
    const look = LOOKS[name]();
    geometry = look instanceof Builder ? look.build() : look;
    drawn.set(name, geometry);
  }
  mesh.geometry = geometry;
  mesh.material = name in CABIN_LOOKS ? litPaint() : PAINTS[name]?.() ?? objectPaint(GLOSS[name]);
  // What mirrors the sky does so less when the light is turned down.
  if ('envMapIntensity' in mesh.material) {
    const paint = mesh.material as Material & { envMapIntensity: number };
    mesh.onBeforeRender = (_, scene) => { paint.envMapIntensity = scene.userData.daylight ?? 1; };
  }
}
