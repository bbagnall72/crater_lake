import { Group, Mesh, Vector3 } from 'three';
import type { Area, V3 } from '../../engine/area';
import { Builder, drawingGeometry, type Drawing } from '../../engine/build';
import type { Daylight } from '../../engine/paint';
import { turnOf } from '../../engine/shapes';
import { batchCells, tileSurfaceSteps } from './batches';
import { addPlatformSounds } from './footing';
import { inland, THINGS, throughTrees, treesNear } from './layout';
import { DOCK_HEIGHT } from './models/lakeside';
import type { Model, Sheet } from './models/model';
import { placedModel, modelKey, modelSteps, type PreparedModels } from './models/prepare';
import { buildingRooms } from './rooms';
import { SHEETS } from './pictures';
import { OBJECTS } from '../../objects/sheet';
import { STORE } from '../../objects/store';
import type { Night } from './night';
import { atCampReveal } from './parking';
/** Small batches close to the office and washrooms keep the building from sharing a draw with the yard. */
const BUILDINGS = [...THINGS.office, ...THINGS.washroom];
function square(x: number, z: number) {
  const near = BUILDINGS.some(([bx, bz]) => Math.max(Math.abs(bx - x), Math.abs(bz - z)) < 16);
  const size = near ? 4 : 24;
  return `${size} ${Math.floor(x / size)} ${Math.floor(z / size)}`;
}
/** Small things with many corners. Beyond `SEEN` metres they are a few dots, so they are left out. */
const SMALL = /chair|lantern|backpack|firewood|bicycle|hookup|horseshoe|locker|picnic|kayak|canoe|life_ring|pad_log|post_|swing|bins|line_pole/;
const SEEN = 44;
/** What sounds of wood or metal when something hits it. */
const WOODEN = /office|cottage|washroom|dock|table|fence|post|board|log|sign|canvas/;
const METAL = /trailer|locker|hookup|boat|bins/;
/** Where something stands above or below the ground. */
const HEIGHT: Record<string, number> = { dock: DOCK_HEIGHT, motorboat: -0.24, pontoon: -0.24, canoe: -0.03, kayak_orange: -0.02, kayak_yellow: -0.02, boat_ramp: -0.03 };

export type Paint = (sheet: Sheet) => ReturnType<Daylight['paint']>;

export function modelOf(name: string, turn = 0): Model {
  const steps = modelSteps(name, turn);
  let step = steps.next();
  while (!step.done) step = steps.next();
  return step.value;
}

