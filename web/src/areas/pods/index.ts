import { MeshLambertMaterial, Vector3 } from 'three';
import type { Area, V3 } from '../../engine/area';
import { glyphWall } from '../../engine/glyphs';
import type { Panel } from '../../engine/text';
import { makeFuses } from './fuses';
import { addExamined } from './examine';

const FLOOR = 0x3b4148;
const WALL = 0x565e66;
const METAL = 0x8b949c;
const CABLE = 0x6a7076;
const GUESTS = '\nFront row: Ed, Bea and Lou';

/** The pods, west side then east side, south to north. `fuse` is the place of its fuse in the rack, from the left. */
const PODS = [
  { id: 'pilot', at: [-3.4, 2] as const, fuse: 1, suit: 0x6b6a45, dream: 'HOMECOMING PARADE\nLt. Dawson, 1944\nCrowd: everyone' },
  { id: 'theo', at: [-3.4, -1.4] as const, fuse: 3, suit: 0x5b8f5a, dream: 'THE WEDDING\nShe said yes. Again.\nMarshmallows: perfect' },
  { id: 'teacher', at: [-3.4, -4.8] as const, fuse: 5, suit: 0x8a6c86, dream: 'STANDING OVATION\nMiss Abernathy\nThirty pupils remember' },
  { id: 'fisher', at: [3.4, 2] as const, fuse: 0, suit: 0x4f6f86, dream: 'THE BIG CATCH\n400 lb trout\nNobody doubts it' },
  { id: 'baker', at: [3.4, -1.4] as const, fuse: 4, suit: 0xc9a27a, dream: 'FIRST PRIZE PIE\nCounty fair, 1953\nUnanimous' },
  { id: 'empty', at: [3.4, -4.8] as const, fuse: 2, suit: null, dream: 'TRUE-ISH TALES LIVE\nStudio ready\nViewers: 0' },
];
const THEO = 3;
/** Where the fuse rack stands, on the north wall, and where each fuse sits in it. */
const RACK_X = -3.1;
const RACK_Z = -8.72;
const fuseX = (i: number) => RACK_X - 0.875 + i * 0.35;

