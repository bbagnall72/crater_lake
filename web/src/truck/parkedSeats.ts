import { MathUtils, Vector3, type Object3D } from 'three';
import type { Area } from '../engine/area';
import { FRONT_SIDES, frontDoorAccess, groundBeside, type FrontSide } from './doorWalk';

/** Front seats in a parked truck. */
export function addSeats(area: Area, truck: Object3D, driveOff: () => boolean = () => false) {
  const { player } = area.game;
  let on: FrontSide | 0 = 0;
  let busy = false;
  let off = 0;
  const state = { get side() { return on; } };
  area.register('truck_seats', state);
  const seats = FRONT_SIDES.map((side) => area.group([side * 0.42, 1.47, -0.4], 0, truck));
  for (const seat of seats) seat.userData.windshield = true;
  const seatOf = (side: FrontSide) => seats[side < 0 ? 0 : 1];
  const turn = MathUtils.radToDeg(truck.rotation.y);
  const settle = () => {
    if (!on) return;
    const seat = seatOf(on);
    player.placeHead(seat.getWorldPosition(new Vector3()), turn);
    player.ride(seat, settle);
    off = 0;
  };
  const move = async (then: () => void) => {
    busy = true;
    await area.game.fade(then);
    busy = false;
  };
  frontDoorAccess(area, truck, () => busy ? 'busy' : on ? 'inside' : 'outside', (side, entering) => {
    if (entering) {
      if (side < 0 && driveOff()) return;
      void move(() => { on = side; settle(); });
      return;
    }
    const ground = groundBeside(area, truck, side, 1.5, -0.2);
    if (!ground) return;
    void move(() => {
      on = 0;
      player.ride(null);
      player.placeAt(ground, turn + side * 80);
    });
  });
  area.onUpdate((dt) => {
    if (busy || !on) return;
    const away = player.head().sub(seatOf(on).getWorldPosition(new Vector3()));
    off = !player.crouched && (Math.abs(away.y) > 0.26 || Math.hypot(away.x, away.z) > 0.6) ? off + dt : 0;
    if (off > 0.8) void move(settle);
  });
  return state;
}
