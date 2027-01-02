import { Mesh, SRGBColorSpace, type IUniform, type Vector4 } from 'three';
import type { Area } from '../../engine/area';
import type { Daylight } from '../../engine/paint';
import { change } from '../../engine/shaders';
import { LAYOUT } from './layout';
import { FAR, terrainForestFloor, terrainLand, terrainStones, terrainWater } from './terrainGeometry';
import type { Terrain } from './terrain';
import { tileSurfaceSteps } from './batches';
import { PICTURES } from './pictures';
import { APPROACH_GROUND } from '../../nature/approachGround';
import groundSample from './art/ground-sample.bin?url';

const [X0, Z0, WIDE, DEEP] = LAYOUT.near;
/** The land: the picture from above where people walk, and plain forest floor further away. */
export function* addGround(area: Area, daylight: Daylight, entrance = -FAR, terrain?: Terrain) {
  const surface = terrain?.land ?? (yield* terrainLand());
  const joining = entrance > -FAR;
  const entryX = LAYOUT.roads[0].line[0][0].toFixed(2);
  const grain = (further: boolean) => {
    const material = daylight.paint(further ? {} : { map: PICTURES.ground });
    change(material, `camp ground ${further} ${joining}`, {
      fine: { value: PICTURES.fine }, ...(further && { groundMap: { value: PICTURES.ground } }), surfaceSpace: { value: area.areaFromWorld },
    }, {
      head: 'uniform mat4 surfaceSpace;',
      varying: 'varying vec2 vPlace;', after: 'vPlace = (surfaceSpace * modelMatrix * vec4(transformed, 1.0)).xz;', paintHead: `uniform sampler2D fine; uniform sampler2D groundMap; ${further && joining ? APPROACH_GROUND : ''}`,
      // Grass where it is green, gravel where it is grey, needles or sand where it is brown.
      last: `
        vec3 close = texture2D(fine, vPlace * 0.83).rgb;
        vec3 broad = texture2D(fine, vPlace.yx * 0.19 + 0.37).rgb;
        ${joining ? `
          vec2 mouth = vPlace - vec2(${entryX}, ${entrance}.0);
          float verge = smoothstep(2.6, 4.2, abs(mouth.x)) * (1.0 - smoothstep(31.0, 47.0, length(mouth)));
        ` : ''}
        ${further ? `
          vec2 edge = (vPlace - vec2(${X0}.0, ${Z0}.0)) / vec2(${WIDE}.0, ${DEEP}.0);
          vec3 edgeColor = texture2D(groundMap, clamp(edge, vec2(0.001), vec2(0.999))).rgb;
          float litter = texture2D(fine, vPlace * 0.062).g;
          vec3 needles = mix(vec3(0.075, 0.064, 0.042), vec3(0.143, 0.155, 0.073), smoothstep(0.27, 0.73, litter));
          float sides = abs(vPlace.x - ${entryX}) + (broad.g - 0.5) * 0.9;
          float dirtRoad = 1.0 - smoothstep(1.25, 3.65, sides);
          dirtRoad *= smoothstep(-85.0, -78.0, vPlace.y) * (1.0 - step(${Z0}.0, vPlace.y));
          vec3 soil = mix(needles, vec3(0.227, 0.174, 0.118) * (0.86 + broad.r * 0.27), dirtRoad);
          float away = length(edge - clamp(edge, 0.0, 1.0)) * 112.0;
          vec3 forestFloor = mix(edgeColor, soil, smoothstep(0.0, 12.0, away));
          ${joining ? `
            float approach = (1.0 - smoothstep(15.0, 24.0, abs(mouth.x))) * (1.0 - smoothstep(2.0, 11.0, mouth.y));
            forestFloor = mix(forestFloor, approachGround(mouth), approach);
            vec3 turf = mix(vec3(0.2, 0.165, 0.082), vec3(0.13, 0.15, 0.05), smoothstep(0.35, 0.65, broad.r)) * (0.42 + close.g * 0.72);
            forestFloor = mix(forestFloor, turf, verge * (1.0 - smoothstep(${Z0 - 4}.0, ${Z0}.0, vPlace.y)));
          ` : ''}
          outgoingLight = forestFloor * diffuse;
        ` : ''}
        float most = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b)) + 0.001;
        float green = smoothstep(0.0, 0.14, (outgoingLight.g - outgoingLight.r) / most);
        float brown = smoothstep(0.34, 0.6, (outgoingLight.r - outgoingLight.b) / most) * (1.0 - green);
        float grain = mix(mix((close.r - 0.5) * 1.5, (close.b - 0.5) * 1.1, brown), (close.g - 0.5) * 1.25, green);
        grain += (mix(broad.b, broad.g, green) - 0.5) * 0.3;
        ${joining ? `
          // Keep the grass mottling at blade scale at the entrance.
          grain = mix(grain, (texture2D(fine, vPlace * 2.49).r - 0.5) * 0.9, verge);
        ` : ''}
        outgoingLight *= 1.0 + grain;`,
    });
    return material;
  };
  const land = new Mesh(surface, grain(false));
  land.name = 'campground_ground';
  land.renderOrder = 3;

  const further = new Mesh(terrainForestFloor(entrance), grain(true));
  further.renderOrder = 3;
  area.scene.add(land, further);
  yield* tileSurfaceSteps(area, land, 8);
  yield* tileSurfaceSteps(area, further, 16);
  // Rounded stones in the first metres of clear water.
  const gravel = new Mesh((terrain?.stones ?? (yield* terrainStones())), daylight.paint());
  area.scene.add(gravel);
  yield* tileSurfaceSteps(area, gravel, 8);
}