/** Area 13. Dreaming sleepers in glass. Follow Theo's cable with the flashlight to the right fuse, unscrew it and pull. */
export default function build(area: Area) {
  area.ground('metal');
  const seen = area.has('pods.seen');
  area.indoors({ dark: 0x070a0e, fog: 40, light: 0.14, ambience: 'hum' });
  area.start = { at: [0, 0, 5.6], turn: 0 };
  buildHall(area);
  area.lamp([0, 2.8, 5.6], { color: 0x9fc4ff, strength: 4, reach: 6 });
  area.lamp([0, 3, -7.6], { color: 0x6fd8c4, strength: 2.5, reach: 5 });

  // A spare flashlight, for anyone who came without theirs.
  area.solid({ box: [0.5, 0.75, 0.5], at: [1.3, 0.375, 5], color: METAL });
  area.item('flashlight', [1.3, 0.775, 5]);

  const screens = new Map<string, Panel>();
  const glass = new MeshLambertMaterial({ color: 0xaedfe8, transparent: true, opacity: 0.16, depthWrite: false });
  for (const pod of PODS) screens.set(pod.id, buildPod(area, pod, glass));
  buildCables(area);
  const studio = screens.get('empty')!;

  // --- The way on ---------------------------------------------------------------------------------------------------
  const door = area.slider({ name: 'core_door', at: [0, 0, -9], slide: [0, 2.3, 0], locked: true, start: seen ? 1 : 0 });
  area.solid({ parent: door.part, box: [1.4, 2.2, 0.1], at: [0, 1.1, 0], color: METAL });
  area.sign({ at: [0, 2.5, -8.9], width: 0.9, height: 0.22, ink: '#9fe8da', line: 0.12, centred: true }, 'CORE');
  area.zone({ name: 'to_core', at: [0, 1, -10], size: [1.6, 2, 0.8], once: true, onEnter: () => area.go('core') });
  area.zone({ name: 'to_hub', at: [0, 1, 7.9], size: [1.6, 2, 0.8], once: true, onEnter: () => area.go('ring-hub') });

  area.zone({
    name: 'arrive', at: [0, 1, 4], size: [9, 2, 2], once: true,
    onEnter: () => {
      if (area.has('pods.seen')) return;
      area.note('find', "Follow Theo's cable and pull his plug.");
      void area.say('arrive').then(() => { if (!area.beam.intensity) area.remark('dark'); });
    },
  });

  // --- Looking at the sleepers --------------------------------------------------------------------------------------
  for (const pod of PODS) {
    const screen = screens.get(pod.id)!;
    area.selectable({ name: `look_${pod.id}`, object: screen, label: 'Look', range: 3.5, action: () => void area.say(pod.id) });
  }

  // --- The empty pod, which is the start of ending A ----------------------------------------------------------------
  let welcomed = false;
  area.zone({
    name: 'near_empty', at: [1.6, 1, -4.8], size: [2.2, 2, 2], once: true,
    onEnter: () => void welcome(),
  });
  area.selectable({ name: 'label', object: area.find<Panel>('label_glyphs'), label: 'Read the label', action: () => void area.say('label') });

  async function welcome() {
    if (welcomed) return;
    welcomed = true;
    area.sound.play('good', studio);
    for (const viewers of ['1', '12', '408', '9,000', '2,000,000']) {
      studio.write(`TRUE-ISH TALES LIVE\nViewers: ${viewers}${GUESTS}`);
      area.sound.play('click', studio);
      await area.wait(0.5);
    }
    await area.say('studio');
  }

  // --- The fuses ----------------------------------------------------------------------------------------------------
  const notice = area.sign(
    { at: [RACK_X, 2.05, -8.82], width: 2.1, height: 0.34, paper: '#12201f', ink: '#9fe8da', line: 0.11, centred: true },
    seen ? 'WAKES WHEN THE TOWN SLEEPS' : 'SLEEPERS',
  );
  area.sign(
    { at: [RACK_X, 0.82, -8.8], width: 1.5, height: 0.18, paper: '#d8cdb0', ink: '#2d2a26', line: 0.085, centred: true },
    'FUSES: TWIST LEFT, THEN PULL',
  );
  makeFuses(area, {
    at: [0, 1, 2, 3, 4, 5].map((i): V3 => [fuseX(i), 1.25, RACK_Z]),
    out: seen ? [THEO] : [],
    onOut: (i) => {
      if (area.has('pods.seen')) return;
      if (i !== THEO) {
        const other = PODS.find((p) => p.fuse === i)!;
        screens.get(other.id)!.write('...\n. . .');
        area.sound.play('bad', screens.get(other.id)!);
        area.remark('wrong');
        return;
      }
      void pulled();
    },
    onIn: (i) => {
      const pod = PODS.find((p) => p.fuse === i)!;
      screens.get(pod.id)!.write(pod.dream + GUESTS);
    },
  });

  async function pulled() {
    area.set('pods.seen');
    notice.write('WAKES WHEN THE TOWN SLEEPS');
    area.sound.play('good', notice);
    area.check('find');
    await area.say('pulled');
    area.note('core', 'Theo wakes when the town sleeps. Find the core.');
    await area.say('memo');
    const answer = await area.choose(['Ten thousand sleepers! I barely got out!', 'Six pods. One has my name on it.']);
    area.progress.tell(answer === 0 ? 'tall' : 'straight', 'TEN THOUSAND SLEEPERS');
    await area.say(answer === 0 ? 'tall' : 'straight');
    door.moveTo(1);
    area.sound.play('creak', door.part);
    await area.say('go_on');
  }

  addExamined(area);
}

/** A long low hall with a doorway at each end and a short passage behind each. */
function buildHall(area: Area) {
  area.solid({ box: [10.3, 0.2, 18], at: [0, -0.1, -1], color: FLOOR });
  area.room({
    at: [0, 0, -1], size: [10, 3.6, 16], color: WALL,
    gaps: [{ side: 'north', from: 4.3, width: 1.4, high: 2.2 }, { side: 'south', from: 4.3, width: 1.4, high: 2.2 }],
  });
  for (const z of [8.2, -10.2]) {
    for (const x of [-0.8, 0.8]) area.solid({ box: [0.15, 2.4, 2.1], at: [x, 1.2, z], color: WALL });
    area.solid({ box: [1.75, 2.4, 0.15], at: [0, 1.2, z + Math.sign(z) * 1.05], color: 0x20262c });
  }
}

