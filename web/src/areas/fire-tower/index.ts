import type { Area, V3 } from '../../engine/area';
import { above, crawlWall, floor, HALF, LEVEL, mark } from './tower';
import { buildLake, searchBeam } from './view';
import { parkTruck } from '../../truck';
import { addExamined } from './examine';

const DECK = LEVEL[3];
const WOODEN = 0x6e5742;
const IRON = 0x42474a;
/** The four ladders, by the middle of their bottom rung. `b` only leads to a dead end. */
const LADDERS = {
  ladder_a: [2, LEVEL[0], -1.6],
  ladder_b: [-2, LEVEL[0], -1.6],
  ladder_c: [2.1, LEVEL[1], 2],
  ladder_d: [-2, LEVEL[2], -1.6],
} satisfies Record<string, V3>;

/**
 * Area 7. The stairs of the fire tower are gone: climb a dark maze of ladders and crawl spaces, where the rangers' marks
 * show only in the flashlight's beam, then turn the searchlight on the lake.
 */
export default function build(area: Area) {
  area.ground('dirt');
  // Own sky and ground instead of `outdoors`: the tower stands on a ridge, with the lake far below.
  area.indoors({ dark: 0x596079, fog: 160, light: 0.55, ambience: 'wind' });
  area.start = { at: [0, 0, 9], turn: 0 };
  parkTruck(area, [-2, 0, 9.6]);
  const seen = area.has('lake.anomaly_seen');
  const lake = buildLake(area);
  buildRidge(area);
  buildTower(area);
  buildLog(area);
  buildSearchlight(area, lake, seen);
  buildWaysOut(area);
  buildDarkness(area);
  feelRungs(area);

  // Wally may have left the flashlight behind.
  area.solid({ cylinder: [0.25, 0.7], at: [1.3, 0.35, 4.2], color: 0x5a4330 });
  area.item('flashlight', [1.3, 0.73, 4.2]);

  if (!seen) {
    area.note('tower_top', 'Get to the top of the fire tower.');
    void area.wait(1.5).then(() => area.remark('arrive'));
  }
  addExamined(area);
}

function buildRidge(area: Area) {
  area.solid({ box: [30, 14, 30], at: [0, -7, 2], color: 0x5c6350 });
  // A rail fence all round, so that nobody walks off the edge.
  for (const [w, d, x, z] of [[30, 0.1, 0, -12.9], [30, 0.1, 0, 16.9], [0.1, 30, -14.9, 2], [0.1, 30, 14.9, 2]]) {
    area.solid({ box: [w, 0.12, d], at: [x, 0.95, z], color: WOODEN });
    area.solid({ box: [w, 0.12, d], at: [x, 0.5, z], color: WOODEN });
  }
  const trees: [number, number][] = [];
  // None to the north, where the view is.
  for (let i = 0; i < 40; i++) {
    const angle = ((i / 39) * 1.4 - 0.7) * Math.PI;
    const far = 11 + ((i * 7) % 4);
    const [x, z] = [Math.sin(angle) * far, Math.cos(angle) * far + 1];
    if (Math.abs(x) > 2 && !(x > 0 && Math.abs(z - 3) < 2.5)) trees.push([x, z]);
  }
  area.trees(trees, { color: 0x35463c });
}

