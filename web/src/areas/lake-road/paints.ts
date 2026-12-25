import { Color, DoubleSide, type IUniform, type MeshBasicMaterial } from 'three';
import type { Area } from '../../engine/area';
import type { Daylight } from '../../engine/paint';
import { HAZE } from './layout';
import { PICTURES } from './pictures';

/** The materials of this area. All of them have their light in their colours already. */
export function makePaints(area: Area, daylight: Daylight) {
  const time: IUniform<number> = { value: 0 };
  area.onUpdate((dt) => { time.value += dt; });

  /** Leaves, needles and grass. `gloss` is how far each corner moves in the wind. */
  const foliage = daylight.paint({ map: PICTURES.foliage, alphaTest: 0.4, side: DoubleSide });
  change(foliage, 'foliage', { time }, {
    head: 'attribute float gloss; uniform float time;',
    place: `
      float at = position.x * 0.35 + position.z * 0.27;
      transformed.x += gloss * (sin(time * 0.9 + at) * 0.6 + sin(time * 2.3 + at * 3.1) * 0.25);
      transformed.y += gloss * sin(time * 1.6 + at * 2.3) * 0.3;`,
  });

  /** The road and the forest floor, with stones or leaves over it that are too small for the picture. */
  const ground = daylight.paint({ map: PICTURES.road });
  change(ground, 'dirt', { grit: { value: PICTURES.grit } }, {
    varying: 'varying vec2 vPlace;',
    after: 'vPlace = (modelMatrix * vec4(transformed, 1.0)).xz;',
    paintHead: 'uniform sampler2D grit;',
    paint: `
      vec3 fine = texture2D(grit, vPlace * 0.71).rgb;
      vec3 broad = texture2D(grit, vPlace.yx * 0.23 + 0.3).rgb;
      float side = smoothstep(1.7, 2.7, abs(vPlace.x));
      diffuseColor.rgb *= 1.0 + mix(fine.r - 0.5, fine.g - 0.5, side) * 0.9 + (broad.r - 0.5) * 0.25 + (broad.b - 0.5) * 0.3;`,
  });

  /** Far away: `gloss` is how much of the haze lies in front of it, whatever the fog on the road does. */
  const far = (name: 'rock' | 'canopy' | 'forest') => {
    const material = daylight.paint({ map: PICTURES[name], fog: false, ...(name === 'forest' && { alphaTest: 0.4, side: DoubleSide }) });
    change(material, 'far', { haze: { value: new Color(HAZE) } }, {
      head: 'attribute float gloss;', varying: 'varying float vHaze;', after: 'vHaze = gloss;',
      paintHead: 'uniform vec3 haze;', last: 'outgoingLight = mix(outgoingLight, haze, vHaze);',
    });
    return material;
  };

  /** Water that runs along v. `gloss` is how white it is. */
  const river = daylight.paint({ map: PICTURES.grit, fog: false });
  change(river, 'river', { time, haze: { value: new Color(HAZE) } }, {
    head: 'attribute float gloss;', varying: 'varying float vWhite; varying vec2 vRun;', after: 'vWhite = gloss; vRun = uv;',
    paintHead: 'uniform float time; uniform vec3 haze;',
    paint: `
      float slow = texture2D(map, vRun * vec2(1.0, 0.35) + vec2(0.0, -time * 0.02)).b;
      float quick = texture2D(map, vRun * vec2(2.3, 0.9) + vec2(0.13, -time * 0.075)).r;
      float third = texture2D(map, vRun * vec2(1.7, 0.6) + vec2(0.4, -time * 0.05)).r;
      float ripple = (quick + third) * 0.5;
      vec3 water = mix(vec3(0.045, 0.085, 0.075), vec3(0.24, 0.31, 0.32), smoothstep(0.35, 0.75, slow * 0.5 + ripple * 0.5));
      float foam = smoothstep(0.62, 0.85, ripple * 0.75 + vWhite * 0.55);
      diffuseColor.rgb = mix(mix(water, vec3(0.8, 0.84, 0.84), foam), haze, 0.1);`,
  });

  return { foliage, ground, rock: far('rock'), canopy: far('canopy'), farForest: far('forest'), river, time };
}
export type Paints = ReturnType<typeof makePaints>;

interface Change { head?: string; varying?: string; place?: string; after?: string; paintHead?: string; paint?: string; last?: string }

/** Puts a few lines into a material of three.js: where corners are placed, where the colour is chosen, and at the very end. */
export function change(material: MeshBasicMaterial, key: string, uniforms: Record<string, IUniform>, { head = '', varying = '', place = '', after = '', paintHead = '', paint = '', last = '' }: Change) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = `${head}\n${varying}\n${shader.vertexShader}`
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${place}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n${after}`);
    shader.fragmentShader = `${paintHead}\n${varying}\n${shader.fragmentShader}`
      .replace('#include <color_fragment>', `#include <color_fragment>\n${paint}`)
      .replace('#include <opaque_fragment>', `${last}\n#include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => `lake-road ${key}`;
}
