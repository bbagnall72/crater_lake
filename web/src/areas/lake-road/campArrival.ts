import type { PreparedModels } from '../campground/models/prepare';
import { BackSide, DoubleSide, FrontSide, Light, Material, Mesh, Object3D, Scene, Texture } from 'three';
import type { Area } from '../../engine/area';
import type { Hinge } from '../../engine/parts/mechanism';
import { shaderTextures } from '../../engine/shaders';
import { peopleReady } from '../../objects/person';
import { prepareTruckGeometry } from '../../truck/prepareGeometry';
import type { TruckScreen } from '../../truck/screen';
import type { addSeats } from '../../truck/parkedSeats';
import { CAMP_ORIGIN, ENTRY_Z } from './shoreRoute';
import { CampBuffers } from './campBuffers';
import { uploadCampTextures } from './campUploads';
import type { Pickup } from './truck';

type Build = typeof import('../campground').buildSteps;
type Camp = ReturnType<Build> extends Generator<unknown, infer Result> ? Result : never;
// There is ample drive left to stage the camp after the player leaves the lookout.
const START_BUILDING = 215;
const FRAME_BUDGET = 3;
const STEP_MARGIN = 1;
const PARTS = ['glove_box', 'console_lid', 'tailgate', 'toolbox', ...['front_left', 'front_right', 'rear_left', 'rear_right'].map((door) => `truck_door_${door}`)];

export class CampArrival {
  readonly timing = { steps: 0, worst: 0, slowestStep: 0, stepMs: 0, phase: '', uploaded: 0, compiled: 0 };
  private staged?: Area;
  private steps?: Generator<string | void, Camp | undefined>;
  private readonly retirement: Generator[] = [];
  private camp?: Camp;
  private loading = false;
  private leaving = false;
  private joined = false;
  private readonly buffers: CampBuffers;
  private phase = 'ground';

  constructor(private road: Area) {
    const { renderer, camera } = road.game.player;
    this.buffers = new CampBuffers(renderer, camera);
    road.register('camp_stream', this.timing);
    road.onLeave(() => {
      this.leaving = true;
      this.steps?.return(undefined);
      this.buffers.dispose();
      for (const job of this.retirement) road.game.retireScenery(job);
      this.retirement.length = 0;
      this.steps = undefined;
      if (this.staged && !this.joined) road.game.retire(this.staged);
    });
  }

  get ready() { return !!this.camp; }

  retire(job: Generator) { this.retirement.push(job); }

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
    const start = performance.now();
    const until = start + FRAME_BUDGET;
    // Release a few old objects over successive frames. Preparation and
    // retirement share the same deadline, including time spent in WebGL.
    for (let i = 0; i < 2 && this.retirement.length && performance.now() + STEP_MARGIN < until; i++) {
      if (this.retirement[0].next().done) this.retirement.shift();
    }
    if (!this.steps || performance.now() + STEP_MARGIN >= until) return;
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
        if (this.phase === 'decoding textures' || this.phase.startsWith('uploading') || this.phase === 'compiling shaders' || this.phase === 'loading people') break;
      } else {
        this.steps = undefined;
        this.camp = step.value;
      }
    } while (this.steps && performance.now() + STEP_MARGIN < until);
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
    let people = false;
    void peopleReady(area).then(() => { people = true; });
    while (!people) yield 'loading people';
    const { renderer, camera } = this.road.game.player;
    const textures = new Set<Texture>();
    const variants = new Map<string, Mesh>();
    const materials = new Set<Material>();
    const meshes: Mesh[] = [];
    const nodes = [...area.scene.children];
    for (let i = 0; i < nodes.length; i++) {
      if (i % 24 === 0) yield 'collecting render assets';
      const object = nodes[i];
      for (const child of object.children) nodes.push(child);
      if (!(object instanceof Mesh)) continue;
      meshes.push(object);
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
    for (const phase of uploadCampTextures(renderer, textures)) {
      yield phase;
      if (phase.startsWith('uploading texture')) this.timing.uploaded++;
    }
    yield 'uploading geometry';
    yield* this.buffers.upload(meshes);
    yield 'compiling shaders';
    // Three looks for lights by traversing its target scene on every compile.
    // Only lights and the scene properties affect these program keys.
    const lighting = new Scene();
    lighting.fog = area.scene.fog;
    lighting.environment = area.scene.environment;
    area.scene.traverseVisible((object) => {
      if (object instanceof Light) lighting.add(object.clone(false));
    });
    yield;
    const batch = new Object3D();
    let pending = 0;
    for (const mesh of variants.values()) {
      const material = mesh.material as Material;
      if (material.transparent && material.side === DoubleSide && !material.forceSinglePass) {
        yield* compile(mesh, material, BackSide);
        yield* compile(mesh, material, FrontSide);
      } else yield* compile(mesh, material, material.side);
    }
    while (pending) yield;

    function* compile(mesh: Mesh, material: Material, side: Material['side']) {
      // compileAsync tracks the current program per material. A second side
      // must wait for the first before replacing it on that material.
      const original = material.side;
      const split = original !== side;
      if (split) material.side = side;
      batch.add(mesh);
      pending++;
      let ready = false;
      try {
        void renderer.compileAsync(batch, camera, lighting).finally(() => { pending--; ready = true; });
      } finally {
        material.side = original;
        batch.clear();
      }
      yield;
      while (split && !ready) yield;
    }
    this.timing.compiled = variants.size;
    return camp;
  }

  enter(pickup: Pickup, transferTruck = true, seated = false) {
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
          camp.key?.setPosition(pickup.key.value);
          staged.find<TruckScreen>('truck_screen').moveTo('arrive');
        }
        truck.visible = true;
        if (seated) staged.find<ReturnType<typeof addSeats>>('truck_seats').arrive(-1, CAMP_ORIGIN.clone().negate());
        else game.player.placeFeet(feet);
        camp.start();
      });
      game.things.save();
    });
  }
}
