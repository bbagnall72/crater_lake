import { DirectionalLight, Vector3, type Mesh } from 'three';
import type { Area, V3 } from '../../engine/area';
import { parkTruck } from '../../truck';
import { addExamined } from './examine';

const WOODEN = 0x7a5a3c;
const DARK = 0x4e3a28;
const ROPE = 0xb9a67c;
/** Where someone who fell in the water is put back. */
const BANK: V3 = [0, 0, 1.4];
/** The sunbeam runs north through the boathouse window to the little solar panel. */
const BEAM = { x: -4.3, y: 1.05, from: -6.5, to: -9.4 };
/** Seconds the panel has to stay dark before the lock gives up. */
const DARK_FOR = 1;

/**
 * Area 6. The scout camp. An arrow lowers the drawbridge, a torch burns the net off the boathouse,
 * and a stack of crates shades the panel that keeps the logbook's cache locked.
 */
export default function build(area: Area) {
  area.ground('grass');
  area.indoors({ dark: 0x93a9b5, fog: 70, light: 0.75, ambience: 'water' });
  const sun = new DirectionalLight(0xffe2b8, 1.3);
  sun.position.set(2, 9, 8);
  area.scene.add(sun);
  area.start = { at: [0, 0, 7.5], turn: 0 };
  parkTruck(area, [-1.6, 0, 7.7]);

  buildLand(area);
  buildArchery(area);
  buildBridge(area);
  buildFarBank(area);
  buildBoathouse(area);
  buildExits(area);

  if (!area.has('scout.bridge_down')) area.note('scout_bridge', 'Get the drawbridge down.');
  if (!area.has('scout.cache_open')) area.note('scout_cache', 'Get the boathouse lock open.');
  if (!area.has('scout.cache_open')) void area.wait(1.5).then(() => area.remark('arrive'));
  addExamined(area);
}

/** Something that stops the player but cannot be seen. */
function barrier(area: Area, width: number, depth: number, x: number, z: number) {
  const mesh = area.decor({ box: [width, 0.6, depth], at: [x, 0.3, z], color: 0x000000 });
  mesh.visible = false;
  return area.makeSolid(mesh, { box: [width, 0.6, depth] });
}

/** A barrier with a rope on posts to show where it is. It runs east-west or north-south. */
function fence(area: Area, from: [number, number], to: [number, number]) {
  const [width, depth] = [Math.abs(to[0] - from[0]), Math.abs(to[1] - from[1])];
  const [x, z] = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
  barrier(area, width || 0.1, depth || 0.1, x, z);
  area.decor({ box: [width || 0.03, 0.03, depth || 0.03], at: [x, 0.55, z], color: ROPE });
  const posts = Math.ceil(Math.max(width, depth) / 3.5);
  for (let i = 0; i <= posts; i++) {
    const part = i / posts;
    area.decor({ box: [0.08, 0.62, 0.08], at: [from[0] + (to[0] - from[0]) * part, 0.31, from[1] + (to[1] - from[1]) * part], color: DARK });
  }
}

