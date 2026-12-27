import { AdditiveBlending, DoubleSide, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, Quaternion, RingGeometry, SphereGeometry, Vector3 } from 'three';
import type { Area } from '../../engine/area';
import type { Prop } from '../../engine/physics';
import { FOOT, slopeAt } from './gorge';
import { lipAt, RIVER, riverAt } from './layout';

const GRAVITY = 9.8;
/** From the middle of the river to where the water begins. */
const WATER = 7;
/** Metres a second at which the river takes things along, and where it carries them out of sight. */
const [STREAM, GONE] = [2.1, 95];
const DROPS = 26;

/** Water that is thrown up where something falls in, and the ring that runs away from it. */
export class Splash {
  private ring = new Mesh(new RingGeometry(0.72, 1, 28).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: 0xe6f0f0, transparent: true, opacity: 0, side: DoubleSide, blending: AdditiveBlending, depthWrite: false, fog: false }));
  private drops = new InstancedMesh(new SphereGeometry(1, 5, 4), new MeshBasicMaterial({ color: 0xdfeaea, fog: false }), DROPS);
  private ways = Array.from({ length: DROPS }, () => new Vector3());
  private time = 9;
  private size = 1;

  constructor(area: Area) {
    this.ring.renderOrder = 7;
    this.ring.visible = this.drops.visible = false;
    this.drops.frustumCulled = false;
    area.scene.add(this.ring, this.drops);
    area.onUpdate((dt) => this.update(dt));
  }

  /** `size` is about how many metres high it goes. */
  at(place: Vector3, size: number) {
    this.ring.position.set(place.x, RIVER + 0.12, place.z);
    this.drops.position.copy(this.ring.position);
    this.size = size;
    this.time = 0;
    this.ring.visible = this.drops.visible = true;
    const up = Math.sqrt(2 * GRAVITY * size);
    for (const way of this.ways) {
      const [a, out] = [Math.random() * Math.PI * 2, Math.random() * 0.45];
      way.set(Math.cos(a) * out, 0.45 + 0.55 * Math.random(), Math.sin(a) * out).multiplyScalar(up);
    }
  }

  private update(dt: number) {
    if (!this.ring.visible) return;
    this.time += dt;
    const { time, size } = this;
    this.ring.scale.setScalar(0.3 * size + time * (0.8 + size * 0.45));
    this.ring.material.opacity = 0.75 * Math.max(0, 1 - time / 2.6);
    const [place, turn, scale] = [new Matrix4(), new Quaternion(), new Vector3()];
    this.ways.forEach((way, i) => {
      const y = way.y * time - (GRAVITY * time * time) / 2;
      scale.setScalar(y < -0.1 ? 1e-5 : (0.05 + 0.045 * size) * (0.5 + (i % 5) * 0.2));
      scale.y *= 1.7;
      this.drops.setMatrixAt(i, place.compose(new Vector3(way.x * time, y, way.z * time), turn, scale));
    });
    this.drops.instanceMatrix.needsUpdate = true;
    if (time > 2.6) this.ring.visible = this.drops.visible = false;
  }
}

interface Fall { prop: Prop; speed: Vector3; spin: Vector3; size: number; floats: boolean; wet: boolean; quiet: number; done(): void }

/**
 * Loose things that went over the edge. From there on the way down is worked out here: they bounce off the face of the cliff,
 * roll down the slope, splash into the river, and then sink like a stone or float away like a stick.
 */
export class CliffFall {
  private falls: Fall[] = [];
  private splash: Splash;

  constructor(private area: Area) {
    this.splash = new Splash(area);
    area.onUpdate((dt) => { for (const fall of [...this.falls]) this.step(fall, Math.min(dt, 0.05)); });
  }

  has(prop: Prop) { return this.falls.some((fall) => fall.prop === prop); }

  hide(prop: Prop) {
    this.area.physics.fix(prop, Infinity);
    this.area.physics.moveTo(prop, new Vector3(0, RIVER - 3, 0));
    prop.mesh.visible = false;
  }

  show(prop: Prop) {
    this.area.physics.free(prop);
    prop.mesh.visible = true;
  }

