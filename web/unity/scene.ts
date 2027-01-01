import type { BufferAttribute, BufferGeometry, InterleavedBufferAttribute, Light, Material, Mesh, Object3D, Texture } from 'three';
import type { Asset, Attribute, Drawing, Picture, SceneObject, Shape, Surface, UnityHost } from '../src/host/unity';

type Buffer = BufferAttribute | InterleavedBufferAttribute;
type Image = { asset?: Asset; drawing?: Drawing; panelText?: Picture['text']; data?: ArrayBufferView; width?: number; height?: number };
type Version = unknown[];
type Resource = { id: number; seen: number; version: Version };
type Entry = { data: SceneObject; version: Version; matrix: number[]; visible: boolean; seen: number };
const equal = (a: Version, b: Version) => a.length === b.length && a.every((value, i) => Object.is(value, b[i]));
const buffer = (attribute: Buffer): Attribute => 'data' in attribute
  ? { array: attribute.data.array, size: attribute.itemSize, normalized: attribute.normalized, stride: attribute.data.stride, offset: attribute.offset }
  : { array: attribute.array, size: attribute.itemSize, normalized: attribute.normalized };
function stampAttribute(attribute: Buffer, version: Version) {
  version.push(attribute, attribute.itemSize, attribute.normalized);
  if ('data' in attribute) version.push(attribute.data.array, attribute.data.version, attribute.data.stride, attribute.offset);
  else version.push(attribute.array, attribute.version);
}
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
      item = { id: ++this.nextResource, seen: -1, version: [] };
      table.set(key, item);
    }
    return item;
  }

  private shape(geometry: BufferGeometry, kind: string) {
    const item = this.resource(this.shapes, geometry);
    if (item.seen === this.epoch) return item.id;
    item.seen = this.epoch;
    const { attributes, index, groups, drawRange, morphAttributes, morphTargetsRelative } = geometry;
    const version: Version = [drawRange.start, drawRange.count, morphTargetsRelative];
    for (const [name, attribute] of Object.entries(attributes)) {
      version.push(name);
      stampAttribute(attribute, version);
    }
    if (index) stampAttribute(index, version);
    for (const { start, count, materialIndex } of groups) version.push(start, count, materialIndex);
    const morph = Object.entries(morphAttributes) as [string, Buffer[]][];
    for (const [name, targets] of morph) {
      version.push(name);
      for (const target of targets) stampAttribute(target, version);
    }
    if (!equal(item.version, version)) {
      item.version = version;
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
    const version = [texture.version, texture.source.version, image, image?.asset, image?.width, image?.height,
      texture.wrapS, texture.wrapT, texture.offset.x, texture.offset.y, texture.repeat.x, texture.repeat.y,
      texture.center.x, texture.center.y, texture.rotation, texture.flipY, texture.colorSpace, texture.channel];
    if (!equal(item.version, version)) {
      item.version = version;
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
    const maps: Record<string, number> = {};
    for (const [key, value] of Object.entries(m)) {
      if (value?.isTexture) maps[key] = this.picture(value);
    }
    for (const [key, { value }] of Object.entries(m.uniforms ?? {})) {
      if (value?.isTexture) maps[key] = this.picture(value);
    }
    const data: Surface = {
      kind: m.type, name: m.name, color: color(m.color), maps, opacity: m.opacity, transparent: m.transparent,
      side: m.side, blending: m.blending, visible: m.visible, vertexColors: m.vertexColors,
      depthWrite: m.depthWrite, depthTest: m.depthTest, alphaTest: m.alphaTest,
      roughness: m.roughness, metalness: m.metalness, emissive: color(m.emissive),
    };
    const version: Version = [m.version, data.kind, data.name, ...(data.color ?? []), ...Object.entries(maps).flat(),
      data.opacity, data.transparent, data.side, data.blending, data.visible, data.vertexColors,
      data.depthWrite, data.depthTest, data.alphaTest, data.roughness, data.metalness, ...(data.emissive ?? [])];
    if (!equal(item.version, version)) {
      item.version = version;
      this.host.material(item.id, data);
    }
    return item.id;
  }

  draw(root: Object3D | null, heldRoots: readonly Object3D[] = []) {
    ++this.epoch;
    root?.updateMatrixWorld();
    const added: SceneObject[] = [], updated: SceneObject[] = [];
    const removed: number[] = [], ids: number[] = [], matrices: number[] = [], visible: number[] = [];
    const visit = (object: Object3D, shown: boolean, held: boolean) => {
      held ||= heldRoots.includes(object);
      shown &&= object.visible;
      const id = object.id;
      const parent = object.parent?.id ?? 0;
      const mesh = object as Mesh & Partial<import('three').InstancedMesh & import('three').SkinnedMesh>;
      const shape = mesh.geometry?.isBufferGeometry ? this.shape(mesh.geometry, object.type) : undefined;
      const materials = mesh.material ? (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).map((m) => this.material(m)) : undefined;
      // Places to grab are meshes whose material does not show. Their children still can.
      const drawn = shown && (!mesh.material || [mesh.material].flat().some((m) => m.visible));
      const light = object as Light & Partial<import('three').SpotLight & import('three').HemisphereLight>;
      const target = light.target;
      const lighting = light.isLight ? {
        color: light.color.toArray(), intensity: light.intensity, distance: light.distance, decay: light.decay,
        angle: light.angle, penumbra: light.penumbra, target: target?.id,
        targetPosition: target && target.matrixWorld.elements.slice(12, 15), ground: color(light.groundColor),
      } : undefined;
      const instances = mesh.isInstancedMesh ? {
        count: mesh.count!, matrices: mesh.instanceMatrix!.array, colors: mesh.instanceColor?.array,
      } : undefined;
      const skeleton = mesh.isSkinnedMesh ? mesh.skeleton : undefined;
      const morph = mesh.morphTargetInfluences;
      const roadsideFirstIndex = Number(object.userData.roadsideFirstIndex ?? 0);
      const version: Version = [parent, object.name, object.type, object.renderOrder, shape, roadsideFirstIndex, held, object.castShadow, object.receiveShadow, ...(materials ?? [])];
      if (lighting) version.push(...lighting.color, lighting.intensity, lighting.distance, lighting.decay, lighting.angle,
        lighting.penumbra, lighting.target, ...(lighting.targetPosition ?? []), ...(lighting.ground ?? []));
      if (instances) version.push(instances.count, instances.matrices, mesh.instanceMatrix!.version, instances.colors, mesh.instanceColor?.version);
      if (skeleton) version.push(skeleton, ...mesh.bindMatrix!.elements);
      if (morph) version.push(...morph);
      let entry = this.objects.get(id);
      const matrix = object.matrixWorld.elements;
      if (!entry || entry.visible !== drawn || !equal(entry.matrix, matrix)) {
        ids.push(id);
        matrices.push(...matrix);
        visible.push(+drawn);
      }
      if (!entry || !equal(entry.version, version)) {
        const skin = skeleton && {
          bones: Uint32Array.from(skeleton.bones, (bone) => bone.id),
          inverses: Float32Array.from(skeleton.boneInverses.flatMap((inverse) => inverse.elements)),
          bind: Float32Array.from(mesh.bindMatrix!.elements),
        };
        const data = { id, parent, name: object.name, kind: object.type, order: object.renderOrder, shape, materials, roadsideFirstIndex,
          held, castShadow: object.castShadow, receiveShadow: object.receiveShadow, light: lighting, instances, skin, morph: morph?.slice() };
        (entry ? updated : added).push(data);
        entry = { data, version, matrix: matrix.slice(), visible: drawn, seen: this.epoch };
        this.objects.set(id, entry);
      } else {
        for (let i = 0; i < 16; i++) entry.matrix[i] = matrix[i];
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
