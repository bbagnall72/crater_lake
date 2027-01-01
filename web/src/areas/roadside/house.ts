import { addChair } from '../../objects/chair';
import { AdditiveBlending, CanvasTexture, LatheGeometry, Mesh, MeshBasicMaterial, Quaternion, Sprite, SpriteMaterial, Vector2, Vector3, type Material } from 'three';
import { comesBack, PLUG_THREAD } from './truck';
import type { Area, V3 } from '../../engine/area';
import { Builder } from '../../engine/build';
import { litPaint } from '../../engine/paint';
import { CLOTH, METAL, TIN, WOOD, type Prop } from '../../engine/physics';
import type { Shape } from '../../engine/shapes';
import { BED as BED_LOOK, BENCH as BENCH_LOOK, BENCH_DRAWER, drawBenchDrawer, drawDrawer, DRAWERS, DRESSER as DRESSER_LOOK } from '../../objects/furniture';
import { addStove } from '../../objects/stove';
import { objectPaint } from '../../objects/sheet';
import { LOG } from '../../objects/timber';
import { onSheet, PLAIN, SHEET } from '../../objects/truckSheet';
import { addChime } from './chime';
import { drawGenerator, FILLER } from './generator';
import { addInterior, BED, BENCH, DRESSER, HEIGHT, inHouse as at, LIGHT, SHELF, STOVE, TABLE, WALL_X, WAY } from './interior';
import { LAYOUT } from './layout';
import { breaks } from './breakBoards';
import { plug } from './plug';
import { addPorchBoards } from './porchBoards';
import { PICTURES } from './pictures';
import { BULB, drawSocket, drawString, KNOB } from './workshop';
import { DOOR, EAST, FLOOR, FRONT_WINDOW, NORTH, PORCH, shackSolids, SIDE_WINDOW, SOUTH, WEST } from './shack';
import { board } from './wood';
import { woodLitter } from './woodLitter';
import { bulbSwing } from './bulbSwing';

const { house } = LAYOUT;
const BOARD_TAKES = [1, 2, 3, 4, 5, 6, 7, 8] as const;
const DOOR_X = WEST + (DOOR.from + DOOR.to) / 2;
/** How loud the generator is, and from how many metres on it gets quieter. */
const [ENGINE_LOUD, ENGINE_REACH] = [0.55, 0.9];
const LAMP = 7;
const DRAWER_SOUNDS = { start: 'drawer_open', close: 'drawer_shut' } as const;

/**
 * The hermit's house, behind the looks of shack.ts and interior.ts: everything in it that is solid, moves or can be taken.
 * The door is on the south side, under the porch. A wall splits it: the living room to the west, toward the road, and the
 * generator room to the east. The only light hangs on the generator.
 */
