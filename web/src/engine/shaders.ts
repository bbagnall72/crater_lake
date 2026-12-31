import { Texture, type IUniform, type Material, type MeshBasicMaterial } from 'three';

const customUniforms = new WeakMap<Material, Record<string, IUniform>>();

export function shaderTextures(material: Material) {
  return Object.values(customUniforms.get(material) ?? {}).flatMap(({ value }) => value instanceof Texture ? [value] : []);
}

export interface Change { head?: string; varying?: string; place?: string; after?: string; paintHead?: string; paint?: string; last?: string }

/** Puts a few lines into a material of three.js: where corners are placed, where the colour is chosen, and at the very end. */
export function change(material: MeshBasicMaterial, key: string, uniforms: Record<string, IUniform>, { head = '', varying = '', place = '', after = '', paintHead = '', paint = '', last = '' }: Change) {
  customUniforms.set(material, uniforms);
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = `${head}\n${varying}\n${shader.vertexShader}`
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${place}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n${after}`);
    shader.fragmentShader = `${paintHead}\n${varying}\n${shader.fragmentShader}`
      .replace('#include <color_fragment>', `#include <color_fragment>\n${paint}`)
      .replace('#include <opaque_fragment>', `${last}\n#include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => `changed ${key}`;
}
