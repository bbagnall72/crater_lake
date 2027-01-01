import { DoubleSide, Mesh, type IUniform } from 'three';
import type { Area } from '../../engine/area';
import { Builder } from '../../engine/build';
import type { Daylight } from '../../engine/paint';
import { settings } from '../../engine/settings';
import { dice, edgeAt, LAYOUT, WHEAT_LEFT, WHEAT_RIGHT } from './layout';
import { PICTURES } from './pictures';

export type Kind = 'dry' | 'green' | 'wheat' | 'seed';
const CELL: Record<Kind, [number, number]> = { dry: [0, 0], green: [0.5, 0], wheat: [0, 0.5], seed: [0.5, 0.5] };
const PIECE = 32; // metres: each piece is drawn only when it is in view

/** A tuft of flat pictures that stand on the ground at `x`, `y`, `z`. `roll` throws the dice for its small differences. */
export function drawClump(piece: Builder, roll: () => number, kind: Kind, x: number, z: number, wide: number, high: number, cards: number, y = 0, tint = 0.85 + roll() * 0.3) {
  const [u0, v0] = CELL[kind];
  const start = roll() * Math.PI;
  const flip = roll() > 0.5;
  // Keep wheat and the main outlines. A fixed subset of grass cards costs no fill in saver mode.
  const thin = kind !== 'wheat' && Math.sin(x * 31.73 + z * 19.41) > 0.7;
  for (let i = 0; i < cards; i++) {
    const a = start + (i / cards) * Math.PI;
    const [dx, dz] = [(Math.cos(a) * wide) / 2, (Math.sin(a) * wide) / 2];
    const [lx, lz] = [(roll() - 0.5) * high * 0.35, (roll() - 0.5) * high * 0.35];
    const warm = 1 + (roll() - 0.5) * 0.1;
    // Beside each other rather than through each other, or they look like crosses from above.
    const [ox, oz] = cards > 1 ? [(roll() - 0.5) * wide * 0.7, (roll() - 0.5) * wide * 0.7] : [0, 0];
    const first = piece.corners;
    for (const [s, t] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) {
      piece.positions.push(x + ox + dx * s + lx * t, y - 0.03 + high * t, z + oz + dz * s + lz * t);
      piece.normals.push(0, 1, 0);
      piece.uvs.push(u0 + (((flip ? -s : s) + 1) / 2) * 0.5, v0 + (1 - t) * 0.496 + 0.002);
      const shade = tint * (0.74 + 0.26 * t);
      piece.colors.push(shade * warm, shade, shade / warm);
      piece.gloss.push(thin || (kind !== 'wheat' && i > 0) ? 1 : 0);
    }
    piece.indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }
}

