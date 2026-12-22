import { Vector3 } from 'three';
import type { Area } from '../../engine/area';
import { METAL, type Prop } from '../../engine/physics';
import { buildHouse } from './house';
import { buildTruck } from './truck';
import { skyPulse } from './pulse';

const ROAD_X = 0;

/** Area 1. The truck dies on the way to Crater Lake, and the only spare spark plug is in a boarded-up house. */
export default function build(area: Area) {
  area.outdoors({ sky: 0x5a6a86, ground: 0x565e4c, fog: 80, light: 0.62 });
  area.start = { at: [2.6, 0, -4.6], turn: 125 };
  buildSurroundings(area);
  // The truck's own plugs. The third one is cracked.
  const old = plug(area, 'old_plug', 'plug', 0x2b2622);
  const truck = buildTruck(area, [0.2, 0, -1.5], old);
  buildHouse(area, [15, 0, -9]);

  // The key, on the steering column. Turn it clockwise; it springs back.
  area.decor({ box: [0.07, 0.2, 0.05], at: [0.86, 1.1, -2.15], color: 0x3a3a3c });
  const key = area.crank({
    name: 'ignition_key', at: [0.86, 1.14, -2.1], axis: 'z', turns: -0.25, returns: true,
    onOpen: () => {
      if (area.has('truck.fixed') || area.game.player.locked) return;
      if (!truck.plugHole.prop || truck.plugHole.prop === old) return area.remark('not_yet');
      if (!truck.thread.tight) return area.remark('not_tight');
      if (truck.hood.open) return area.remark('hood_open');
      key.locked = true;
      void leave(area, truck.shake);
    },
  });
  area.solid({ parent: key.part, box: [0.02, 0.07, 0.05], at: [0, 0, 0.03], color: 0xd9b26a });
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

async function leave(area: Area, shake: (on: boolean) => void) {
  await area.cutscene(async () => {
    area.sound.play('engine');
    shake(true);
    await area.say('try_start');
    shake(false);
    area.sound.ambience('none');
    await area.wait(1.5);
    await skyPulse(area);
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

function buildSurroundings(area: Area) {
  area.decor({ box: [6, 0.02, 220], at: [ROAD_X - 1.6, 0, 0], color: 0x7c7466 });
  // Dirt path from the truck to the porch.
  area.decor({ box: [6.6, 0.02, 1.4], at: [4.6, 0.002, -5.2], color: 0x72695a });
  area.decor({ box: [4.4, 0.02, 1.3], at: [9.2, 0.003, -6.7], turn: [0, -42, 0], color: 0x72695a });
  // Wheat on the other side of the road, and hills toward the lake.
  area.decor({ box: [40, 0.7, 90], at: [-26, 0.35, -10], color: 0x9c8b52 });
  for (const [x, z, size] of [[-60, -95, 46], [5, -120, 60], [70, -100, 50]]) area.decor({ ball: size, at: [x, -size * 0.62, z], color: 0x3c4759 });
  const trees: [number, number][] = [];
  for (let i = 0; i < 70; i++) {
    const x = 6 + ((i * 7.3) % 46);
    const z = -46 + ((i * 11.9) % 78);
    if (Math.hypot(x - 15, z + 9) > 11 && Math.abs(z + 5.2) > 3) trees.push([x, z]);
  }
  area.trees(trees, { color: 0x46543f });

  area.solid({ box: [0.09, 1.3, 0.09], at: [5.2, 0.65, -7], color: 0x6a5a45 });
  area.sign({ at: [5.2, 1.35, -6.94], turn: 20, width: 0.9, height: 0.45, paper: '#d8cdb0', ink: '#7a1f14', line: 0.13, handwritten: true, centred: true }, 'GO AWAY\nplease');
  area.zone({ name: 'path', at: [6, 1, -5.2], size: [2, 2, 5], once: true, onEnter: () => area.remark('sign') });

  area.solid({ box: [0.12, 1.4, 0.12], at: [-5.4, 0.7, -9], color: 0x6a5a45 });
  area.sign({ at: [-5.4, 1.6, -8.9], width: 1.5, height: 0.5, paper: '#2d5a3c', line: 0.16, centred: true }, 'CRATER LAKE 9 mi');
}
