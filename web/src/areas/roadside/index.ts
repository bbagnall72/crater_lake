import { DirectionalLight, DoubleSide, FrontSide, Mesh, Vector3, type Fog } from 'three';
import type { Area, V3 } from '../../engine/area';
import { Baker } from '../../engine/bake';
import { Builder } from '../../engine/build';
import { Daylight } from '../../engine/paint';
import { METAL, type Prop } from '../../engine/physics';
import { SHEET } from '../../truck';
import { onSheet, PLAIN } from '../../truckLook';
import { addGround } from './ground';
import { buildHouse } from './house';
import { HAZE, LAYOUT, SUN, WEATHER } from './layout';
import { PICTURES } from './pictures';
import { addPlants } from './plants';
import { skyPulse } from './pulse';
import { drawShack, shackBlocks } from './shack';
import { addSky } from './sky';
import { buildTruck } from './truck';
import { addVerge } from './verge';

const [tx, tz] = LAYOUT.truck;

/** Area 1. The truck dies on the way to Crater Lake, and the only spare spark plug is in a boarded-up house. */
export default function build(area: Area) {
  const daylight = buildSurroundings(area);
  area.start = { at: [3.1, 0, 5.2], turn: -6 };
  // The truck's own plugs. The third one is cracked.
  const old = plug(area, 'old_plug', 'plug', 0x2b2622);
  const truck = buildTruck(area, [tx, 0, tz], old, { daylight, sun: SUN, weather: WEATHER });
  buildHouse(area);

  // The key, on the steering column. Turn it clockwise; it springs back.
  const lock: V3 = [tx + 0.5, 1.06, tz - 0.915];
  area.decor({ cylinder: [0.032, 0.03], at: [lock[0], lock[1], lock[2] - 0.01], turn: [90, 0, 0], color: 0xb9bcbe });
  const key = area.crank({
    name: 'ignition_key', at: lock, axis: 'z', turns: -0.25, returns: true,
    onOpen: () => {
      if (area.has('truck.fixed') || area.game.player.locked) return;
      if (!truck.plugHole.prop || truck.plugHole.prop === old) return area.remark('not_yet');
      if (!truck.thread.tight) return area.remark('not_tight');
      if (truck.hood.open) return area.remark('hood_open');
      key.locked = true;
      void leave(area, truck.shake, daylight);
    },
  });
  area.solid({ parent: key.part, box: [0.012, 0.05, 0.05], at: [0, 0, 0.025], color: 0xd9b26a });
  // The page was closed between starting the engine and leaving: drive on.
  if (area.has('truck.fixed')) void area.wait(1).then(() => area.go('lake-road'));
  else void opening(area);
  void explainBackpack(area);
}

/** The video diary, then the phone. Everything can be touched meanwhile; the story does not hold the player up. */
async function opening(area: Area) {
  await area.wait(1.5);
  area.note('fix_truck', 'Find out what is wrong with the truck.');
  await area.say('intro');
  await area.wait(4);
  if (!area.game.dialogue.busy) await area.say('phone_ring');
  const phone = area.find<{ ringing: boolean }>('phone_state');
  phone.ringing = true;
}

/** The first time the player picks up something worth keeping. The message above the view says the same in fewer words. */
async function explainBackpack(area: Area) {
  if (area.progress.marked('hint.stowed')) return;
  await area.until(() => area.game.player.held.some((p) => p.item));
  await area.wait(0.8);
  await area.until(() => !area.game.dialogue.busy);
  if (!area.progress.marked('hint.stowed')) await area.say('backpack');
}

async function leave(area: Area, shake: (on: boolean) => void, daylight: Daylight) {
  await area.cutscene(async () => {
    area.sound.play('engine');
    shake(true);
    await area.say('try_start');
    shake(false);
    area.sound.ambience('none');
    await area.wait(1.5);
    await skyPulse(area, daylight);
    area.set('pulse.seen');
    area.note('pulse', 'What was that light in the sky?');
    area.note('noise', 'Who are "they", and why do they hate noise?');
    await area.wait(1);
    area.sound.ambience('wind');
    await area.say('after_pulse');
    area.sound.play('engine');
    shake(true);
    area.check('fix_truck');
    area.set('truck.fixed');
    await area.say('drive');
  });
  area.go('lake-road');
}

export function plug(area: Area, name: string, tag: string, color: number, at = new Vector3(), long = false): Prop {
  const height = long ? 0.2 : 0.11;
  const prop = area.prop({ name, tag, cylinder: [0.016, height], at: at.toArray(), color, material: METAL });
  area.decor({ parent: prop.mesh, cylinder: [0.024, 0.025], at: [0, -0.01, 0], color: 0xb9c2c9 });
  return prop;
}

/** The road, the fields and the outside of the shack, on a hazy afternoon. Light and shadow are already in their colours. */
function buildSurroundings(area: Area): Daylight {
  area.outdoors({ sky: HAZE, light: 0.8 });
  // The ground of the engine stays for the physics; the picture of the ground takes its place.
  for (const object of [...area.scene.children]) if (object instanceof Mesh) object.visible = false;
  const fog = area.scene.fog as Fog;
  [fog.near, fog.far] = [25, 620];
  for (const light of area.scene.children) if (light instanceof DirectionalLight) light.position.set(...SUN).multiplyScalar(20);

  const daylight = new Daylight(1, new Vector3(...SUN));
  addGround(area, daylight);
  addSky(area, daylight);
  addPlants(area, daylight);
  const baker = new Baker(SUN, WEATHER);
  shackBlocks(baker);
  const [wood, tin, sheet] = [new Builder(), new Builder(), new Builder(onSheet(PLAIN))];
  drawShack(wood, tin, sheet, baker);
  addVerge(area, wood, sheet, baker, daylight);
  for (const [builder, map] of [[wood, PICTURES.boards], [tin, PICTURES.tin], [sheet, SHEET]] as const) area.scene.add(new Mesh(builder.build(), daylight.paint({ map, side: map === PICTURES.tin ? DoubleSide : FrontSide })));
  // The painted board on the gable comes into view on the way to the house.
  area.zone({ name: 'path', at: [6.2, 1, -3], size: [2.4, 2, 9], once: true, onEnter: () => area.remark('sign') });
  return daylight;
}
