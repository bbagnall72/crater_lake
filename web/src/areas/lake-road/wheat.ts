import { wheatWind } from '../../nature/wheatWind';
import { type BufferGeometry, Color, Mesh, MeshBasicMaterial, type Fog, type IUniform, type Object3D, type Texture, Vector3 } from 'three';
import type { Area, V3 } from '../../engine/area';
import { Baker } from '../../engine/bake';
import { Builder } from '../../engine/build';
import type { Daylight } from '../../engine/paint';
import { END, rise, WHEAT, withDetail } from '../roadside/ground';
import { edgeAt, HAZE as SUNNY_HAZE, LAYOUT, SUN as SUNNY_SUN, WEATHER as SUNNY_WEATHER, WHEAT_LEFT, WHEAT_RIGHT } from '../roadside/layout';
import { PICTURES as FIELDS } from '../roadside/pictures';
import { drawClump, plantPaint } from '../roadside/plants';
import { drawPole, hangWire, wires } from '../roadside/verge';
import { roadsideView } from '../roadside/roadsideView';
import { Grove, type TreeKind } from './forest';
import { dice, FOREST, groundAt, HAZE, PIECE, SHACK, START } from './layout';
import { RoadLoop } from './loop';
import type { Paints } from './paints';

/** Metres at which the fog begins and closes: in the sun, and under the clouds in the forest. */
const [SUNNY_FOG, CLOUDY_FOG] = [[25, 620], [14, 165]];
/** As far as anything is drawn while the fields are in view. */
const SIGHT = 900;
/** Where the clouds begin to come, and where the sky is covered. */
const [CLEAR, COVERED] = [START - 110, FOREST + 25];
/** This far into the forest nothing can be seen of the fields any more. */
const GONE = FOREST - 200;
/** The stretch of verge that is used again and again. */
const VERGE = 10 * PIECE;
/** In the terms of area 1: where the fields end, and how far north its own grass goes. */
const [NORTH, GRASS] = [FOREST - SHACK.z, -46];

/** The land of area 1 ends at -END. Further north it is the same land again, mirrored, so that no seam shows. */
const fold = (z: number) => (z < -END ? -2 * END - z : z);
const ease = (t: number) => { const s = Math.max(0, Math.min(1, t)); return s * s * (3 - 2 * s); };

/**
 * The first part of the drive: from the shack of area 1, which is seen as the player left it, through the wheat to the edge
 * of the forest. On the way clouds come over the sun. All of it is taken away once the forest has closed behind the truck.
 */
export class Fields {
  /** While something else changes the light. */
  busy = false;
  private view;
  private made: Object3D[] = [];
  private gone = false;
  private cloud = -1;

  constructor(private area: Area, private paints: Paints, private daylight: Daylight) {
    const { scene, game } = area;
    const view = this.view = roadsideView(game);
    const { group, horizon } = view;
    group.position.set(SHACK.x, 0, SHACK.z);
    this.add(group);
    this.addLand();
    this.addPoles();
    this.addVerge();
    this.addEdge();
    this.addTurnIn();
    for (const [mesh, depth, order] of [[horizon.dome, 0.99998, 10], [horizon.sun, 0.99997, 10.1], [horizon.hills, 0.99996, 9], [horizon.mist, 0.99995, 10.2]] as const) {
      goesAlong(mesh, depth);
      mesh.material.transparent = true;
      mesh.renderOrder = order;
      this.add(mesh);
    }
    scene.updateMatrixWorld(true);
    game.player.see(SIGHT);
    const edges = [WHEAT_LEFT, WHEAT_RIGHT].map(() => area.group([0, 0.8, START]));
    area.onUpdate((dt) => {
      const z = game.player.head().z;
      const open = z > FOREST;
      view.wind.value += dt;
      view.force.value = open ? 0.41 + 0.24 * Math.sin(view.wind.value * 0.55) : 0;
      const near = Math.max(FOREST + 1, z);
      const local = fold(near - SHACK.z);
      edges[0].position.set(SHACK.x + edgeAt(WHEAT_LEFT, local) - 1, 0.8, near);
      edges[1].position.set(SHACK.x + edgeAt(WHEAT_RIGHT, local) + 1, 0.8, near);
      this.update(z);
    });
    area.recordings('wind');
    wheatWind(area, edges, () => this.busy ? 0 : view.force.value);
    this.update(START);
  }

  /** The light of the fields and of the truck in them. */
  set(part: number, tint?: Color) {
    this.view.daylight.set(part, tint);
    this.daylight.set(part, tint);
  }

