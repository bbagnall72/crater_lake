import RAPIER from '@dimforge/rapier3d-compat';
import { Group, MathUtils, Mesh, MeshBasicMaterial, Object3D, type BufferGeometry } from 'three';
import type { Area, V3 } from '../../engine/area';
import { Builder } from '../../engine/build';
import { drawBoulder, ROADBLOCK } from '../../objects/roadblock';
import { CampBuffers } from './campBuffers';
import { Grove } from './forest';
import { dice, groundAt, PIECE } from './layout';
import { CABINS } from './shoreCabins';
import type { Paints } from './paints';
import { bankWidth, CAMPGROUND_ENTRANCE, CAMPGROUND_TURN, CAMP_REVEAL, CANYON_START, DESCENT, SHORE_END, FORK_BARRIER, FORK_Z, GATE_AT, GATE_END, SHORE_HIDDEN, roadPoint, shoreHeight, shorePosition } from './shoreRoute';

const KEEP = 178;
const KIND = ['spruce', 'pine', 'spruce', 'pine', 'birch'] as const;
const TRACKS = [-4.2, -3.1, -2.2, -1.2, -0.85, 0, 0.85, 1.2, 2.2, 3.1, 4.2];
const COLUMNS = [-1, -0.77, -0.51, -0.28, ...TRACKS, 0.28, 0.51, 0.77, 1];
const JUNCTION_COLUMNS = [-1, -0.94, -0.88, -0.82, -0.77, -0.71, -0.64, -0.57, -0.51, -0.44, -0.37, -0.28, -0.18, -0.10, -0.04,
  ...TRACKS, 0.04, 0.10, 0.18, 0.28, 0.37, 0.44, 0.51, 0.57, 0.64, 0.71, 0.77, 0.82, 0.88, 0.94, 1];

function junctionHeight(x: number, z: number, height: number) {
  const spur = shorePosition(x, z, true);
  const main = shorePosition(x, z, false);
  if (!spur || !main || spur.at < CAMPGROUND_TURN - 5 || spur.at > GATE_END + 4) return height;
  // Cut down both shoulders where they cross the other road. Leave a flat
  // apron between the two lanes until they have enough room for their own banks.
  const between = main.side > 0 && spur.side < 0
    ? 1 - MathUtils.smoothstep(main.side - spur.side, 8, 15) : 0;
  for (const road of [main, spur]) {
    const cut = Math.max(between, 1 - MathUtils.smoothstep(road.distance, 4.5 ** 2, 8 ** 2));
    height = MathUtils.lerp(height, Math.min(height, road.y - 0.016), cut);
  }
  return height;
}

