import { Vector3 } from 'three';
import { plug } from './index';
import { PLUG_THREAD } from './truck';
import type { Area, V3 } from '../../engine/area';
import { WOOD } from '../../engine/physics';

const WALL = 0x6f6a60;
const INSIDE_FURNITURE = 0x7a6248;
const [WIDTH, HEIGHT, DEPTH] = [7, 2.6, 6];
const FLOOR = 0.2;
const LAMP = 7;

/**
 * The hermit's house. The door is on the west side, toward the road. A wall splits it: the living room in front, and the
 * generator room behind it. The only light hangs on the generator.
 */
export function buildHouse(area: Area, [x, , z]: V3) {
  const at = (dx: number, y: number, dz: number): V3 => [x + dx, y + FLOOR, z + dz];
  area.solid({ box: [WIDTH + 0.6, FLOOR, DEPTH + 0.4], at: [x, FLOOR / 2, z], color: 0x4f463b });
  // The door is 3.8 m from the north end of the west wall, in line with the path.
  area.room({
    at: at(0, 0, 0), size: [WIDTH, HEIGHT, DEPTH], color: WALL,
    gaps: [{ side: 'west', from: 3.35, width: 0.9 }, { side: 'west', from: 0.8, width: 1.2, low: 1, high: 1.9 }],
  });
  area.solid({ box: [1.8, FLOOR, 2.2], at: [x - WIDTH / 2 - 1.2, FLOOR / 2, z + 0.8], color: 0x5d5244 }); // porch
  area.decor({ box: [WIDTH + 1, 0.1, DEPTH + 1], at: at(0, HEIGHT + 0.2, 0), color: 0x40382f });

  addDoor(area, at);
  addWoodpile(area, x + WIDTH / 2, z);
  const wallX = 0.9;
  area.solid({ box: [0.12, HEIGHT, 3.9], at: at(wallX, HEIGHT / 2, -1.05), color: WALL });
  area.solid({ box: [0.12, HEIGHT, 1.1], at: at(wallX, HEIGHT / 2, 2.45), color: WALL });
  area.solid({ box: [0.12, HEIGHT - 2.05, 1], at: at(wallX, (HEIGHT + 2.05) / 2, 1.4), color: WALL });
  addLivingRoom(area, at);
  addGenerator(area, at);
}

type Place = (dx: number, y: number, dz: number) => V3;

function addDoor(area: Area, at: Place) {
  const doorX = -WIDTH / 2;
  const door = area.hinge({ name: 'house_door', at: at(doorX, 0, 0.36), axis: 'y', degrees: 100, locked: true, heavy: 0.3, onLocked: () => area.remark('porch') });
  area.solid({ parent: door.part, box: [0.05, 2, 0.86], at: [0, 1.02, 0.44], color: 0x8a6d4a });
  area.decor({ parent: door.part, ball: 0.035, at: [-0.06, 1, 0.78], color: 0xc9a25a });
  // Three boards, nailed on. They need the crowbar; once they are off they stay off.
  let nailed = 0;
  let tried = false;
  const open = area.marked('door_free');
  door.locked = !open;
  for (const [i, [height, tilt]] of (open ? [] : [[0.7, 6], [1.25, -8], [1.7, 4]]).entries()) {
    const place = at(doorX - 0.12, height, 0.8);
    const plank = area.prop({ name: `plank_${i + 1}`, tag: 'plank', box: [0.035, 0.15, 1.3], at: place, turn: [tilt, 0, 0], color: 0xb39a6b, material: WOOD });
    for (const end of [-0.55, 0.55]) area.decor({ parent: plank.mesh, box: [0.01, 0.025, 0.025], at: [-0.02, 0, end], color: 0x2b2622 });
    area.physics.fix(plank, Infinity);
    nailed++;
    plank.onRefuse = () => {
      area.sound.play('creak', plank.mesh);
      if (tried) return area.remark('planks_short');
      tried = true;
      area.note('crowbar', 'Find something to pry the boards off the door.');
      area.remark('planks');
    };
    // The claw goes behind the end of the board, and the handle sticks out toward the player.
    const [x, y, z] = place;
    const turn = plank.mesh.quaternion.clone();
    area.pry({
      name: `nails_${i + 1}`, at: [x - 0.03, y, z + 0.5], axis: [0, 0, 1], tool: 'crowbar', degrees: 25,
      onPush: (part) => { if (plank.stuck) area.physics.moveTo(plank, new Vector3(x - 0.05 * part, y, z), turn); },
      onDone: () => {
        area.physics.free(plank);
        plank.onRefuse = undefined;
        plank.body.setLinvel(new Vector3(-1.2, 0.6, 0.3), true);
        if (--nailed) return;
        door.locked = false;
        area.mark('door_free');
        area.check('crowbar');
        area.remark('planks_off');
      },
    });
  }
  area.zone({ name: 'porch', at: at(doorX - 1.2, 1, 0.8), size: [2, 2, 2.4], once: true, onEnter: () => area.remark('porch') });
  area.zone({ name: 'inside', at: at(-1.6, 1, 0), size: [3, 2, 5.6], once: true, onEnter: () => area.remark('inside') });
}