  private add(object: Object3D) {
    this.area.scene.add(object);
    this.made.push(object);
  }

  private update(z: number) {
    if (this.gone) return;
    const { area, view } = this;
    if (z < GONE) return this.takeAway();
    const cloud = ease((CLEAR - z) / (CLEAR - COVERED));
    if (this.busy || cloud === this.cloud) return;
    this.cloud = cloud;
    const fog = area.scene.fog as Fog;
    [fog.near, fog.far] = [0, 1].map((i) => SUNNY_FOG[i] + (CLOUDY_FOG[i] - SUNNY_FOG[i]) * cloud);
    fog.color.set(SUNNY_HAZE).lerp(new Color(HAZE), cloud);
    view.daylight.set(1 - 0.2 * cloud, new Color(1, 1, 1).lerp(new Color(0.9, 0.97, 1.08), cloud));
    this.daylight.set(1, new Color(1.1, 1.0, 0.86).lerp(new Color(1, 1, 1), cloud));
    const { dome, hills, sun, mist } = view.horizon;
    for (const mesh of [dome, hills, sun, mist]) {
      mesh.material.opacity = 1 - cloud;
      mesh.visible = cloud < 1;
    }
    if (cloud === 1) area.game.player.see();
  }

  private takeAway() {
    this.gone = true;
    for (const object of this.made) {
      object.removeFromParent();
      object.traverse((part) => {
        const { geometry, material } = part as Partial<Mesh>;
        geometry?.dispose();
        for (const one of material ? [material].flat() : []) {
          (one as MeshBasicMaterial).map?.dispose();
          one.dispose();
        }
      });
    }
    this.made = [];
  }

  /** The road and the wheat beyond the land of area 1. */
  private addLand() {
    const { daylight } = this.view;
    const add = (builder: Builder, map: Texture, order: number) => {
      const mesh = new Mesh(builder.build(), withDetail(daylight.paint({ map }), FIELDS.detail));
      mesh.position.set(SHACK.x, 0, SHACK.z);
      mesh.renderOrder = order;
      this.add(mesh);
    };
    const on = ([x0, z0, wide, deep]: number[], [x, , z]: V3): [number, number] => [(x - x0) / wide, (fold(z) - z0) / deep];
    const long = -END - NORTH;

    const [sx, , wide] = LAYOUT.strip;
    const road = (u: number, v: number): V3 => [sx + wide * u, -0.012, -END - long * v];
    add(new Builder().surface(1, 8, road, { uvAt: (u, v) => on(LAYOUT.strip, road(u, v)) }), FIELDS.strip, 3);

    const far = new Builder();
    const steps = [0, 0.004, 0.012, 0.03, 0.07, 0.14, 0.25, 0.4, 0.6, 0.8, 1];
    for (const [line, side] of [[WHEAT_RIGHT, 1], [WHEAT_LEFT, -1]] as const) {
      const across = (t: number) => { const i = Math.min(steps.length - 2, Math.floor(t * (steps.length - 1))); return steps[i] + (steps[i + 1] - steps[i]) * (t * (steps.length - 1) - i); };
      const top = (u: number, v: number): V3 => {
        const z = -END - long * (side > 0 ? v : 1 - v);
        const from = edgeAt(line, fold(z));
        const x = from + (side * END - from) * across(u);
        return [x, WHEAT + rise(x, fold(z)), z];
      };
      const face = (u: number, v: number): V3 => {
        const z = -END - long * (side > 0 ? 1 - u : u);
        return [edgeAt(line, fold(z)), -0.05 + v * (WHEAT + 0.05), z];
      };
      far.surface(steps.length - 1, 8, top, { uvAt: (u, v) => on(LAYOUT.far, top(u, v)) });
      far.surface(8, 1, face, { uvAt: (u, v) => on(LAYOUT.far, face(u, v)), tintAt: (_, v) => 0.3 + 0.5 * v });
    }
    add(far, FIELDS.far, 2);
  }

  /** The line of telephone poles goes on to the forest, and its wires go in among the trees. */
  private addPoles() {
    const { daylight } = this.view;
    const wood = new Builder();
    const [points, colors]: number[][] = [[], []];
    const [x, last] = LAYOUT.poles[LAYOUT.poles.length - 1];
    let before = drawPole(new Builder(), x, last);
    for (let z = last - 41; z > NORTH + 8; z -= 41) {
      const tops = drawPole(wood, x, z);
      tops.forEach((top, i) => hangWire(points, colors, before[i], top, 1.1, { pieces: 10, dark: 0.36, near: new Vector3(x, 8, z) }));
      before = tops;
    }
    before.forEach((top) => hangWire(points, colors, top, [top[0] + 1.5, 7, NORTH - 8], 0.6, { pieces: 6, dark: 0.36 }));
    for (const object of [new Mesh(wood.shade(new Baker(SUNNY_SUN, SUNNY_WEATHER).light).build(), daylight.paint({ map: FIELDS.boards })), wires(points, colors, daylight)]) {
      object.position.set(SHACK.x, 0, SHACK.z);
      this.add(object);
    }
  }

