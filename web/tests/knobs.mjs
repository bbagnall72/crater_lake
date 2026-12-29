import { launch } from './lib.mjs';

const { open, finish, check } = await launch(5394);
const washroom = [0.9 * 96 / 104, 2.02 * (1 - 115 / 216), 0.074];
const heights = [
  ['office_door', [0.885, 1, 0.032]],
  ['office_back_door', [0.765 * 96 / 104, (0.45 + 11 * 0.18 - 0.35 - 0.05) * (1 - 115 / 216), 0.078]],
  ...['red', 'white', 'yellow', 'grey', 'blue', 'purple', 'orange', 'green'].map((color) => [
    `cottage_${color}_door`, [0.88 * 96 / 104, 1.98 * (1 - 115 / 216), 0.067],
  ]),
  ['washroom_women', washroom], ['washroom_men', washroom],
  ...['women_1', 'women_2', 'men'].map((room) => [`washroom_stall_${room}`, [0.708, 0.8, 0.029]]),
];
for (const [id, doors] of [['roadside', [['house_door', [-0.8, 1, 0.045]]]], ['campground', heights]]) {
  const page = await open(`?area=${id}`, 800, 520);
  await page.addStyleTag({ content: '#start, #hint { display: none !important }' });
  for (const [name, knob] of doors) {
    for (const side of [-1, 1]) {
      const error = await page.evaluate(async ({ name, knob, side }) => {
        const { Vector3, PerspectiveCamera } = await import('/@id/three');
        const { renderer, area, player } = game;
        renderer.setAnimationLoop(null);
        const hinge = area.find(name);
        const hand = player.hands[0];
        const pad = { buttons: Array.from({ length: 6 }, () => ({ value: 0, touched: false, pressed: false })), axes: [0, 0, 0, 0] };
        hand.wear('right');
        hand.source = { handedness: 'right', gamepad: pad };
        Object.defineProperty(hand.hold, 'visible', { get: () => !!hand.source, set() {}, configurable: true });
        const at = hinge.part.localToWorld(new Vector3(knob[0], knob[1], knob[2] * side));
        const camera = new PerspectiveCamera(53, 800 / 520, 0.025, 100);
        camera.position.copy(hinge.part.localToWorld(new Vector3(knob[0] - 0.18, knob[1] + 0.47, side * 0.68)));
        camera.lookAt(at);
        player.placeAt(camera.position.clone().setY(0), 0);
        const put = () => {
          hand.hold.position.copy(player.rig.worldToLocal(hinge.part.localToWorld(new Vector3(knob[0] + 0.014, knob[1] + 0.014, (knob[2] + 0.017) * side))));
          hand.hold.quaternion.copy(player.rig.getWorldQuaternion(hand.hold.quaternion.clone()).invert())
            .multiply(hinge.part.getWorldQuaternion(hand.hold.quaternion.clone()))
            .multiply(hand.hold.quaternion.clone().setFromAxisAngle(new Vector3(0, 1, 0), side < 0 ? Math.PI : 0));
          hand.hold.updateMatrixWorld(true);
          player.updateButtons(hand);
          player.drawHands(1 / 72);
        };
        for (let i = 0; i < 12; i++) put();
        pad.buttons[1].value = 1;
        pad.buttons[1].pressed = true;
        for (let i = 0; i < 32; i++) put();
        const error = hand.grip?.on === hinge.part && hand.look && hand.grip.fist
          ? hand.look.getWorldPosition(new Vector3()).distanceTo(at) : -1;
        renderer.render(area.scene, camera);
        pad.buttons[1].value = 0;
        pad.buttons[1].pressed = false;
        player.updateButtons(hand);
        return error;
      }, { name, knob, side });
      check(`${name} grip on side ${side}`, error >= 0 && error <= 0.01, error.toFixed(4));
      await page.screenshot({ path: `tests/out/knob-${name}-${side > 0 ? 'front' : 'back'}.png` });
    }
  }
  await page.close();
}
await finish();
