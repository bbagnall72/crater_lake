import RAPIER, { type Collider, type ColliderDesc, type ImpulseJoint, type RigidBody } from '@dimforge/rapier3d-compat';
import type { Handle } from './hands';
import type { Recorder } from '../recorder/recorder';
import type { Made } from './progress';
import { Matrix4, Quaternion, Vector3, type Object3D } from 'three';

/** One physics step per frame at the headset's 72 frames a second. Slower frames are split into several steps. */
const STEPS_PER_SECOND = 72;
/** A held object chases the hand no faster than this, so a tracking glitch cannot fire it across the room. */
const MAX_CARRY_SPEED = 12;
const MAX_CARRY_SPIN = 30;
const [place, facing] = [new Vector3(), new Quaternion()];
const moverScale = new Vector3();
/** Something held slips out when it is stuck this far behind the hand. */
const SLIP_DISTANCE = 0.6;
const SNAG_DISTANCE = 0.2;
/** Things that are stuck at least this fast bend toward the hand by this part of the pull. */
const LEAST_GIVE = 0.08;
const GIVE = 0.25;
/** Hand tracking jitters, so a throw uses the recent average speed instead of the last frame's. */
const THROW_SMOOTHING = 0.35;
/** Below this, loose objects go back to where they started. Areas that go deep underground can lower it. */
const OUT_OF_WORLD = -5;
/** Two things touching slower than this make no sound and break nothing. */
const SOFT_TOUCH = 0.6;

/** Who collides with whom. The first half of the number is what something is, the second half what it touches. */
const groups = (is: number, touches: number) => (is << 16) | touches;
const [SOLID, LOOSE, MOVING, PLAYER, PALM, HELD, GRIPPED_LID] = [1, 2, 4, 8, 16, 32, 64];
const SOLID_GROUP = groups(SOLID, 0xffff);
const LOOSE_GROUP = groups(LOOSE, 0xffff);
const HELD_GROUP = groups(HELD, 0xffff);
const movingGroup = (ignoreHeld = false, ghost = false) =>
  groups(ignoreHeld ? GRIPPED_LID : MOVING, 0xffff & ~(ignoreHeld ? HELD : 0) & ~(ghost ? PLAYER : 0));
/** The player is stopped by walls, floors and doors, but walks through loose objects. */
const PLAYER_GROUP = groups(PLAYER, SOLID | MOVING | GRIPPED_LID);
/** Open hands push loose things and nothing else. */
const PALM_GROUP = groups(PALM, LOOSE | HELD);
const PLAYER_RADIUS = 0.2;
/** Steps and kerbs up to this height are walked over without jumping. */
const STEP_HEIGHT = 0.35;
const FOOT = 0.1;
const FOOT_OFFSETS = [[0, 0], [FOOT, 0], [-FOOT, 0], [0, FOOT], [0, -FOOT]] as const;
const FAR_DOWN = 60;
const DOWN = new Vector3(0, -1, 0);
/** Someone crawling cannot step as high. */
const stepHeight = (height: number) => Math.min(STEP_HEIGHT, height * 0.25);

/** What something sounds like when it is hit. */
export type Surface = 'wood' | 'metal' | 'tin' | 'earth';

export interface Material {
  /** Kilograms per cubic metre. */
  density: number;
  /** 0 does not bounce at all, 1 bounces back to where it fell from. */
  bounce: number;
  friction: number;
}

export const WOOD: Material = { density: 500, bounce: 0.25, friction: 0.6 };
export const METAL: Material = { density: 2500, bounce: 0.2, friction: 0.4 };
export const TIN: Material = { density: 250, bounce: 0.15, friction: 0.5 };
export const RUBBER: Material = { density: 300, bounce: 0.8, friction: 0.9 };
export const STONE: Material = { density: 2200, bounce: 0.05, friction: 0.8 };
export const CLOTH: Material = { density: 120, bounce: 0, friction: 0.9 };

