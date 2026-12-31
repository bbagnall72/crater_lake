import RAPIER, { type ColliderDesc } from '@dimforge/rapier3d-compat';
import { BufferGeometry, Color, Group, Mesh, Quaternion, Vector3 } from 'three';
import type { Area } from '../../engine/area';
import { listen } from '../../engine/knock';
import { litPaint } from '../../engine/paint';
import { box, METAL, RUBBER, type Prop } from '../../engine/physics';
import type { V3 } from '../../engine/shapes';
import { axle, frame, wheel, YELLOW } from './models/bike';

const bikes = [
  [-57.6, -20, 20, YELLOW], [-24.6, 4.2, 90, 0xc72729],
  [-23.6, 4.45, 82, 0x139d94], [-36.1, -32.7, -12, 0xff6515],
];

export function* addBikes(area: Area, dark: boolean) {
  const metal = litPaint(undefined, dark ? 0.06 : 0.8);
  const chassis = frame().build();
  yield 'bike frame';
  const tyre = wheel().build();
  yield 'bike wheels';
  const enamel = chassis.attributes.gloss;
  for (const [x, z, turn, tint] of bikes) {
    // Share every buffer except the paint colours.
    const geometry = new BufferGeometry();
    geometry.setIndex(chassis.index);
    for (const [key, attribute] of Object.entries(chassis.attributes)) geometry.setAttribute(key, attribute);
    const colors = chassis.attributes.color.clone();
    const paint = new Color(tint);
    for (let i = 0; i < colors.count; i++) {
      if (enamel.getX(i) === 0.5) colors.setXYZ(i, paint.r, paint.g, paint.b);
    }
    geometry.setAttribute('color', colors);
    const bike = new Group();
    bike.add(new Mesh(geometry, metal));
    const wheels = [-axle, axle].map((x) => {
      const mesh = new Mesh(tyre, metal);
      mesh.position.set(x, 0.37, 0);
      bike.add(mesh);
      return mesh;
    });
    bike.position.set(x, 0, z);
    bike.rotation.set(-0.1, turn * Math.PI / 180, 0, 'YXZ');
    area.scene.add(bike);
    const prop = chassisBody(area, bike);
    prop.name = 'bicycle-' + tint.toString(16);
    prop.tag = 'bicycle';
    secondHand(area, prop);
    // The first world step registers the compound colliders and wakes their body.
    let parking = true;
    const previous = area.game.player.hands.map(() => new Vector3());
    const spin = [0, 0];
    const forward = new Vector3();
    area.onUpdate((dt) => {
      if (parking) {
        parking = false;
        if (!prop.taken) prop.body.sleep();
      }
      if (!dt || !bike.visible) return;
      const upright = 1 - 2 * (bike.quaternion.x ** 2 + bike.quaternion.z ** 2);
      area.game.player.hands.forEach((hand, i) => {
        if (!hand.source) return;
        const at = hand.hold.getWorldPosition(new Vector3());
        const speed = at.clone().sub(previous[i]).divideScalar(dt);
        previous[i].copy(at);
        if (prop.held || hand.carrying || hand.grip || speed.lengthSq() > 36 || at.distanceToSquared(bike.position) > 1.6) return;
        const local = bike.worldToLocal(at.clone());
        if (upright < 0.5) {
          wheels.forEach((wheel, j) => {
            const r = local.clone().sub(wheel.position);
            if (Math.abs(r.z) < 0.09 && Math.abs(Math.hypot(r.x, r.y) - 0.34) < 0.08) {
              spin[j] = r.cross(speed.clone().applyQuaternion(bike.quaternion.clone().invert())).z / 0.12;
            }
          });
        } else if (speed.lengthSq() > 0.16 && [prop.collider, ...prop.walls!].some((c) => c.projectPoint(at, true)!.isInside)) {
          prop.body.applyImpulseAtPoint(speed.multiplyScalar(2.5), at, true);
        }
      });
      const rolling = upright > 0.9 && bike.position.y < 0.05 && !prop.body.isSleeping();
      if (!rolling && !spin[0] && !spin[1]) return;
      forward.set(1, 0, 0).applyQuaternion(bike.quaternion);
      wheels.forEach((wheel, i) => {
        if (rolling) spin[i] = -forward.dot(prop.body.linvel() as Vector3) / 0.37;
        wheel.rotation.z += spin[i] * dt;
        spin[i] = Math.abs(spin[i]) < 0.03 ? 0 : spin[i] * Math.exp(-dt * 2);
      });
    });
    yield 'parked bike';
  }
}

function chassisBody(area: Area, bike: Group) {
  const physics = area.physics;
  const metal = { ...METAL, bounce: 0.08 };
  const prop = physics.addProp(bike, box(0.59, 0.063, 0.06).setTranslation(0.02, 0.755, 0)
    .setRotation(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), 0.48)), metal);
  prop.collider.setMass(3);
  prop.walls = [];
  const part = (shape: ColliderDesc, at: V3, mass: number, rubber = false) => {
    physics.addHead(prop, shape, new Vector3(...at), rubber ? { ...RUBBER, bounce: 0.09 } : metal);
    prop.head!.setMass(mass);
    prop.walls!.push(prop.head!);
  };
  part(box(0.27, 0.05, 0.12), [-0.31, 0.964, 0], 0.6);
  part(box(0.06, 0.05, 0.78), [0.27, 1.035, 0], 1);
  listen(area, prop, 'tool');
  part(box(0.56, 0.07, 0.07).setRotation(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), 0.91)), [0.045, 0.56, 0], 3);
  part(box(0.07, 0.07, 0.32), [-0.15, 0.325, 0], 1.2);
  part(RAPIER.ColliderDesc.ball(0.019), [-0.32, 0.044, -0.25], 0.2);
  for (const x of [-axle, axle]) {
    part(RAPIER.ColliderDesc.cylinder(0.031, 0.367).setRotation(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2)),
      [x, 0.37, 0], 2.5, true);
  }
  // Both tyres share a sound cooldown. The walls list keeps all parts within grabbing reach.
  const main = prop.collider;
  prop.collider = prop.walls[prop.walls.length - 2];
  listen(area, prop, 'ball');
  prop.collider = main;
  prop.head = undefined;
  prop.body.recomputeMassPropertiesFromColliders();
  prop.body.sleep();
  return prop;
}

// Swing around the first grip as the second hand moves.
function secondHand(area: Area, prop: Prop) {
  area.handles.push({
    meshes: [], click() {},
    distance(at) {
      if (!prop.held) return Infinity;
      return Math.min(...[prop.collider, ...prop.walls!].map((c) => at.distanceTo(c.projectPoint(at, true)!.point as Vector3)));
    },
    grab(hand) {
      const carry = area.game.player.hands.find((h) => h.carrying?.prop === prop)?.carrying;
      if (!carry) return { update() {}, release() {} };
      const direction = () => carry.hand.worldToLocal(hand.getWorldPosition(new Vector3())).normalize();
      const start = direction();
      const turn = carry.turn.clone();
      const offset = carry.offset.clone();
      return {
        update() {
          const rotation = new Quaternion().setFromUnitVectors(start, direction());
          carry.turn.copy(rotation).multiply(turn);
          carry.offset.copy(offset).applyQuaternion(rotation);
        },
        release() {},
      };
    },
  });
}
