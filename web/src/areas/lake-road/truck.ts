import type { TruckScreen } from '../../truck/screen';
import { DECK } from '../../truck/console';
import { MathUtils, Matrix4, Mesh, MeshBasicMaterial, MultiplyBlending, Quaternion, Vector3, type Group } from 'three';
import type { Area, V3 } from '../../engine/area';
import { Builder } from '../../engine/build';
import type { Crank, Hinge } from '../../engine/parts';
import { objectPaint } from '../../objects/sheet';
import { drawKey, drawLock } from '../../objects/truckParts';
import { type Outdoors, pickupBed, truckBody } from '../../truck';
import { onSheet, PLAIN, SHEET } from '../../objects/truckSheet';
import type { Prop } from '../../engine/physics';
import { phoneOnDash } from '../roadside/phone';
import { dropAt, TREE } from './layout';
import { HOOD } from '../../truck/shape';
import { LOCK, STEERING } from '../../truck/cab';
import { DOOR_OPEN, DriverDoorWalk } from '../../truck/doorWalk';

/** During the ride everything but the bed is this much larger, so that there is room for the arms. Outside it is its real size again. */
const ROOMY = 1.15;
/** Where the driver's head is during the ride, from the middle of the truck. */
export const HEAD: V3 = [-0.433, 1.675, -0.61];
/** Next to the driver's door, for getting out. */
const BESIDE: V3 = [-1.95, 0, -0.35];
/** The key: off at 0, on at half a turn of the hand, and all the way round it starts the engine. Below this it is off. */
export const KEY_OFF = 0.25;
/** How far the lever goes before it gives gas. Pulled back below half of this it drops into park. */
const GIVES_GAS = 0.12;
const DOORS = ['front_left', 'front_right', 'rear_left', 'rear_right'];
/** Metres that the head can be off before the player is put on the seat again: when somebody else puts the headset on, or stands up. */
const [TOO_HIGH, TOO_FAR] = [0.24, 0.65];

