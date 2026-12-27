// Open hands push loose things, gripping ones do not, and a horseshoe can land around its stake.
import { launch } from './lib.mjs';

const { open, finish, check } = await launch(5387);
const page = await open('?area=campground', 640, 400);
const r = await page.evaluate(() => {
  const { renderer, area, player, physics = area.physics } = game;
  renderer.setAnimationLoop(null);
  const V = player.camera.position.constructor;
  const run = (seconds, each = () => {}) => { for (let i = 0; i < seconds * 72; i++) { each(i / (seconds * 72)); game.update(1 / 72); } };
  const hand = player.hands[0];
  const pad = { buttons: Array.from({ length: 6 }, () => ({ value: 0, touched: false })), axes: [0, 0, 0, 0] };
  hand.source = { handedness: 'right', gamepad: pad };
  // Without a headset the player hides the hands.
  Object.defineProperty(hand.hold, 'visible', { get: () => !!hand.source, set() {}, configurable: true });
  const can = area.physics.props.find((p) => p.name.startsWith('store_') && !p.stuck);
  const crate = area.find('horseshoe_1').mesh.position;
  const place = new V(crate.x, 0.46, crate.z);
  const sweep = (grips, speed) => {
    physics.moveTo(can, new V(place.x, 0.6, place.z), can.homeTurn.clone());
    pad.buttons[1].value = grips ? 1 : 0;
    const from = new V(place.x - 0.5, 0.52, place.z);
    const put = (x) => { player.rig.updateMatrixWorld(true); hand.hold.position.copy(player.rig.worldToLocal(new V(x, from.y, from.z))); hand.hold.updateMatrixWorld(true); };
    player.placeAt(new V(place.x, 0, place.z + 0.9), 0);
    run(1, () => put(from.x));
    const at = can.mesh.position.clone();
    run(0.9 / speed, (part) => put(from.x + 0.9 * part));
    const moved = can.mesh.position.distanceTo(at);
    run(0.3, () => put(from.x + 0.9));
    return moved;
  };
  const out = { slapped: sweep(false, 2), pushed: sweep(false, 0.4), gripping: sweep(true, 2) };
  hand.source = null;
  // A shoe that drops over the stake stays around it, and one beside it does not count.
  const stake = area.find('stake_2').position;
  const shoes = area.find('horseshoes');
  const drop = (name, x, z) => { const shoe = area.find(name); const flat = shoe.homeTurn.clone().identity(); shoe.held = true; game.update(1 / 72); shoe.held = false; physics.moveTo(shoe, new V(stake.x + x, 0.6, stake.z + z), flat); run(2); return shoe; };
  drop('horseshoe_1', 0.3, 0);
  out.beside = shoes.ringers;
  const ringer = drop('horseshoe_2', 0, 0);
  out.ringer = shoes.ringers;
  // It hangs around the stake: pulled aside it is stopped, and pulled away from its open end it comes off.
  ringer.body.setLinvel(new V(1.5, 0, 0), true);
  run(1);
  out.aside = Math.abs(ringer.mesh.position.x - stake.x);
  physics.moveTo(ringer, new V(stake.x, 0.13, stake.z), ringer.homeTurn.clone().identity());
  ringer.body.setLinvel(new V(0, 0, -2.5), true);
  run(1);
  out.off = Math.abs(ringer.mesh.position.z - stake.z);
  return out;
});
check('hands: a slap knocks a thing away', r.slapped > 0.3, JSON.stringify(r));
check('hands: a slow hand pushes it along', r.pushed > 0.15, `${r.pushed}`);
check('hands: a gripping hand goes through it', r.gripping < 0.02, `${r.gripping}`);
check('horseshoes: only one around the stake is a ringer', r.beside === 0 && r.ringer === 1, JSON.stringify(r));
check('horseshoes: the stake holds it, and lets it out at its open end', r.aside < 0.12 && r.off > 0.2, JSON.stringify(r));
await finish();