function buildTower(area: Area) {
  for (const y of LEVEL) area.ground('wood', { at: [0, y, 0], box: [HALF * 2, 0.5, HALF * 2] });
  area.decor({ box: [HALF * 2, 0.02, HALF * 2], at: [0, 0.006, 0], color: 0x4b4036 });
  area.room({ at: [0, 0, 0], size: [HALF * 2 + 0.15, DECK - 0.1, HALF * 2 + 0.15], color: WOODEN, roof: false, gaps: [{ side: 'south', from: 2.62, width: 0.9 }] });
  area.sign({ at: [-1.5, 1.6, HALF + 0.17], width: 1.1, height: 0.4, paper: '#d8cdb0', ink: '#3a2a18', line: 0.1, centred: true }, 'STAIRS: MISSING\nUse ladders.');
  // What is left of the stairs.
  for (let i = 0; i < 3; i++) area.solid({ box: [0.7, 0.18, 0.3], at: [-2.6, 0.09 + i * 0.18, 2.6 - i * 0.3], color: 0x55432f });

  floor(area, LEVEL[1], [above(2, -1.6), above(-2, -1.6)]);
  floor(area, LEVEL[2], [above(2.1, 2)]);
  floor(area, DECK, [above(-2, -1.6)]);
  for (const [name, at] of Object.entries(LADDERS)) area.ladder({ name, at, height: 2.6 });

  // First landing: two halves. The west one, up ladder B, goes nowhere. In the east one a crawl gap leads on.
  area.solid({ box: [0.14, 2.5, HALF * 2], at: [0, LEVEL[1] + 1.25, 0], color: WOODEN });
  crawlWall(area, LEVEL[1], 0.5, 0.07, HALF, [0.2]);
  // Second landing: two crawl gaps side by side. The east one ends in a corner, the west one at the last ladder.
  crawlWall(area, LEVEL[2], 0, -HALF, HALF, [-2, 1]);
  area.solid({ box: [0.14, 2.5, HALF - 0.07], at: [0, LEVEL[2] + 1.25, -(HALF + 0.07) / 2], color: WOODEN });

  mark(area, 'mark_start', [2, 1.9, -HALF + 0.09], 'up');
  mark(area, 'mark_wrong_ladder', [-2, 1.9, -HALF + 0.09], 'no');
  mark(area, 'mark_crawl', [0.7, LEVEL[1] + 1.45, 0.42], 'down');
  mark(area, 'mark_west', [-1.5, LEVEL[2] + 1.45, 0.08], 'down');
  mark(area, 'mark_east', [1.5, LEVEL[2] + 1.45, 0.08], 'no');

  for (const [name, at] of [['gap_1', [0.7, LEVEL[1] + 1, -0.1]], ['gap_2', [-1.5, LEVEL[2] + 1, 0.6]]] as const) {
    let told = false;
    area.zone({
      name, at: [...at], size: [1.2, 2, 1],
      onEnter: () => {
        if (told || area.game.player.crouched) return;
        told = true;
        area.remark('crouch');
        area.toast('Crouch: B or right stick (C on a keyboard)');
      },
    });
  }

  // The deck: a rail, four posts and a roof.
  for (const [w, d, x, z] of [[6.3, 0.08, 0, -3.1], [6.3, 0.08, 0, 3.1], [0.08, 6.3, -3.1, 0], [0.08, 6.3, 3.1, 0]]) {
    area.solid({ box: [w, 0.08, d], at: [x, DECK + 1, z], color: WOODEN });
    area.solid({ box: [w, 0.08, d], at: [x, DECK + 0.5, z], color: WOODEN });
  }
  for (const x of [-3.1, 3.1]) for (const z of [-3.1, 3.1]) area.solid({ box: [0.14, 2.8, 0.14], at: [x, DECK + 1.3, z], color: WOODEN });
  area.decor({ box: [6.8, 0.15, 6.8], at: [0, DECK + 2.75, 0], color: 0x7a3f36 });
}

