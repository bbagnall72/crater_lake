import { Vector3, Vector4 } from 'three';

/** The two lamps share a midpoint, heading and aim. Each beam starts at its own lens. */
export class HeadlightBeam {
  private lamp = { value: new Vector4(0, 0, 0, 0) };
  private aim = { value: new Vector3(0, -1, 0) };
  readonly uniforms = { headlamp: this.lamp, headAim: this.aim };

  set(at: Vector3, turn: number, pitch: number, power: number) {
    const x = -Math.sin(turn);
    const z = -Math.cos(turn);
    this.aim.value.set(x, z, Math.tan(pitch));
    this.lamp.value.set(at.x + 2.49 * x, at.y + 0.91 + 2.49 * Math.sin(pitch), at.z + 2.49 * z, power);
  }

  get power() { return this.lamp.value.w; }
}

export const HEADLIGHT_BEAM = `
  uniform vec4 headlamp;
  uniform vec3 headAim;
  const vec3 headlightColor = vec3(1.0, 0.78, 0.51);
  float headlightBeam(vec3 place) {
    if (headlamp.w <= 0.0) return 0.0;
    vec3 off = place - headlamp.xyz;
    float ahead = dot(off.xz, headAim.xy);
    if (ahead < 0.0 || ahead > 82.0) return 0.0;
    float aside = dot(off.xz, vec2(-headAim.y, headAim.x));
    float spread = 0.78 + ahead * 0.02;
    vec2 angle = abs(vec2(aside - spread, aside + spread)) / (ahead + 0.9);
    vec2 shoulders = 1.0 - smoothstep(vec2(0.06), vec2(0.43), angle);
    vec2 hotspots = 1.0 - smoothstep(vec2(0.01), vec2(0.17), angle);
    float up = (off.y - ahead * headAim.z) / (ahead + 1.0);
    float cutoff = 1.0 - smoothstep(0.004, 0.032, up - clamp(aside * 0.002, 0.0, 0.008));
    float down = smoothstep(-0.48, -0.085, up);
    float reach = smoothstep(0.5, 4.0, ahead) * (1.0 - smoothstep(48.0, 82.0, ahead)) / (1.0 + ahead * ahead * 0.0008);
    return headlamp.w * cutoff * down * reach * dot(shoulders * 0.29 + hotspots * 0.37, vec2(1.0));
  }
`;
