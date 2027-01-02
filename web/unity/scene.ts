import { BufferAttribute, PlaneGeometry, type BufferGeometry, type InterleavedBufferAttribute, type Light, type Material,
  type Mesh, type Object3D, type Scene, type Texture } from 'three';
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
type Resource = { kind: 'shape' | 'material' | 'picture'; id: number; seen: number; prepared?: Scene; version: Version };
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

/** What src/areas/campground/night.ts tells about its lights. */
interface NightLight { lamps: { light: Texture; side: Texture }; writeTo(out: number[]): void }

/** One stream per session. Resources are identified by number even when many meshes share them. */
export class SceneBridge {
  private sprite?: PlaneGeometry;
  private puffUVs = new WeakMap<BufferGeometry, BufferAttribute>();
  private shapes = new WeakMap<BufferGeometry, Resource>();
  private materials = new WeakMap<Material, Resource>();
  private pictures = new WeakMap<Texture, Resource>();
  private objects = new Map<number, Entry>();
  private epoch = 0;
  private resources = new Map<number, Resource>();
  private root: Scene | null = null;
  private area = '';
  private environment = '';
  private nextResource = 0;
  private night?: NightLight;
  private nightNow: number[] = [];
  private nightSent: number[] = [];

  private sendNight() {
    const { night, nightNow, nightSent } = this;
    if (!night || !this.host.night) return;
    const [light, side] = [this.picture(night.lamps.light), this.picture(night.lamps.side)];
    night.writeTo(nightNow);
    nightNow.push(light, side);
    if (nightNow.length === nightSent.length && nightNow.every((value, i) => value === nightSent[i])) return;
    this.host.night(nightNow.slice(0, -2), light, side);
    [this.nightNow, this.nightSent] = [nightSent, nightNow];
  }

  constructor(private host: UnityHost) {}

  renderPicture(texture: Texture, camera: import('three').PerspectiveCamera) {
    if (!this.host.renderPicture) return;
    this.host.renderPicture(this.picture(texture), {
      matrix: camera.matrixWorld.toArray(), fov: camera.fov, aspect: camera.aspect, near: camera.near, far: camera.far,
    });
  }

  preparePicture(texture: Texture) {
    this.picture(texture);
    if (this.root) this.pictures.get(texture)!.prepared = this.root;
  }

  prepareMesh(object: Object3D) {
    const { geometry, material } = object as Mesh;
    if (geometry?.isBufferGeometry) {
      this.shape(geometry, object.type);
      if (this.root) this.shapes.get(geometry)!.prepared = this.root;
    }
    if (!material) return;
    for (const coat of Array.isArray(material) ? material : [material]) {
      this.material(coat);
      if (this.root) this.materials.get(coat)!.prepared = this.root;
    }
  }

  private resource<T extends object>(table: WeakMap<T, Resource>, key: T, kind: Resource['kind']) {
    let item = table.get(key);
    if (!item || !item.id) {
      item = { kind, id: ++this.nextResource, seen: -1, version: new Version() };
      table.set(key, item);
      if (this.host.release) this.resources.set(item.id, item);
    }
    return item;
  }

  private readonly treeCells = new WeakMap<Object3D, { cell: BufferAttribute; version: number; values: Uint8Array }>();

  private changedCells(object: Object3D, cell: BufferAttribute, count: number, added: boolean) {
    const previous = added ? undefined : this.treeCells.get(object);
    if (previous?.cell === cell && previous.version === cell.version && previous.values.length === count) return;
    const values = new Uint8Array(count);
    let changed = previous?.values.length !== count;
    for (let i = 0; i < count; i++) {
      values[i] = cell.getX(i) + 8 * cell.getY(i);
      changed ||= values[i] !== previous?.values[i];
    }
    this.treeCells.set(object, { cell, version: cell.version, values });
    return changed && count > 0 ? values : undefined;
  }

