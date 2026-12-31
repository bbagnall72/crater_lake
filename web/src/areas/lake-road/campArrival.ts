import type { PreparedModels } from '../campground/models/prepare';
import { Material, Mesh, Object3D, Texture } from 'three';
import type { Area } from '../../engine/area';
import type { Hinge } from '../../engine/parts/mechanism';
import { shaderTextures } from '../../engine/shaders';
import { prepareTruckGeometry } from '../../truck/prepareGeometry';
import { CAMP_ORIGIN, CAMPGROUND_TURN, ENTRY_Z } from './shoreRoute';
import type { ImageRequest } from './campTextures.worker';
import type { Pickup } from './truck';

type Build = typeof import('../campground').buildSteps;
type Camp = ReturnType<Build> extends Generator<unknown, infer Result> ? Result : never;
const START_BUILDING = CAMPGROUND_TURN - 490;
const PARTS = ['glove_box', 'console_lid', 'tailgate', 'toolbox', ...['front_left', 'front_right', 'rear_left', 'rear_right'].map((door) => `truck_door_${door}`)];

export class CampArrival {
  readonly timing = { steps: 0, worst: 0, slowestStep: 0, stepMs: 0, phase: '', uploaded: 0, compiled: 0 };
  private staged?: Area;
  private steps?: Generator<string | void, Camp>;
  private camp?: Camp;
  private loading = false;
  private leaving = false;
  private joined = false;
  private phase = 'ground';

  constructor(private road: Area) {
    road.register('camp_stream', this.timing);
    road.onLeave(() => {
      this.leaving = true;
      if (this.staged && !this.joined) road.game.retire(this.staged);
    });
  }

  get ready() { return !!this.camp; }

  update(at: number) {
    const { road } = this;
    if (!this.loading && at >= START_BUILDING) {
      this.loading = true;
      const scenery = Promise.all([import('../campground/terrain'), import('../campground/layout'), import('../campground/models/light')]).then(
        ([{ prepareTerrain }, { TRUCK }, { WEATHER, sunFor }]) => Promise.all([
          prepareTerrain(),
          prepareTruckGeometry({ sun: sunFor(TRUCK[2]), weather: WEATHER, detailsWithin: 5 }),
        ]),
      );
      void Promise.all([import('../campground'), road.game.prepare('campground')]).then(async ([{ buildSteps, isNight }, area]) => {
        if (this.leaving) return road.game.retire(area);
        this.staged = area;
        const [[terrain, truck], models] = await Promise.all([scenery, this.prepareModels(isNight(area))]);
        if (this.leaving) return;
        this.steps = this.prepare(buildSteps(area, ENTRY_Z, terrain, truck, models), area);
      });
    }
    if (!this.steps) return;
    const start = performance.now();
    do {
      const before = performance.now();
      const step = this.steps.next();
      this.timing.steps++;
      const ms = performance.now() - before;
      if (ms > this.timing.stepMs) {
        this.timing.stepMs = ms;
        this.timing.slowestStep = this.timing.steps;
        this.timing.phase = this.phase;
      }
      if (!step.done) {
        if (step.value) this.phase = step.value;
        if (this.phase === 'decoding textures' || this.phase.startsWith('uploading textures') || this.phase === 'compiling shaders') break;
      } else {
        this.steps = undefined;
        this.camp = step.value;
      }
    } while (this.steps && performance.now() - start < 0.75);
    this.timing.worst = Math.max(this.timing.worst, performance.now() - start);
  }

  private prepareModels(dark: boolean) {
    return new Promise<PreparedModels | undefined>((resolve) => {
      const worker = new Worker(new URL('../campground/models/models.worker.ts', import.meta.url), { type: 'module' });
      const finish = (models?: PreparedModels) => {
        worker.terminate();
        resolve(models);
      };
      worker.onmessage = ({ data }: MessageEvent<PreparedModels>) => finish(data);
      worker.onerror = () => finish();
      this.road.onLeave(() => finish());
      worker.postMessage(dark);
    });
  }