export function buildHouse(area: Area) {
  const wood = litPaint(PICTURES.boards);
  const sheet = litPaint(SHEET);
  area.surface = 'wood';
  shackSolids((box, place, turn) => area.block({ box, at: place, turn }));
  const rooms = area.rooms;
  const middle = house.x + WALL_X;
  const living = rooms.add([WEST, FLOOR, NORTH], [middle, house.eave, SOUTH]);
  const shop = rooms.add([middle, FLOOR, NORTH], [EAST, house.eave, SOUTH]);
  rooms.portal(living, shop, [middle, FLOOR, house.z + WAY[0]], [middle, FLOOR + 2.05, house.z + WAY[1]]);
  rooms.portal(living, rooms.outside, [WEST, SIDE_WINDOW.low, NORTH + SIDE_WINDOW.from], [WEST, SIDE_WINDOW.high, NORTH + SIDE_WINDOW.to]);
  rooms.portal(shop, rooms.outside, [WEST + FRONT_WINDOW.from, FRONT_WINDOW.low, SOUTH], [WEST + FRONT_WINDOW.to, FRONT_WINDOW.high, SOUTH]);
  rooms.occluder([WEST + 0.22, 0.4, NORTH + 0.01], [EAST - 0.22, house.eave - 0.15, NORTH + 0.11]);
  rooms.occluder([EAST - 0.11, 0.4, NORTH + 0.22], [EAST - 0.01, house.eave - 0.15, SOUTH - 0.22]);
  addInterior(area, wood, sheet, living, shop);
  area.ground('wood', { at: [house.x, FLOOR, house.z], box: [house.width, 0.34, house.depth] });
  area.ground('wood', { at: [house.x, FLOOR, SOUTH + house.porch / 2], box: [house.width, 0.34, house.porch] });
  area.ground('wood', { at: [DOOR_X, 0.17, PORCH + 0.16], box: [1.5, 0.22, 0.3] });
  const roomBoards = [[-1.82, -0.4], [-0.95, 0.82], [-2.65, 1.5], [-1.1, 1.96], [-0.12, 2.29], [0.88, 1.29], [1.85, 0.53], [1.15, -1.05]];
  const porchBoards = [[-2.66, 1.34], [-1.74, 0.76], [-0.92, 1.34], [-0.2, 1.51], [0.05, 0.46], [0.81, 0.98], [1.68, 1.38], [2.58, 0.75]];
  roomBoards.forEach(([x, z], i) => area.footsteps.board([house.x + x, FLOOR, house.z + z], BOARD_TAKES[i], 0.86 + 0.039 * i));
  porchBoards.forEach(([x, z], i) => area.footsteps.board([house.x + x, FLOOR, SOUTH + z], BOARD_TAKES[(i + 3) % 8], 0.91 + 0.037 * i));
  const [north, south] = [-house.depth / 2, house.depth / 2];
  // The boards have gaps, so a good part of the wind and the birds is still heard inside.
  area.shelter({ at: at(0, HEIGHT / 2, 0), box: [7, HEIGHT, 5.2], closed: () => 0.6 });
  area.block({ box: [0.12, HEIGHT, WAY[0] - north], at: at(WALL_X, HEIGHT / 2, (north + WAY[0]) / 2) });
  area.block({ box: [0.12, HEIGHT, south - WAY[1]], at: at(WALL_X, HEIGHT / 2, (south + WAY[1]) / 2) });
  area.block({ box: [0.12, HEIGHT - 2.05, 1], at: at(WALL_X, (HEIGHT + 2.05) / 2, (WAY[0] + WAY[1]) / 2) });
  const door = addDoor(area, wood, sheet);
  // The wood leaf is smaller than the rough opening. Light and the interior show through its gaps.
  for (const [left, right] of [[DOOR.from, DOOR.from + 0.04], [DOOR.to - 0.04, DOOR.to]]) {
    rooms.portal(living, rooms.outside, [WEST + left, DOOR.low, SOUTH], [WEST + right, DOOR.high, SOUTH]);
  }
  rooms.portal(living, rooms.outside, [WEST + DOOR.from, DOOR.low, SOUTH], [WEST + DOOR.to, DOOR.high, SOUTH], null, () => door.value > 0);
  addPorchBoards(area, (prop, size, row) => {
    cover(area, prop, wood, size, row, 0xcdb9a4);
    breaks(area, prop, { size, row, tint: 0xcdb9a4, paint: wood });
  });
  addWoodpile(area, wood);
  const first = area.scene.children.length;
  addLivingRoom(area);
  addGenerator(area);
  for (let i = first; i < area.scene.children.length; i++) {
    const object = area.scene.children[i];
    if (!area.physics.props.some(({ mesh }) => mesh === object)) rooms.sort(object);
  }
  area.surface = 'earth';
  addChime(area, [13.43, 2.4, PORCH - 0.8]);
}

const HOUSE_KNOBS: [V3, V3] = [[-0.8, 1, -0.045], [-0.8, 1, 0.045]];