  private shape(geometry: BufferGeometry, kind: string) {
    const item = this.resource(this.shapes, geometry, 'shape');
    if (item.seen === this.epoch) return item.id;
    item.seen = this.epoch;
    const { attributes, index, groups, drawRange, morphAttributes, morphTargetsRelative } = geometry;
    const version = item.version.start();
    version.push(drawRange.start);
    version.push(drawRange.count);
    version.push(morphTargetsRelative);
    for (const name in attributes) {
      if (name === 'fireFoot' || name === 'fireLook' || name === 'cell') continue;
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
      const layers = Object.fromEntries(Object.entries(attributes)
        .filter(([name]) => name !== 'fireFoot' && name !== 'fireLook' && name !== 'cell')
        .map(([name, attribute]) => [name, buffer(attribute)]));
      if (!attributes.uv && attributes.puff) {
        let uv = this.puffUVs.get(geometry);
        if (!uv) {
          const values = new Float32Array(attributes.puff.count * 2);
          for (let i = 0; i < attributes.puff.count; i++) values[i * 2] = attributes.puff.getX(i);
          this.puffUVs.set(geometry, uv = new BufferAttribute(values, 2));
        }
        layers.uv = buffer(uv);
      }
      const data: Shape = {
        topology: kind === 'Line' || kind === 'LineSegments' || kind === 'LineLoop' || kind === 'Points' ? kind : undefined,
        attributes: layers, treeCard: attributes.cell ? true : undefined,
        index: index && buffer(index), groups, range: drawRange, relativeMorphs: morphTargetsRelative,
        morph: Object.fromEntries(morph.map(([name, targets]) => [name, targets.map(buffer)])),
      };
      this.host.shape(item.id, data);
    }
    return item.id;
  }

