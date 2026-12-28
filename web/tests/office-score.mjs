// What Bev sees in the office when Wally reaches the dock.
import { launch } from './lib.mjs';

const { open, finish, check } = await launch(5408);
const page = await open('?area=campground', 960, 600);
const results = await page.evaluate(async () => {
  const { renderer, area, player, dialogue } = game;
  renderer.setAnimationLoop(null);
  const { Tester } = await import('/tests/tester.ts');
  const { THINGS } = await import('/src/areas/campground/layout.ts');
  const { greetOffice } = await import('/src/areas/campground/officeScore.ts');
  const t = new Tester(game);
  const score = area.find('office_score');
  const cases = [];
  const expect = (name, pens, keysOnFloor, keysReturned, goodsMoved, points) => {
    const expected = { pens, keysOnFloor, keysReturned, goodsMoved, mess: keysOnFloor + goodsMoved, points };
    const actual = score();
    cases.push([name, Object.keys(expected).every((key) => actual[key] === expected[key]), JSON.stringify(actual)]);
  };

  await t.run(3);
  expect('untouched office', 0, 0, 0, 0, 0);
  const jar = area.find('pen_jar').mesh.position;
  const [blue, red] = ['pen_blue', 'pen_red'].map((name) => area.find(name));
  for (const pen of [blue, red]) {
    player.placeAt(jar.clone().addScaledVector(jar.clone().set(0.883, 0, 0.469), 0.65).setY(0.35), 62);
    await t.carry(pen.name, jar.clone().setY(jar.y + 0.30), jar.clone().setY(jar.y + 0.15));
    await t.run(0.5);
  }
  expect('two original counter pens in the holder', 2, 0, 0, 0, 2);
  area.physics.sendHome(blue);
  area.physics.sendHome(red);

  const keys = area.physics.props.filter((prop) => prop.tag === 'cabin_key' && prop.stuck !== Infinity).slice(0, 2);
  const hooks = keys.map((prop) => prop.mesh.position.clone());
  const out = hooks[0].clone().set(0.883, 0, 0.469);
  player.placeAt(hooks[0].clone().addScaledVector(out, 0.85).setY(0.35), 62);
  for (const [i, key] of keys.entries()) await t.carry(key.name, hooks[i].clone().addScaledVector(out, 0.42));
  await t.run(2);
  expect('two pulled keys on the office floor', 0, 2, 0, 0, -2);
  for (const [i, key] of keys.entries()) {
    await t.carry(key.name, hooks[i].clone().addScaledVector(out, 0.19), hooks[i]);
  }
  expect('both keys hang again', 0, 0, 2, 0, 2);

  const cans = area.physics.props.filter((prop) => prop.name.startsWith('store_') && prop.made.look.knocks === 'tin').slice(0, 6);
  for (const can of cans) {
    const onSide = can.mesh.quaternion.clone();
    onSide.setFromAxisAngle(out.normalize(), Math.PI / 2);
    area.physics.moveTo(can, can.home, onSide);
  }
  expect('six cans on their sides', 0, 0, 2, 6, -4);

  area.physics.moveTo(blue, jar.clone().setY(jar.y + 0.1));
  blue.onRelease();
  expect('pens and mess are scored together', 1, 0, 2, 6, -3);

  area.physics.sendHome(blue);
  const [heldKey] = keys;
  heldKey.held = blue.held = true;
  expect('a pen and key in hand are exempt', 0, 0, 1, 6, -5);
  heldKey.held = blue.held = false;
  const [can] = cans;
  for (const stock of cans) area.physics.sendHome(stock);
  area.physics.moveTo(can, can.home.clone().addScaledVector(out, 0.24));
  expect('all put back, including a can within 25 cm', 0, 0, 2, 0, 2);
  can.held = true;
  expect('a carried can counts even near its shelf', 0, 0, 2, 1, 1);
  can.held = false;
  can.body.setEnabled(false);
  expect('a vanished can counts', 0, 0, 2, 1, 1);
  can.body.setEnabled(true);
  const [[fx, fz]] = THINGS.fire_stones;
  area.physics.moveTo(can, can.home.clone().set(fx, 0.4, fz));
  area.physics.fix(can, 1);
  await t.until('the can showing fire damage', () => area.find('fires').burnt(can), 8);
  area.physics.free(can);
  area.physics.sendHome(can);
  expect('a burnt can counts even when put back upright', 0, 0, 2, 1, 1);
  for (const stock of cans) area.remove(stock);
  expect('a removed can still counts', 0, 0, 2, 6, -4);

  await t.quiet();
  const [[x, z, turn]] = THINGS.dock;
  const a = turn * Math.PI / 180;
  player.placeAt(jar.clone().set(x + 9.2 * Math.sin(a), 0.17, z + 9.2 * Math.cos(a)), turn + 180);
  await t.run(3, () => /through the (office )?window/.test(dialogue.subtitle));
  const first = dialogue.subtitle;
  await t.run(12, () => dialogue.subtitle.includes('I counted six.'));
  const counted = dialogue.subtitle;
  await t.run(12, () => dialogue.subtitle.includes('scare the fish'));
  cases.push(['Bev leads with the office window, counts the mess, then checks in',
    /through the (office )?window/.test(first) && counted.includes('I counted six.') && dialogue.subtitle.includes('scare the fish'),
    [first, counted, dialogue.subtitle].join(' / ')]);
  const spoken = [];
  const listen = { time: 0, say: (node) => spoken.push(...area.script[node].map((line) => line.text)) };
  await greetOffice(listen, { pens: 1, mess: 20 });
  await greetOffice(listen, { pens: 0, mess: 25 });
  cases.push(['mixed greeting thanks Wally before the mess, with counts capped at twenty',
    /Thanks for putting the pens/.test(spoken[0]) && /mess/.test(spoken[1]) &&
    spoken[2] === 'I counted twenty.' && spoken.at(-1) === 'I stopped counting at twenty.',
    spoken.join(' / ')]);
  return cases;
});
for (const [name, passed, details] of results) check(name, passed, details);
await finish();
