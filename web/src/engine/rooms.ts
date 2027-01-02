import { Box3, Frustum, Matrix4, Plane, Vector3, type Camera, type Object3D } from 'three';
import type { V3 } from './shapes';

const MARGIN = 0.3;
const MAX_VIEWS = 64;
const MAX_DEPTH = 8;
const OUTDOOR_MS = 0.2; // Leave headroom for the last box test and the clock resolution.
const AXES = ['x', 'y', 'z'] as const;
const ALWAYS = () => true;
const box = (min: V3, max: V3) => new Box3(new Vector3(...min), new Vector3(...max));

export class Room {
  readonly portals: Portal[] = [];
  readonly inverse = new Matrix4();
  openShell = false;
  constructor(readonly bounds: Box3, readonly frame: Object3D | null, readonly range: number) {}
}

interface Portal {
  a: Room;
  b: Room;
  frame: Object3D | null;
  corners: Vector3[];
  open: () => boolean;
}

interface View {
  room: Room;
  parent: number;
  depth: number;
  planes: Plane[][];
}

interface Content {
  object: Object3D;
  bounds: Box3;
  room: Room | null;
  adjoining: Room | null;
  moves: boolean;
}

interface Occluder {
  bounds: Box3;
  inverse: Matrix4;
  eyes: Vector3[];
  active: () => boolean;
}

function corner(out: Vector3, bounds: Box3, i: number) {
  return out.set(i & 1 ? bounds.max.x : bounds.min.x, i & 2 ? bounds.max.y : bounds.min.y, i & 4 ? bounds.max.z : bounds.min.z);
}

function misses(plane: Plane, bounds: Box3) {
  const n = plane.normal;
  return n.x * (n.x < 0 ? bounds.min.x : bounds.max.x)
    + n.y * (n.y < 0 ? bounds.min.y : bounds.max.y)
    + n.z * (n.z < 0 ? bounds.min.z : bounds.max.z) + plane.constant < 0;
}

/** True if the line enters and exits the opaque box before reaching the point. */
function behind(eye: Vector3, point: Vector3, bounds: Box3) {
  let enter = 0, exit = 1;
  for (const axis of AXES) {
    const d = point[axis] - eye[axis];
    if (Math.abs(d) < 1e-8) {
      if (eye[axis] <= bounds.min[axis] || eye[axis] >= bounds.max[axis]) return false;
      continue;
    }
    const a = (bounds.min[axis] - eye[axis]) / d;
    const b = (bounds.max[axis] - eye[axis]) / d;
    enter = Math.max(enter, Math.min(a, b));
    exit = Math.min(exit, Math.max(a, b));
    if (enter >= exit) return false;
  }
  return enter > 0 && exit < 1;
}

/** Visibility changes apply only during the main render. Picking, audio and reflection cameras keep their own view. */
export class Rooms {
  enabled = true;
  auxiliary = false;
  readonly outside = new Room(new Box3(), null, Infinity);
  private readonly rooms: Room[] = [];
  private readonly content: Content[] = [];
  private readonly occluders: Occluder[] = [];
  private readonly outdoor: Content[] = [];
  private readonly hidden: (Object3D | null)[] = [];
  private hiddenCount = 0;
  private readonly views = Array.from({ length: MAX_VIEWS }, (): View => ({
    room: this.outside, depth: 0, parent: -1, planes: Array.from({ length: 2 }, () => Array.from({ length: 4 }, () => new Plane())),
  }));
  private readonly eyes = [new Vector3(), new Vector3()];
  private readonly frusta = [new Frustum(), new Frustum()];
  private readonly opening = Array.from({ length: 4 }, () => new Vector3());
  private readonly middle = new Vector3();
  private readonly center = new Vector3();
  private readonly point = new Vector3();
  private readonly local = new Vector3();
  private readonly world = new Box3();
  private readonly roomBounds = new Box3();
  private readonly aperture = new Box3();
  private readonly matrix = new Matrix4();
  private readonly areaFromWorld = new Matrix4();
  private readonly pathPlane = new Plane();
  private readonly work: { object: Object3D; run: () => void; reset?: () => void }[] = [];
  private readonly tracked = new WeakSet<Object3D>();
  private count = 0;
  private throughPortals = false;
  private prepared = false;
  private outsideView?: (bounds: Box3) => boolean;
  private drawing = false;
  private cursor = 0;
  cullOutdoorProps = false;