/** A loose object that falls, collides and can be picked up. */
export interface Prop {
  mesh: Object3D;
  body: RigidBody;
  collider: Collider;
  home: Vector3;
  homeTurn: Quaternion;
  held: boolean;
  /** The player has had it in their hands. */
  taken: boolean;
  name: string;
  /** What kind of thing it is. Sockets, pads and tool spots check this. */
  tag: string;
  /** Set for a carried item of the story. */
  item?: string;
  /** How it was made, so that it can be made again in another area. */
  made?: Made;
  /** It hangs or is tied to something, so it cannot go in the backpack. */
  tethered?: boolean;
  /** Metres the hand has to pull before it comes off what it is fixed to. 0: loose. Infinity: does not come off. */
  stuck: number;
  /** While stuck, only pulling this way gets it out. Without this every way does. */
  pullWay?: Vector3;
  /** Too big to pick up. It still falls, rolls and can be pushed. */
  heavy?: boolean;
  /** How it sits in the hand. Without this it is held the way it was picked up. */
  hold?: { offset: Vector3; turn: Quaternion };
  /** Where the hand has it when it comes out of the backpack: the end of the handle. It then points straight ahead. */
  grip?: Vector3;
  /** Trigger while held. On a normal screen: the F key. */
  use?(pressed: boolean): void;
  onFree?(): void;
  onGrab?(): void;
  onRelease?(): void;
  /** While set, a hand that grabs it works this instead, such as a screw thread or a knot. */
  worked?: Handle;
  /** A second solid part, such as the head of an axe. */
  head?: Collider;
  /** Additional solid parts, including the walls of an open cup. */
  walls?: Collider[];
  /** Metres it can lag behind the hand before it slips out. For things to swing hard. */
  slip?: number;
  /** Where the business end of a tool is, measured from its middle. */
  tip?: Vector3;
  /** A lever can be held by more than one hand while it is wedged. */
  lever?: 'seated' | 'returning';
  /** While set, a held tool sits here, on whatever it has been fitted to, instead of in the hand. */
  fitted?: { at: Vector3; turn: Quaternion };
  /** Called when someone tries to take it while it cannot come off. */
  onRefuse?(): void;
}

/** Something the engine moves, such as a door or a boat. It pushes loose objects and blocks the player. */
export interface Mover {
  object: Object3D;
  body: RigidBody;
  colliders: Collider[];
  ignoreHeld?: boolean;
}

/** An open hand of the player. */
export interface Palm { body: RigidBody; speed: Vector3; hand?: Object3D }

/** `other` is null when the thing that touched is not a loose object. `push` is its weight times its speed. */
export type Touched = (touch: { other: Prop | null; speed: number; push: number; surface: Surface }) => void;

/** What a hand is holding, and where the object sits relative to the hand. */
export interface Carry {
  prop: Prop;
  hand: Object3D;
  offset: Vector3;
  turn: Quaternion;
  velocity: Vector3;
  spin: Vector3;
  /** Where it stood when a hand took hold of it. */
  from: Vector3;
}

/** Must finish before a Physics is made. */
export const loadPhysics = () => RAPIER.init();

export const box = (width: number, height: number, depth: number) => RAPIER.ColliderDesc.cuboid(width / 2, height / 2, depth / 2);
export const ball = (radius: number) => RAPIER.ColliderDesc.ball(radius);
export const cylinder = (radius: number, height: number) => RAPIER.ColliderDesc.cylinder(height / 2, radius);

export class Physics {
  props: Prop[] = [];
  outOfWorld = OUT_OF_WORLD;
  readonly world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  /** Held things follow the hand through anything, instead of slipping out. For ladders and rides. */
  keepHeld = false;
  private carries: Carry[] = [];
  private movers: Mover[] = [];
  private lastPlaces = new Map<RigidBody, { at: Vector3; turn: Quaternion; matrix: Matrix4; settled: boolean }>();
  /** Props that were asleep at the end of the last frame. */
  private asleep = new Set<Prop>();
  private events = new RAPIER.EventQueue(true);
  private listeners = new Map<number, Touched[]>();
  private beforeImpact = new Map<Prop, Vector3>();
  /** Unseen walls where the playable part ends. */
  private edges = new Set<number>();
  private surfaces = new Map<number, Surface>();
  private propByCollider = new Map<number, Prop>();
  private recordedContacts = new WeakSet<Prop>();
  private palmByCollider = new Map<number, Palm>();
  private walker = this.world.createCharacterController(0.02);
  private playerShape = this.world.createCollider(RAPIER.ColliderDesc.capsule(0.5, PLAYER_RADIUS).setCollisionGroups(0));
  private playerHalfHeight = 0.5;
  private playerShapeAt = new Vector3();
  private floorFrom = new Vector3();