  private *prepare(build: ReturnType<Build>, area: Area): Generator<string | void, Camp> {
    const camp = yield* build;
    yield 'campground voices';
    yield* area.game.dialogue.preload(area);
    const { renderer, camera } = this.road.game.player;
    const textures = new Set<Texture>();
    const variants = new Map<string, Mesh>();
    const materials = new Set<Material>();
    const nodes = [...area.scene.children];
    for (let i = 0; i < nodes.length; i++) {
      if (i % 24 === 0) yield 'collecting render assets';
      const object = nodes[i];
      for (const child of object.children) nodes.push(child);
      if (!(object instanceof Mesh)) continue;
      for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
        if (!materials.has(material)) {
          materials.add(material);
          for (const value of Object.values(material)) if (value instanceof Texture) textures.add(value);
          for (const texture of shaderTextures(material)) textures.add(texture);
        }
        const geometry = object.geometry;
        const key = [material.id, object.type, 'instanceColor' in object && !!object.instanceColor,
          !!geometry.attributes.color, !!geometry.attributes.tangent, ...Object.keys(geometry.morphAttributes)].join('/');
        if (!variants.has(key)) {
          const sample = new Mesh(geometry, material);
          Object.setPrototypeOf(sample, Object.getPrototypeOf(object));
          for (const name of ['isInstancedMesh', 'isBatchedMesh', 'isSkinnedMesh', 'instanceMatrix', 'instanceColor', 'morphTexture', 'skeleton', 'bindMatrix', 'bindMatrixInverse'] as const) {
            if (name in object) Object.assign(sample, { [name]: Reflect.get(object, name) });
          }
          variants.set(key, sample);
        }
      }
    }
    const uploads = [...textures].filter((texture) => !renderer.properties.has(texture));
    yield 'decoding textures';
    let images: Map<Texture, ImageBitmap> | undefined;
    void decodeForUpload(uploads).then((bitmaps) => {
      if (this.leaving) for (const bitmap of bitmaps.values()) bitmap.close();
      images = bitmaps;
    });
    while (!images) yield;
    for (const texture of uploads) {
      const bitmap = images.get(texture);
      if (bitmap) texture.image = bitmap;
      const image = texture.image as { width?: number; height?: number } | undefined;
      yield `uploading textures (${image?.width ?? '?'} × ${image?.height ?? '?'})`;
      renderer.initTexture(texture);
      this.timing.uploaded++;
    }
    yield 'compiling shaders';
    const batch = new Object3D();
    let pending = 0;
    for (const mesh of variants.values()) {
      batch.add(mesh);
      compile();
      yield;
    }
    while (pending) yield;

    function compile() {
      pending++;
      void renderer.compileAsync(batch, camera, area.scene).finally(() => pending--);
      batch.clear();
    }
    this.timing.compiled = variants.size;
    return camp;
  }

  enter(pickup: Pickup, transferTruck = true) {
    const { road, staged, camp } = this;
    if (!staged || !camp || this.joined) return;
    const { game } = road;
    void game.go(staged.id, () => {
      const feet = game.player.feet().sub(CAMP_ORIGIN);
      const { truck } = camp;
      this.joined = true;
      game.handoff(staged, () => {
        if (transferTruck) {
          truck.position.copy(pickup.group.position).sub(CAMP_ORIGIN);
          truck.quaternion.copy(pickup.group.quaternion);
          for (const name of PARTS) staged.find<Hinge>(name).setPosition(road.find<Hinge>(name).value);
          camp.cabLight.resume(pickup.cabLight.remaining);
        }
        truck.visible = true;
        game.player.placeFeet(feet);
        camp.start();
      });
      game.things.save();
    });
  }
}

async function decodeForUpload(textures: Texture[]) {
  const images = new Map<Texture, ImageBitmap>();
  const sources = new Set<Texture['source']>();
  const requests: ImageRequest[] = [];
  const targets: Texture[] = [];
  for (const texture of textures) {
    const image = texture.image;
    if (!(image instanceof HTMLImageElement) || !image.currentSrc || sources.has(texture.source)) continue;
    sources.add(texture.source);
    targets.push(texture);
    requests.push({ url: image.currentSrc, flipY: texture.flipY, premultiplyAlpha: texture.premultiplyAlpha });
  }
  if (!requests.length) return images;
  return new Promise<Map<Texture, ImageBitmap>>((resolve) => {
    const worker = new Worker(new URL('./campTextures.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }: MessageEvent<(ImageBitmap | null)[]>) => {
      for (const [i, bitmap] of data.entries()) if (bitmap) images.set(targets[i], bitmap);
      worker.terminate();
      resolve(images);
    };
    worker.onerror = () => {
      worker.terminate();
      resolve(images);
    };
    worker.postMessage(requests);
  });
}
