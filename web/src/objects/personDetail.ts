import { BufferAttribute, BufferGeometry, MathUtils, type MeshBasicMaterial, type SkinnedMesh } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const NEAR = 19;
const FAR = 26;

/** Both detail levels share the skeleton, atlas and draw call. Only the transition draws both sets of triangles. */
export function personDetail(skin: SkinnedMesh, paint: MeshBasicMaterial, indices: readonly number[]) {
  const full = skin.geometry.clone();
  const simplified = new BufferGeometry();
  const vertices = [...new Set(indices)];
  const remap = new Map(vertices.map((vertex, i) => [vertex, i]));
  const subset = (source: BufferAttribute) => {
    const values = source.array.slice(0, vertices.length * source.itemSize);
    vertices.forEach((vertex, i) => {
      values.set(source.array.subarray(vertex * source.itemSize, (vertex + 1) * source.itemSize), i * source.itemSize);
    });
    return new BufferAttribute(values, source.itemSize, source.normalized);
  };
  for (const [name, attribute] of Object.entries(full.attributes)) {
    simplified.setAttribute(name, subset(attribute as BufferAttribute));
  }
  for (const name of ['position', 'normal', 'color'] as const) {
    const targets = full.morphAttributes[name];
    if (targets) simplified.morphAttributes[name] = targets.map(target => subset(target as BufferAttribute));
  }
  simplified.morphTargetsRelative = full.morphTargetsRelative;
  simplified.setIndex(indices.map(i => remap.get(i)!));
  full.setAttribute('farDetail', new BufferAttribute(new Uint8Array(full.attributes.position.count), 1));
  simplified.setAttribute('farDetail', new BufferAttribute(new Uint8Array(vertices.length).fill(1), 1));
  const geometry = mergeGeometries([full, simplified])!;
  const nearCount = full.index!.count;
  skin.geometry = geometry;

  const fade = { value: 0 };
  paint.onBeforeCompile = shader => {
    shader.uniforms.detailFade = fade;
    shader.vertexShader = 'attribute float farDetail;\nvarying float vFarDetail;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFarDetail = farDetail;');
    shader.fragmentShader = 'uniform float detailFade;\nvarying float vFarDetail;\n' + shader.fragmentShader
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        if (detailFade > 0.0 && detailFade < 1.0) {
          vec2 pixel = floor(gl_FragCoord.xy);
          float threshold = fract(52.9829189 * fract(dot(pixel, vec2(0.06711056, 0.00583715))));
          if ((threshold < detailFade) != (vFarDetail > 0.5)) discard;
        }`);
  };
  return (distance: number) => {
    fade.value = MathUtils.smoothstep(distance, NEAR, FAR);
    const start = fade.value === 1 ? nearCount : 0;
    const end = fade.value === 0 ? nearCount : nearCount + indices.length;
    geometry.setDrawRange(start, end - start);
  };
}