function addDoor(area: Area, paint: Material, metal: Material) {
  // Hinged on the east side; it swings into the house.
  const door = area.hinge({ name: 'house_door', at: [WEST + DOOR.to - 0.02, FLOOR, SOUTH - 0.05], axis: 'y', degrees: -100, locked: true, heavy: 0.3, knobs: HOUSE_KNOBS, onLocked: () => area.remark('porch') });
  area.block({ parent: door.part, box: [0.86, 2, 0.05], at: [-0.44, 1.02, 0] });
  const look = new Builder();
  const pale = 0xb5a08b;
  for (let i = 0; i < 6; i++) board(look, [0.139, 1.08, 0.03], [-0.085 - i * 0.142, 0.56, 0], { color: i % 2 ? pale : 0xa8937e });
  for (const y of [0.09, 1.1, 1.97]) board(look, [0.86, 0.13, 0.045], [-0.44, y, 0], { color: 0xc2ad97 });
  for (const x of [-0.06, -0.82]) board(look, [0.1, 2, 0.045], [x, 1.02, 0], { color: 0xbca791 });
  board(look, [0.05, 0.85, 0.04], [-0.44, 1.54, 0], { color: 0xbca791 });
  look.shade((p) => 0.42 + 0.1 * p.y);
  const leaf = new Mesh(look.build(), paint);
  leaf.name = 'shack_door_wood';
  door.part.add(leaf);
  const fittings = new Builder(onSheet(PLAIN));
  fittings.box([0.7, 0.78, 0.008], [-0.44, 1.53, 0], { color: 0x14181a });
  for (const knob of HOUSE_KNOBS) fittings.ball(0.03, knob, { color: 0x9b7a42 });
  fittings.box([0.05, 0.16, 0.056], [-0.8, 1.0, 0], { color: 0x5a4a30 });
  const hardware = new Mesh(fittings.shade(() => 0.7).build(), metal);
  hardware.name = 'shack_door_hardware';
  door.part.add(hardware);

  // Three boards, nailed on. The crowbar pries them off and the axe knocks them off; once they are off they stay off.
  let nailed = 0;
  let tried = false;
  const open = area.marked('door_free');
  door.locked = !open;
  for (const [i, [height, tilt]] of (open ? [] : [[0.7, -6], [1.25, 8], [1.7, -4]]).entries()) {
    const place: V3 = [DOOR_X, FLOOR + height, SOUTH + 0.0535];
    const plank = area.prop({ name: `plank_${i + 1}`, tag: 'plank', box: [1.3, 0.15, 0.035], at: place, turn: [0, 0, tilt], color: 0xa08c70, material: WOOD, knocks: 'board' });
    cover(area, plank, paint, [1.3, 0.15, 0.035], i * 5 + 2);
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
    breaks(area, plank, { size: [1.3, 0.15, 0.035], row: i * 5 + 2, tint: 0xe6d2ba, paint, free: () => !plank.stuck });
    // The claw goes behind the end of the board, and the handle sticks out toward the player.
    const [x, y, z] = place;
    const turn = plank.mesh.quaternion.clone();
    const pry = area.pry({
      name: `nails_${i + 1}`, at: [x + 0.5, y, z + 0.03], axis: [1, 0, 0], tool: 'crowbar', degrees: 25,
      onPush: (part) => { if (plank.stuck) area.physics.moveTo(plank, new Vector3(x, y, z + 0.05 * part), turn); },
      onDone: () => loose([0.3, 0.6, 1.2], [0, 0, 1.5]),
    });
    area.chop({
      name: `chop_${i + 1}`, target: () => (plank.stuck === Infinity ? plank : null),
      onChop: () => { pry.done = true; loose([0.15, 0.3, 1.1], [2, 0.6, tilt > 0 ? -2.5 : 2.5]); },
    });
    const loose = (way: V3, spin: V3) => {
      if (plank.stuck !== Infinity) return;
      area.physics.free(plank);
      plank.onRefuse = undefined;
      plank.body.setLinvel(new Vector3(...way), true);
      plank.body.setAngvel(new Vector3(...spin), true);
      if (--nailed) return;
      door.locked = false;
      area.mark('door_free');
      area.check('crowbar');
      area.remark('planks_off');
    };
  }
  area.zone({ name: 'porch', at: [DOOR_X, FLOOR + 1, PORCH - 0.9], size: [2.6, 2, 2], once: true, onEnter: () => area.remark('porch') });
  area.zone({ name: 'inside', at: at(-1.5, 1, 0), size: [4, 2, 5.2], once: true, onEnter: () => area.remark('inside') });
  return door;
}

/** Covers a loose object that is a plain box for the physics with a board from the picture. */
function cover(area: Area, prop: Prop, paint: Material, size: V3, row: number, tint = 0xe6d2ba) {
  const mesh = prop.mesh as Mesh;
  const geometry = board(new Builder(), size, [0, 0, 0], { row, color: tint }).shade(() => 0.8).build();
  mesh.name = 'shack_pry_wood';
  mesh.geometry = geometry;
  area.whenGone(prop, () => geometry.dispose());
  mesh.material = paint;
}