function buildLand(area: Area) {
  const GRASS = 0x66714f;
  area.solid({ box: [38, 1, 30], at: [-11, -0.5, 15], color: GRASS });
  area.solid({ box: [38, 1, 30], at: [-11, -0.5, -18], color: GRASS });
  // Creek and lake: a bed to land on, and water to look at.
  area.solid({ box: [38, 0.2, 3], at: [-11, -1.6, -1.5], color: 0x2f3b3a });
  area.solid({ box: [22, 0.2, 60], at: [19, -1.6, 0], color: 0x2f3b3a });
  area.decor({ box: [38, 0.02, 3], at: [-11, -0.35, -1.5], color: 0x3d6a78 });
  area.decor({ box: [22, 0.02, 60], at: [19, -0.35, 0], color: 0x3d6a78 });

  fence(area, [-12, 0.12], [-0.85, 0.12]);
  fence(area, [0.85, 0.12], [8, 0.12]);
  fence(area, [-12, -3.12], [-0.85, -3.12]);
  fence(area, [0.85, -3.12], [8, -3.12]);
  fence(area, [8, 0.2], [8, 12]);
  fence(area, [8, -3.2], [8, -8.2]);
  fence(area, [8, -9.8], [8, -15]);
  // The edges of the camp.
  barrier(area, 0.2, 30, -12, -1.5);
  barrier(area, 20, 0.2, -2, 12);
  barrier(area, 20, 0.2, -2, -15);

  // The dock, with Theo's hat at the far end.
  area.ground('wood', { at: [9.8, 0.01, -9], box: [3.6, 0.4, 1.6] });
  area.solid({ box: [3.6, 0.12, 1.6], at: [9.8, -0.05, -9], color: WOODEN });
  fence(area, [8, -8.2], [11.5, -8.2]);
  fence(area, [8, -9.8], [11.5, -9.8]);
  fence(area, [11.55, -9.8], [11.55, -8.2]);
  const hat = area.prop({ name: 'theo_hat', tag: 'hat', cylinder: [0.17, 0.02], at: [10.6, 0.022, -9], color: 0xb0563e });
  area.decor({ parent: hat.mesh, cylinder: [0.1, 0.11], at: [0, 0.06, 0], color: 0xb0563e });
  hat.onGrab = () => area.remark('hat');
  area.zone({ name: 'dock', at: [9.6, 1, -9], size: [3, 2, 1.6], once: true, onEnter: () => area.remark('dock') });

  // Anyone or anything that ends up in the water comes back.
  area.zone({
    name: 'creek', at: [-11, -1.1, -1.5], size: [38, 1.2, 3],
    onEnter: () => void area.game.player.fadeTo(new Vector3(...BANK)),
  });
  area.onUpdate(() => {
    for (const prop of area.physics.props) {
      if (prop.held || prop.tag === 'arrow' || prop.mesh.position.y > -0.4) continue;
      // A thing out of the sack has no safe home of its own.
      if (prop.item) area.physics.moveTo(prop, new Vector3(0, 0.5, 2));
      else area.physics.sendHome(prop);
    }
  });

  const trees: [number, number][] = [];
  for (let i = 0; i < 24; i++) trees.push([-13.5 - (i % 3) * 1.8, -16 + i * 1.4]);
  for (let i = 0; i < 12; i++) trees.push([-11 + i * 1.6, 13.5 + (i % 3)], [-11 + i * 1.6, -17 - (i % 3)]);
  area.trees(trees.filter(([x, z]) => !(Math.abs(x) < 2.5 && z > 0) && !(x > 1 && x < 5 && z < 0)), { color: 0x3f5143 });
}

function buildArchery(area: Area) {
  for (const [x, z] of [[-5.6, 3.2], [-3.4, 3.2], [-5.6, 5.2], [-3.4, 5.2]]) area.solid({ box: [0.1, 2.2, 0.1], at: [x, 1.1, z], color: DARK });
  area.ground('wood', { at: [-4.5, 2.3, 4.2], box: [2.6, 0.3, 2.4] });
  area.solid({ box: [2.6, 0.1, 2.4], at: [-4.5, 2.25, 4.2], color: 0x5e4a36 });
  area.solid({ box: [1.3, 0.75, 0.6], at: [-4.5, 0.375, 4], color: WOODEN });
  area.sign({ at: [-4.5, 1.95, 5.43], width: 1.4, height: 0.35, paper: '#d8cdb0', ink: '#3a2a18', line: 0.14, centred: true }, 'ARCHERY');
  const bow = area.item('bow', [-4.5, 0.778, 4], [0, 0, 90]);
  if (bow) bow.onGrab = () => area.remark('bow');

  // Straw targets, for practice.
  for (const x of [-7.5, -9]) {
    area.solid({ cylinder: [0.55, 0.15], at: [x, 0.9, 1], turn: [90, 0, 0], color: 0xcdb36a });
    area.decor({ cylinder: [0.2, 0.01], at: [x, 0.9, 1.085], turn: [90, 0, 0], color: 0xb5483c });
  }
}

