import { Group, Vector3, type PointLight, type Material, type Mesh, type Object3D } from 'three';
import type { Area, V3 } from '../../engine/area';
import { WOOD, type Prop } from '../../engine/physics';
import { CAMP, inland, onDock, THINGS } from './layout';
import { person } from '../../objects/person';
import dad from '../../objects/marshmallow_man.glb?url';
import mom from '../../objects/marshmallow_woman.glb?url';
import camping from '../../objects/camping.glb?url';
import low from './peopleLod.json';
import type { Placed } from './place';

const LOG = { density: 500, bounce: 0.1, friction: 0.8 };
const FULL = { density: 250, bounce: 0.05, friction: 0.8 };
const EMPTY = { density: 40, bounce: 0.2, friction: 0.7 };
/** Kilograms the plate wants: Theo's cooler and one log, or four logs. */
const NEEDED = 12;
/** A place in the camp, measured from between sites 9 and 10. */
const here = (x: number, y: number, z: number): V3 => [CAMP[0] + x, y, CAMP[1] + z];

/** Sites 9 and 10: Theo, who has lost a map, and the Peabodys, who are a little too friendly. */
export function addCamp(area: Area, loose: Placed['loose'], night: boolean, firelight: PointLight | null) {
  const gone = area.has('town.explored');
  const [tent] = THINGS.tent_small;
  const [large] = THINGS.tent_large;
  area.sign({ at: [tent[0] + 1.4, 0.75, tent[1] + 1.9], turn: 20, width: 0.7, height: 0.2, paper: '#2d5a3c', line: 0.075, centred: true }, "THEO'S\n(sorry)");
  area.decor({ box: [0.73, 0.23, 0.015], at: [tent[0] + 1.396, 0.75, tent[1] + 1.889], turn: [0, 20, 0], color: 0x8a6a48 });
  area.solid({ box: [0.05, 0.7, 0.05], at: [tent[0] + 1.38, 0.33, tent[1] + 1.855], color: 0x8a6a48 });
  // His things lie about (camper.ts). The tent of the Peabodys is perfectly empty.
  if (gone) for (const x of [0.75, 0.98]) area.decor({ box: [0.12, 0.2, 0.28], at: [tent[0] + x, 0.1, tent[1] + 1.75], turn: [0, 25, 0], color: 0x5a3d28 });
  area.zone({ name: 'peabody_tent', parent: area.group([large[0], 0, large[1]], large[2]), at: [0, 1, 0], size: [2.4, 2, 2.4], once: true, onEnter: () => area.remark('no_bags') });

  for (let i = 0; i < 6; i++) {
    wear(area.prop({ name: `log_${i + 1}`, tag: 'log', box: [0.4, 0.14, 0.14], at: here(-3.3, 0.07 + 0.14 * Math.floor(i / 3), 0.9 + 0.15 * (i % 3)), color: 0x7a5533, material: LOG }), loose('fire_log'));
  }
  const cooler = (name: string, at: V3, look: string, color: number, material: typeof WOOD) => wear(area.prop({ name, tag: name, box: [0.5, 0.26, 0.32], at, color, material }), loose(look));
  cooler('theo_cooler', here(-3, 0.13, 0), 'cooler_blue', 0x2f5f9e, FULL);
  cooler('peabody_cooler', here(3.2, 0.13, 0.4), 'cooler_red', 0xb23a34, EMPTY);
  bringBack(area);
  addPeople(area, gone, night, loose, firelight);
  addLocker(area, loose, night);
}

/** Shows a drawing in the place of the plain box. */
export function wear(prop: Prop, look: Object3D) {
  const mesh = prop.mesh as Mesh;
  mesh.material = Object.assign((mesh.material as Material).clone(), { visible: false });
  mesh.add(look);
  return prop;
}

/** What lands in the lake or far off in the woods comes back to where it was. */
function bringBack(area: Area) {
  const wet = area.group();
  area.onUpdate(() => {
    for (const prop of area.physics.props) {
      if (prop.held || prop.body.isSleeping()) continue;
      const { x, y, z } = prop.mesh.position;
      const inLake = y < 0.6 && inland(x, z) < -0.1 && !onDock(x, z, 0.15);
      if (inLake) {
        wet.position.set(x, -0.2, z);
        area.sound.play(Math.random() < 0.5 ? 'splash_1' : 'splash_2', wet, 1, 0.8);
      }
      if (inLake || x > 41.5 || x < -63.5 || z < -41 || z > 50) area.physics.sendHome(prop);
    }
  });
}