/** The ranger's log, one page in each place worth a look. */
function buildLog(area: Area) {
  const pages: [string, V3, string][] = [
    ['log_1', [-1.3, 0, 4.2], "RANGER'S LOG\n\nTo whoever took\nthe stairs:\nplease bring\nthem back."],
    ['log_2', [-1.6, LEVEL[1], 1.4], 'Day 9.\n\nThis is a dead end.\nI built it to slow\nyou down, you\nstair thief.'],
    ['log_3', [1.8, LEVEL[2], -1.9], 'Day 30.\n\nMy knees hate you.\nMy mother, whom\nI told, also\nhates you.'],
    ['log_4', [1.9, DECK, 0.6], 'Day 50.\n\nI have seen the lake\nat night. Keep the\nstairs. I am not\ncoming back.'],
  ];
  for (const [name, [x, y, z], text] of pages) {
    area.solid({ box: [0.5, 0.45, 0.5], at: [x, y + 0.225, z], color: 0x8a6c48 });
    const page = area.page({ name, at: [x, y + 0.455, z], turn: [-90, 0, 0] }, text);
    let read = false;
    page.onGrab = () => {
      if (read) return;
      read = true;
      void area.say(name);
    };
  }
}

function buildSearchlight(area: Area, lake: { show(): void }, seen: boolean) {
  area.solid({ cylinder: [0.18, 0.75], at: [0, DECK + 0.375, -1.8], color: IRON });
  let lit = seen;
  let found = false;
  const lamp = area.hinge({ name: 'searchlight', at: [0, DECK + 0.95, -1.8], turn: -150, axis: 'y', degrees: 150, start: seen ? 1 : 0, heavy: 0.6, locked: !seen,
    onLocked: () => area.remark('brake'),
  });
  buildBrake(area, lamp, seen);
  area.solid({ parent: lamp.part, box: [0.42, 0.4, 0.55], at: [0, 0, -0.12], color: IRON });
  const glass = area.decor({ parent: lamp.part, box: [0.34, 0.32, 0.03], at: [0, 0, -0.41], color: 0x8c8a78 });
  const shine = area.decor({ parent: lamp.part, box: [0.35, 0.33, 0.03], at: [0, 0, -0.42], color: 0xfff6c8, glow: 1 });
  area.solid({ parent: lamp.part, box: [0.05, 0.05, 0.42], at: [0, 0, 0.35], color: 0x2a2d2f });
  area.solid({ parent: lamp.part, ball: 0.07, at: [0, 0, 0.6], color: 0xc23b2e });
  const beam = searchBeam(lamp.part);

  area.solid({ box: [0.1, 0.9, 0.1], at: [0.85, DECK + 0.45, -1.7], color: IRON });
  const lever = area.hinge({ name: 'lamp_switch', at: [0.85, DECK + 0.95, -1.7], axis: 'x', degrees: 80, start: seen ? 1 : 0, heavy: 0.7, onOpen: () => {
    area.sound.play('thud', lever.part);
    lit = true;
    if (!seen) area.remark('lamp_on');
  }, onClose: () => { lit = false; } });
  area.solid({ parent: lever.part, box: [0.05, 0.28, 0.05], at: [0, 0.14, 0], color: 0xc23b2e });
  area.sign({ at: [0.85, DECK + 0.72, -1.64], width: 0.26, height: 0.1, paper: '#d8cdb0', ink: '#3a2a18', line: 0.06, centred: true }, 'LAMP');

  let arrived = seen;
  area.zone({
    name: 'deck', at: [0, DECK + 1, 0], size: [6.2, 1.8, 6.2], once: true,
    onEnter: () => {
      if (arrived) return void area.remark('after');
      arrived = true;
      area.check('tower_top');
      area.note('tower_light', 'Point the searchlight at the lake.');
      area.remark('top');
    },
  });

  const reveal = async () => {
    await area.cutscene(async () => {
      lake.show();
      area.sound.play('thud', lamp.part);
      await area.say('rings');
      await area.say('radio_call');
      const answer = await area.choose(['A whole city, and it waved!', 'Rings of light, going round.']);
      const tall = answer === 0;
      area.progress.tell(tall ? 'tall' : 'straight', 'A CITY THAT WAVED');
      await area.say(tall ? 'tall' : 'straight');
      await area.say(tall ? 'tall_answer' : 'straight_answer');
      await area.say('radio_off');
    });
    area.check('tower_light');
    area.note('lake_rings', 'What is going round under the lake?');
    area.set('lake.anomaly_seen');
  };

  if (seen) lake.show();
  area.onUpdate(() => {
    beam.visible = shine.visible = lit;
    glass.visible = !lit;
    if (seen || found || !lit || lamp.value < 0.9) return;
    found = true;
    void reveal();
  });
}

