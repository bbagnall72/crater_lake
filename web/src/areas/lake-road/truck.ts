import RAPIER from '@dimforge/rapier3d-compat';
import { AUTO_CONTROL, type TruckScreen } from '../../truck/screen';
import { DECK } from '../../truck/console';
import { MathUtils, Matrix4, Mesh, MeshBasicMaterial, MultiplyBlending, PlaneGeometry, Quaternion, Vector3, type Group, type Object3D } from 'three';
import type { Area, V3 } from '../../engine/area';
import { Builder } from '../../engine/build';
import type { Button, Crank, Hinge, Latch } from '../../engine/parts';
import { objectPaint } from '../../objects/sheet';
import { drawKey, drawLock } from '../../objects/truckParts';
import { type Outdoors, pickupBed, truckBody } from '../../truck';
import { onSheet, PLAIN, SHEET } from '../../objects/truckSheet';
import type { Prop } from '../../engine/physics';
import { phoneOnDash } from '../roadside/phone';
import { dropAt, FOREST, groundAt, TREE } from './layout';
import { FORK_Z, roadPoint, shorePosition } from './shoreRoute';
import { FRONT_WHEEL, HOOD, REAR_WHEEL } from '../../truck/shape';
import { LOCK, STEERING } from '../../truck/cab';
import { FRONT_SIDES, frontDoor, frontDoorAccess, groundBeside, type FrontSide } from '../../truck/doorWalk';
import { angle, CAB_SCALE as ROOMY, Driving, REVERSE_SPEED, TOP_SPEED, TURN_RADIUS, WHEELBASE, type FitsRoad, type Manoeuvre, type Pose } from '../../truck/driving';
import { addCabinContents } from '../../truck/cabinStorage';
import { CABIN_CONTENTS } from '../../objects/cabinContents';
import { DriveLever, FORWARD_DETENT, REVERSE_DETENT } from '../../truck/driveLever';
import { RoadWheels } from '../../truck/roadWheels';
import { returnToRoad } from '../../truck/returnToRoad';
import { RoadDust } from '../../truck/roadDust';
import { CabLight } from '../../truck/cabLight';
import { addHeadlights } from './headlights';

/** Where the driver's head is during the ride, from the middle of the truck. */
export const HEAD: V3 = [-0.433, 1.675, -0.61];
/** The key: off at 0, on at half a turn of the hand, and all the way round it starts the engine. Below this it is off. */
export const KEY_OFF = 0.25;
/** Metres that the head can be off before the player is put on the seat again: when somebody else puts the headset on, or stands up. */
const [TOO_HIGH, TOO_FAR] = [0.24, 0.65];

/** Whole turns of the steering wheel from full right to full left, and radians that the truck then points aside. */
const [WHEEL_TURNS, MOST] = [0.56, 0.15];
/** Metres from the middle of the road where the edge begins to push back, and where the truck gets no further. */
const [VERGE, LIMIT] = [0.95, 1.5];

/** Wally's pickup from area 1, with a lever for the gas. The player sits in it and rides along until the door opens. */
export class Pickup {
  group: Group;
  readonly headlights: ReturnType<typeof addHeadlights>;
  gas: DriveLever;
  wheel: Crank;
  key: Crank;
  /** Radians that the truck points to the left of the road. */
  heading = 0;
  /** Where the driver's head belongs. */
  private seat: Group;
  radio: Crank;
  private cab: Group;
  private doors: Hinge[];
  private travelLock = false;
  private latches: Latch[];
  /** The player is in the truck and goes where it goes. */
  riding = true;
  private off = 0;
  readonly cabLight: CabLight;
  onExit?: () => void;
  private nudge = { side: -1, left: 0 };
  private wheelTouched = false;
  private autoButton: Button;
  private screen: TruckScreen;
  private wheels: RoadWheels;
  private dust: RoadDust;
  private dustWait = 0;
  readonly motion: Driving;
  auto = true;
  private seeking = false;
  private clearingReverse = false;
  private route: Manoeuvre[] = [];
  private finding: ReturnType<typeof returnToRoad> | null = null;
  private dustAt = new Vector3();
  private chassis = { sink: 0, pitch: 0, roll: 0, heave: 0 };