function addLocker(area: Area, loose: Placed['loose'], night: boolean) {
  const shut = () => area.remark(night ? 'locker_night' : 'locked');
  const solved = area.has('campers.odd');
  // Lift the door by its bar, once the knob above it has been twisted round. The plate holds the latch off.
  const door = area.slider({
    name: 'locker', at: here(0, 1.075, -4.735), slide: [0, 0.47, 0], heavy: 0.5, locked: !solved, start: solved ? 1 : 0,
    onLocked: shut,
    onOpen: () => { if (!area.has('campers.odd')) area.remark('opened'); },
  });
  const panel = loose('locker_door');
  door.part.add(panel);
  area.rooms.track(panel, area.rooms.outside, true);
  area.block({ parent: door.part, box: [0.76, 0.45, 0.03], at: [0, 0, 0] });
  area.block({ parent: door.part, box: [0.3, 0.04, 0.05], at: [0, -0.16, 0.04] });
  const latch = area.crank({
    name: 'latch', parent: door.part, at: [0, 0.165, 0.03], axis: 'z', turns: 0.5, heavy: 0.3, locked: !solved, start: solved ? 1 : 0,
    onLocked: shut,
    onOpen: () => {
      door.locked = false;
      area.sound.play('crack', latch.part);
    },
  });
  area.solid({ parent: latch.part, box: [0.05, 0.05, 0.03], at: [0, 0, 0], color: 0x2f3331 });
  area.solid({ parent: latch.part, box: [0.18, 0.04, 0.03], at: [0, 0, 0.025], color: 0xc9a25a });

  area.solid({ box: [0.08, 2, 0.08], at: here(-0.75, 1, -5.1), color: 0x8a6a48 });
  area.sign({ at: here(-0.85, 1.75, -5.03), width: 0.9, height: 0.5, paper: '#d8cdb0', ink: '#3a2a18', line: 0.085, centred: true }, 'BEAR-PROOF LOCKER\n1. Load the plate.\n2. Twist. 3. Lift.\nBears: no leaning.');

  area.solid({ box: [0.94, 0.54, 0.02], at: here(-0.85, 1.75, -5.045), color: 0x8a6a48 });

  const plate = area.pad({
    name: 'plate', at: here(0, 0, -4.4), size: [0.7, 0.55], weight: NEEDED,
    onPress: () => {
      if (night) return;
      latch.locked = false;
      if (!area.has('campers.odd')) area.remark('unlatched');
    },
    // Unloaded, the door drops and latches again. Once the map is out it no longer matters.
    onRelease: () => {
      if (area.has('campers.odd')) return;
      latch.locked = door.locked = true;
      latch.moveTo(0);
      door.moveTo(0);
    },
  });

  // Say why nothing happens, once for each reason, after the thing has had a moment to settle.
  const said = new Set<string>();
  let waiting = 0;
  area.onUpdate((dt) => {
    waiting = plate.props.length && !plate.pressed ? waiting + dt : 0;
    if (night || waiting < 0.6 || area.game.dialogue.busy) return;
    const why = plate.props.some((p) => p.tag === 'peabody_cooler') ? 'too_light' : 'more_weight';
    if (!said.has(why)) area.remark(why);
    said.add(why);
  });

  if (solved) return;
  const map = area.page(
    { name: 'theo_map', at: here(0, 0.848, -4.98), turn: [-90, 0, 0] },
    "THEO'S MAP\n\nScout camp: by the dock\nFire tower: on the ridge\n\nSaturday: J. !!!",
  );
  map.onGrab = () => {
    if (area.has('campers.odd')) return;
    area.set('campers.odd');
    area.check('camp_locker');
    area.note('camp_places', "Theo's map shows the scout camp and the fire tower.");
    area.note('peabodys', "Why won't the Peabodys' marshmallow cook?");
    area.note('camp_truck', 'Drive the truck into town, or walk up the road.');
    void area.say('map');
  };
}

