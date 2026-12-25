import { DirectionalLight, DoubleSide, FrontSide, Mesh, Vector3, type Fog } from 'three';
import type { Area, V3 } from '../../engine/area';
import { Baker } from '../../engine/bake';
import { Builder } from '../../engine/build';
import { Daylight } from '../../engine/paint';
import { METAL, type Prop } from '../../engine/physics';
import { SHEET } from '../../truck';
import { LOCK, onSheet, PLAIN } from '../../truckLook';
import { drawKey, drawLock } from '../../objects/truckParts';
import { OBJECTS, objectPaint } from '../../objects/sheet';
import { addGround } from './ground';
import { buildHouse } from './house';
import { HAZE, LAYOUT, SUN, WEATHER } from './layout';
import { PICTURES } from './pictures';
import { addPlants } from './plants';
import { skyPulse } from './pulse';
import { drawShack, meter, shackBlocks } from './shack';
import { addSky } from './sky';
import { buildTruck, RING } from './truck';
import { addVane } from './vane';
import { addVerge } from './verge';
import { addWildlife } from './wildlife';
import { Wind } from './wind';

const [tx, tz] = LAYOUT.truck;
/** As far as Wally walks along the road: just past the green sign, and a little way back. */
const TO_LAKE = LAYOUT.sign[1] - 1.5;
const TO_HOME = 21;
const REASONS = 4;
const BREEZE = 0.15;

/** Area 1. The truck dies on the way to Crater Lake, and the only spare spark plug is in a boarded-up house. */
export default function build(area: Area) {
  const daylight = buildSurroundings(area);
  area.start = { at: [3.1, 0, 5.2], turn: -6 };
  // The truck's own plugs. The third one is cracked.
  const old = plug(area, 'old_plug', 'plug', 'burnt_plug');
  const truck = buildTruck(area, [tx, 0, tz], old, { daylight, sun: SUN, weather: WEATHER });
  buildHouse(area);

  // The key, right of the steering wheel, for whoever opens the driver's door. Turn it clockwise; it springs back.
  const lock: V3 = [tx + LOCK[0], LOCK[1], tz + LOCK[2]];
  const slot = new Mesh(drawLock().build(), objectPaint());
  slot.position.set(...lock);
  area.scene.add(slot);
  const key = area.crank({
    name: 'ignition_key', at: [lock[0], lock[1], lock[2] + 0.01], axis: 'z', turns: -0.25, returns: true,
    onOpen: () => {
      if (area.has('truck.fixed') || area.game.player.locked) return;
      if (!truck.plugHole.prop || truck.plugHole.prop === old) return area.remark('not_yet');
      if (!truck.thread.tight) return area.remark('not_tight');
      if (truck.hood.open) return area.remark('hood_open');
      key.locked = true;
      void leave(area, truck.shake, daylight);
    },
  });
  key.part.add(new Mesh(drawKey().build(), objectPaint()));
  area.block({ parent: key.part, box: [0.022, 0.048, 0.1], at: [0, 0, 0.055] });
  // The page was closed between starting the engine and leaving: drive on.
  if (area.has('truck.fixed')) void area.wait(1).then(() => area.go('lake-road'));
  else void opening(area);
  addLimits(area);
  void explainBackpack(area);
}

/** The video diary, then the phone. Everything can be touched meanwhile; the story does not hold the player up. */
async function opening(area: Area) {
  await area.wait(1.5);
  area.note('fix_truck', 'Find out what is wrong with the truck.');
  await area.say('intro');
  await area.wait(4);
  await area.until(() => !area.game.dialogue.busy);
  const phone = area.find<{ ringing: boolean }>('phone_state');
  phone.ringing = true;
  // It is heard ringing before Wally says so.
  await area.wait(RING + 0.3);
  if (phone.ringing) area.remark('phone_ring');
}

/** Wally will not walk to the lake, and not home either. He has another reason each time. */
function addLimits(area: Area) {
  for (const [name, z, inward] of [['too_far_lake', TO_LAKE, 1], ['too_far_home', TO_HOME, -1]] as const) {
    let times = 0;
    area.edge({ box: [40, 8, 1], at: [5, 4, z - inward * 0.5] });
    const edge = area.zone({
      name, at: [5, 1, z + inward * 0.6], size: [40, 3, 1.2],
      onEnter: () => void area.until(() => !area.game.dialogue.busy).then(() => {
        if (edge.inside.has('player')) void area.say(`${name}_${(times++ % REASONS) + 1}`);
      }),
    });
  }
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
    // Not a breath of wind, and not a cricket.
    const wind = area.find<Wind>('wind');
    wind.still(true);
    await area.wait(1.5);
    await skyPulse(area, daylight);
    area.set('pulse.seen');
    area.note('pulse', 'What was that light in the sky?');
    area.note('noise', 'Who are "they", and why do they hate noise?');
    await area.wait(1);
    area.sound.ambience('wind', BREEZE);
    wind.still(false);
    await area.say('after_pulse');
    area.sound.play('engine');
    shake(true);
    area.check('fix_truck');
    area.set('truck.fixed');
    await area.say('drive');
  });
  area.go('lake-road');
}

export function plug(area: Area, name: string, tag: string, look: 'plug' | 'long_plug' | 'burnt_plug', at = new Vector3()): Prop {
  return area.prop({ name, tag, dress: look, cylinder: [0.016, look === 'long_plug' ? 0.2 : 0.11], at: at.toArray(), color: 0xe8e4d4, material: METAL });
}

/** The road, the fields and the outside of the shack, on a hazy afternoon. Light and shadow are already in their colours. */
function buildSurroundings(area: Area): Daylight {
  area.outdoors({ sky: HAZE, light: 0.8 });
  // The gusts are heard on top of the wind that always blows.
  area.sound.ambience('wind', BREEZE);
  const wind = new Wind(area);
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
  addVane(area, wind, daylight);
  addWildlife(area, wind);
  for (const [builder, map] of [[wood, PICTURES.boards], [tin, PICTURES.tin], [sheet, SHEET]] as const) area.scene.add(new Mesh(builder.build(), daylight.paint({ map, side: map === PICTURES.tin ? DoubleSide : FrontSide })));
  const [works, glass] = meter(baker);
  area.scene.add(new Mesh(works.build(), daylight.paint({ map: OBJECTS, gloss: true })), new Mesh(glass.build(), daylight.paint({ map: OBJECTS, gloss: true, transparent: true, opacity: 0.28 })));
  // The painted board on the gable comes into view on the way to the house.
  area.zone({ name: 'path', at: [6.2, 1, -3], size: [2.4, 2, 9], once: true, onEnter: () => area.remark('sign') });
  return daylight;
}