  constructor(private area: Area, at: V3, place: Outdoors, onStart: () => void, onOff: () => void, onRadio: (volume: number) => void, private fits: FitsRoad) {
    this.group = area.group(at);
    this.motion = new Driving({ x: at[0], z: at[2], heading: 0 }, fits);
    this.dust = new RoadDust(area);
    this.group.rotation.order = 'YXZ';
    this.seat = area.group(HEAD, 0, this.group);
    this.seat.userData.windshield = true;
    area.mover(this.group);
    const cab = this.cab = area.group([0, 0, 0], 0, this.group);
    this.cabLight = new CabLight(cab);
    this.headlights = addHeadlights(area, this.group, cab);
    const hood = truckBody(area, cab, place, false, (name) => !name.startsWith('front') || !this.travelLock, true, false);
    hood.position.set(...HOOD);
    cab.add(hood);
    cab.getObjectByName('gear_lever')!.visible = false; // the gas lever stands there
    area.surface = 'metal';
    area.block({ parent: cab, box: [1.5, 0.05, 1.15], at: [0, 1.18, -1.98] });
    area.surface = 'earth';
    pickupBed(area, this.group);
    this.doors = FRONT_SIDES.map((side) => area.find<Hinge>(`truck_door_${frontDoor(side)}`));
    this.latches = FRONT_SIDES.map((side) => area.find<Latch>(`inner_handle_${frontDoor(side)}`));
    frontDoorAccess(area, this.group, () => this.travelLock ? 'busy' : this.riding ? 'inside' : 'outside',
      (side, entering) => { if (entering) void this.getIn(); else void this.getOut(side); });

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
    cab.add(this.wheels = new RoadWheels(steel));
    area.rooms.onDraw(this.wheels, () => {
      // The floor and the closed doors hide the wheels from inside the cab.
      if (area.rooms.lookingThroughPortals && this.doors.every((door) => door.value === 0)) area.rooms.suppress(this.wheels);
    });
    // The lever has a central stop, a forward throw and one reverse gear.
    this.gas = new DriveLever(area, { name: 'gas', parent: cab, at: [-0.049, DECK - 0.02, -0.42], axis: 'x', degrees: -45, heavy: 0.25 });
    const stick = area.group([0, 0, 0], 0, this.gas.part);
    stick.rotation.x = (20 * Math.PI) / 180;
    stick.add(new Mesh(part().rod(0.009, 0.24, [0, 0.12, 0], { color: 0xd4d8da, gloss: 0.8 }).ball(0.03, [0, 0.255, 0], { color: 0x18191b, gloss: 0.5, sides: 14 }).rod(0.012, 0.014, [0, 0.222, 0], { color: 0xd4d8da, gloss: 0.8 }).build(), steel));
    area.block({ parent: stick, box: [0.05, 0.3, 0.05], at: [0, 0.15, 0] });
    const boot = part().lathe([[0.041, 0], [0.038, 0.009], [0.031, 0.012], [0.033, 0.019], [0.025, 0.023], [0.027, 0.03], [0.021, 0.035], [0.019, 0.045]], [-0.049, DECK + 0.008, -0.42], { color: 0x1d1e20, sides: 14 });
    boot.lathe([[0.043, 0], [0.047, 0.004], [0.044, 0.009], [0.04, 0.009]], [-0.049, DECK + 0.004, -0.42], { color: 0x424446, gloss: 0.42, sides: 14 });
    cab.add(new Mesh(boot.build(), steel));
    const legend = area.sign({ parent: cab, at: [0.049, DECK + 0.006, -0.46], width: 0.087, height: 0.109, paper: '#26282b', ink: '#eceef3', line: 0.022, centred: true }, '▲ DRIVE\n• STOP\n▼ REVERSE');
    legend.rotation.x = -Math.PI / 2;
    area.selectable({ name: 'truck_reverse', object: legend, label: 'Reverse', action: () => this.gas.reverse(), enabled: () => this.riding && !this.gas.locked });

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
    const grabWheel = this.wheel.grab.bind(this.wheel);
    this.wheel.grab = (hand) => {
      const grip = grabWheel(hand);
      if (grip.on) this.wheelTouched = true;
      return grip;
    };
    // An isolated desktop click still nudges. A second click before it settles takes the wheel.
    this.wheel.click = () => {
      if (this.auto && !this.nudge.left) {
        this.nudge = { side: -this.nudge.side, left: 1.3 };
        return;
      }
      if (this.auto) {
        this.setAuto(false);
        this.wheel.moveTo(this.nudge.side > 0 ? 1 : 0);
      } else this.wheel.moveTo(this.wheel.value > 0.67 ? 0 : this.wheel.value < 0.33 ? 0.5 : 1);
    };

    // Clockwise raises the volume. A desktop click turns the knob to the next stop.
    const screen = this.screen = area.find<TruckScreen>('truck_screen');
    screen.setAuto(true);
    this.autoButton = area.button({
      name: 'truck_auto', parent: screen, at: [...AUTO_CONTROL.at], size: [...AUTO_CONTROL.size],
      on: true, fingerOnly: true, travel: 0.002, onChange: (on) => this.setAuto(on),
    });
    const autoTarget = new Mesh(new PlaneGeometry(...AUTO_CONTROL.size), new MeshBasicMaterial({ visible: false }));
    this.autoButton.cap.add(autoTarget);
    this.autoButton.meshes.push(autoTarget);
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
    addCabinContents(area, cab);
  }

