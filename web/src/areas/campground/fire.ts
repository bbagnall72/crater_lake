import { range } from '../../nature/shy';
import type { Effect } from '../../engine/sound';
import { AdditiveBlending, BufferGeometry, Color, DynamicDrawUsage, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshStandardMaterial, NormalBlending, PlaneGeometry, ShaderMaterial, Vector3, type Group, type Material, type MeshBasicMaterial } from 'three';
import type { Area } from '../../engine/area';
import { Builder } from '../../engine/build';
import type { Prop } from '../../engine/physics';
import type { Wind } from '../../nature/wind';
import type { Night } from './night';
import { PICTURES } from './pictures';
import { THINGS } from './layout';

/** Something in a fire catches after so many seconds, and is ashes after so many more. */
const [CATCHES, LASTS] = [1.1, 48];
/** Taken out of the fire it goes on burning for a while. */
const GOES_OUT = 14;
/** How many things burn with flames of their own at the same time. */
const PYRES = 3;
/** Heavier than this for its size it is no wood, cloth or plastic: it only gets black. */
const WONT_BURN = 800;
const TINS = /^(beans|corn|tuna|ham|oats|soup|peaches|wine|whiskey|jar|radio|lantern|till|pen_jar)/;
const CHAR = new Color(0.02, 0.016, 0.015);
/** How long a hand has been out of the fire before Wally has something to say about it. */
const AFTER = 1.2;
const OUCHES = ['ouch_1', 'ouch_2', 'ouch_3', 'ouch_4', 'ouch_5'];

interface Fire { place: Group; x: number; z: number; size: number; burning: number }
interface Burning { prop: Prop; heat: number; burnt: number; flame: number; own: { mesh: Mesh; paint: Material; before: Material; color: Color }[]; solid: boolean; size: number; gone: number; said: boolean }

/** The campfires: flames, a light and a crackle. What is thrown in burns up, and a hand does not belong in there. */
export class Fires {
  private all: Fire[] = [];
  private burning = new Map<Prop, Burning>();
  private consumed = new WeakSet<Prop>();
  private flameBatch: ReturnType<typeof flames>;
  private smokeBatch: ReturnType<typeof smoke>;
  private pyres: { flames: ReturnType<ReturnType<typeof flames>>; smoke: ReturnType<ReturnType<typeof smoke>>; on?: Burning; power: number }[];
  /** How often a hand was burnt. For the tests. */
  ouches = 0;

  constructor(private area: Area, private wind: Wind, private night?: Night) {
    this.flameBatch = flames(area);
    this.smokeBatch = smoke(area, !!night);
    this.pyres = Array.from({ length: PYRES }, (_, i) => ({ flames: this.flameBatch(5 + i * 3.7), smoke: this.smokeBatch(i), power: 0 }));
    area.register('fires', this);
    area.onUpdate((dt) => this.burn(dt));
    this.watchHands();
  }