  /** Grass along the road and the first stalks of the wheat, in pieces that are used again in front of the truck. */
  private addVerge() {
    const grass = SHACK.z + GRASS - PIECE / 2;
    const loop = new RoadLoop(this.area, { long: VERGE, shown: (z) => z < grass && z > FOREST });
    const material = plantPaint(this.view.daylight, this.view.wind as IUniform<number>, this.view.force);
    const roll = dice(77);
    const { road } = LAYOUT;
    const [right, left] = [edgeAt(WHEAT_RIGHT, -150), edgeAt(WHEAT_LEFT, -150)];
    for (let key = 0; key < VERGE / PIECE; key++) {
      const piece = new Builder();
      for (let i = 0; i < 330; i++) {
        const z = (key + roll()) * PIECE;
        const away = roll();
        const x = SHACK.x + (roll() < 0.5 ? road.x + road.half + 0.15 + away * (right - road.x - road.half) : road.x - road.half - 0.15 - away * (road.x - road.half - left));
        const patch = Math.sin(x * 0.9 + z * 0.4) * Math.sin(z * 0.75) + (roll() - 0.5) * 0.9;
        if (patch < -0.7) continue;
        const kind = patch > 0.36 ? 'green' : roll() < 0.2 ? 'seed' : 'dry';
        drawClump(piece, roll, kind, x, z, 0.8 + roll() * 0.7, (kind === 'seed' ? 0.75 + roll() * 0.35 : 0.3 + roll() * 0.42) * Math.min(1, 0.4 + away * 4), 1);
      }
      for (let i = 0; i < 320; i++) {
        const side = i % 2 ? 1 : -1;
        const deep = roll() < 0.6 ? roll() * 0.9 - 0.25 : roll() ** 2 * 14;
        const [x, z] = [SHACK.x + (side > 0 ? right : left) + side * deep, (key + roll()) * PIECE];
        if (deep < 0.9) drawClump(piece, roll, 'wheat', x, z, 1 + roll() * 0.4, 0.8 + roll() * 0.14, 1);
        else drawClump(piece, roll, 'wheat', x, z, 1.1, 0.8, 1, 0.08 + roll() * 0.08, 0.95 + roll() * 0.15);
      }
      this.made.push(loop.add(key, piece.build(), material, 4));
    }
  }