/** Behind the house: the hermit's firewood, and his axe. */
function addWoodpile(area: Area, paint: Material) {
  const [x, z] = [WEST + house.width + 0.75, NORTH + 1.5];
  const look = new Builder();
  const log = (radius: number, long: number, place: V3, turn: V3, shift: number) => {
    look.rod(radius, long, place, {
      turn, sides: 11, color: 0xb08f70,
      uv: (p, f) => (Math.abs(f.y) > 0.9 ? [0.3 + p.x * 0.3, (4.6 + p.z * 1.2) / 16] : [shift + p.y * 0.26, (Math.floor(shift * 13) + 0.42 + 0.26 * (1 + Math.sin(Math.atan2(f.z, f.x) * 2))) / 16]),
    });
  };
  [6, 5].forEach((count, row) => {
    for (let i = 0; i < count; i++) {
      const r = 0.098 + ((i * 7 + row * 5) % 4) * 0.006;
      log(r, 0.82 + ((i * 3 + row) % 4) * 0.05, [x + ((i + row) % 3) * 0.03, 0.1 + row * 0.175, z - 0.55 + (i + row / 2) * 0.215], [i * 40, 0, 90], (i * 0.19 + row * 0.37) % 1);
    }
  });
  area.block({ box: [0.9, 0.37, 1.25], at: [x, 0.185, z] });
  const block: V3 = [x + 0.2, 0, z + 1.55];
  log(0.24, 0.5, [block[0], 0.25, block[2]], [0, 0, 0], 0.4);
  area.block({ cylinder: [0.24, 0.5], at: [block[0], 0.25, block[2]] });
  for (let i = 0; i < 9; i++) board(look, [0.05, 0.02, 0.16 + (i % 3) * 0.04], [block[0] + Math.sin(i * 2.4) * (0.35 + i * 0.03), 0.02, block[2] + Math.cos(i * 2.4) * (0.35 + i * 0.03)], { turn: [0, i * 70, 0], color: 0xf0d8b4 });
  look.shade((p, n) => (0.42 + 0.4 * Math.max(0, n.y) + 0.12 * n.x) * Math.min(1, 0.55 + p.y));
  area.scene.add(new Mesh(look.build(), paint));
  addFirewood(area, [x, 0.37, z], block);
  // The axe still stands in the block.
  const axe = area.prop({
    name: 'axe', tag: 'axe', dress: 'axe', box: [0.03, 0.045, 0.66], at: [block[0] + 0.130, 0.685, block[2] + 0.067], turn: [-18, 62, 0], color: 0x9a7448, material: WOOD,
    knocks: 'axe', head: { box: [0.03, 0.154, 0.1], at: [0, -0.045, -0.302] }, tip: [0, -0.115, -0.302],
  });
  axe.grip = new Vector3(0, 0, 0.27);
  axe.slip = 1.5; // it may lag behind a good swing
  area.physics.fix(axe, 0.08);
  axe.onGrab = () => { axe.onGrab = undefined; area.remark('axe'); };
}