/** Remove whole branch cards whose wind-swept bounds can reach the headroom envelope. */
function* clearBranches(geometry: BufferGeometry, junction: boolean) {
  const { position, uv } = geometry.attributes;
  const kept: number[] = [];
  for (let i = 0; i < position.count; i += 4) {
    if (i % 256 === 0) yield;
    if (uv.getY(i) < 0.5) {
      const x = (position.getX(i) + position.getX(i + 2)) / 2;
      const z = (position.getZ(i) + position.getZ(i + 2)) / 2;
      let radius = 0, bottom = Infinity;
      for (let j = i; j < i + 4; j++) {
        radius = Math.max(radius, Math.hypot(position.getX(j) - x, position.getZ(j) - z));
        bottom = Math.min(bottom, position.getY(j));
      }
      const reach = radius + 0.15;
      const threatens = (gate: boolean) => {
        const road = shorePosition(x, z, gate);
        return road && road.distance < (4 + reach) ** 2 && bottom < road.y + 2.1 + 0.1 * (reach + 4);
      };
      if (threatens(false) || (junction && threatens(true))) continue;
    }
    kept.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  geometry.setIndex(kept);
}

function floor(area: Area, geometry: BufferGeometry) {
  const collider = area.physics.addFixed(new Object3D(), RAPIER.ColliderDesc.trimesh(
    geometry.attributes.position.array as Float32Array, Uint32Array.from(geometry.index!.array), RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES,
  ));
  area.physics.setSurface(collider, 'earth');
}

/** A short length of the same rutted dirt, timber and firs used on the approach. It is built across several frames. */
function* piece(area: Area, paints: Paints, stones: Mesh['material'], stone: Builder, trees: Grove[], index: number, path: 'coast' | 'gate', group: Group, buffers: CampBuffers) {
  const gate = path === 'gate';
  const from = path === 'coast' ? index * PIECE : CAMPGROUND_TURN;
  const to = path === 'coast' ? Math.min(from + PIECE, CAMPGROUND_ENTRANCE) : GATE_END;
  const sideAt = (at: number, col: number) => {
    const width = bankWidth(at, col < 0);
    if (Math.abs(col) >= 3.1 || Math.abs(col) === 2.2 || col === 0 || Math.abs(col) === 1.2 || Math.abs(col) === 0.85) return col;
    return Math.sign(col) * (4.2 + (width - 4.2) * Math.abs(col));
  };
  const surface = new Builder();
  const joining = from >= CAMPGROUND_TURN - PIECE && from <= GATE_END + PIECE;
  const columns = joining ? JUNCTION_COLUMNS : COLUMNS;
  const step = joining ? 0.75 : 2;
  for (let start = from; start < to; start += step) {
    const end = Math.min(to, start + step);
    const at = (v: number) => MathUtils.lerp(start, end, v);
    const column = (u: number) => columns[Math.round(u * (columns.length - 1))];
    surface.surface(columns.length - 1, 1, (u, v) => {
      const i = Math.min(columns.length - 2, Math.floor(u * (columns.length - 1)));
      const p = at(v);
      const side = MathUtils.lerp(sideAt(p, columns[i]), sideAt(p, columns[i + 1]), u * (columns.length - 1) - i);
      const point = roadPoint(p, side, gate);
      const height = shoreHeight(p, side, point.y);
      return [point.x, (joining ? junctionHeight(point.x, point.z, height) : height) - (gate ? 0.018 : 0), point.z];
    }, {
      uvAt: (u, v) => {
        const p = at(v), side = sideAt(p, column(u));
        if (gate) {
          const point = roadPoint(p, side, true);
          const lane = shorePosition(point.x, point.z, false);
          if (lane) return [lane.side / 12 + 0.5, (FORK_Z - lane.at) / 48];
        }
        return [side / 12 + 0.5, (FORK_Z - p) / 48];
      },
      tintAt: (u, v) => {
        const p = at(v), side = sideAt(p, column(u));
        const point = roadPoint(p, side, gate);
        const other = joining ? shorePosition(point.x, point.z, !gate) : undefined;
        const reach = other ? Math.min(Math.abs(side), Math.sqrt(other.distance)) : Math.abs(side);
        return 1 - 0.28 * MathUtils.smoothstep(reach, 3, 8);
      },
    });
    yield;
  }
  const ground = new Mesh(surface.build(), paints.shoreGround);
  ground.name = 'Shore road surface';
  ground.geometry.computeBoundingSphere();
  group.add(ground);
  yield;

  floor(area, ground.geometry);
  yield;

  const groundHeight = (at: number, side: number, y: number) => {
    const height = shoreHeight(at, side, y);
    if (!joining) return height;
    const { x, z } = roadPoint(at, side, gate);
    return junctionHeight(x, z, height);
  };
  const seed = index % 12;
  const roll = dice(337 + seed * 411);
  const grove = new Grove(413 + seed * 523, true);
  const rocks = new Builder();
  for (const side of [-1, 1]) {
    const enclosed = gate || to > SHORE_END;
    const rows = enclosed ? [[5.5, 2.2, 3.8], [9, 2.7, 3.8], [10.5, 1.4, 4.8]] : [[5.5, 5, 3.5], [12, 11, 3.5]];
    if (!enclosed && side > 0 && from >= 26) rows.push([9, 4.6, 4.5], [25, 6, 4.6]);
    for (const [row, [reach, spread, gap]] of rows.entries()) {
      const count = Math.ceil((to - from) / gap);
      for (let i = 0; i < count; i++) {
        const at = from + (to - from) * ((i + 0.12 + roll() * 0.75) / count);
        if (side < 0 && at >= DESCENT - 20 && at < SHORE_END - (row === 0 ? 0 : 9)) continue;
        const out = Math.min(reach + roll() * spread, bankWidth(at, side < 0) - 0.7);
        if (side > 0 && CABINS.some((cabin) => Math.abs(cabin.at - at + 1) < 6.3 && out < cabin.side + 3.4)) continue;
        const { x, z, y: level } = roadPoint(at, side * out, gate);
        const other = joining && shorePosition(x, z, !gate);
        if ((other && other.distance < 27) || (at < 20 && x < 0 && z > FORK_Z - 19)) continue;
        if (at > CAMPGROUND_ENTRANCE - 12 && row < 2 && roll() < 0.48) continue;
        const y = groundHeight(at, side * out, level);
        const tall = row === 2 ? 3 + roll() * 3.1 : enclosed ? 11 + roll() * 7.1 : 7.8 + roll() * 6.8;
        const kind = (i * 3 + seed + row) % KIND.length;
        const form = kind * 2 + Number(row > 0);
        if (!trees[form]) {
          const tree = new Grove(917 + form * 61, true);
          tree.tree(KIND[kind], 0, 0, 0, 10, row === 0 ? 1.04 : 0.62, 0.9);
          trees[form] = tree;
          yield;
        }
        grove.plantTree(trees[form], x, y, z, tall / 10, roll() * 360);
        if (row === 0) {
          grove.plant('fern', x, y, z, 0.78 + roll() * 0.37, 0.55 + roll() * 0.31, 4, 0xc5cbb0, 0.7);
          if (enclosed) area.block({ cylinder: [tall * 0.02, 3], at: [x, y + 1.5, z] });
        }
      }
      yield;
    }
    if (enclosed || side > 0) for (let at = from + 1; at < to; at += 2.25) {
      if (side < 0 && at < SHORE_END) continue;
      const out = side * (4.2 + roll() * 2.25);
      const p = roadPoint(at, out, gate);
      const other = from >= CAMPGROUND_TURN - PIECE && shorePosition(p.x, p.z, !gate);
      if (other && other.distance < 27) continue;
      if (side > 0 && CABINS.some((cabin) => Math.abs(cabin.at - at) < 4.3)) continue;
      const y = groundHeight(at, out, p.y);
      grove.plant('fern', p.x, y, p.z, 0.67 + roll() * 0.48, 0.61 + roll() * 0.35, 4, 0xaeb8a1, 0.72);
      if (enclosed && Math.floor(at / 2.25) % 2 === 0) {
        const bank = side * (8.6 + Math.sin(at * 3.4) * 1.15);
        const bush = roadPoint(at + 0.7, bank, gate);
        const otherLane = from >= CAMPGROUND_TURN - PIECE && shorePosition(bush.x, bush.z, !gate);
        if (!otherLane || otherLane.distance >= 27) grove.plant('shrub', bush.x, groundHeight(at + 0.7, bank, bush.y), bush.z,
          1.9, 1.45 + Math.sin(at * 0.81) * 0.42, 3, 0xb8c2a8, 0.4);
      }
      const second = roadPoint(at + 0.35, out + side * 0.55, gate);
      grove.plant('grass', second.x, groundHeight(at + 0.35, out + side * 0.55, second.y), second.z, 0.34 + roll() * 0.29, 0.34 + roll() * 0.36, 3, 0xc2c9a1, 0.45);
    }
    for (let i = 0; i < 5; i++) {
      const at = from + (to - from) * roll();
      const out = side * (5.6 + roll() * (side < 0 ? 4.5 : 6.5));
      const p = roadPoint(at, out, gate);
      const other = from >= CAMPGROUND_TURN - 18 && shorePosition(p.x, p.z, !gate);
      if (other && other.distance < 24) continue;
      const size = 0.16 + 0.48 * roll() ** 2;
      rocks.join(stone, [p.x, groundHeight(at, out, p.y) - size * 0.14, p.z], [0, roll() * 360, 0], false, [size * 4, size * 2.3, size * 4]);
      yield;
    }
  }
  if (gate) {
    for (let i = 0; i < 13; i++) {
      const out = i - 6 + roll() * 0.55;
      const end = to - roll() * 3;
      const p = roadPoint(end, out, true);
      grove.tree(i % 3 ? 'spruce' : 'pine', p.x, p.y - 0.04, p.z, 9 + roll() * 6, 0.7);
      grove.plant('fern', p.x, p.y - 0.04, p.z, 1.13, 1.08, 4, 0xa5b19c);
    }
  }
  const rocksGeometry = rocks.build();
  rocksGeometry.computeBoundingSphere();
  group.add(new Mesh(rocksGeometry, stones));
  yield;
  for (const tree of grove.meshes(paints)) {
    if (tree.material === paints.foliage) yield* clearBranches(tree.geometry, joining);
    tree.geometry.computeBoundingSphere();
    group.add(tree);
    yield;
  }
  yield* buffers.upload(group.children.filter((object): object is Mesh => object instanceof Mesh));
}

/** Keep a clear horizon in both directions, including before anyone turns right at the lookout. */
export function addShoreScenery(area: Area, paints: Paints, approach: Group) {
  const { renderer, camera } = area.game.player;
  const buffers = new CampBuffers(renderer, camera);
  area.onLeave(() => buffers.dispose());
  const behind = new Group();
  behind.visible = false;
  area.scene.add(behind);
  const stones = paints.road({ map: ROADBLOCK, color: 0xd8cabb });
  const stone = drawBoulder(2);
  const trees: Grove[] = [];
  const coast = Array.from({ length: Math.ceil(CAMPGROUND_ENTRANCE / PIECE) }, (_, index) => ({ index, path: 'coast' as const, at: (index + 0.5) * PIECE }));
  const sections = [...coast, { index: coast.length, path: 'gate' as const, at: GATE_AT }];
  const pieces = sections.map(({ index, path, at }) => ({ index, path, at, group: new Group(), done: false }));
  let job: Generator | undefined;
  let building: typeof pieces[number] | undefined;
  const stats = { built: 0, peakMs: 0 };
  area.register('shore_stream', stats);
  area.onUpdate(() => {
    const { x, z } = area.game.player.head();
    if (z > FORK_Z + 238) {
      for (const p of pieces) p.group.visible = false;
      return;
    }
    const at = shorePosition(x, z)?.at ?? FORK_Z - z;
    let nearest = KEEP + 20;
    for (const p of pieces) {
      const distance = Math.abs(p.at - at);
      if (p.done) {
        const visible = distance < (at >= CAMP_REVEAL ? 70 : p.at >= CANYON_START || at >= CANYON_START ? 92 : KEEP);
        const parent = p.at >= CAMPGROUND_ENTRANCE - KEEP ? approach
          : p.at < SHORE_HIDDEN - 90 && at >= CANYON_START ? behind : area.scene;
        if (p.group.parent !== parent) parent.add(p.group);
        p.group.visible = visible;
      }
      else if (!job && distance < nearest) {
        nearest = distance;
        building = p;
      }
    }
    if (!job) {
      if (nearest === KEEP + 20 || !building) return;
      job = piece(area, paints, stones, stone, trees, building.index, building.path, building.group, buffers);
    }
    const start = performance.now();
    if (job.next().done) {
      const p = building!;
      p.done = true;
      p.group.visible = Math.abs(p.at - at) < KEEP;
      (p.at >= CAMPGROUND_ENTRANCE - KEEP ? approach : area.scene).add(p.group);
      stats.built++;
      job = undefined;
    }
    stats.peakMs = Math.max(stats.peakMs, performance.now() - start);
  });

}

/** A few sturdy objects at the two junctions and the notices on the way. */
export function addShoreSigns(area: Area, paints: Paints) {
  const boards = paints.road({ color: 0xffffff });
  const lit = (builder: Builder, parent: Object3D) => parent.add(new Mesh(builder.build(), boards));
  const frame = (x: number, z: number, heading: number) => {
    const group = new Group();
    group.position.set(x, groundAt(x, z), z);
    group.rotation.y = heading;
    area.scene.add(group);
    area.onUpdate(() => {
      const eye = area.game.player.head();
      group.visible = Math.hypot(eye.x - x, eye.z - z) < KEEP;
    });
    return group;
  };
  const sign = (parent: Group, text: string, width: number, height: number, at: V3, paper: string, ink: string) => {
    const panel = area.sign({ parent, at, width, height, paper, ink, centred: true, line: height * 0.34 }, text);
    paints.reflector(panel.material);
  };
  const notice = (at: number, side: number, text: string, wide: number, paper: string, ink: string) => {
    const p = roadPoint(at, side);
    const group = frame(p.x, p.z, p.heading);
    const posts = new Builder();
    for (const x of [-wide * 0.35, wide * 0.35]) posts.box([0.13, 2.24, 0.15], [x, 1.04, -0.065], { color: 0x665243 });
    posts.box([wide + 0.09, 0.97, 0.1], [0, 1.8, 0], { color: 0x3c3932 });
    lit(posts, group);
    sign(group, text, wide, 0.9, [0, 1.8, 0.052], paper, ink);
  };
  notice(185, 5.3, 'SOFT SHOULDER\nTAKES THINGS PERSONALLY', 1.9, '#d5b55c', '#302515');
  notice(745, 5.3, 'QUIET SHORE\nTHE LAKE IS LISTENING', 1.9, '#e0d6b3', '#333832');
  notice(CAMPGROUND_TURN - 12, 5.4, '←  METEOR\nCAMPGROUND', 2.25, '#354a36', '#fff4d7');

  const fork = frame(FORK_BARRIER.x + 0.8, FORK_BARRIER.z, 0);
  const timbers = new Builder();
  const spur = new Builder();
  spur.surface(32, 27, (u, v) => {
    const x = -8 + u * 9.4, z = FORK_Z - v * 17;
    const route = shorePosition(x, z, false);
    const covered = route ? 1 - MathUtils.smoothstep(Math.abs(route.side), 5, 8.3) : 0;
    return [x, groundAt(x, z) - 0.065 * covered * MathUtils.smoothstep(v, 0, 0.09), z];
  }, {
    uvAt: (u, v) => [0.5 + (-8 + u * 9.4 - 11 * MathUtils.smoothstep(v, 0.12, 0.95)) / 12, (FORK_Z - v * 17) / 48],
    tintAt: (u) => 1 - 0.28 * MathUtils.smoothstep(Math.abs(-8 + u * 9.4), 3, 8),
  });
  const spurGeometry = spur.build();
  area.scene.add(new Mesh(spurGeometry, paints.shoreGround));
  floor(area, spurGeometry);

  // The footpath ends in timber fixed into the rim, against the washout barrier.
  const rail = new Builder();
  const rim = [[-7.1, FORK_Z + 0.5], [-7.45, FORK_Z - 2.6], [-7.6, FORK_Z - 5.7], [-7.75, FORK_BARRIER.z]] as const;
  for (let i = 0; i < rim.length; i++) {
    const [x, z] = rim[i];
    const y = groundAt(x, z);
    rail.box([0.19, 1.19, 0.19], [x, y + 0.49, z], { color: i % 2 ? 0x82705a : 0x6c5c4c });
    if (!i) continue;
    const [px, pz] = rim[i - 1];
    const py = groundAt(px, pz);
    for (const high of [0.46, 1.01]) rail.pipe([[px, py + high, pz], [x, y + high, z]], high > 1 ? 0.108 : 0.08, { sides: 6, color: high > 1 ? 0xa58b6b : 0x887257 });
    const solid = new Object3D();
    solid.position.set((x + px) / 2, (y + py) / 2 + 0.75, (z + pz) / 2);
    solid.rotation.y = Math.atan2(x - px, z - pz);
    area.scene.add(solid);
    area.makeSolid(solid, { box: [0.22, 1.6, Math.hypot(x - px, z - pz) + 0.16] });
  }
  lit(rail, area.scene);
  for (const x of [-4.1, -2.25, 0.3, 2.45]) {
    timbers.box([0.2, 1.38, 0.21], [x, 0.62, -0.1], { color: 0x847864 });
    timbers.box([0.12, 0.42, 0.85], [x, 0.13, 0.02], { color: 0x514639 });
  }
  for (const h of [0.51, 1.04]) {
    timbers.box([FORK_BARRIER.width, 0.25, 0.14], [-0.8, h, 0.07], { color: 0xcbb48a });
    for (let x = -4; x <= 2.5; x += 0.63) timbers.box([0.29, 0.23, 0.018], [x, h, 0.149], { color: 0xae552f });
  }
  lit(timbers, fork);
  sign(fork, 'ROAD CLOSED\nWASHOUT', 1.4, 0.66, [-0.85, 1.19, 0.168], '#d7ae58', '#372c20');

  const p = roadPoint(GATE_AT, 0, true);
  const gate = frame(p.x, p.z, p.heading);
  const metal = new Builder();
  for (const x of [-4.28, 4.28]) {
    metal.box([0.25, 1.65, 0.25], [x, 0.75, 0], { color: 0x858583 });
    metal.box([0.267, 0.045, 0.267], [x, 1.586, 0], { color: 0x939391 });
    metal.box([0.026, 1.57, 0.008], [x - 0.103, 0.761, 0.126], { color: 0x8c8c8a });
    metal.box([0.46, 0.2, 0.44], [x, 0.08, 0], { color: 0x8a8884, gloss: 0.3 });
  }
  for (const h of [0.57, 1.25]) metal.box([8.43, 0.12, 0.14], [0, h, 0], { color: 0x848482 });
  for (const x of [-4.1, -2.15, 0, 2.15, 4.1]) metal.box([0.09, 0.74, 0.11], [x, 0.9, 0], { color: 0x747472 });
  for (const x of [-4.1, -2.15, 0, 2.15, 4.1]) for (const y of [0.57, 1.25]) {
    metal.box([0.115, 0.028, 0.146], [x, y, 0], { color: 0x7a7975, gloss: 0.44 });
  }
  const reflective = new Builder();
  for (const x of [-3.85, -2.5, 2.5, 3.85]) reflective.box([0.17, 0.09, 0.015], [x, 1.25, 0.081], { color: 0xdcb578 });
  metal.box([0.3, 0.045, 0.09], [4.1, 1.22, 0.075], { color: 0x626260, gloss: 0.48 });
  for (const x of [3.933, 4.007]) metal.box([0.02, 0.093, 0.023], [x, 1.213, 0.138], { color: 0xa3a8a2 });
  metal.box([0.074, 0.022, 0.023], [3.97, 1.253, 0.138], { color: 0xa3a8a2 });
  metal.box([0.12, 0.16, 0.09], [3.97, 1.12, 0.12], { color: 0x9d8351 });
  gate.add(new Mesh(metal.build(), paints.weatheredSteel));
  gate.add(new Mesh(reflective.build(), paints.reflector(new MeshBasicMaterial({ vertexColors: true }))));
  sign(gate, 'ROAD CLOSED, DUSK TO DAWN\nTHE ROAD NEEDS ITS SLEEP', 3.22, 0.72, [0, 1.17, 0.088], '#d4d0bd', '#292c29');
  for (const [group, width, offset] of [[fork, FORK_BARRIER.width, -0.8], [gate, 8.8, 0]] as const) {
    const solid = new Object3D();
    group.add(solid);
    solid.position.set(offset, 0.85, 0);
    area.makeSolid(solid, { box: [width, 1.7, 0.2] });
  }
}
