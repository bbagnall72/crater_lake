import { Mesh, MeshBasicMaterial, BoxGeometry, Vector3, type Object3D } from 'three';
import type { Area } from '../../engine/area';
import type { Hinge } from '../../engine/parts';
import { DOOR_OPEN, DriverDoorWalk } from '../../truck/doorWalk';

/** Where the head of somebody on a front seat is: metres to the side, up and back, from the middle of the truck. */
const HEAD = { x: 0.42, y: 1.47, z: -0.4 };
/** Where one stands to get in, and is put down again. */
const BESIDE = { x: 1.5, z: -0.2 };
/** The opening of a front door, for feet. */
const SILL = { from: 0.7, to: 1.42, front: -0.95, back: 0.35 };
/** A door is open enough to get in. */
/** Seconds of walking against the seat to get in, and against the door to get out. */
const [IN, OUT] = [0.22, 0.45];
/** Metres to the side from which a hand is out of the truck, and how much it then has to point away: 1 is straight. */
const [PAST, AWAY] = [0.7, 0.35];
/** Further off than this, somebody has stood up or put the headset on somebody else. */
const [HIGH, WIDE] = [0.26, 0.6];

/**
 * The front seats of the parked truck. With a door open, whoever walks on into the truck sits down, and whoever walks toward
 * the door gets out again. `free` says whether a side can be sat on now.
 */
export function addSeats(area: Area, truck: Object3D, driveOff: () => boolean) {
  const { player } = area.game;
  const driverWalk = new DriverDoorWalk(player, truck);
  let on: -1 | 1 | 0 = 0;
  let [busy, pushed, off] = [false, 0, 0];
  const state = { get side() { return on; } };
  area.register('truck_seats', state);

  const doorOf = (side: -1 | 1) => area.find<Hinge>(side < 0 ? 'truck_door_front_left' : 'truck_door_front_right');
  const seats = ([-1, 1] as const).map((side) => ({ side, place: area.group([side * HEAD.x, HEAD.y, HEAD.z], 0, truck) }));
  for (const { place } of seats) place.userData.windshield = true;
  const seatOf = (side: number) => seats.find((s) => s.side === side)!.place;

  const settle = () => {
    if (!on) return;
    player.placeHead(seatOf(on).getWorldPosition(new Vector3()), 0);
    player.ride(seatOf(on), settle);
    off = 0;
  };
  const move = async (then: () => void) => {
    if (busy) return;
    busy = true;
    driverWalk.reset();
    await area.game.fade(then);
    [busy, pushed] = [false, 0];
  };
  const getIn = (side: -1 | 1) => {
    if (side < 0 && driveOff()) return;
    return move(() => { on = side; settle(); });
  };
  const getOut = () => {
    const side = on as -1 | 1;
    const door = doorOf(side);
    if (door.value < DOOR_OPEN) door.moveTo(1);
    return move(() => {
      on = 0;
      player.ride(null);
      player.placeAt(truck.localToWorld(new Vector3(side * BESIDE.x, 0, BESIDE.z)), side < 0 ? -80 : 80);
    });
  };

  area.onUpdate((dt) => {
    const driverOpen = !busy && doorOf(-1).value > DOOR_OPEN;
    const direction = driverOpen ? (on === -1 ? -1 : !on && driverWalk.beside() ? 1 : 0) : 0;
    if (driverWalk.update(dt, direction)) {
      if (direction < 0) void getOut();
      else void getIn(-1);
      return;
    }
    if (busy) return;
    const { push } = player;
    if (on) {
      pushed = on > 0 && push.x > 0.6 ? pushed + dt : 0;
      if (pushed > OUT) return void getOut();
      const away = player.head().sub(seatOf(on).getWorldPosition(new Vector3()));
      off = !player.crouched && (Math.abs(away.y) > HIGH || Math.hypot(away.x, away.z) > WIDE) ? off + dt : 0;
      if (off > 0.8) void move(settle);
      return;
    }
    const at = truck.worldToLocal(player.feet());
    const side = at.x < 0 ? -1 : 1;
    const inside = Math.abs(at.x) > SILL.from && Math.abs(at.x) < SILL.to && at.z > SILL.front && at.z < SILL.back;
    pushed = side > 0 && inside && push.x < -0.6 && doorOf(side).value > DOOR_OPEN ? pushed + dt : 0;
    if (pushed > IN) void getIn(1);
  });

  // The same by pointing at a seat, or at the door from inside.
  const unseen = new MeshBasicMaterial({ visible: false });
  for (const { side } of seats) {
    const seat = new Mesh(new BoxGeometry(0.5, 0.75, 0.55), unseen);
    seat.position.set(side * 0.42, 1.0, -0.2);
    const door = new Mesh(new BoxGeometry(0.06, 0.4, 0.8), unseen);
    door.position.set(side * 0.86, 1.0, -0.35);
    truck.add(seat, door);
    area.selectable({ name: `sit_${side < 0 ? 'driver' : 'passenger'}`, object: seat, label: 'Get in', range: 2.4, enabled: () => !on && !busy && doorOf(side).value > DOOR_OPEN, action: () => void getIn(side) });
    /** A hand that already reaches out through the window or the open door only has to point away from the truck. */
    const aimed = (from: Vector3, way: Vector3) => {
      const [at, to] = [truck.worldToLocal(from.clone()), way.clone().transformDirection(truck.matrixWorld.clone().invert())];
      return at.x * side > PAST && to.x * side > AWAY ? 0.4 : null;
    };
    area.selectable({ aimed, name: `get_out_${side < 0 ? 'driver' : 'passenger'}`, object: door, label: 'Get out', range: 1.4, enabled: () => on === side && !busy, action: () => void getOut() });
  }
  return state;
}
