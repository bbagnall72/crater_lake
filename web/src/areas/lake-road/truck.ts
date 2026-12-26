import cast from '../../cast.json';
import type { TruckScreen } from '../../objects/truckScreen';
import { MathUtils, Matrix4, Mesh, MeshBasicMaterial, MultiplyBlending, Quaternion, Vector3, type Group } from 'three';
import type { Area, V3 } from '../../engine/area';
import { Builder } from '../../engine/build';
import type { Crank, Hinge } from '../../engine/parts';
import { objectPaint } from '../../objects/sheet';
import { drawKey, drawLock } from '../../objects/truckParts';
import { pickupBed, SHEET, truckBody, type Outdoors } from '../../truck';
import type { Prop } from '../../engine/physics';
import { phoneOnDash } from '../roadside/truck';
import { dropAt } from './layout';
import { HOOD, LOCK, onSheet, PLAIN, STEERING } from '../../truckLook';

/** During the ride everything but the bed is this much larger, so that there is room for the arms. Outside it is its real size again. */
const ROOMY = 1.15;
/** Where the driver's head is during the ride, from the middle of the truck. */
const HEAD: V3 = [-0.47, 1.6, -0.17];
/** Next to the driver's door, for getting out. */
const BESIDE: V3 = [-1.95, 0, -0.35];
const DOORS = ['front_left', 'front_right', 'rear_left', 'rear_right'];
/** Metres that the head can be off before the player is put on the seat again: when somebody else puts the headset on, or stands up. */
const [TOO_HIGH, TOO_FAR] = [0.24, 0.65];

/** Whole turns of the steering wheel from full right to full left, and radians that the truck then points aside. */
const [WHEEL_TURNS, MOST] = [0.56, 0.15];
/** Metres from the middle of the road where the edge begins to push back, and where the truck gets no further. */
const [VERGE, LIMIT] = [0.95, 1.5];
const UP = new Vector3(0, 1, 0);

/** Wally's pickup from area 1, with a lever for the gas. The player sits in it and rides along until the door opens. */
export class Pickup {
  group: Group;
  gas: Hinge;
  wheel: Crank;
  key: Crank;
  /** Radians that the truck points to the left of the road. */
  heading = 0;
  /** Where the driver's head belongs. */
  private seat: Group;
  radio: Crank;
  private cab: Group;
  private doors: Hinge[];
  /** The player is in the truck and goes where it goes. */
  riding = true;
  private off = 0;
  private seating = false;
  private nudge = { side: -1, left: 0 };

