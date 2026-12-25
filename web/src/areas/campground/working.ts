import { CanvasTexture, CylinderGeometry, DoubleSide, Mesh, PlaneGeometry, SRGBColorSpace, TorusGeometry, Vector3, type IUniform, type Object3D } from 'three';
import type { Area, V3 } from '../../engine/area';
import type { Daylight } from '../../engine/paint';
import { METAL } from '../../engine/physics';
import { turnOf } from '../../engine/shapes';
import { change } from '../lake-road/paints';
import type { Wind } from '../roadside/wind';
import { wear } from './camp';
import { THINGS } from './layout';
import { SWING_BAR } from './models/camping';
import { TAPS, TAP_TURNS, WOOD_SIGN } from './models/lakeside';
import { COUNTER_TOP, OFFICE_DOOR } from './models/office';
import type { Placed } from './place';

/** Small things are only drawn within so many metres. */
const SEEN = 26;

/** What a campground needs besides its looks: a door and a bell, running water, swings, horseshoes, a flag and signs. */
export function addWorkingThings(area: Area, { places, loose }: Placed, daylight: Daylight, wind: Wind, time: IUniform<number>) {
  const small: { thing: Object3D; at: Vector3 }[] = [];
  const nearby = (thing: Object3D) => { small.push({ thing, at: thing.getWorldPosition(new Vector3()) }); };
  area.onUpdate(() => {
    const eyes = area.game.player.head();
    for (const { thing, at } of small) thing.visible = at.distanceTo(eyes) < SEEN;
  });
  addOffice(area, places['office 0'], loose);
  addTaps(area, places, loose, daylight, nearby);
  addSwings(area, places['swing_frame 0'], loose, wind);
  addHorseshoes(area, daylight);
  addFlag(area, places['flagpole 0'], daylight, wind, time);
  const board = (i: number, text: string) => {
    const { wide, high, y, front } = WOOD_SIGN;
    const sign = area.sign({ parent: places[`wood_sign ${i}`], at: [0, y, front + 0.004], width: wide - 0.08, height: high - 0.08, ink: '#3a2110', paper: '#c89c68', line: 0.085, centred: true }, text);
    nearby(sign);
  };
  board(0, 'MAIN STREET\n↑');
  board(1, '← BOAT LAUNCH');
  board(2, '↑ TENT SITES\n1 to 10');
  board(3, 'BEACH\nand dock');
}

function addOffice(area: Area, office: Object3D, loose: Placed['loose']) {
  const [[, , turn]] = THINGS.office;
  let slam = false;
  const door = area.hinge({
    name: 'office_door', parent: office, at: OFFICE_DOOR, axis: 'y', degrees: -98, handle: [0.89, 1, 0.03], ghost: 'open', returns: true,
    onClose: () => { slam = !slam; area.sound.play(slam ? 'screen_door_shut_1' : 'screen_door_shut_2', door.part, 1, 0.6); }, sounds: { start: 'screen_door_open' },
  });
  door.part.add(loose('office_door', turn));
  area.block({ parent: door.part, box: [0.91, 2.02, 0.04], at: [0.465, 1.01, 0] });
  // The bell on the counter.
  const at: V3 = [COUNTER_TOP[0], COUNTER_TOP[1], COUNTER_TOP[2]];
  const bell = area.group(at, 0, office);
  area.decor({ parent: bell, cylinder: [0.045, 0.012], at: [0, 0.006, 0], color: 0x2a2a2a });
  const dome = area.decor({ parent: bell, ball: 0.038, at: [0, 0.016, 0], color: 0xd9dcdf, glow: 0.35 });
  area.button({ name: 'office_bell', parent: bell, at: [0, 0.058, 0], turn: [-90, 0, 0], size: [0.018, 0.018], travel: 0.006, sounds: { in: 'desk_bell', out: 'desk_bell' }, onChange() {} });
  area.selectable({ name: 'office_bell.ring', object: dome, label: 'Ring', range: 1.6, action: () => area.sound.play('desk_bell', bell) });
}

