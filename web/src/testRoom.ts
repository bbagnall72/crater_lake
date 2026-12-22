import {
  BoxGeometry, CanvasTexture, Color, ConeGeometry, CylinderGeometry, DirectionalLight, Fog, Group, HemisphereLight,
  Mesh, MeshBasicMaterial, MeshLambertMaterial, PlaneGeometry, Scene, SRGBColorSpace, Vector3, type BufferGeometry,
} from 'three';

const GRAVITY = 9.8;

export interface Prop {
  mesh: Mesh;
  velocity: Vector3;
  /** Half the prop's height: how far its centre rests above a surface. */
  rest: number;
  held: boolean;
}

/** The top of something a dropped prop can land on. */
interface Surface { x: number; z: number; halfX: number; halfZ: number; top: number; }

/** A grey roadside for checking scale, movement and grabbing in the headset. No art and no puzzle. */
export class TestRoom {
  scene = new Scene();
  props: Prop[] = [];
  private surfaces: Surface[] = [];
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

    this.addFlat(200, 200, 0x7d8478, 0, 0);
    this.addFlat(5, 200, 0x9a948a, -4.5, 0.01);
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
    for (const prop of this.props) {
      if (prop.held) continue;
      const { position } = prop.mesh;
      const wasAt = position.y;
      prop.velocity.y -= GRAVITY * dt;
      position.addScaledVector(prop.velocity, dt);
      const floor = this.floorUnder(position, wasAt - prop.rest) + prop.rest;
      if (position.y <= floor) {
        position.y = floor;
        prop.velocity.set(0, 0, 0);
      }
    }
  }

  /** The highest surface below something whose underside was at `from`. */
  private floorUnder(at: Vector3, from: number): number {
    let top = 0;
    for (const s of this.surfaces) {
      const inside = Math.abs(at.x - s.x) < s.halfX && Math.abs(at.z - s.z) < s.halfZ;
      if (inside && s.top <= from + 0.03) top = Math.max(top, s.top);
    }
    return top;
  }

  private add(geometry: BufferGeometry, color: number, x: number, y: number, z: number, parent: Group | Scene = this.scene): Mesh {
    const mesh = new Mesh(geometry, new MeshLambertMaterial({ color }));
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  }

  private addFlat(width: number, depth: number, color: number, x: number, y: number) {
    this.add(new PlaneGeometry(width, depth), color, x, y, 0).rotation.x = -Math.PI / 2;
  }

  private addTruck(x: number, z: number) {
    const truck = new Group();
    truck.position.set(x, 0, z);
    this.scene.add(truck);
    this.add(new BoxGeometry(1.8, 0.6, 4.8), 0xb0b0ac, 0, 0.75, 0, truck);
    this.add(new BoxGeometry(1.7, 0.75, 1.5), 0xc4c4c0, 0, 1.42, -0.1, truck);
    this.add(new BoxGeometry(1.6, 0.12, 1.4), 0xc4c4c0, 0, 1.11, 1.6, truck);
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
      this.add(new CylinderGeometry(0.15, 0.22, 1.5, 8), 0x77716a, x, 0.75, z);
      this.add(new ConeGeometry(1.5, height, 8), 0x687267, x, 1.2 + height / 2, z);
    }
  }

  private addBench(x: number, z: number) {
    const top = 0.85;
    this.add(new BoxGeometry(1.3, 0.06, 0.55), 0xa39d92, x, top - 0.03, z);
    for (const side of [-0.55, 0.55]) this.add(new BoxGeometry(0.08, top - 0.06, 0.45), 0x8d877d, x + side, (top - 0.06) / 2, z);
    this.surfaces.push({ x, z, halfX: 0.65, halfZ: 0.275, top });
    this.addProp(new BoxGeometry(0.14, 0.14, 0.14), 0xd98032, 0.14, x - 0.4, top, z);
    this.addProp(new CylinderGeometry(0.025, 0.025, 0.14, 12), 0xe8e4d4, 0.14, x, top, z);
    this.addProp(new BoxGeometry(0.2, 0.28, 0.12), 0xb4493c, 0.28, x + 0.4, top, z);
  }

  private addProp(geometry: BufferGeometry, color: number, height: number, x: number, top: number, z: number) {
    const mesh = this.add(geometry, color, x, top + height / 2, z);
    this.props.push({ mesh, velocity: new Vector3(), rest: height / 2, held: false });
  }

  private addSign(x: number, z: number) {
    this.sign.width = 1024;
    this.sign.height = 640;
    this.signTexture.colorSpace = SRGBColorSpace;
    const board = new Mesh(new PlaneGeometry(1.6, 1), new MeshBasicMaterial({ map: this.signTexture }));
    board.position.set(x, 1.55, z);
    board.rotation.y = -0.6;
    this.scene.add(board);
    this.add(new CylinderGeometry(0.04, 0.04, 1.05, 10), 0x77716a, x, 0.525, z);
  }
}
