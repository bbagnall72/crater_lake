import {
  BoxGeometry, CanvasTexture, Color, ConeGeometry, CylinderGeometry, DirectionalLight, Fog, Group, HemisphereLight,
  Mesh, MeshBasicMaterial, MeshLambertMaterial, PlaneGeometry, Scene, SphereGeometry, SRGBColorSpace, type BufferGeometry,
} from 'three';
import { ball, box, cylinder, Physics, type Material, type Prop } from './physics';

const WOOD: Material = { density: 500, bounce: 0.25, friction: 0.6 };
const METAL: Material = { density: 2500, bounce: 0.2, friction: 0.4 };
const CAN: Material = { density: 250, bounce: 0.15, friction: 0.5 };
const RUBBER: Material = { density: 300, bounce: 0.8, friction: 0.9 };

const DROP_COUNT = 10;
const MOST_DROPPED = 100;

interface Surface { x: number; z: number; halfX: number; halfZ: number; top: number; }

/** A grey roadside for checking scale, movement, grabbing and physics in the headset. No art and no puzzle. */
export class TestRoom {
  scene = new Scene();
  physics = new Physics();
  private dropped: Prop[] = [];
  private sign = document.createElement('canvas');
  private signTexture = new CanvasTexture(this.sign);

  constructor() {
    const sky = new Color(0x9fb9c4);
    this.scene.background = sky;
    this.scene.fog = new Fog(sky, 25, 90);
    this.scene.add(new HemisphereLight(0xffffff, 0x6d6a60, 2.2));
    const sun = new DirectionalLight(0xfff1d6, 2);
    sun.position.set(6, 12, 4);
    this.scene.add(sun);

    // The ground is a thick slab, so nothing can be pushed through it.
    this.physics.addFixed(this.add(new BoxGeometry(200, 1, 200), 0x7d8478, 0, -0.5, 0), box(200, 1, 200));
    this.add(new PlaneGeometry(5, 200), 0x9a948a, -4.5, 0.01, 0).rotation.x = -Math.PI / 2;
    this.addTruck(-3.6, -2.5);
    this.addTrees();
    this.addBench(0, -1.1);
    this.addSign(1.9, -2.6);
  }

  setSign(lines: string[]) {
    const { width, height } = this.sign;
    const g = this.sign.getContext('2d')!;
    g.fillStyle = '#22312f';
    g.fillRect(0, 0, width, height);
    g.fillStyle = '#f3f1e4';
    lines.forEach((line, i) => {
      g.font = `${i ? 40 : 60}px sans-serif`;
      g.fillText(line, 48, 90 + i * 66, width - 96);
    });
    this.signTexture.needsUpdate = true;
  }

  update(dt: number) {
    this.physics.update(dt);
  }

  /** Drops a batch of boxes past the bench, to see how the headset copes with many moving objects. */
  dropBoxes() {
    for (let i = 0; i < DROP_COUNT && this.dropped.length < MOST_DROPPED; i++) {
      const x = 0.4 + (i % 2) * 0.25;
      const z = -3.4 + (i % 3) * 0.1;
      this.dropped.push(this.addProp(new BoxGeometry(0.2, 0.2, 0.2), box(0.2, 0.2, 0.2), WOOD, 0xc9b27c, x, 2 + i * 0.25, z));
    }
  }

  /** Puts everything back on the bench and clears the dropped boxes. */
  reset() {
    for (const prop of this.dropped) {
      this.physics.removeProp(prop);
      this.scene.remove(prop.mesh);
      prop.mesh.geometry.dispose();
      (prop.mesh.material as MeshLambertMaterial).dispose();
    }
    this.dropped = [];
    for (const prop of this.physics.props) this.physics.sendHome(prop);
  }

  private add(geometry: BufferGeometry, color: number, x: number, y: number, z: number, parent: Group | Scene = this.scene): Mesh {
    const mesh = new Mesh(geometry, new MeshLambertMaterial({ color }));
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  }

