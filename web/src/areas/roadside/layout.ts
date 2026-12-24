import { Color } from 'three';
import type { Weather } from '../../engine/bake';
import type { V3 } from '../../engine/shapes';
import layout from './layout.json';

/** Where everything stands. tools/art/ground.py paints the ground and its shadows from the same numbers. */
export const LAYOUT = layout;
export const SUN = layout.sun as V3;
export const HAZE = 0xdcd8d1;
export const WEATHER: Weather = { sun: new Color(0.82, 0.74, 0.62), sky: new Color(0.5, 0.52, 0.56), ground: new Color(0.34, 0.28, 0.2) };

type Point = [number, number];

/** Rounds the corners of a line, as ground.py does. */
export function smooth(line: number[][], times = 3): Point[] {
  let points = line as Point[];
  for (let i = 0; i < times; i++) {
    points = [points[0], ...points.slice(1).flatMap((b, j): Point[] => {
      const a = points[j];
      return [[a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]];
    }), points[points.length - 1]];
  }
  return points;
}

export const WHEAT_RIGHT = smooth(layout.wheatRight);
export const WHEAT_LEFT = smooth(layout.wheatLeft);

/** Where a line that runs from north to south is at this z. */
export function edgeAt(line: Point[], z: number): number {
  const i = Math.max(1, line.findIndex((p) => p[1] >= z));
  const [a, b] = [line[i - 1], line[i]];
  return a[0] + (b[0] - a[0]) * Math.max(0, Math.min(1, (z - a[1]) / (b[1] - a[1] || 1)));
}

/** The same numbers every time, from 0 to 1. */
export function dice(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}