/** One standing pod: a sleeper behind a glass front, and a screen on a post with their dream. */
function buildPod(area: Area, pod: (typeof PODS)[number], glass: MeshLambertMaterial): Panel {
  const [x, z] = pod.at;
  const inward = x < 0 ? 1 : -1;
  const group = area.group([x, 0, z], 90 * inward);
  // Inside the group, +z points into the aisle.
  area.solid({ parent: group, cylinder: [0.6, 0.3], at: [0, 0.15, 0], color: METAL });
  area.solid({ parent: group, box: [1, 2, 0.12], at: [0, 1.3, -0.42], color: 0x6f7880 });
  for (const side of [-0.5, 0.5]) area.solid({ parent: group, box: [0.07, 2, 0.8], at: [side, 1.3, -0.05], color: METAL });
  if (pod.suit !== null) {
    area.decor({ parent: group, box: [0.42, 0.66, 0.22], at: [0, 1.2, -0.18], color: pod.suit, glow: 0.12 });
    for (const leg of [-0.11, 0.11]) area.decor({ parent: group, box: [0.15, 0.6, 0.16], at: [leg, 0.6, -0.18], color: 0x4a4f57 });
    area.decor({ parent: group, ball: 0.14, at: [0, 1.7, -0.16], color: 0xe3c4a0, glow: 0.18 });
    area.decor({ parent: group, box: [0.1, 0.02, 0.02], at: [0, 1.65, -0.02], color: 0x7a3b3b }); // the smile
    area.solid({ parent: group, box: [0.95, 2, 0.02], at: [0, 1.3, 0.36], color: 0xaedfe8 }).material = glass;
  } else {
    area.decor({ parent: group, box: [0.36, 0.16, 0.1], at: [0, 1.75, -0.31], color: 0xe8e8e8, glow: 0.3 });
    area.solid({ parent: group, box: [0.95, 0.04, 0.5], at: [0, 2.55, 0.4], turn: [-55, 0, 0], color: 0xaedfe8 }).material = glass;
    const label = glyphWall('WALLY', 0.7, 0.18);
    label.position.set(0, 2.14, 0.4);
    group.add(label);
    area.register('label_glyphs', label);
  }
  area.decor({ parent: group, box: [0.06, 1.2, 0.06], at: [0.85, 0.6, 0.35], color: METAL });
  const screen = area.sign(
    { parent: group, at: [0.85, 1.45, 0.4], width: 0.56, height: 0.46, paper: '#10262b', ink: '#bff3ea', line: 0.075, centred: true },
    pod.dream + GUESTS,
  );
  return screen;
}

/** The cables. They cross on the way to the rack, so the eye has to follow one all the way. */
function buildCables(area: Area) {
  // Points on the floor from behind each pod to under its fuse.
  const runs: Record<string, [number, number][]> = {
    pilot: [[-4.3, 2], [-4.7, 0.4], [-2.3, -2.6], [-2.3, -6.6]],
    theo: [[-3.9, -1.4], [-4.6, -2.6], [-4.6, -3.4], [-1.9, -5.4], [-1.9, -7], [fuseX(THEO), -7.8]],
    teacher: [[-4.3, -4.8], [-4.6, -5.6], [-2.6, -7.2]],
    fisher: [[3.9, 2], [1.6, 0.4], [-1.5, -3.2], [-4.4, -7.4]],
    baker: [[3.9, -1.4], [1.4, -3], [-1.2, -6.2], [-2.3, -7.9]],
    empty: [[3.9, -5.5], [1.8, -6.8], [-1.6, -7.5], [-3.2, -8]],
  };
  PODS.forEach((pod, n) => {
    const height = 0.02 + n * 0.006;
    const end = fuseX(pod.fuse);
    const points = [...runs[pod.id], [end, -8.3], [end, -8.8]] as [number, number][];
    for (let i = 1; i < points.length; i++) {
      const [ax, az] = points[i - 1];
      const [bx, bz] = points[i];
      const way = new Vector3(bx - ax, 0, bz - az);
      area.decor({
        box: [0.05, 0.035, way.length() + 0.04], at: [(ax + bx) / 2, height, (az + bz) / 2],
        turn: [0, (Math.atan2(way.x, way.z) * 180) / Math.PI, 0], color: CABLE,
      });
    }
    area.decor({ box: [0.05, 1.1, 0.035], at: [end, 0.55, -8.85], color: CABLE });
  });
  area.decor({ box: [2.35, 0.75, 0.08], at: [RACK_X, 1.3, -8.88], color: METAL });
}
