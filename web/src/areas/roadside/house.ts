import { AdditiveBlending, CanvasTexture, LatheGeometry, Mesh, MeshBasicMaterial, Sprite, SpriteMaterial, Vector2, Vector3, type Material, type Object3D } from 'three';
import { plug } from './index';
import { PLUG_THREAD } from './truck';
import type { Area, V3 } from '../../engine/area';
import { Builder } from '../../engine/build';
import { litPaint } from '../../engine/paint';
import { WOOD } from '../../engine/physics';
import { objectPaint } from '../../objects/sheet';
import { SHEET } from '../../truck';
import { onSheet, PLAIN, STEEL } from '../../truckLook';
import { drawGenerator } from './generator';
import { addInterior, DRAWERS, HEIGHT, inHouse as at, LIGHT, TABLE, WALL_X, WAY } from './interior';
import { LAYOUT } from './layout';
import { PICTURES } from './pictures';
import { BULB } from './workshop';
import { DOOR, FLOOR, NORTH, PORCH, shackSolids, SOUTH, THICK, WEST } from './shack';
import { board } from './wood';

const { house } = LAYOUT;
const DOOR_X = WEST + (DOOR.from + DOOR.to) / 2;
const LAMP = 7;

/**
 * The hermit's house, behind the looks of shack.ts and interior.ts: everything in it that is solid, moves or can be taken.
 * The door is on the south side, under the porch. A wall splits it: the living room to the west, toward the road, and the
 * generator room to the east. The only light hangs on the generator.
 */
export function buildHouse(area: Area) {
  const wood = litPaint(PICTURES.boards);
  const sheet = litPaint(SHEET);
  shackSolids((box, place, turn) => area.block({ box, at: place, turn }));
  addInterior(area, wood, sheet);
  const [north, south] = [-house.depth / 2, house.depth / 2];
  area.block({ box: [0.12, HEIGHT, WAY[0] - north], at: at(WALL_X, HEIGHT / 2, (north + WAY[0]) / 2) });
  area.block({ box: [0.12, HEIGHT, south - WAY[1]], at: at(WALL_X, HEIGHT / 2, (south + WAY[1]) / 2) });
  area.block({ box: [0.12, HEIGHT - 2.05, 1], at: at(WALL_X, (HEIGHT + 2.05) / 2, (WAY[0] + WAY[1]) / 2) });
  addDoor(area, wood, sheet);
  addWoodpile(area, wood);
  addLivingRoom(area, wood);
  addGenerator(area);
}

