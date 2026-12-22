import type { Collider } from '@dimforge/rapier3d-compat';
import { CylinderGeometry, DirectionalLight, Group, Mesh, MeshLambertMaterial, Object3D } from 'three';
import type { Area, SolidLook } from '../../engine/area';
import { FOOT_RADIUS, RAIL, TOP, TOP_RADIUS, WINDS } from './flight';

/**
 * Everything outside the basket. The basket stays where it is and this group moves the other way, so that ropes, knots
 * and loose things in the basket behave as on firm ground. What the player can bump into is solid only while landed.
 */
export class Scenery {
  world: Group;
  private solids: Collider[] = [];
  private ribbons: Group[] = [];

  constructor(private area: Area) {
    this.world = area.group();
    const sun = new DirectionalLight(0xfff1d6, 1.8);
    sun.position.set(6, 12, 4);
    area.scene.add(sun);
    this.field();
    this.mountain();
    this.windSigns();
    area.onUpdate(() => this.ribbons.forEach((r, i) => { r.rotation.z = Math.sin(area.time * 1.7 + i) * 0.12; }));
  }

  /** The balloon has left: nothing out there can be touched any more. */
  leaveGround() {
    this.solids.forEach((c) => this.area.physics.removeCollider(c));
    this.solids = [];
  }

  /** Makes the mountain top solid, now that the world has come to rest under the basket. */
  arrive() {
    const { x, y, z } = TOP;
    this.block([26, 1, 26], [x, y - 0.5, z]);
    for (const side of [-1, 1]) {
      this.block([26, 3, 0.2], [x, y + 1.5, z + side * 12]);
      this.block([0.2, 3, 26], [x + side * 12, y + 1.5, z]);
    }
    this.block([5, 5, 7], [x + 11, y + 2.5, z]);
    this.block([RAIL.half * 2, 1, 0.2], [x, y + 0.5, RAIL.z]);
  }

  private block(box: [number, number, number], at: [number, number, number]) {
    const place = new Object3D();
    place.position.set(...at);
    this.world.add(place);
    this.solids.push(this.area.makeSolid(place, { box }));
  }

  private solid(look: SolidLook) {
    const mesh = this.area.decor({ parent: this.world, ...look });
    this.solids.push(this.area.makeSolid(mesh, look));
  }

  private cone(top: number, bottom: number, height: number, at: [number, number, number], color: number) {
    const mesh = new Mesh(new CylinderGeometry(top, bottom, height, 28), new MeshLambertMaterial({ color, flatShading: true }));
    mesh.position.set(...at);
    this.world.add(mesh);
  }

  private field() {
    const { area, world } = this;
    this.solid({ box: [1100, 1, 1100], at: [0, -0.5, 0], color: 0x7f8a70 });
    // The road, freshly painted, and why it cannot be used.
    area.decor({ parent: world, box: [3.4, 0.03, 50], at: [13, 0, -20], color: 0x77736c });
    area.decor({ parent: world, box: [3.4, 0.04, 12], at: [13, 0, -8], color: 0xd98cab });
    for (const x of [11.5, 14.5]) this.solid({ box: [0.1, 1.1, 0.1], at: [x, 0.55, -1], color: 0x9a8f80 });
    this.solid({ box: [3.3, 0.2, 0.06], at: [13, 1, -1], color: 0xd2563f });
    area.sign({ parent: world, at: [13, 1.5, -0.95], width: 2.4, height: 0.7, paper: '#d8cdb0', ink: '#7a1f14', line: 0.2, centred: true }, 'OBSERVATORY ROAD\nCLOSED FOR PAINTING');
    // The ticket hut.
    this.solid({ box: [1.8, 2.2, 1.4], at: [-5, 1.1, -5], color: 0xb39a78 });
    area.sign({ parent: world, at: [-5, 1.55, -4.28], width: 1.6, height: 0.8, paper: '#f0e6c8', ink: '#2d2a26', line: 0.17, centred: true }, 'BALLOON RIDES\nPilot back in 5 minutes');
    area.decor({ parent: world, cylinder: [0.05, 6], at: [5.5, 3, -6], color: 0x9a9a9a });
    // The lake is exactly round.
    area.decor({ parent: world, cylinder: [55, 0.06], at: [-95, 0, -45], color: 0x5d8296 });
    for (let i = 0; i < 9; i++) {
      const [x, z] = [-22 - (i % 3) * 7, 14 + Math.floor(i / 3) * 9];
      area.decor({ parent: world, box: [4, 3, 5], at: [x, 1.5, z], color: [0xd9cdbb, 0xc9b9b5, 0xb9c6c0][i % 3] });
    }
    const before = area.scene.children.length;
    const trees: [number, number][] = [];
    for (let i = 0; i < 260; i++) {
      const [x, z] = [-40 + ((i * 37.7) % 180), 50 - ((i * 23.3) % 260)];
      const road = Math.abs(x - 13) < 4 && z > -46;
      if (Math.hypot(x, z) > 24 && Math.hypot(x - TOP.x, z - TOP.z) > FOOT_RADIUS + 2 && !road && x > -34) trees.push([x, z]);
    }
    area.trees(trees, { solid: false, color: 0x5d7058 });
    for (const mesh of area.scene.children.slice(before)) world.add(mesh);
    for (const [x, z, size] of [[-120, -210, 60], [170, -190, 70], [190, -40, 50], [-30, -260, 55]]) {
      area.decor({ parent: world, ball: size, at: [x, -size * 0.55, z], color: 0x71806f });
    }
  }