/** Behind the house: the hermit's firewood, and the crowbar he nailed the door up with. */
function addWoodpile(area: Area, wall: number, z: number) {
  const x = wall + 0.75;
  for (const [i, [dy, dz]] of [[0.12, -0.5], [0.12, -0.25], [0.12, 0], [0.12, 0.25], [0.34, -0.38], [0.34, -0.12], [0.34, 0.13], [0.55, -0.25]].entries()) {
    area.solid({ cylinder: [0.12, 0.9], at: [x, dy, z - 1.6 + dz], turn: [0, 0, 90], color: i % 3 ? 0x6b5138 : 0x7d6143 });
  }
  area.solid({ cylinder: [0.24, 0.5], at: [x + 0.25, 0.25, z + 0.3], color: 0x7d6143 }); // the chopping block
  const bar = area.item('crowbar', [x + 0.25, 0.52, z + 0.3], [0, 25, 0]);
  if (bar) bar.onGrab = () => { bar.onGrab = undefined; area.remark('crowbar'); };
}

function addLivingRoom(area: Area, at: Place) {
  // Table with one place laid, as if somebody had just got up.
  area.solid({ box: [1.1, 0.05, 0.7], at: at(-1.6, 0.73, -1.6), color: INSIDE_FURNITURE });
  for (const [dx, dz] of [[-0.48, -0.28], [0.48, -0.28], [-0.48, 0.28], [0.48, 0.28]]) area.solid({ box: [0.06, 0.7, 0.06], at: at(-1.6 + dx, 0.35, -1.6 + dz), color: INSIDE_FURNITURE });
  area.solid({ box: [0.42, 0.45, 0.42], at: at(-1.6, 0.225, -0.95), color: 0x5e4a36 });
  area.prop({ name: 'plate', tag: 'plate', cylinder: [0.12, 0.02], at: at(-1.6, 0.767, -1.45), color: 0xd8dcd6 });
  area.prop({ name: 'cup', tag: 'cup', cylinder: [0.04, 0.09], at: at(-1.32, 0.803, -1.6), color: 0xa8b7c0 });
  const note = area.page({ name: 'hermit_note', at: at(-1.95, 0.76, -1.6), turn: [-90, 0, 0] },
    'Nov 2, 1958\n\nThey do not like the noise.\nAs long as it runs they walk right past the house.\n\nTook the good plug out of the Ford and put it in the generator.\n\nTank went dry in March. It has not stopped. I have stopped asking.');
  note.onGrab = () => { note.onGrab = undefined; void area.say('hermit_note'); };

  // Chest of drawers with a spark plug that does not fit.
  const [cx, cy, cz] = at(0.55, 0, -2.2);
  area.solid({ box: [0.5, 0.06, 1], at: [cx, cy + 0.87, cz], color: INSIDE_FURNITURE });
  area.solid({ box: [0.03, 0.84, 1], at: [cx + 0.23, cy + 0.42, cz], color: INSIDE_FURNITURE });
  for (const side of [-0.49, 0.49]) area.solid({ box: [0.5, 0.84, 0.03], at: [cx, cy + 0.42, cz + side], color: INSIDE_FURNITURE });
  [0.65, 0.35].forEach((height, i) => {
    const drawer = area.slider({ name: `drawer_${i + 1}`, at: [cx - 0.24, cy + height, cz], slide: [-0.32, 0, 0] });
    area.solid({ parent: drawer.part, box: [0.03, 0.26, 0.92], at: [0, 0, 0], color: 0x9a7d59 });
    area.solid({ parent: drawer.part, box: [0.4, 0.02, 0.9], at: [0.2, -0.11, 0], color: 0x9a7d59 });
    area.decor({ parent: drawer.part, box: [0.03, 0.03, 0.14], at: [-0.03, 0, 0], color: 0xc9a25a });
  });
  const long = plug(area, 'long_plug', 'long_plug', 0xe8e4d4, new Vector3(cx - 0.05, cy + 0.56, cz + 0.15), true);
  area.physics.moveTo(long, long.mesh.position, long.mesh.quaternion.clone().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2));

  const photo = area.item('picnic_photo', at(0.55, 0.99, -2.45), [-8, -90, 0]);
  if (photo) {
    area.physics.fix(photo, 0.03);
    photo.onGrab = () => { photo.onGrab = undefined; area.remark('photo'); area.note('photo', 'Crater Lake picnic, 1958. Who are these people?'); };
  }

  // The flashlight hangs by the way to the generator room.
  area.solid({ box: [0.06, 0.03, 0.12], at: at(0.8, 1.2, 0.55), color: 0x2b2622 });
  const light = area.item('flashlight', at(0.72, 1.28, 0.55), [90, 0, 0]);
  if (light) {
    area.physics.fix(light, 0.03);
    light.onGrab = () => { light.onGrab = undefined; area.remark('flashlight'); };
  }
}