function addDoor(area: Area, paint: Material, metal: Material) {
  // Hinged on the east side; it swings into the house.
  const door = area.hinge({ name: 'house_door', at: [WEST + DOOR.to - 0.02, FLOOR, SOUTH - 0.05], axis: 'y', degrees: -100, locked: true, heavy: 0.3, onLocked: () => area.remark('porch') });
  area.block({ parent: door.part, box: [0.86, 2, 0.05], at: [-0.44, 1.02, 0] });
  const look = new Builder();
  const pale = 0xb5a08b;
  for (let i = 0; i < 6; i++) board(look, [0.139, 1.08, 0.03], [-0.085 - i * 0.142, 0.56, 0], { color: i % 2 ? pale : 0xa8937e });
  for (const y of [0.09, 1.1, 1.97]) board(look, [0.86, 0.13, 0.045], [-0.44, y, 0], { color: 0xc2ad97 });
  for (const x of [-0.06, -0.82]) board(look, [0.1, 2, 0.045], [x, 1.02, 0], { color: 0xbca791 });
  board(look, [0.05, 0.85, 0.04], [-0.44, 1.54, 0], { color: 0xbca791 });
  look.shade((p) => 0.42 + 0.1 * p.y);
  door.part.add(new Mesh(look.build(), paint));
  const fittings = new Builder(onSheet(PLAIN));
  fittings.box([0.7, 0.78, 0.008], [-0.44, 1.53, 0], { color: 0x14181a });
  for (const z of [-0.045, 0.045]) fittings.ball(0.03, [-0.8, 1.0, z], { color: 0x9b7a42 });
  fittings.box([0.05, 0.16, 0.056], [-0.8, 1.0, 0], { color: 0x5a4a30 });
  door.part.add(new Mesh(fittings.shade(() => 0.7).build(), metal));

  // Three boards, nailed on. They need the crowbar; once they are off they stay off.
  let nailed = 0;
  let tried = false;
  const open = area.marked('door_free');
  door.locked = !open;
  for (const [i, [height, tilt]] of (open ? [] : [[0.7, -6], [1.25, 8], [1.7, -4]]).entries()) {
    const place: V3 = [DOOR_X, FLOOR + height, SOUTH + 0.085];
    const plank = area.prop({ name: `plank_${i + 1}`, tag: 'plank', box: [1.3, 0.15, 0.035], at: place, turn: [0, 0, tilt], color: 0xa08c70, material: WOOD });
    dress(plank.mesh, paint, [1.3, 0.15, 0.035], i * 5 + 2);
    for (const end of [-0.55, 0.55]) area.decor({ parent: plank.mesh, box: [0.022, 0.022, 0.01], at: [end, 0.02, 0.02], color: 0x2b2622 });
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
      name: `nails_${i + 1}`, at: [x + 0.5, y, z + 0.03], axis: [1, 0, 0], tool: 'crowbar', degrees: 25,
      onPush: (part) => { if (plank.stuck) area.physics.moveTo(plank, new Vector3(x, y, z + 0.05 * part), turn); },
      onDone: () => {
        area.physics.free(plank);
        plank.onRefuse = undefined;
        plank.body.setLinvel(new Vector3(0.3, 0.6, 1.2), true);
        if (--nailed) return;
        door.locked = false;
        area.mark('door_free');
        area.check('crowbar');
        area.remark('planks_off');
      },
    });
  }
  area.zone({ name: 'porch', at: [DOOR_X, FLOOR + 1, PORCH - 0.9], size: [2.6, 2, 2], once: true, onEnter: () => area.remark('porch') });
  area.zone({ name: 'inside', at: at(-1.5, 1, 0), size: [4, 2, 5.2], once: true, onEnter: () => area.remark('inside') });
}

/** Covers a loose object that is a plain box for the physics with a board from the picture. */
function dress(object: Object3D, paint: Material, size: V3, row: number, tint = 0xe6d2ba) {
  const mesh = object as Mesh;
  mesh.geometry = board(new Builder(), size, [0, 0, 0], { row, color: tint }).shade(() => 0.8).build();
  mesh.material = paint;
}

/** Behind the house: the hermit's firewood, and the crowbar he nailed the door up with. */
function addWoodpile(area: Area, paint: Material) {
  const [x, z] = [WEST + house.width + 0.75, NORTH + 1.5];
  const look = new Builder();
  const log = (radius: number, long: number, place: V3, turn: V3, shift: number) => {
    look.rod(radius, long, place, {
      turn, sides: 11, color: 0xb08f70,
      uv: (p, f) => (Math.abs(f.y) > 0.9 ? [0.3 + p.x * 0.3, (4.6 + p.z * 1.2) / 16] : [shift + p.y * 0.26, (Math.floor(shift * 13) + 0.42 + 0.26 * (1 + Math.sin(Math.atan2(f.z, f.x) * 2))) / 16]),
    });
  };
  const rows = [6, 5, 4, 3];
  rows.forEach((count, row) => {
    for (let i = 0; i < count; i++) {
      const r = 0.098 + ((i * 7 + row * 5) % 4) * 0.006;
      log(r, 0.82 + ((i * 3 + row) % 4) * 0.05, [x + ((i + row) % 3) * 0.03, 0.1 + row * 0.175, z - 0.55 + (i + row / 2) * 0.215], [i * 40, 0, 90], (i * 0.19 + row * 0.37) % 1);
    }
  });
  area.block({ box: [0.9, 0.36, 1.25], at: [x, 0.18, z] });
  area.block({ box: [0.9, 0.34, 0.75], at: [x, 0.5, z + 0.05] });
  const block: V3 = [x + 0.2, 0, z + 1.55];
  log(0.24, 0.5, [block[0], 0.25, block[2]], [0, 0, 0], 0.4);
  area.block({ cylinder: [0.24, 0.5], at: [block[0], 0.25, block[2]] });
  for (let i = 0; i < 9; i++) board(look, [0.05, 0.02, 0.16 + (i % 3) * 0.04], [block[0] + Math.sin(i * 2.4) * (0.35 + i * 0.03), 0.02, block[2] + Math.cos(i * 2.4) * (0.35 + i * 0.03)], { turn: [0, i * 70, 0], color: 0xf0d8b4 });
  look.shade((p, n) => (0.42 + 0.4 * Math.max(0, n.y) + 0.12 * n.x) * Math.min(1, 0.55 + p.y));
  area.scene.add(new Mesh(look.build(), paint));
  // The axe still stands in the block, and the crowbar leans against it.
  const axe = area.prop({ name: 'axe', tag: 'axe', dress: 'axe', box: [0.03, 0.045, 0.66], at: [block[0] + 0.130, 0.685, block[2] + 0.067], turn: [-18, 62, 0], color: 0x9a7448, material: WOOD });
  area.physics.fix(axe, 0.08);
  axe.onGrab = () => { axe.onGrab = undefined; area.remark('axe'); };
  const bar = area.item('crowbar', [block[0] + 0.1, 0.515, block[2] + 0.06], [0, 65, 90]);
  if (bar) bar.onGrab = () => { bar.onGrab = undefined; area.remark('crowbar'); };
}