  /** `done` is called when it is out of sight. */
  take(prop: Prop, done: () => void) {
    const [speed, spin] = [new Vector3().copy(prop.body.linvel() as Vector3), new Vector3().copy(prop.body.angvel() as Vector3)];
    const box = prop.made?.look.box ?? [0.1, 0.1, 0.1];
    this.falls.push({ prop, speed, spin, size: Math.min(...box) / 2 + 0.05, floats: prop.collider.density() < 900, wet: false, quiet: 0, done: () => { this.hide(prop); done(); } });
    this.area.physics.fix(prop, Infinity);
  }

  private step(fall: Fall, dt: number) {
    const { prop, speed, spin, size } = fall;
    const at = prop.mesh.position.clone();
    const turn = prop.mesh.quaternion.clone();
    fall.quiet -= dt;
    const finish = () => { this.falls.splice(this.falls.indexOf(fall), 1); fall.done(); };
    if (fall.wet) {
      const settle = Math.min(1, dt * 1.6);
      if (!fall.floats) speed.multiplyScalar(1 - settle).setY(-1.5);
      else {
        speed.y += ((RIVER + 0.05 - at.y) * 9 - speed.y * 3) * dt;
        speed.x += ((riverAt(at.z + 3) - at.x) * 0.3 - speed.x) * settle;
        speed.z += (STREAM - speed.z) * settle;
        spin.set(0, 0.25 * Math.sin(at.z * 0.3), 0);
        // A stick lies flat on the water.
        const along = new Vector3(0, 0, 1).applyQuaternion(turn);
        turn.premultiply(new Quaternion().setFromUnitVectors(along, along.clone().setY(along.y * (1 - settle)).normalize()));
      }
      if (at.y < RIVER - 1.2 || at.z > GONE) return finish();
    } else {
      speed.y -= GRAVITY * dt;
      const face = lipAt(at.z) + 0.25 + FOOT.out * Math.min(1, Math.max(0, at.y / FOOT.y)) ** 2;
      const shore = riverAt(at.z) - WATER;
      if (at.y > FOOT.y && at.x < face + size && speed.x < 0.6) {
        at.x = Math.max(at.x, face);
        this.bang(fall, Math.hypot(speed.x, speed.y * 0.5));
        speed.set(Math.abs(speed.x) * 0.35 + 0.9 + Math.random() * 1.3, speed.y * 0.7, speed.z * 0.8 + Math.random() - 0.5);
        spin.set(Math.random() - 0.5, Math.random() - 0.5, -0.5 - Math.random()).multiplyScalar(9);
      }
      const ground = slopeAt(at.x, at.z) + size;
      if (at.x > face && at.x < shore && at.y < ground) {
        at.y = ground;
        if (speed.y < -0.5) {
          const hard = -speed.y;
          this.bang(fall, hard);
          speed.set(Math.min(9, Math.max(speed.x * 0.8, 2.2) + hard * 0.22), hard * (0.32 + Math.random() * 0.14), speed.z * 0.8 + Math.random() - 0.5);
          spin.set(Math.random() - 0.5, Math.random() - 0.5, -1 - Math.random()).multiplyScalar(2 + hard * 0.6);
        }
      }
      if (at.y < RIVER) {
        fall.wet = true;
        this.splash.at(at, fall.floats ? 1.5 : 2.4);
        this.area.sound.play('log_splash', prop.mesh, fall.floats ? 1.55 : 1.25, 0.85, 22);
        speed.multiplyScalar(0.25);
      }
    }
    at.addScaledVector(speed, dt);
    const angle = spin.length() * dt;
    if (angle > 1e-5) turn.premultiply(new Quaternion().setFromAxisAngle(spin.clone().normalize(), angle)).normalize();
    this.area.physics.moveTo(prop, at, turn);
  }

  /** It is heard all the way up. */
  private bang(fall: Fall, hard: number) {
    if (fall.quiet > 0 || hard < 1.2) return;
    fall.quiet = 0.16;
    const loud = Math.min(1, 0.35 + hard / 14);
    const { sound } = this.area;
    if (fall.floats) sound.play('boards', fall.prop.mesh, 0.85 + Math.random() * 0.3, loud, 20);
    else {
      sound.play('log_hit', fall.prop.mesh, 1.5 + Math.random() * 0.3, loud * 0.9, 20);
      if (hard > 6) sound.play('rocks_fall', fall.prop.mesh, 1.4, 0.35, 16);
    }
  }
}
