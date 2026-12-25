import { AdditiveBlending, Group, Mesh, PlaneGeometry, ShaderMaterial, type Object3D } from 'three';
import type { Area, V3 } from '../../engine/area';
import { WOOD, type Prop } from '../../engine/physics';
import { CAMP, inland, onDock, THINGS } from './layout';
import type { Night } from './night';
import type { Placed } from './place';
import { PICTURES } from './pictures';

const LOG = { density: 500, bounce: 0.1, friction: 0.8 };
const FULL = { density: 250, bounce: 0.05, friction: 0.8 };
const EMPTY = { density: 40, bounce: 0.2, friction: 0.7 };
/** Kilograms the plate wants: Theo's cooler and one log, or four logs. */
const NEEDED = 12;
/** A place in the camp, measured from between sites 9 and 10. */
const here = (x: number, y: number, z: number): V3 => [CAMP[0] + x, y, CAMP[1] + z];

/** Sites 9 and 10: Theo, who has lost a map, and the Peabodys, who are a little too friendly. */
export function addCamp(area: Area, loose: Placed['loose'], night: boolean) {
  const gone = area.has('town.explored');
  const [tent] = THINGS.tent_small;
  const [large] = THINGS.tent_large;
  area.sign({ at: [tent[0] + 1.4, 0.75, tent[1] + 1.9], turn: 20, width: 0.7, height: 0.2, paper: '#2d5a3c', line: 0.075, centred: true }, "THEO'S\n(sorry)");
  area.decor({ box: [0.73, 0.23, 0.015], at: [tent[0] + 1.396, 0.75, tent[1] + 1.889], turn: [0, 20, 0], color: 0x8a6a48 });
  area.solid({ box: [0.05, 0.7, 0.05], at: [tent[0] + 1.38, 0.33, tent[1] + 1.855], color: 0x8a6a48 });
  // His things lie about. The tent of the Peabodys is perfectly empty.
  for (const [x, z, turn] of [[1.5, 1.2, 40], [0.7, 2.1, 100], [2, 0.7, -20], [1.1, 2.6, 160]]) area.decor({ box: [0.08, 0.035, 0.2], at: [tent[0] + x, 0.016, tent[1] + z], turn: [0, turn, 0], color: 0xd9d4c4 });
  if (gone) for (const x of [0.75, 0.98]) area.decor({ box: [0.12, 0.2, 0.28], at: [tent[0] + x, 0.1, tent[1] + 1.75], turn: [0, 25, 0], color: 0x5a3d28 });
  area.zone({ name: 'peabody_tent', parent: area.group([large[0], 0, large[1]], large[2]), at: [0, 1, 0], size: [2.4, 2, 2.4], once: true, onEnter: () => area.remark('no_bags') });

  for (let i = 0; i < 6; i++) {
    wear(area.prop({ name: `log_${i + 1}`, tag: 'log', box: [0.4, 0.14, 0.14], at: here(-3.3, 0.07 + 0.14 * Math.floor(i / 3), 0.9 + 0.15 * (i % 3)), color: 0x7a5533, material: LOG }), loose('fire_log'));
  }
  const cooler = (name: string, at: V3, look: string, color: number, material: typeof WOOD) => wear(area.prop({ name, tag: name, box: [0.5, 0.26, 0.32], at, color, material }), loose(look));
  cooler('theo_cooler', here(-3, 0.13, 0), 'cooler_blue', 0x2f5f9e, FULL);
  cooler('peabody_cooler', here(3.2, 0.13, 0.4), 'cooler_red', 0xb23a34, EMPTY);
  bringBack(area);
  addPeople(area, gone, night);
  addLocker(area, loose, night);
}

/** Shows a drawing in the place of the plain box. */
export function wear(prop: Prop, look: Object3D) {
  const mesh = prop.mesh as Mesh;
  mesh.material = Object.assign((mesh.material as ShaderMaterial).clone(), { visible: false });
  mesh.add(look);
  return prop;
}