function buildBridge(area: Area) {
  const down = area.has('scout.bridge_down');
  const bridge = area.hinge({ name: 'bridge', at: [0, 0, -3], axis: 'x', degrees: -84, start: down ? 0 : 1, locked: true, onLocked: () => area.remark('bridge_up') });
  area.ground('wood', { parent: bridge.part, at: [0, 0.01, 1.55], box: [1.5, 0.3, 3.1] });
  area.solid({ parent: bridge.part, box: [1.5, 0.1, 3.1], at: [0, -0.04, 1.55], color: WOODEN });
  for (const x of [-0.75, 0.75]) area.solid({ parent: bridge.part, box: [0.06, 0.55, 3.1], at: [x, 0.28, 1.55], color: DARK });
  const gate = down ? null : barrier(area, 1.7, 0.1, 0, 0.12);

  area.solid({ box: [0.09, 1.3, 0.09], at: [1.5, 0.65, 0.4], color: DARK });
  area.sign({ at: [1.5, 1.2, 0.46], width: 0.9, height: 0.42, paper: '#d8cdb0', ink: '#3a2a18', line: 0.085, centred: true }, 'DRAWBRIDGE\nLever is on the\nfar side.\nYes, we know.');

  // The lever on the far bank: a board that wants to be hit.
  area.solid({ box: [0.1, 1, 0.1], at: [2.8, 0.5, -4.1], color: DARK });
  const board = area.decor({ box: [0.6, 0.6, 0.08], at: [2.8, 1.25, -4.05], color: 0xe8e2d0 });
  area.decor({ parent: board, cylinder: [0.22, 0.01], at: [0, 0, 0.045], turn: [90, 0, 0], color: 0xb5483c });
  area.decor({ parent: board, cylinder: [0.08, 0.01], at: [0, 0, 0.052], turn: [90, 0, 0], color: 0xf2e6b8 });
  area.register('lever', board);
  let lowered = down;
  let shots = 0;
  area.target(board, area.makeSolid(board, { box: [0.6, 0.6, 0.08] }), (by) => {
    if (lowered) return;
    if (by.tag !== 'arrow') return area.remark('not_thrown');
    lowered = true;
    area.sound.play('crash', board);
    void area.animate(0.4, (part) => { board.rotation.x = -0.5 * part; });
    if (gate) area.physics.removeCollider(gate);
    bridge.moveTo(0);
    area.set('scout.bridge_down');
    area.check('scout_bridge');
    void area.say('bridge_down');
  });

  // A word after a couple of misses.
  area.onUpdate(() => {
    if (lowered) return;
    const flying = area.physics.props.filter((p) => p.tag === 'arrow' && !p.mesh.userData.counted);
    for (const arrow of flying) {
      arrow.mesh.userData.counted = true;
      if (++shots === 3) void area.wait(1).then(() => { if (!lowered) area.remark('miss'); });
    }
  });
}