  /** `light` is a real light, for people and loose things. */
  add([x, z]: [number, number], size = 1, light = true) {
    const { area, night } = this;
    const place = area.group([x, 0.1, z]);
    if (!night) {
      const ash = new Builder();
      ash.rod(0.42 * size, 0.013, [0, -0.075, 0], { sides: 11, color: 0x554f49, top: 0.38 * size });
      for (let i = 0; i < 16; i++) {
        const turn = i * 2.39996, radius = Math.sqrt(i / 16) * 0.35 * size;
        ash.box([0.049, 0.009, 0.036], [Math.sin(turn) * radius, -0.066, Math.cos(turn) * radius], {
          color: i % 3 ? 0x79736c : 0x37322e, turn: [0, i * 53, 0],
        });
      }
      place.add(new Mesh(ash.build(), new MeshStandardMaterial({ vertexColors: true })));
      const haze = this.smokeBatch(x);
      haze.at(x, 0.06, z);
      area.onUpdate((dt) => haze.show(dt, 0.21 * size, 0.09, this.wind.force * 0.44));
      return null;
    }
    const fire: Fire = { place, x, z, size, burning: 0 };
    this.all.push(fire);
    const own = this.flameBatch(x);
    own.at(x, 0.1, z);
    const haze = this.smokeBatch(x);
    haze.at(x, 0.55 * size, z);
    // At night the light comes from low in the flames, so that faces are lit from below.
    const lamp = light ? area.lamp([x, night ? 0.4 : 0.8, z], { color: night ? 0xff8a3a : 0xffa050, strength: 3, reach: night ? 9 : 6 }) : null;
    const glow = night?.glow([x, 0.55, z], 0xff8c3c, 0, 12);
    const crackle = area.loop('fire', place, 1.8);
    const pitch = range(0.93, 1.07);
    let nextPop = area.time + range(1, 6);
    let lastPop = 0;
    let more = 0;
    area.onUpdate((dt) => {
      more += (Math.min(2, fire.burning) - more) * Math.min(1, dt * 1.5);
      const t = own.time;
      own.show(dt, size * (1 + 0.22 * more), 1);
      haze.show(dt, size, 0.2 + 0.12 * more, this.wind.force);
      const loud = (0.55 + 0.22 * more) * size;
      crackle.set(loud, pitch - 0.04 * more);
      if (area.time >= nextPop) {
        nextPop = area.time + range(0.9, 5.5) / (1 + 0.45 * more);
        const feet = area.game.player.feet();
        if (Math.hypot(feet.x - x, feet.z - z) < 11) {
          lastPop = (lastPop + Math.floor(range(1, 10))) % 10;
          area.sound.play(`fire_pop_${lastPop + 1}` as Effect, place, pitch * range(0.93, 1.09), loud * range(0.28, 0.62), 1.8);
        }
      }
      if (!night) return;
      const flicker = (1 + 0.1 * Math.sin(t * 9.1) + 0.09 * Math.sin(t * 14.7 + 1) + 0.12 * Math.sin(t * 3.3) * Math.sin(t * 5.9)) * (1 + 0.3 * more);
      glow!.power = 3.4 * size * flicker;
      if (lamp) {
        lamp.intensity = 7 * flicker;
        lamp.position.set(x + 0.05 * Math.sin(t * 7.3), 0.4 + 0.04 * Math.sin(t * 11), z + 0.05 * Math.cos(t * 6.1));
      }
    });
    return lamp;
  }

  /** 0 to 1: how much something burns with flames of its own. */
  flameOf(prop: Prop) { return this.burning.get(prop)?.flame ?? 0; }

  /** A replacement appears at home after a prop burns up. The office still counts the loss. */
  burnt(prop: Prop) { return this.consumed.has(prop) || (this.burning.get(prop)?.burnt ?? 0) >= 0.02; }

  /** The fire that something lies or is held in. */
  private under(prop: Prop): Fire | undefined {
    const { x, y, z } = prop.mesh.position;
    return this.all.find((fire) => {
      if (Math.hypot(x - fire.x, z - fire.z) > 0.9 || y > 1.1) return false;
      // The part of it that is nearest to the middle of the flames.
      const near = prop.collider.projectPoint(new Vector3(fire.x, 0.28, fire.z), true)!.point;
      return Math.hypot(near.x - fire.x, near.z - fire.z) < 0.27 * fire.size && near.y < 0.7 * fire.size;
    });
  }

  private burn(dt: number) {
    const { area } = this;
    for (const fire of this.all) fire.burning = 0;
    for (const prop of area.physics.props) {
      const fire = this.burning.get(prop)?.gone ? undefined : this.under(prop);
      let one = this.burning.get(prop);
      if (!one && !fire) continue;
      if (!one) this.burning.set(prop, one = this.start(prop));
      if (one.gone) { this.comeBack(one, dt); continue; }
      one.heat = Math.max(0, Math.min(1.6, one.heat + (fire ? dt / CATCHES : -dt / 3)));
      const lit = !one.solid && one.heat > (one.flame > 0.05 ? 0 : 1);
      if (fire && one.heat > 1 && !one.said) this.remark(one);
      one.flame = fire && lit ? Math.min(1, one.flame + dt * 0.7) : Math.max(0, one.flame - dt / GOES_OUT);
      if (fire) fire.burning += one.flame;
      if (one.solid) { if (fire) one.burnt = Math.min(0.5, one.burnt + dt / 30); } else one.burnt = Math.min(1, one.burnt + (one.flame * dt) / LASTS);
      this.blacken(one);
      if (!fire && one.flame <= 0 && one.heat <= 0 && one.burnt < 0.02) this.burning.delete(prop);
      if (one.burnt >= 1 && !prop.held) this.vanish(one);
    }
    this.showPyres(dt);
  }

