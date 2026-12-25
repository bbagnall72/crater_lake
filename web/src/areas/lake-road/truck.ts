import { Mesh, MeshBasicMaterial, MultiplyBlending, Vector3, type Group } from 'three';
import type { Area, V3 } from '../../engine/area';
import { Builder } from '../../engine/build';
import type { Crank, Hinge } from '../../engine/parts';
import { objectPaint } from '../../objects/sheet';
import { drawKey, drawLock } from '../../objects/truckParts';
import { pickupBed, SHEET, truckBody, type Outdoors } from '../../truck';
import { HOOD, LOCK, onSheet, PANEL_TILT, PLAIN } from '../../truckLook';

/** During the ride everything but the bed is this much larger, so that there is room for the arms. Outside it is its real size again. */
const ROOMY = 1.15;
/** Where the driver's head is during the ride, from the middle of the truck. */
const HEAD: V3 = [-0.47, 1.6, -0.17];
/** Next to the driver's door, for getting out. */
const BESIDE: V3 = [-1.95, 0, -0.35];
const DOORS = ['front_left', 'front_right', 'rear_left', 'rear_right'];
/** Metres that the head can be off before the player is put on the seat again: when somebody else puts the headset on, or stands up. */
const [TOO_HIGH, TOO_FAR] = [0.24, 0.65];

/** Wally's pickup from area 1, with a lever for the gas. The player sits in it and rides along until the door opens. */
export class Pickup {
  group: Group;
  gas: Hinge;
  radio: Crank;
  private cab: Group;
  private doors: Hinge[];
  /** The player is in the truck and goes where it goes. */
  riding = true;
  private off = 0;
  private seating = false;

  constructor(private area: Area, at: V3, place: Outdoors, onRadio: () => void) {
    this.group = area.group(at);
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

    // The key that was turned in area 1.
    const key = new Mesh(drawLock().join(drawKey(), [0, 0, 0.01], [0, 0, -65]).build(), objectPaint());
    key.position.set(...LOCK);
    cab.add(key);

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

    // The radio comes on by itself, and turning it off makes no difference.
    this.radio = area.crank({ name: 'radio_knob', parent: cab, at: [0.115, 0.975, -0.93], axis: 'z', turns: 0.5, onOpen: onRadio });
    this.radio.part.add(new Mesh(part().rod(0.02, 0.026, [0, 0, 0.013], { turn: [90, 0, 0], sides: 18, color: 0xc9cccd, gloss: 0.6 }).box([0.004, 0.014, 0.004], [0, 0.011, 0.026], { color: 0xb8322a }).build(), steel));
    area.block({ parent: this.radio.part, box: [0.045, 0.045, 0.03], at: [0, 0, 0.015] });
    area.sign({ parent: cab, at: [0, 1.0455, -0.9245], width: 0.18, height: 0.045, paper: '#e09a35', ink: '#3a2208', line: 0.034, centred: true }, '580 AM').rotation.x = (PANEL_TILT * Math.PI) / 180;

    // The truck keeps the light of the sky from the road under it.
    const shade = new Builder().surface(8, 10, (u, v) => [(u - 0.5) * 2.7, 0.012, (0.5 - v) * 6.4], {
      tintAt: (u, v) => 1 - 0.62 * Math.min(1, 3.4 * Math.min(u, 1 - u)) ** 1.5 * Math.min(1, 5.5 * Math.min(v, 1 - v)) ** 1.5,
    });
    const shadow = new Mesh(shade.build(), new MeshBasicMaterial({ vertexColors: true, blending: MultiplyBlending, premultipliedAlpha: true, transparent: true, depthWrite: false, fog: false }));
    shadow.renderOrder = 6;
    this.group.add(shadow);
    cab.scale.setScalar(ROOMY);
  }

  get driver() { return this.doors[0]; }

  /** The driver's door, or all of them when they are to be shut. */
  lock(locked: boolean) {
    for (const door of this.doors) {
      door.locked = locked;
      if (locked) door.moveTo(0);
    }
  }

  /** Puts the player's head where a driver has it, however tall the player is. */
  private sit() {
    const { player } = this.area.game;
    player.crouched = false;
    const tall = player.head().y - player.feet().y;
    const at = this.group.position.clone().add(new Vector3(...HEAD));
    player.placeAt(at.setY(HEAD[1] - tall), 0);
    this.off = 0;
  }

  /** Every frame of the ride, before the truck moves. Being placed somewhere ends a ride, so it starts anew each time. */
  carry(dt: number) {
    const { player } = this.area.game;
    if (!this.riding) return;
    player.ride(this.group);
    const away = player.head().sub(this.group.position).sub(new Vector3(...HEAD));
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

  async getIn() {
    const { player } = this.area.game;
    await this.fade(() => {
      for (const hand of player.hands) { hand.grip?.release(); hand.grip = null; }
      this.cab.scale.setScalar(ROOMY);
      this.sit();
      this.riding = true;
      this.lock(true);
    });
  }
}