function addLivingRoom(area: Area, paint: Material) {
  // Table with one place laid, as if somebody had just got up.
  const [tx, , tz] = TABLE;
  area.block({ box: [1.1, 0.05, 0.7], at: at(tx, 0.73, tz) });
  for (const [dx, dz] of [[-0.48, -0.28], [0.48, -0.28], [-0.48, 0.28], [0.48, 0.28]]) area.block({ box: [0.06, 0.7, 0.06], at: at(tx + dx, 0.35, tz + dz) });
  area.block({ box: [0.42, 0.45, 0.42], at: at(tx, 0.225, tz + 0.72) });
  area.block({ box: [0.42, 0.5, 0.05], at: at(tx, 0.7, tz + 0.9) });
  area.block({ box: [0.95, 0.5, 1.95], at: at(-3.0, 0.25, 1.75) });
  area.block({ cylinder: [0.3, 0.7], at: at(-3.05, 0.35, -2.25) });
  area.prop({ name: 'plate', tag: 'plate', cylinder: [0.12, 0.02], at: at(tx, 0.767, tz + 0.15), color: 0xd8dcd6 });
  area.prop({ name: 'cup', tag: 'cup', cylinder: [0.04, 0.09], at: at(tx + 0.28, 0.803, tz), color: 0xa8b7c0 });
  const note = area.page({ name: 'hermit_note', at: at(tx - 0.33, 0.76, tz), turn: [-90, 0, 0] },
    'Nov 2, 1958\n\nThey do not like the noise.\nAs long as it runs they walk right past the house.\n\nTook the good plug out of the Ford and put it in the generator.\n\nTank went dry in March. It has not stopped. I have stopped asking.');
  note.onGrab = () => { note.onGrab = undefined; void area.say('hermit_note'); };

  // Chest of drawers with a spark plug that does not fit.
  const [cx, cy, cz] = at(...DRAWERS);
  area.block({ box: [0.5, 0.06, 1], at: [cx, cy + 0.87, cz] });
  area.block({ box: [0.03, 0.84, 1], at: [cx + 0.23, cy + 0.42, cz] });
  for (const side of [-0.49, 0.49]) area.block({ box: [0.5, 0.84, 0.03], at: [cx, cy + 0.42, cz + side] });
  [0.65, 0.35].forEach((height, i) => {
    const drawer = area.slider({ name: `drawer_${i + 1}`, at: [cx - 0.24, cy + height, cz], slide: [-0.32, 0, 0] });
    area.block({ parent: drawer.part, box: [0.03, 0.26, 0.92], at: [0, 0, 0] });
    area.block({ parent: drawer.part, box: [0.4, 0.02, 0.9], at: [0.2, -0.11, 0] });
    const look = new Builder();
    for (const dy of [-0.065, 0.065]) board(look, [0.03, 0.128, 0.92], [0, dy, 0], { color: 0xc9b39a });
    for (const dz of [-0.33, 0, 0.33]) board(look, [0.4, 0.02, 0.3], [0.2, -0.11, dz * 0.92], { color: 0xb8a28a });
    for (const dz of [-0.44, 0.44]) board(look, [0.38, 0.13, 0.015], [0.2, -0.04, dz], { color: 0xb8a28a });
    drawer.part.add(new Mesh(look.shade((p, n) => (p.x > 0.02 ? 0.3 + 0.2 * n.y : 0.6)).build(), paint));
    area.decor({ parent: drawer.part, box: [0.03, 0.03, 0.14], at: [-0.03, 0, 0], color: 0x8a7038 });
  });
  const long = plug(area, 'long_plug', 'long_plug', 'long_plug', new Vector3(cx - 0.05, cy + 0.56, cz + 0.15));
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

/** Light around a lamp, fading outward. */
function roundGlow() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const g = canvas.getContext('2d')!;
  const fade = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  for (const [at, light] of [[0, 0.75], [0.2, 0.42], [0.5, 0.12], [1, 0]]) fade.addColorStop(at, `rgba(255, 255, 255, ${light})`);
  g.fillStyle = fade;
  g.fillRect(0, 0, 64, 64);
  return new CanvasTexture(canvas);
}

