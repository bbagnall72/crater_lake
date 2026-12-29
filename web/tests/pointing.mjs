// Exercises the two hand input paths at the driver door and the campground register.
import { launch } from './lib.mjs';

const { open, check, finish } = await launch(5294);
for (const id of ['roadside', 'campground']) {
  const page = await open(`?area=${id}`, 960, 600);
  const results = await page.evaluate(async (id) => {
    const { PerspectiveCamera, Raycaster, Vector3 } = await import('/@id/three');
    const { area, player, renderer } = game;
    renderer.setAnimationLoop(null);
    const select = (name) => area.selectables.find((s) => s.name === name);
    const door = id === 'roadside' ? area.find('truck_door_front_left') : null;
    const root = door?.part.parent.parent;
    const target = select(door ? 'get_out_driver' : 'look.cash_register');
    if (door) {
      door.moveTo(1);
      for (let i = 0; i < 90; i++) game.update(1 / 72);
      const ground = root.localToWorld(new Vector3(-1.5, 0, -0.35)).setY(0);
      player.placeAt(ground, 0);
      game.update(1 / 72);
      select('sit_driver').action();
      for (let i = 0; i < 90; i++) { game.update(1 / 72); await Promise.resolve(); }
      // "Get out" is offered at an open door.
      for (let i = 0; i < 90; i++) game.update(1 / 72);
    }
    const seated = !door || area.find('truck_seats').side === -1;
    const key = door
      ? area.find('truck_door_controls').position('lock')
      : select('till.key_1').object.getWorldPosition(new Vector3());
    if (!door) Object.defineProperty(renderer.xr, 'isPresenting', { value: true, configurable: true });
    const middle = target.object.getWorldPosition(new Vector3());
    const [hand, other] = player.hands;
    const buttons = player.hands.map(() => Array.from({ length: 6 }, () => ({ pressed: false, value: 0 })));
    player.hands.forEach((hand, i) => { hand.source = { gamepad: { buttons: buttons[i] } }; });
    const aim = (hand, from, to) => {
      const camera = new PerspectiveCamera();
      camera.position.copy(from);
      camera.lookAt(to);
      hand.hold.position.copy(player.rig.worldToLocal(from.clone()));
      hand.hold.quaternion.copy(player.rig.quaternion).invert().multiply(camera.quaternion);
    };
    const frame = (seconds = 1 / 72) => {
      area.time += seconds;
      player.updatePointing();
      for (const hand of player.hands) player.updateButtons(hand);
    };
    const squeeze = (index, down) => Object.assign(buttons[index][0], { pressed: down, value: Number(down) });
    const away = new Vector3();
    // Find a clear ray to the actual target from the player's side of the control.
    for (let i = 0; i < 32; i++) {
      const angle = i * Math.PI / 16;
      const from = door
        ? root.localToWorld(new Vector3(-0.43, 1.33 + 0.04 * Math.sin(angle), -0.4 + 0.44 * Math.cos(angle)))
        : middle.clone().add(new Vector3(Math.cos(angle), 0.24, Math.sin(angle)));
      if (from.distanceTo(key) < 0.37) continue;
      if (player.selectableAt(new Raycaster(from, middle.clone().sub(from).normalize()))?.selectable !== target) continue;
      aim(hand, from, middle);
      frame();
      if (hand.label.visible) { away.copy(from); break; }
    }
    const label = seated && hand.target === target && hand.label.visible;
    let chosen = 0;
    target.action = () => { chosen++; };
    if (label) aim(other, away, middle);
    frame();
    const bothLabelled = player.hands.every((h) => h.label.visible);
    squeeze(1, true);
    frame();
    const hiddenBoth = bothLabelled && player.hands.every((h) => !h.label.visible);
    frame(0.31);
    squeeze(1, false);
    frame();
    frame(0.39);
    const waiting = !hand.label.visible;
    frame(0.02);
    const back = hand.label.visible;

    squeeze(0, true);
    frame();
    const hidden = !hand.label.visible && chosen === 0;
    frame(0.06);
    squeeze(0, false);
    frame();
    const tapped = chosen === 1;
    frame(0.41);
    squeeze(0, true);
    frame();
    frame(0.4);
    squeeze(0, false);
    frame();
    const held = chosen === 1;
    frame(0.41);

    // Move right up to the key on the press frame, with the previous target still armed.
    aim(hand, key.clone().lerp(away, 0.1), middle);
    squeeze(0, true);
    frame();
    const nearDown = hand.nearControl && !hand.label.visible;
    squeeze(0, false);
    frame();
    frame(0.41);
    const nearUp = hand.nearControl && !hand.label.visible && chosen === 1;

    aim(hand, away, middle);
    squeeze(0, true);
    frame();
    squeeze(0, false);
    frame();
    const unlabelledPress = chosen === 1;
    return { label, hiddenBoth, waiting, back, hidden, tapped, held, nearDown, nearUp, unlabelledPress };
  }, id);
  for (const [name, passed] of Object.entries(results)) check(`${id}: ${name}`, passed);
  await page.close();
}
await finish();
