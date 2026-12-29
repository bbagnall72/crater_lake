import { Object3D, Vector3 } from 'three';
import type { Area, V3 } from './area';
import type { StepTake, CreakTake } from './sound';

export type GroundKind = 'wood' | 'grass' | 'gravel' | 'dirt' | 'sand' | 'stone' | 'metal' | 'carpet' | 'water';
export type GroundPoint = readonly [number, number];
export type GroundShape = { at: V3; box: V3; parent?: Object3D } | readonly GroundPoint[];

const STRIDE = 0.7;
const LEAN = 0.35;
const GROUND_HEIGHT = 0.18;
const REACH = 2;

type Surface = { kind: GroundKind; contains: (at: Vector3) => boolean };
type Board = { from: Object3D; take: CreakTake; pitch: number; radius: number };

const isPolygon = (shape: GroundShape): shape is readonly GroundPoint[] => Array.isArray(shape);

export class Footsteps {
  private fallback: GroundKind = 'dirt';
  private surfaces: Surface[] = [];
  private boards: Board[] = [];
  private loaded = new Set<Board>();
  private soles = [new Object3D(), new Object3D()];
  private last = new Map<GroundKind, number>();
  private seed = 43;
  private side = 0;
  private distance = 0;
  private roomAnchor = new Vector3();
  private tracking = false;

  constructor(private area: Area) {
    area.scene.add(...this.soles);
  }

  ground(kind: GroundKind, shape?: GroundShape) {
    if (!shape) { this.fallback = kind; return; }
    if (isPolygon(shape)) {
      const xs = shape.map(([x]) => x);
      const zs = shape.map(([, z]) => z);
      const [left, right, north, south] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
      this.surfaces.push({ kind, contains: ({ x, z }) => {
        if (x < left || x > right || z < north || z > south) return false;
        let inside = false;
        for (let i = 0, j = shape.length - 1; i < shape.length; j = i++) {
          const [ax, az] = shape[i];
          const [bx, bz] = shape[j];
          if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) inside = !inside;
        }
        return inside;
      } });
      return;
    }
    const { at: [x, y, z], box: [w, h, d], parent } = shape;
    const point = new Vector3();
    this.surfaces.push({ kind, contains: (at) => {
      const p = parent ? parent.worldToLocal(point.copy(at)) : at;
      return Math.abs(p.x - x) <= w / 2 && Math.abs(p.y - y) <= h / 2 && Math.abs(p.z - z) <= d / 2;
    } });
  }

  kindAt(at: Vector3): GroundKind {
    for (let i = this.surfaces.length - 1; i >= 0; i--) if (this.surfaces[i].contains(at)) return this.surfaces[i].kind;
    return this.fallback;
  }

  board(at: V3, take: CreakTake, pitch: number, parent?: Object3D, radius = 0.33) {
    const from = new Object3D();
    from.position.set(...at);
    parent?.localToWorld(from.position);
    this.area.scene.add(from);
    this.boards.push({ from, take, pitch, radius });
  }

  get sounding() { return this.soles.some(sole => sole.children.length > 0); }

  reset() {
    this.distance = 0;
    this.tracking = false;
    this.loaded.clear();
  }

  follow(feet: Vector3, right: Vector3) {
    this.soles[0].position.copy(feet).addScaledVector(right, -0.06);
    this.soles[1].position.copy(feet).addScaledVector(right, 0.06);
  }

  /** Room coordinates are measured before the game turns or moves the rig. */
  update(feet: Vector3, right: Vector3, stick: number, room: Vector3 | null) {
    this.follow(feet, right);
    let roomTravel = 0;
    if (room) {
      room.setY(0);
      if (!this.tracking) this.roomAnchor.copy(room);
      this.tracking = true;
      const displacement = room.distanceTo(this.roomAnchor);
      roomTravel = Math.floor((displacement + 1e-9) / LEAN) * LEAN;
      if (roomTravel) this.roomAnchor.lerp(room, Math.min(1, roomTravel / displacement));
    } else this.tracking = false;

    const travel = stick + roomTravel;
    this.creak(feet, travel > 0);
    this.distance += travel;
    while (this.distance + 1e-9 >= STRIDE) {
      this.distance = Math.max(0, this.distance - STRIDE);
      this.step();
    }
  }

  private random() {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    return this.seed / 2 ** 32;
  }

  private step() {
    const from = this.soles[this.side];
    this.side = 1 - this.side;
    const kind = this.kindAt(from.position);
    const previous = this.last.get(kind);
    const count = previous === undefined ? 4 : 3;
    let take = Math.floor(this.random() * count) + 1;
    if (previous !== undefined && take >= previous) take++;
    this.last.set(kind, take);
    this.area.sound.play(`step_${kind}_${take}` as StepTake, from, 0.94 + this.random() * 0.12, 0.20 + this.random() * 0.05, REACH);
  }

  private creak(feet: Vector3, walking: boolean) {
    if (!walking && !this.loaded.size) return;
    for (const board of this.boards) {
      const { from, take, pitch, radius } = board;
      const at = from.position;
      const flat = Math.hypot(feet.x - at.x, feet.z - at.z);
      const loaded = this.loaded.has(board);
      const over = Math.abs(feet.y - at.y) <= GROUND_HEIGHT && flat <= radius + (loaded ? 0.06 : 0);
      if (over && walking && !loaded) {
        this.loaded.add(board);
        this.area.sound.play(`board_load_${take}`, from, pitch, 0.28, REACH);
      } else if (!over && loaded) {
        this.loaded.delete(board);
        this.area.sound.play(`board_release_${take}`, from, pitch, 0.14, REACH);
      }
    }
  }
}