  constructor(private recording?: () => Recorder | null) {
    this.walker.setMaxSlopeClimbAngle((60 * Math.PI) / 180);
  }

  /** Frees the memory of the physics engine. Nothing here works afterwards. */
  dispose() {
    this.world.free();
    this.events.free();
  }

  /** Makes an object solid and unmovable, where it stands now. */
  addFixed(object: Object3D, shape: ColliderDesc): Collider {
    const at = object.getWorldPosition(new Vector3());
    shape.setTranslation(at.x, at.y, at.z).setRotation(object.getWorldQuaternion(new Quaternion()));
    return this.world.createCollider(shape.setFriction(0.8).setCollisionGroups(SOLID_GROUP));
  }

  removeCollider(collider: Collider) {
    this.listeners.delete(collider.handle);
    this.surfaces.delete(collider.handle);
    this.edges.delete(collider.handle);
    this.world.removeCollider(collider, true);
  }

  /** Says what something solid is made of. Without this it sounds like earth and stone. */
  setSurface(collider: Collider, surface: Surface) {
    this.surfaces.set(collider.handle, surface);
  }

  /** Whether the player walks through the parts of a mover. */
  setGhost(mover: Mover, ghost: boolean) {
    for (const collider of mover.colliders) collider.setCollisionGroups(movingGroup(mover.ignoreHeld, ghost));
  }

