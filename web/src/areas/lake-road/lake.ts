import { CircleGeometry, Mesh, type Fog } from 'three';
import type { Area, V3 } from '../../engine/area';
import { Builder } from '../../engine/build';
import type { Daylight } from '../../engine/paint';
import type { Grove } from './forest';
import { AT_LAKE, dice, LAKE, RIM } from './layout';
import { change, type Paints } from './paints';
import { PICTURES, THINGS } from './pictures';

const ease = (t: number) => { const s = Math.max(0, Math.min(1, t)); return s * s * (3 - 2 * s); };
/** The land round the lake: a bowl with a wooded rim. By the road it is level with the road. */
function landAt(x: number, z: number) {
  const out = Math.hypot(x - LAKE.x, z - LAKE.z);
  const road = Math.max(0, (z - LAKE.z) / out) ** 6;
  const up = LAKE.y - 0.4 + (0.3 - LAKE.y) * ease((out - LAKE.radius) / (RIM - LAKE.radius));
  const hills = 15 * ease((out - RIM + 8) / 42) * (1 - road) * (0.75 + 0.3 * Math.sin(Math.atan2(x, z) * 5 + 1) + 0.12 * Math.sin(Math.atan2(x, z) * 13));
  return up + hills * ease((AT_LAKE - 10 - z) / 40);
}

/** The lake, perfectly round, with the town along its shore, seen from above. Hidden in the haze until `clear`. */
export function addLake(area: Area, grove: Grove, daylight: Daylight, paints: Paints) {
  const water = daylight.paint({ map: PICTURES.grit, vertexColors: false });
  change(water, 'lake', { time: paints.time }, {
    varying: 'varying vec3 vPlace;', after: 'vPlace = (modelMatrix * vec4(transformed, 1.0)).xyz;', paintHead: 'uniform float time;',
    paint: `
      vec2 at = vPlace.xz;
      float ripple = texture2D(map, at * vec2(0.05, 0.11) + time * 0.006).r + texture2D(map, at * vec2(0.03, 0.17) - time * 0.004).g - 1.0;
      float calm = texture2D(map, at * 0.012 + 0.2).b - 0.5;
      float slant = 1.0 - abs(normalize(cameraPosition - vPlace).y);
      vec3 mirrored = mix(vec3(0.05, 0.16, 0.2), vec3(0.52, 0.63, 0.68), smoothstep(0.62, 1.04, slant + ripple * 0.12 + calm * 0.12));
      diffuseColor.rgb = mirrored * (1.0 + ripple * 0.25);`,
  });
  const disc = new Mesh(new CircleGeometry(LAKE.radius, 72), water);
  disc.rotation.x = -Math.PI / 2;
  disc.position.set(LAKE.x, LAKE.y, LAKE.z);
  disc.renderOrder = 5;
  area.scene.add(disc);

  const land = new Builder();
  const reach = 96;
  land.surface(72, 11, (u, v) => {
    const a = -u * Math.PI * 2;
    const out = LAKE.radius - 0.4 + (reach - LAKE.radius) * v ** 1.2;
    const [x, z] = [LAKE.x + Math.cos(a) * out, LAKE.z - Math.sin(a) * out];
    const bumps = 1.1 * Math.sin(x * 0.45) * Math.sin(z * 0.5 + 1) * ease((out - 58) / 8) * (Math.abs(x) < 26 && z > LAKE.z ? 0.2 : 1);
    return [x, z > AT_LAKE - 6 ? -0.6 : landAt(x, z) + bumps, z];
  }, { uvAt: (u, v) => [u * 11, v * 1.3], tintAt: (_, v) => 0.95 - 0.1 * v });
  const shore = new Mesh(land.build(), daylight.paint({ map: PICTURES.canopy }));
  shore.renderOrder = 6;
  const beach = new Builder();
  beach.surface(72, 1, (u, v) => {
    const a = -u * Math.PI * 2;
    const out = LAKE.radius - 0.3 + 3.2 * v;
    return [LAKE.x + Math.cos(a) * out, LAKE.y + 0.05 + v * 0.55, LAKE.z - Math.sin(a) * out];
  }, { uvAt: (u, v) => [u * 40, v * 0.4], color: 0xf2dfc0 });
  area.scene.add(shore, new Mesh(beach.build(), daylight.paint({ map: PICTURES.rock })));
  const tops = new Builder();
  tops.surface(90, 1, (u, v) => {
    const a = u * Math.PI * 2;
    const out = reach - 3;
    const [x, z] = [LAKE.x + Math.cos(a) * out, LAKE.z - Math.sin(a) * out];
    return [x, (z > AT_LAKE - 6 ? -12 : landAt(x, z) - 0.8) + v * 9 * ease((AT_LAKE - 6 - z) / 14), z];
  }, { uvAt: (u, v) => [u * 26, 0.99 - v * 0.98], color: 0xc9cfc4 });
  const row = new Mesh(tops.build(), daylight.paint({ map: PICTURES.forest, alphaTest: 0.4, side: 2 }));
  row.renderOrder = 6;
  area.scene.add(row);

  area.scene.add(new Mesh(drawTown().build(), daylight.paint({ map: PICTURES.things })));
  // Trees that frame the view where the road reaches the rim, and bushes along it.
  for (let i = 0; i < 26; i++) {
    const side = i % 2 ? 1 : -1;
    const [x, z] = [side * (15 + grove.roll() * 26), AT_LAKE - 5 - grove.roll() * 12];
    grove.tree((['spruce', 'maple', 'pine', 'oak'] as const)[i % 4], x, landAt(x, z) - 0.3, z, 8 + grove.roll() * 5, 0.7, 0.95);
  }
  for (let i = 0; i < 190; i++) {
    const [x, z] = [(grove.roll() - 0.5) * 44, AT_LAKE - 5.9 - grove.roll() * 5];
    const tall = Math.abs(x) < 9 ? 0.5 : 1.2;
    grove.plant(grove.roll() < 0.5 ? 'fern' : grove.roll() < 0.5 ? 'grass' : 'shrub', x, Math.min(0, landAt(x, z)) - 0.05, z, tall, tall * (0.6 + grove.roll() * 0.5), 3, 0xe4ecd6, 0.5);
  }

  const fog = area.scene.fog as Fog;
  let cleared = false;
  return () => {
    if (cleared) return;
    cleared = true;
    const [near, far] = [fog.near, fog.far];
    void area.animate(6, (part) => {
      fog.near = near + (70 - near) * part;
      fog.far = far + (480 - far) * part;
    });
  };
}