function addGenerator(area: Area, at: Place) {
  const place: V3 = at(2.4, 0, -0.6);
  const [gx, gy, gz] = place;
  const generator = area.group(place);
  area.solid({ parent: generator, box: [0.8, 0.5, 0.6], at: [0, 0.35, 0], color: 0x5b6b4e });
  area.solid({ parent: generator, cylinder: [0.18, 0.5], at: [0, 0.78, -0.1], turn: [0, 0, 90], color: 0x7d3f33 });
  for (const side of [-0.3, 0.3]) area.solid({ parent: generator, box: [0.06, 0.1, 0.6], at: [side, 0.05, 0], color: 0x2b2622 });
  area.sign({ parent: generator, at: [0, 0.45, 0.306], width: 0.34, height: 0.16, paper: '#d8cdb0', ink: '#222', line: 0.05, centred: true }, 'FUEL: EMPTY\nsince 1958');
  area.decor({ box: [0.01, 0.9, 0.01], at: at(2.4, HEIGHT - 0.45, 0.6), color: 0x222222 });
  const bulb = area.decor({ ball: 0.05, at: at(2.4, HEIGHT - 0.92, 0.6), color: 0xffe2a8, glow: 1 });
  const lamp = area.lamp(at(1.9, HEIGHT - 0.95, 0.8), { strength: LAMP, reach: 9 });
  const eerie = area.decor({ box: [0.5, 0.03, 0.02], at: [gx, gy + 0.2, gz + 0.31], color: 0x5ff0d0, glow: 0.9 });

  const good = plug(area, 'good_plug', 'plug', 0xf3efe0);
  let running = true;
  const hole = area.socket({ name: 'generator_socket', parent: generator, at: [0.26, 0.66, 0.2], accepts: 'plug', holds: good });
  const power = (on: boolean) => {
    running = on;
    lamp.intensity = on ? LAMP : 0;
    bulb.visible = eerie.visible = on;
  };
  area.screw({
    name: 'generator_thread', socket: hole, ...PLUG_THREAD,
    onStiff: () => area.remark('plug_tight'),
    onLoose: () => area.remark('plug_loose'),
    // The light flickers more the looser the plug gets.
    onTurn: (part) => { if (running) lamp.intensity = LAMP * (0.35 + 0.65 * part + (part < 0.8 ? Math.sin(part * 90) * 0.2 : 0)); },
    onOut: () => {
      if (!running) return;
      power(false);
      area.sound.play('thud', generator);
      area.sound.ambience('none');
      void area.wait(1.5).then(() => { void area.say('dark'); return area.wait(6); }).then(() => area.sound.ambience('wind', 0.12));
    },
    onTight: () => power(true),
  });
  area.zone({ name: 'generator_room', at: at(2.3, 1, 0), size: [2.6, 2, 5.6], once: true, onEnter: () => void area.say('generator') });

  // There are no shadows, so indoors the daylight is turned down by hand.
  let daylight = 1;
  const chug = generator.position.y;
  let next = 0;
  area.onUpdate((dt) => {
    const eyes = area.game.player.head();
    const indoors = Math.abs(eyes.x - gx + 2.4) < WIDTH / 2 && Math.abs(eyes.z - gz - 0.6) < DEPTH / 2;
    const wish = !indoors ? 1 : running ? 0.45 : 0.1;
    if (daylight !== wish) area.dim(daylight += Math.max(-dt, Math.min(dt, wish - daylight)));
    if (!running) return;
    generator.position.y = chug + Math.abs(Math.sin(area.time * 22)) * 0.004;
    if (area.time < next) return;
    next = area.time + 0.42;
    if (generator.position.distanceTo(area.game.player.head()) < 14) area.sound.play('thud', generator);
  });
}