function addGenerator(area: Area) {
  const place: V3 = at(2.25, 0, -0.6);
  const [gx, gy, gz] = place;
  const generator = area.group(place);
  area.block({ parent: generator, box: [0.95, 0.5, 0.6], at: [0, 0.3, 0] });
  area.block({ parent: generator, box: [0.88, 0.2, 0.32], at: [0, 0.66, -0.095] });
  area.block({ box: [1.65, 0.9, 0.5], at: at(2.45, 0.45, -2.42) });
  area.block({ box: [0.3, 0.22, 0.85], at: at(3.13, 0.11, -1.1) });
  generator.add(new Mesh(drawGenerator().shade((p, n) => 0.5 + 0.2 * n.y + 0.3 * Math.min(1, p.y)).build(), objectPaint()));
  area.sign({ parent: generator, at: [-0.14, 0.668, 0.068], width: 0.24, height: 0.11, paper: '#d8cdb0', ink: '#222', line: 0.04, centred: true }, 'FUEL: EMPTY\nsince 1958');
  const glass = new MeshBasicMaterial({ transparent: true, depthWrite: false });
  const bulb = new Mesh(new LatheGeometry(BULB.map((p) => new Vector2(...p)), 16), glass);
  bulb.position.set(...at(...LIGHT));
  bulb.renderOrder = 2;
  const halo = new Sprite(new SpriteMaterial({ map: roundGlow(), color: 0xffc070, blending: AdditiveBlending, depthWrite: false }));
  halo.scale.setScalar(0.34);
  halo.position.copy(bulb.position);
  area.scene.add(bulb, halo);
  const lamp = area.lamp(at(LIGHT[0] - 0.3, LIGHT[1] - 0.05, LIGHT[2] + 0.1), { strength: LAMP, reach: 9 });
  const eerie = area.decor({ box: [0.3, 0.012, 0.004], at: [gx - 0.16, gy + 0.13, gz + 0.253], color: 0x5ff0d0, glow: 0.9 });

  const good = plug(area, 'good_plug', 'plug', 'plug');
  let running = true;
  power(true);
  const hole = area.socket({ name: 'generator_socket', parent: generator, at: [0.26, 0.66, 0.2], accepts: 'plug', holds: good });
  function power(on: boolean) {
    running = on;
    lamp.intensity = on ? LAMP : 0;
    eerie.visible = halo.visible = on;
    glass.color.set(on ? 0xffdf9e : 0x8d9694);
    glass.opacity = on ? 0.94 : 0.22;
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
  area.zone({ name: 'generator_room', at: at(2.25, 1, 0), size: [2.5, 2, 5.2], once: true, onEnter: () => void area.say('generator') });

  // There are no shadows, so indoors the daylight is turned down by hand.
  let daylight = 1;
  const chug = generator.position.y;
  let next = 0;
  area.onUpdate((dt) => {
    const eyes = area.game.player.head();
    const indoors = Math.abs(eyes.x - house.x) < house.width / 2 && Math.abs(eyes.z - house.z) < house.depth / 2;
    const wish = !indoors ? 1 : running ? 0.45 : 0.1;
    if (daylight !== wish) area.dim(daylight += Math.max(-dt, Math.min(dt, wish - daylight)));
    if (!running) return;
    generator.position.y = chug + Math.abs(Math.sin(area.time * 22)) * 0.004;
    if (area.time < next) return;
    next = area.time + 0.42;
    if (generator.position.distanceTo(area.game.player.head()) < 14) area.sound.play('thud', generator);
  });
}