function addPeople(area: Area, gone: boolean, night: boolean, loose: Placed['loose'], firelight: PointLight | null) {
  if (!gone) {
    let thanked = false;
    let met = area.has('camper.met');
    let greeted = false;
    let asked = false;
    const theo = area.character({
      drawn: person(area, camping, !night, night, { lowDetail: low.camping, firelight: night ? firelight : null }).drawn, notices: night,
      who: 'camper', at: here(-1.9, 0, -1.2), turn: 90,
      onTalk: async () => {
        const first = !met;
        if (!met) {
          met = true;
          await area.say('theo_hello');
          const answer = await area.choose(['I arm-wrestled one.', 'No. Never.']);
          area.progress.tell(answer === 0 ? 'tall' : 'straight', 'ARM-WRESTLED A GHOST');
          await area.say(answer === 0 ? 'theo_tall' : 'theo_straight');
          area.set('camper.met');
        }
        if (night) {
          if (area.marked('checked_in')) return area.say('theo_night');
          await area.say(asked ? 'theo_bev_again' : 'theo_bev');
          asked = true;
          area.check('ask_fire');
          area.note('washroom', 'Bev went to fix the light of the washroom, back toward the office.');
          return;
        }
        if (area.progress.marked('dream.woke') && !area.marked('told_dream')) {
          const choice = await area.choose([area.script.theo_dream[0].text, 'Ask about the food locker.']);
          if (choice === 0) {
            await area.say('theo_dream');
            area.mark('told_dream');
            return;
          }
        }
        greeted ||= first;
        if (area.has('campers.odd') && !thanked) {
          thanked = true;
          await area.say('theo_thanks');
        } else if (!greeted && !area.has('campers.odd')) {
          greeted = true;
          await area.say('theo_morning');
          await area.say('theo_locker');
        } else await area.say('theo_locker');
      },
    });
    if (!night) theo.group.add(loose('camp_chair', 90));
  }

  // The same things in the same order, whoever is asked.
  const lines = night ? ['peabody_hello', 'peabody_bev', 'peabody_light'] : ['peabody_day', 'peabody_day_again'];
  let heard = 0;
  const greet = async () => {
    await area.say(lines[Math.min(heard, lines.length - 1)]);
    heard++;
  };
  for (const [who, z, turn] of [['camper_dad', -1.75, -76], ['camper_mom', -0.35, -118]] as const) {
    const father = who === 'camper_dad';
    const stick = new Group();
    const campPosition = new Vector3(...here(1.75, 0, z));
    const [xFire, zFire] = THINGS.fire_stones[0];
    const tip = new Vector3(xFire + 0.13, 0.57, zFire + (father ? -0.11 : 0.11));
    const length = 1.48;
    area.decor({ parent: stick, cylinder: [0.008, length + 0.14], at: [0, 0, length / 2 - 0.07], turn: [90, 0, 0], color: 0x795035 });
    const mallow = area.decor({ parent: stick, cylinder: [0.029, 0.056], at: [0, 0, length], turn: [90, 0, 0], color: 0xfbfaf5, glow: 0.35 });
    area.selectable({ name: `${who}.marshmallow`, object: mallow, label: 'Look at the marshmallow', action: () => area.remark('marshmallow') });
    const camper = person(area, father ? dad : mom, false, night, {
      lowDetail: father ? low.marshmallow_man : low.marshmallow_woman,
      scale: father ? 1 : 0.93, phase: father ? 0 : 2.4, followSpeaker: true,
      firelight: night ? firelight : null, reach: 2,
      onReady(root) {
        root.add(stick);
        const hand = root.getObjectByName('handL')!;
        return time => {
          // A roasting stick is thinner than a pixel at this distance.
          stick.visible = campPosition.distanceToSquared(area.game.player.head()) < 38 ** 2;
          if (!stick.visible) return;
          hand.localToWorld(stick.position.set(0.043, -0.055, 0.008));
          root.worldToLocal(stick.position);
          stick.lookAt(tip);
          if (night) stick.rotateZ(Math.PI * Math.sin(Math.PI * time / 6) ** 16);
        };
      },
    });
    camper.play(night ? 'roast' : 'welcome');
    area.character({ who, at: here(1.75, 0, z), turn, onTalk: greet, notices: false, drawn: camper.drawn });
  }
}