  /** From 0 to 1: what the lever asks of the engine. */
  get power() { return Math.max(0, this.gas.value - FORWARD_DETENT) / (1 - FORWARD_DETENT); }

  get reversing() { return this.gas.value < REVERSE_DETENT; }

  /** The lever is at its central detent. */
  parked = true;

  /** Near its end the lever falls into park with a clunk. */
  private park() {
    const { gas } = this;
    const parked = Math.abs(gas.value) < (this.parked ? 0.06 : 0.02);
    if (parked !== this.parked) this.area.sound.play('latch', gas.part, parked ? 0.7 : 0.95, 0.6);
    this.parked = parked;
  }

  /** The cab trembles while the engine tries to start. */
  shake(time: number | null) { this.cab.rotation.z = time === null ? 0 : Math.sin(time * 60) * 0.004; }

  get driver() { return this.doors[0]; }

  get doorInterlock() {
    return !this.riding
      || this.doors.some((door) => door.held || door.value > 0 || door.opening)
      || this.latches.some((latch) => latch.held || latch.value > 0 || latch.opening);
  }

  /** Both front doors stay shut while the wheels are moving. */
  setTravelLock(locked: boolean) {
    if (this.travelLock === locked) return;
    this.travelLock = locked;
    for (const door of this.doors) door.locked = locked;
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
    const { x: worldX, z } = group.position;
    const lane = shorePosition(worldX, z, false);
    const curved = lane && lane.at >= -0.02 ? lane : undefined;
    const x = curved?.side ?? worldX;
    const localHeading = angle(this.heading - (curved?.heading ?? 0));
    const back = MathUtils.clamp(x * 0.09, -MOST * 0.6, MOST * 0.6);
    let wish = (wheel.value - 0.5) * 2 * MOST * 1.35 + (wheel.held || nudge.left ? 0 : back);
    wish = MathUtils.clamp(wish, -MOST, MOST);
    // Heading left is positive, and goes toward -x.
    const outward = -Math.sign(wish) === Math.sign(x);
    if (outward) wish *= MathUtils.clamp((LIMIT - Math.abs(x)) / (LIMIT - VERGE), 0, 1);
    if (Math.abs(x) > LIMIT - 0.1 && -Math.sign(localHeading) === Math.sign(x)) wish = back;
    // It starts beside the road, and drives up onto it whatever the hands do.
    if (Math.abs(x) > LIMIT + 0.1) wish = Math.sign(x) * Math.max(Math.abs(back), wish * Math.sign(x));
    wish = MathUtils.lerp(MathUtils.clamp(x * 0.16, -MOST, MOST), wish, MathUtils.smoothstep(left, 22, 60));
    const step = speed * dt;
    const heading = localHeading + (wish - localHeading) * (1 - Math.exp(-step * 0.32));
    const most = Math.max(LIMIT + 0.1, Math.abs(x));
    let nextX = MathUtils.clamp(x - Math.sin(heading) * step, -most, most);
    // Keep both wheel tracks on the remaining road through the washout.
    const clear = MathUtils.smoothstep(Math.abs(z - TREE), 7, 17);
    if (clear < 1 && z - left < TREE) {
      const safe = -0.48 + clear * (LIMIT + 0.48);
      nextX = Math.max(x - step * 0.13, Math.min(nextX, safe));
    }
    const atEnd = step && left - step < 0.05;
    const arriveHeading = atEnd ? 0 : heading;
    const next = { x: atEnd ? 0 : nextX, z: z - Math.cos(heading) * step, heading: arriveHeading };
    if (curved) {
      const at = curved.at + (atEnd ? left : Math.cos(heading) * step);
      const aim = roadPoint(at, next.x);
      Object.assign(next, { x: aim.x, z: aim.z, heading: aim.heading + arriveHeading });
    } else if (next.z < FORK_Z) {
      const aim = roadPoint(FORK_Z - next.z, next.x);
      Object.assign(next, { x: aim.x, z: aim.z, heading: aim.heading + arriveHeading });
    }
    this.syncMotion();
    const before = this.motion.distance;
    const turn = (next.heading - this.heading) / Math.max(step, 0.01);
    this.motion.steer = MathUtils.lerp(this.motion.steer, MathUtils.clamp(turn * TURN_RADIUS, -0.45, 0.45), 1 - Math.exp(-9 * dt));
    if (step && this.motion.follow(next, step)) this.motion.speed = speed;
    this.place(this.motion.pose, dt, this.motion.distance - before);
    return MathUtils.clamp((Math.abs(shorePosition(group.position.x, group.position.z)?.side ?? group.position.x) - VERGE) / (LIMIT - VERGE), 0, 1);
  }