  private start(prop: Prop): Burning {
    const look = prop.made?.look;
    const size = look?.box ? Math.max(...look.box) : 0.2;
    return { prop, heat: 0, burnt: 0, flame: 0, own: [], solid: TINS.test(prop.tag) || (look?.material?.density ?? 500) > WONT_BURN, size, gone: 0, said: false };
  }

  /** Its colours go black. It gets paint of its own for that. */
  private blacken(one: Burning) {
    if (one.burnt <= 0) return;
    if (!one.own.length) {
      one.prop.mesh.traverse((mesh) => {
        if (!(mesh instanceof Mesh) || Array.isArray(mesh.material) || !mesh.material.visible || !('color' in mesh.material)) return;
        const before = mesh.material as MeshBasicMaterial;
        const paint = before.clone();
        // A clone forgets what was done to the shader.
        Object.assign(paint, { onBeforeCompile: before.onBeforeCompile, customProgramCacheKey: before.customProgramCacheKey });
        mesh.material = paint;
        one.own.push({ mesh, paint, before, color: paint.color.clone() });
      });
    }
    const dark = Math.min(1, one.burnt * 3.2);
    for (const { paint, color } of one.own) (paint as MeshBasicMaterial).color.copy(color).lerp(CHAR, dark);
    // Toward the end it falls together.
    one.prop.mesh.scale.setScalar(1 - 0.5 * Math.max(0, (one.burnt - 0.72) / 0.28));
  }

  private vanish(one: Burning) {
    one.gone = 0.001;
    this.consumed.add(one.prop);
    one.prop.mesh.visible = false;
    one.prop.heavy = true; // no hand finds it
    one.prop.body.setEnabled(false);
  }

  /** Ashes are no help to anybody who still needs it. While nobody looks, there is another one where it was. */
  private comeBack(one: Burning, dt: number) {
    const { prop } = one;
    one.gone += dt;
    const camera = this.area.game.player.camera;
    const to = prop.home.clone().sub(camera.getWorldPosition(new Vector3()));
    const seen = to.length() < 14 && to.normalize().dot(camera.getWorldDirection(new Vector3())) > 0.35;
    if (one.gone < 4 || (seen && one.gone < 90)) return;
    for (const { mesh, before, paint } of one.own) { mesh.material = before; paint.dispose(); }
    prop.mesh.visible = true;
    prop.mesh.scale.setScalar(1);
    prop.heavy = false;
    prop.body.setEnabled(true);
    this.area.physics.sendHome(prop);
    this.burning.delete(prop);
  }

  /** What burns the most has flames and smoke of its own. */
  private showPyres(dt: number) {
    const most = [...this.burning.values()].filter((b) => !b.gone && (b.flame > 0 || b.heat > 0.4)).sort((a, b) => b.flame - a.flame).slice(0, PYRES);
    for (const pyre of this.pyres) {
      if (pyre.on && !most.includes(pyre.on)) { pyre.power -= dt * 2; if (pyre.power <= 0) pyre.on = undefined; }
      if (!pyre.on) { pyre.on = most.find((b) => !this.pyres.some((p) => p.on === b)); pyre.power = 0; }
      const { on } = pyre;
      if (on && most.includes(on)) pyre.power = Math.min(1, pyre.power + dt);
      const flame = on ? on.flame * pyre.power : 0;
      if (on) {
        const { x, y, z } = on.prop.mesh.position;
        pyre.flames.at(x, y - 0.05, z, on.size * 0.4);
        pyre.smoke.at(x, y + 0.1 + 0.3 * flame, z);
      }
      const size = 0.45 + (on?.size ?? 0) * 0.75;
      pyre.flames.show(dt, size * (0.35 + 0.65 * flame), flame);
      pyre.smoke.show(dt, size, on ? Math.max(0.5 * Math.min(1, on.heat), 1.3 * flame) * pyre.power : 0, this.wind.force);
    }
  }

  private remark(one: Burning) {
    one.said = true;
    const node = one.prop.tag === 'log' ? 'burns_log' : one.prop.tag.endsWith('cooler') ? 'burns_cooler' : 'burns_other';
    if (this.told.has(node)) return;
    this.told.add(node);
    void this.area.wait(1.5).then(() => this.area.remark(node));
  }
  private told = new Set<string>();