/** Whole turns of the steering wheel from full right to full left, and radians that the truck then points aside. */
const [WHEEL_TURNS, MOST] = [0.56, 0.15];
/** Metres from the middle of the road where the edge begins to push back, and where the truck gets no further. */
const [VERGE, LIMIT] = [0.95, 1.5];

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
  private travelLock = true;
  /** The player is in the truck and goes where it goes. */
  riding = true;
  private off = 0;
  private seating = false;
  private doorWalk: DriverDoorWalk;
  private nudge = { side: -1, left: 0 };

  constructor(private area: Area, at: V3, place: Outdoors, onStart: () => void, onOff: () => void, onRadio: (volume: number) => void) {
    this.group = area.group(at);
    this.doorWalk = new DriverDoorWalk(area.game.player, this.group);
    this.group.rotation.order = 'YXZ';
    this.seat = area.group(HEAD, 0, this.group);
    this.seat.userData.windshield = true;
    area.mover(this.group);
    const cab = this.cab = area.group([0, 0, 0], 0, this.group);
    const hood = truckBody(area, cab, place, false, (name) => name !== 'front_left' || !this.travelLock);
    hood.position.set(...HOOD);
    cab.add(hood);
    cab.getObjectByName('gear_lever')!.visible = false; // the gas lever stands there
    area.surface = 'metal';
    area.block({ parent: cab, box: [1.5, 0.05, 1.15], at: [0, 1.18, -1.98] });
    area.surface = 'earth';
    pickupBed(area, this.group);
    this.doors = DOORS.map((name) => area.find<Hinge>(`truck_door_${name}`));
    this.lock(true);

    // The key, right of the wheel. Turn it clockwise as far as it goes; it springs back to where the engine stays on.
    const lock = new Mesh(drawLock().build(), objectPaint());
    lock.position.set(...LOCK);
    cab.add(lock);
    this.key = area.crank({ name: 'ignition_key', parent: cab, at: [LOCK[0], LOCK[1], LOCK[2] + 0.01], axis: 'z', turns: -0.25, stops: [0, 0.5], onOpen: onStart, onTurn: (value) => { if (value < KEY_OFF) onOff(); } });
    this.key.part.add(new Mesh(drawKey().build(), objectPaint()));
    area.block({ parent: this.key.part, box: [0.022, 0.048, 0.09], at: [0, 0, 0.042] });
    phoneOnDash(area, [0, 0, 0], cab);

    const steel = place.daylight.paint({ map: SHEET, gloss: true });
    const part = () => new Builder(onSheet(PLAIN));
    // The gas lever stands on the console, right of the driver: back is off, forward is on.
    this.gas = area.hinge({ name: 'gas', parent: cab, at: [-0.049, DECK - 0.02, -0.42], axis: 'x', degrees: -45, heavy: 0.25 });
    const stick = area.group([0, 0, 0], 0, this.gas.part);
    stick.rotation.x = (20 * Math.PI) / 180;
    stick.add(new Mesh(part().rod(0.009, 0.24, [0, 0.12, 0], { color: 0xd4d8da, gloss: 0.8 }).ball(0.03, [0, 0.255, 0], { color: 0x18191b, gloss: 0.5, sides: 14 }).rod(0.012, 0.014, [0, 0.222, 0], { color: 0xd4d8da, gloss: 0.8 }).build(), steel));
    area.block({ parent: stick, box: [0.05, 0.3, 0.05], at: [0, 0.15, 0] });
    const boot = part().lathe([[0.041, 0], [0.038, 0.009], [0.031, 0.012], [0.033, 0.019], [0.025, 0.023], [0.027, 0.03], [0.021, 0.035], [0.019, 0.045]], [-0.049, DECK + 0.008, -0.42], { color: 0x1d1e20, sides: 14 });
    boot.lathe([[0.043, 0], [0.047, 0.004], [0.044, 0.009], [0.04, 0.009]], [-0.049, DECK + 0.004, -0.42], { color: 0x424446, gloss: 0.42, sides: 14 });
    cab.add(new Mesh(boot.build(), steel));
    area.sign({ parent: cab, at: [0, DECK + 0.065, -0.27], width: 0.1, height: 0.06, paper: '#1d1e20', ink: '#e8e4d4', line: 0.024, centred: true }, '▲ GAS\n▼ PARK').rotation.x = -Math.PI / 3;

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

    // Clockwise raises the volume. A desktop click turns the knob to the next stop.
    const screen = area.find<TruckScreen>('truck_screen');
    const dial = screen.parent!;
    const face = dial.getObjectByName('volume_face')!;
    this.radio = area.crank({ name: 'radio_knob', parent: dial, at: face.position.toArray(), axis: 'z', turns: -0.7, start: 0.5, sounds: {}, onTurn: onRadio });
    this.radio.click = () => {
      const next = this.radio.value;
      this.radio.moveTo(next >= 0.99 ? 0.5 : next >= 0.49 ? 0 : 1);
    };
    face.position.set(0, 0, 0);
    face.rotation.z = -this.radio.part.rotation.z;
    this.radio.part.add(face);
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

  /** From 0 to 1: what the lever asks of the engine. */
  get power() { return Math.max(0, this.gas.value - GIVES_GAS) / (1 - GIVES_GAS); }

  /** The lever is all the way back. */
  parked = true;
  private pulled = false;

  /** Near its end the lever falls into park with a clunk. */
  private park() {
    const { gas } = this;
    if (this.pulled && !gas.held && gas.value < GIVES_GAS / 2) gas.moveTo(0);
    this.pulled = gas.held;
    const parked = gas.value < (this.parked ? GIVES_GAS / 2 : 0.01);
    if (parked !== this.parked) this.area.sound.play('latch', gas.part, parked ? 0.7 : 0.95, 0.6);
    this.parked = parked;
  }

  /** The cab trembles while the engine tries to start. */
  shake(time: number | null) { this.cab.rotation.z = time === null ? 0 : Math.sin(time * 60) * 0.004; }

  get driver() { return this.doors[0]; }

  stepThroughDoor(dt: number, mayCross: boolean) {
    const open = mayCross && !this.seating && this.driver.value > DOOR_OPEN;
    return this.doorWalk.update(dt, open ? (this.riding ? -1 : this.doorWalk.beside() ? 1 : 0) : 0);
  }

  /** The road can require the driver's door to stay shut until the truck reaches a place to get out. */
  setTravelLock(locked: boolean) {
    if (this.travelLock !== locked) this.driver.locked = locked;
    this.travelLock = locked;
  }

  /** Lock or unlock all doors while boarding or getting out. */
  lock(locked: boolean) {
    this.travelLock = locked;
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
    // Keep both wheel tracks on the remaining road through the washout.
    const clear = MathUtils.smoothstep(Math.abs(group.position.z - TREE), 5, 14);
    if (clear < 1) group.position.x = Math.min(group.position.x, 0.05 + clear * LIMIT);
    group.position.z -= Math.cos(this.heading) * step;
    if (left - step < 0.05) [group.position.x, this.heading] = [0, 0];
    group.rotation.y = this.heading;
    const { z } = group.position;
    group.position.y = dropAt(z);
    group.rotation.x = Math.atan2(dropAt(z - 1.7) - dropAt(z + 1.7), 3.4); // from axle to axle
    group.updateMatrixWorld();
    this.area.game.player.followVehicle();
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
  sit = () => {
    const { player } = this.area.game;
    player.placeHead(this.seat.getWorldPosition(new Vector3()), MathUtils.radToDeg(this.heading));
    player.ride(this.seat, this.sit);
    this.off = 0;
  };

  /** Puts the player back on the seat after they stand up or move too far away. */
  carry(dt: number) {
    this.park();
    const { player } = this.area.game;
    if (!this.riding) return;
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
      player.placeAt(this.group.localToWorld(new Vector3(...BESIDE)), MathUtils.radToDeg(this.heading));
    });
  }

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
