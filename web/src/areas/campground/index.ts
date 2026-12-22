import { Vector3 } from 'three';
import type { Area, V3 } from '../../engine/area';
import { WOOD } from '../../engine/physics';
import { parkTruck } from '../../truck';

const LOG = { density: 500, bounce: 0.1, friction: 0.8 };
const FULL = { density: 250, bounce: 0.05, friction: 0.8 };
const EMPTY = { density: 40, bounce: 0.2, friction: 0.7 };
/** Kilograms the plate wants: Theo's cooler and one log, or four logs. */
const NEEDED = 12;

/** Area 3. Theo's map is in the bear-proof locker, which opens only while the plate in front of it is loaded. */
export default function build(area: Area) {
  area.outdoors({ sky: 0x6d6f95, ground: 0x59634a, fog: 60, light: 0.6 });
  area.start = { at: [0, 0, 5], turn: 0 };
  parkTruck(area, [-2, 0, 5.8]);
  const gone = area.has('town.explored');
  buildCamp(area, gone);
  buildLocker(area);
  buildPeople(area, gone);
  buildWayOut(area);

  if (!area.has('campers.odd')) area.note('camp_locker', 'Get the food locker by the tents open.');
  if (gone) void area.wait(2).then(() => area.remark('theo_gone'));
  else if (!area.has('camper.met')) void area.wait(1.5).then(() => area.remark('arrive'));
}

function buildCamp(area: Area, gone: boolean) {
  area.decor({ cylinder: [6.5, 0.02], at: [0, 0, -2], color: 0x776a55 });
  area.decor({ box: [1.4, 0.02, 9], at: [2.6, 0.006, -8], color: 0x72695a });

  // Fire.
  area.solid({ cylinder: [0.45, 0.25], at: [0, 0.125, -1], color: 0x55524d });
  for (const turn of [0, 60, 120]) area.decor({ box: [0.7, 0.09, 0.09], at: [0, 0.29, -1], turn: [0, turn, 0], color: 0x3d2c1f });
  area.decor({ ball: 0.16, at: [0, 0.42, -1], color: 0xff8a2a, glow: 1 });
  area.decor({ ball: 0.09, at: [0.03, 0.6, -1], color: 0xffc040, glow: 1 });
  area.lamp([0, 0.9, -1], { color: 0xffa050, strength: 5, reach: 8 });

  // Theo's tent is a mess. The Peabodys' is perfectly empty.
  tent(area, [-4.2, 0, -3.4], 0x5b8f5a);
  tent(area, [4.6, 0, -2.6], 0xd0b06a);
  area.decor({ box: [0.6, 0.12, 1.5], at: [-4.35, 0.06, -3.5], turn: [0, 12, 0], color: 0xa0524a });
  for (const [x, z] of [[-3.7, -2.5], [-4.6, -2.1], [-3.3, -3]]) area.decor({ box: [0.09, 0.05, 0.22], at: [x, 0.035, z], turn: [0, x * 70, 0], color: 0xd9d4c4 });
  if (gone) for (const x of [-3.9, -3.65]) area.decor({ box: [0.14, 0.2, 0.28], at: [x, 0.1, -1.9], color: 0x5a3d28 });
  area.zone({ name: 'peabody_tent', at: [4.6, 1, -1.2], size: [2, 2, 1.6], once: true, onEnter: () => area.remark('no_bags') });
  area.sign({ at: [-4.2, 1.35, -2.4], width: 0.8, height: 0.22, paper: '#2d5a3c', line: 0.09, centred: true }, "THEO'S\n(sorry)");

  // Things to load the plate with.
  for (let i = 0; i < 6; i++) {
    area.prop({ name: `log_${i + 1}`, tag: 'log', box: [0.4, 0.14, 0.14], at: [-3.3, 0.07 + 0.14 * Math.floor(i / 3), 0.9 + 0.15 * (i % 3)], color: 0x7a5533, material: LOG });
  }
  cooler(area, 'theo_cooler', [-3, 0.13, 0], 0x4f7fa8, FULL);
  cooler(area, 'peabody_cooler', [3.2, 0.13, 0.4], 0xb5483c, EMPTY);

  // Anything thrown far into the woods comes back.
  area.onUpdate(() => {
    for (const prop of area.physics.props) {
      const { x, z } = prop.mesh.position;
      if (!prop.held && Math.hypot(x, z + 2) > 11) area.physics.sendHome(prop);
    }
  });

  const trees: [number, number][] = [];
  for (let i = 0; i < 64; i++) {
    const angle = (i / 64) * Math.PI * 2;
    const far = 11 + ((i * 7) % 5);
    const [x, z] = [Math.sin(angle) * far, Math.cos(angle) * far - 2];
    if (!(z < -8 && x > 0.5 && x < 5)) trees.push([x, z]);
  }
  area.trees(trees, { color: 0x3f5143 });
}