  /** A hand in the flames hurts, again and again, until it is out. */
  private watchHands() {
    const { area } = this;
    const [palm, last] = [new Vector3(), { next: 0, out: 0, line: 0, burnt: false }];
    area.onUpdate((dt) => {
      let inside = false;
      for (const hand of area.game.player.hands) {
        const spots = [hand.hold.getWorldPosition(palm), hand.fingertip()];
        if (!spots.some((p) => p && this.all.some((f) => p.y > 0.02 && p.y < 0.72 * f.size && Math.hypot(p.x - f.x, p.z - f.z) < (0.36 - 0.26 * (p.y / f.size)) * f.size + 0.03))) continue;
        inside = true;
        hand.pulse(0.9, 30);
      }
      last.next -= dt;
      if (inside) {
        last.out = 0;
        last.burnt = true;
        if (last.next > 0) return;
        last.next = area.game.dialogue.shout(area, OUCHES[last.line++ % OUCHES.length]) + 0.25;
        this.ouches++;
      } else if (last.burnt && (last.out += dt) > AFTER) {
        last.burnt = false;
        if (!this.told.has('ouch_after')) area.remark('ouch_after');
        this.told.add('ouch_after');
      }
    });
  }
}

/** All flames, or all smoke, share a draw. Each emitter keeps its own position and animation. */
function fireBatch(area: Area, shape: BufferGeometry, paint: ShaderMaterial, renderOrder: number, initialExtra = 0) {
  const capacity = PYRES + THINGS.fire_stones.length;
  const foot = new InstancedBufferAttribute(new Float32Array(capacity * 3), 3).setUsage(DynamicDrawUsage);
  const look = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(DynamicDrawUsage);
  const geometry = new InstancedBufferGeometry();
  geometry.setIndex(shape.index);
  for (const [name, attribute] of Object.entries(shape.attributes)) geometry.setAttribute(name, attribute);
  geometry.setAttribute('fireFoot', foot);
  geometry.setAttribute('fireLook', look);
  geometry.instanceCount = 0;
  const mesh = new Mesh(geometry, paint);
  mesh.renderOrder = renderOrder;
  mesh.frustumCulled = false;
  mesh.visible = false;
  area.scene.add(mesh);
  const emitters: { foot: Vector3; write: (index: number) => void; power: number }[] = [];
  const pack = () => {
    let count = 0;
    for (const emitter of emitters) if (emitter.power > 0.01) emitter.write(count++);
    geometry.instanceCount = count;
    mesh.visible = count > 0;
    if (count) foot.needsUpdate = look.needsUpdate = true;
  };
  return (seed: number) => {
    let time = Math.abs(seed), size = 1, extra = initialExtra;
    const emitter = {
      foot: new Vector3(), power: 0,
      write(i: number) {
        foot.setXYZ(i, emitter.foot.x, emitter.foot.y, emitter.foot.z);
        look.setXYZW(i, time, size, emitter.power, extra);
      },
    };
    emitters.push(emitter);
    return {
      get time() { return time; },
      at(x: number, y: number, z: number) { emitter.foot.set(x, y, z); },
      get extra() { return extra; },
      set extra(value: number) { extra = value; },
      get power() { return emitter.power; },
      show(dt: number, large: number, power: number) {
        time += dt;
        size = large;
        emitter.power = power;
        pack();
      },
    };
  };
}

/** Flames that are always turned to the eyes. */
function flames(area: Area) {
  const paint = new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { fine: { value: PICTURES.fine } },
    vertexShader: `attribute vec3 fireFoot; attribute vec4 fireLook; varying vec2 vAt; varying vec2 vFlame; void main() {
      vAt = uv;
      vec3 foot = fireFoot;
      float size = fireLook.y;
      float before = fireLook.w;
      vFlame = fireLook.xz;
      vec2 to = normalize(cameraPosition.xz - foot.xz);
      vec3 world = foot + size * vec3(position.x * to.y, position.y, -position.x * to.x) + before * vec3(to.x, 0.0, to.y);
      gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
    }`,
    fragmentShader: `uniform sampler2D fine; varying vec2 vAt; varying vec2 vFlame; void main() {
      float time = vFlame.x;
      float power = vFlame.y;
      float a = texture2D(fine, vAt * vec2(0.21, 0.13) - vec2(0.02 * time, time * 0.21)).b;
      float b = texture2D(fine, vAt * vec2(0.43, 0.22) + vec2(0.31, -time * 0.34)).g;
      float side = abs(vAt.x - 0.5 + (a - 0.5) * 0.7 * vAt.y) * 2.0;
      float body = (1.0 - vAt.y) * 1.25 - side * 1.25 + (a + b - 1.0) * 1.5 * (0.35 + vAt.y);
      float heat = smoothstep(0.05, 0.75, body) * smoothstep(0.0, 0.07, vAt.y) * power;
      gl_FragColor = vec4(vec3(1.0, 0.16 + 0.46 * heat, 0.01 + 0.22 * heat * heat) * heat * 1.1, 1.0);
      #include <colorspace_fragment>
    }`,
  });
  const emitter = fireBatch(area, new PlaneGeometry(0.75, 0.85).translate(0, 0.42, 0), paint, 14);
  return (seed: number) => {
    const one = emitter(seed);
    return {
      get time() { return one.time; },
      /** The offset brings the flame in front of the object that burns. */
      at(x: number, y: number, z: number, front = 0) { one.at(x, y, z); one.extra = front; },
      show: one.show,
    };
  };
}

