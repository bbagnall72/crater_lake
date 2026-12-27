import {
  AdditiveBlending, BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Material, Matrix4, Mesh, MeshBasicMaterial, PointLight, Points, PointsMaterial, ShaderChunk, ShaderMaterial, Vector3, Vector4, type IUniform, type MeshLambertMaterial, type Object3D,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import type { Area, V3 } from '../../engine/area';
import { Panel } from '../../engine/text';
import { dice, LAYOUT, THINGS } from './layout';
import { LAMP, OFFICE_ROOM } from './models/office';
import { addMoon } from './moon';
import { PICTURES } from './pictures';

/** What is left of the light of the day, when it comes from the moon. The shadows in the pictures are its shadows. */
const MOON = new Color(0.062, 0.084, 0.135);
export const NIGHT_HAZE = 0x070b16;

const OFFICE_LIGHT = `
  uniform mat4 officeSpace; uniform vec3 officeBulb;
  float officeLight(vec3 point, vec3 normal) {
    vec3 p = (officeSpace * vec4(point, 1.0)).xyz;
    float edge = max(abs(p.x), abs(p.z));
    if (edge >= ${OFFICE_ROOM.outside} || p.y < ${OFFICE_ROOM.floor - 0.02} || p.y > ${OFFICE_ROOM.ceiling}) return 0.0;
    vec3 to = officeBulb - point;
    float far = dot(to, to);
    float facing = max(0.0, dot(normalize(normal), to) * inversesqrt(max(far, 0.001)));
    float inside = 1.0 - smoothstep(${OFFICE_ROOM.inside}, ${OFFICE_ROOM.outside}, edge);
    return inside * (0.26 + 0.44 * facing / (1.0 + 0.11 * far));
  }`;

/** All the light that falls on a place: moon, lamps, the lights that change, and the flashlight. */
const NIGHT_LIGHT = `
  uniform sampler2D lampLight; uniform sampler2D lampSide; uniform vec4 lampPlace; uniform vec3 moon;
  uniform vec4 glowAt[4]; uniform vec3 glowShine[4]; uniform vec3 beamAt; uniform vec3 beamWay; uniform float beamPower;
  vec3 nightLight(vec3 place, vec3 way) {
    vec3 facing = normalize(way);
    #ifdef DOUBLE_SIDED
      facing *= dot(facing, cameraPosition - place) < 0.0 ? -1.0 : 1.0;
    #endif
    vec3 light = moon;
    vec2 spot = (place.xz + facing.xz * 0.3 - lampPlace.xy) * lampPlace.zw;
    if (place.y < 8.0 && spot.x > 0.0 && spot.y > 0.0 && spot.x < 1.0 && spot.y < 1.0) {
      vec3 lamp = texture2D(lampLight, spot).rgb;
      vec2 side = texture2D(lampSide, spot).rg * 2.0 - 1.0;
      float one = min(1.0, length(side));
      float turned = mix(0.75, max(0.06, dot(facing, normalize(vec3(side.x, 0.55, side.y)))) * 1.5, one);
      light += lamp * lamp * 1.4 * turned * smoothstep(8.0, 2.6, place.y);
    }
    for (int i = 0; i < 4; i++) {
      vec3 to = glowAt[i].xyz - place;
      float far = dot(to, to);
      float fade = 1.0 - far * glowAt[i].w * glowAt[i].w;
      if (fade > 0.0) light += glowShine[i] * fade * fade / (0.35 + far) * max(0.0, dot(facing, to) * inversesqrt(far) * 0.8 + 0.2);
    }
    if (beamPower > 0.0) {
      vec3 out_ = place - beamAt;
      float away = length(out_);
      float aimed = smoothstep(0.905, 0.975, dot(out_ / away, beamWay));
      light += vec3(1.0, 0.94, 0.8) * beamPower * aimed * smoothstep(19.0, 6.0, away) / (1.0 + away * away * 0.07) * max(0.15, -dot(facing, out_ / away));
    }
    return light;
  }`;

/** A light that moves or flickers. `reach` is the distance at which it has faded out. */
export interface Glow { at: Vector3; color: Color; power: number; reach: number }

/** Everything that shines at night. Up to four lights change; those that do not are in a picture that camp_ground.py makes. */
export class Night {
  private at = Array.from({ length: 4 }, () => new Vector4(0, -99, 0, 1));
  private shine = Array.from({ length: 4 }, () => new Color(0, 0, 0));
  private glows: Glow[] = [];
  private uniforms: Record<string, IUniform>;
  private done = new Set<Material>();
  private beam = { at: { value: new Vector3() }, way: { value: new Vector3() }, power: { value: 0 } };
  private office = officeLamp();
  private officeSpace = { value: new Matrix4() };
  private officeBulb = { value: new Vector3(this.office.x, this.office.y, this.office.z) };
  private officeFollow = { value: new Vector4() };
  private officePaints = new Set<MeshLambertMaterial>();

  constructor(private area: Area) {
    const [x, z, wide, deep] = LAYOUT.near;
    this.uniforms = {
      lampLight: { value: PICTURES.lamps }, lampSide: { value: PICTURES.lampsides }, lampPlace: { value: new Vector4(x, z, 1 / wide, 1 / deep) },
      moon: { value: MOON }, glowAt: { value: this.at }, glowShine: { value: this.shine }, beamAt: this.beam.at, beamWay: this.beam.way, beamPower: this.beam.power,
    };
    const [[ox, oz, turn]] = THINGS.office;
    this.officeSpace.value.makeRotationY(turn * Math.PI / 180).setPosition(ox, 0, oz).invert();
    this.addSky();
    this.addLamps();
    this.followPlayer();
    area.onUpdate(() => this.update());
  }

  glow(at: V3, color: number | Color, power: number, reach: number): Glow {
    const glow = { at: new Vector3(...at), color: new Color(color), power, reach };
    this.glows.push(glow);
    return glow;
  }

  /** A lamp that is carried about: x, y, z and how strong it is, to be kept up to date. */
  follow(lamp: Vector4) { this.spots.push(lamp); return lamp; }

  /** The office lamp reaches loose things at their world position, even when held or batched on a shelf. */
  lightOffice(material: MeshLambertMaterial) {
    if (this.officePaints.has(material)) return;
    this.officePaints.add(material);
    const [before, key] = [material.onBeforeCompile, material.customProgramCacheKey()];
    material.onBeforeCompile = (shader, renderer) => {
      before.call(material, shader, renderer);
      Object.assign(shader.uniforms, { officeSpace: this.officeSpace, officeBulb: this.officeBulb, officeFollow: this.officeFollow });
      shader.vertexShader = `varying float vOfficeLight;\n${OFFICE_LIGHT}\n${shader.vertexShader}`.replace(
        '#include <project_vertex>', `#include <project_vertex>
          vOfficeLight = officeLight((modelMatrix * vec4(transformed, 1.0)).xyz, mat3(modelMatrix) * normal);`,
      );
      shader.fragmentShader = `varying float vOfficeLight; uniform vec4 officeFollow;\n${shader.fragmentShader}`
        .replace('#include <lights_fragment_begin>', ShaderChunk.lights_fragment_begin.replace(
          'getPointLightInfo( pointLight, geometryPosition, directLight );', `
            getPointLightInfo( pointLight, geometryPosition, directLight );
            // The room and porch fixtures share the moving point light. Use the bounded lamp for these props.
            if (officeFollow.w > 0.0 && distance(pointLight.position, (viewMatrix * vec4(officeFollow.xyz, 1.0)).xyz) < 0.001) {
              directLight.color = vec3(0.0);
              directLight.visible = false;
            }`,
        ))
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(1.0, 0.73, 0.44) * vOfficeLight;`);
    };
    material.customProgramCacheKey = () => `${key} office lamp`;
    material.needsUpdate = true;
  }

  /** Lets the night fall on everything that has its light in its colours. Call it when all of the area has been made. */
  fall(besides: Object3D) {
    const look = (object: Object3D) => {
      if (object === besides) return;
      object.children.forEach(look);
      if (!(object instanceof Mesh)) return;
      for (const material of [object.material].flat() as Material[]) {
        if (!(material instanceof MeshBasicMaterial) || !material.visible || material.blending === AdditiveBlending || material.userData.shines || this.done.has(material)) continue;
        this.done.add(material);
        this.darken(material, object instanceof Panel ? 0.16 : 0);
      }
    };
    look(this.area.scene);
  }

  /** `least` is light that is always there, for words that have to be read. */
  darken(material: MeshBasicMaterial, least = 0) {
    const [before, key] = [material.onBeforeCompile, material.customProgramCacheKey()];
    // Leaves lie in many layers over each other. For them the light is worked out at their corners, which costs far less.
    const coarse = material.alphaTest > 0 && material.side === DoubleSide;
    material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms, renderer) => {
      before.call(material, shader, renderer);
      Object.assign(shader.uniforms, this.uniforms);
      const passed = coarse ? 'varying vec3 nLight;' : 'varying vec3 nPlace; varying vec3 nFacing;';
      shader.vertexShader = `${passed}\n${coarse ? NIGHT_LIGHT : ''}\n${shader.vertexShader}`.replace('#include <project_vertex>', `#include <project_vertex>
        vec4 nWorld = vec4(transformed, 1.0);
        vec3 nWay = normal;
        #ifdef USE_INSTANCING
          nWorld = instanceMatrix * nWorld; nWay = mat3(instanceMatrix) * nWay;
        #endif
        ${coarse ? 'nLight = nightLight((modelMatrix * nWorld).xyz, mat3(modelMatrix) * nWay);' : 'nPlace = (modelMatrix * nWorld).xyz; nFacing = mat3(modelMatrix) * nWay;'}`);
      shader.fragmentShader = `${passed}\n${coarse ? '' : NIGHT_LIGHT}\n${shader.fragmentShader}`.replace(
        '#include <opaque_fragment>', `outgoingLight *= ${coarse ? 'nLight' : 'nightLight(nPlace, nFacing)'} + ${least.toFixed(2)};\n#include <opaque_fragment>`,
      );
    };
    material.customProgramCacheKey = () => `${key} night ${coarse} ${least}`;
    material.needsUpdate = true;
  }

  private update() {
    const eyes = this.area.game.player.head();
    // The four that matter most from here.
    const shown = this.glows.filter((g) => g.power > 0.001).sort((a, b) => a.at.distanceTo(eyes) - a.reach - b.at.distanceTo(eyes) + b.reach).slice(0, 4);
    for (let i = 0; i < 4; i++) {
      const g = shown[i];
      if (g) { this.at[i].set(g.at.x, g.at.y, g.at.z, 1 / g.reach); this.shine[i].copy(g.color).multiplyScalar(g.power); } else this.shine[i].setScalar(0);
    }
    const { beam } = this.area;
    this.beam.power.value = beam.intensity > 0 ? 1.9 : 0;
    if (!beam.intensity) return;
    beam.getWorldPosition(this.beam.at.value);
    beam.target.getWorldPosition(this.beam.way.value).sub(this.beam.at.value).normalize();
  }

  /** Hands, people and loose things are lit by the lamp nearest to the player. There is one real light, and it goes along. */
  private spots = lampSpots(this.office);
  private followPlayer() {
    const { spots } = this;
    const [porchX, porchZ] = LAYOUT.lamps[0];
    const porch = spots.find(({ x, z }) => x === porchX && z === porchZ);
    const light = new PointLight(0xffb870, 0, 11, 1.3);
    this.area.scene.add(light);
    let power = 0;
    let here: Vector4 | null = null;
    this.area.onUpdate((dt) => {
      const eyes = this.area.game.player.head();
      const near = spots.reduce((a, b) => (Math.hypot(a.x - eyes.x, a.z - eyes.z) < Math.hypot(b.x - eyes.x, b.z - eyes.z) ? a : b));
      // It goes out before it lights up somewhere else.
      power = near === here ? Math.min(1, power + dt * 2) : power - dt * 4;
      if (power <= 0) { here = near; power = 0; }
      if (here) light.position.set(here.x, here.y, here.z);
      light.intensity = 7 * power * (here?.w ?? 0);
      this.officeFollow.value.set(light.position.x, light.position.y, light.position.z, here === this.office || here === porch ? 1 : 0);
    });
  }

  private addSky() {
    const { area } = this;
    const roll = dice(99);
    const [places, colors]: number[][] = [[], []];
    const c = new Color();
    for (let i = 0; i < 1100; i++) {
      const [turn, up] = [roll() * Math.PI * 2, Math.asin(0.03 + 0.97 * roll())];
      places.push(Math.cos(turn) * Math.cos(up) * 238, Math.sin(up) * 238, Math.sin(turn) * Math.cos(up) * 238);
      const light = (0.16 + 0.84 * roll() ** 5) * Math.min(1, 0.25 + up * 3);
      c.setHSL(roll() < 0.5 ? 0.6 : 0.1, 0.35, 0.78).multiplyScalar(light * 1.3);
      colors.push(c.r, c.g, c.b);
    }
    const sky = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(places, 3)).setAttribute('color', new Float32BufferAttribute(colors, 3));
    const stars = new Points(sky, new PointsMaterial({ size: 2.2, sizeAttenuation: false, vertexColors: true, fog: false, transparent: true, depthWrite: false, blending: AdditiveBlending }));
    stars.renderOrder = 11;
    stars.frustumCulled = false;
    area.onUpdate(() => { const { x, z } = area.game.player.head(); stars.position.set(x, 0, z); });
    area.scene.add(stars);
    addMoon(area);
  }

  private addLamps() {
    this.area.scene.add(haloes(lampSpots().map(({ x, y, z, w }) => [x, y, z, 0.35 + 0.55 * w]), new Color(1, 0.72, 0.38)));
  }
}

