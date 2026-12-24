import {
  Color, MeshBasicMaterial, MeshLambertMaterial, type IUniform, type LineBasicMaterial, type MeshBasicMaterialParameters, type Texture, type WebGLProgramParametersWithUniforms,
} from 'three';

/** How bright the outdoors is for everything whose light was worked out beforehand. Lamps do not reach those things. */
export class Daylight {
  private painted: { material: MeshBasicMaterial | LineBasicMaterial; own: Color }[] = [];
  private shine: IUniform<number> = { value: 1 };

  constructor(readonly full = 1) {}

  /** A material whose light is already in its colours. `gloss` makes the parts with gloss mirror a hazy sky. */
  paint({ gloss, ...look }: MeshBasicMaterialParameters & { gloss?: boolean } = {}): MeshBasicMaterial {
    const material = new MeshBasicMaterial({ vertexColors: true, ...look });
    if (gloss) mirrorSky(material, this.shine);
    return this.follow(material);
  }

  /** Makes a material go darker and lighter with the day. */
  follow<M extends MeshBasicMaterial | LineBasicMaterial>(material: M): M {
    this.painted.push({ material, own: material.color.clone() });
    material.color.multiplyScalar(this.full);
    return material;
  }

  /** 1 is as it was made, 0 is black. */
  set(part: number, tint = WHITE) {
    this.shine.value = part;
    for (const { material, own } of this.painted) material.color.copy(own).multiply(tint).multiplyScalar(part * this.full);
  }
}
const WHITE = new Color(1, 1, 1);

/** For things that lamps, the flashlight and `area.dim` have to reach. */
export function litPaint(map?: Texture, gloss = 0): MeshLambertMaterial {
  const material = new MeshLambertMaterial({ vertexColors: true, map });
  if (gloss) mirrorSky(material, { value: gloss });
  return material;
}

/** Adds the reflection of a made-up landscape, by the `gloss` of each corner. No picture has to be read for it. */
function mirrorSky(material: MeshBasicMaterial | MeshLambertMaterial, shine: IUniform<number>) {
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    shader.uniforms.shine = shine;
    shader.vertexShader = `attribute float gloss; varying float vGloss; varying vec3 vFacing; varying vec3 vPlace;\n${shader.vertexShader}`
      .replace('#include <project_vertex>', `#include <project_vertex>
        vGloss = gloss; vFacing = mat3(modelMatrix) * normal; vPlace = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
    shader.fragmentShader = `uniform float shine; varying float vGloss; varying vec3 vFacing; varying vec3 vPlace;\n${shader.fragmentShader}`
      .replace('#include <opaque_fragment>', `
        if (vGloss > 0.01) {
          vec3 look = normalize(vPlace - cameraPosition);
          vec3 facing = normalize(vFacing);
          float slant = 1.0 - abs(dot(look, facing));
          vec3 way = reflect(look, facing);
          vec3 land = mix(vec3(0.10, 0.085, 0.065), vec3(0.30, 0.235, 0.15), smoothstep(-0.9, -0.05, way.y));
          vec3 above = mix(vec3(0.86, 0.80, 0.72), vec3(0.34, 0.41, 0.52), smoothstep(0.02, 0.75, way.y));
          float soft = mix(0.3, 0.03, vGloss);
          vec3 seen = mix(land, above, smoothstep(-soft, soft, way.y)) * shine;
          float part = vGloss * vGloss * vGloss * 0.85 + vGloss * 0.42 * slant * slant * slant * slant;
          outgoingLight = mix(outgoingLight, seen, min(part, 0.95));
        }
        #include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => 'mirror';
}
