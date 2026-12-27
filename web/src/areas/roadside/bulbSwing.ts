import { Matrix4, Vector2, Vector3, type Object3D } from 'three';
import type { Area } from '../../engine/area';

const LENGTH = 0.68;
const DAMPING = 0.75;
const RATE = Math.sqrt(9.81 / LENGTH - DAMPING ** 2);
const STOP = 7;

interface Contact {
  previous: Vector3;
  world: Vector3;
  seen: number;
  pose?: Matrix4;
}

/** A ceiling pendulum and swept contacts for the head, hands and held tools. */
export function bulbSwing(area: Area, pivot: Object3D, bulb: Object3D) {
  const { player } = area.game;
  const contacts = new Map<Object3D, Contact>();
  const rest = bulb.getWorldPosition(new Vector3());
  const center = rest.clone();
  const point = new Vector3();
  const motion = new Vector3();
  const nearest = new Vector3();
  const travel = new Vector3();
  const surface = new Vector3();
  const angles = new Vector2();
  const velocity = new Vector2();
  let lastHit = -STOP;
  let clearFor = 1;
  let touching = false;
  let speed = 0;
  let source: Object3D | null = null;
  const direction = new Vector3();

  function track(object: Object3D, radius: number, hand: Object3D | null, followsSurface = false) {
    const current = nearest.subVectors(point, center);
    let contact = contacts.get(object);
    if (!contact) contacts.set(object, contact = { previous: current.clone(), world: point.clone(), seen: area.time });
    if (followsSurface && !contact.pose) {
      object.updateWorldMatrix(true, false);
      contact.pose = object.matrixWorld.clone();
    }
    const { previous, pose } = contact;
    motion.subVectors(current, previous);
    const until = motion.lengthSq() ? Math.max(0, Math.min(1, -previous.dot(motion) / motion.lengthSq())) : 0;
    const inside = current.lengthSq() < radius ** 2;
    if (inside || nearest.copy(previous).addScaledVector(motion, until).lengthSq() < radius ** 2) {
      touching = true;
      // A projected contact may slide over the same stationary prop as the bulb swings.
      if (pose) object.worldToLocal(surface.copy(point)).applyMatrix4(pose);
      const faster = travel.subVectors(point, pose ? surface : contact.world).length();
      if (faster > speed) {
        speed = faster;
        direction.copy(travel);
        source = hand;
      }
    }
    previous.subVectors(point, center);
    if (pose) {
      object.updateWorldMatrix(true, false);
      pose.copy(object.matrixWorld);
    }
    contact.world.copy(point);
    contact.seen = area.time;
  }

  area.onUpdate((dt) => {
    player.camera.getWorldPosition(point);
    const time = area.time - lastHit;
    const moving = time < STOP;
    if (!moving && angles.lengthSq()) {
      angles.set(0, 0);
      velocity.set(0, 0);
      pivot.rotation.set(0, 0, 0);
      center.copy(rest);
    }
    if (point.distanceToSquared(pivot.position) > 9) {
      if (contacts.size) contacts.clear();
      clearFor = 1;
    } else {
      if (moving) bulb.getWorldPosition(center);
      point.y += 0.07;
      touching = false;
      speed = 0;
      track(player.camera, 0.15, null); // the eyes are below the top of the head
      for (const { hold } of player.hands) {
        if (!hold.visible) continue;
        hold.getWorldPosition(point);
        track(hold, 0.085, hold);
      }
      for (const prop of player.held) {
        // Use the collider surface nearest the bulb, or the working tip for headed tools.
        if (prop.tip) prop.mesh.localToWorld(point.copy(prop.tip));
        else point.copy(prop.collider.projectPoint(center, true)?.point ?? prop.mesh.position);
        track(prop.mesh, 0.055, area.physics.handOf(prop), !prop.tip);
      }
      for (const [object, contact] of contacts) if (contact.seen !== area.time) contacts.delete(object);
      if (touching) {
        if (clearFor > 0.08 && speed > dt * 0.07) {
          const force = Math.min(1, speed / (dt * 2.8));
          direction.y = 0;
          if (direction.lengthSq() < 1e-7) direction.set(0, 0, 1);
          direction.normalize().multiplyScalar(0.25 + 1.3 * force);
          velocity.x += -direction.z;
          velocity.y += direction.x;
          velocity.clampLength(0, 1.8);
          lastHit = area.time;
          area.sound.play('bulb_tink', bulb, 1, 0.16 + 0.69 * force, 4);
          player.pulse(source, 0.12 + 0.26 * force, 35);
        }
        clearFor = 0;
      } else clearFor += dt;
    }
    if (area.time - lastHit >= STOP) return;
    const decay = Math.exp(-DAMPING * dt);
    const sin = Math.sin(RATE * dt);
    const cos = Math.cos(RATE * dt);
    const next = (angle: number, speed: number) => decay * (angle * cos + (speed + DAMPING * angle) * sin / RATE);
    const derivative = (angle: number, speed: number) => decay * (speed * cos - (DAMPING * speed + (9.81 / LENGTH) * angle) * sin / RATE);
    const { x, y } = angles;
    angles.set(next(x, velocity.x), next(y, velocity.y));
    velocity.set(derivative(x, velocity.x), derivative(y, velocity.y));
    pivot.rotation.set(angles.x, 0, angles.y);
  });
}
