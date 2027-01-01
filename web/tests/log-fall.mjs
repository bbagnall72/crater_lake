// Push both pry spots through their normal completion path, then follow the real area updates.
import { launch } from './lib.mjs';

const { open, check, finish } = await launch(5588);
const page = await open('?area=lake-road', 720, 480);
for (const hz of [30, 60, 72, 90]) {
  const results = await page.evaluate(async (hz) => {
    const { Vector3 } = await import('/@id/three');
    const { RIVER, lipAt, riverAt } = await import('/src/areas/lake-road/layout.ts');
    const { FOOT, RIVER_HALF, slopeAt } = await import('/src/areas/lake-road/gorge.ts');
    game.renderer.setAnimationLoop(null);
    const results = [];
    const dt = 1 / hz;
    for (const spot of ['lever_spot', 'stump_lever']) {
      for (const stroke of ['fast', hz === 30 || hz === 72 ? 'slow' : 'interrupted']) {
        await game.load('lake-road');
        const { area, player } = game;
        game.update(dt); // the arrival puts the player in the cab
        area.find('pickup').group.position.z = -13;
        player.placeAt(new Vector3(1.35, 0, -19.45), -90);
        const lever = area.find(spot);
        const trunk = area.scene.getObjectByName('fallen_tree');
        if (spot === 'lever_spot') area.find('pivot').insert(area.find('rock'));

        const goal = lever.goal();
        const push = (part) => lever.push(goal * part, null);
        const frames = stroke === 'fast' ? 3 : hz * 2;
        for (let i = 1; i <= frames; i++) {
          const part = i / frames;
          if (stroke === 'interrupted' && i === hz) {
            push(0.22);
            for (let wait = 0; wait < hz / 3; wait++) game.update(dt);
          }
          push(part);
          if (!lever.done) game.update(dt);
        }

        const sections = [-5.45, 0, 5.45].map((x) => ({
          offset: new Vector3(x, 0, 0), radius: 0.33 - 0.115 * (0.5 + x / 10.9),
        }));
        const point = new Vector3();
        const previous = trunk.position.clone();
        const speed = new Vector3();
        const lastSpeed = new Vector3();
        let bank = Infinity, splash = null, impact = null, lastBounce = null;
        let jump = 0, airChange = 0, waterChange = 0, contactDepth = 0;
        const play = area.sound.play.bind(area.sound);
        let splashed = false;
        area.sound.play = (effect, ...args) => {
          if (effect === 'log_splash') splashed = true;
          return play(effect, ...args);
        };
        let previousGap = Infinity;
        for (let frame = 1; frame <= hz * 82 && trunk.visible; frame++) {
          game.update(dt);
          if (!trunk.visible) break;
          const at = trunk.position;
          speed.copy(at).sub(previous).divideScalar(dt);
          jump = Math.max(jump, previous.distanceTo(at));
          const time = frame * dt;
          let gap = Infinity;
          const contacts = [];
          for (const { offset, radius } of sections) {
            point.copy(offset).applyQuaternion(trunk.quaternion).add(at);
            const across = point.x - riverAt(point.z);
            const bottom = point.y - radius;
            bank = Math.min(bank, RIVER_HALF - across - 0.8); // includes the bark and broken stubs
            contacts.push({ across, bottom });
            if (across < -RIVER_HALF) {
              gap = Math.min(gap, bottom - slopeAt(Math.max(point.x, lipAt(point.z) + FOOT.out), point.z));
            }
          }
          const change = speed.distanceTo(lastSpeed);
          if (!splash && !splashed && time > 11.5) {
            contactDepth = Math.max(contactDepth, -gap);
            if (Math.min(previousGap, gap) <= 0.4) {
              if (change > 1) lastBounce = time;
            } else airChange = Math.max(airChange, change);
          }
          if (!splash && !impact && contacts.some(({ across, bottom }) => Math.abs(across) < RIVER_HALF && bottom <= RIVER)) {
            impact = { time, across: contacts.map(({ across }) => across) };
          }
          if (splashed) {
            splash ??= time;
            waterChange = Math.max(waterChange, change);
          }
          previousGap = gap;
          previous.copy(at);
          lastSpeed.copy(speed);
        }
        results.push({ spot, stroke, bank, splash, impact, lastBounce, jump, airChange, waterChange, contactDepth, drifted: !trunk.visible });
      }
    }
    return results;
  }, hz);

  for (const result of results) {
    const name = `${hz} Hz, ${result.spot}, ${result.stroke}`;
    check(`${name}: clears the far bank through the drift`, result.drifted && result.bank > 0, `${result.bank.toFixed(2)} m spare`);
    check(`${name}: bounces off the near slope before splashing with both ends over water`,
      result.lastBounce > 12 && result.splash - result.lastBounce > 0.35 && result.impact?.time === result.splash &&
      result.impact.across.every((across) => Math.abs(across) < 7.2) && result.splash > 17.5 && result.splash < 19.5,
      JSON.stringify({ bounce: result.lastBounce, splash: result.splash, impact: result.impact }));
    check(`${name}: continuous position and speed outside slope impacts`,
      result.jump * hz < 18 && result.airChange < 0.65 && result.waterChange * hz < 75 && result.contactDepth < 0.05,
      JSON.stringify({ jump: result.jump, air: result.airChange, water: result.waterChange, depth: result.contactDepth }));
  }
}
await finish();