function buildFarBank(area: Area) {
  // The gas lamp, still burning.
  area.solid({ cylinder: [0.06, 1.1], at: [1.5, 0.55, -6], color: 0x3a3f42 });
  area.solid({ cylinder: [0.14, 0.04], at: [1.5, 1.12, -6], color: 0x3a3f42 });
  // Only a pilot light until someone opens the valve. A torch catches from the full flame.
  const flame = area.prop({ name: 'gas_flame', ball: 0.07, at: [1.5, 1.22, -6], color: 0xffa030, glow: 1, heavy: true });
  area.physics.fix(flame, Infinity);
  flame.mesh.scale.setScalar(0.35);
  area.lamp([1.5, 1.5, -6], { color: 0xffa050, strength: 3, reach: 5 });
  const valve = area.crank({
    name: 'valve', at: [1.5, 0.9, -5.9], axis: 'z', turns: 0.75, heavy: 0.5,
    onTurn: (value) => {
      flame.mesh.scale.setScalar(0.35 + 0.65 * value);
      flame.tag = value > 0.9 ? 'fire' : '';
    },
    onOpen: () => {
      area.sound.play('splash', flame.mesh);
      area.remark('valve_open');
    },
  });
  area.solid({ parent: valve.part, box: [0.24, 0.035, 0.03], at: [0, 0, 0], color: 0xb5483c });
  area.solid({ parent: valve.part, box: [0.035, 0.24, 0.03], at: [0, 0, 0], color: 0xb5483c });
  area.solid({ parent: valve.part, box: [0.05, 0.05, 0.07], at: [0.1, 0, 0.03], color: DARK });
  let tried = false;
  area.onUpdate(() => {
    if (tried || flame.tag === 'fire') return;
    if (!area.physics.props.some((p) => p.held && p.tag === 'torch' && p.mesh.position.distanceTo(flame.mesh.position) < 0.45)) return;
    tried = true;
    area.remark('pilot');
  });
  area.selectable({ name: 'gas_lamp', object: flame.mesh, label: 'Look at the lamp', action: () => area.remark('gas_lamp') });

  area.solid({ box: [0.9, 0.45, 0.35], at: [2.7, 0.225, -6], color: WOODEN });
  const torch = area.item('torch', [2.7, 0.47, -6], [0, 0, 90]);
  if (torch) torch.onGrab = () => area.remark('torch');

  for (let i = 0; i < 4; i++) {
    const crate = area.prop({ name: `crate_${i + 1}`, tag: 'crate', box: [0.4, 0.4, 0.4], at: [-6.9 + i * 0.5, 0.2, -5.2], color: 0x9a7b4f });
    area.decor({ parent: crate.mesh, box: [0.41, 0.06, 0.41], at: [0, 0, 0], color: DARK });
  }
}