/** What lands in the lake or far off in the woods comes back to where it was. */
function bringBack(area: Area) {
  const wet = area.group();
  area.onUpdate(() => {
    for (const prop of area.physics.props) {
      if (prop.held) continue;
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

/** A fire that burns: flames that are always turned to the eyes, a light, and its crackle. */
export function addFire(area: Area, [x, z]: [number, number], size = 1, light = true, night?: Night) {
  const place = area.group([x, 0.1, z]);
  const paint = new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { fine: { value: PICTURES.fine }, time: { value: x } },
    vertexShader: `varying vec2 vAt; void main() {
      vAt = uv;
      vec3 foot = modelMatrix[3].xyz;
      vec2 to = normalize(cameraPosition.xz - foot.xz);
      vec3 world = foot + vec3(position.x * to.y, position.y, -position.x * to.x);
      gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
    }`,
    fragmentShader: `uniform sampler2D fine; uniform float time; varying vec2 vAt; void main() {
      float a = texture2D(fine, vAt * vec2(0.21, 0.13) - vec2(0.02 * time, time * 0.21)).b;
      float b = texture2D(fine, vAt * vec2(0.43, 0.22) + vec2(0.31, -time * 0.34)).g;
      float side = abs(vAt.x - 0.5 + (a - 0.5) * 0.7 * vAt.y) * 2.0;
      float body = (1.0 - vAt.y) * 1.25 - side * 1.25 + (a + b - 1.0) * 1.5 * (0.35 + vAt.y);
      float heat = smoothstep(0.05, 0.75, body) * smoothstep(0.0, 0.07, vAt.y);
      gl_FragColor = vec4(vec3(1.0, 0.16 + 0.46 * heat, 0.01 + 0.22 * heat * heat) * heat * 1.1, 1.0);
      #include <colorspace_fragment>
    }`,
  });
  const flames = new Mesh(new PlaneGeometry(0.75 * size, 0.85 * size).translate(0, 0.42 * size, 0), paint);
  flames.renderOrder = 14;
  flames.frustumCulled = false;
  place.add(flames);
  // At night the light comes from low in the flames, so that faces are lit from below.
  const lamp = light ? area.lamp([x, night ? 0.4 : 0.8, z], { color: night ? 0xff8a3a : 0xffa050, strength: 3, reach: night ? 9 : 6 }) : null;
  const glow = night?.glow([x, 0.55, z], 0xff8c3c, 0, 12);
  const crackle = area.loop('fire', place, 1.8);
  area.onUpdate((dt) => {
    const t = paint.uniforms.time.value += dt;
    crackle.set(0.55 * size, 1.05);
    if (!night) return;
    const flicker = 1 + 0.1 * Math.sin(t * 9.1) + 0.09 * Math.sin(t * 14.7 + 1) + 0.12 * Math.sin(t * 3.3) * Math.sin(t * 5.9);
    glow!.power = 3.4 * size * flicker;
    if (lamp) {
      lamp.intensity = 7 * flicker;
      lamp.position.set(x + 0.05 * Math.sin(t * 7.3), 0.4 + 0.04 * Math.sin(t * 11), z + 0.05 * Math.cos(t * 6.1));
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
  door.part.add(loose('locker_door'));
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

function addPeople(area: Area, gone: boolean, night: boolean) {
  if (!gone) {
    let thanked = false;
    let met = area.has('camper.met');
    let greeted = false;
    let asked = false;
    area.character({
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
  }

  // The same things in the same order, whoever is asked.
  const lines = night ? ['peabody_hello', 'peabody_bev', 'peabody_light'] : ['peabody_day', 'peabody_day_again'];
  let heard = 0;
  const greet = async () => {
    await area.say(lines[Math.min(heard, lines.length - 1)]);
    heard++;
  };
  for (const [who, z, turn] of [['camper_dad', -1.75, -76], ['camper_mom', -0.35, -118]] as const) {
    const person = area.character({ who, at: here(1.75, 0, z), turn, onTalk: greet, notices: false, pose: 'hold' });
    // A stick held out over the fire.
    const stick = new Group();
    person.group.add(stick);
    area.decor({ parent: stick, box: [0.014, 0.014, 1.2], at: [0, 0.83, 0.8], turn: [14, 0, 0], color: 0x5a4330 });
    const mallow = area.decor({ parent: stick, cylinder: [0.028, 0.05], at: [0, 0.69, 1.38], turn: [104, 0, 0], color: 0xfbfaf5, glow: 0.35 });
    area.selectable({ name: `${who}.marshmallow`, object: mallow, label: 'Look at the marshmallow', action: () => area.remark('marshmallow') });
  }
}