  /** The edge of the forest across the fields: trees by the road, and further out a picture of them that rises with the land. */
  private addEdge() {
    const { paints, area } = this;
    const land = (x: number) => (Math.abs(x) < 8.5 ? groundAt(x, FOREST) : rise(x - SHACK.x, fold(NORTH)));
    const wall = new Builder(); // gets lower toward both ends, where the land ends too
    for (const side of [-1, 1]) {
      for (const [back, tall, dark] of [[1, 13, 1.1], [9, 18, 0.92]]) {
        const [from, to] = [12.5, 262];
        const out = (u: number) => side * (from + (to - from) * (side > 0 ? u : 1 - u));
        wall.surface(40, 2, (u, v) => {
          const x = out(u);
          return [x, land(x) - 0.4 + v * tall * (0.94 + 0.1 * Math.sin(x * 0.17 + back)) * ease((to + 4 - Math.abs(x)) / 90), FOREST - back + 2.2 * Math.sin(x * 0.11 + back)];
        }, { uvAt: (u, v) => [out(u) / (tall * 2) + back * 0.13, 0.995 - v * 0.985], tintAt: (_, v) => dark * (0.72 + 0.28 * v) });
      }
    }
    const mesh = new Mesh(wall.build(), paints.wall);
    mesh.renderOrder = 4;
    this.add(mesh);

    const grove = new Grove(59);
    const { roll } = grove;
    const kinds: TreeKind[] = ['maple', 'spruce', 'oak', 'pine', 'spruce', 'birch', 'maple'];
    for (const side of [-1, 1]) {
      for (let i = 0; i < 13; i++) {
        const x = side * (5.6 + i * 2.7 + roll() * 1.6);
        const z = FOREST + 1 - roll() * 4 + (i % 3);
        grove.tree(kinds[(i * 3 + (side > 0 ? 1 : 0)) % kinds.length], x, land(x) - 0.1, z, 9 + roll() * 6, i < 5 ? 0.9 : 0.6);
      }
      // Tall ones where the trees along the road begin, which are a picture seen from its edge there.
      for (const [x, kind] of [[12.2, 'spruce'], [14.6, 'oak'], [19.3, 'maple']] as const) grove.tree(kind, side * x, land(side * x) - 0.1, FOREST + 2.4 + roll(), 14 + roll() * 2, 1);
      // Bushes and ferns hide where the fields stop.
      for (let i = 0; i < 46; i++) {
        const x = side * (4.6 + roll() ** 1.4 * 22);
        grove.plant(roll() < 0.6 ? 'shrub' : 'fern', x, land(x), FOREST + 1.6 - roll() * 2.6, 1.3 + roll(), 1.1 + roll() * 1.1, 3, 0xd6e0c6, 0.45);
      }
    }
    grove.finish(area, paints);

    // The forest floor is higher than the verge: the bank between them.
    const bank = new Builder().surface(24, 1, (u, v) => { const x = (u - 0.5) * 27.4; return [x, v ? groundAt(x, FOREST) : -0.1, FOREST + 0.25 * (1 - v)]; }, { uvAt: (u, v) => [0.07 + 0.13 * Math.abs(((u * 12) % 2) - 1), v * 0.02], color: 0x9a9a92 });
    const face = new Mesh(bank.build(), paints.ground);
    face.renderOrder = 3;
    this.add(face);

    // Only so much of the forest road is there at a time. Its far end is in the dark under the trees until the fog hides it.
    const end = new Mesh(new Builder().quad([[-9, -0.5, 0], [9, -0.5, 0], [9, 6, 0], [-9, 6, 0]]).build(), new MeshBasicMaterial({ color: 0x3b4538 }));
    this.add(end);
    area.onUpdate(() => {
      const { z } = area.game.player.head();
      end.position.z = Math.min(FOREST - 20, z - 200);
      end.visible = z > COVERED;
    });
  }

  /** The gravel gets narrower and gives way to the dirt of the forest road. */
  private addTurnIn() {
    const [long, half] = [34, 5];
    const { road, strip } = LAYOUT;
    const turnIn = new Builder();
    const place = (u: number, v: number): V3 => {
      const x = (u * 2 - 1) * half * (1 - 0.42 * ease(v));
      const z = FOREST + 0.2 - v * long;
      return [x, groundAt(x, z) + 0.022, z];
    };
    turnIn.surface(14, 18, place, { uvAt: (u, v) => [(road.x + (u * 2 - 1) * half - strip[0]) / strip[2], (fold(NORTH - v * long) - strip[1]) / strip[3]] });
    // `gloss` is how much of it is seen.
    for (let j = 0, i = 0; j <= 18; j++) for (let k = 0; k <= 14; k++, i++) turnIn.gloss[i] = ease((1 - Math.abs(k / 7 - 1)) * 3.4) * (1 - ease(j / 18));
    const material = withDetail(this.view.daylight.paint({ map: FIELDS.strip, transparent: true, depthWrite: false }), FIELDS.detail);
    const detail = material.onBeforeCompile;
    material.onBeforeCompile = (shader, renderer) => {
      detail.call(material, shader, renderer);
      shader.vertexShader = `attribute float gloss; varying float vSeen;\n${shader.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSeen = gloss;');
      shader.fragmentShader = `varying float vSeen;\n${shader.fragmentShader}`.replace('#include <alphatest_fragment>', 'diffuseColor.a = vSeen;\n#include <alphatest_fragment>');
    };
    material.customProgramCacheKey = () => 'lake-road turn-in';
    const mesh = new Mesh(turnIn.build(), material);
    mesh.renderOrder = 5;
    this.add(mesh);
  }
}

/** Keeps something round the player, behind everything else, however far the truck drives. `depth` is how far behind, up to 1. */
function goesAlong(mesh: Mesh<BufferGeometry, MeshBasicMaterial>, depth: number) {
  mesh.material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>\ngl_Position.z = gl_Position.w * ${depth};`);
  };
  mesh.material.customProgramCacheKey = () => `lake-road along ${depth}`;
  mesh.material.needsUpdate = true;
  mesh.frustumCulled = false;
  mesh.onBeforeRender = (_, __, camera) => {
    mesh.position.setFromMatrixPosition(camera.matrixWorld);
    mesh.updateMatrixWorld();
    mesh.modelViewMatrix.multiplyMatrices(camera.matrixWorldInverse, mesh.matrixWorld);
  };
}
