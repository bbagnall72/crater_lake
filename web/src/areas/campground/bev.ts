import { Group, MathUtils, Vector3 } from 'three';
import type { Area, V3 } from '../../engine/area';
import type { Hinge } from '../../engine/parts/mechanism';
import { person } from '../../objects/person';
import low from './peopleLod.json';
import model from '../../objects/bev.glb?url';
import { THINGS } from './layout';
import { FLOOR, OFFICE_DOOR } from './models/office';

const [[ox, oz, turn]] = THINGS.office;
const angle = MathUtils.degToRad(turn);
function office(x: number, z: number, y = FLOOR): V3 {
  return [ox + x * Math.cos(angle) + z * Math.sin(angle), y, oz - x * Math.sin(angle) + z * Math.cos(angle)];
}
const desk = office(0.65, -1.92);
const shelf = office(2.76, -2.17);
const threshold = new Vector3(...office(0, OFFICE_DOOR[2]));
const inside = office(0, 2.45);
const outside = office(0, 5.05);
const aisle = [inside, office(-0.2, 1.2), office(-2.85, 0.33), office(-2.85, -1.92), desk];
const porch = office(1.84, 4.92);
const scale = 0.94;
type Dock = (across: number, y: number, along: number) => V3;

/** The rod stays aimed out over the water even when Bev turns to answer. */
function tackle(area: Area, dock: Dock) {
  const rod = area.group(dock(0.42, 1.18, 11.4), THINGS.dock[0][2] - 36);
  area.mover(rod);
  const pole = new Group();
  rod.add(pole);
  area.decor({ parent: pole, cylinder: [0.007, 2.05], at: [0, 0.98, 0], color: 0x3c2f24 });
  area.decor({ parent: pole, cylinder: [0.016, 0.34], at: [0, 0, 0], color: 0x99704a });
  area.decor({ parent: pole, cylinder: [0.047, 0.065], at: [-0.055, 0, 0.045], turn: [0, 0, 90], color: 0x495253 });
  const line = area.decor({ parent: rod, cylinder: [0.0012, 1], at: [0, 0, 0], color: 0xc9d2d6, glow: 0.2 });
  const bob = area.decor({ parent: rod, ball: 0.03, at: [0, 0, 0], color: 0xd8382a, glow: 0.3 });
  const parked = new Vector3(...dock(0.91, 0.34, 11.47));
  const tip = new Vector3();
  return (grip: Vector3, progress: number) => {
    const stow = MathUtils.smoothstep(progress, 0.76, 1);
    rod.position.copy(grip).lerp(parked, stow);
    rod.rotation.y = MathUtils.degToRad(THINGS.dock[0][2] - 36 + 107 * stow);
    pole.rotation.x = 1.15 - 0.25 * progress - 0.74 * stow;
    tip.set(0, 2, 0).applyQuaternion(pole.quaternion);
    const length = MathUtils.lerp(rod.position.y + tip.y + 0.21 + 0.012 * Math.sin(area.time * 1.7), 0.14, Math.min(1, progress / 0.76));
    line.scale.y = length;
    line.position.copy(tip).y -= length / 2;
    bob.position.copy(tip).y -= length;
  };
}