const PUFFS = 11;
/** Puffs of smoke that rise, grow and drift off with the wind. They all go in one drawing. */
function smoke(area: Area, night: boolean) {
  const [corner, puff, order]: number[][] = [[], [], []];
  for (let i = 0; i < PUFFS; i++) {
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { corner.push(x, y, 0); puff.push(i / PUFFS); }
    order.push(...[0, 1, 2, 0, 2, 3].map((k) => i * 4 + k));
  }
  const shape = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(corner, 3)).setAttribute('puff', new Float32BufferAttribute(puff, 1)).setIndex(order);
  const paint = new ShaderMaterial({
    transparent: true, depthWrite: false, blending: NormalBlending, uniforms: { clouds: { value: PICTURES.clouds } },
    vertexShader: `attribute float puff; attribute vec3 fireFoot; attribute vec4 fireLook;
      varying vec2 vAt; varying vec2 vPiece; varying float vThick; varying float vAge;
      void main() {
        float size = fireLook.y;
        float turn = fireLook.x * 0.19 + puff;
        float age = fract(turn);
        float self = puff * 40.0 + floor(turn) * 7.3;
        vec3 middle = fireFoot + vec3(0.09 * sin(self), 0.0, 0.09 * cos(self * 1.7)) * size;
        middle.y += (0.15 + 2.9 * age - 0.5 * age * age) * (0.6 + 0.5 * size);
        middle.x += fireLook.w * age * age * 2.6 + 0.13 * sin(self * 2.0 + age * 5.0) * age;
        middle.z += 0.16 * cos(self * 3.0 + age * 4.0) * age;
        float wide = (0.13 + 0.62 * age) * (0.55 + 0.6 * size);
        float a = self + age * 0.9;
        vec2 at = mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy;
        vec4 seen = viewMatrix * vec4(middle, 1.0);
        seen.xy += at * wide;
        vAt = position.xy; vPiece = position.xy * 0.13 + vec2(self * 0.37, self * 0.61); vAge = age;
        vThick = fireLook.z * smoothstep(0.0, 0.14, age) * pow(1.0 - age, 1.35);
        gl_Position = projectionMatrix * seen;
      }`,
    fragmentShader: `uniform sampler2D clouds; varying vec2 vAt; varying vec2 vPiece; varying float vThick; varying float vAge;
      void main() {
        float soft = max(0.0, 1.0 - dot(vAt, vAt));
        float thick = soft * smoothstep(0.18, 0.75, texture2D(clouds, vPiece).r * 0.75 + soft * 0.3) * vThick;
        ${night ? 'vec3 color = mix(vec3(0.20, 0.085, 0.030), vec3(0.030, 0.032, 0.042), smoothstep(0.02, 0.42, vAge));' : 'vec3 color = mix(vec3(0.30, 0.28, 0.26), vec3(0.52, 0.54, 0.56), vAge);'}
        gl_FragColor = vec4(color, thick * 0.7);
        #include <colorspace_fragment>
      }`,
  });
  const emitter = fireBatch(area, shape, paint, 15, 0.2);
  return (seed: number) => {
    const one = emitter(seed);
    return {
      at: one.at,
      show(dt: number, large: number, much: number, wind: number) {
        one.extra += (0.15 + wind * 0.9 - one.extra) * Math.min(1, dt);
        one.show(dt, large, one.power + (much - one.power) * Math.min(1, dt * 1.2));
      },
    };
  };
}
