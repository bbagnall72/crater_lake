import { CylinderGeometry, Group, Mesh, MeshLambertMaterial, Object3D, Vector3 } from 'three';
import type { Collider } from '@dimforge/rapier3d-compat';
import type { Area, V3 } from '../../engine/area';
import type { Prop } from '../../engine/physics';
import { CEILING, Flight, groundAt, RAIL, ROPE, TOP, WINDS } from './flight';
import { Scenery } from './scenery';
import { addExamined } from './examine';

const FLOOR = 0.1;
const RIM = 1.15;
const HALF = 1.1;
const WICKER = 0xa98657;
const SAND = 0xc2ab7c;
/** Beyond this from the middle, a thing is over the side. */
const OUTSIDE = HALF + 0.06;
/** Metres between anchor and rail at which it catches. */
const CATCH = 2.4;
/** What only the player bumps into: the basket's floor goes on invisibly, so that leaning over the rim is safe. */
const PLAYER_ONLY = (1 << 16) | 8;

/** Area 9. Borrow a tourist balloon, steer it by choosing the height with the right wind, and hook the mountain top. */
export default function build(area: Area) {
  area.ground('grass');
  area.indoors({ dark: 0xb4cbd8, fog: 290, light: 0.85, ambience: 'wind' });
  area.start = { at: [6.5, 0, 6], turn: 48 };
  area.physics.outOfWorld = -45;
  const scenery = new Scenery(area);
  const flight = new Flight();
  const { player } = area.game;
  const { world } = scenery;
  const once = new Set<string>();
  /** A line that is worth hearing only once. Waits for its turn. */
  const tell = (node: string) => {
    if (once.has(node)) return;
    once.add(node);
    void area.say(node);
  };

  basket(area);
  const cabin = area.zone({ name: 'cabin', at: [0, 1, 0], size: [2.2, 2, 2.2], once: true, onEnter: () => void aboard() });
  const gate = area.hinge({
    name: 'gate', at: [HALF, FLOOR, -0.4], axis: 'y', degrees: 95, onClose: () => checkReady(), onLocked: () => area.remark('gate_up_here'),
  });
  area.solid({ parent: gate.part, box: [0.07, RIM - FLOOR, 0.78], at: [0, (RIM - FLOOR) / 2, 0.4], color: 0x8a6a40 });
  area.decor({ parent: gate.part, box: [0.12, 0.05, 0.16], at: [0, 0.95, 0.68], color: 0xd9b26a });

  // --- What holds it down ----------------------------------------------------------------------------------------
  let ropes = 3;
  const moorings: { end: Prop; line: Mesh; stake: Vector3 }[] = [];
  const posts: V3[] = [[0, RIM + 0.12, -HALF], [-HALF, RIM + 0.12, 0.66], [0.55, RIM + 0.12, HALF]];
  posts.forEach((at, i) => {
    const out = new Vector3(at[0] === -HALF ? -1 : 0, 0, at[0] === -HALF ? 0 : Math.sign(at[2]));
    area.decor({ cylinder: [0.045, 0.26], at, color: 0x5f4a30 });
    const stake = new Vector3(at[0], 0.15, at[2]).addScaledVector(out, 2.2);
    area.decor({ parent: world, cylinder: [0.05, 0.4], at: stake.toArray(), color: 0x5f4a30 });
    const end = area.prop({ name: `rope_${i + 1}`, tag: 'mooring', cylinder: [0.025, 0.16], at, color: 0xe6d6a8 });
    area.tie({ name: `mooring_${i + 1}`, at, radius: 0.045, rope: 'mooring', turns: 1, tied: end, onTied: () => { ropes++; }, onUntied: () => { ropes--; checkReady(); } });
    moorings.push({ end, line: rope(area), stake });
  });

  let bags = 3;
  const sandbags = ([[-0.55, 1.0, -1.3], [1.32, 1.0, -0.78], [0.0, 1.0, 1.3]] as V3[]).map((at, i) => {
    const bag = area.prop({ name: `bag_${i + 1}`, tag: 'sandbag', box: [0.24, 0.34, 0.18], at, color: SAND });
    area.decor({ parent: bag.mesh, box: [0.12, 0.07, 0.12], at: [0, 0.2, 0], color: 0x8d7a52 });
    area.physics.fix(bag, 0.14);
    return { bag, gone: false };
  });
  const over = (prop: Prop) => Math.max(Math.abs(prop.mesh.position.x), Math.abs(prop.mesh.position.z)) > OUTSIDE || prop.mesh.position.y < 0;

  function checkReady() {
    if (flight.mode !== 'ground' || ropes || bags || gate.value > 0.1 || !cabin.inside.has('player')) return;
    area.check('held');
    tell('ready');
  }

  // --- Flying ----------------------------------------------------------------------------------------------------
  const burner = area.hinge({ name: 'burner', at: [0.62, RIM, -0.98], axis: 'x', degrees: 55, returns: true });
  area.solid({ parent: burner.part, box: [0.04, 0.34, 0.04], at: [0, 0.17, 0], color: 0x6b7076 });
  const knob = area.solid({ parent: burner.part, ball: 0.055, at: [0, 0.37, 0], color: 0xd23a2c, glow: 0.3 });
  const flame = area.group([0, 2.75, 0]);
  area.decor({ parent: flame, ball: 0.24, at: [0, 0, 0], color: 0xffb23e, glow: 1 });
  area.decor({ parent: flame, ball: 0.13, at: [0, 0.3, 0], color: 0x9fd4ff, glow: 1 });
  const vent = area.slider({ name: 'vent', at: [0.72, 1.62, 0.72], slide: [0, -0.35, 0], returns: true });
  area.decor({ parent: vent.part, cylinder: [0.012, 2.2], at: [0, 1.1, 0], color: 0xf1efe6 });
  const pull = area.solid({ parent: vent.part, cylinder: [0.03, 0.14], at: [0, 0, 0], turn: [0, 0, 90], color: 0xf1efe6, glow: 0.2 });
  const needle = gauge(area);

  const buzz = (part: Object3D, strength: number) => {
    const at = part.getWorldPosition(new Vector3());
    for (const { hold } of player.hands) if (hold.getWorldPosition(new Vector3()).distanceTo(at) < 0.2) player.pulse(hold, strength, 60);
  };

  // --- Anchor and winch ------------------------------------------------------------------------------------------
  const anchor = area.prop({ name: 'anchor', tag: 'anchor', box: [0.1, 0.36, 0.1], at: [0, 1, 0], color: 0x3f464d });
  for (const side of [-1, 1]) area.decor({ parent: anchor.mesh, box: [0.2, 0.05, 0.05], at: [side * 0.11, -0.12, 0], turn: [0, 0, side * 35], color: 0x3f464d });
  area.decor({ parent: anchor.mesh, ball: 0.05, at: [0, 0.2, 0], color: 0xe2622b, glow: 0.3 });
  area.socket({ name: 'cradle', at: [-HALF - 0.02, RIM + 0.16, -0.02], accepts: 'anchor', holds: anchor });
  anchor.home.copy(anchor.mesh.position);
  const anchorLine = rope(area);
  const reel = new Vector3(-0.4, 0.8, HALF + 0.1);
  const winch = area.crank({
    name: 'winch', at: [-0.4, 0.92, HALF - 0.12], axis: 'z', turns: -2.5, heavy: 0.4, locked: true,
    onLocked: () => area.remark('winch_idle'), onTurn: (value) => haul(value), onOpen: () => void landed(),
  });
  area.solid({ parent: winch.part, cylinder: [0.09, 0.1], at: [0, 0, 0], turn: [90, 0, 0], color: 0x6b7076 });
  area.solid({ parent: winch.part, box: [0.04, 0.2, 0.03], at: [0, 0.1, -0.06], color: 0x8b9096 });
  area.solid({ parent: winch.part, cylinder: [0.022, 0.12], at: [0, 0.18, -0.13], turn: [90, 0, 0], color: 0xd23a2c, glow: 0.3 });

  // --- The other passenger ---------------------------------------------------------------------------------------
  const tourist = area.character({ who: 'tourist', at: [-0.76, FLOOR, -0.76], turn: 45 });
  tourist.onTalk = async () => {
    if (flight.mode === 'landed') return area.say('ticket');
    if (flight.mode === 'hooked') return area.say('hooked');
    if (flight.mode === 'ground') return area.say(gate.value > 0.1 ? 'held_gate' : ropes ? 'held_ropes' : bags ? 'held_bags' : 'brochure');
    return area.say(flight.at.z > -90 ? 'line_up' : 'anchor');
  };

  const state = { flight, get ropes() { return ropes; }, get bags() { return bags; } };
  area.register('balloon_state', state);

  void (async () => {
    await area.wait(1.5);
    area.note('fly', 'Get to the observatory on the mountain. The road is closed.');
    await area.say('arrive');
  })();

  async function aboard() {
    area.note('held', 'What holds the balloon down?');
    await area.say('greet');
    await area.say('ask');
    const answer = await area.choose(['Eleven years. I taught the geese.', 'Never. Not once.']);
    area.progress.tell(answer ? 'straight' : 'tall', 'TAUGHT GEESE TO FLY BALLOONS');
    await area.say(answer ? 'straight' : 'tall');
    if (flight.mode === 'ground' && (ropes || bags)) await area.say('brochure');
  }

  let safety: Collider | null = null;
  function liftOff() {
    flight.mode = 'free';
    gate.locked = true;
    gate.moveTo(0);
    scenery.leaveGround();
    const plate = new Object3D();
    plate.position.set(0, FLOOR - 0.25, 0);
    area.scene.add(plate);
    safety = area.makeSolid(plate, { box: [9, 0.5, 9] });
    safety.setCollisionGroups(PLAYER_ONLY);
    for (const { end, line } of moorings) {
      area.remove(end);
      line.visible = false;
    }
    // The sand stays behind on the field.
    for (const { bag } of sandbags) {
      area.decor({ parent: world, box: [0.24, 0.34, 0.18], at: bag.mesh.position.toArray(), color: SAND });
      area.remove(bag);
    }
    area.sound.play('creak');
    area.check('held');
    area.sound.ambience('wind', 0.4);
    area.note('winds', 'Every height has its own wind. The ribbons show which way.');
    tell('liftoff');
  }

  /** Someone pulls the lever while something still holds the balloon. It strains, and says what. */
  function strain() {
    area.sound.play('creak');
    if (gate.value > 0.1) area.remark('held_gate');
    else if (ropes) area.remark('held_ropes');
    else if (bags) area.remark('held_bags');
  }

  flight.onLoop = () => {
    if (flight.loops === 1) tell('loop');
    else area.remark('loop_again');
  };

  // Once caught, the winch pulls the balloon from where it hangs down to the landing place.
  const hookedFrom = new Vector3();
  const hookAt = new Vector3();
  let caught = false;
  function haul(value: number) {
    if (flight.mode === 'hooked') flight.at.lerpVectors(hookedFrom, TOP, value);
  }

  function hook(at: Vector3) {
    caught = true;
    flight.mode = 'hooked';
    flight.speed.set(0, 0, 0);
    hookAt.copy(at).setY(RAIL.y).setZ(RAIL.z);
    hookAt.x = Math.max(TOP.x - RAIL.half, Math.min(TOP.x + RAIL.half, hookAt.x));
    hookedFrom.copy(flight.at);
    area.physics.fix(anchor, Infinity);
    winch.locked = false;
    area.sound.play('crash');
    area.sound.play('good');
    for (const { hold } of player.hands) player.pulse(hold, 0.9, 120);
    tell('hooked');
  }

  async function landed() {
    if (flight.mode !== 'hooked') return;
    flight.mode = 'landed';
    flight.at.copy(TOP);
    winch.locked = true;
    placeWorld();
    scenery.arrive();
    if (safety) area.physics.removeCollider(safety);
    area.sound.play('thud');
    area.sound.play('good');
    gate.locked = false;
    area.set('balloon.landed');
    area.check('fly');
    area.check('winds');
    area.zone({ name: 'observatory_door', at: [7.7, 1, 0], size: [1.6, 2, 2.4], once: true, onEnter: () => area.go('observatory') });
    await area.say('landed');
  }

  function placeWorld() {
    world.position.set(-flight.at.x, -flight.at.y, -flight.at.z);
    world.updateMatrixWorld(true);
  }

  /** The anchor hangs on its rope, drags over the ground, and catches the rail when it comes close enough. */
  function moveAnchor(dt: number) {
    const { mesh, body } = anchor;
    if (caught) {
      area.physics.moveTo(anchor, hookAt.clone().sub(flight.at));
      return stretch(anchorLine, reel, mesh.position);
    }
    stretch(anchorLine, reel, mesh.position.clone().add(new Vector3(0, 0.18, 0)));
    if (anchor.held || anchor.stuck || !over(anchor)) return;
    const from = mesh.position.clone().sub(reel);
    const at = mesh.position.clone();
    const speed = new Vector3().copy(body.linvel() as Vector3);
    if (from.length() > ROPE) {
      const way = from.clone().normalize();
      at.copy(reel).addScaledVector(way, ROPE);
      speed.addScaledVector(way, -Math.max(0, speed.dot(way))).multiplyScalar(1 - Math.min(1, dt * 0.6));
    }
    if (flight.mode !== 'ground') {
      const ground = groundAt(at.x + flight.at.x, at.z + flight.at.z) - flight.at.y + 0.2;
      if (at.y < ground) {
        at.y = ground;
        speed.y = Math.max(0, speed.y);
      }
    }
    if (at.distanceTo(mesh.position) > 1e-4) {
      body.setTranslation(at, true);
      body.setLinvel(speed, true);
    }
    if (flight.mode !== 'free') return;
    const place = at.clone().add(flight.at);
    const beside = Math.max(0, Math.abs(place.x - TOP.x) - RAIL.half);
    if (Math.hypot(beside, place.y - RAIL.y, place.z - RAIL.z) < CATCH) hook(place);
  }

  // --- Every frame -----------------------------------------------------------------------------------------------
  let [roar, hiss, layer, astray] = [0, 0, 0, 0];
  area.onUpdate((dt) => {
    const burning = burner.value > 0.5;
    const venting = vent.value > 0.5;
    if (burning && !flight.burning && flight.mode === 'ground') {
      if (!ropes && !bags && gate.value < 0.1 && cabin.inside.has('player')) liftOff();
      else strain();
    }
    flight.burning = burning;
    flight.venting = venting;
    flame.visible = burning;
    flame.scale.setScalar(1 + Math.sin(area.time * 31) * 0.12);
    if (burning && (roar -= dt) <= 0) {
      roar = 0.3;
      area.sound.play('splash', flame, 0.45);
      buzz(knob, 0.5);
    }
    if (venting && (hiss -= dt) <= 0) {
      hiss = 0.3;
      area.sound.play('splash', flame, 1.8);
      buzz(pull, 0.35);
    }

    for (const { end, line, stake } of moorings) if (line.visible) stretch(line, stake, end.mesh.position);
    for (const sack of sandbags) {
      if (sack.gone || sack.bag.held || sack.bag.stuck) continue;
      if (!over(sack.bag)) {
        if (cabin.inside.has('player')) tell('bag_inside');
        continue;
      }
      sack.gone = true;
      bags--;
      area.sound.play('good', sack.bag.mesh, 0.7 + (3 - bags) * 0.15);
      checkReady();
    }

    flight.update(dt);
    placeWorld();
    moveAnchor(dt);
    needle.position.y = (flight.at.y / CEILING - 0.5) * GAUGE;
    if (flight.mode !== 'free' && flight.mode !== 'loop') return;
    if (flight.layer !== layer) {
      layer = flight.layer;
      area.sound.play('tick');
      area.sound.play('creak');
      if (layer === 2) tell('turned');
      if (layer === 3) tell('high');
    }
    if (flight.at.y > 48) tell('lake');
    if (area.time > 0 && flight.loops && flight.at.z > -60) tell('line_up');
    const away = Math.hypot(flight.at.x - TOP.x, flight.at.z - RAIL.z);
    if (away < 70) tell('anchor');
    if (away < 25 && over(anchor) && flight.at.y > RAIL.y + ROPE + 2) tell('too_high');

    // Someone who really walked out of the basket in their room is brought back to its middle.
    const feet = player.feet();
    astray = Math.hypot(feet.x, feet.z) > 2 ? astray + dt : 0;
    if (astray > 1) {
      astray = -5;
      void player.fadeTo(new Vector3(0, FLOOR, 0));
    }
  });
  addExamined(area);
}