  private addSolidBox(width: number, height: number, depth: number, color: number, x: number, y: number, z: number, parent?: Group) {
    this.physics.addFixed(this.add(new BoxGeometry(width, height, depth), color, x, y, z, parent), box(width, height, depth));
  }

  private addTruck(x: number, z: number) {
    const truck = new Group();
    truck.position.set(x, 0, z);
    this.scene.add(truck);
    this.addSolidBox(1.8, 0.6, 4.8, 0xb0b0ac, 0, 0.75, 0, truck);
    this.addSolidBox(1.7, 0.75, 1.5, 0xc4c4c0, 0, 1.42, -0.1, truck);
    this.addSolidBox(1.6, 0.12, 1.4, 0xc4c4c0, 0, 1.11, 1.6, truck);
    for (const side of [-0.9, 0.9]) {
      for (const end of [-1.5, 1.5]) this.add(new CylinderGeometry(0.38, 0.38, 0.25, 20), 0x55585a, side, 0.38, end, truck).rotation.z = Math.PI / 2;
    }
  }

  private addTrees() {
    for (let i = 0; i < 40; i++) {
      // Spaced by the golden angle, so the trees look scattered but are the same on every visit.
      const angle = i * 2.4;
      const distance = 11 + i * 0.9;
      const x = Math.cos(angle) * distance;
      const z = Math.sin(angle) * distance;
      if (Math.abs(x + 4.5) < 4) continue; // keep the road clear
      const height = 5 + (i % 5);
      this.physics.addFixed(this.add(new CylinderGeometry(0.15, 0.22, 1.5, 8), 0x77716a, x, 0.75, z), cylinder(0.2, 1.5));
      this.add(new ConeGeometry(1.5, height, 8), 0x687267, x, 1.2 + height / 2, z);
    }
  }

  private addBench(x: number, z: number) {
    const top = 0.85;
    this.addSolidBox(1.3, 0.06, 0.55, 0xa39d92, x, top - 0.03, z);
    for (const side of [-0.55, 0.55]) this.addSolidBox(0.08, top - 0.06, 0.45, 0x8d877d, x + side, (top - 0.06) / 2, z);
    const crate = 0.14;
    const crateAt = (dx: number, level: number) => this.addProp(new BoxGeometry(crate, crate, crate), box(crate, crate, crate), WOOD, 0xd98032, x + dx, top + crate * (level + 0.5), z);
    crateAt(-0.45, 0);
    crateAt(-0.45, 1);
    crateAt(-0.25, 0);
    this.addProp(new CylinderGeometry(0.025, 0.025, 0.14, 12), cylinder(0.025, 0.14), METAL, 0xe8e4d4, x, top + 0.07, z);
    this.addProp(new SphereGeometry(0.06, 24, 16), ball(0.06), RUBBER, 0x3f7fa6, x + 0.18, top + 0.06, z);
    this.addProp(new BoxGeometry(0.2, 0.28, 0.12), box(0.2, 0.28, 0.12), CAN, 0xb4493c, x + 0.42, top + 0.14, z);
  }

  private addProp(geometry: BufferGeometry, shape: ReturnType<typeof box>, material: Material, color: number, x: number, y: number, z: number): Prop {
    return this.physics.addProp(this.add(geometry, color, x, y, z), shape, material);
  }

  private addSign(x: number, z: number) {
    this.sign.width = 1024;
    this.sign.height = 720;
    this.signTexture.colorSpace = SRGBColorSpace;
    const board = new Mesh(new PlaneGeometry(1.6, 1.125), new MeshBasicMaterial({ map: this.signTexture }));
    board.position.set(x, 1.55, z);
    board.rotation.y = -0.6;
    this.scene.add(board);
    this.physics.addFixed(this.add(new CylinderGeometry(0.04, 0.04, 1.05, 10), 0x77716a, x, 0.525, z), cylinder(0.04, 1.05));
  }
}