  constructor(private area: Area, at: V3, place: Outdoors, onKey: () => void, onRadio: () => void) {
    this.group = area.group(at);
    this.group.rotation.order = 'YXZ';
    this.seat = area.group(HEAD, 0, this.group);
    area.mover(this.group);
    const cab = this.cab = area.group([0, 0, 0], 0, this.group);
    const hood = truckBody(area, cab, place);
    hood.position.set(...HOOD);
    cab.add(hood);
    area.surface = 'metal';
    area.block({ parent: cab, box: [1.5, 0.05, 1.15], at: [0, 1.18, -1.98] });
    area.surface = 'earth';
    pickupBed(area, this.group);
    this.doors = DOORS.map((name) => area.find<Hinge>(`truck_door_${name}`));
    this.lock(true);

    // The key, right of the wheel. Turn it clockwise; it springs back.
    const lock = new Mesh(drawLock().build(), objectPaint());
    lock.position.set(...LOCK);
    cab.add(lock);
    this.key = area.crank({ name: 'ignition_key', parent: cab, at: [LOCK[0], LOCK[1], LOCK[2] + 0.01], axis: 'z', turns: -0.25, returns: true, onOpen: onKey });
    this.key.part.add(new Mesh(drawKey().build(), objectPaint()));
    area.block({ parent: this.key.part, box: [0.022, 0.048, 0.1], at: [0, 0, 0.055] });
    phoneOnDash(area, [0, 0, 0], cab);

    const steel = place.daylight.paint({ map: SHEET, gloss: true });
    const part = () => new Builder(onSheet(PLAIN));
    // The gas lever stands on the console, right of the driver: back is off, forward is on.
    this.gas = area.hinge({ name: 'gas', parent: cab, at: [0, 0.88, -0.42], axis: 'x', degrees: -45, heavy: 0.25 });
    const stick = area.group([0, 0, 0], 0, this.gas.part);
    stick.rotation.x = (20 * Math.PI) / 180;
    stick.add(new Mesh(part().rod(0.009, 0.24, [0, 0.12, 0], { color: 0xd4d8da, gloss: 0.8 }).ball(0.03, [0, 0.255, 0], { color: 0x18191b, gloss: 0.5, sides: 14 }).rod(0.012, 0.014, [0, 0.222, 0], { color: 0xd4d8da, gloss: 0.8 }).build(), steel));
    area.block({ parent: stick, box: [0.05, 0.3, 0.05], at: [0, 0.15, 0] });
    const boot = part().lathe([[0.062, 0], [0.058, 0.012], [0.044, 0.03], [0.034, 0.045], [0.022, 0.06], [0.012, 0.075]], [0, 0.908, -0.42], { color: 0x1d1e20, sides: 14 });
    boot.box([0.15, 0.012, 0.22], [0, 0.912, -0.42], { color: 0x232426, gloss: 0.2 });
    // The handle on the inside of the driver's door.
    const handle = part().box([0.012, 0.045, 0.13], [0.045, 0.9, 0.86], { color: 0x202123 }).pipe([[0.055, 0.905, 0.81], [0.078, 0.908, 0.83], [0.08, 0.91, 0.88], [0.072, 0.91, 0.91]], 0.008, { color: 0xd4d8da, gloss: 0.8 });
    this.driver.part.add(new Mesh(handle.build(), steel));
    cab.add(new Mesh(boot.build(), steel));
    area.sign({ parent: cab, at: [0, 0.92, -0.27], width: 0.1, height: 0.05, paper: '#1d1e20', ink: '#e8e4d4', line: 0.034, centred: true }, 'GAS').rotation.x = -Math.PI / 3;

    // The steering wheel. In the middle it is at a half. Let go, it comes back by itself.
    const column = area.group(STEERING.at, 0, cab);
    column.rotation.x = MathUtils.degToRad(STEERING.tilt);
    this.wheel = area.crank({ name: 'steering_wheel', parent: column, at: [0, 0, 0], axis: 'z', turns: WHEEL_TURNS, start: 0.5, sounds: {} });
    const rim = cab.getObjectByName('steering')!;
    this.group.updateWorldMatrix(true, true);
    this.wheel.part.attach(rim);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      area.block({ parent: this.wheel.part, box: [0.045, 0.135, 0.045], at: [Math.cos(a) * 0.17, Math.sin(a) * 0.17, 0], turn: [0, 0, (a * 180) / Math.PI] });
    }
    // On a normal screen a click turns it a little, to one side and then to the other.
    this.wheel.click = () => { this.nudge = { side: -this.nudge.side, left: 1.3 }; };

    // The radio comes on by itself, and turning it off makes no difference.
    const screen = area.find<TruckScreen>('truck_screen');
    const dial = screen.parent!;
    const face = dial.getObjectByName('volume_face')!;
    let until = 0;
    const display = (value: number) => {
      until = area.time + 10;
      const volume = Math.round((1 - value) * 100);
      if (volume !== screen.volume) screen.show(volume);
    };
    let heard = false;
    this.radio = area.crank({ name: 'radio_knob', parent: dial, at: face.position.toArray(), axis: 'z', turns: 0.7, start: 0.5, sounds: {}, onTurn: display,
      onOpen: () => { if (!heard) { heard = true; onRadio(); } },
    });
    face.position.set(0, 0, 0);
    face.rotation.z = -this.radio.part.rotation.z;
    this.radio.part.add(face);
    const radio = cast.radio.name + ': ';
    area.onUpdate(() => {
      if (area.game.dialogue.subtitle.startsWith(radio)) display(this.radio.value);
      else if (screen.volume >= 0 && area.time >= until) screen.show();
    });
    area.block({ parent: this.radio.part, box: [0.052, 0.052, 0.035], at: [0, 0, 0.015] });

