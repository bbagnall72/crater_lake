import type { Area } from '../../engine/area';
import { METAL, RUBBER, TIN, type Prop } from '../../engine/physics';

const DROP_COUNT = 10;
const MOST_DROPPED = 100;
const BENCH = { x: 0, z: -1.1, top: 0.85 };

/** One of every shared part, for checking scale, movement and physics in the headset. Not part of the story. */
export default function build(area: Area) {
  area.outdoors();
  area.start = { at: [0, 0, 0.2], turn: 0 };
  area.decor({ box: [5, 0.02, 200], at: [-4.5, 0, 0], color: 0x9a948a });
  area.trees(Array.from({ length: 40 }, (_, i): [number, number] => {
    // Spaced by the golden angle, so the trees look scattered but are the same on every visit.
    const [angle, distance] = [i * 2.4, 13 + i * 0.9];
    return [Math.cos(angle) * distance, Math.sin(angle) * distance];
  }).filter(([x]) => Math.abs(x + 4.5) > 4));

  const { x, z, top } = BENCH;
  area.solid({ box: [1.3, 0.06, 0.55], at: [x, top - 0.03, z], color: 0xa39d92 });
  for (const side of [-0.55, 0.55]) area.solid({ box: [0.08, top - 0.06, 0.45], at: [x + side, (top - 0.06) / 2, z], color: 0x8d877d });
  const crate = (name: string, dx: number, level: number) => area.prop({ name, box: [0.14, 0.14, 0.14], at: [x + dx, top + 0.14 * (level + 0.5), z], color: 0xd98032 });
  crate('crate.low', -0.45, 0);
  crate('crate.high', -0.45, 1);
  crate('crate.single', -0.25, 0);
  area.prop({ name: 'plug', tag: 'plug', cylinder: [0.025, 0.14], at: [x, top + 0.07, z], color: 0xe8e4d4, material: METAL });
  area.prop({ name: 'ball', ball: 0.06, at: [x + 0.18, top + 0.06, z], color: 0x3f7fa6, material: RUBBER });
  area.prop({ name: 'can', box: [0.2, 0.28, 0.12], at: [x + 0.42, top + 0.14, z], color: 0xb4493c, material: TIN });

  addSign(area);
  addParts(area);
}

function addSign(area: Area) {
  const board = area.group([1.9, 1.55, -2.6], -34);
  area.solid({ parent: board, box: [0.08, 1.05, 0.08], at: [0, -1.03, 0], color: 0x77716a });
  area.sign({ parent: board, at: [0, 0, 0], width: 1.6, height: 1, paper: '#22312f', line: 0.09 }, [
    'Crater Lake test room', 'Left stick: walk. Right stick: turn. B: crouch', 'Grip: hold. Right trigger: use or choose',
    'Left trigger: sack. X: notepad. Y: menu', 'Meta button: leave VR',
  ].join('\n'));
  const dropped: Prop[] = [];
  const button = (name: string, label: string, dx: number, action: () => void) => {
    const plate = area.sign({ parent: board, at: [dx, -0.62, 0.02], width: 0.72, height: 0.16, paper: '#a5521f', line: 0.08, centred: true }, label);
    area.selectable({ name, object: plate, label, range: 6, action });
  };
  button('drop_boxes', 'Drop ten boxes', -0.4, () => {
    for (let i = 0; i < DROP_COUNT && dropped.length < MOST_DROPPED; i++) {
      dropped.push(area.prop({ box: [0.2, 0.2, 0.2], at: [0.4 + (i % 2) * 0.25, 2 + i * 0.25, -3.4 + (i % 3) * 0.1], color: 0xc9b27c }));
    }
  });
  button('put_back', 'Put it all back', 0.4, () => {
    dropped.splice(0).forEach((prop) => area.remove(prop));
    for (const prop of area.physics.props) if (!prop.held && !prop.stuck) area.physics.sendHome(prop);
  });
}

/** To the right of the start: the moving parts. */
function addParts(area: Area) {
  const stand = area.group([3.2, 0, 0.5], -90);
  area.solid({ parent: stand, box: [2.4, 0.8, 0.5], at: [0, 0.4, 0], color: 0x8d877d });
  area.socket({ name: 'socket', parent: stand, at: [-0.9, 0.87, 0], accepts: 'plug', onFill: () => area.toast('Clicked in') });
  const lever = area.hinge({ name: 'lever', parent: stand, at: [-0.3, 0.8, 0], axis: 'x', degrees: 70, returns: true, onOpen: () => area.toast('Pulled') });
  area.solid({ parent: lever.part, box: [0.05, 0.4, 0.05], at: [0, 0.2, 0], color: 0xb4493c });
  const drawer = area.slider({ name: 'drawer', parent: stand, at: [0.3, 0.6, 0.27], slide: [0, 0, 0.35] });
  area.solid({ parent: drawer.part, box: [0.4, 0.2, 0.04], at: [0, 0, 0], color: 0xc9b27c });
  area.pad({ name: 'pad', at: [2, 0, 2.2], weight: 1, onPress: () => area.toast('Pressed') });
  area.breakable({ name: 'wall', look: { box: [1.6, 1.6, 0.15], at: [-1.6, 0.8, 5], color: 0xa9927a }, strength: 40, pieces: [4, 3, 1] });
  area.prop({ name: 'boulder', ball: 0.4, at: [-1.6, 0.4, 2.5], color: 0x77716a, heavy: true });
  area.ladder({ name: 'ladder', at: [2, 0, 5], height: 3, turn: 180 });
  area.solid({ box: [2.5, 0.2, 2], at: [2, 2.9, 6.15], color: 0xa39d92 });
  area.character({ who: 'camper', at: [-2, 0, 0], onTalk: () => area.toast('Hello') });
  area.item('bow', [3.2, 0.83, 1.2], [0, 0, 90]);
  area.item('flashlight', [3.1, 0.825, 0.9]);
}