/** Loose pieces on top of the pile. One that is put on the block can be split. */
function addFirewood(area: Area, [x, top, z]: V3, block: V3) {
  const { radius, long } = LOG;
  const below: Prop[] = [];
  for (let i = 0; i < 7; i++) {
    const upper = i > 3;
    const at: V3 = [x + [0.02, -0.05, 0.04, -0.02, 0.05, -0.03, 0.01][i], top + radius + (upper ? 0.17 : 0), z + (upper ? (i - 5) : (i - 1.5)) * 0.198];
    const log = area.prop({ name: `firewood_${i + 1}`, tag: 'firewood', dress: 'log', cylinder: [radius, long], at, turn: [i * 50, 0, 90], color: 0xb08f70, material: WOOD, knocks: 'log' });
    area.physics.fix(log, 0.03);
    // The upper ones roll off when one is pulled out from under them.
    if (upper) log.onGrab = () => { log.onGrab = undefined; if (!area.marked('split')) area.remark('firewood'); };
    else {
      below.push(log);
      log.onFree = () => { for (const other of area.physics.props) if (other.tag === 'firewood' && !below.includes(other) && other.stuck === 0.03) area.physics.free(other); };
    }
  }
  // With nothing on it, the axe itself stays in the block, at the angle of the blow.
  area.bite({ name: 'stump_top', at: [block[0], 0.25, block[2]], cylinder: [0.24, 0.5], free: () => !stump.prop });
  const stump = area.socket({ name: 'stump', at: [block[0], 0.5 + long / 2, block[2]], accepts: 'firewood', reach: 0.24 });
  area.chop({
    name: 'split', target: () => stump.prop,
    onChop: (log) => {
      const { player } = area.game;
      area.physics.free(log);
      area.remove(log);
      area.sound.play('split', stump.place);
      // The halves fall to the left and the right of whoever swings the axe.
      const away = stump.position().sub(player.head()).setY(0).normalize();
      const right = away.lengthSq() ? new Vector3(-away.z, 0, away.x) : new Vector3(1, 0, 0);
      const litter = woodLitter(area);
      for (const side of [1, -1]) {
        const way = right.clone().multiplyScalar(side);
        if (!litter.makeRoom()) {
          litter.fly(stump.position(), 5, way, 0.5, 1.8);
          continue;
        }
        const half = area.prop({ tag: 'kindling', dress: 'half_log', box: [radius * 0.95, long, radius * 1.85], at: stump.position().addScaledVector(way, radius * 0.55).toArray(), color: 0xc79a66, material: WOOD, knocks: 'log' });
        area.physics.moveTo(half, half.mesh.position, new Quaternion().setFromUnitVectors(new Vector3(1, 0, 0), way));
        litter.add(half, radius * radius * long);
        const chop = area.chop({
          name: `split_kindling_${half.mesh.id}`,
          target: () => area.time >= ready ? half : null,
          onChop: () => {
            const position = half.mesh.position.clone();
            area.remove(half);
            litter.fly(position, 8, way, position.y - 0.2, 1.8);
            area.sound.play('split', stump.place);
          },
        });
        const ready = area.time + 0.7;
        area.whenGone(half, () => chop.remove());
        half.body.setLinvel(way.clone().multiplyScalar(1.3).addScaledVector(away, 0.2).setY(0.7), true);
        half.body.setAngvel(away.clone().multiplyScalar(side * 4), true);
      }
      if (area.marked('split')) return;
      area.mark('split');
      void area.wait(0.8).then(() => area.remark('split'));
    },
  });
}

