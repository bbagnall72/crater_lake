import { Group, MathUtils, Mesh, MeshStandardMaterial, Quaternion, Vector3 } from 'three';
import type { Area, V3 } from '../../engine/area';
import type { Hinge } from '../../engine/parts/mechanism';
import { person } from '../../objects/person';
import low from './peopleLod.json';
import model from '../../objects/bev.glb?url';
import { THINGS } from './layout';
import call from '../../sounds/campground/camp_reveille.mp3?url';
import { bugle, BUGLE_GRIP } from './models/bugle';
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

const bugleRest = new Quaternion().setFromAxisAngle(new Vector3(1, 0.46, 0).normalize(), 1.34);
const playingAngle = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -0.08);

function rotateBone(bone: Group, child: Group, at: Vector3, target: Vector3) {
  const from = child.getWorldPosition(new Vector3()).sub(at).normalize();
  const to = target.clone().sub(at).normalize();
  const world = new Quaternion().setFromUnitVectors(from, to).multiply(bone.getWorldQuaternion(new Quaternion()));
  bone.quaternion.copy(bone.parent!.getWorldQuaternion(new Quaternion()).invert().multiply(world));
  bone.updateWorldMatrix(false, true);
}

export function addBev(area: Area, fishing?: { dock: Dock; talk: () => Promise<void> }, tent?: V3) {
  const door = area.find<Hinge>('office_door');
  const dock = fishing?.dock;
  const rod = dock && tackle(area, dock);
  const start: V3 = dock ? dock(0.42, 0.17, 11.05) : tent ? [tent[0] + 1.5, 0, tent[2] + 3.5] : desk;
  const approach: V3[] = [
    [12.4, 0, 10.6], [19, 0, 6.4], [26, 0, 4.2], [29.6, 0, 0.6], office(0, 6.45, 0),
    office(0, 6.17, 0.117), office(0, 5.86, 0.234), office(0, 5.61), outside, ...aisle,
  ];
  const home: V3[] = dock ? [
    dock(0.44, 0.17, 9.7), dock(0, 0.17, 0.1), [19.7, 0, 30.2], [14.6, 0, 28.6], ...approach,
  ] : tent ? [[-24, 0, -31.4], [-14, 0, -31], [-12.6, 0, -10], [-11, 0, 11.2], ...approach] : [];
  const wakeFacing = tent ? Math.atan2(tent[0] - start[0], tent[2] - start[2]) : 0;
  let raise = 0, lift = 0, playing = false, finished = !tent;
  let buglePose: (() => void) | undefined;
  /** Nobody talks and blows at the same time: her first word ends the call at once. */
  let hush = () => {};
  const emitter = tent && area.group([start[0], 1.47, start[2]]);
  const rounds = [shelf, desk, ...aisle.slice(0, -1).reverse(), outside, porch, outside, ...aisle];
  const bearing = MathUtils.degToRad(THINGS.dock[0][2] - 58);
  let facing = fishing ? bearing : tent ? wakeFacing : angle;
  let winding = 0, left = !fishing, talking = false;
  let pause = fishing || tent ? 0 : 5, index = 0, opening = false, retreat = false, stride = 0.275 * scale;
  const grip = new Vector3();
  const destination = new Vector3();
  const figure = person(area, model, false, !!fishing, {
    lowDetail: low.bev, scale, reach: fishing ? 3 : 1.15,
    onReady(root) {
      const hand = root.getObjectByName('handL') as Group;
      if (tent) {
        const upper = root.getObjectByName('armL') as Group;
        const forearm = root.getObjectByName('lowerL') as Group;
        const fingers = root.getObjectByName('digitsL') as Group;
        const head = root.getObjectByName('head')!;
        const chest = root.getObjectByName('chest')!;
        const horn = new Mesh(bugle().build(), new MeshStandardMaterial({
          vertexColors: true, metalness: 0.34, roughness: 0.28, emissive: 0x321b05, emissiveIntensity: 0.23,
        }));
        const hornGrip = new Vector3(...BUGLE_GRIP);
        const cheek = head.scale.x;
        const chestDepth = chest.scale.z;
        const restRotation = new Quaternion();
        const restPosition = hornGrip.clone().negate().applyQuaternion(bugleRest).add(new Vector3(0.026, -0.046, 0.006));
        const hornRotation = new Quaternion();
        const mouth = new Vector3();
        const target = new Vector3();
        const shoulder = new Vector3(), elbow = new Vector3(), wrist = new Vector3();
        const direction = new Vector3(), pole = new Vector3();
        hand.add(horn);
        buglePose = () => {
          const blend = MathUtils.smoothstep(lift, 0, 1);
          const pulse = playing ? Math.max(0, Math.sin(area.time * 4.8)) : 0;
          chest.scale.z = chestDepth * (1 + 0.035 * pulse);
          head.scale.x = cheek * (1 + 0.037 * pulse);
          if (blend === 0) {
            horn.position.copy(restPosition);
            horn.quaternion.copy(bugleRest);
            return;
          }
          head.getWorldQuaternion(hornRotation).multiply(playingAngle);
          head.localToWorld(mouth.set(0, -0.012, 0.108));
          upper.getWorldPosition(shoulder);
          forearm.getWorldPosition(elbow);
          hand.getWorldPosition(wrist);
          target.copy(hornGrip).multiplyScalar(scale).applyQuaternion(hornRotation).add(mouth);
          target.x += 0.028 * Math.cos(facing) + 0.035 * Math.sin(facing);
          target.z += 0.035 * Math.cos(facing) - 0.028 * Math.sin(facing);
          target.y -= 0.032;
          target.lerpVectors(wrist, target, blend);
          const upperLength = shoulder.distanceTo(elbow), lowerLength = elbow.distanceTo(wrist);
          direction.subVectors(target, shoulder).normalize();
          const distance = Math.min(shoulder.distanceTo(target), upperLength + lowerLength - 0.001);
          const along = (upperLength ** 2 + distance ** 2 - lowerLength ** 2) / (2 * distance);
          pole.set(Math.cos(facing), -1.4, -Math.sin(facing));
          pole.addScaledVector(direction, -pole.dot(direction)).normalize();
          elbow.copy(shoulder).addScaledVector(direction, along)
            .addScaledVector(pole, Math.sqrt(Math.max(0, upperLength ** 2 - along ** 2)));
          rotateBone(upper, forearm, shoulder, elbow);
          rotateBone(forearm, hand, elbow, target);
          hand.getWorldPosition(wrist);
          direction.set(0, 0.045, 0.075).applyQuaternion(hornRotation).add(wrist);
          fingers.getWorldPosition(target).lerp(direction, blend);
          rotateBone(hand, fingers, wrist, target);
          hand.getWorldQuaternion(restRotation).multiply(bugleRest);
          restRotation.slerp(hornRotation, blend);
          horn.quaternion.copy(hand.getWorldQuaternion(horn.quaternion).invert().multiply(restRotation));
          horn.position.lerpVectors(restPosition, hand.worldToLocal(mouth), blend);
        };
      }
      return () => {
        if (!left) rod!(hand.localToWorld(grip.set(0.043, -0.055, 0.008)), winding);
      };
    },
  });
  if (fishing) figure.play('fish');
  const bev = area.character({
    who: 'owner', at: start, notices: false,
    async onTalk() {
      hush();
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
        if (speaking) hush();
        const turnTo = (yaw: number) => {
          const delta = Math.atan2(Math.sin(yaw - facing), Math.cos(yaw - facing));
          facing += MathUtils.clamp(delta, -3 * dt, 3 * dt);
          body.rotation.y = facing;
          return Math.abs(delta) < 0.14;
        };
        if (!finished) {
          turnTo(playing || raise > 0 ? wakeFacing : toPlayer);
          skin.update(dt, time, state);
          lift = MathUtils.lerp(lift, raise, 1 - Math.exp(-8 * dt));
          buglePose?.();
          return;
        }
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
        buglePose?.();
      } };
    },
  });
  if (tent && emitter) void (async () => {
    const recording = area.sound.load(call);
    let gone = false;
    area.onLeave(() => { gone = true; });
    await area.wait(2.2);
    raise = 1;
    await area.wait(0.65);
    const clip = await recording;
    if (gone) return;
    area.mark('reveille');
    if (clip) {
      playing = true;
      let loud: AudioParam | undefined;
      const stop = area.sound.speak(clip, emitter, 1, 0.82, 6, true, (gain) => { loud = gain; });
      hush = () => {
        loud?.setValueAtTime(0, 0);
        stop();
        playing = false;
        hush = () => {};
      };
      area.onLeave(() => hush());
      const over = area.time + clip.duration;
      await area.until(() => !playing || area.time >= over);
      hush();
    }
    raise = 0.72;
    const limit = area.time + 20;
    await area.until(() => {
      const feet = area.game.player.feet();
      return area.time >= limit || Math.abs(feet.x - tent[0]) > 2.55 || Math.abs(feet.z - tent[2]) > 2.8;
    });
    await area.say('bev_reveille');
    raise = 0;
    await area.wait(0.68);
    lift = 0;
    finished = true;
    area.remark('morning');
  })();
  return { bev, reel() { winding = 0.001; figure.play('reel'); } };
}