  private mountain() {
    const { area, world } = this;
    const { x, y, z } = TOP;
    this.cone(TOP_RADIUS, FOOT_RADIUS, y, [x, y / 2, z], 0x8d8a82);
    area.decor({ parent: world, cylinder: [5, 0.06], at: [x, y, z], color: 0xd8d2bd });
    area.decor({ parent: world, box: [8, 0.05, 1.4], at: [x + 5, y + 0.01, z], color: 0xb8ae98 });
    // The rail to hook, painted so that it is seen from afar.
    for (let i = 0; i < 7; i++) {
      const at = -RAIL.half + 1 + i * 2;
      area.decor({ parent: world, box: [2, 0.35, 0.35], at: [x + at, RAIL.y, RAIL.z], color: i % 2 ? 0xffffff : 0xe2622b, glow: 0.35 });
    }
    for (const side of [-1, 0, 1]) area.decor({ parent: world, box: [0.2, 0.9, 0.2], at: [x + side * (RAIL.half - 0.2), y + 0.45, RAIL.z], color: 0x55595e });
    // The observatory.
    area.decor({ parent: world, cylinder: [3.6, 4], at: [x + 12.5, y + 2, z], color: 0xdedbd2 });
    area.decor({ parent: world, ball: 3.6, at: [x + 12.5, y + 4, z], color: 0xc3ccd3 });
    area.decor({ parent: world, box: [0.1, 2.1, 1], at: [x + 8.87, y + 1.05, z], color: 0x5b4a3c });
    area.sign({ parent: world, at: [x + 8.8, y + 2.7, z], turn: -90, width: 2.4, height: 0.7, paper: '#22303c', line: 0.22, centred: true }, 'OBSERVATORY\nVisitors welcome. Please.');
    for (const side of [-1, 1]) {
      area.decor({ parent: world, box: [24, 0.1, 0.1], at: [x, y + 1, z + side * 12], color: 0x8a7a66 });
      area.decor({ parent: world, box: [0.1, 0.1, 24], at: [x + side * 12, y + 1, z], color: 0x8a7a66 });
    }
  }

  /** Small balloons on strings. Each trails a ribbon that shows where the wind goes at its height. */
  private windSigns() {
    const { area, world } = this;
    const heights = [17, 42, 69];
    for (const [x, z] of [[14, -30], [66, -45], [30, -85], [72, -105]]) {
      WINDS.forEach(({ blow, color }, i) => {
        const [px, y, pz] = [x + i * 3, heights[i], z - i * 3];
        area.decor({ parent: world, cylinder: [0.04, y], at: [px, y / 2, pz], color: 0xcfcabb });
        area.decor({ parent: world, ball: 1.1, at: [px, y, pz], color, glow: 0.25 });
        area.sign({ parent: world, at: [px, y + 2.3, pz], width: 2.2, height: 2.2, ink: '#1c2a33', line: 2.2, centred: true }, `${i + 1}`);
        this.ribbon(px, y, pz, Math.atan2(-blow[1], blow[0]), color);
      });
    }
    this.ribbon(5.5, 5.8, -6, 0, WINDS[0].color, 0.5);
  }

  private ribbon(x: number, y: number, z: number, turn: number, color: number, scale = 1) {
    const { area } = this;
    const base = area.group([x, y, z], (turn * 180) / Math.PI, this.world);
    base.scale.setScalar(scale);
    const cloth = area.group([0, 0, 0], 0, base);
    area.decor({ parent: cloth, box: [6, 0.9, 0.9], at: [4, 0, 0], color, glow: 0.25 });
    // An arrowhead, so that it cannot be read the wrong way round.
    const tip = new Mesh(new CylinderGeometry(0, 1.2, 2, 10), new MeshLambertMaterial({ color, emissive: color, emissiveIntensity: 0.25 }));
    tip.position.set(8, 0, 0);
    tip.rotation.z = -Math.PI / 2;
    cloth.add(tip);
    this.ribbons.push(cloth);
  }
}
