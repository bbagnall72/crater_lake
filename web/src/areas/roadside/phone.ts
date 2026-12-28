import { MathUtils, Mesh, MeshBasicMaterial, SphereGeometry, Vector3, type Object3D } from 'three';
import type { Area, V3 } from '../../engine/area';
import { drawPhoneMount, MOUNTED_PHONE_AT, MOUNTED_PHONE_YAW, PHONE_MOUNT_AT } from '../../truck/phoneMount';
import type { Hinge } from '../../engine/parts';
import { OBJECTS, objectPaint } from '../../objects/sheet';
import { drawPhone, drawPhoneScreen } from '../../objects/truckParts';

/** One ring, and the silence after it. */
export const RING = 3.5;
const PAUSE = 1.4;
/** Metres at which the ringing and Dot's voice are as loud as they get. Twice as far away they are half as loud. */
const [RINGS_TO, TALKS_TO] = [2.2, 1];
/** How large the phone is for a hand that points at it, and from how far away. */
const [AIM, FAR] = [0.17, 9];
/** A finger or a palm this near to it answers it. */
const [FINGER, PALM] = [0.075, 0.1];

/** The mounted phone. `at` is where the truck is, as seen from `parent`. */
export function phoneOnDash(area: Area, [x, y, z]: V3 = [0, 0, 0], parent?: Object3D) {
  const [dx, dy, dz] = PHONE_MOUNT_AT;
  const phone = area.group([x + dx, y + dy, z + dz], 0, parent);
  phone.name = 'mounted_phone';
  const look = drawPhoneMount().join(drawPhone(), MOUNTED_PHONE_AT, [0, MOUNTED_PHONE_YAW, 0]);
  phone.add(new Mesh(look.build(), objectPaint()));
  return phone;
}

/** Rings on the dashboard until Wally answers: with a touch, or by pointing at it. It is silent while somebody speaks. */
export function addPhone(area: Area, at: V3) {
  const phone = phoneOnDash(area, at);
  const screen = new Mesh(drawPhoneScreen().build(), new MeshBasicMaterial({ map: OBJECTS }));
  screen.name = 'phone_screen';
  screen.visible = false;
  screen.position.set(...MOUNTED_PHONE_AT);
  screen.rotation.y = MathUtils.degToRad(MOUNTED_PHONE_YAW);
  phone.add(screen);
  const state = { ringing: false, litUntil: 0 };
  area.register('phone_state', state);
  area.game.dialogue.hearFrom('dot', phone, TALKS_TO);
  let next = 0;
  let hush = () => {};
  const answer = () => {
    if (!state.ringing) return;
    state.ringing = false;
    hush();
    state.litUntil = Infinity;
    screen.visible = true;
    void talkToDot(area, () => { state.litUntil = area.time + 5; });
  };
  const middle = phone.localToWorld(new Vector3(...MOUNTED_PHONE_AT));
  const palm = new Vector3();
  area.onUpdate(() => {
    screen.visible = area.time < state.litUntil || (state.ringing && Math.sin(area.time * 12) > -0.3);
    if (!state.ringing) return;
    if (area.time > next && !area.game.dialogue.busy) {
      next = area.time + RING + PAUSE;
      hush = area.sound.play('ring', phone, 1, 1, RINGS_TO);
    }
    for (const hand of area.game.player.hands) {
      const tip = hand.fingertip();
      if (!tip || !(tip.distanceTo(middle) < FINGER || hand.hold.getWorldPosition(palm).distanceTo(middle) < PALM)) continue;
      hand.pulse(0.5, 40);
      return answer();
    }
  });
  const target = new Mesh(new SphereGeometry(AIM, 10, 8), new MeshBasicMaterial({ visible: false }));
  target.position.set(...MOUNTED_PHONE_AT);
  phone.add(target);
  area.selectable({ name: 'phone', object: target, label: 'Answer the phone', range: FAR, through: true, enabled: () => state.ringing, action: answer });
}

async function talkToDot(area: Area, hangUp: () => void) {
  await area.say('phone_hello');
  const answer = await area.choose(['"I was run off the road!"', '"The truck broke down."']);
  area.progress.tell(answer === 0 ? 'tall' : 'straight', 'RUN OFF THE ROAD');
  await area.say(answer === 0 ? 'phone_tall' : 'phone_straight');
  await area.say('phone_end');
  hangUp();
  if (area.find<Hinge>('hood').value > 0.01) return;
  await area.wait(0.8);
  await area.say('hood_where');
  area.note('hood', 'Pop the hood: pull the release under the dashboard, on the driver\'s side.');
}
