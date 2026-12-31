import { BackSide, DoubleSide, Mesh, SphereGeometry } from 'three';
import type { Area } from '../../engine/area';
import { Builder } from '../../engine/build';
import type { Daylight } from '../../engine/paint';
import { PICTURES } from './pictures';
import { addShore } from './shore';

const FAR = 243;

/** A summer sky with small clouds, and the wooded hills on the other side of the lake. */
export function* addSky(area: Area, daylight: Daylight, night = false, joining = false) {
  const ball = new SphereGeometry(FAR, 40, 24);
  const { position, uv } = ball.attributes;
  for (let i = 0; i < position.count; i++) uv.setXY(i, uv.getX(i), 0.996 - 0.99 * Math.max(0, Math.asin(Math.min(1, Math.max(-1, position.getY(i) / FAR))) / (Math.PI / 2)));
  const dome = new Mesh(ball, daylight.paint({ map: night ? PICTURES.night : PICTURES.sky, vertexColors: false, side: BackSide, fog: false, depthWrite: false }));
  dome.material.userData.shines = true;
  if (joining) {
    dome.material.transparent = true;
    dome.material.opacity = 0;
  }
  dome.renderOrder = 10; // after everything solid, so that only what shows is drawn
  const all = area.group();
  all.add(dome);
  yield;
  yield* addShore(area, night);
  const ridges = new Builder();
  for (const [radius, color] of [[239, 0x708ba4], [224, 0x496683], [202, 0x304d69]]) {
    ridges.surface(270, 3, (u, v) => {
      const a = (u - 0.5) * 3.6;
      const peak = Math.max(0, 1 - Math.abs(a - 0.23) * 10);
      const h = radius === 239 ? 8 + 8 * peak : radius === 224 ? 6 + 3 * Math.sin(9 * a) : 5 - 3 * Math.sin(5 * a) + 10 * Math.exp(-18 * (a + 0.53) ** 2);
      const r = radius - 17 * (1 - v);
      return [-r * Math.sin(a), -1 + v * (h + 0.7 * Math.sin(43 * a + radius) + 0.4 * Math.cos(75 * a)), r * Math.cos(a)];
    }, { color, tintAt: (u, v) => 0.78 + 0.22 * v + 0.08 * Math.sin(724 * u + radius + 5 * v) });
    yield;
  }
  all.add(new Mesh(ridges.build(), daylight.paint({ fog: false, side: DoubleSide })));

  // Two rows of hills: slopes of tree tops seen from afar, with a ragged row of trees along each crest and at the foot.
  const [slopes, tops] = [new Builder(), new Builder()];
  const crest = (a: number, far: number) => 5 + 5 * Math.sin(a * 3 + far) + 3.4 * Math.sin(a * 7 + far * 2) + 1.6 * Math.sin(a * 17 + 1) + (far > 225 ? 9 : 0);
  for (const [far, color, pale] of [[232, 0x9fb4b8, 1], [206, 0xa7b59c, 0.92]] as const) {
    slopes.surface(60, 3, (u, v) => {
      const a = (0.5 - u) * 3.2;
      const r = far - 16 * (1 - v);
      return [-Math.sin(a) * r, -0.6 + Math.max(2.4, crest(a, far)) * v, -Math.cos(a) * r];
    }, { color, uvAt: (u, v) => [u * 24, v * 0.8], tintAt: (_, v) => pale * (0.8 + 0.25 * v) });
    for (const foot of [true, false]) tops.surface(60, 1, (u, v) => {
      const a = (0.5 - u) * 3.2;
      const r = foot ? far - 17 : far - 0.6;
      const low = foot ? -0.4 : Math.max(2.4, crest(a, far)) - 1.6;
      return [-Math.sin(a) * r, low + v * (foot ? 5.2 : 4.4), -Math.cos(a) * r];
    }, { color, uvAt: (u, v) => [u * 45, 0.42 - v * 0.4], tintAt: (_, v) => pale * (0.72 + 0.4 * v) });
  }
  const [far, row] = [new Mesh(slopes.build(), daylight.paint({ map: PICTURES.canopy })), new Mesh(tops.build(), daylight.paint({ map: PICTURES.forest, alphaTest: 0.4, side: DoubleSide }))];
  far.renderOrder = row.renderOrder = 8;
  all.add(far, row);
  // All of it comes along with the player, as what is very far away seems to.
  area.onPreview(() => { const { x, z } = area.eyes(); all.position.set(x, 0, z); });
  return dome;
}
