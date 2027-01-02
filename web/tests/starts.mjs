import { writeFileSync } from 'node:fs';
import { launch } from './lib.mjs';

const { open, check, finish } = await launch(5356);
const places = ['tree', 'man'];
const loadingOnly = process.argv.includes('--loading');
const save = (name, picture) => writeFileSync('tests/out/' + name + '.png', Buffer.from(picture.split(',')[1], 'base64'));

async function prepare(page) {
  await page.evaluate(async () => {
    const { PerspectiveCamera } = await import('/@id/three');
    const { AT_LAKE, AT_TREE, TREE, START } = await import('/src/areas/lake-road/layout.ts');
    const { MAN_Z } = await import('/src/areas/lake-road/wavingMan.ts');
    const { CAMP_REVEAL, inCampLot, shorePosition } = await import('/src/areas/lake-road/shoreRoute.ts');
    const { Tester } = await import('/tests/tester.ts');
    const { renderer, dialogue } = game;
    const target = { tree: TREE + 120, man: MAN_Z + 100 };
    const camera = new PerspectiveCamera(70, 1.6, 0.04, 255);
    const fog = () => {
      const { near, far, color } = game.area.scene.fog;
      return [near, far, color.getHex()];
    };
    const view = (truck, yaw = 0) => {
      camera.position.copy(game.player.head());
      camera.rotation.set(-0.08, truck.heading + yaw, 0, 'YXZ');
      // Leave desktop overlays and the desktop hand out of the seat views.
      const outside = game.outside.visible;
      const hand = game.player.flatHand.hold;
      const handVisible = hand.visible;
      game.outside.visible = false;
      hand.visible = false;
      renderer.render(game.area.scene, camera);
      hand.visible = handVisible;
      game.outside.visible = outside;
      return renderer.domElement.toDataURL('image/png');
    };
    let lines = [];
    for (const method of ['say', 'aside']) {
      const speak = dialogue[method].bind(dialogue);
      dialogue[method] = (area, node, ...args) => {
        if (area.id === 'lake-road') lines.push([node, area.find('pickup').group.position.z]);
        return speak(area, node, ...args);
      };
    }
    const test = () => {
      const t = new Tester(game);
      t.through.add('campground');
      return t;
    };
    const run = async (ready) => {
      renderer.setAnimationLoop(null);
      for (let i = 0; i < 2500 && !ready(); i++) {
        game.update(1 / 72);
        if (i % 8 === 0) await new Promise((done) => setTimeout(done, 0));
      }
      if (!ready()) throw new Error('The area did not finish loading');
    };
    window.starts = {
      run, target,
      async restart() {
        game.toggleMenu();
        game.menu.selectables.find(({ name }) => name === 'restart').action();
        await run(() => !game.changing && !game.fading);
        return !game.area.from && Math.abs(game.area.find('pickup').group.position.z - START) < 0.1 &&
          !game.area.find('drive').engine && !game.progress.has('pulse.seen');
      },
      async inspect(place, campground = false) {
        await run(() => !game.changing && !game.fading);
        const go = game.go;
        const t = test();
        const { area, progress } = game;
        const truck = area.find('pickup'), drive = area.find('drive'), radio = area.find('truck_radio');
        await t.run(1);
        const parked = {
          place: area.from, x: truck.group.position.x, z: truck.group.position.z, stopAt: drive.stopAt,
          seated: truck.riding && !!game.player.seat, engine: drive.engine, key: truck.key.value, gas: truck.gas.value,
          ready: !truck.gas.locked && !drive.stopped && drive.speed === 0, light: drive.evening, radio: radio.program,
          powered: radio.powered, map: area.find('truck_screen').destination, pulse: progress.has('pulse.seen'),
          repaired: progress.has('truck.fixed'),
          sack: [...progress.sack].sort().join(','),
          treeDone: progress.notes.some(({ id, done }) => id === 'lake-road.tree' && done),
          leversDone: area.find('lever_spot').done && area.find('stump_lever').done,
        };
        const stationary = lines.splice(0);
        if (dialogue.busy || dialogue.subtitle) stationary.push(['Dialogue at spawn']);
        const picture = view(truck);
        const side = view(truck, -0.5);
        const haze = fog();
        const expected = {
          place, x: 0, z: target[place], stopAt: place === 'tree' ? AT_TREE : AT_LAKE,
          seated: true, engine: true, key: 0.5, gas: 0, ready: true, light: place === 'tree' ? 0 : 1,
          radio: 'am', powered: true, map: 'Crater Lake 3 mi', pulse: true, repaired: true,
          sack: 'crowbar,flashlight,picnic_photo,wrench',
          treeDone: place === 'man', leversDone: place === 'man',
        };
        await t.move('gas', 1);
        await t.run(20);
        const after = { z: truck.group.position.z, lines: lines.splice(0) };
        let arrived, spare;
        if (campground) {
          if (place === 'tree') {
            game.player.flat = false;
            await t.until('at rest before the tree', () => !truck.driver.locked, 10);
            await t.pullOpen('inner_handle_front_left', 'truck_door_front_left');
            game.player.camera.rotation.y = truck.heading + Math.PI / 2;
            await t.stick(0, -1, 0.5);
            await t.stick(0, 0, 0.1);
            await t.until('out of the truck', () => !truck.riding, 10);
            const door = truck.group.localToWorld(game.player.feet().set(-1.95, 0, -0.35));
            await t.walkTo(-2, -15.8);
            await t.walkTo(1.7, -16.3);
            await t.hold('rock');
            await t.walkTo(-2.6, -17.6);
            await t.fill('rock', 'pivot');
            await t.walkTo(-3, -18.1);
            await t.pry('branch', 'lever_spot');
            await t.walkTo(-2.6, -17.6);
            await t.select('stump');
            await t.quiet();
            await t.walkTo(-2, -15.9);
            await t.walkTo(-2, door.z);
            await t.walkTo(door.x, door.z);
            game.player.camera.rotation.y = truck.heading - Math.PI / 2;
            await t.stick(0, -1, 0.9);
            await t.stick(0, 0, 0.1);
            await t.until('back at the wheel', () => truck.riding && !truck.gas.locked, 15);
            await t.move('gas', 1);
          }
          const at = () => truck.group.position;
          await t.until('parked at the campground', () => {
            if (spare === undefined && area.scene.getObjectByName('Campground on approach')) {
              const station = shorePosition(at().x, at().z, false)?.at;
              if (station !== undefined) spare = (CAMP_REVEAL - station) / 7;
            }
            return inCampLot(at().x, at().z) && drive.speed === 0;
          }, 250);
          await t.crank('ignition_key', 0);
          await t.flag('town.reached');
          arrived = game.area.id === 'campground';
        }
        const same = Object.entries(expected).every(([key, value]) =>
          key === 'z' ? Math.abs(parked.z - value) < 0.05 : parked[key] === value);
        game.go = go;
        return { same, parked, stationary, after, arrived, spare, picture, side, haze };
      },
      async reference() {
        renderer.setAnimationLoop(null);
        const { default: play } = await import('/src/areas/lake-road/playthrough.ts');
        game.player.flat = false;
        const t = test();
        const truck = game.area.find('pickup'), drive = game.area.find('drive');
        const references = {};
        let brakeFor, parkedAt;
        const update = game.update.bind(game);
        game.update = (dt) => {
          update(dt);
          if (!truck.riding || game.area.id !== 'lake-road') return;
          if (brakeFor) {
            if (drive.speed > 0) return;
            parkedAt ??= game.area.time;
            if (game.area.time - parkedAt < 1) return;
            if (Math.abs(truck.group.position.z - target[brakeFor]) > 0.2) throw new Error('Driven reference missed the start');
            references[brakeFor] = [view(truck), view(truck, -0.5), fog()];
            brakeFor = parkedAt = undefined;
            truck.gas.setPosition(1);
            return;
          }
          if (drive.speed < 9.9) return;
          for (const [place, z] of Object.entries(target)) {
            // The automatic truck brakes at 3 m/s² when the lever goes straight back to zero.
            if (references[place] || truck.group.position.z > z + drive.speed ** 2 / 6) continue;
            brakeFor = place;
            truck.gas.setPosition(0);
            break;
          }
        };
        await play(t);
        return references;
      },
    };
  });
}