  /** From now on the physics follows this object wherever the game moves it. */
  addMover(object: Object3D): Mover {
    const at = object.getWorldPosition(new Vector3());
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(at.x, at.y, at.z).setRotation(object.getWorldQuaternion(new Quaternion())),
    );
    const mover = { object, body, colliders: [] };
    this.movers.push(mover);
    return mover;
  }

  /** Makes a part of a mover solid. */
  addToMover(mover: Mover, part: Object3D, shape: ColliderDesc): Collider {
    mover.object.updateWorldMatrix(true, false);
    part.updateWorldMatrix(true, false);
    const at = new Vector3();
    const turn = new Quaternion();
    new Matrix4().copy(mover.object.matrixWorld).invert().multiply(part.matrixWorld).decompose(at, turn, new Vector3());
    shape.setTranslation(at.x, at.y, at.z).setRotation(turn).setFriction(0.8).setCollisionGroups(movingGroup(mover.ignoreHeld));
    const collider = this.world.createCollider(shape, mover.body);
    mover.colliders.push(collider);
    return collider;
  }

  /** Makes an object fall, collide and be pickable. */
  addProp(mesh: Object3D, shape: ColliderDesc, material: Material): Prop {
    const { x, y, z } = mesh.position;
    // Continuous collision keeps small, fast objects from passing through thin ones.
    const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x, y, z).setRotation(mesh.quaternion).setCcdEnabled(true));
    // The bouncier of two touching things decides, so a rubber ball bounces on wood and on the ground.
    shape.setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Max);
    shape.setDensity(material.density).setRestitution(material.bounce).setFriction(material.friction).setCollisionGroups(LOOSE_GROUP);
    const prop: Prop = {
      mesh, body, collider: this.world.createCollider(shape, body), home: mesh.position.clone(), homeTurn: mesh.quaternion.clone(),
      held: false, taken: false, name: '', tag: '', stuck: 0,
    };
    this.props.push(prop);
    this.propByCollider.set(prop.collider.handle, prop);
    return prop;
  }

  /** Adds a second solid part to a prop, at a place measured from its middle. */
  addHead(prop: Prop, shape: ColliderDesc, at: Vector3, material: Material) {
    shape.setTranslation(at.x, at.y, at.z).setDensity(material.density).setRestitution(material.bounce).setFriction(material.friction).setCollisionGroups(LOOSE_GROUP);
    prop.head = this.world.createCollider(shape, prop.body);
    this.propByCollider.set(prop.head.handle, prop);
  }

  /** An additional collider that can be grabbed along with the rest of the prop. */
  addPart(prop: Prop, shape: ColliderDesc, material: Material) {
    shape.setDensity(material.density).setRestitution(material.bounce).setFriction(material.friction).setCollisionGroups(LOOSE_GROUP);
    const part = this.world.createCollider(shape, prop.body);
    this.propByCollider.set(part.handle, prop);
    (prop.walls ??= []).push(part);
    return part;
  }

  /** Puts a wall round a prop that is only a floor so far, so that things can stand in it. */
  addWalls(prop: Prop, radius: number, high: number, thick: number, material: Material) {
    const COUNT = 10;
    const out = radius - thick / 2;
    for (let i = 0; i < COUNT; i++) {
      const a = (i / COUNT) * Math.PI * 2;
      const shape = box(2 * radius * Math.tan(Math.PI / COUNT), high, thick);
      shape.setTranslation(Math.sin(a) * out, 0, Math.cos(a) * out).setRotation(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), a));
      this.addPart(prop, shape, material);
    }
  }

  /** A hand that pushes loose things: a palm, and fingers that reach forward (-z). `touched` gets how hard it hit something. */
  addPalm(touched: (push: number) => void, hand?: Object3D): Palm {
    const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setCanSleep(false).setEnabled(false));
    const palm: Palm = { body, speed: new Vector3(), hand };
    const along = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2);
    for (const shape of [ball(0.036), RAPIER.ColliderDesc.capsule(0.035, 0.022).setTranslation(0, 0, -0.065).setRotation(along)]) {
      const collider = this.world.createCollider(shape.setFriction(0.7).setRestitution(0).setCollisionGroups(PALM_GROUP), body);
      this.palmByCollider.set(collider.handle, palm);
      this.onTouch(collider, ({ other, push }) => { if (other) touched(push); });
    }
    return palm;
  }

  setPalm({ body, speed }: Palm, on: boolean, at: Vector3, turn: Quaternion) {
    speed.setScalar(0);
    body.setEnabled(on);
    body.setTranslation(at, on);
    body.setRotation(turn, on);
  }

  movePalm({ body, speed }: Palm, at: Vector3, turn: Quaternion, dt: number) {
    speed.copy(at).sub(body.translation() as Vector3).divideScalar(Math.max(dt, 0.004));
    body.setNextKinematicTranslation(at);
    body.setNextKinematicRotation(turn);
    // What sleeps in its way has to wake up a moment before it is hit.
    if (speed.length() > 0.1) for (const prop of this.props) if (!prop.stuck && prop.mesh.position.distanceToSquared(at) < 0.16 && prop.body.isSleeping()) prop.body.wakeUp();
  }

  /** Whether a point is inside something loose. */
  holds(at: Vector3): boolean {
    return this.props.some((prop) => prop.mesh.position.distanceToSquared(at) < 1 && [prop.collider, ...(prop.walls ?? [])].some((c) => c.containsPoint(at)));
  }

  propOf(collider: Collider): Prop | undefined {
    return this.propByCollider.get(collider.handle);
  }

  /** Calls back whenever something bumps into this. */
  onTouch(collider: Collider, touched: Touched) {
    collider.setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS);
    this.listeners.set(collider.handle, [...(this.listeners.get(collider.handle) ?? []), touched]);
  }

  /** Ties two props together so that they can never be further apart than this. */
  addRope(a: Prop, b: Prop, length: number): ImpulseJoint {
    a.tethered = b.tethered = true;
    return this.world.createImpulseJoint(RAPIER.JointData.rope(length, new Vector3(), new Vector3()), a.body, b.body, true);
  }

  /** Hangs a prop from a point in the world, so that it swings. */
  hang(prop: Prop, from: Vector3): ImpulseJoint {
    prop.tethered = true;
    const hook = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(from.x, from.y, from.z));
    const local = from.clone().sub(prop.mesh.position).applyQuaternion(prop.mesh.quaternion.clone().invert());
    return this.world.createImpulseJoint(RAPIER.JointData.spherical(new Vector3(), local), hook, prop.body, true);
  }

  cutRope(joint: ImpulseJoint) {
    this.world.removeImpulseJoint(joint, true);
  }

  /** Holds a prop still where it is, until a hand has pulled it this far. */
  fix(prop: Prop, stuck: number) {
    prop.stuck = stuck;
    prop.body.setBodyType(RAPIER.RigidBodyType.Fixed, true);
  }

  /** Leaves something stuck at a place, also while a hand still holds it. `way` is the way it has to be pulled out. */
  stick(prop: Prop, at: Vector3, turn: Quaternion, stuck: number, way: Vector3) {
    this.moveTo(prop, at, turn);
    this.fix(prop, stuck);
    prop.pullWay = way.clone().normalize();
    for (const carry of this.carries) if (carry.prop === prop) carry.from.copy(at);
  }

  free(prop: Prop) {
    if (!prop.stuck) return;
    prop.stuck = 0;
    prop.pullWay = undefined;
    prop.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
    prop.onFree?.();
  }

  moveTo(prop: Prop, at: Vector3, turn = prop.mesh.quaternion) {
    prop.mesh.position.copy(at);
    prop.mesh.quaternion.copy(turn);
    prop.body.setTranslation(at, true);
    prop.body.setRotation(turn, true);
    prop.body.setLinvel(new Vector3(), true);
    prop.body.setAngvel(new Vector3(), true);
  }

  /** Marks something solid as a wall that stands in the open and is not seen. */
  markEdge(collider: Collider) { this.edges.add(collider.handle); }

  /** How far a straight line gets before it hits a wall, a floor or a door. */
  clearDistance(from: Vector3, direction: Vector3, most: number, throughEdges = false): number {
    const counts = throughEdges ? (collider: Collider) => !this.edges.has(collider.handle) : undefined;
    return this.world.castRay(new RAPIER.Ray(from, direction), most, true, undefined, PLAYER_GROUP, undefined, undefined, counts)?.timeOfImpact ?? most;
  }

  standingRoom(feet: Vector3, height: number): boolean {
    const radius = PLAYER_RADIUS;
    const shape = new RAPIER.Capsule(height / 2 - radius, radius);
    const at = feet.clone().add(new Vector3(0, height / 2 + 0.06, 0));
    return !this.world.intersectionWithShape(at, { x: 0, y: 0, z: 0, w: 1 }, shape,
      RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, PLAYER_GROUP);
  }

  /**
   * How far the player really gets from `feet`, sliding along walls. The body that bumps into things starts above step
   * height, so kerbs, stairs and plates do not stop it; `floorBelow` then says how high the feet go.
   */
  walk(feet: Vector3, height: number, wish: Vector3): Vector3 {
    const low = stepHeight(height);
    const tall = Math.max(height - low, PLAYER_RADIUS * 2 + 0.02);
    const half = tall / 2 - PLAYER_RADIUS;
    if (half !== this.playerHalfHeight) {
      this.playerShape.setHalfHeight(half);
      this.playerHalfHeight = half;
    }
    const y = feet.y + low + tall / 2;
    const at = this.playerShapeAt;
    if (feet.x !== at.x || y !== at.y || feet.z !== at.z) this.playerShape.setTranslation(at.set(feet.x, y, feet.z));
    const move = this.slide(wish);
    if (wish.y) return move;
    move.setY(0);
    // Against a corner the controller can give no movement at all, where one direction on its own is still free.
    if (move.length() < wish.length() * 0.2) {
      for (const part of [new Vector3(wish.x, 0, 0), new Vector3(0, 0, wish.z)]) {
        const other = this.slide(part).setY(0);
        if (other.length() > move.length()) move.copy(other);
      }
    }
    return move;
  }

  private slide(wish: Vector3): Vector3 {
    this.walker.computeColliderMovement(this.playerShape, wish, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, PLAYER_GROUP);
    return new Vector3().copy(this.walker.computedMovement() as Vector3);
  }

  /** The height of the highest floor under the player's feet, or null when there is none for a long way down. */
  floorBelow(feet: Vector3, height: number): number | null {
    const up = stepHeight(height);
    let best: number | null = null;
    for (const [x, z] of FOOT_OFFSETS) {
      const from = this.floorFrom.set(feet.x + x, feet.y + up, feet.z + z);
      const far = this.clearDistance(from, DOWN, FAR_DOWN);
      if (far > 0 && far < FAR_DOWN) best = Math.max(best ?? -Infinity, from.y - far);
    }
    return best;
  }

  removeProp(prop: Prop) {
    this.asleep.delete(prop);
    this.carries = this.carries.filter((c) => c.prop !== prop);
    this.props = this.props.filter((p) => p !== prop);
    for (const collider of [prop.collider, prop.head, ...(prop.walls ?? [])]) {
      if (!collider) continue;
      this.listeners.delete(collider.handle);
      this.propByCollider.delete(collider.handle);
      this.surfaces.delete(collider.handle);
    }
    this.world.removeRigidBody(prop.body);
  }

  /** Takes a prop out of the world for a while, into the backpack, without unmaking it. */
  shelve(prop: Prop) {
    this.takeAway(prop);
    this.props = this.props.filter((p) => p !== prop);
    prop.body.setEnabled(false);
  }

  unshelve(prop: Prop) {
    prop.body.setEnabled(true);
    this.props.push(prop);
  }

  sendHome(prop: Prop) {
    this.moveTo(prop, prop.home, prop.homeTurn);
  }

  /** The free prop whose surface is closest to a point, within reach. */
  nearest(at: Vector3, reach: number): Prop | null {
    let best: Prop | null = null;
    for (const prop of this.props) {
      if ((prop.held && prop.lever !== 'seated') || prop.heavy) continue;
      const distance = Math.min(...[prop.collider, ...(prop.walls ?? [])].map((c) => at.distanceTo(c.projectPoint(at, true)!.point as Vector3)));
      if (distance < reach) [best, reach] = [prop, distance];
    }
    return best;
  }

  /** Holds a prop as it lies in the hand now, or brings it to the middle of the hand from wherever it is. */
  carry(prop: Prop, hand: Object3D, centred = false, pinched?: Prop['hold']): Carry {
    const hold = pinched ?? prop.hold ?? (centred && prop.grip ? { offset: prop.grip.clone().negate(), turn: new Quaternion() } : undefined);
    const at = hand.getWorldPosition(new Vector3());
    const undo = hand.getWorldQuaternion(new Quaternion()).invert();
    const carry: Carry = {
      prop,
      hand,
      offset: hold?.offset.clone() ?? (centred ? new Vector3() : prop.mesh.position.clone().sub(at).applyQuaternion(undo)),
      turn: hold?.turn.clone() ?? undo.multiply(prop.mesh.quaternion),
      velocity: new Vector3(),
      spin: new Vector3(),
      from: prop.mesh.position.clone(),
    };
    const recorder = this.recording?.();
    recorder?.held(carry, centred, !!pinched, at);
    if (recorder) this.recordedContacts.add(prop);
    prop.held = prop.taken = true;
    for (let i = 0; i < prop.body.numColliders(); i++) {
      const collider = prop.body.collider(i);
      collider.setCollisionGroups(HELD_GROUP);
      if (recorder) collider.setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS);
    }
    prop.body.setGravityScale(0, true);
    if (centred && prop.stuck !== Infinity) this.free(prop);
    if (centred && !prop.stuck) {
      const pose = this.target(carry);
      prop.body.setTranslation(prop.grip ? pose.at : at, true);
      if (prop.grip) prop.body.setRotation(pose.turn, true);
    }
    if (prop.stuck === Infinity) prop.onRefuse?.();
    prop.onGrab?.();
    this.carries.push(carry);
    return carry;
  }

  /** The hand that holds a prop. */
  handOf(prop: Prop): Object3D | null {
    return this.carries.find((c) => c.prop === prop)?.hand ?? null;
  }

  hasCarry(carry: Carry) { return this.carries.includes(carry); }

  carriesOf(prop: Prop) { return this.carries.filter((carry) => carry.prop === prop); }

  /** Sets a held tool on something. It leaves the hand's movement and touches nothing until `fit(tool, null)`. */
  fit(tool: Prop, pose: { at: Vector3; turn: Quaternion } | null, hand?: Object3D) {
    if (!tool.fitted !== !pose) {
      for (const collider of [tool.collider, tool.head]) collider?.setSensor(!!pose);
      this.recording?.()?.propEvent(pose ? 'fitted' : 'unfitted', hand ?? this.handOf(tool), tool);
    }
    tool.fitted = pose ?? undefined;
    if (pose) this.moveTo(tool, pose.at, pose.turn);
  }

  /** 0 to 1: how close a stuck thing that is being pulled is to coming off. */
  strain(prop: Prop): number {
    const carry = this.carries.find((c) => c.prop === prop);
    if (!carry || prop.lever || !prop.stuck || prop.stuck === Infinity) return 0;
    const pulled = this.target(carry).at.sub(carry.from);
    return Math.max(0, Math.min(1, (prop.pullWay ? pulled.dot(prop.pullWay) : pulled.length()) / prop.stuck));
  }

  /** Takes a prop out of whatever hand holds it. */
  takeAway(prop: Prop) {
    for (const carry of this.carries.filter((c) => c.prop === prop)) this.release(carry);
  }

  /** Lets go. The prop keeps the speed and spin the hand gave it. */
  release(carry: Carry, slipped = false) {
    if (!this.carries.includes(carry)) return; // it already slipped out
    const recorder = this.recording?.();
    this.carries.splice(this.carries.indexOf(carry), 1);
    if (carry.prop.lever === 'seated' && this.handOf(carry.prop)) {
      recorder?.release(carry, slipped);
      return;
    }
    carry.prop.held = false;
    const { body } = carry.prop;
    const recorded = this.recordedContacts.delete(carry.prop);
    for (let i = 0; i < body.numColliders(); i++) {
      const collider = body.collider(i);
      collider.setCollisionGroups(LOOSE_GROUP);
      if (recorded && !this.listeners.has(collider.handle)) collider.setActiveEvents(RAPIER.ActiveEvents.NONE);
    }
    if (carry.prop.lever) {
      this.fit(carry.prop, null, carry.hand);
      if (carry.prop.lever === 'returning') this.free(carry.prop);
      carry.prop.body.setGravityScale(1, true);
      recorder?.release(carry, slipped);
      carry.prop.onRelease?.();
      return;
    }
    this.fit(carry.prop, null, carry.hand);
    if (carry.prop.stuck >= LEAST_GIVE && carry.prop.stuck !== Infinity) carry.prop.body.setTranslation(carry.from, true);
    carry.prop.body.setGravityScale(1, true);
    if (!carry.prop.stuck) {
      carry.prop.body.setLinvel(carry.velocity, true);
      carry.prop.body.setAngvel(carry.spin, true);
    }
    recorder?.release(carry, slipped);
    carry.prop.onRelease?.();
  }

  /** Moves held props straight to their hands. Used after a snap turn, which would otherwise swing them like a bat. */
  jumpToHands() {
    for (const carry of this.carries) {
      if (carry.prop.stuck || carry.prop.fitted) continue;
      const { at, turn } = this.target(carry);
      carry.prop.body.setTranslation(at, true);
      carry.prop.body.setRotation(turn, true);
    }
  }

  update(dt: number) {
    const steps = Math.max(1, Math.round(dt * STEPS_PER_SECOND));
    const timestep = dt / steps;
    this.world.timestep = timestep;
    for (let left = steps; left > 0; left--) {
      if (this.carries.length) {
        // Use Rapier's float32 time, as the held body's velocity is integrated with it.
        const seconds = left * this.world.timestep;
        for (const carry of [...this.carries]) this.pull(carry, seconds);
      }
      for (const { object, body } of this.movers) {
        // Only what moves, because each of these calls costs time. After it stops, once more, so that it has no speed left.
        object.updateWorldMatrix(true, false);
        const matrix = object.matrixWorld;
        const last = this.lastPlaces.get(body);
        if (last?.settled && last.matrix.equals(matrix)) continue;
        const at = place;
        const turn = facing;
        matrix.decompose(at, turn, moverScale);
        if (last) {
          const settled = last.at.equals(at) && last.turn.equals(turn);
          last.matrix.copy(matrix);
          if (settled && last.settled) continue;
          last.settled = settled;
          last.at.copy(at);
          last.turn.copy(turn);
        } else this.lastPlaces.set(body, { at: at.clone(), turn: turn.clone(), matrix: matrix.clone(), settled: false });
        body.setNextKinematicTranslation(at);
        body.setNextKinematicRotation(turn);
      }
      const speeds = this.beforeImpact;
      speeds.clear();
      if (this.listeners.size || this.carries.length && this.recording?.()) for (const prop of this.props) {
        if (!prop.body.isSleeping()) speeds.set(prop, prop.body.linvel() as Vector3);
      }
      this.world.step(this.events);
      this.reportTouches(speeds);
    }
    for (const { velocity, spin, prop } of this.carries) {
      velocity.lerp(prop.body.linvel() as Vector3, THROW_SMOOTHING);
      spin.lerp(prop.body.angvel() as Vector3, THROW_SMOOTHING);
    }
    for (const prop of this.props) {
      // What lies still stays where it is drawn. One look more after it fell asleep.
      const asleep = prop.body.isSleeping();
      if (asleep && this.asleep.has(prop)) continue;
      if (asleep) this.asleep.add(prop);
      else this.asleep.delete(prop);
      const at = prop.body.translation();
      if (at.y < this.outOfWorld) {
        this.sendHome(prop);
        prop.mesh.position.copy(prop.body.translation());
      } else prop.mesh.position.copy(at);
      prop.mesh.quaternion.copy(prop.body.rotation());
    }
  }

  private reportTouches(speeds: Map<Prop, Vector3>) {
    const touches: (() => void)[] = [];
    const recorder = this.recording?.();
    this.events.drainCollisionEvents((first, second, started) => {
      if (!started) return;
      for (const [own, other] of [[first, second], [second, first]]) {
        const listeners = this.listeners.get(own);
        const me = this.propByCollider.get(own);
        const hand = recorder && (this.palmByCollider.get(own)?.hand ?? (me?.held ? this.handOf(me) : null));
        if (!listeners && !hand) continue;
        const prop = this.propByCollider.get(other) ?? null;
        const speedOf = (handle: number, loose?: Prop | null) => this.palmByCollider.get(handle)?.speed ?? speeds.get(loose!) ?? new Vector3();
        const speed = new Vector3().subVectors(speedOf(other, prop), speedOf(own, me)).length();
        const surface = this.surfaces.get(other) ?? 'earth';
        if (hand) recorder.touch(hand, me, prop, surface, speed);
        if (!listeners || speed < SOFT_TOUCH) continue;
        const touch = { other: prop, speed, push: speed * (prop ?? me)!.body.mass(), surface };
        for (const listener of listeners) touches.push(() => listener(touch));
      }
    });
    // Afterwards, because a listener may remove things.
    for (const touch of touches) touch();
  }

  private target({ hand, offset, turn }: Carry) {
    const handTurn = hand.getWorldQuaternion(new Quaternion());
    return { at: offset.clone().applyQuaternion(handTurn).add(hand.getWorldPosition(new Vector3())), turn: handTurn.multiply(turn) };
  }

  /**
   * Steers a held prop so that it reaches the hand in the given time. It stays a normal solid object on the way,
   * so it pushes loose things aside and is stopped by the bench.
   */
  private pull(carry: Carry, seconds: number) {
    const { body } = carry.prop;
    const { at, turn } = this.target(carry);
    this.recording?.()?.goal(carry, at, turn);
    const gap = at.sub(body.translation() as Vector3);
    if (carry.prop.fitted || carry.prop.lever) return;
    if (carry.prop.stuck) {
      const pulled = this.target(carry).at.sub(carry.from);
      // A hand that follows through goes deeper, and that does not count.
      if (carry.prop.pullWay) pulled.copy(carry.prop.pullWay).multiplyScalar(Math.max(0, this.target(carry).at.sub(carry.from).dot(carry.prop.pullWay)));
      if (pulled.length() > carry.prop.stuck) this.free(carry.prop);
      // It gives a little, so that the player can see it is coming.
      else if (carry.prop.stuck >= LEAST_GIVE && carry.prop.stuck !== Infinity) body.setTranslation(carry.from.clone().addScaledVector(pulled, GIVE), true);
      return;
    }
    if (gap.length() > (carry.prop.slip ?? SLIP_DISTANCE) || (this.keepHeld && gap.length() > SNAG_DISTANCE)) {
      if (!this.keepHeld) return this.release(carry, true);
      const target = this.target(carry);
      body.setTranslation(target.at, true);
      body.setRotation(target.turn, true);
      return;
    }
    body.setLinvel(gap.divideScalar(seconds).clampLength(0, MAX_CARRY_SPEED), true);

    const rest = turn.multiply(new Quaternion().copy(body.rotation()).invert());
    if (rest.w < 0) rest.set(-rest.x, -rest.y, -rest.z, -rest.w); // the short way round
    const spin = new Vector3(rest.x, rest.y, rest.z);
    const sine = spin.length();
    if (sine > 1e-6) spin.multiplyScalar((2 * Math.atan2(sine, rest.w)) / sine / seconds);
    body.setAngvel(spin.clampLength(0, MAX_CARRY_SPIN), true);
  }
}