function buildBoathouse(area: Area) {
  const open = area.has('scout.cache_open');
  area.room({
    at: [-3, 0, -9], size: [4.4, 2.6, 4], color: 0x8b6f55,
    gaps: [{ side: 'south', from: 0.5, width: 0.8, low: 0.75, high: 1.45 }, { side: 'south', from: 2.4, width: 1 }],
  });
  area.sign({ at: [-3, 2.3, -6.9], width: 1.3, height: 0.3, paper: '#2d5a3c', line: 0.14, centred: true }, 'BOATHOUSE');

  // A net over the door and the window.
  if (!open) {
    const net: Mesh[] = [];
    for (let i = 0; i <= 12; i++) net.push(area.decor({ box: [0.02, 2, 0.02], at: [-4.8 + i * 0.26, 1.05, -6.86], color: ROPE }));
    for (let i = 0; i <= 7; i++) net.push(area.decor({ box: [3.16, 0.02, 0.02], at: [-3.24, 0.15 + i * 0.27, -6.855], color: ROPE }));
    const shut = barrier(area, 1.1, 0.1, -2.3, -6.95);
    const smoulder = area.decor({ ball: 0.1, at: [-3.35, 1.15, -6.82], color: 0xff8a2a, glow: 1 });
    smoulder.visible = false;
    let caught = 0;
    let crackled = 0;
    let since = 1;
    area.onUpdate((dt) => {
      since += dt;
      if (since > 0.2) smoulder.visible = false; // the flame was taken away
    });
    area.toolSpot({
      name: 'net', at: [-3.35, 1.15, -6.8], tool: 'fire', reach: 0.25, seconds: 2,
      onProgress: (part) => {
        since = 0;
        smoulder.visible = true;
        smoulder.scale.setScalar(0.4 + part * 1.4);
        if (part < caught) crackled = 0;
        caught = part;
        if (part < crackled) return;
        crackled = part + 0.15;
        area.sound.play('tick', smoulder, 0.6 + part);
        for (const torch of area.physics.props) if (torch.held && torch.tag === 'fire') area.game.player.pulse(area.physics.handOf(torch), 0.2 + part * 0.5, 30);
      },
      onDone: () => {
        smoulder.visible = false;
        since = 1;
        area.physics.removeCollider(shut);
        const flames = [-4.3, -3.3, -2.3].map((x) => area.decor({ ball: 0.18, at: [x, 1.1, -6.8], color: 0xff8a2a, glow: 1 }));
        void area.animate(1.5, (part) => {
          for (const strand of net) strand.visible = part < 0.6;
          for (const fire of flames) fire.scale.setScalar(Math.max(0.01, Math.sin(part * Math.PI) * 1.8));
        }).then(() => { for (const fire of flames) fire.visible = false; });
        void area.say('net_burned');
      },
    });
    area.zone({ name: 'net_look', at: [-3, 1, -6], size: [3.6, 2, 1.6], once: true, onEnter: () => area.remark('net') });
  }

  // The panel, its sign and the beam that feeds it.
  area.solid({ box: [0.08, 0.9, 0.08], at: [BEAM.x, 0.45, -9.52], color: DARK });
  const panel = area.solid({ box: [0.34, 0.34, 0.04], at: [BEAM.x, BEAM.y, -9.45], color: 0x1f2c55 });
  area.decor({ parent: panel, box: [0.3, 0.015, 0.01], at: [0, 0, 0.025], color: 0x9fb0d8 });
  area.sign({ at: [-3, 1.75, -10.9], width: 1.5, height: 0.5, paper: '#d8cdb0', ink: '#3a2a18', line: 0.095, centred: true }, 'SUN LOCK\nStays shut while the\nlittle panel gets light.');
  const beam = area.decor({ box: [0.12, 0.12, 1], at: [BEAM.x, BEAM.y, -8], color: 0xffe9a0, glow: 1 });
  beam.material = (beam.material as import('three').MeshLambertMaterial).clone();
  Object.assign(beam.material, { transparent: true, opacity: 0.45, depthWrite: false });
  const lamp = area.decor({ ball: 0.05, at: [-1.27, 1.42, -9.6], color: open ? 0x50d060 : 0xd04030, glow: 1 });
  const green = area.decor({ ball: 0.051, at: [-1.27, 1.42, -9.6], color: 0x50d060, glow: 1 });
  green.visible = false;

  // The cache on the east wall, with the logbook in it.
  const STEEL = 0x66706a;
  for (const y of [0.845, 1.3]) area.solid({ box: [0.4, 0.05, 0.66], at: [-1.075, y, -9.6], color: STEEL });
  for (const z of [-9.915, -9.285]) area.solid({ box: [0.4, 0.4, 0.03], at: [-1.075, 1.07, z], color: STEEL });
  const door = area.slider({
    name: 'cache', at: [-1.29, 1.07, -9.6], slide: [0, 0.42, 0], locked: !open, heavy: 0.4, start: open ? 1 : 0,
    onLocked: () => area.remark('locked'),
    onOpen: () => {
      area.set('scout.cache_open');
      area.check('scout_cache');
    },
  });
  area.solid({ parent: door.part, box: [0.03, 0.42, 0.62], at: [0, 0, 0], color: 0x88938b });
  area.solid({ parent: door.part, box: [0.05, 0.04, 0.22], at: [-0.035, -0.12, 0], color: 0x2f3331 });

  if (!open) {
    const log = area.page(
      { name: 'logbook', at: [-1.08, 0.874, -9.6], turn: [-90, 0, 90] },
      'SCOUT LOG, 1961\n\nJune 3. Two new\ncounsellors. Very nice.\n\nJune 9. Still nice.\n\nJune 12. The new\ncounsellors do not eat.',
    );
    let read = false;
    log.onGrab = () => {
      if (read || !area.has('scout.cache_open')) return;
      read = true;
      area.note('scout_counsellors', '"The new counsellors do not eat." Who were they?');
      void phoneDot(area);
    };
  }

  let dark = 0;
  let stoodIn = false;
  let solved = open;
  const point = new Vector3();
  const shades = (x: number, z: number) => Math.abs(x - BEAM.x) < 0.25 && z < BEAM.from + 0.3 && z > BEAM.to;
  area.onUpdate((dt) => {
    // How far north does the light get? `covered` is for things set down: not the player, nor anything in a hand.
    let end = BEAM.to;
    let covered = false;
    const near = area.physics.props.filter((p) => p.mesh.position.distanceTo(point.set(BEAM.x, BEAM.y, -8)) < 3);
    for (let z = BEAM.from; z > BEAM.to; z -= 0.08) {
      point.set(BEAM.x, BEAM.y, z);
      const blockers = near.filter((p) => p.collider.projectPoint(point, true)!.isInside);
      if (blockers.length) end = Math.max(end, z);
      if (blockers.some((p) => !p.held)) covered = true;
    }
    const feet = area.game.player.feet();
    const inTheWay = shades(feet.x, feet.z);
    if (inTheWay) end = Math.max(end, Math.min(BEAM.from, feet.z));
    beam.scale.z = Math.max(0.01, -6.5 - end);
    beam.position.z = (-6.5 + end) / 2;
    green.visible = !solved && end > BEAM.to;
    if (solved) return;

    if (inTheWay && !stoodIn && !area.game.dialogue.busy) {
      stoodIn = true;
      area.remark('my_shadow');
    }
    dark = covered ? dark + dt : 0;
    if (dark < DARK_FOR) return;
    solved = true;
    lamp.material = green.material;
    door.locked = false;
    area.sound.play('good', door.part);
    void area.say('opened');
  });
}