    // The truck keeps the light of the sky from the road under it.
    const shade = new Builder().surface(8, 10, (u, v) => [(u - 0.5) * 2.7, 0.012, (0.5 - v) * 6.4], {
      tintAt: (u, v) => 1 - 0.62 * Math.min(1, 3.4 * Math.min(u, 1 - u)) ** 1.5 * Math.min(1, 5.5 * Math.min(v, 1 - v)) ** 1.5,
    });
    const shadow = new Mesh(shade.build(), new MeshBasicMaterial({ vertexColors: true, blending: MultiplyBlending, premultipliedAlpha: true, transparent: true, depthWrite: false, fog: false }));
    shadow.renderOrder = 6;
    this.group.add(shadow);
    cab.scale.setScalar(ROOMY);
  }

  /** The cab trembles while the engine tries to start. */
  shake(time: number | null) { this.cab.rotation.z = time === null ? 0 : Math.sin(time * 60) * 0.004; }

  /** Takes a new picture for one of the two mirrors of a truck that has driven on. */
  lookBack(side: 0 | 1) {
    const glasses: Mesh[] = [];
    this.cab.traverse((part) => { if (part.userData.take) glasses.push(part as Mesh); });
    glasses[side].userData.take();
  }

  get driver() { return this.doors[0]; }

  /** The driver's door, or all of them when they are to be shut. */
  lock(locked: boolean) {
    for (const door of this.doors) {
      door.locked = locked;
      if (locked) door.moveTo(0);
    }
  }

  /**
   * Drives on for `dt` seconds. `left` is how far it is to where the truck stops, in the middle of the road. The wheel turns
   * the truck a little; the ruts, the edge of the road and an idle hand bring it back. Returns how far off the road it is, from 0 to 1.
   */
  drive(speed: number, dt: number, left: number): number {
    const { group, wheel, nudge } = this;
    if (!wheel.held) {
      nudge.left = Math.max(0, nudge.left - dt);
      const to = nudge.left ? 0.5 + nudge.side * 0.3 : 0.5;
      wheel.moveTo(wheel.value + MathUtils.clamp(to - wheel.value, -0.8 * dt, 0.8 * dt));
    }
    const { x } = group.position;
    const back = MathUtils.clamp(x * 0.09, -MOST * 0.6, MOST * 0.6);
    let wish = (wheel.value - 0.5) * 2 * MOST * 1.35 + (wheel.held || nudge.left ? 0 : back);
    wish = MathUtils.clamp(wish, -MOST, MOST);
    // Heading left is positive, and goes toward -x.
    const outward = -Math.sign(wish) === Math.sign(x);
    if (outward) wish *= MathUtils.clamp((LIMIT - Math.abs(x)) / (LIMIT - VERGE), 0, 1);
    if (Math.abs(x) > LIMIT - 0.1 && -Math.sign(this.heading) === Math.sign(x)) wish = back;
    // It starts beside the road, and drives up onto it whatever the hands do.
    if (Math.abs(x) > LIMIT + 0.1) wish = Math.sign(x) * Math.max(Math.abs(back), wish * Math.sign(x));
    wish = MathUtils.lerp(MathUtils.clamp(x * 0.16, -MOST, MOST), wish, MathUtils.smoothstep(left, 22, 60));
    const step = speed * dt;
    this.heading += (wish - this.heading) * (1 - Math.exp(-step * 0.32));
    group.updateMatrixWorld();
    const before = group.matrixWorld.clone();
    const load = this.area.physics.props.filter((prop) => !prop.held && this.area.game.things.onTruck(prop));
    const most = Math.max(LIMIT + 0.1, Math.abs(x));
    group.position.x = MathUtils.clamp(x - Math.sin(this.heading) * step, -most, most);
    group.position.z -= Math.cos(this.heading) * step;
    if (left - step < 0.05) [group.position.x, this.heading] = [0, 0];
    group.rotation.y = this.heading;
    const { z } = group.position;
    group.position.y = dropAt(z);
    group.rotation.x = Math.atan2(dropAt(z - 1.7) - dropAt(z + 1.7), 3.4); // from axle to axle
    group.updateMatrixWorld();
    this.takeAlong(load, group.matrixWorld.clone().multiply(before.invert()));
    return MathUtils.clamp((Math.abs(group.position.x) - VERGE) / (LIMIT - VERGE), 0, 1);
  }

  /** What lies in the bed rides along. What is dropped in the cab goes in the backpack, or it would lie on the road. */
  private takeAlong(load: Prop[], moved: Matrix4) {
    const { area } = this;
    const turned = new Quaternion().setFromRotationMatrix(moved);
    for (const prop of load) area.physics.moveTo(prop, prop.mesh.position.clone().applyMatrix4(moved), turned.clone().multiply(prop.mesh.quaternion));
    for (const prop of [...area.physics.props]) {
      if (!prop.held && !load.includes(prop) && prop.item && prop.taken && prop.mesh.position.distanceTo(area.game.player.feet()) < 1.5) area.game.sack.stow(prop);
    }
  }

  /** Puts the player's head where a driver has it, however tall the player is. */
  sit() {
    const { player } = this.area.game;
    player.crouched = false;
    const tall = player.head().y - player.feet().y;
    const at = this.seat.getWorldPosition(new Vector3());
    player.placeAt(at.setY(at.y - tall), MathUtils.radToDeg(this.heading));
    this.off = 0;
  }

  /** Every frame of the ride, before the truck moves. Being placed somewhere ends a ride, so it starts anew each time. */
  carry(dt: number) {
    const { player } = this.area.game;
    if (!this.riding) return;
    player.ride(this.seat);
    const away = player.head().sub(this.seat.getWorldPosition(new Vector3()));
    const out = !player.crouched && (Math.abs(away.y) > TOO_HIGH || Math.hypot(away.x, away.z) > TOO_FAR);
    this.off = out ? this.off + dt : 0;
    if (this.off > 0.8 && !this.seating) void this.fade(() => this.sit());
  }

  private async fade(then: () => void) {
    this.seating = true;
    await this.area.game.fade(then);
    this.seating = false;
  }

  /** From the seat to the road beside the truck, which is its real size again. */
  async getOut() {
    const { player } = this.area.game;
    await this.fade(() => {
      this.riding = false;
      player.ride(null);
      for (const hand of player.hands) { hand.grip?.release(); hand.grip = null; }
      this.cab.scale.setScalar(1);
      player.placeAt(this.group.position.clone().add(new Vector3(...BESIDE)), 0);
      this.driver.moveTo(0);
    });
  }

  /** The player has opened the driver's door and stands beside it. */
  get boarding() { return this.driver.value > 0.25 && this.area.game.player.feet().distanceTo(this.group.position.clone().add(new Vector3(-1.2, 0, -0.3))) < 1.7; }

  /** `meanwhile` happens while it is dark. */
  async getIn(meanwhile: () => void) {
    const { player } = this.area.game;
    await this.fade(() => {
      for (const hand of player.hands) { hand.grip?.release(); hand.grip = null; }
      this.cab.scale.setScalar(ROOMY);
      this.sit();
      this.riding = true;
      meanwhile();
      this.lock(true);
    });
  }
}