function addLivingRoom(area: Area) {
  // Table with one place laid, as if somebody had just got up.
  const [tx, , tz] = TABLE;
  area.block({ box: [1.1, 0.05, 0.7], at: at(tx, 0.73, tz) });
  for (const [dx, dz] of [[-0.48, -0.28], [0.48, -0.28], [-0.48, 0.28], [0.48, 0.28]]) area.block({ box: [0.06, 0.7, 0.06], at: at(tx + dx, 0.35, tz + dz) });
  addChair(area, at(tx, 0, tz + 0.72), 180);
  area.block({ box: [BED_LOOK.wide, BED_LOOK.top, BED_LOOK.long], at: at(BED[0], BED_LOOK.top / 2, BED[2]) });
  area.prop({ name: 'pillow', tag: 'pillow', dress: 'pillow', box: [0.54, 0.11, 0.29], at: at(BED[0], BED_LOOK.top + 0.06, BED[2] + 0.7), color: 0xd8ceb4, material: CLOTH });
  addStove(area, at(...STOVE));
  // The hermit's tins, on the shelf.
  area.block({ box: SHELF.size, at: at(...SHELF.at) });
  const shelf = SHELF.at[1] + SHELF.size[1] / 2;
  for (const [i, [look, dx, turn]] of ([['beans', -0.5, 20], ['beans', -0.4, -35], ['corn', -0.27, 10], ['ham', -0.1, 6], ['tuna', 0.1, -12], ['tuna', 0.22, 30], ['corn', 0.4, -20]] as const).entries()) {
    const shape: Shape = look === 'ham' ? { box: [0.115, 0.17, 0.06] } : { cylinder: look === 'tuna' ? [0.043, 0.054] : [0.037, 0.112] };
    const high = shape.box?.[1] ?? shape.cylinder![1];
    const tin = area.prop({ name: `tin_${i + 1}`, tag: 'tin', dress: look, ...shape, at: at(SHELF.at[0] + dx, shelf + high / 2 + 0.002, SHELF.at[2] + 0.02), turn: [0, turn, 0], color: 0xb0aca0, material: METAL, knocks: 'tin' });
    tin.onGrab = () => { if (area.marked('tins')) return; area.mark('tins'); area.remark('tins'); };
  }
  area.prop({ name: 'plate', tag: 'plate', dress: 'plate', cylinder: [0.11, 0.036], at: at(tx, 0.775, tz + 0.15), color: 0xd8dcd6, knocks: 'dish' });
  area.prop({ name: 'cup', tag: 'cup', dress: 'cup', cylinder: [0.041, 0.0785], at: at(tx + 0.28, 0.797, tz), turn: [0, 60, 0], color: 0xa8b7c0, material: TIN, knocks: 'tin' });
  const note = area.page({ name: 'hermit_note', at: at(tx - 0.33, 0.76, tz), turn: [-90, 0, 0] },
    'Nov 2, 1958\n\nThey do not like the noise.\nAs long as it runs they walk right past the house.\n\nTook the good plug out of the Ford and put it in the generator.\n\nTank went dry in March. It has not stopped. I have stopped asking.');
  note.onGrab = () => { note.onGrab = undefined; void area.say('hermit_note'); };

  // Chest of drawers with a spark plug that does not fit.
  const { wide, high, deep } = DRESSER_LOOK;
  const chest = area.group(at(...DRESSER), -90);
  area.block({ parent: chest, box: [wide, 0.03, deep], at: [0, high - 0.015, 0] });
  area.block({ parent: chest, box: [wide, 0.7, 0.02], at: [0, 0.43, -deep / 2 + 0.02] });
  for (const side of [-1, 1]) area.block({ parent: chest, box: [0.05, 0.78, deep], at: [side * 0.52, 0.39, 0] });
  const paint = objectPaint();
  DRAWERS.forEach(([middle, tall], i) => {
    const drawer = area.slider({ name: `drawer_${i + 1}`, parent: chest, at: [0, middle, 0.213], slide: [0, 0, 0.3], sounds: DRAWER_SOUNDS });
    const front = new Mesh(drawDrawer(i).shade((p, n) => (p.z < -0.02 ? 0.35 + 0.15 * n.y : 0.75)).build(), paint);
    front.name = 'shack_drawer_wood';
    drawer.part.add(front);
    const block = (box: V3, place: V3) => area.block({ parent: drawer.part, box, at: place });
    block([0.95, tall - 0.01, 0.022], [0, 0, 0]);
    block([0.93, 0.02, 0.38], [0, -tall / 2 + 0.008, -0.2]);
    for (const side of [-1, 1]) block([0.02, tall - 0.05, 0.38], [side * 0.46, -0.014, -0.2]);
    block([0.93, tall - 0.05, 0.02], [0, -0.014, -0.385]);
  });
  const long = plug(area, 'long_plug', 'long_plug', 'long_plug', chest.localToWorld(new Vector3(0.15, DRAWERS[0][0] - 0.05, 0.05)));
  area.physics.moveTo(long, long.mesh.position, long.mesh.quaternion.clone().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2));

  const photo = area.item('picnic_photo', at(DRESSER[0], high + 0.09, -2.42), [-8, -90, 0]);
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

/** The drawer of the workbench. A second wrench lies in it, for whoever left theirs in the truck. */
function addBenchDrawer(area: Area) {
  const { wide, high, deep, middle, front } = BENCH_DRAWER;
  const bench = area.group(at(...BENCH));
  const drawer = area.slider({ name: 'bench_drawer', parent: bench, at: [0, middle, front], slide: [0, 0, 0.24], sounds: DRAWER_SOUNDS });
  const frontMesh = new Mesh(drawBenchDrawer().shade((p, n) => (p.z < -0.02 ? 0.4 + 0.15 * n.y : 0.85)).build(), objectPaint());
  frontMesh.name = 'shack_bench_wood';
  drawer.part.add(frontMesh);
  const block = (box: V3, place: V3) => area.block({ parent: drawer.part, box, at: place });
  block([wide, high, 0.022], [0, 0, -0.011]);
  block([wide - 0.02, 0.016, deep], [0, -high / 2 + 0.008, -deep / 2]);
  for (const side of [-1, 1]) block([0.016, high - 0.03, deep], [side * (wide / 2 - 0.018), -0.012, -deep / 2]);
  block([wide - 0.02, high - 0.03, 0.06], [0, -0.012, -deep - 0.015]); // thick, so that a jerk cannot pull it through what lies in here
  const spare = area.prop({
    name: 'spare_wrench', tag: 'wrench', dress: 'wrench', box: [0.035, 0.018, 0.24], tip: [0, 0, -0.15], color: 0xb9c2c9, material: METAL,
    at: bench.localToWorld(new Vector3(0.012, middle - high / 2 + 0.028, front - deep * 0.68)).toArray(), turn: [0, 84, 0],
  });
  spare.onGrab = () => {
    spare.onGrab = undefined;
    const { sack } = area.game.progress;
    if (!sack.includes('wrench')) area.remark('spare_wrench');
  };
}