async function phoneDot(area: Area) {
  await area.say('logbook');
  await area.say('dot_calls');
  const answer = await area.choose(['The counsellors ate the campers!', 'A logbook says they never ate.']);
  area.progress.tell(answer === 0 ? 'tall' : 'straight', 'COUNSELLORS ATE CAMPERS');
  await area.say(answer === 0 ? 'dot_tall' : 'dot_straight');
}

function buildExits(area: Area) {
  area.decor({ box: [1.6, 0.02, 5], at: [0, 0.006, 9.5], color: 0x776a55 });
  area.decor({ box: [1.6, 0.02, 4], at: [3, 0.006, -13], color: 0x776a55 });
  area.sign({ at: [-2.2, 1.6, 9], turn: 0, width: 1.6, height: 0.6, paper: '#2d5a3c', line: 0.13, centred: true }, 'CAMP TALL PINES\nBoy Scouts\nCLOSED 1961');
  area.solid({ box: [0.09, 1.4, 0.09], at: [1.3, 0.7, 9.6], color: DARK });
  area.sign({ at: [1.3, 1.45, 9.53], turn: 180, width: 0.9, height: 0.35, paper: '#2d5a3c', line: 0.12, centred: true }, 'MAIN STREET ↑');
  area.solid({ box: [0.09, 1.5, 0.09], at: [4.1, 0.75, -12], color: DARK });
  area.sign({ at: [4.1, 1.55, -11.94], width: 0.9, height: 0.35, paper: '#2d5a3c', line: 0.12, centred: true }, 'FIRE TOWER ↑');

  let leaving = false;
  const leave = (to: 'main-street' | 'fire-tower') => {
    if (leaving) return;
    leaving = true;
    area.go(to);
  };
  area.zone({ name: 'to_town', at: [0, 1, 10.8], size: [3, 2, 1.4], onEnter: () => leave('main-street') });
  area.zone({
    name: 'to_tower', at: [3, 1, -13.6], size: [3, 2, 1.6],
    onEnter: () => (area.has('scout.cache_open') ? leave('fire-tower') : area.remark('not_yet')),
  });
}