/** The material of grass and wheat. `wind` is a clock that makes them sway. */
export function plantPaint(daylight: Daylight, wind: IUniform<number>, force: IUniform<number>) {
  const material = daylight.paint({ map: PICTURES.plants, alphaTest: 0.42, side: DoubleSide });
  const lessGrass = { value: 0 };
  material.onBeforeRender = () => { lessGrass.value = settings.batterySaver ? 1 : 0; };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.lessGrass = lessGrass;
    shader.uniforms.wind = wind;
    shader.uniforms.windForce = force;
    shader.vertexShader = `attribute float gloss; uniform float lessGrass; uniform float wind; uniform float windForce;\n${shader.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>
      float tip = step(position.y, 0.0) < 0.5 ? 1.0 : 0.0;
      transformed.x += tip * (0.012 + 0.05 * windForce) * sin(wind * 1.7 + position.x * 0.8 + position.z * 0.5);`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        if (lessGrass > 0.5 && gloss > 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);`);
  };
  material.customProgramCacheKey = () => 'plants';
  return material;
}

/** Grass and weeds along the road and round the house, and the edge of the wheat. They sway a little. */
export function addPlants(area: Area, daylight: Daylight, strength: () => number) {
  const roll = dice(9);
  const pieces = new Map<string, Builder>();
  const clump = (kind: Kind, x: number, z: number, wide: number, high: number, cards: number, y = 0, tint = 0.85 + roll() * 0.3) => {
    const key = `${Math.floor((x + 22) / PIECE)} ${Math.floor((z + 44) / PIECE)}`;
    let piece = pieces.get(key);
    if (!piece) pieces.set(key, piece = new Builder());
    drawClump(piece, roll, kind, x, z, wide, high, cards, y, tint);
  };

  const { road, house, truck } = LAYOUT;
  const [west, east, north, south] = [house.x - house.width / 2, house.x + house.width / 2, house.z - house.depth / 2, house.z + house.depth / 2 + house.porch];
  /** 0 where people walk and things stand, 1 in the wild. */
  const wild = (x: number, z: number) => {
    if (x > west - 0.6 && x < east + 0.6 && z > north - 0.6 && z < south + 0.1) return 0;
    const path = Math.abs(z - (-1.6 - 0.12 * (x - 1.2))) / 1.5;
    const porch = Math.hypot((x - house.x) / 1.6, (z - south - 0.6) / 1.1);
    const back = Math.hypot((x - east - 1) / 1.5, (z - house.z) / 2.6);
    const cars = Math.hypot((x - truck[0] - 1) / 2.4, (z - truck[1]) / 4.2);
    return Math.max(0, Math.min(1, Math.min(x < west + 3 ? path : 9, porch, back, cars) - 0.75));
  };
  const patch = (x: number, z: number) => Math.sin(x * 0.9 + Math.sin(z * 0.6) * 1.7) * Math.sin(z * 0.75 + Math.sin(x * 0.5) * 1.3);
  for (let i = 0; i < 15000; i++) {
    const right = roll() < 0.8;
    const z = -44 + roll() * 72;
    const away = roll();
    const x = right ? road.x + road.half + 0.15 + away * (edgeAt(WHEAT_RIGHT, z) - road.x - road.half) : road.x - road.half - 0.15 - away * (road.x - road.half - edgeAt(WHEAT_LEFT, z));
    const near = Math.hypot(x - 6, z + 2);
    if (roll() > wild(x, z) || roll() < (near - 13) / 50) continue;
    const p = patch(x, z) + (roll() - 0.5) * 0.9;
    if (p < -0.8) continue; // bare ground
    const kind: Kind = p > 0.36 ? 'green' : roll() < 0.2 ? 'seed' : 'dry';
    const edge = Math.min(1, 0.4 + away * 4); // short at the edge of the road
    const high = (kind === 'seed' ? 0.75 + roll() * 0.35 : 0.3 + roll() * 0.42) * edge;
    clump(kind, x, z, near < 12 ? 0.4 + roll() * 0.6 : 0.8 + roll() * 0.7, high, near < 9 ? 2 : 1);
  }
  // Taller weeds against the walls and at the corner of the porch.
  for (let i = 0; i < 90; i++) {
    const t = roll();
    const [x, z] = t < 0.45 ? [west - 0.45 - roll() * 0.3, north + roll() * (south - north)] : t < 0.75 ? [west + roll() * 2.4, south + 0.3 + roll() * 0.4] : [east - roll() * 2.4, south + 0.3 + roll() * 0.4];
    if (Math.abs(x - house.x) < 1.2) continue;
    clump(roll() < 0.4 ? 'seed' : roll() < 0.5 ? 'green' : 'dry', x, z, 0.55, 0.4 + roll() * 0.45, 2);
  }
  // Wheat: close together at the edge, then stalks that stick out of the top, fewer further in.
  for (const [line, side, count] of [[WHEAT_RIGHT, 1, 2600], [WHEAT_LEFT, -1, 1100]] as const) {
    for (let i = 0; i < count; i++) {
      const z = -46 + roll() * 76;
      const deep = roll() < 0.55 ? roll() * 0.9 - 0.25 : roll() ** 2 * 16;
      const x = edgeAt(line, z) + side * deep;
      if (Math.hypot(x - 5, z + 3) > 34 && roll() < 0.5) continue;
      if (deep < 0.9) clump('wheat', x, z, 1 + roll() * 0.4, 0.8 + roll() * 0.14, 1);
      else clump('wheat', x, z, 1.1, 0.8, 1, 0.08 + roll() * 0.08, 0.95 + roll() * 0.15);
    }
  }

  const wind: IUniform<number> = { value: 0 };
  const force = { value: strength() };
  const material = plantPaint(daylight, wind, force);
  area.register('plants_force', force);
  area.register('plants_wind', wind);
  area.onUpdate((dt) => { wind.value += dt; force.value = strength(); });
  for (const piece of pieces.values()) {
    const mesh = new Mesh(piece.build(), material);
    mesh.name = 'roadside_plant_cell';
    mesh.renderOrder = 4;
    area.scene.add(mesh);
    area.rooms.occludable(mesh, 0.08);
  }
}