function inspect(name, place, result) {
  check(name + ' parked and silent', result.same && !result.stationary.length, JSON.stringify([result.parked, result.stationary]));
  const { after } = result;
  const due = place === 'tree' ? { tree: 24 } : { lake: -466, round: -491, lookout_pass: -520, downhill: -600 };
  check(name + ' first 20 seconds', (place === 'tree' ? Math.abs(after.z + 13) < 0.1 : after.z < -530) &&
    after.lines.some(([node]) => node === (place === 'tree' ? 'tree' : 'lake')) &&
    after.lines.every(([node, z]) => z <= due[node]), JSON.stringify(after));
}

const haze = {};
for (const place of places) {
  const page = await open('?area=lake-road&from=' + place, 640, 400);
  await prepare(page);
  await page.click('#flat');
  const campground = loadingOnly || place === 'man';
  const result = await page.evaluate(({ place, campground }) => starts.inspect(place, campground), { place, campground });
  inspect('Address ' + place, place, result);
  if (campground) {
    check('Address ' + place + ' reaches the campground', result.arrived);
    check('Address ' + place + ' has at least ten seconds of loading margin at 7 m/s', result.spare >= 10, result.spare);
  }
  save('start-' + place, result.picture);
  save('start-' + place + '-side', result.side);
  haze[place] = result.haze;
  await page.close();
}
if (loadingOnly) await finish();

const page = await open('', 640, 400);
await prepare(page);
check('Start at entries are indented directly below scene 2', await page.locator('#area').evaluate((list) => {
  const options = [...list.options];
  const [, tree, man] = options.slice(options.findIndex(({ value }) => value === 'lake-road'));
  return tree?.textContent === '     Before the fallen tree' && man?.textContent === '     Before the waving man';
}));
await page.click('#flat');
await page.evaluate(() => game.update(0.05));
await page.keyboard.press('Escape');
for (const place of ['man', 'tree']) {
  await page.selectOption('#area', 'lake-road:' + place);
  await page.evaluate(() => starts.run(() => !game.changing && !game.fading));
  await page.click('#flat');
  inspect('List ' + place, place, await page.evaluate((place) => starts.inspect(place), place));
  if (place === 'man') await page.keyboard.press('Escape');
}
check('Y menu restart returns to the shack', await page.evaluate(() => starts.restart()));
await page.close();

const drive = await open('?area=lake-road', 640, 400);
await prepare(drive);
await drive.click('#flat');
const references = await drive.evaluate(() => starts.reference());
for (const place of places) {
  check('Driven reference at ' + place, !!references[place]);
  if (references[place]) {
    check('Driven fog matches the ' + place + ' start', haze[place].every((value, i) => value === references[place][2][i]),
      JSON.stringify([haze[place], references[place][2]]));
    save('driven-' + place, references[place][0]);
    save('driven-' + place + '-side', references[place][1]);
  }
}
await finish();