/** Clapboard houses from the fifties with their lamps on, a church, and a jetty for each of the boats. */
function drawTown(): Builder {
  const [left, top, wide, high] = THINGS.white;
  const town = new Builder(() => [left + wide / 2, top + high / 2]);
  const roll = dice(58);
  const walls = [0xece6d8, 0xb9c9c6, 0xe3cfa6, 0xc98f7d, 0xdadfe0, 0xa9b89a];
  const light = (n: { x: number; y: number; z: number }) => 0.62 + 0.3 * Math.max(0, n.y) + 0.14 * n.z;
  const place = (piece: Builder, a: number, out: number) => {
    const [x, z] = [LAKE.x + Math.sin(a) * out, LAKE.z + Math.cos(a) * out];
    town.join(piece, [x, landAt(x, z) - 0.2, z], [0, (a * 180) / Math.PI + 180, 0]); // the front looks over the water
  };
  for (let i = 0; i < 30; i++) {
    const a = (i / 30) * Math.PI * 2 + 0.1 + roll() * 0.08;
    if (Math.cos(a) > 0.93) continue; // below the road, out of sight
    const [w, h, d] = [4.6 + roll() * 2, 2.9 + (i % 3 === 0 ? 2.4 : 0), 4.2];
    const house = new Builder(() => [left + wide / 2, top + high / 2]);
    house.box([w, h, d], [0, h / 2, 0], { color: walls[i % walls.length] });
    const roof = [0x5a4a44, 0x4c5256, 0x6e4038][i % 3];
    for (const s of [-1, 1] as const) {
      const [e, r, l] = [d / 2 + 0.35, 1.7, w / 2 + 0.3];
      const corners: [V3, V3, V3, V3] = s > 0 ? [[-l, h - 0.2, e], [l, h - 0.2, e], [l, h + r, 0], [-l, h + r, 0]] : [[l, h - 0.2, -e], [-l, h - 0.2, -e], [-l, h + r, 0], [l, h + r, 0]];
      house.quad(corners, { color: roof });
      house.quad(s > 0 ? [[w / 2, h, d / 2], [w / 2, h, -d / 2], [w / 2, h + 1.6, 0], [w / 2, h + 1.6, 0]] : [[-w / 2, h, -d / 2], [-w / 2, h, d / 2], [-w / 2, h + 1.6, 0], [-w / 2, h + 1.6, 0]], { color: walls[i % walls.length] });
    }
    house.shade((_, n) => light(n));
    // Lamplight in the windows, though it is the middle of the day.
    const rows = h > 4 ? [1.5, 3.9] : [1.6];
    for (const y of rows) for (const x of [-0.3, 0.3]) house.box([0.95, 1.1, 0.08], [x * w, y, d / 2 + 0.02], { color: 0xffd789 });
    house.box([0.9, 2, 0.08], [0, 1, d / 2 + 0.02], { color: 0x5b3b2c });
    place(house, a, LAKE.radius + 7.5 + roll() * 2.5);
    if (i % 3 === 1) {
      const jetty = new Builder(() => [left + wide / 2, top + high / 2]).box([1.3, 0.16, 8], [0, 0.6, 4], { color: 0x8d8478 });
      jetty.box([1.2, 0.5, 3.2], [1.5, 0.35, 5.5], { color: [0xb8432f, 0xe9e4d6, 0x3f6f86][i % 3] }).shade((_, n) => light(n));
      const [x, z] = [LAKE.x + Math.sin(a) * (LAKE.radius + 1), LAKE.z + Math.cos(a) * (LAKE.radius + 1)];
      town.join(jetty, [x, LAKE.y, z], [0, (a * 180) / Math.PI + 180, 0]);
    }
  }
  const church = new Builder(() => [left + wide / 2, top + high / 2]);
  church.box([4, 4.5, 8], [0, 2.2, 0], { color: 0xf1efe8 }).box([2.2, 8, 2.2], [0, 4, 4.4], { color: 0xf1efe8 }).rod(1.6, 5, [0, 10.4, 4.4], { top: 0.02, sides: 4, turn: [0, 45, 0], color: 0x4c5256 }).shade((_, n) => light(n));
  church.box([0.8, 1.6, 0.1], [0, 5.6, 5.52], { color: 0xffd789 });
  place(church, Math.PI * 0.93, LAKE.radius + 14);
  return town;
}