function addGenerator(area: Area) {
  const place: V3 = at(2.25, 0, -0.6);
  const [gx, gy, gz] = place;
  const generator = area.group(place);
  area.block({ parent: generator, box: [0.95, 0.5, 0.6], at: [0, 0.3, 0] });
  area.block({ parent: generator, box: [0.88, 0.2, 0.32], at: [0, 0.66, -0.095] });
  // The workbench, and what can be taken from it.
  const top = BENCH_LOOK.high;
  area.block({ box: [BENCH_LOOK.wide, 0.1, BENCH_LOOK.deep], at: at(BENCH[0], top - 0.05, BENCH[2]) });
  area.block({ box: [1.32, 0.04, 0.4], at: at(BENCH[0], 0.255, BENCH[2]) });
  for (const dx of [-0.65, 0.65]) area.block({ box: [0.09, top, 0.46], at: at(BENCH[0] + dx, top / 2, BENCH[2]) });
  addBenchDrawer(area);
  area.surface = 'metal';
  area.block({ box: [0.13, 0.16, 0.32], at: at(1.86, top + 0.08, -2.3) });
  area.surface = 'wood';
  for (const [i, [dx, dz, turn]] of ([[2.3, -2.5, -25], [2.6, -2.42, 40], [2.98, -2.5, 200]] as const).entries()) {
    area.prop({ name: `oil_can_${i + 1}`, tag: 'oil_can', dress: 'oil_can', cylinder: [0.05, 0.1], at: at(dx, top + 0.052, dz), turn: [0, turn, 0], color: 0x8e231c, material: TIN, knocks: 'tin' });
  }
  for (const [i, [dx, dz, turn]] of ([[3.12, -1.28, -82], [3.14, -0.9, -100]] as const).entries()) {
    const can = area.prop({ name: `gas_can_${i + 1}`, tag: 'gas_can', dress: 'gas_can', box: [0.368, 0.212, 0.262], at: at(dx, 0.11, dz), turn: [0, turn, 0], color: 0x9c2a1c, material: { ...TIN, density: 90 }, knocks: 'drum' });
    can.onGrab = () => { if (area.marked('gas')) return; area.mark('gas'); area.remark('gas'); };
  }
  generator.add(new Mesh(drawGenerator().shade((p, n) => 0.5 + 0.2 * n.y + 0.3 * Math.min(1, p.y)).build(), objectPaint()));
  area.sign({ parent: generator, at: [-0.14, 0.668, 0.068], width: 0.24, height: 0.11, paper: '#d8cdb0', ink: '#222', line: 0.04, centred: true }, 'FUEL: EMPTY\nsince 1958');
  // The cap of its tank. Whoever takes it off sees that it is as dry as the plate says.
  const cap = area.prop({ name: 'tank_cap', tag: 'tank_cap', dress: 'tank_cap', cylinder: [0.046, 0.028], at: [0, 1, 0], color: 0xa5a29a, material: METAL });
  const filler = area.socket({ name: 'tank_filler', parent: generator, at: [FILLER[0], FILLER[1] + 0.0175, FILLER[2]], accepts: 'tank_cap', reach: 0.09, holds: cap });
  area.screw({
    name: 'tank_thread', socket: filler, turns: 0.5, rise: 0.012, sounds: { turn: 'lid_turn', out: 'lid' },
    onOut: () => { if (area.marked('tank')) return; area.mark('tank'); area.remark('tank'); },
  });
  comesBack(area, cap, filler, 5, () => cap.mesh.position.distanceTo(filler.position()) > 3);
  const glass = new MeshBasicMaterial({ transparent: true, depthWrite: false });
  const bulb = new Mesh(new LatheGeometry(BULB.map((p) => new Vector2(...p)), 20), glass);
  const pivot = area.group(at(LIGHT[0], HEIGHT, LIGHT[2]));
  const fixture = area.group([0, LIGHT[1] - HEIGHT, 0], 0, pivot);
  fixture.add(new Mesh(drawSocket(HEIGHT - LIGHT[1] - 0.17).shade(() => 0.55).build(), objectPaint()));
  bulb.name = 'generator_bulb';
  bulb.renderOrder = 2;
  const halo = new Sprite(new SpriteMaterial({ map: roundGlow(), color: 0xffc070, blending: AdditiveBlending, depthWrite: false }));
  halo.scale.setScalar(0.34);
  halo.name = 'generator_bulb_glow';
  fixture.add(bulb, halo);
  const lamp = area.lamp([-0.3, -0.05, 0.1], { strength: LAMP, reach: 9, parent: fixture });
  lamp.name = 'generator_light';
  bulbSwing(area, pivot, bulb);
  const eerie = area.decor({ box: [0.3, 0.012, 0.004], at: [gx - 0.16, gy + 0.13, gz + 0.253], color: 0x5ff0d0, glow: 0.9 });

  const good = plug(area, 'good_plug', 'plug', 'plug');
  let running = true;
  /** How tight the plug is, from 0 to 1. */
  let loose = 1;
  let switched = true;
  power(true);
  const hole = area.socket({ name: 'generator_socket', parent: generator, at: [0.26, 0.66, 0.2], accepts: 'plug', holds: good });
  function power(on: boolean) {
    running = on;
    eerie.visible = on;
    light();
  }
  function light() {
    const on = running && switched;
    lamp.intensity = on ? LAMP : 0;
    halo.visible = on;
    glass.color.set(on ? 0xffdf9e : 0x8d9694);
    glass.opacity = on ? 0.94 : 0.22;
  }
  // The string beside the bulb: a tug puts the light out, and another tug puts it on again.
  const string = area.slider({
    name: 'light_string', parent: fixture, at: KNOB, slide: [0, -0.06, 0], returns: true, ghost: 'always', handle: [0, -0.02, 0], sounds: {},
    onOpen: () => {
      switched = !switched;
      area.sound.play('pull', string.part);
      light();
    },
  });
  string.part.add(new Mesh(drawString().build(), objectPaint()));
  area.block({ parent: string.part, box: [0.03, 0.05, 0.03], at: [0, -0.02, 0] });
  area.screw({
    name: 'generator_thread', socket: hole, ...PLUG_THREAD,
    onStiff: () => area.remark('plug_tight'),
    onLoose: () => area.remark('plug_loose'),
    // The light flickers more the looser the plug gets.
    onTurn: (part) => { loose = part; if (running && switched) lamp.intensity = LAMP * (0.35 + 0.65 * part + (part < 0.8 ? Math.sin(part * 90) * 0.2 : 0)); },
    onOut: () => {
      if (!running) return;
      power(false);
      area.sound.play('thud', generator, 0.8);
      area.sound.ambience('none');
      void area.wait(1.5).then(() => { void area.say('dark'); return area.wait(6); }).then(() => area.sound.ambience('wind', 0.12));
    },
    onTight: () => power(true),
  });
  area.zone({ name: 'generator_room', at: at(2.25, 1, 0), size: [2.5, 2, 5.2], once: true, onEnter: () => void area.say('generator') });

  // There are no shadows, so indoors the daylight is turned down by hand.
  let daylight = 1;
  const chug = generator.position.y;
  // The engine stands behind the plug, and that is where it is heard.
  const engine = area.loop('generator', area.group([0.2, 0.42, 0.1], 0, generator), ENGINE_REACH);
  let turns = 0;
  area.onUpdate((dt) => {
    const eyes = area.game.player.head();
    const indoors = Math.abs(eyes.x - house.x) < house.width / 2 && Math.abs(eyes.z - house.z) < house.depth / 2;
    const wish = !indoors ? 1 : running && switched ? 0.45 : 0.1;
    if (daylight !== wish) area.dim(daylight += Math.max(-dt, Math.min(dt, wish - daylight)));
    // It takes a moment to run down, and to run up again. A loose plug makes it stumble.
    const stumble = running && loose < 0.8 ? 0.18 * Math.max(0, Math.sin(area.time * 9) * Math.sin(area.time * 23)) : 0;
    turns += Math.max(-dt / 1.6, Math.min(dt / 0.8, (running ? 1 - stumble : 0) - turns));
    engine.set(ENGINE_LOUD * Math.min(1, turns * 1.6), 0.4 + 0.6 * turns);
    generator.position.y = chug + Math.abs(Math.sin(area.time * 22)) * 0.004 * turns;
  });
}
