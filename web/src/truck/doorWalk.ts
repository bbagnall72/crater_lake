import { Vector3, type Object3D } from 'three';
import type { Area } from '../engine/area';
import type { Hinge } from '../engine/parts';
import type { Player } from '../engine/player';

/** A front door has to clear the opening before the player can walk through it. */
export const DOOR_OPEN = 0.5;
/** From inside, the shoulder does the rest. */
const AJAR = 0.25;
/** How firm a push has to be to get in, and how near the middle of the truck counts as at the door, in metres. */
const [FIRM, AT_DOOR] = [0.35, 1.75];
/** Seconds of pushing at closed doors before the player is told what to do, and before that is said again. */
const [PUZZLED, TOLD] = [0.8, 25];

export const FRONT_SIDES = [-1, 1] as const;
export type FrontSide = typeof FRONT_SIDES[number];
export const frontDoor = (side: FrontSide) => side < 0 ? 'front_left' : 'front_right';

/** Detects one deliberate forward push through a front door opening. */
class DoorWalk {
  private ready = false;
  private held = 0;
  private direction = 0;
  private side = new Vector3();

  constructor(private player: Player, private truck: Object3D, private sign: FrontSide) {}

  beside() {
    const at = this.truck.worldToLocal(this.player.feet());
    const across = at.x * this.sign;
    return across > 0.7 && across < 2.75 && at.z > -1.45 && at.z < 0.8 && Math.abs(at.y) < 1;
  }

  reset() {
    this.ready = false;
    this.held = 0;
  }

  /** Positive is into the cab, negative is out, and zero means the opening is unavailable. */
  update(dt: number, direction: -1 | 0 | 1) {
    const { player, truck } = this;
    const { push } = player;
    if (push.lengthSq() === 0) this.ready = true;
    if (direction !== this.direction) this.held = 0;
    this.direction = direction;
    if (!(this.ready && direction && !player.locked && push.length() > (direction < 0 ? 0.6 : FIRM))) {
      this.held = 0;
      return false;
    }
    const forward = -player.fromHead(player.head().add(push)).z;
    const across = this.side.setFromMatrixColumn(truck.matrixWorld, 0).normalize().dot(push);
    // Nobody turns squarely to the opening before getting out: on the seat, any push ahead that is not toward the other side means "out".
    // At the opening, anyone who walks at the truck wants to sit down, also at a slant, sideways or with half a push.
    const into = across * -this.sign / push.length();
    const near = truck.worldToLocal(player.feet()).x * this.sign < AT_DOOR;
    const meant = direction < 0 ? forward > 0.5 && across * this.sign > -0.35 : into > (near ? 0.3 : 0.6);
    this.held = meant ? this.held + dt : 0;
    // Looking at the open door, a flick of the stick is enough: recordings show pushes of a tenth of a second.
    const atDoor = across * this.sign > 0.6 * push.length();
    if (this.held < (direction < 0 ? (atDoor ? 0.05 : 0.45) : near ? 0.06 : 0.22)) return false;
    this.reset();
    return true;
  }
}

/** The two ways through each open door share the same permission and destination. */
export function frontDoorAccess(area: Area, truck: Object3D, state: () => 'inside' | 'outside' | 'busy',
  cross: (side: FrontSide, entering: boolean) => void) {
  const { player } = area.game;
  const walks = FRONT_SIDES.map((side) => {
    const name = side < 0 ? 'driver' : 'passenger';
    const door = area.find<Hinge>(`truck_door_${frontDoor(side)}`);
    const walk = new DoorWalk(player, truck, side);
    const open = () => door.value > DOOR_OPEN;
    const allowed = (entering: boolean) => (open() || (!entering && door.value > AJAR)) && state() === (entering ? 'outside' : 'inside');
    const go = (entering: boolean) => {
      if (!allowed(entering)) return;
      for (const walk of walks) walk.reset();
      cross(side, entering);
    };
    const seat = area.group([side * 0.44, 1.08, -0.39], 0, truck);
    const opening = area.group([side * 0.85, 1.27, -0.51], 0, truck);
    const aimed = (entering: boolean) => (from: Vector3, way: Vector3) => {
      const at = truck.worldToLocal(from.clone());
      const to = truck.worldToLocal(from.clone().add(way)).sub(at);
      const across = at.x * side;
      if (entering ? to.x * side > -0.25 || across < 0.85 : to.x * side < 0.25 || across < -0.8 || across > 1.75) return null;
      const distance = Math.max(0.05, (opening.position.x - at.x) / to.x);
      at.addScaledVector(to, distance);
      if (at.y < 0.75 || at.y > 1.9 || at.z < -1.1 || at.z > 0.05) return null;
      return entering ? distance : Math.min(distance, 0.35);
    };
    area.selectable({ name: `sit_${name}`, object: seat, aimed: aimed(true), label: 'Get in', range: 2.4,
      enabled: () => allowed(true) && walk.beside(), action: () => { if (walk.beside()) go(true); } });
    area.selectable({ name: `get_out_${name}`, object: opening, aimed: aimed(false), label: 'Get out', range: 2.1,
      enabled: () => allowed(false), action: () => go(false) });
    area.onUpdate((dt) => {
      const direction = allowed(false) ? -1 : allowed(true) && walk.beside() ? 1 : 0;
      if (walk.update(dt, direction)) go(direction > 0);
    });
    return walk;
  });
  let [pushed, told] = [0, -Infinity];
  area.onUpdate((dt) => {
    const shut = state() === 'inside' && FRONT_SIDES.every((side) => area.find<Hinge>(`truck_door_${frontDoor(side)}`).value <= AJAR);
    pushed = shut && !player.locked && player.push.lengthSq() > 0.36 ? pushed + dt : 0;
    if (pushed < PUZZLED || area.time - told < TOLD) return;
    told = area.time;
    area.game.toast('To get out: pull the handle on the door, then push forward', 5);
  });
}

/** Find standing room on the ground, without inheriting the truck's pitch or roll. */
export function groundBeside(area: Area, truck: Object3D, side: FrontSide, distance: number, along: number) {
  const { player } = area.game;
  const height = Math.max(1.2, player.head().y - player.feet().y);
  const centre = truck.getWorldPosition(new Vector3());
  const across = new Vector3().setFromMatrixColumn(truck.matrixWorld, 0).setY(0).normalize();
  const back = new Vector3(-across.z, 0, across.x);
  for (const sign of [side, -side]) {
    for (const extra of [0, 0.38, 0.75]) {
      for (const offset of [0, 0.45, -0.45, 0.9, -0.9]) {
        const at = centre.clone().addScaledVector(across, sign * (distance + extra)).addScaledVector(back, along + offset);
        const floor = area.physics.floorBelow(at, height);
        if (floor === null || Math.abs(floor - centre.y) > 0.65) continue;
        at.y = floor;
        if (area.physics.standingRoom(at, height)) return at;
      }
    }
  }
  return null;
}