  get laneFollowing() { return this.auto && !this.seeking; }

  setAuto(on: boolean) {
    this.autoButton.on = on;
    if (on === this.auto) return;
    this.auto = on;
    this.screen.setAuto(on);
    this.area.sound.play('chime_low_2', this.screen, on ? 1 : 0.79, 0.22, 2);
    this.wheelTouched = false;
    this.route = [];
    this.finding = null;
    this.seeking = on;
    this.clearingReverse = on && this.reversing;
    if (this.clearingReverse) this.gas.moveTo(0);
  }

  checkTakeover() {
    if (!this.reversing || this.gas.held) this.clearingReverse = false;
    const turned = this.wheelTouched && Math.abs(this.wheel.value - 0.5) * WHEEL_TURNS * 360 > 40;
    if (this.auto && ((this.reversing && !this.clearingReverse) || turned)) this.setAuto(false);
    if (!this.wheel.held) this.wheelTouched = false;
  }

  haltDrive() { this.motion.speed = 0; }

  private syncMotion() {
    const { x, z } = this.group.position;
    this.motion.sync({ x, z, heading: this.heading });
  }

  manual(dt: number, engine: boolean, speedLimit: number) {
    this.syncMotion();
    const { motion } = this;
    const before = motion.distance;
    let wish = this.reversing ? -REVERSE_SPEED : this.power * TOP_SPEED;
    let steer = (this.wheel.value - 0.5) * 2;
    let limit = Infinity;
    let exact = false;
    if (!this.wheel.held && !this.auto && this.area.game.player.renderer.xr.isPresenting) this.wheel.moveTo(0.5);
    if (this.auto) {
      wish = 0;
      steer = 0;
      if (motion.jammed && engine && this.power > 0) wish = -motion.jammed * REVERSE_SPEED;
      else if (!this.route.length && motion.speed === 0 && engine && this.power > 0) {
        if (!this.finding) {
          const { x, z } = motion.pose;
          const lane = shorePosition(x, z, false);
          this.finding = returnToRoad(motion.pose, this.fits, lane && lane.at >= 0 ? lane : undefined, lane && lane.at >= 0 ? (pose) => {
            const now = shorePosition(pose.x, pose.z, false);
            return !!now && Math.abs(now.side) < 0.55 && Math.abs(angle(pose.heading - now.heading)) < 0.16;
          } : undefined);
        }
        const result = this.finding.next();
        if (result.done) {
          this.finding = null;
          const route = result.value;
          if (route?.length) this.route = route;
          else if (route) this.seeking = false;
          else this.setAuto(false);
        }
      }
      const next = this.route[0];
      if (next && !motion.jammed) {
        wish = Math.sign(next.metres) * Math.min(1.85, this.power * TOP_SPEED);
        steer = next.steer;
        limit = Math.abs(next.metres);
        if (Math.sign(this.route[1]?.metres) !== Math.sign(next.metres)) {
          wish = Math.sign(wish) * Math.min(Math.abs(wish), Math.max(0.12, Math.sqrt(6 * limit)));
        }
        exact = true;
      }
    }
    if (!engine) wish = 0;
    if (wish > 0) wish = Math.min(wish, speedLimit);
    if (motion.speed > speedLimit) motion.speed = speedLimit;
    motion.step(dt, wish, steer, limit, exact);
    const moved = motion.distance - before;
    if (exact) {
      const next = this.route[0];
      next.metres -= moved;
      if (motion.jammed) this.route = [];
      else if (Math.abs(next.metres) < 1e-5) {
        this.route.shift();
        if (!this.route.length || Math.sign(this.route[0].metres) !== Math.sign(moved)) motion.speed = 0;
        if (!this.route.length) this.seeking = false;
      }
    }
    this.place(motion.pose, dt, moved);
    const lane = shorePosition(motion.pose.x, motion.pose.z);
    return MathUtils.clamp((Math.abs(lane?.side ?? motion.pose.x) - VERGE) / (LIMIT - VERGE), 0, 1);
  }

