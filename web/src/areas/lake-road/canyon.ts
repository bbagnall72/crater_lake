import { Mesh, type Group } from 'three';
import type { Area } from '../../engine/area';
import { drawWall, type Wall } from './forest';
import type { Paints } from './paints';
import { CAMPGROUND_ENTRANCE, CAMPGROUND_TURN, CANYON_START, GATE_END, roadPoint } from './shoreRoute';

const fork = roadPoint(CAMPGROUND_TURN);
const across = (x: number, z: number) => (x - fork.x) * Math.cos(fork.heading) - (z - fork.z) * Math.sin(fork.heading);

function path(from: number, to: number, side: number, gate = false): Wall['points'] {
  const count = Math.ceil((to - from) / 3);
  return Array.from({ length: count + 1 }, (_, i) => {
    const { x, z } = roadPoint(from + (to - from) * i / count, side, gate);
    return [x, z];
  });
}

export const canyonWalls = [13, 19].flatMap((offset, row): Wall[] => {
  const wall = (points: Wall['points']) => ({
    points, tall: row ? 19 : 14, dark: row ? 0.95 : 1.15, base: fork.y - 2.2,
  });
  // The two opposite sides of the fork meet at the tip of the wooded island.
  const island = path(CAMPGROUND_TURN, CAMPGROUND_ENTRANCE, offset);
  const split = island.findIndex(([x, z]) => across(x, z) <= -offset);
  const [a, b] = island.slice(split - 1, split + 1);
  const t = (-offset - across(...a)) / (across(...b) - across(...a));
  const tip: [number, number] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const inner = path(CANYON_START, CAMPGROUND_ENTRANCE, -offset);
  const outer = path(CANYON_START, CAMPGROUND_TURN, offset);
  const spur = path(CAMPGROUND_TURN, GATE_END, offset, true);
  const end = path(GATE_END - 3, GATE_END, -offset, true).at(-1)!;
  const start = path(CANYON_START - 20, CANYON_START, -offset);
  const lip = roadPoint(CANYON_START - 21, -offset + 6);
  const back = roadPoint(CANYON_START - 10, offset + 8);
  const leftEnd = roadPoint(CAMPGROUND_ENTRANCE - 3, -offset - 10);
  const rightEnd = roadPoint(CAMPGROUND_ENTRANCE - 3, offset + 10);
  return [
    wall([[lip.x, lip.z], ...start.slice(0, -1), ...inner, [leftEnd.x, leftEnd.z]]),
    wall([[back.x, back.z], ...outer, ...spur.slice(1), end, tip, ...island.slice(split), [rightEnd.x, rightEnd.z]]),
  ];
});

export function addCanyon(area: Area, paints: Paints, approach: Group) {
  const mesh = new Mesh(drawWall(canyonWalls), paints.wall);
  mesh.name = 'shore canyon';
  mesh.renderOrder = 4;
  approach.add(mesh);
  for (const { points, base, tall } of canyonWalls) {
    for (let i = 1; i < points.length; i++) {
      const [ax, az] = points[i - 1], [bx, bz] = points[i];
      area.block({
        box: [0.45, tall, Math.hypot(bx - ax, bz - az) + 0.48],
        at: [(ax + bx) / 2, base! + tall / 2, (az + bz) / 2],
        turn: [0, Math.atan2(bx - ax, bz - az) * 180 / Math.PI, 0],
      });
    }
  }
  return mesh;
}