  add(min: V3, max: V3, frame: Object3D | null = null, range = Infinity) {
    const room = new Room(box(min, max), frame, range);
    if (frame) {
      frame.updateWorldMatrix(true, false);
      room.inverse.copy(frame.matrixWorld).invert();
    }
    this.rooms.push(room);
    return room;
  }

  /** Rectangle in local coordinates. Min and max share one coordinate on the wall plane. */
  portal(a: Room, b: Room, min: V3, max: V3, frame: Object3D | null = null, open = ALWAYS) {
    const corners = [new Vector3(...min), new Vector3(...min), new Vector3(...max), new Vector3(...max)];
    for (let i = 0; i < 3; i++) {
      if (min[i] === max[i]) continue;
      for (const point of corners) point.setComponent(i, point.getComponent(i) + (point.getComponent(i) === min[i] ? -MARGIN : MARGIN));
    }
    const axis = min[0] === max[0] ? 'y' : 'x';
    corners[1][axis] = corners[2][axis];
    corners[3][axis] = corners[0][axis];
    const portal = { a, b, frame, corners, open };
    a.portals.push(portal);
    b.portals.push(portal);
  }

  /** Register a room-owned group or a movable object with geometry that remains within its initial local bounds. */
  track(object: Object3D, room: Room | null = null, moves = false, adjoining: Room | null = null) {
    if (this.tracked.has(object)) return;
    const bounds = new Box3().setFromObject(object);
    if (bounds.isEmpty()) return;
    if (moves) bounds.applyMatrix4(this.matrix.copy(object.matrixWorld).invert());
    this.tracked.add(object);
    this.content.push({ object, room, adjoining, bounds, moves });
  }

  /** Shells and curtains can be seen from outside and from inside their own room. */
  trackShell(object: Object3D, frame = object) {
    this.track(object, this.outside, false, this.rooms.find((room) => room.frame === frame));
  }

  trackLoose(object: Object3D) { if (this.rooms.length) this.track(object, null, true); }

  forget(object: Object3D) {
    this.tracked.delete(object);
    for (const list of [this.content, this.outdoor, this.work]) {
      const index = list.findIndex((entry) => entry.object === object);
      if (index >= 0) list.splice(index, 1);
    }
  }

  /** Static objects whose complete bounds fit in a room. Anything crossing a wall stays in the shared scene. */
  sort(object: Object3D) {
    const bounds = new Box3().setFromObject(object);
    if (bounds.isEmpty()) return;
    const room = this.containing(bounds);
    if (room) this.track(object, room);
  }

  /** A box wholly contained in opaque geometry. The inset leaves room for stereo and floating point error. */
  occluder(min: V3, max: V3, frame: Object3D | null = null, active = ALWAYS) {
    frame?.updateWorldMatrix(true, false);
    const bounds = box(min, max).expandByScalar(-0.01);
    if (!bounds.isEmpty()) this.occluders.push({
      bounds, inverse: frame ? frame.matrixWorld.clone().invert() : new Matrix4(),
      eyes: [new Vector3(), new Vector3()], active,
    });
  }

  occludable(object: Object3D, sway = 0) {
    const bounds = new Box3().setFromObject(object).expandByScalar(sway);
    if (!bounds.isEmpty()) this.outdoor.push({ object, bounds, room: null, adjoining: null, moves: false });
  }

  private containing(bounds: Box3) {
    for (const room of this.rooms) {
      if (!room.bounds.containsPoint(this.point.copy(bounds.min).applyMatrix4(room.inverse))) continue;
      let fits = true;
      for (let i = 0; i < 8 && fits; i++) {
        fits = room.bounds.containsPoint(corner(this.point, bounds, i).applyMatrix4(room.inverse));
      }
      if (fits) return room;
    }
    return null;
  }

  private touchesRoom(bounds: Box3) {
    return this.rooms.some((room) => this.roomBounds.copy(bounds).applyMatrix4(room.inverse).intersectsBox(room.bounds));
  }

