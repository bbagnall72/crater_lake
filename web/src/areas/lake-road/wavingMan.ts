import { MathUtils } from 'three';
import type { Area } from '../../engine/area';
import { person } from '../../objects/person';
import fisherman from '../../objects/fisherman.glb?url';
import { groundAt } from './layout';
import type { Paints } from './paints';
import { FORK_Z, roadPoint, shorePosition } from './shoreRoute';
import type { Pickup } from './truck';

const QUESTIONS = [
  'Who are you waving at?',
  'Seen anything strange in the sky?',
  'What can you tell me about the lake?',
  'Which way to the campground?',
  'How long have you stood here?',
  'See you.',
];
const ANSWERS = ['lookout_wave', 'lookout_sky', 'lookout_lake', 'lookout_directions', 'lookout_time'];

export const MAN_Z = FORK_Z - 4.8;

export function wavingMan(area: Area, paints: Paints, truck: Pickup, speed: () => number) {
  const [x, z] = [-3.2, MAN_Z];
  const turn = 27;
  const fork = roadPoint(27);
  // The clip extends the arm 60° to the right of the figure's forward axis.
  const aim = MathUtils.euclideanModulo(Math.atan2(fork.x - x, fork.z - z) + MathUtils.degToRad(60 - turn) + Math.PI, 2 * Math.PI) - Math.PI;
  let yaw = 0;
  const local = person(area, fisherman, false, false, {
    gazeRange: 40, paint: paints.person,
    onReady: (root) => () => { root.rotation.y = yaw; },
  });
  const horn = area.find<{ readonly pressed: boolean }>('truck_horn');
  let [talking, toldSky, near, visited, stopped, honked, wasPressed] = [false, false, false, false, false, false, false];
  let pointFor = 0;
  let givingDirections = false;
  local.play('wave');

  const talk = async () => {
    talking = true;
    visited = stopped = true;
    try {
      while (true) {
        local.play('idle');
        const answer = await area.choose(QUESTIONS);
        if (answer < 0 || answer >= ANSWERS.length) break;
        givingDirections = answer === 3;
        local.play(givingDirections ? 'point' : undefined);
        await area.say(ANSWERS[answer]);
        givingDirections = false;
        if (answer !== 1 || toldSky) continue;
        const story = await area.choose([
          'It was a flying saucer. I could see who was driving.',
          'A light passed over me and went down behind the hills.',
        ]);
        if (story < 0) continue;
        toldSky = true;
        area.progress.tell(story === 0 ? 'tall' : 'straight', 'SAW A LIGHT ABOVE CRATER LAKE');
        local.play();
        await area.say(story === 0 ? 'lookout_tall' : 'lookout_straight');
      }
    } finally {
      talking = givingDirections = false;
      local.play('wave');
    }
  };
  const man = area.character({
    who: 'local', at: [x, groundAt(x, z), z], turn, notices: false, drawn: local.drawn,
  });
  area.game.dialogue.hearFrom('local', man.head, 34);

  area.onUpdate((dt) => {
    man.onTalk = truck.riding ? undefined : talk;
    yaw = MathUtils.damp(yaw, givingDirections || pointFor > 0 ? aim : 0, 8, dt);
    if (pointFor > 0) {
      pointFor -= dt;
      if (pointFor <= 0 && !talking) local.play('wave');
    }
    const at = truck.group.position;
    const distance = Math.hypot(at.x - x, at.z - z);
    const approach = distance < (near ? 33 : 19);
    if (approach && !near) {
      stopped = honked = false;
      if (visited && !talking) void area.say('lookout_return');
    }
    if (approach && truck.riding && speed() < 0.08 && distance < 16) {
      stopped = visited = true;
    }
    if (approach && distance < 19 && horn.pressed && !wasPressed && !honked && !talking) {
      honked = true;
      void area.say('lookout_horn');
    }
    const lane = approach && shorePosition(at.x, at.z, false);
    if (lane && lane.at > 8 && truck.riding && speed() > 0.5 && !visited && !stopped) {
      visited = true;
      local.play('point');
      pointFor = 3;
      void area.say('lookout_pass');
    }
    near = approach;
    wasPressed = horn.pressed;
  });
}