function tent(area: Area, [x, , z]: V3, color: number) {
  for (const side of [-1, 1]) area.solid({ box: [0.05, 1.5, 1.9], at: [x + side * 0.53, 0.53, z], turn: [0, 0, side * 45], color });
  area.solid({ box: [1.3, 0.7, 0.05], at: [x, 0.35, z - 0.93], color });
}

function cooler(area: Area, name: string, at: V3, color: number, material: typeof WOOD) {
  const prop = area.prop({ name, tag: name, box: [0.5, 0.26, 0.32], at, color, material });
  area.decor({ parent: prop.mesh, box: [0.52, 0.05, 0.34], at: [0, 0.11, 0], color: 0xeeeae0 });
  return prop;
}

function buildLocker(area: Area) {
  const STEEL = 0x66706a;
  const solved = area.has('campers.odd');
  for (const x of [-0.34, 0.34]) area.solid({ box: [0.08, 0.82, 0.45], at: [x, 0.41, -5], color: 0x4a4f4c });
  area.solid({ box: [0.8, 0.05, 0.5], at: [0, 0.825, -5], color: STEEL });
  area.solid({ box: [0.8, 0.05, 0.5], at: [0, 1.325, -5], color: STEEL });
  for (const x of [-0.385, 0.385]) area.solid({ box: [0.03, 0.45, 0.5], at: [x, 1.075, -5], color: STEEL });
  area.solid({ box: [0.74, 0.45, 0.03], at: [0, 1.075, -5.235], color: STEEL });

  // Lift the door by its bar, once the knob above it has been twisted round. The plate holds the latch off.
  const door = area.slider({
    name: 'locker', at: [0, 1.075, -4.735], slide: [0, 0.47, 0], heavy: 0.5, locked: !solved, start: solved ? 1 : 0,
    onLocked: () => area.remark('locked'),
    onOpen: () => { if (!area.has('campers.odd')) area.remark('opened'); },
  });
  area.solid({ parent: door.part, box: [0.76, 0.45, 0.03], at: [0, 0, 0], color: 0x88938b });
  area.solid({ parent: door.part, box: [0.3, 0.04, 0.05], at: [0, -0.16, 0.04], color: 0x2f3331 });
  const latch = area.crank({
    name: 'latch', parent: door.part, at: [0, 0.07, 0.04], axis: 'z', turns: 0.5, heavy: 0.3, locked: !solved, start: solved ? 1 : 0,
    onLocked: () => area.remark('locked'),
    onOpen: () => {
      door.locked = false;
      area.sound.play('crack', latch.part);
    },
  });
  area.solid({ parent: latch.part, box: [0.05, 0.05, 0.03], at: [0, 0, 0], color: 0x2f3331 });
  area.solid({ parent: latch.part, box: [0.18, 0.04, 0.03], at: [0, 0, 0.025], color: 0xc9a25a });

  area.solid({ box: [0.07, 2, 0.07], at: [-0.75, 1, -5.1], color: 0x6a5a45 });
  area.sign({ at: [-0.85, 1.75, -5.03], width: 0.9, height: 0.5, paper: '#d8cdb0', ink: '#3a2a18', line: 0.085, centred: true }, 'BEAR-PROOF LOCKER\n1. Load the plate.\n2. Twist. 3. Lift.\nBears: no leaning.');

  const plate = area.pad({
    name: 'plate', at: [0, 0, -4.4], size: [0.7, 0.55], weight: NEEDED,
    onPress: () => {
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
    if (waiting < 0.6 || area.game.dialogue.busy) return;
    const why = plate.props.some((p) => p.tag === 'peabody_cooler') ? 'too_light' : 'more_weight';
    if (!said.has(why)) area.remark(why);
    said.add(why);
  });

  if (solved) return;
  const map = area.page(
    { name: 'theo_map', at: [0, 0.854, -4.98], turn: [-90, 0, 0] },
    "THEO'S MAP\n\nScout camp: by the dock\nFire tower: on the ridge\n\nSaturday: J. !!!",
  );
  map.onGrab = () => {
    if (area.has('campers.odd')) return;
    area.set('campers.odd');
    area.check('camp_locker');
    area.note('camp_places', "Theo's map shows the scout camp and the fire tower.");
    area.note('peabodys', "Why won't the Peabodys' marshmallow cook?");
    void area.say('map');
  };
}

function buildPeople(area: Area, gone: boolean) {
  if (!gone) {
    let thanked = false;
    let met = area.has('camper.met');
    area.character({
      who: 'camper', at: [-1.9, 0, -1.2], turn: 90,
      onTalk: async () => {
        if (!met) {
          met = true;
          await area.say('theo_hello');
          const answer = await area.choose(['I arm-wrestled one.', 'No. Never.']);
          area.progress.tell(answer === 0 ? 'tall' : 'straight', 'ARM-WRESTLED A GHOST');
          await area.say(answer === 0 ? 'theo_tall' : 'theo_straight');
          area.set('camper.met');
        } else if (area.has('campers.odd') && !thanked) {
          thanked = true;
          await area.say('theo_thanks');
        } else await area.say('theo_locker');
      },
    });
  }

  let greeted = false;
  const greet = async () => {
    await area.say(greeted ? 'peabody_light' : 'peabody_hello');
    greeted = true;
  };
  for (const [who, z] of [['camper_dad', -1.6], ['camper_mom', -0.5]] as const) {
    const person = area.character({ who, at: [1.8, 0, z], turn: -90, onTalk: greet, notices: false });
    // A stick held out over the fire.
    area.decor({ parent: person.group, box: [0.02, 0.02, 1.2], at: [-0.15, 0.85, 0.65], turn: [20, -8, 0], color: 0x5a4330 });
    const mallow = area.decor({ parent: person.group, cylinder: [0.035, 0.07], at: [-0.23, 0.65, 1.22], color: 0xfbfaf5, glow: 0.35 });
    area.selectable({ name: `${who}.marshmallow`, object: mallow, label: 'Look at the marshmallow', action: () => area.remark('marshmallow') });
  }
}

function buildWayOut(area: Area) {
  area.solid({ box: [0.09, 1.5, 0.09], at: [3.7, 0.75, -6.6], color: 0x6a5a45 });
  area.sign({ at: [3.7, 1.55, -6.54], width: 0.9, height: 0.35, paper: '#2d5a3c', line: 0.12, centred: true }, 'MAIN STREET ↑');
  let leaving = false;
  area.zone({
    name: 'way_out', at: new Vector3(2.6, 1, -8.5).toArray(), size: [3.5, 2, 1.6],
    onEnter: () => {
      if (leaving) return;
      if (!area.has('camper.met') || !area.has('campers.odd')) return area.remark('not_yet');
      leaving = true;
      area.go('main-street');
    },
  });
}