  private picture(texture: Texture) {
    const item = this.resource(this.pictures, texture, 'picture');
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
        file: image?.asset, width: image?.width ?? 0, height: image?.height ?? 0, target: texture.isRenderTargetTexture,
        drawing: image?.panelText ? undefined : image?.drawing?.slice(), text: image?.panelText,
        pixels: image?.data, wrap: [texture.wrapS, texture.wrapT], offset: texture.offset.toArray(), repeat: texture.repeat.toArray(),
        center: texture.center.toArray(), rotation: texture.rotation, flipY: texture.flipY, colorSpace: texture.colorSpace, channel: texture.channel,
      });
    }
    return item.id;
  }

  private material(material: Material) {
    const item = this.resource(this.materials, material, 'material');
    if (item.seen === this.epoch) return item.id;
    item.seen = this.epoch;
    const m = material as Material & Partial<import('three').MeshStandardMaterial & import('three').ShaderMaterial>;
    const u = m.uniforms;
    const bridge = m.userData.bridgeEffect;
    const halo = bridge === 'halo' || bridge === 'haloSoft';
    const effect = bridge === 'treeLeaves' ? 'treeNear' : halo ? 'halo' :
      bridge === 'treeMiddle' || bridge === 'treeFar' || bridge === 'treeNear' ||
        bridge === 'windows' || bridge === 'windowSpill' ? bridge :
      u?.moon ? 'moon' : u?.upperClouds ? 'dome' : u?.white && u.amount ? 'veil' : u?.behind ? 'mirror' :
      u?.closure ? 'eyelids' :
      m.vertexShader?.includes('fireFoot') ? u?.fine ? 'flame' : 'smoke' : undefined;
    const effectValues = halo ? [...u!.color.value.toArray(), u!.power.value * (bridge === 'haloSoft' ? -1 : 1)] :
      effect === 'windows' || effect === 'windowSpill' ? [0, 0, 0, Number(effect === 'windowSpill')] :
      effect === 'treeNear' ? [Number(bridge === 'treeLeaves')] :
      effect === 'moon' ? [u!.time.value] :
      effect === 'dome' ? [u!.flash.value, u!.dim.value, u!.horizon.value, u!.height.value] :
      effect === 'veil' ? [u!.amount.value, u!.white.value] :
      effect === 'eyelids' ? [u!.closure.value] :
      effect === 'smoke' ? [Number(m.fragmentShader!.includes('0.20, 0.085'))] :
      effect === 'mirror' ? [u!.ready.value, u!.dim.value, u!.aside.value, u!.turned.value,
        ...u!.right.value.toArray(), ...u!.up.value.toArray(), ...u!.away.value.toArray(), ...u!.wide.value.toArray()] : undefined;
    const night = m.userData.night as { least: number; coarse: boolean; light: NightLight } | undefined;
    if (night) this.night = night.light;
    const version = item.version.start();
    version.push(m.version);
    version.push(this.area);
    version.push(night);
    version.push(m.type);
    version.push(m.name);
    version.list(effectValues);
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
    version.push(m.fog);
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
        kind: m.type, name: m.name, color: color(m.color) ?? (m.uniforms?.roadShift ? [0.36, 0.39, 0.41] : undefined), maps, opacity: m.opacity, transparent: m.transparent,
        side: m.side, blending: m.blending, visible: m.visible, fog: m.fog, vertexColors: m.vertexColors,
        depthWrite: m.depthWrite, depthTest: m.depthTest, alphaTest: m.alphaTest,
        roughness: m.roughness, metalness: m.metalness, emissive: color(m.emissive), effect, effectValues,
        night: night && (night.coarse ? -1 - night.least : 1 + night.least),
      } satisfies Surface);
    }
    return item.id;
  }

  draw(root: Scene | null, heldRoots: readonly Object3D[] = [], area = '',
    view?: { renderer: import('three').WebGLRenderer; camera: import('three').Camera }) {
    const changedRoot = this.root !== root;
    this.root = root;
    this.area = area;
    if (this.host.environment) {
      const background = root?.background;
      const fog = root?.fog;
      const data = {
        area, background: background && 'isColor' in background ? background.toArray() : undefined,
        fog: fog ? { color: fog.color.toArray(), ...('density' in fog
          ? { density: fog.density } : { near: fog.near, far: fog.far }) } : undefined,
      };
      const key = JSON.stringify(data);
      if (key !== this.environment) {
        this.environment = key;
        this.host.environment(data);
      }
    }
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
      if (view && shown && root && (mesh.isMesh || object.type === 'Points') && Object.hasOwn(mesh, 'onBeforeRender')) {
        const paint = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
        Reflect.apply(mesh.onBeforeRender, mesh, [view.renderer, root, view.camera, mesh.geometry, paint, null]);
      }
      const geometry = mesh.geometry ?? (object.type === 'Sprite' ? (this.sprite ??= new PlaneGeometry()) : undefined);
      const shape = geometry?.isBufferGeometry ? this.shape(geometry, object.type) : undefined;
      const cell = mesh.isInstancedMesh ? geometry?.attributes.cell as BufferAttribute | undefined : undefined;
      const fire = geometry as import('three').InstancedBufferGeometry | undefined;
      const foot = fire?.attributes.fireFoot as BufferAttribute | undefined;
      const look = fire?.attributes.fireLook as BufferAttribute | undefined;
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
      const eye = object as import('three').PerspectiveCamera;
      const viewRange = eye.isPerspectiveCamera ? [eye.near, eye.far] : undefined;
      const entry = this.objects.get(id);
      const old = entry?.data;
      const material = single && this.material(single);
      const version = entry?.version ?? (multiple || light.isLight || mesh.isInstancedMesh || skeleton || morph || viewRange || foot ? new Version() : undefined);
      version?.start();
      if (viewRange) version!.list(viewRange);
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
        version!.push(cell?.version);
      }
      if (foot && look) {
        version!.push(fire!.instanceCount);
        if (shown) {
          version!.push(foot.version);
          version!.push(look.version);
        }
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
          cells: cell && this.changedCells(object, cell, mesh.count!, !entry),
        } : undefined;
        const emitters = foot && look && {
          count: fire!.instanceCount, feet: foot.array.subarray(0, fire!.instanceCount * 3),
          looks: look.array.subarray(0, fire!.instanceCount * 4),
        };
        const skin = skeleton && {
          bones: Uint32Array.from(skeleton.bones, (bone) => bone.id),
          inverses: Float32Array.from(skeleton.boneInverses.flatMap((inverse) => inverse.elements)),
          bind: Float32Array.from(mesh.bindMatrix!.elements),
        };
        const data = { id, parent, name: object.name, kind: object.type, order: object.renderOrder, shape, materials, roadsideFirstIndex,
          held, castShadow: object.castShadow, receiveShadow: object.receiveShadow, viewRange, light: lighting, instances, emitters, skin, morph: morph?.slice() };
        (entry ? updated : added).push(data);
        this.objects.set(id, { data, version, matrix: matrix.slice(), visible: drawn, seen: this.epoch });
      } else {
        if (moved) for (let i = 0; i < 16; i++) entry.matrix[i] = matrix[i];
        entry.visible = drawn;
        entry.seen = this.epoch;
      }
      for (const child of object.children) visit(child, shown, held);
    };
    this.night = undefined;
    if (root) visit(root, true, false);
    this.sendNight();
    for (const [id, entry] of this.objects) {
      if (entry.seen !== this.epoch) {
        removed.push(id);
        this.objects.delete(id);
      }
    }
    this.host.scene({ added, updated, removed: Uint32Array.from(removed), ids: Uint32Array.from(ids),
      matrices: Float64Array.from(matrices), visible: Uint8Array.from(visible) });
    if (this.host.release && (changedRoot || removed.length || this.epoch % 72 === 0)) {
      const dead = { shape: [] as number[], material: [] as number[], picture: [] as number[] };
      for (const [id, item] of this.resources) {
        if (item.seen === this.epoch) {
          item.prepared = undefined;
          continue;
        }
        if (item.prepared === root) continue;
        this.resources.delete(id);
        dead[item.kind].push(id);
        item.id = 0;
        item.prepared = undefined;
        item.version = new Version();
      }
      if (dead.shape.length || dead.material.length || dead.picture.length)
        this.host.release(dead.shape, dead.material, dead.picture);
    }
  }
}