  private place(pose: Pose, dt: number, moved: number) {
    const { group, motion, chassis } = this;
    group.updateMatrixWorld();
    this.stow();
    const { x, z, heading } = pose;
    const c = Math.cos(heading), s = Math.sin(heading);
    const ground = (side: number, along: number) => groundAt(x + side * c + along * s, z - side * s + along * c);
    const front = FRONT_WHEEL * ROOMY, rear = REAR_WHEEL * ROOMY, track = 0.79 * ROOMY;
    const fl = ground(-track, front), fr = ground(track, front), rl = ground(-track, rear), rr = ground(track, rear);
    const pitch = Math.atan2((fl + fr - rl - rr) * 0.5, WHEELBASE);
    const roll = Math.atan2((fr + rr - fl - rl) * 0.5, 2 * track);
    const spring = 1 - Math.exp(-dt * 7);
    chassis.sink += ((motion.jammed ? 0.083 : 0) - chassis.sink) * spring;
    chassis.pitch += (pitch - motion.jammed * chassis.sink * 0.53 - chassis.pitch) * spring;
    chassis.roll += (MathUtils.clamp(roll, -0.09, 0.09) - chassis.roll) * spring;
    const lane = shorePosition(x, z);
    const rough = Math.min(1, Math.abs(lane?.side ?? x) / (z > FOREST ? 5 : 3)) ** 2;
    const heave = Math.sin(motion.distance * 5.4) * rough * Math.min(0.013, Math.abs(motion.speed) * 0.002);
    chassis.heave += (heave - chassis.heave) * spring;
    this.heading = heading;
    const high = (fl + fr + rl + rr) * 0.25 + 0.016;
    group.position.set(x, (lane && z < FORK_Z ? high : Math.max(dropAt(z) - 0.03, high)) + chassis.heave - chassis.sink, z);
    group.rotation.set(chassis.pitch, heading, chassis.roll);
    const wheelMetres = (moved + (motion.slip ? motion.jammed * 6 * dt : 0)) / ROOMY;
    this.wheels.update(wheelMetres, Math.atan(WHEELBASE * motion.steer / TURN_RADIUS));
    group.updateMatrixWorld();
    this.area.game.player.followVehicle();
    this.carryStowed();
    this.rolledAt = this.area.time;
    this.dustWait = Math.max(0, this.dustWait - dt);
    if (motion.slip && !this.dustWait) {
      this.dustWait = 0.09;
      const along = motion.jammed > 0 ? front : rear;
      for (const side of [-track, track]) {
        this.dustAt.set(x + side * c + along * s, ground(side, along) + 0.045, z - side * s + along * c);
        this.dust.puff(this.dustAt, s * motion.jammed, c * motion.jammed);
      }
    }
  }

  /**
   * What lies in the bed or the cab, by its place in there. On the move nothing can push it and small errors cannot add up,
   * so it never wanders through the dashboard or a lid.
   */
  private readonly stowed = new Map<Prop, { inside: Object3D; at: Vector3; turn: Quaternion }>();
  private rolledAt = -Infinity;

