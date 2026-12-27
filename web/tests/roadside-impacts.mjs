import { launch } from './lib.mjs';

const { open, check, finish } = await launch(5292);
const page = await open('?area=roadside', 1000, 700);
await page.addStyleTag({ content: '#start, #hint { display: none !important }' });
const baseline = process.argv.includes('--baseline');
const result = await page.evaluate(async (baseline) => {
  const { area, player, renderer } = game;
  renderer.setAnimationLoop(null);
  renderer.setSize(320, 224, false);
  const { Vector3, PerspectiveCamera, MeshBasicMaterial, Color } = await import('/@id/three');
  const { breaks } = await import('/src/areas/roadside/breakBoards.ts');
  const { LIGHT, inHouse } = await import('/src/areas/roadside/interior.ts');
  const { WOOD } = await import('/src/engine/physics.ts');
  const axe = area.named.get('axe');
  const stump = area.named.get('stump');
  const split = area.named.get('split');
  const center = new Vector3(...inHouse(...LIGHT));
  const camera = new PerspectiveCamera(36, 1000 / 700, 0.02, 260);
  const dt = 1 / 72;
  const step = () => area.update(dt);
  const aim = (point, offset) => {
    camera.position.copy(point).add(new Vector3(...offset));
    camera.lookAt(point);
  };
  aim(center, [0, 0, 1.12]);
  const bulb = area.scene.getObjectByName('generator_bulb') ?? area.scene.children.find((o) => o.geometry?.type === 'LatheGeometry' && o.position.equals(center));
  const halo = area.scene.getObjectByName('generator_bulb_glow') ?? area.scene.children.find((o) => o.isSprite && o.position.equals(center));
  window.fixture = { camera, center, bulb, halo, aim, stump };
  aim(stump.position(), [0, 1.1, 1.8]);
  const snapshots = [];
  const paint = new MeshBasicMaterial({ color: new Color(0x947757) });
  const elapsed = (run, n) => {
    const start = performance.now();
    for (let i = 0; i < n; i++) run();
    return (performance.now() - start) / n;
  };
  for (let i = 0; i < 240; i++) step();
  const sample = (blows) => {
    renderer.render(area.scene, camera);
    return {
      blows, props: area.physics.props.length, colliders: area.physics.world.colliders.len(),
      pieces: area.physics.props.filter((p) => p.name.startsWith('board_piece_') || p.tag === 'kindling').length,
      cache: area.shapes.geometries.size, ...renderer.info.memory, draws: renderer.info.render.calls,
      physicsMs: elapsed(() => area.physics.update(dt), 90),
      frameMs: elapsed(step, 90),
    };
  };
  area.shapes.geometry({ box: [2.1, 0.024, 0.15] });
  area.shapes.geometry({ box: [0.095 * 0.95, 0.42, 0.095 * 1.85] });
  snapshots.push(sample(0));
  let target;
  let boards = 0;
  let logs = 0;
  for (let i = 0; i < 200; i++) {
    if (i % 5 === 0) {
      const log = area.prop({ tag: 'firewood', cylinder: [0.095, 0.42], at: stump.position().toArray(), color: 0xb08f70, material: WOOD });
      stump.insert(log, true);
      if (split.struck(axe, log, 6)) logs++;
    } else {
      if (!target || !area.physics.props.includes(target) || !area.named.has('break_' + target.name)) {
        const size = [2.1, 0.024, 0.15];
        target = area.prop({ name: 'test_board', box: size, at: stump.position().add(new Vector3(0, 0.5, 0)).toArray(), color: 0xa08c70, material: WOOD });
        breaks(area, target, { size, tint: 0xa08c70, row: 1, paint });
      }
      const position = target.mesh.localToWorld(new Vector3(0.52 * target.collider.halfExtents().x - i * 0.00003, 0, 0));
      area.physics.moveTo(axe, position.sub(axe.tip), axe.mesh.quaternion.identity());
      if (area.named.get('break_' + target.name)?.struck(axe, target, 6)) boards++;
      target = area.physics.props.filter((p) => p.name.startsWith('board_piece_')).at(-2);
    }
    renderer.render(area.scene, camera);
    if (i % 10 === 9) snapshots.push(sample(i + 1));
    else {
      // Let the next split target age without simulating 50 rendered frames per swing.
      area.time += 0.75;
    }
  }
  if (baseline) return { snapshots, boards, logs };
  const kindling = [...area.named.entries()].find(([name, chop]) => name.startsWith('split_kindling_') && chop.options.target());
  const splitAgain = !!kindling && kindling[1].struck(axe, kindling[1].options.target(), 6);
  const porch = area.named.get('porch_board_1');
  const porchCenter = porch.mesh.position.clone();
  let porchDisposed = false;
  porch.mesh.geometry.addEventListener('dispose', () => { porchDisposed = true; });
  area.physics.moveTo(axe, porchCenter.clone().sub(axe.tip), axe.mesh.quaternion.identity());
  const porchCut = area.named.get('break_porch_board_1').struck(axe, porch, 6);
  const handAtPorch = player.hands[0].hold;
  handAtPorch.position.copy(player.rig.worldToLocal(porchCenter.clone().addScalar(0.05)));
  step();
  handAtPorch.position.copy(player.rig.worldToLocal(porchCenter));
  step();
  const pivot = bulb.parent.parent;
  const head = player.camera.position.clone();
  const place = center.clone().add(new Vector3(-0.35, 0, 0));
  function pose() { player.camera.position.copy(player.rig.worldToLocal(place.clone())); }
  pose();
  step();
  const tinks = () => area.sound.played.filter((effect) => effect === 'bulb_tink').length;
  const before = tinks();
  place.x += 0.7;
  pose();
  step();
  for (let i = 0; i < 20; i++) step();
  const rocked = Math.abs(pivot.quaternion.z);
  for (let i = 0; i < 560; i++) step();
  const atRest = pivot.quaternion.w === 1 && pivot.quaternion.z === 0;
  const first = tinks() - before;
  area.named.get('light_string').moveTo(1);
  for (let i = 0; i < 40; i++) step();
  place.x -= 0.7;
  pose();
  step();
  for (let i = 0; i < 40; i++) step();
  const off = !halo.visible && tinks() - before === 2;
  area.named.get('light_string').moveTo(0);
  for (let i = 0; i < 560; i++) step();
  const hand = player.hands[0].hold;
  hand.visible = true;
  hand.position.copy(player.rig.worldToLocal(center.clone().add(new Vector3(0, 0, 0.25))));
  let buzzed;
  const pulse = player.pulse;
  player.pulse = (from) => { buzzed = from; };
  step();
  hand.position.z -= 0.5;
  step();
  const handHit = tinks() - before === 3 && buzzed === hand;
  hand.visible = false;
  for (let i = 0; i < 560; i++) step();
  area.physics.free(axe);
  player.give(axe);
  const axeAt = center.clone().sub(axe.tip);
  area.physics.moveTo(axe, axeAt.clone().add(new Vector3(0, 0, 0.25)), axe.mesh.quaternion.identity());
  step();
  area.physics.moveTo(axe, axeAt.clone().add(new Vector3(0, 0, -0.25)));
  step();
  const heldHit = tinks() - before === 4 && buzzed === area.physics.handOf(axe);
  player.letGo(axe);
  for (let i = 0; i < 560; i++) step();
  player.pulse = pulse;
  player.camera.position.copy(head);
  return { snapshots, boards, logs, splitAgain, porchCut, porchDisposed, rocked, atRest, first, off, handHit, heldHit };
}, baseline);
console.log(JSON.stringify(result));
if (!baseline) {
  check('200 registered axe blows', result.boards + result.logs === 200 && result.splitAgain);
  check('the porch board is freed and its old position is safe to touch', result.porchCut && result.porchDisposed);
  check('bounded wood and GPU geometry', result.snapshots.slice(1).every((r) => r.pieces <= 24 && r.geometries <= result.snapshots[0].geometries + 30 && r.cache === result.snapshots[0].cache));
  check('bulb tinks once, swings, settles and works unlit', result.first === 1 && result.rocked > 0.01 && result.atRest && result.off && result.handHit && result.heldHit);
  const median = (samples) => samples.map((r) => r.frameMs).sort((a, b) => a - b)[Math.floor(samples.length / 2)];
  const middle = median(result.snapshots.slice(8, 14));
  const end = median(result.snapshots.slice(-6));
  check('frame update stays bounded once the pile fills', end <= middle + 0.2, `median ${middle.toFixed(3)} → ${end.toFixed(3)} ms`);
}
await page.evaluate((baseline) => {
  const { camera, center, bulb, halo, aim } = window.fixture;
  game.renderer.setSize(1000, 700, false);

  if (baseline) {
    bulb.material.color.set(0x8d9694);
    bulb.material.opacity = 0.22;
    halo.visible = false;
  }
  aim(center.clone().add({ x: 0.02, y: 0.025, z: 0 }), [0, 0, 0.79]);
  game.renderer.render(game.area.scene, camera);
}, baseline);
await page.screenshot({ path: `tests/out/roadside-bulb-${baseline ? 'before' : 'front'}.png` });
if (!baseline) {
  await page.evaluate(() => {
    const { camera, aim, stump } = window.fixture;
    aim(stump.position(), [0, 1.1, 1.8]);
    game.renderer.render(game.area.scene, camera);
  });
  await page.screenshot({ path: 'tests/out/roadside-wood-stress.png' });
}
await finish();
