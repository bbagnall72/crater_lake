import type { BufferAttribute, BufferGeometry, InterleavedBufferAttribute, Light, Material, Mesh, Object3D, Texture } from 'three';
import type { Asset, Attribute, Drawing, Picture, SceneObject, Shape, Surface, UnityHost } from '../src/host/unity';

type Buffer = BufferAttribute | InterleavedBufferAttribute;
type Image = { asset?: Asset; drawing?: Drawing; panelText?: Picture['text']; data?: ArrayBufferView; width?: number; height?: number };
/** What something looked like in the last picture. It is compared while it is written down, so that nothing is built for what stays the same. */
class Version {
  private values: unknown[] = [];
  private at = 0;
  private changed = true;

  start() {
    this.at = 0;
    this.changed = false;
    return this;
  }

  push(value: unknown) {
    const { values, at } = this;
    const old = values[at];
    if (at >= values.length || (old !== value && (old === old || value === value))) {
      values[at] = value;
      this.changed = true;
    }
    this.at++;
  }

  list(values: ArrayLike<unknown> | undefined) {
    if (!values) return this.push(undefined);
    for (let i = 0; i < values.length; i++) this.push(values[i]);
  }

  /** Whether anything differs from the time before. */
  done() {
    if (this.values.length !== this.at) {
      this.values.length = this.at;
      this.changed = true;
    }
    return this.changed;
  }
}
/** The pictures of a material that the host knows what to do with. */
const MAPS = ['map', 'normalMap', 'emissiveMap', 'alphaMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'lightMap', 'bumpMap', 'envMap'] as const;
const PARTS = ['r', 'g', 'b'] as const;
const EMPTY_MATERIALS: readonly Material[] = [];
type Resource = { id: number; seen: number; version: Version };
type Entry = { data: SceneObject & { roadsideFirstIndex: number }; version?: Version; matrix: number[]; visible: boolean; seen: number };
const buffer = (attribute: Buffer): Attribute => 'data' in attribute
  ? { array: attribute.data.array, size: attribute.itemSize, normalized: attribute.normalized, stride: attribute.data.stride, offset: attribute.offset }
  : { array: attribute.array, size: attribute.itemSize, normalized: attribute.normalized };
function stampAttribute(attribute: Buffer, version: Version) {
  version.push(attribute);
  version.push(attribute.itemSize);
  version.push(attribute.normalized);
  if ('data' in attribute) {
    version.push(attribute.data.array);
    version.push(attribute.data.version);
    version.push(attribute.data.stride);
    version.push(attribute.offset);
  } else {
    version.push(attribute.array);
    version.push(attribute.version);
  }
}
const sameMatrix = (a: number[], b: number[]) => {
  for (let i = 0; i < 16; i++) if (a[i] !== b[i]) return false;
  return true;
};
const color = (value: { toArray(): number[] } | undefined) => value?.toArray();

/** One stream per session. Resources are identified by number even when many meshes share them. */
export class SceneBridge {
  private shapes = new WeakMap<BufferGeometry, Resource>();
  private materials = new WeakMap<Material, Resource>();
  private pictures = new WeakMap<Texture, Resource>();
  private objects = new Map<number, Entry>();
  private epoch = 0;
  private nextResource = 0;

  constructor(private host: UnityHost) {}

  private resource<T extends object>(table: WeakMap<T, Resource>, key: T) {
    let item = table.get(key);
    if (!item) {
      item = { id: ++this.nextResource, seen: -1, version: new Version() };
      table.set(key, item);
    }
    return item;
  }

  private shape(geometry: BufferGeometry, kind: string) {
    const item = this.resource(this.shapes, geometry);
    if (item.seen === this.epoch) return item.id;
    item.seen = this.epoch;
    const { attributes, index, groups, drawRange, morphAttributes, morphTargetsRelative } = geometry;
    const version = item.version.start();
    version.push(drawRange.start);
    version.push(drawRange.count);
    version.push(morphTargetsRelative);
    for (const name in attributes) {
      version.push(name);
      stampAttribute(attributes[name], version);
    }
    if (index) stampAttribute(index, version);
    for (const group of groups) {
      version.push(group.start);
      version.push(group.count);
      version.push(group.materialIndex);
    }
    for (const name in morphAttributes) {
      version.push(name);
      for (const target of (morphAttributes as Record<string, Buffer[]>)[name]) stampAttribute(target, version);
    }
    if (version.done()) {
      const morph = Object.entries(morphAttributes) as [string, Buffer[]][];
      const data: Shape = {
        topology: kind === 'Line' || kind === 'LineSegments' || kind === 'LineLoop' || kind === 'Points' ? kind : undefined,
        attributes: Object.fromEntries(Object.entries(attributes).map(([name, attribute]) => [name, buffer(attribute)])),
        index: index && buffer(index), groups, range: drawRange, relativeMorphs: morphTargetsRelative,
        morph: Object.fromEntries(morph.map(([name, targets]) => [name, targets.map(buffer)])),
      };
      this.host.shape(item.id, data);
    }
    return item.id;
  }

  private picture(texture: Texture) {
    const item = this.resource(this.pictures, texture);
    if (item.seen === this.epoch) return item.id;
    item.seen = this.epoch;
    const image = texture.image as Image | undefined;
    const version = item.version.start();
    version.push(texture.version);
    version.push(texture.source.version);
    version.push(image);
    version.push(image?.asset);
    version.push(image?.width);
    version.push(image?.height);
    version.push(texture.wrapS);
    version.push(texture.wrapT);
    version.push(texture.offset.x);
    version.push(texture.offset.y);
    version.push(texture.repeat.x);
    version.push(texture.repeat.y);
    version.push(texture.center.x);
    version.push(texture.center.y);
    version.push(texture.rotation);
    version.push(texture.flipY);
    version.push(texture.colorSpace);
    version.push(texture.channel);
    if (version.done()) {
      this.host.picture(item.id, {
        file: image?.asset, width: image?.width ?? 0, height: image?.height ?? 0,
        drawing: image?.panelText ? undefined : image?.drawing?.slice(), text: image?.panelText,
        pixels: image?.data, wrap: [texture.wrapS, texture.wrapT], offset: texture.offset.toArray(), repeat: texture.repeat.toArray(),
        center: texture.center.toArray(), rotation: texture.rotation, flipY: texture.flipY, colorSpace: texture.colorSpace, channel: texture.channel,
      });
    }
    return item.id;
  }

  private material(material: Material) {
    const item = this.resource(this.materials, material);
    if (item.seen === this.epoch) return item.id;
    item.seen = this.epoch;
    const m = material as Material & Partial<import('three').MeshStandardMaterial & import('three').ShaderMaterial>;
    const version = item.version.start();
    version.push(m.version);
    version.push(m.type);
    version.push(m.name);
    for (const part of PARTS) version.push(m.color?.[part]);
    for (const part of PARTS) version.push(m.emissive?.[part]);
    for (const key of MAPS) {
      const texture = (m as unknown as Record<string, unknown>)[key] as Texture | null | undefined;
      version.push(texture?.isTexture ? this.picture(texture) : 0);
    }
    for (const key in m.uniforms) {
      const { value } = m.uniforms[key];
      if (value?.isTexture) {
        version.push(key);
        version.push(this.picture(value));
      }
    }
    version.push(m.opacity);
    version.push(m.transparent);
    version.push(m.side);
    version.push(m.blending);
    version.push(m.visible);
    version.push(m.vertexColors);
    version.push(m.depthWrite);
    version.push(m.depthTest);
    version.push(m.alphaTest);
    version.push(m.roughness);
    version.push(m.metalness);
    if (version.done()) {
      const maps: Record<string, number> = {};
      for (const key of MAPS) {
        const texture = (m as unknown as Record<string, unknown>)[key] as Texture | null | undefined;
        if (texture?.isTexture) maps[key] = this.picture(texture);
      }
      for (const key in m.uniforms) if (m.uniforms[key].value?.isTexture) maps[key] = this.picture(m.uniforms[key].value);
      this.host.material(item.id, {
        kind: m.type, name: m.name, color: color(m.color), maps, opacity: m.opacity, transparent: m.transparent,
        side: m.side, blending: m.blending, visible: m.visible, vertexColors: m.vertexColors,
        depthWrite: m.depthWrite, depthTest: m.depthTest, alphaTest: m.alphaTest,
        roughness: m.roughness, metalness: m.metalness, emissive: color(m.emissive),
      } satisfies Surface);
    }
    return item.id;
  }

  draw(root: Object3D | null, heldRoots: readonly Object3D[] = []) {
    ++this.epoch;
    root?.updateMatrixWorld();
    const added: SceneObject[] = [], updated: SceneObject[] = [];
    const removed: number[] = [], ids: number[] = [], matrices: number[] = [], visible: number[] = [];
    const visit = (object: Object3D, shown: boolean, held: boolean) => {
      held ||= heldRoots.length > 0 && heldRoots.includes(object);
      shown &&= object.visible;
      const id = object.id;
      const parent = object.parent?.id ?? 0;
      const mesh = object as Mesh & Partial<import('three').InstancedMesh & import('three').SkinnedMesh>;
      const shape = mesh.geometry?.isBufferGeometry ? this.shape(mesh.geometry, object.type) : undefined;
      const finish = mesh.material;
      const multiple = Array.isArray(finish);
      const single = multiple ? undefined : finish;
      const coats = multiple ? finish : EMPTY_MATERIALS;
      let coated = single ? single.visible : !finish;
      const light = object as Light & Partial<import('three').SpotLight & import('three').HemisphereLight>;
      const target = light.target;
      const skeleton = mesh.isSkinnedMesh ? mesh.skeleton : undefined;
      const morph = mesh.morphTargetInfluences;
      const roadsideFirstIndex = Number(object.userData.roadsideFirstIndex ?? 0);
      const entry = this.objects.get(id);
      const old = entry?.data;
      const material = single && this.material(single);
      const version = entry?.version ?? (multiple || light.isLight || mesh.isInstancedMesh || skeleton || morph ? new Version() : undefined);
      version?.start();
      for (const coat of coats) {
        version!.push(this.material(coat));
        // Places to grab are meshes whose material does not show. Their children still can.
        coated ||= coat.visible;
      }
      const drawn = shown && coated;
      if (light.isLight) {
        for (const part of PARTS) version!.push(light.color[part]);
        version!.push(light.intensity);
        version!.push(light.distance);
        version!.push(light.decay);
        version!.push(light.angle);
        version!.push(light.penumbra);
        version!.push(target?.id);
        for (let i = 12; i < 15; i++) version!.push(target?.matrixWorld.elements[i]);
        for (const part of PARTS) version!.push(light.groundColor?.[part]);
      }
      if (mesh.isInstancedMesh) {
        version!.push(mesh.count);
        version!.push(mesh.instanceMatrix!.array);
        version!.push(mesh.instanceMatrix!.version);
        version!.push(mesh.instanceColor?.array);
        version!.push(mesh.instanceColor?.version);
      }
      if (skeleton) {
        version!.push(skeleton);
        version!.list(mesh.bindMatrix!.elements);
      }
      if (morph) version!.list(morph);
      const matrix = object.matrixWorld.elements;
      const moved = !entry || !sameMatrix(entry.matrix, matrix);
      if (moved || entry?.visible !== drawn) {
        ids.push(id);
        for (let i = 0; i < 16; i++) matrices.push(matrix[i]);
        visible.push(+drawn);
      }
      if (version?.done() || !entry || !old || old.parent !== parent || old.name !== object.name || old.kind !== object.type ||
        old.order !== object.renderOrder || old.shape !== shape || old.roadsideFirstIndex !== roadsideFirstIndex ||
        old.held !== held || old.castShadow !== object.castShadow || old.receiveShadow !== object.receiveShadow ||
        (single ? old.materials?.length !== 1 || old.materials[0] !== material : !!old.materials !== !!finish)) {
        const materials = single ? [material!] : finish ? coats.map((coat) => this.material(coat)) : undefined;
        const lighting = light.isLight ? {
          color: light.color.toArray(), intensity: light.intensity, distance: light.distance, decay: light.decay,
          angle: light.angle, penumbra: light.penumbra, target: target?.id,
          targetPosition: target && target.matrixWorld.elements.slice(12, 15), ground: color(light.groundColor),
        } : undefined;
        const instances = mesh.isInstancedMesh ? {
          count: mesh.count!, matrices: mesh.instanceMatrix!.array, colors: mesh.instanceColor?.array,
        } : undefined;
        const skin = skeleton && {
          bones: Uint32Array.from(skeleton.bones, (bone) => bone.id),
          inverses: Float32Array.from(skeleton.boneInverses.flatMap((inverse) => inverse.elements)),
          bind: Float32Array.from(mesh.bindMatrix!.elements),
        };
        const data = { id, parent, name: object.name, kind: object.type, order: object.renderOrder, shape, materials, roadsideFirstIndex,
          held, castShadow: object.castShadow, receiveShadow: object.receiveShadow, light: lighting, instances, skin, morph: morph?.slice() };
        (entry ? updated : added).push(data);
        this.objects.set(id, { data, version, matrix: matrix.slice(), visible: drawn, seen: this.epoch });
      } else {
        if (moved) for (let i = 0; i < 16; i++) entry.matrix[i] = matrix[i];
        entry.visible = drawn;
        entry.seen = this.epoch;
      }
      for (const child of object.children) visit(child, shown, held);
    };
    if (root) visit(root, true, false);
    for (const [id, entry] of this.objects) {
      if (entry.seen !== this.epoch) {
        removed.push(id);
        this.objects.delete(id);
      }
    }
    this.host.scene({ added, updated, removed: Uint32Array.from(removed), ids: Uint32Array.from(ids),
      matrices: Float64Array.from(matrices), visible: Uint8Array.from(visible) });
  }
}