const GAUGE = 0.5;

/** A tube with the three winds in their colours, and a mark at the height of the mountain top. Returns the needle. */
function gauge(area: Area) {
  const base = area.group([0.98, 1.62, -0.98], -45);
  area.decor({ parent: base, box: [0.32, GAUGE + 0.08, 0.03], at: [0.02, 0, -0.02], color: 0x2c3238 });
  WINDS.forEach(({ from, color }, i) => {
    const to = WINDS[i + 1]?.from ?? CEILING;
    const y = ((from + to) / 2 / CEILING - 0.5) * GAUGE;
    area.decor({ parent: base, box: [0.08, ((to - from) / CEILING) * GAUGE - 0.004, 0.012], at: [0, y, 0], color, glow: 0.4 });
    area.sign({ parent: base, at: [-0.085, y, 0.002], width: 0.07, height: 0.07, line: 0.07, centred: true }, `${i + 1}`);
  });
  area.sign({ parent: base, at: [0.11, ((TOP.y + 7) / CEILING - 0.5) * GAUGE, 0.002], width: 0.12, height: 0.05, line: 0.045, centred: true }, '◄ dome');
  return area.decor({ parent: base, box: [0.13, 0.012, 0.03], at: [0, -GAUGE / 2, 0.01], color: 0xffffff, glow: 0.6 });
}