/** Reads the colour of the ground from the picture: how light it is, and how green. */
export const groundReader = await sampleGround();

async function sampleGround() {
  // This samples the broad colour under foliage. The terrain still uses the full picture.
  const [w, h] = [256, 192];
  const response = await fetch(groundSample);
  if (!response.ok) throw new Error(response.statusText);
  const data = new Uint8Array(await response.arrayBuffer());
  return (x: number, z: number) => {
    const [i, j] = [Math.floor(((x - X0) / WIDE) * w), Math.floor(((z - Z0) / DEEP) * h)];
    if (i < 0 || j < 0 || i >= w || j >= h) return { light: 0.55, green: 0 };
    const index = (j * w + i) * 3;
    const r = data[index], gr = data[index + 1], b = data[index + 2];
    return { light: (r * 0.35 + gr * 0.5 + b * 0.15) / 122, green: (gr - r) / Math.max(1, gr) };
  };
}
export type GroundReader = typeof groundReader;

/** The lake. Waves run up the shore all the time; far out it mirrors the sky. `gloss` is how many metres it is to the land. */
export function* addLake(area: Area, daylight: Daylight, time: IUniform<number>, ring: IUniform<Vector4>, night: boolean, terrain?: Terrain) {
  const material = daylight.paint({ map: PICTURES.fine, vertexColors: false, transparent: true, fog: false });
  change(material, 'camp lake', { time, ring, surfaceSpace: { value: area.areaFromWorld } }, {
    head: 'attribute float gloss; uniform mat4 surfaceSpace;', varying: 'varying vec3 vPlace; varying float vOut;',
    after: 'vPlace = (surfaceSpace * modelMatrix * vec4(transformed, 1.0)).xyz; vOut = gloss;', paintHead: 'uniform float time; uniform vec4 ring; uniform mat4 surfaceSpace;',
    // `ring`: something under the water that gives light. Its middle, how wide it is, and how bright.
    last: `
      if (ring.w > 0.0) {
        float away = distance(vPlace.xz, ring.xy);
        float off = abs(away - ring.z);
        float below = exp(-off * off * 0.16) + 0.35 * smoothstep(ring.z + 1.0, 0.0, away);
        outgoingLight += vec3(0.25, 0.95, 0.75) * below * ring.w * (0.75 + 0.5 * texture2D(map, vPlace.xz * 0.05 + time * 0.02).b);
      }`,
    paint: `
      vec2 at = vPlace.xz;
      vec3 a = texture2D(map, at * vec2(0.052, 0.097) + vec2(time * 0.011, time * 0.017)).rgb;
      vec3 b = texture2D(map, at * vec2(0.021, 0.043) + vec2(-time * 0.007, time * 0.006)).rgb;
      vec3 c = texture2D(map, at.yx * vec2(0.19, 0.11) + vec2(time * 0.023, -time * 0.013)).rgb;
      float far = distance((surfaceSpace * vec4(cameraPosition, 1.0)).xyz, vPlace);
      float chop = (a.b + b.b + c.b - 1.5) * mix(1.0, 0.35, smoothstep(15.0, 110.0, far));
      vec3 toEye = ((surfaceSpace * vec4(cameraPosition, 1.0)).xyz - vPlace) / far;
      vec3 facing = normalize(vec3((a.r + c.g - 1.0) * 0.32, 1.0, (a.g + b.r - 1.0) * 0.32));
      float slant = 1.0 - max(0.0, dot(toEye, facing));
      float mirrored = 0.04 + 0.9 * slant * slant * slant * slant;
      vec3 sky = mix(vec3(0.032, 0.135, 0.29), vec3(0.061, 0.17, 0.31), smoothstep(0.72, 1.0, slant));
      vec3 deep = mix(vec3(0.18, 0.135, 0.082), vec3(0.008, 0.048, 0.095), smoothstep(0.3, 7.0, vOut));
      vec3 seen = mix(deep, sky, clamp(mirrored + chop * 0.22, 0.0, 1.0)) * (1.0 + chop * 0.65);
      vec3 way = reflect(-toEye, facing);
      float glint = pow(max(0.0, dot(way, normalize(vec3(0.42, 0.72, 0.55)))), 60.0);
      seen += vec3(1.0, 0.95, 0.8) * glint * 0.8;
      // Short crests catch the light in a band below the skyline.
      float crest = smoothstep(0.509, 0.61, a.r * 0.6 + c.g * 0.4);
      float strip = smoothstep(9.0, 32.0, far) * (1.0 - smoothstep(55.0, 145.0, far));
      float moon = step(0.0, -toEye.z) * max(0.0, 1.0 - 5.0 * abs(dot(toEye.xz, vec2(0.795, -0.607))));
      seen += vec3(0.58, 0.75, 1.0) * crest * (strip * 0.45 + moon * moon * smoothstep(2.0, 9.0, far) * ${night ? '6.0' : '0.5'});
      ${night ? `
      // Project the four front piers onto each wave's line of sight.
      vec4 dx = vec4(-96., -80., -64., -48.) - (surfaceSpace * vec4(cameraPosition, 1.0)).xyz.x;
      vec4 dz = vec4(164., 164., 165., 170.) - (surfaceSpace * vec4(cameraPosition, 1.0)).xyz.z;
      vec4 miss = abs(dx * toEye.z - dz * toEye.x + (c.r - 0.5) * 15.0);
      float lamps = dot(max(vec4(0.), 1.0 - miss * 0.36), vec4(1.));
      seen += vec3(10., 4., 0.8) * lamps * crest * smoothstep(6., 29., far) * step(0., at.y - (surfaceSpace * vec4(cameraPosition, 1.0)).xyz.z);` : ''}
      // Small waves: each one runs up, thins out and draws back.
      float swash = 0.32 + 0.26 * sin(time * 0.9 + at.x * 0.35 + at.y * 0.22) + 0.12 * sin(time * 1.7 + at.x * 0.9);
      float edge = vOut + swash + (a.g - 0.5) * 0.5;
      float foam = smoothstep(0.16, 0.05, abs(edge - 0.14)) * smoothstep(0.35, 0.62, c.r * 0.5 + b.g * 0.5 + 0.08);
      float second = smoothstep(0.12, 0.0, abs(fract(vOut * 0.42 - time * 0.11 + a.b * 0.25) - 0.5)) * smoothstep(3.6, 0.8, vOut) * step(0.2, vOut) * 0.16;
      seen = mix(seen, vec3(0.86, 0.89, 0.88), clamp(foam * 0.75 + second, 0.0, 1.0));
      diffuseColor.rgb = seen;
      diffuseColor.a = smoothstep(0.0, 0.1, edge) * clamp(0.39 + vOut * 0.19 + mirrored * 0.65 + foam, 0.0, 1.0);`,
  });
  const lake = new Mesh((terrain?.water ?? (yield* terrainWater())), material);
  lake.name = 'campground_lake';
  lake.renderOrder = 12;
  area.scene.add(lake);
  yield* tileSurfaceSteps(area, lake, 12);
  return lake;
}

// The ground picture and its baked colour samples are both sRGB.
PICTURES.ground.colorSpace = SRGBColorSpace;