  /** Puts back what an earlier drive has pushed into the dashboard or out of its compartment. */
  private tidy() {
    const { physics, game } = this.area;
    for (const prop of physics.props) {
      if (prop.held || !prop.body.isEnabled() || game.things.containerOf(prop) !== this.cab) continue;
      const own = CABIN_CONTENTS.find(({ name }) => name === prop.tag);
      const at = this.cab.worldToLocal(prop.mesh.position.clone());
      if (own && prop.stuck) physics.moveTo(prop, this.cab.localToWorld(new Vector3(...own.at)));
      else if (!prop.stuck && at.z < -0.72) physics.moveTo(prop, this.cab.localToWorld(at.set(0.4, 1, -0.15)));
    }
  }
  private tidied = false;

  private stow() {
    const { physics, game } = this.area;
    for (const prop of physics.props) {
      if (prop.held || this.stowed.has(prop) || !prop.body.isEnabled()) continue;
      const inside = game.things.containerOf(prop);
      if (!inside) continue;
      const turn = inside.getWorldQuaternion(new Quaternion()).invert().multiply(prop.mesh.quaternion);
      this.stowed.set(prop, { inside, at: inside.worldToLocal(prop.mesh.position.clone()), turn });
      if (!prop.stuck) prop.body.setBodyType(RAPIER.RigidBodyType.Fixed, true);
    }
  }

  private carryStowed() {
    this.dropGrabbed();
    for (const [prop, { inside, at, turn }] of this.stowed) {
      this.area.physics.moveTo(prop, inside.localToWorld(at.clone()), inside.getWorldQuaternion(new Quaternion()).multiply(turn));
    }
  }

  /** Lets go of what a hand has taken, or of everything once the truck has stood still for a moment. */
  private dropGrabbed(all = false) {
    for (const prop of this.stowed.keys()) {
      const gone = !this.area.physics.props.includes(prop);
      if (!all && !prop.held && !gone) continue;
      if (!prop.stuck && !gone) prop.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
      this.stowed.delete(prop);
    }
  }

  /** Loose cargo keeps its place when the cab changes its size. */
  private takeAlong(load: Prop[], moved: Matrix4) {
    const { area } = this;
    const turned = new Quaternion().setFromRotationMatrix(new Matrix4().extractRotation(moved));
    for (const prop of load) area.physics.moveTo(prop, prop.mesh.position.clone().applyMatrix4(moved), turned.clone().multiply(prop.mesh.quaternion));
  }

  private resizeCab(scale: number) {
    this.dropGrabbed(true);
    const { area, cab } = this;
    cab.updateWorldMatrix(true, false);
    const before = cab.matrixWorld.clone().invert();
    const load = area.physics.props.filter((prop) => !prop.held && prop.body.isEnabled() && area.game.things.containerOf(prop) === cab);
    cab.scale.setScalar(scale);
    cab.updateWorldMatrix(true, true);
    this.takeAlong(load, cab.matrixWorld.clone().multiply(before));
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
    if (!this.tidied) this.tidy();
    this.tidied = true;
    this.dropGrabbed(this.area.time - this.rolledAt > 0.3);
    const { player } = this.area.game;
    if (!this.riding) return;
    const away = player.head().sub(this.seat.getWorldPosition(new Vector3()));
    const out = !player.crouched && (Math.abs(away.y) > TOO_HIGH || Math.hypot(away.x, away.z) > TOO_FAR);
    this.off = out ? this.off + dt : 0;
    if (this.off > 0.8 && !this.doorInterlock) this.sit();
  }

  /** From the seat to the road beside the truck, which is its real size again. */
  private async getOut(side: FrontSide) {
    const { player } = this.area.game;
    const ground = groundBeside(this.area, this.group, side, 1.95, -0.35);
    if (!ground) return;
    const exit = () => {
      this.riding = false;
      player.ride(null);
      for (const hand of player.hands) { hand.grip?.release(); hand.grip = null; }
      player.placeAt(ground, MathUtils.radToDeg(this.heading));
      this.resizeCab(1);
      this.onExit?.();
    };
    exit();
  }

  private async getIn() {
    const { player } = this.area.game;
    for (const hand of player.hands) { hand.grip?.release(); hand.grip = null; }
    this.resizeCab(ROOMY);
    this.sit();
    this.riding = true;
    for (const door of this.doors) door.moveTo(0);
  }
}