function basket(area: Area) {
  area.ground('wood', { at: [0, FLOOR, 0], box: [HALF * 2, 0.28, HALF * 2] });
  area.ground('stone', { at: [13, 0, -20], box: [3.4, 0.4, 50] });
  const wall = (box: V3, at: V3) => area.solid({ box, at, color: WICKER });
  const height = RIM - FLOOR;
  const y = FLOOR + height / 2;
  area.solid({ box: [HALF * 2, FLOOR, HALF * 2], at: [0, FLOOR / 2, 0], color: 0x7d6240 });
  for (const side of [-1, 1]) wall([HALF * 2 + 0.08, height, 0.08], [0, y, side * HALF]);
  wall([0.08, height, HALF * 2], [-HALF, y, 0]);
  for (const side of [-1, 1]) wall([0.08, height, HALF - 0.4], [HALF, y, side * (0.4 + (HALF - 0.4) / 2)]);
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    area.decor({ cylinder: [0.025, 1.5], at: [x * HALF, RIM + 0.75, z * HALF], color: 0x6b7076 });
    area.decor({ box: [0.03, 0.03, 1.56], at: [x * HALF * 0.5, RIM + 1.5, z * HALF * 0.5], turn: [0, x * z * 45, 0], color: 0x6b7076 });
  }
  area.decor({ cylinder: [0.16, 0.18], at: [0, 2.58, 0], color: 0x8b9096 });
  // The envelope: a ball on a funnel, open below.
  const funnel = new Mesh(new CylinderGeometry(4.6, 1.1, 4.2, 20, 1, true), new MeshLambertMaterial({ color: 0xc95f43, side: 2 }));
  funnel.position.set(0, 5.6, 0);
  const envelope = new Group();
  envelope.add(funnel);
  area.scene.add(envelope);
  area.decor({ parent: envelope, ball: 5.2, at: [0, 10, 0], color: 0xe0b04a });
  area.sign({ parent: envelope, at: [0, 10, 5.4], width: 4, height: 1.4, ink: '#5a2417', line: 0.7, centred: true }, 'LAKE VIEW TOURS');
}

/** A rope to draw between two points. */
function rope(area: Area) { return area.decor({ cylinder: [0.012, 1], at: [0, 0, 0], color: 0xe6d6a8 }); }

function stretch(line: Mesh, from: Vector3, to: Vector3) {
  const way = to.clone().sub(from);
  line.position.copy(from).addScaledVector(way, 0.5);
  line.scale.set(1, Math.max(0.01, way.length()), 1);
  line.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), way.normalize());
}
