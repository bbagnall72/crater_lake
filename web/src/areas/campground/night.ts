import {
  AdditiveBlending, Box3, BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Material, MathUtils, Matrix4, Mesh, MeshBasicMaterial, PointLight, Points, PointsMaterial, ShaderChunk, Vector3, Vector4, type IUniform, type MeshLambertMaterial, type Object3D,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import type { Area, V3 } from '../../engine/area';
import { Panel } from '../../engine/text';
import { dice, LAYOUT, THINGS } from './layout';
import { COTTAGE_BULB, TRAILER_LAMP_A, TRAILER_LAMP_C } from './models/buildings';
import { DOCK_BULB, DOCK_HEIGHT, MAP_BULB } from './models/lakeside';
import { LAMP, OFFICE_ROOM, PORCH_BULB } from './models/office';
import { haloes } from '../../engine/haloes';
import { CEILING, FLOOR } from './models/washroom';
import { addMoon } from './moon';
import { HEADLIGHT_BEAM, HeadlightBeam } from '../../truck/headlightBeam';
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
  uniform int glowCount; uniform vec4 glowAt[4]; uniform vec3 glowShine[4]; uniform vec4 glowRoom[4]; uniform vec3 beamAt; uniform vec3 beamWay; uniform float beamPower;
  ${HEADLIGHT_BEAM}
  vec3 nightFacing(vec3 place, vec3 way) {
    vec3 facing = normalize(way);
    #ifdef DOUBLE_SIDED
      facing *= dot(facing, (campSpace * vec4(cameraPosition, 1.0)).xyz - place) < 0.0 ? -1.0 : 1.0;
    #endif
    return facing;
  }
  vec3 fixedNightLight(vec3 place, vec3 facing) {
    vec3 light = moon;
    vec2 spot = (place.xz + facing.xz * 0.3 - lampPlace.xy) * lampPlace.zw;
    if (place.y < 8.0 && spot.x > 0.0 && spot.y > 0.0 && spot.x < 1.0 && spot.y < 1.0) {
      vec3 lamp = texture2D(lampLight, spot).rgb;
      if (max(lamp.r, max(lamp.g, lamp.b)) > 0.001) {
        vec2 side = texture2D(lampSide, spot).rg * 2.0 - 1.0;
        float one = min(1.0, length(side));
        float turned = mix(0.75, max(0.06, dot(facing, normalize(vec3(side.x, 0.55, side.y)))) * 1.5, one);
        light += lamp * lamp * 1.4 * turned * smoothstep(8.0, 2.6, place.y);
      }
    }
    return light;
  }
  vec3 liveNightLight(vec3 place, vec3 facing) {
    vec3 light = vec3(0.0);
    int lamps = beamPower > 0.0 ? 1 : 0;
    for (int i = 0; i < glowCount; i++) {
      vec3 to = glowAt[i].xyz - place;
      float far = dot(to, to);
      float fade = 1.0 - far * glowAt[i].w * glowAt[i].w;
      if (fade > 0.0) {
        vec4 room = glowRoom[i];
        bool inside = room.x >= room.z || (place.x >= room.x && place.z >= room.y && place.x <= room.z && place.z <= room.w &&
          place.y >= ${FLOOR - 0.004} && place.y <= ${CEILING + 0.003});
        if (inside) {
          light += glowShine[i] * fade * fade / (0.35 + far) * max(0.0, dot(facing, to) * inversesqrt(max(far, 0.001)) * 0.8 + 0.2);
          if (++lamps == 2) break;
        }
      }
    }
    if (beamPower > 0.0) {
      vec3 out_ = place - beamAt;
      float away = length(out_);
      float aimed = smoothstep(0.905, 0.975, dot(out_ / away, beamWay));
      light += vec3(1.0, 0.94, 0.8) * beamPower * aimed * smoothstep(19.0, 6.0, away) / (1.0 + away * away * 0.07) * max(0.15, -dot(facing, out_ / away));
    }
    light += headlightColor * headlightBeam(place);
    return light;
  }
  vec3 nightLight(vec3 place, vec3 way) {
    vec3 facing = nightFacing(place, way);
    return fixedNightLight(place, facing) + liveNightLight(place, facing);
  }`;

/** A light that moves or flickers. `reach` is the distance at which it has faded out. */
export interface Glow { at: Vector3; color: Color; power: number; reach: number; room?: [number, number, number, number] }

/** Everything that shines at night. Up to four lights change; those that do not are in a picture that camp_ground.py makes. */
export class Night {
  private at = Array.from({ length: 4 }, () => new Vector4(0, -99, 0, 1));
  private shine = Array.from({ length: 4 }, () => new Color(0, 0, 0));
  private rooms = Array.from({ length: 4 }, () => new Vector4());
  private glows: Glow[] = [];
  private glowCount = { value: 0 };
  private uniforms: Record<string, IUniform>;
  private officeUniforms: Record<string, IUniform>;
  private officeBounds: Box3;
  private officeGlows = { value: 0 };
  private officeAt: Vector4[] = [];
  private officeShine: Color[] = [];
  private officeRooms: Vector4[] = [];
  private done = new Set<Material>();
  private beam = { at: { value: new Vector3() }, way: { value: new Vector3() }, power: { value: 0 } };
  private truckBeam = new HeadlightBeam();
  private office = officeLamp();
  private officeSpace = { value: new Matrix4() };
  private officeBulb = { value: new Vector3(this.office.x, this.office.y, this.office.z) };
  private officeFollow = { value: new Vector4() };
  private officePaints = new Set<MeshLambertMaterial>();

  constructor(private area: Area, joining: boolean) {
    const [x, z, wide, deep] = LAYOUT.near;
    this.uniforms = {
      lampLight: { value: PICTURES.lamps }, lampSide: { value: PICTURES.lampsides }, lampPlace: { value: new Vector4(x, z, 1 / wide, 1 / deep) },
      ...this.truckBeam.uniforms,
      moon: { value: MOON }, campSpace: { value: area.areaFromWorld }, glowCount: this.glowCount, glowAt: { value: this.at }, glowShine: { value: this.shine }, glowRoom: { value: this.rooms }, beamAt: this.beam.at, beamWay: this.beam.way, beamPower: this.beam.power,
    };
    const [[ox, oz, turn]] = THINGS.office;
    const frame = this.officeSpace.value.makeRotationY(turn * Math.PI / 180).setPosition(ox, 0, oz);
    const { outside: edge, ceiling } = OFFICE_ROOM;
    // Includes the entire lining, including trim and the beams under the ceiling.
    this.officeBounds = new Box3(new Vector3(-edge, 0, -edge), new Vector3(edge, ceiling + 0.15, edge)).applyMatrix4(frame);
    frame.invert();
    this.officeUniforms = {
      ...this.uniforms, glowCount: this.officeGlows, glowAt: { value: this.officeAt },
      glowShine: { value: this.officeShine }, glowRoom: { value: this.officeRooms },
    };
    if (!joining) this.addSky();
    this.addLamps();
    this.followPlayer();
    area.onPreview(() => this.update());
  }

  headlights(at: Vector3, angle: number, power: number, pitch = 0) {
    this.truckBeam.set(at, angle, pitch, power);
  }

  glow(at: V3, color: number | Color, power: number, reach: number, room?: Glow['room']): Glow {
    const glow = { at: new Vector3(...at), color: new Color(color), power, reach, room };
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
      Object.assign(shader.uniforms, { officeSpace: this.officeSpace, officeBulb: this.officeBulb, officeFollow: this.officeFollow, officeSpaceFromWorld: this.uniforms.campSpace, officeWorldFromSpace: { value: this.area.worldFromArea } });
      shader.vertexShader = `varying float vOfficeLight; uniform mat4 officeSpaceFromWorld;\n${OFFICE_LIGHT}\n${shader.vertexShader}`.replace(
        '#include <project_vertex>', `#include <project_vertex>
          vec4 officePoint = vec4(transformed, 1.0);
          vec3 officeNormal = normal;
          #ifdef USE_INSTANCING
            officePoint = instanceMatrix * officePoint;
            officeNormal = mat3(instanceMatrix) * officeNormal;
          #endif
          vOfficeLight = officeLight((officeSpaceFromWorld * modelMatrix * officePoint).xyz, mat3(officeSpaceFromWorld * modelMatrix) * officeNormal);`,
      );
      shader.fragmentShader = `varying float vOfficeLight; uniform vec4 officeFollow; uniform mat4 officeWorldFromSpace;\n${shader.fragmentShader}`
        .replace('#include <lights_fragment_begin>', ShaderChunk.lights_fragment_begin.replace(
          'getPointLightInfo( pointLight, geometryPosition, directLight );', `
            getPointLightInfo( pointLight, geometryPosition, directLight );
            // The room and porch fixtures share the moving point light. Use the bounded lamp for these props.
            if (officeFollow.w > 0.0 && distance(pointLight.position, (viewMatrix * officeWorldFromSpace * vec4(officeFollow.xyz, 1.0)).xyz) < 0.001) {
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
  fall(besides: Object3D) { for (const _ of this.fallSteps(besides)) { void _; } }

  *fallSteps(besides: Object3D) {
    const pending: Object3D[] = [this.area.scene];
    let count = 0;
    while (pending.length) {
      const object = pending.pop()!;
      if (object === besides) continue;
      for (const child of object.children) pending.push(child);
      if (++count % 48 === 0) yield;
      if (!(object instanceof Mesh)) continue;
      for (const material of [object.material].flat() as Material[]) {
        if (!(material instanceof MeshBasicMaterial) || !material.visible || material.blending === AdditiveBlending || material.userData.shines || this.done.has(material)) continue;
        this.darken(material, object instanceof Panel ? 0.16 : 0);
      }
    }
  }

  /** `least` is light that is always there, for words that have to be read. */
  darken(material: MeshBasicMaterial, least = 0, officeLining = false) {
    this.done.add(material);
    const [before, key] = [material.onBeforeCompile, material.customProgramCacheKey()];
    // Leaves lie in many layers over each other. For them the light is worked out at their corners, which costs far less.
    const coarse = material.alphaTest > 0 && material.side === DoubleSide;
    material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms, renderer) => {
      before.call(material, shader, renderer);
      Object.assign(shader.uniforms, officeLining ? this.officeUniforms : this.uniforms);
      const passed = 'uniform mat4 campSpace; ' + (coarse || officeLining ? 'varying vec3 nLight; ' : '') + (coarse ? '' : 'varying vec3 nPlace; varying vec3 nFacing;');
      shader.vertexShader = `${passed}\n${coarse || officeLining ? NIGHT_LIGHT : ''}\n${shader.vertexShader}`.replace('#include <project_vertex>', `#include <project_vertex>
        vec4 nWorld = vec4(transformed, 1.0);
        vec3 nWay = normal;
        #ifdef USE_INSTANCING
          nWorld = instanceMatrix * nWorld; nWay = mat3(instanceMatrix) * nWay;
        #endif
        ${coarse ? 'nLight = nightLight((campSpace * modelMatrix * nWorld).xyz, mat3(campSpace * modelMatrix) * nWay);' : 'nPlace = (campSpace * modelMatrix * nWorld).xyz; nFacing = mat3(campSpace * modelMatrix) * nWay;'}
        ${officeLining ? 'nLight = fixedNightLight(nPlace, nightFacing(nPlace, nFacing));' : ''}`);
      const light = coarse ? 'nLight' : officeLining ? 'nLight + liveNightLight(nPlace, nightFacing(nPlace, nFacing))' : 'nightLight(nPlace, nFacing)';
      shader.fragmentShader = `${passed}\n${coarse ? '' : NIGHT_LIGHT}\n${shader.fragmentShader}`.replace(
        '#include <opaque_fragment>', `outgoingLight *= ${light} + ${least.toFixed(2)};\n#include <opaque_fragment>`,
      );
    };
    // A host that draws with shaders of its own reads here what falls on this material.
    // Not enumerable, because a copy of the material writes userData as JSON.
    Object.defineProperty(material.userData, 'night', { value: { least, coarse, light: this }, configurable: true });
    material.customProgramCacheKey = () => `${key} night ${coarse} ${officeLining} ${least}`;
    material.needsUpdate = true;
  }

  /** The state of all lights as plain numbers, four by four, in the order of NIGHT_LIGHT, and the two pictures of the fixed lamps. */
  readonly lamps = { light: PICTURES.lamps, side: PICTURES.lampsides };
  writeTo(out: number[]) {
    const { lampPlace, headlamp, headAim } = this.uniforms;
    out.length = 0;
    out.push(MOON.r, MOON.g, MOON.b, this.glowCount.value, ...(lampPlace.value as Vector4).toArray());
    for (const at of this.at) out.push(at.x, at.y, at.z, at.w);
    for (const shine of this.shine) out.push(shine.r, shine.g, shine.b, 0);
    for (const room of this.rooms) out.push(room.x, room.y, room.z, room.w);
    out.push(...this.beam.at.value.toArray(), this.beam.power.value, ...this.beam.way.value.toArray(), 0);
    out.push(...(headlamp.value as Vector4).toArray(), ...(headAim.value as Vector3).toArray(), 0);
    out.push(...this.area.areaFromWorld.elements);
  }

  private update() {
    const eyes = this.area.eyes();
    // The four that matter most from here.
    const shown = this.glows.filter((g) => g.power > 0.001).sort((a, b) => a.at.distanceTo(eyes) - a.reach - b.at.distanceTo(eyes) + b.reach).slice(0, 4);
    this.glowCount.value = shown.length;
    this.officeGlows.value = 0;
    shown.forEach((g, i) => {
      this.at[i].set(g.at.x, g.at.y, g.at.z, 1 / g.reach);
      this.shine[i].copy(g.color).multiplyScalar(g.power);
      if (g.room) this.rooms[i].set(...g.room);
      else this.rooms[i].setScalar(0);
      if (this.officeBounds.distanceToPoint(g.at) < g.reach) {
        const slot = this.officeGlows.value++;
        this.officeAt[slot] = this.at[i];
        this.officeShine[slot] = this.shine[i];
        this.officeRooms[slot] = this.rooms[i];
      }
    });
    for (let i = this.officeGlows.value; i < 4; i++) {
      this.officeAt[i] = this.at[0];
      this.officeShine[i] = this.shine[0];
      this.officeRooms[i] = this.rooms[0];
    }
    const { beam } = this.area;
    this.beam.power.value = beam.intensity > 0 ? 1.9 : 0;
    if (!beam.intensity) return;
    beam.getWorldPosition(this.beam.at.value).applyMatrix4(this.area.areaFromWorld);
    beam.target.getWorldPosition(this.beam.way.value).applyMatrix4(this.area.areaFromWorld).sub(this.beam.at.value).normalize();
  }

  /** Hands, people and loose things are lit by the lamp nearest to the player. There is one real light, and it goes along. */
  private spots = lampSpots(this.office);
  private followPlayer() {
    const { spots } = this;
    const porch = spots[THINGS.lamp_post.length];
    const light = new PointLight(0xffb870, 0, 11, 1.3);
    this.area.scene.add(light);
    let power = 0;
    let here: Vector4 | null = null;
    this.area.onPreview((dt) => {
      const eyes = this.area.eyes();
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
    const stars = new Points(sky, new PointsMaterial({ size: 1.1, sizeAttenuation: false, vertexColors: true, fog: false, transparent: true, depthWrite: false, blending: AdditiveBlending }));
    stars.renderOrder = 11;
    stars.frustumCulled = false;
    area.onPreview(() => { const { x, z } = area.eyes(); stars.position.set(x, 0, z); });
    area.scene.add(stars);
    addMoon(area);
  }

  private addLamps() {
    this.area.scene.add(haloes(lampSpots().map(({ x, y, z, w }) => [x, y, z, 0.35 + 0.55 * w]), new Color(1, 0.72, 0.38)));
  }
}

/** The lamp in the office, just under its shade. */
function officeLamp() {
  return fixture(THINGS.office[0], LAMP, 0.9);
}

function fixture([x, z, turn]: V3, bulb: V3, power: number) {
  const at = new Vector3(...bulb).applyAxisAngle(new Vector3(0, 1, 0), MathUtils.degToRad(turn));
  return new Vector4(x + at.x, at.y, z + at.z, power);
}

/** The fixed glows use the centres of the bulbs in the models. */
export function lampSpots(office = officeLamp()): Vector4[] {
  return [
    ...THINGS.lamp_post.map(([x, z]) => new Vector4(x, LAYOUT.lampHeight, z, 1)),
    fixture(THINGS.office[0], PORCH_BULB, 0.8),
    fixture(THINGS.dock[0], [DOCK_BULB[0], DOCK_BULB[1] + DOCK_HEIGHT, DOCK_BULB[2]], 0.4),
    fixture(THINGS.cottage_red[0], COTTAGE_BULB, 0.45),
    fixture(THINGS.cottage_yellow[0], COTTAGE_BULB, 0.45),
    fixture(THINGS.cottage_orange[0], COTTAGE_BULB, 0.4),
    fixture(THINGS.trailer_a[0], TRAILER_LAMP_A, 0.35),
    fixture(THINGS.trailer_c[1], TRAILER_LAMP_C, 0.3),
    fixture(THINGS.map_board[0], MAP_BULB, 0.75),
    office,
  ];
}