export function addBev(area: Area, fishing?: { dock: Dock; talk: () => Promise<void> }) {
  const door = area.find<Hinge>('office_door');
  const dock = fishing?.dock;
  const rod = dock && tackle(area, dock);
  const start = dock ? dock(0.42, 0.17, 11.05) : desk;
  const home: V3[] = dock ? [
    dock(0.44, 0.17, 9.7), dock(0, 0.17, 0.1), [19.7, 0, 30.2], [14.6, 0, 28.6],
    [12.4, 0, 10.6], [19, 0, 6.4], [26, 0, 4.2], [29.6, 0, 0.6], office(0, 6.45, 0),
    office(0, 6.17, 0.117), office(0, 5.86, 0.234), office(0, 5.61), outside, ...aisle,
  ] : [];
  const rounds = [shelf, desk, ...aisle.slice(0, -1).reverse(), outside, porch, outside, ...aisle];
  const bearing = MathUtils.degToRad(THINGS.dock[0][2] - 58);
  let facing = fishing ? bearing : angle;
  let winding = 0, left = !fishing, talking = false;
  let pause = fishing ? 0 : 5, index = 0, opening = false, retreat = false, stride = 0.275 * scale;
  const grip = new Vector3();
  const destination = new Vector3();
  const figure = person(area, model, false, !!fishing, {
    lowDetail: low.bev, scale, reach: fishing ? 3 : 1.15,
    onReady(root) {
      const hand = root.getObjectByName('handL')!;
      return () => {
        if (!left) rod!(hand.localToWorld(grip.set(0.043, -0.055, 0.008)), winding);
      };
    },
  });
  if (fishing) figure.play('fish');
  const bev = area.character({
    who: 'owner', at: start, notices: false,
    async onTalk() {
      talking = true;
      try {
        if (fishing) await fishing.talk();
        else await area.say('bev_office_tidy_1');
      } finally { talking = false; }
    },
    drawn(anchor, body) {
      const skin = figure.drawn(anchor, body);
      return { update(dt, time, state) {
        const at = body.parent!.position;
        const player = area.game.player.feet();
        const toPlayer = Math.atan2(player.x - at.x, player.z - at.z);
        const speaking = talking || state.speaking;
        const turnTo = (yaw: number) => {
          const delta = Math.atan2(Math.sin(yaw - facing), Math.cos(yaw - facing));
          facing += MathUtils.clamp(delta, -3 * dt, 3 * dt);
          body.rotation.y = facing;
          return Math.abs(delta) < 0.14;
        };
        if (!left) {
          if (winding > 0) {
            winding = Math.min(1, winding + dt / 3.8);
            turnTo(bearing);
          } else turnTo(speaking ? toPlayer : bearing);
          skin.update(dt, time, state);
          if (winding === 1) {
            rod!(grip, 1);
            left = true;
            figure.play();
          }
          return;
        }
        const next = index < home.length ? home[index] : rounds[(index - home.length) % rounds.length];
        // Wait clear of the swing. Back out if the player enters during a crossing.
        const nearDoor = at.distanceTo(threshold) < 1.2;
        const occupied = opening && player.distanceTo(threshold) < 1.05;
        const entry = next === inside ? outside : inside;
        if (occupied && nearDoor && player.distanceToSquared(destination.set(...next)) < at.distanceToSquared(destination)) retreat = true;
        const target = retreat ? entry : next;
        const dx = target[0] - at.x, dz = target[2] - at.z;
        const distance = Math.hypot(dx, dz);
        const ahead = ((player.x - at.x) * dx + (player.z - at.z) * dz) / (distance || 1);
        const blocked = ahead > 0 && at.distanceToSquared(player) < 0.68 ** 2;
        const wait = !retreat && !nearDoor && (speaking || pause > 0 || blocked || occupied);
        pause -= dt;
        const resting = pause > 0 ? (next === desk ? angle + Math.PI : angle) : facing;
        const ready = turnTo(wait ? (speaking || blocked ? toPlayer : resting) : Math.atan2(dx, dz));
        if (opening && !door.held && (!occupied || nearDoor)) door.moveTo(1);
        if (!wait && ready && (!opening || door.value > 0.88 || retreat)) {
          const step = Math.min(distance, dt * 1.1);
          at.lerp(destination.set(...target), distance ? step / distance : 1);
          state.walking = dt > 0 ? step / dt / scale : 0;
          stride -= step;
          if (stride <= 0) {
            stride += 0.55 * scale;
            area.sound.play(`step_${area.footsteps.kindAt(at)}_${Math.random() < 0.5 ? 1 : 2}`, body.parent!, 1, 0.22, 2);
          }
          if (distance <= step && retreat) retreat = false;
          else if (distance <= step) {
            index++;
            if (target === outside || target === inside) {
              if (opening && !door.held && player.distanceTo(threshold) > 1) door.moveTo(0);
              opening = !opening;
              area.physics.setGhost(bev.mover, opening);
            }
            if (target === shelf || target === desk || target === porch) pause = fishing ? Infinity : 5;
          }
        } else stride = 0.275 * scale;
        skin.update(dt, time, state);
      } };
    },
  });
  return { bev, reel() { winding = 0.001; figure.play('reel'); } };
}