  prepare(camera: Camera, transform?: Matrix4, outsideView?: (bounds: Box3) => boolean) {
    if (this.auxiliary || !this.enabled || (!this.rooms.length && !this.outdoor.length)) return;
    this.outsideView = outsideView;
    const stereo = (camera as Camera & { cameras?: Camera[] }).cameras;
    if (transform) this.areaFromWorld.copy(transform).invert();
    for (let i = 0; i < 2; i++) {
      const eye = stereo?.[i] ?? camera;
      this.eyes[i].setFromMatrixPosition(eye.matrixWorld);
      this.matrix.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse);
      if (transform) {
        this.eyes[i].applyMatrix4(this.areaFromWorld);
        this.matrix.multiply(transform);
      }
      this.frusta[i].setFromProjectionMatrix(this.matrix);
    }
    this.center.copy(this.eyes[0]).lerp(this.eyes[1], 0.5);
    this.count = 1;
    this.views[0].room = this.outside;
    for (const room of this.rooms) {
      if (room.frame) {
        room.inverse.copy(room.frame.matrixWorld).invert();
        if (transform) room.inverse.multiply(transform);
      }
      if (this.views[0].room === this.outside && room.bounds.containsPoint(this.local.copy(this.center).applyMatrix4(room.inverse))) {
        if (!room.bounds.containsPoint(this.local.copy(this.eyes[0]).applyMatrix4(room.inverse))
          || !room.bounds.containsPoint(this.local.copy(this.eyes[1]).applyMatrix4(room.inverse))) return;
        this.views[0].room = room;
      }
    }
    // A shell with gaps needs the full exterior view, including objects beyond the declared openings.
    if (this.views[0].room.openShell) return;
    for (let i = 0; i < this.count; i++) {
      const view = this.views[i];
      if (view.depth === MAX_DEPTH) return;
      for (const portal of view.room.portals) {
        const room = portal.a === view.room ? portal.b : portal.a;
        if (this.alreadyOnPath(i, room) || !portal.open()) continue;
        if (!this.addView(i, room, portal, transform)) return;
      }
    }
    this.prepared = true;
    const current = this.views[0].room;
    this.throughPortals = current !== this.outside;
    for (const { object, room, adjoining, bounds, moves } of this.content) {
      if (!object.visible || !object.parent) continue;
      const placement = transform ? this.matrix.multiplyMatrices(this.areaFromWorld, object.matrixWorld) : object.matrixWorld;
      const world = moves ? this.world.copy(bounds).applyMatrix4(placement) : bounds;
      const place = room ?? this.containing(world) ?? (moves && this.throughPortals && this.cullOutdoorProps
        && !this.touchesRoom(world) ? this.outside : null);
      if (place && !this.visible(place, world) && (!adjoining || !this.visible(adjoining, world))) this.hide(object);
    }
    if (current === this.outside && !outsideView) this.occlude();
    else for (const { object, bounds } of this.outdoor) {
      if (object.visible && !this.seesOutside(this.world.copy(bounds).expandByScalar(MARGIN))) this.hide(object);
    }
  }

  get ready() { return this.prepared; }

  get viewCenter(): Readonly<Vector3> | undefined { return this.prepared ? this.center : undefined; }

  inView(bounds: Box3) { return (!this.outsideView || this.outsideView(bounds)) && (!this.prepared || this.intersects(0, bounds)); }

  /** Replace a visible object for this render only. */
  suppress(object: Object3D) { if (object.visible) this.hide(object); }

  get lookingThroughPortals() { return this.throughPortals; }

  /** Test an outdoor batch against the openings when rendering from an enclosed room. */
  seesOutside(bounds: Box3) {
    return this.throughPortals ? this.visible(this.outside, bounds) : this.inView(bounds);
  }

  private alreadyOnPath(parent: number, room: Room) {
    for (let i = parent; i >= 0; i = this.views[i].parent) if (this.views[i].room === room) return true;
    return false;
  }

  private addView(parent: number, room: Room, portal: Portal, transform?: Matrix4) {
    this.aperture.makeEmpty();
    this.middle.set(0, 0, 0);
    for (let i = 0; i < 4; i++) {
      const point = this.opening[i].copy(portal.corners[i]);
      if (portal.frame) {
        point.applyMatrix4(portal.frame.matrixWorld);
        if (transform) point.applyMatrix4(this.areaFromWorld);
      }
      this.aperture.expandByPoint(point);
      this.middle.addScaledVector(point, 0.25);
    }
    this.aperture.expandByScalar(MARGIN);
    if (this.aperture.distanceToPoint(this.center) > room.range || !this.intersects(parent, this.aperture)) return true;
    if (this.count === MAX_VIEWS) return false;
    const view = this.views[this.count++];
    view.room = room;
    view.parent = parent;
    view.depth = this.views[parent].depth + 1;
    this.pathPlane.setFromCoplanarPoints(this.opening[0], this.opening[1], this.opening[2]);
    for (let eye = 0; eye < 2; eye++) {
      const from = this.eyes[eye];
      const near = Math.abs(this.pathPlane.distanceToPoint(from)) <= MARGIN;
      for (let i = 0; i < 4; i++) {
        const plane = view.planes[eye][i];
        if (near) {
          plane.normal.set(0, 0, 0);
          plane.constant = 1;
        } else {
          plane.setFromCoplanarPoints(from, this.opening[i], this.opening[(i + 1) % 4]);
          if (plane.distanceToPoint(this.middle) < 0) plane.negate();
          plane.constant += MARGIN;
        }
      }
    }
    return true;
  }

  private intersects(view: number, bounds: Box3) {
    for (let eye = 0; eye < 2; eye++) {
      if (!this.frusta[eye].intersectsBox(bounds)) continue;
      let seen = true;
      for (let i = view; i > 0 && seen; i = this.views[i].parent) {
        for (const plane of this.views[i].planes[eye]) if (misses(plane, bounds)) { seen = false; break; }
      }
      if (seen) return true;
    }
    return false;
  }

  private visible(room: Room, bounds: Box3) {
    if (this.outsideView && !this.outsideView(bounds)) return false;
    for (let i = 0; i < this.count; i++) {
      if (this.views[i].room === room && (i === 0 || this.intersects(i, bounds))) return true;
    }
    return false;
  }

  private occlude() {
    if (!this.occluders.length || !this.outdoor.length) return;
    const end = performance.now() + OUTDOOR_MS;
    for (const occluder of this.occluders) {
      if (!occluder.active()) continue;
      for (let i = 0; i < 2; i++) occluder.eyes[i].copy(this.eyes[i]).applyMatrix4(occluder.inverse);
    }
    for (let left = this.outdoor.length; left > 0 && performance.now() < end; left--) {
      const { object, bounds } = this.outdoor[this.cursor];
      this.cursor = (this.cursor + 1) % this.outdoor.length;
      if (!object.visible || !this.intersects(0, bounds)) continue;
      for (const occluder of this.occluders) {
        if (performance.now() >= end) return;
        if (!occluder.active()) continue;
        let covered = true;
        for (let i = 0; i < 8 && covered; i++) {
          corner(this.point, bounds, i).applyMatrix4(occluder.inverse);
          covered = behind(occluder.eyes[0], this.point, occluder.bounds) && behind(occluder.eyes[1], this.point, occluder.bounds);
        }
        if (covered) { this.hide(object); break; }
      }
    }
  }

  private hide(object: Object3D) {
    object.visible = false;
    this.hidden[this.hiddenCount++] = object;
  }

  /** Buffer updates need to run before three.js uploads the geometry. */
  onDraw(object: Object3D, run: () => void, reset?: () => void) { this.work.push({ object, run, reset }); }

  drawWork() {
    this.drawing = true;
    for (const { object, run } of this.work) {
      if (object.visible) run();
    }
  }

  restore() {
    if (this.drawing) for (const { reset } of this.work) reset?.();
    this.drawing = false;
    this.prepared = false;
    this.outsideView = undefined;
    this.throughPortals = false;
    for (let i = 0; i < this.hiddenCount; i++) {
      this.hidden[i]!.visible = true;
      this.hidden[i] = null;
    }
    this.hiddenCount = 0;
  }
}