function buildWaysOut(area: Area) {
  const post = (at: V3, text: string, turn = 0) => {
    area.solid({ box: [0.09, 1.5, 0.09], at: [at[0], 0.75, at[2]], color: 0x6a5a45 });
    const out = turn ? [-0.07, 0] : [0, 0.07];
    area.sign({ at: [at[0] + out[0], 1.55, at[2] + out[1]], turn, width: 1, height: 0.3, paper: '#2d5a3c', line: 0.11, centred: true }, text);
  };
  area.decor({ box: [1.4, 0.02, 11], at: [0, 0.008, 9.5], color: 0x72695a });
  area.decor({ box: [12, 0.02, 1.4], at: [6, 0.01, 4], color: 0x72695a });
  post([1.1, 0, 11.5], 'MAIN STREET ↓');
  post([9, 0, 2.9], "AMOS'S PLACE →");

  let leaving = false;
  for (const [name, at, size, to] of [
    ['to_town', [0, 1, 14], [3, 2, 1.6], 'main-street'],
    ['to_amos', [12, 1, 4], [1.6, 2, 3], 'codger'],
  ] as const) {
    area.zone({
      name, at: [...at], size: [...size],
      onEnter: () => {
        if (leaving) return;
        leaving = true;
        area.go(to);
      },
    });
  }
}

/** Inside the walls it is dark. */
function buildDarkness(area: Area) {
  let inside = false;
  let told = false;
  area.onUpdate(() => {
    const { player } = area.game;
    const { x, y, z } = player.feet();
    const now = Math.abs(x) < HALF && Math.abs(z) < HALF && y < DECK - 0.4;
    if (now === inside) return;
    inside = now;
    area.dim(now ? 0.12 : 1);
    if (!now || told || area.has('lake.anomaly_seen')) return;
    told = true;
    area.remark(player.held.some((p) => p.item === 'flashlight') ? 'inside' : 'dark_no_light');
  });
}

/** A small wheel that clamps the searchlight. Most of a turn anticlockwise lets it swing; screwed back, it holds again. */
function buildBrake(area: Area, lamp: { locked: boolean }, seen: boolean) {
  const brake = area.crank({
    name: 'brake', at: [0, DECK + 0.62, -1.57], axis: 'z', turns: 0.75, heavy: 0.5, start: seen ? 1 : 0,
    onOpen: () => {
      lamp.locked = false;
      area.sound.play('click', brake.part);
      area.toast('The searchlight is free');
    },
    onClose: () => { lamp.locked = true; },
  });
  const BRASS = 0xb8913f;
  for (const turn of [0, 45, 90, 135]) area.solid({ parent: brake.part, box: [0.24, 0.025, 0.025], at: [0, 0, 0], turn: [0, 0, turn], color: BRASS });
  // One knob off the middle, so that the turning shows.
  area.solid({ parent: brake.part, ball: 0.03, at: [0.11, 0, 0.02], color: 0xc23b2e });
}

/** Every rung climbed creaks, and buzzes the hand that pulls. */
function feelRungs(area: Area) {
  let last: number | null = null;
  let count = 0;
  area.onUpdate(() => {
    const { player } = area.game;
    if (!player.climbing) {
      last = null;
      return;
    }
    const { y } = player.feet();
    last ??= y;
    if (Math.abs(y - last) < 0.3) return;
    last = y;
    area.sound.play('creak', undefined, [1.1, 1.3, 1.2][count++ % 3]);
    for (const hand of player.hands) if (hand.grip) player.pulse(hand.hold, 0.4, 25);
  });
}