/** The lamp in the office, just under its shade. */
function officeLamp() {
  const [[x, z, turn]] = THINGS.office;
  const at = new Vector3(...LAMP).applyAxisAngle(new Vector3(0, 1, 0), (turn * Math.PI) / 180);
  return new Vector4(x + at.x, at.y - 0.02, z + at.z, 0.9);
}

/** Where a lamp hangs, and how strong it is. */
function lampSpots(office = officeLamp()): Vector4[] {
  return [...THINGS.lamp_post.map(([x, z]) => new Vector4(x, LAYOUT.lampHeight, z, 1)), ...LAYOUT.lamps.map(([x, z, up, power]) => new Vector4(x, up, z, power)), office];
}

/** Round lights in the air, all drawn in one go: x, y, z and half the width of each in metres. With `soft` there is no bright middle: for the glow round something that is drawn itself. */
export function haloes(spots: number[][], color: Color, soft = false): Points {
  const geometry = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(spots.flatMap(([x, y, z]) => [x, y, z]), 3)).setAttribute('wide', new Float32BufferAttribute(spots.map((s) => s[3]), 1));
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { color: { value: color }, high: { value: 900 }, power: { value: 1 } },
    vertexShader: `attribute float wide; uniform float high; void main() {
      vec4 seen = modelViewMatrix * vec4(position, 1.0);
      gl_Position = projectionMatrix * seen;
      gl_PointSize = min(256.0, wide * high * projectionMatrix[1][1] / gl_Position.w);
    }`,
    fragmentShader: `uniform vec3 color; uniform float power; void main() {
      float out_ = length(gl_PointCoord - 0.5) * 2.0;
      float soft = max(0.0, 1.0 - out_);
      float glow = ${soft ? 'soft * soft * soft' : 'soft * soft * soft * 0.7 + smoothstep(0.2, 0.06, out_)'};
      gl_FragColor = vec4(color * glow * power, 1.0);
      #include <colorspace_fragment>
    }`,
  });
  const points = new Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 14;
  points.onBeforeRender = (renderer) => {
    const target = renderer.getRenderTarget();
    material.uniforms.high.value = target ? target.height : renderer.domElement.height;
  };
  return points;
}