/** Each hookup has a tap that runs. */
function addTaps(area: Area, places: Placed['places'], loose: Placed['loose'], daylight: Daylight, nearby: (thing: Object3D) => void) {
  const water = daylight.paint({ color: 0xc4dbe4, transparent: true, opacity: 0.55, vertexColors: false });
  const stream = new CylinderGeometry(0.009, 0.013, 1, 6).translate(0, -0.5, 0);
  THINGS.hookup.forEach((_, i) => {
    TAPS.forEach((at, side) => {
      const stem = area.group(at, 0, places[`hookup ${i}`]);
      stem.quaternion.copy(turnOf(TAP_TURNS[side]));
      const wheel = loose('tap_handle');
      nearby(wheel);
      if (!side) { stem.add(wheel); return; }
      const falling = new Mesh(stream, water);
      falling.position.set(at[0] + 0.03, 0.675, at[2]);
      falling.scale.y = 0.6;
      falling.visible = false;
      places[`hookup ${i}`].add(falling);
      const running = area.loop('tap_water', falling, 1.4);
      const tap = area.crank({
        name: `tap_${i + 1}`, parent: stem, at: [0, 0, 0], axis: 'z', turns: 0.75, heavy: 0.2,
        onTurn: (value) => {
          falling.visible = value > 0.04;
          falling.scale.set(0.4 + value, 0.6, 0.4 + value);
          running.set(value > 0.04 ? 0.25 + 0.5 * value : 0, 0.92 + 0.12 * value);
        },
      });
      tap.part.add(wheel);
      area.block({ parent: tap.part, box: [0.075, 0.075, 0.016], at: [0, 0, 0] });
    });
  });
}

/** Two swings that a hand can push, and that the wind moves a little. */
function addSwings(area: Area, frame: Object3D, loose: Placed['loose'], wind: Wind) {
  const LONG = 1.73;
  const creaks = ['swing_1', 'swing_2', 'swing_3'] as const;
  for (const x of [-0.62, 0.62]) {
    const seat = loose('swing_seat');
    seat.position.set(x, SWING_BAR - 0.06, 0);
    frame.add(seat);
    let [out, speed, side, count] = [0, 0, 1, 0];
    const seatAt = new Vector3();
    const before = area.game.player.hands.map(() => new Vector3());
    const hand = new Vector3();
    area.onUpdate((dt) => {
      const step = Math.min(dt, 0.04);
      const pull = 9.8 / LONG;
      speed += (-pull * Math.sin(out) - speed * 0.12 + (wind.force - 0.15) * 0.16 * Math.sin(area.time * 2.35 + x)) * step;
      seatAt.set(0, -LONG, 0).applyMatrix4(seat.matrixWorld);
      const along = new Vector3(0, 0, 1).transformDirection(frame.matrixWorld);
      area.game.player.hands.forEach(({ hold }, i) => {
        hold.getWorldPosition(hand);
        const moved = hand.clone().sub(before[i]);
        before[i].copy(hand);
        if (hand.distanceTo(seatAt) > 0.3 || moved.length() > 0.5) return;
        const push = -moved.dot(along) / Math.max(dt, 0.001) / LONG; // turning forward about x moves the seat back
        if (Math.abs(push) > 0.15) speed += (push - speed) * Math.min(1, step * 18);
      });
      out = Math.max(-1, Math.min(1, out + speed * step));
      seat.rotation.x = out;
      if (Math.sign(speed) !== side) {
        side = Math.sign(speed);
        if (Math.abs(out) > 0.09) area.sound.play(creaks[count++ % 3], seat, 0.95 + 0.1 * Math.random(), Math.min(0.5, Math.abs(out)), 2.5);
      }
    });
    area.register(`swing_${x < 0 ? 1 : 2}`, { push: (by: number) => { speed += by; }, get out() { return out; } });
  }
}

