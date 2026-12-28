// A branch as a lever, worked the way people do it: pulled toward oneself in a straight line, with a hand that strays from the arc.
import { launch } from './lib.mjs';
import { writeFileSync } from 'node:fs';

const { open, finish, check } = await launch(+(process.env.PORT ?? 5391));
const WAYS = { 'pulled back': [-0.62, -0.2, 0.24], 'leaned on': [0, -0.75, 0], 'pulled down and aside': [-0.35, -0.5, 0.3], 'pulled back, sliding along it': [-0.8, -0.15, 0.3] };
for (const [way, to] of [...Object.entries(WAYS), ['the grip', null]]) {
  const page = await open('?area=lake-road', 640, 400);
  await page.addStyleTag({ content: '#start, #hint, #toast { display: none !important }' });
  const result = await page.evaluate(async ({ to, pictures }) => {
    const { Tester } = await import('/tests/tester.ts');
    const { Vector3, Quaternion } = await import('/@id/three');
    const { area, player } = game;
    game.renderer.setAnimationLoop(null);
    const t = new Tester(game);
    await t.run(0.5);
    const pickup = area.find('pickup');
    pickup.riding = false;
    player.ride(null);
    const place = area.find('stump_lever');
    player.placeAt(new Vector3(-6.4, 0, -18.4), -90);
    await t.run(0.3);
    area.physics.moveTo(area.find('branch'), new Vector3(-6.3, 1.1, -17.6));
    const branch = t.take('branch');
    const rest = new Vector3(...place.pry.rest).normalize();
    const { hand } = t;
    const { Hand } = await import('/src/engine/hand.ts');
    const drawn = new Hand('right');
    area.scene.add(drawn.hold);
    const draw = () => {
      drawn.hold.position.copy(hand.position);
      drawn.hold.quaternion.copy(hand.quaternion);
      drawn.bend(1 / 72);
      return drawn.look.getWorldPosition(new Vector3());
    };
    const axisError = (point) => {
      const local = branch.mesh.worldToLocal(point.clone());
      return Math.hypot(local.x, local.y);
    };
    const frames = {};
    const picture = (name) => {
      if (!pictures) return;
      const camera = new player.camera.constructor(56, 1.6, 0.04, 260);
      for (const [view, offset] of [['', [-1.48, 1.24, 0.65]], ['side-', [-1.0, 1.16, 1.42]]]) {
        camera.position.copy(place.position()).add(new Vector3(...offset));
        camera.lookAt(place.position().addScaledVector(rest, 0.72));
        game.renderer.render(area.scene, camera);
        frames[view + name] = game.renderer.domElement.toDataURL();
      }
    };
    // Its end goes in along the way it will rest.
    await t.reach(hand.position.clone().setY(1.7));
    const tip = () => branch.tip.clone().normalize().applyQuaternion(branch.mesh.quaternion);
    hand.quaternion.premultiply(new Quaternion().setFromUnitVectors(tip(), rest.clone().negate()));
    await t.run(0.5);
    const goal = place.position().sub(branch.mesh.localToWorld(branch.tip.clone()).sub(hand.position));
    await t.reach(goal.clone().addScaledVector(rest, 0.5));
    await t.reach(goal, () => place.tool === branch);
    if (place.tool !== branch) return { why: 'it did not go in' };
    drawn.carrying = t.carrying;
    let maxAxis = 0, maxJump = 0;
    let previous = draw();
    const sample = () => {
      const now = draw();
      maxAxis = Math.max(maxAxis, axisError(now));
      maxJump = Math.max(maxJump, now.distanceTo(previous));
      previous = now;
    };
    for (let i = 0; i < 36; i++) {
      await t.run(1 / 72);
      sample();
    }
    if (!to) {
      const first = branch.mesh.worldToLocal(previous.clone()).z;
      const direction = Math.sign(branch.tip.z);
      const from = hand.position.clone();
      const shaft = new Vector3(0, 0, direction).applyQuaternion(branch.mesh.quaternion);
      await t.reach(from.clone().addScaledVector(shaft, 0.22), undefined, 0.4);
      for (let i = 0; i < 30; i++) {
        await t.run(1 / 72);
        draw();
      }
      const slide = (branch.mesh.worldToLocal(drawn.look.getWorldPosition(new Vector3())).z - first) * direction;

      // The second hand takes the shaft through the same pickup path as a controller.
      const other = player.hands[1];
      other.wear('left');
      area.scene.add(other.hold);
      Object.defineProperty(other.hold, 'visible', { get: () => true, set() {} });
      const handle = () => branch.mesh.localToWorld(branch.tip.clone().multiplyScalar(-0.8));
      const side = place.axis();
      other.hold.position.copy(handle());
      player.close(other);
      const twoHands = other.carrying?.prop === branch;
      const before = place.pushed;
      const arm = other.hold.position.clone().sub(place.position());
      for (let i = 0; i < 20; i++) {
        arm.applyAxisAngle(side, 0.005);
        other.hold.position.copy(place.position()).add(arm);
        await t.run(1 / 72);
      }
      const secondMoves = place.pushed - before > 0.05;
      const secondOn = axisError(other.look.getWorldPosition(new Vector3())) <= 0.02;
      player.open(other);
      const firstHolds = branch.held && place.tool === branch;

      const { leverGrip } = await import('/src/engine/hands.ts');
      const contact = leverGrip(branch, hand.position);
      await t.reach(contact.clone().addScaledVector(side, 0.29), undefined, 0.5);
      const holdsAt29 = place.tool === branch;
      await t.reach(contact.clone().addScaledVector(side, 0.315), undefined, 0.5);
      const freesAt31 = place.tool !== branch && branch.held;
      await t.run(0.42);
      const follows = leverGrip(branch, hand.position).distanceTo(hand.position) < 0.025;
      const noResnap = !place.tool;
      return { slide, twoHands, secondMoves, secondOn, firstHolds, holdsAt29, freesAt31, follows, noResnap };
    }
    // Let go of it once: it stays where it is.
    t.drop(branch);
    drawn.carrying = null;
    drawn.bend(1 / 72);
    await t.run(1);
    const left = branch.mesh.position.clone();
    await t.run(1);
    const stays = !!branch.stuck && left.distanceTo(branch.mesh.position) < 0.01;
    // Take hold near its free end and pull with a hand that shakes.
    const end = branch.mesh.localToWorld(branch.tip.clone().multiplyScalar(-0.75));
    hand.position.copy(end);
    hand.updateMatrixWorld(true);
    drawn.carrying = area.physics.carry(branch, hand);
    await t.run(0.1);
    previous = draw();
    picture('start');
    let off = 0;
    for (let i = 0; i < 90 && !place.done; i++) {
      hand.position.copy(end).addScaledVector(new Vector3(...to), i / 80).add(new Vector3(Math.sin(i * 0.9), Math.sin(i * 1.3), Math.cos(i * 0.7)).multiplyScalar(0.03));
      hand.updateMatrixWorld(true);
      await t.run(1 / 72);
      if (!place.done && !place.tool) off++;
      sample();
      if (place.pushed >= 0.17 && !frames.middle) picture('middle');
      if (place.pushed >= 0.34 && !frames.end) picture('end');
    }
    return { stays, done: place.done, off, pushed: place.pushed, maxAxis, maxJump, frames };
  }, { to, pictures: way === 'leaned on' && !!process.env.LEVER_PICTURES });
  const { frames, ...details } = result;
  if (!to) {
    check('the hand slides along the shaft', result.slide > 0.18, JSON.stringify(details));
    check('two hands grip and either can work the branch', result.twoHands && result.secondMoves && result.secondOn && result.firstHolds, JSON.stringify(details));
    check('the branch leaves its seat at 30 cm and comes back to the hand', result.holdsAt29 && result.freesAt31 && result.follows && result.noResnap, JSON.stringify(details));
    await page.close?.();
    continue;
  }
  for (const [name, frame] of Object.entries(frames ?? {})) {
    writeFileSync(`tests/out/lever-${name}.png`, Buffer.from(frame.split(',')[1], 'base64'));
  }
  check(`the log is levered off the stump, ${way}`, result.stays && result.done && !result.off, JSON.stringify(details));
  check(`the hand stays on the branch without jumping, ${way}`, result.maxAxis <= 0.02 && result.maxJump <= 0.03, JSON.stringify(details));
  await page.close?.();
}
const handlesPage = await open('?area=test-room', 640, 400);
const handles = await handlesPage.evaluate(async () => {
  const { Hand } = await import('/src/engine/hand.ts');
  const { Vector3 } = await import('/@id/three');
  const { area, player, renderer } = game;
  renderer.setAnimationLoop(null);
  const hand = new Hand('right');
  area.scene.add(hand.hold);
  const results = [];
  for (const [name, point] of [['lever', [0.03, 0.35, 0]], ['drawer', [0, 0, 0.04]], ['winch', [0.18, 0, -0.07]]]) {
    const handle = area.find(name);
    for (let i = 0; i < 3; i++) game.update(1 / 72);
    const from = handle.part.localToWorld(new Vector3(...point));
    hand.hold.position.copy(from);
    hand.grip = handle.grab(hand.hold, player);
    handle.moveTo(0.65);
    let gap = 0;
    for (let i = 0; i < 60; i++) {
      hand.hold.position.copy(from).add(new Vector3(0.23, -0.1, 0.28).multiplyScalar(Math.min(1, i / 30)));
      game.update(1 / 72);
      hand.bend(1 / 72);
      if (i > 15) gap = Math.max(gap, hand.look.getWorldPosition(new Vector3()).distanceTo(handle.part.localToWorld(hand.grip.at.clone())));
    }
    results.push({ name, gap, moved: handle.value > 0.6 });
    hand.grip.release();
    hand.grip = null;
    hand.bend(1 / 72);
  }
  return results;
});
for (const { name, gap, moved } of handles) check(`the hand stays on the ${name} as it moves`, moved && gap < 0.02, `${gap} m`);
await finish();