/** Everything of things.json that does not move. Returns where each one stands, by its name and number: `hookup 0`. */
export function* placeThings(area: Area, daylight: Daylight, dark: boolean, night?: Night, prepared?: PreparedModels) {
  const paints = {
    fabric: daylight.paint({ map: SHEETS.fabric, gloss: true }),
    buildings: daylight.paint({ map: SHEETS.buildings, gloss: true, alphaTest: 0.4 }), gear: daylight.paint({ map: SHEETS.gear, gloss: true, alphaTest: 0.4 }),
    store: daylight.paint({ map: STORE, gloss: true }), objects: daylight.paint({ map: OBJECTS, gloss: true }),
    glass: daylight.paint({ map: SHEETS.buildings, gloss: true, transparent: true, opacity: 0.5, depthWrite: false }),
  };
  // The night lining uses only opaque atlas regions. It can write depth without an alpha test.
  const lining = night ? daylight.paint({ map: SHEETS.buildings, gloss: true }) : paints.buildings;
  night?.darken(lining, 0, true);
  const pieces = new Map<string, { sheet: Sheet; drawing: Builder; small: boolean; outside: boolean }>();
  const places: Record<string, Group> = {};
  const rooms = buildingRooms(area);
  const [p, n] = [new Vector3(), new Vector3()];
  for (const [name, spots] of Object.entries(THINGS)) {
    for (const [i, [x, z, turn]] of spots.entries()) {
      const variant = placedModel(name, i, dark);
      const model = prepared?.get(modelKey(variant, turn)) ?? (yield* modelSteps(variant, turn));
      const at: V3 = [x, HEIGHT[name] ?? 0, z];
      const place = places[`${name} ${i}`] = area.group(at, turn);
      const interior = rooms(name, i, place);
      if (interior && model.interior) {
        // Store the lining separately from the exterior chunk.
        const mesh = new Mesh(drawingGeometry(model.interior), name === 'office' ? lining : paints.buildings);
        if (name === 'office') mesh.renderOrder = -2;
        place.add(mesh);
        area.rooms.track(mesh, interior.room);
        yield* tileSurfaceSteps(area, mesh, 1.5, false);
      }
      if (model.outsideRoof) {
        const mesh = new Mesh(drawingGeometry(model.outsideRoof), paints.buildings);
        place.add(mesh);
        area.rooms.track(mesh, area.rooms.outside);
      }
      const trees = treesNear(x, z);
      const way = turnOf([0, turn, 0]);
      for (const [sheet, look] of Object.entries(model.looks) as [Sheet, Drawing][]) {
        const small = SMALL.test(name);
        // Keep large, self-contained buildings and boats out of other objects' bounding spheres.
        const location = /^(office|washroom|cottage_|tent_canvas|pontoon|motorboat)/.test(name)
          ? `${name} ${i}` : `${square(x, z)} ${small}`;
        const key = `${sheet} ${location}`;
        let group = pieces.get(key);
        if (!group) pieces.set(key, group = { sheet, drawing: new Builder(), small, outside: name !== 'office' && name !== 'washroom' && !name.startsWith('cottage_') && name !== 'tent_canvas' });
        const piece = group.drawing;
        const first = piece.corners;
        for (let c = 0; c < look.positions.length / 3; c++) {
          if (c && c % 512 === 0) yield;
          p.fromArray(look.positions, c * 3).applyQuaternion(way);
          n.fromArray(look.normals, c * 3).applyQuaternion(way);
          piece.positions.push(p.x + at[0], p.y + at[1], p.z + at[2]);
          piece.normals.push(n.x, n.y, n.z);
          piece.uvs.push(look.uvs[2 * c], look.uvs[2 * c + 1]);
          piece.colors.push(look.colors[3 * c], look.colors[3 * c + 1], look.colors[3 * c + 2]);
          piece.gloss.push(look.gloss[c]);
        }
        for (let j = 0; j < look.indices.length; j++) {
          if (j && j % 3072 === 0) yield;
          piece.indices.push(first + look.indices[j]);
        }
        // The shade of the trees. Indoors it makes no difference.
        if (sheet !== 'glass' && trees.length && inland(x, z) > 0) {
          const light = (q: Vector3) => throughTrees(trees, q.x, q.y, q.z);
          for (let from = first; from < piece.corners; from += 128) {
            piece.shade(light, from, Math.min(from + 128, piece.corners));
            yield;
          }
        }
      }
      addPlatformSounds(area, name, place, model.blocks);
      area.surface = WOODEN.test(name) ? 'wood' : METAL.test(name) ? 'metal' : 'earth';
      let blocks = 0;
      for (const { box, at: where, turn: tilt, shade } of model.blocks) {
        if (shade) continue;
        area.block({ parent: place, box, at: where, turn: tilt });
        if (++blocks % 8 === 0) {
          area.surface = 'earth';
          yield;
          area.surface = WOODEN.test(name) ? 'wood' : METAL.test(name) ? 'metal' : 'earth';
        }
      }
      area.surface = 'earth';
      yield;
    }
  }
  const small: Mesh[] = [];
  const opaque = new Map<Sheet, Mesh[]>();
  const shells = new Map<Sheet, Mesh[]>();
  for (const [key, { sheet, drawing, small: nearby, outside }] of pieces) {
    pieces.delete(key);
    const geometry = drawing.build();
    yield;
    geometry.computeBoundingSphere();
    const mesh = new Mesh(geometry, paints[sheet]);
    if (sheet === 'glass') mesh.renderOrder = 13;
    area.scene.add(mesh);
    if (outside && !nearby) area.rooms.track(mesh, area.rooms.outside);
    if (sheet !== 'glass') {
      const batches = outside ? opaque : shells;
      const list = batches.get(sheet) ?? [];
      list.push(mesh);
      batches.set(sheet, list);
    }
    if (nearby) {
      small.push(mesh);
      area.rooms.occludable(mesh);
    }
    yield;
  }
  for (const [sheet, pieces] of opaque) yield* batchCells(area, paints[sheet], pieces, 4);
  // Window reveals and trim share the shell, so they use the view frustum even indoors.
  for (const [sheet, pieces] of shells) yield* batchCells(area, paints[sheet], pieces, 1.5, 0, false);
  area.onPreview(() => {
    const eyes = area.eyes();
    const reach = area.scene.parent ? 14 : atCampReveal(eyes) ? 16 : SEEN;
    for (const mesh of small) mesh.visible = mesh.geometry.boundingSphere!.center.distanceToSquared(eyes) < reach ** 2;
  });
  /** Something that moves: a door, a swing. */
  const shared = new Map<Drawing, ReturnType<Builder['build']>>();
  const loose = (name: string, turn = 0) => {
    const group = new Group();
    const model = prepared?.get(modelKey(name, turn)) ?? modelOf(name, turn);
    for (const [sheet, look] of Object.entries(model.looks) as [Sheet, Drawing][]) {
      const geometry = shared.get(look) ?? drawingGeometry(look);
      shared.set(look, geometry);
      group.add(new Mesh(geometry, paints[sheet]));
    }
    return group;
  };
  return { places, loose };
}
export type Placed = ReturnType<typeof placeThings> extends Generator<unknown, infer Result> ? Result : never;