/** Two pairs of horseshoes to throw at the stakes. */
function addHorseshoes(area: Area, daylight: Daylight) {
  const [[px, pz]] = THINGS.horseshoe_pit.slice(1);
  const shape = new TorusGeometry(0.062, 0.011, 5, 12, Math.PI * 1.45).rotateZ(Math.PI * -0.225).rotateX(-Math.PI / 2).scale(1, 0.7, 1.12);
  [0x5c6a78, 0x5c6a78, 0x9a4a38, 0x9a4a38].forEach((color, i) => {
    const prop = area.prop({ name: `horseshoe_${i + 1}`, tag: 'horseshoe', box: [0.15, 0.022, 0.15], at: [px + 1.2 + 0.19 * (i % 2), 0.012, pz + 0.3 + 0.2 * Math.floor(i / 2)], color, material: METAL });
    wear(prop, new Mesh(shape, daylight.paint({ color, vertexColors: false })));
  });
  // The ring of iron on iron.
  THINGS.horseshoe_pit.forEach(([x, z], i) => {
    const stake = area.group([x, 0, z]);
    const post = area.block({ parent: stake, box: [0.03, 0.42, 0.03], at: [0, 0.21, 0] });
    const collider = area.makeSolid(post, { box: [0.034, 0.42, 0.034] });
    area.physics.onTouch(collider, ({ other, push }) => {
      if (other?.tag === 'horseshoe') area.sound.play(Math.random() < 0.5 ? 'horseshoe_1' : 'horseshoe_2', stake, 0.95 + 0.1 * Math.random(), Math.min(1, 0.3 + push * 0.2));
    });
    area.register(`stake_${i + 1}`, stake);
  });
}

/** Both flags of the picture: they lie on the wind, which blows from the west. */
function addFlag(area: Area, pole: Object3D, daylight: Daylight, wind: Wind, time: IUniform<number>) {
  const canvas = document.createElement('canvas');
  Object.assign(canvas, { width: 512, height: 540 });
  const g = canvas.getContext('2d')!;
  const fill = (color: string, x: number, y: number, w: number, h: number) => { g.fillStyle = color; g.fillRect(x, y, w, h); };
  for (let i = 0; i < 13; i++) fill(i % 2 ? '#f2efe8' : '#b02a35', 0, (i * 270) / 13, 512, 270 / 13 + 1);
  fill('#2c3560', 0, 0, 205, (270 * 7) / 13);
  g.fillStyle = '#f6f4ee';
  for (let row = 0; row < 9; row++) for (let i = 0; i < (row % 2 ? 5 : 6); i++) {
    const [x, y] = [17 + i * 34 + (row % 2) * 17, 15 + row * 14.4];
    g.beginPath();
    for (let k = 0; k < 10; k++) { const a = (k * Math.PI) / 5 - Math.PI / 2; const r = k % 2 ? 2.6 : 6; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); }
    g.fill();
  }
  fill('#f4f1ea', 0, 270, 512, 270); fill('#c8202c', 0, 270, 128, 270); fill('#c8202c', 384, 270, 128, 270);
  g.beginPath();
  const leaf = [[0, -100], [18, -66], [42, -78], [32, -24], [58, -50], [64, -34], [92, -38], [82, -8], [94, 2], [46, 38], [52, 56], [6, 50], [8, 96]];
  for (const [x, y] of [...leaf, ...leaf.map(([lx, ly]) => [-lx, ly]).reverse()]) g.lineTo(256 + x, 405 + y);
  g.fill();
  const map = new CanvasTexture(canvas);
  Object.assign(map, { colorSpace: SRGBColorSpace, anisotropy: 4 });
  const force: IUniform<number> = { value: 0.2 };
  const cloth = daylight.paint({ map, vertexColors: false, side: DoubleSide });
  change(cloth, 'camp flag', { time, force }, {
    head: 'uniform float time; uniform float force; varying float vFold;',
    // It hangs down when it is calm and stretches out in a gust.
    place: `
      float far = position.x;
      float lift = smoothstep(0.1, 0.75, force);
      float ripple = sin(far * 5.5 - time * (3.0 + 5.0 * lift) + position.y * 1.3) * (0.05 + 0.07 * lift) * min(1.0, far * 2.0);
      float reach = mix(0.38, 0.96, lift);
      transformed.x = far * reach;
      transformed.y = position.y - far * (1.0 - lift) * 0.75;
      transformed.z = ripple + sin(far * 9.0) * 0.07 * (1.0 - lift);
      vFold = 1.0 + ripple * 2.2;`,
    paintHead: 'varying float vFold;', paint: 'diffuseColor.rgb *= vFold;',
  });
  const flag = new Mesh(new PlaneGeometry(1.35, 1.42, 18, 6).translate(0.675, 0, 0), cloth);
  flag.position.set(0.05, 5.5, 0.05);
  flag.rotation.y = 0.35;
  flag.frustumCulled = false;
  pole.add(flag);
  const flap = area.loop('flag', flag, 2.2);
  area.onUpdate(() => { force.value += (wind.force - force.value) * 0.05; flap.set(0.08 + 0.75 * force.value, 0.9 + 0.2 * force.value); });
}
