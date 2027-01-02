import { Color, DoubleSide, type Fog, type IUniform, type MeshBasicMaterial, type MeshBasicMaterialParameters } from 'three';
import type { Area } from '../../engine/area';
import type { Daylight } from '../../engine/paint';
import { change, type Change } from '../../engine/shaders';
import { HEADLIGHT_BEAM, HeadlightBeam } from '../../truck/headlightBeam';
import { DUSK_HAZE, HAZE } from './layout';
import { PICTURES as TREES } from '../../nature/pictures';
import { PICTURES } from './pictures';
import { CAMPGROUND_ENTRANCE, CAMPGROUND_TURN, CAMP_YAW, FORK_Z, GATE_END, roadPoint } from './shoreRoute';
import { APPROACH_GROUND } from '../../nature/approachGround';

/** The materials of this area. All of them have their light in their colours already. */
export function makePaints(area: Area, daylight: Daylight) {
  const time: IUniform<number> = { value: 0 };
  area.onUpdate((dt) => { time.value += dt; });
  // The haze has the colour of the fog, whatever the hour.
  const haze: IUniform<Color> = { value: (area.scene.fog as Fog).color };
  /** How dark the evening is, from 0 to 1, and the light that is left. */
  const [dusk, day]: [IUniform<number>, IUniform<Color>] = [{ value: 0 }, { value: new Color(1, 1, 1) }];
  const night = { value: 0 };
  const roadSpace = { value: area.areaFromWorld };
  const beam = new HeadlightBeam();

  /** Use the same beam for baked terrain, signs and skinned people. */
  const lit = (material: MeshBasicMaterial, key: string, uniforms: Record<string, IUniform>, { head = '', varying = '', after = '', paintHead = '', last, ...rest }: Change = {}, response: 'surface' | 'water' | 'eyes' | 'retro' = 'surface') => {
    change(material, `lit ${key}`, { ...uniforms, ...beam.uniforms, day, roadSpace }, {
      ...rest, head: `${head} uniform mat4 roadSpace;`, varying: `${varying} varying vec3 vThere;`,
      after: `vThere = (roadSpace * modelMatrix * vec4(transformed, 1.0)).xyz; ${after}`,
      paintHead: `${paintHead} uniform vec3 day; uniform mat4 roadSpace; ${HEADLIGHT_BEAM}`,
      last: `
        float headlight = headlightBeam(vThere);
        ${response === 'water' ? '' : response === 'eyes' ? 'outgoingLight *= min(1.6, headlight * 10.0);' : `
          if (headlight > 0.0) {
            vec3 albedo = outgoingLight / max(day, vec3(0.04));
            outgoingLight += albedo * headlightColor * headlight * ${response === 'retro' ? '2.4' : '0.95'};
          }`}
        ${last ?? ''}
      `,
    });
    return material;
  };
  const road = (look: MeshBasicMaterialParameters) => lit(daylight.paint(look), 'plain', {});

  const weatheredSteel = lit(daylight.paint(), 'weathered steel', { wear: { value: PICTURES.grit } }, {
    head: 'attribute float gloss;',
    varying: 'varying float jointWear; varying vec3 steelFace;',
    after: 'jointWear = gloss; steelFace = position;',
    paintHead: 'uniform sampler2D wear;',
    paint: `
      vec2 face = vec2(steelFace.x + steelFace.z, steelFace.y);
      float zinc = texture2D(wear, face * vec2(14.0, 11.0)).r;
      float stain = texture2D(wear, face * 6.0).g;
      float rust = jointWear * smoothstep(0.43, 0.68, stain);
      diffuseColor.rgb *= mix(vec3(0.92 + 0.16 * zinc), vec3(0.82, 0.64, 0.52), rust);`,
    last: 'outgoingLight *= vec3(1.06, 1.0, 0.88);',
  });

  /** Leaves, needles and grass. `gloss` is how far each corner moves in the wind. */
  const foliage = daylight.paint({ map: TREES.foliage, alphaTest: 0.4, side: DoubleSide });
  lit(foliage, 'foliage', { time }, {
    head: 'attribute float gloss; uniform float time;',
    place: `
      float at = position.x * 0.35 + position.z * 0.27;
      transformed.x += gloss * (sin(time * 0.9 + at) * 0.6 + sin(time * 2.3 + at * 3.1) * 0.25);
      transformed.y += gloss * sin(time * 1.6 + at * 2.3) * 0.3;`,
  });

  /** The road and the forest floor, with stones or leaves over it that are too small for the picture. */
  const fork = roadPoint(CAMPGROUND_TURN);
  const cross = `vec2(${Math.cos(fork.heading)}, ${-Math.sin(fork.heading)})`;
  const forward = `vec2(${-Math.sin(fork.heading)}, ${-Math.cos(fork.heading)})`;
  const dirt = (look: MeshBasicMaterialParameters = {}, shore = false) => lit(daylight.paint({ map: PICTURES.road, ...look }), shore ? 'shore dirt' : 'dirt', { grit: { value: PICTURES.grit } }, {
    paintHead: `uniform sampler2D grit; ${shore ? APPROACH_GROUND : ''}`,
    paint: `
      vec2 vPlace = vThere.xz;
      vec3 fine = texture2D(grit, vPlace * 0.71).rgb;
      vec3 broad = texture2D(grit, vPlace.yx * 0.23 + 0.3).rgb;
      ${shore ? `
        float shoulder = abs(vMapUv.x - 0.5) + (broad.g - 0.5) * 0.09;
        float verge = smoothstep(0.19, 0.51, shoulder);
        if (verge > 0.0) {
          // Use only the litter on either shoulder of the road photo, at the same scale in both directions.
          vec2 left = 1.0 - abs(fract(vPlace * 0.21) * 2.0 - 1.0);
          vec2 right = 1.0 - abs(fract(mat2(0.6, -0.8, 0.8, 0.6) * vPlace * 0.18 + 0.37) * 2.0 - 1.0);
          vec3 leaves = texture2D(map, vec2(0.025, 0.17) + left * vec2(0.195, 0.05)).rgb;
          vec3 moss = texture2D(map, vec2(0.777, 0.62) + right * vec2(0.188, 0.048)).rgb;
          float patches = smoothstep(0.22, 0.72, texture2D(grit, vPlace * 0.057).g);
          vec3 soil = mix(leaves, moss, 0.20 + 0.62 * patches);
          diffuseColor.rgb = mix(diffuseColor.rgb, soil * diffuse * vColor.rgb, verge);
          vec2 forkDelta = vPlace - vec2(${fork.x}, ${fork.z});
          float along = dot(forkDelta, ${forward});
          float across = dot(forkDelta, ${cross});
          if (along > 0.0 && along < ${GATE_END - CAMPGROUND_TURN}.0 && abs(across) < 4.4) {
            vec2 track = vec2(across / 12.0 + 0.5, (${FORK_Z - CAMPGROUND_TURN}.0 - along) / 48.0);
            vec3 blockedRoad = texture2D(map, track).rgb * diffuse * vColor.rgb;
            float lane = (1.0 - smoothstep(2.8, 4.4, abs(across))) * smoothstep(0.12, 0.83, verge);
            float end = 1.0 - smoothstep(${GATE_END - CAMPGROUND_TURN - 5}.0, ${GATE_END - CAMPGROUND_TURN}.0, along);
            diffuseColor.rgb = mix(diffuseColor.rgb, blockedRoad, lane * end * 0.84);
          }
        }
      ` : ''}
      ${shore ? `
        vec2 delta = vPlace - vec2(${roadPoint(CAMPGROUND_ENTRANCE).x}, ${roadPoint(CAMPGROUND_ENTRANCE).z});
        vec2 camp = mat2(${Math.cos(CAMP_YAW)}, ${Math.sin(CAMP_YAW)}, ${-Math.sin(CAMP_YAW)}, ${Math.cos(CAMP_YAW)}) * delta;
        if (abs(camp.x) < 25.0 && camp.y > -11.0 && camp.y < 1.0) {
          float entrance = (1.0 - smoothstep(15.0, 24.0, abs(camp.x))) * smoothstep(-11.0, -0.5, camp.y);
          diffuseColor.rgb = mix(diffuseColor.rgb, approachGround(camp) * diffuse, entrance);
        }
      ` : ''}
      float side = smoothstep(1.7, 2.7, abs(vPlace.x));
      diffuseColor.rgb *= 1.0 + mix(fine.r - 0.5, fine.g - 0.5, side) * 0.9 + (broad.r - 0.5) * 0.25 + (broad.b - 0.5) * 0.3;`,
    last: `
      if (headlight > 0.0) {
        float damp = smoothstep(0.63, 0.85, fine.r) * smoothstep(0.4, 0.68, broad.b);
        float grazing = 1.0 - smoothstep(0.0, 0.24, abs(normalize((roadSpace * vec4(cameraPosition, 1.0)).xyz - vThere).y));
        outgoingLight += headlightColor * headlight * damp * grazing * 0.22;
      }`,
  });

  /** Far away: `gloss` is how much of the haze lies in front of it, whatever the fog on the road does. */
  const far = (name: 'rock' | 'canopy' | 'forest') => {
    const material = daylight.paint({ map: name === 'rock' ? PICTURES.rock : TREES[name], fog: false, ...(name === 'forest' && { alphaTest: 0.4, side: DoubleSide }) });
    change(material, 'far', { haze }, {
      head: 'attribute float gloss;', varying: 'varying float vHaze;', after: 'vHaze = gloss;',
      paintHead: 'uniform vec3 haze;', last: 'outgoingLight = mix(outgoingLight, haze, vHaze);',
    });
    return material;
  };

  /** Water that runs along v. `gloss` is how white it is. */
  const river = daylight.paint({ map: PICTURES.grit, fog: false });
  change(river, 'river', { time, haze, day }, {
    head: 'attribute float gloss;', varying: 'varying float vWhite; varying vec2 vRun;', after: 'vWhite = gloss; vRun = uv;',
    paintHead: 'uniform float time; uniform vec3 haze; uniform vec3 day;',
    paint: `
      float slow = texture2D(map, vRun * vec2(1.0, 0.35) + vec2(0.0, -time * 0.02)).b;
      float quick = texture2D(map, vRun * vec2(2.3, 0.9) + vec2(0.13, -time * 0.075)).r;
      float third = texture2D(map, vRun * vec2(1.7, 0.6) + vec2(0.4, -time * 0.05)).r;
      float ripple = (quick + third) * 0.5;
      vec3 water = mix(vec3(0.045, 0.085, 0.075), vec3(0.24, 0.31, 0.32), smoothstep(0.35, 0.75, slow * 0.5 + ripple * 0.5));
      float foam = smoothstep(0.62, 0.85, ripple * 0.75 + vWhite * 0.55);
      diffuseColor.rgb = mix(mix(water, vec3(0.8, 0.84, 0.84), foam) * day, haze, 0.1);`,
  });

  /** Water on the road: it mirrors the sky. The colour of a corner is how much of it is seen. */
  const puddle = daylight.paint({ map: PICTURES.grit, transparent: true, depthWrite: false });
  lit(puddle, 'puddle', { time, haze }, {
    paintHead: 'uniform float time; uniform vec3 haze;',
    paint: `
      float ripple = texture2D(map, vThere.xz * 0.23 + time * 0.012).r - texture2D(map, vThere.zx * 0.31 - time * 0.015).r;
      float slant = 1.0 - abs(normalize((roadSpace * vec4(cameraPosition, 1.0)).xyz - vThere).y);
      diffuseColor.a = smoothstep(0.1, 0.75, vColor.r) * 0.92;
      diffuseColor.rgb = mix(vec3(0.045, 0.035, 0.025), haze * 1.1, clamp(pow(slant, 3.0) * 0.85 + ripple * 0.35, 0.0, 1.0));`,
    last: 'outgoingLight += headlightColor * headlight * max(0.0, ripple + 0.32) * 0.16;',
  }, 'water');

  const [light, late, dark, fog] = [new Color(HAZE), new Color(DUSK_HAZE), new Color(0x151e34), haze.value];
  const blue = new Color(0.86, 0.88, 1.12);
  const moonlight = new Color(0.55, 0.69, 1.08);
  const tint = new Color();
  return {
    foliage, weatheredSteel, ground: dirt(), shoreGround: dirt({}, true), branchGround: dirt({ polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    rock: far('rock'), canopy: far('canopy'), farForest: far('forest'), river, puddle, time, dusk, night, day, road, beam,
    person: (material: MeshBasicMaterial) => lit(daylight.follow(material), 'person', {}),
    reflector: (material: MeshBasicMaterial) => lit(daylight.follow(material), 'reflector', {}, {}, 'retro'),
    eyes: (material: MeshBasicMaterial) => lit(material, 'eyes', {}, {}, 'eyes'),
    bark: road({ map: TREES.bark }), things: road({ map: PICTURES.things }), signs: road({ map: PICTURES.signs }), wall: road({ map: TREES.forest, alphaTest: 0.4, side: DoubleSide }),
    /** 0 is the grey afternoon, 1 is dusk. */
    evening(part: number, darkPart: number) {
      if (part === dusk.value && darkPart === night.value) return;
      dusk.value = part;
      night.value = darkPart;
      const left = (1 - 0.62 * part) * (1 - 0.7 * darkPart);
      tint.setRGB(1, 1, 1).lerp(blue, part).lerp(moonlight, darkPart);
      day.value.copy(tint).multiplyScalar(left);
      daylight.set(left, tint);
      area.dim(left);
      fog.copy(light).lerp(late, part).lerp(dark, darkPart);
    },
  };
}
export type Paints = ReturnType<typeof makePaints>;
