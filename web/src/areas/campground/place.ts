import { Group, Mesh, Vector3 } from 'three';
import type { Area, V3 } from '../../engine/area';
import { Builder } from '../../engine/build';
import type { Daylight } from '../../engine/paint';
import { turnOf } from '../../engine/shapes';
import { addPlatformSounds } from './footing';
import { inland, THINGS, throughTrees, treesNear } from './layout';
import { MODELS as BAGS } from './models/bags';
import { MODELS as BUILDINGS } from './models/buildings';
import { MODELS as CAMPER } from './models/camper';
import { MODELS as CAMPING, sitePost } from './models/camping';
import { DOCK_HEIGHT, MODELS as LAKESIDE } from './models/lakeside';
import { lightModel } from './models/light';
import type { Model, Models, Sheet } from './models/model';
import { MODELS as OFFICE } from './models/office';
import { SHEETS } from './pictures';
import { OBJECTS } from '../../objects/sheet';
import { MUSIC } from './widowRoom';
import { STORE } from '../../objects/store';

import { MODELS as WASHROOM } from './models/washroom';

const ALL: Models = { ...BAGS, ...BUILDINGS, ...CAMPER, ...CAMPING, ...LAKESIDE, ...OFFICE, ...WASHROOM };
const PIECE = 26; // metres: what stands in one square is drawn in one go
/** Small things with many corners. Beyond `SEEN` metres they are a few dots, so they are left out. */
const SMALL = /fire_|chair|lantern|backpack|firewood|bicycle|hookup|horseshoe|locker|picnic|kayak|canoe|life_ring|pad_log|post_|swing|bins|line_pole/;
const SEEN = 44;
/** What sounds of wood or metal when something hits it. */
const WOODEN = /office|cottage|washroom|dock|table|fence|post|board|log|sign|canvas/;
const METAL = /trailer|locker|hookup|boat|bins/;
/** Where something stands above or below the ground. */
const HEIGHT: Record<string, number> = { dock: DOCK_HEIGHT, motorboat: -0.24, pontoon: -0.24, canoe: -0.03, kayak_orange: -0.02, kayak_yellow: -0.02, boat_ramp: -0.03 };

export type Paint = (sheet: Sheet) => ReturnType<Daylight['paint']>;

const lit = new Map<string, Model>(); // working out the light takes a moment, so it is done once
export function modelOf(name: string, turn = 0): Model {
  const key = `${name} ${turn}`;
  let model = lit.get(key);
  if (!model) {
    const post = name.match(/^post_(\d+)$/);
    const draw = post ? () => sitePost(Number(post[1])) : ALL[name];
    if (!draw) throw new Error(`There is no model called ${name}`);
    lit.set(key, model = lightModel(draw(), turn));
  }
  return model;
}

/** Everything of things.json that does not move. Returns where each one stands, by its name and number: `hookup 0`. */
export function placeThings(area: Area, daylight: Daylight, dark: boolean) {
  const paints = {
    fabric: daylight.paint({ map: SHEETS.fabric, gloss: true }),
    buildings: daylight.paint({ map: SHEETS.buildings, gloss: true, alphaTest: 0.4 }), gear: daylight.paint({ map: SHEETS.gear, gloss: true, alphaTest: 0.4 }),
    store: daylight.paint({ map: STORE, gloss: true }), objects: daylight.paint({ map: OBJECTS, gloss: true }),
    glass: daylight.paint({ map: SHEETS.buildings, gloss: true, transparent: true, opacity: 0.5, depthWrite: false }),
  };
  const pieces = new Map<string, Builder>();
  const places: Record<string, Group> = {};
  const [p, n] = [new Vector3(), new Vector3()];
  for (const [name, spots] of Object.entries(THINGS)) {
    spots.forEach(([x, z, turn], i) => {
      const variant = dark && name === MUSIC.name && i === MUSIC.number ? 'trailer_widow' : name;
      const model = modelOf(name === 'tent_canvas' && i === 0 ? 'tent_site_one' : variant, turn);
      const at: V3 = [x, HEIGHT[name] ?? 0, z];
      const place = places[`${name} ${i}`] = area.group(at, turn);
      const trees = treesNear(x, z);
      const way = turnOf([0, turn, 0]);
      for (const [sheet, look] of Object.entries(model.looks) as [Sheet, Builder][]) {
        const key = `${sheet} ${Math.floor(x / PIECE)} ${Math.floor(z / PIECE)}${SMALL.test(name) ? ' small' : ''}`;
        let piece = pieces.get(key);
        if (!piece) pieces.set(key, piece = new Builder());
        const first = piece.corners;
        for (let c = 0; c < look.corners; c++) {
          p.fromArray(look.positions, c * 3).applyQuaternion(way);
          n.fromArray(look.normals, c * 3).applyQuaternion(way);
          piece.positions.push(p.x + at[0], p.y + at[1], p.z + at[2]);
          piece.normals.push(n.x, n.y, n.z);
        }
        for (const list of ['uvs', 'colors', 'gloss'] as const) for (const value of look[list]) piece[list].push(value);
        for (const index of look.indices) piece.indices.push(first + index);
        // The shade of the trees. Indoors it makes no difference.
        if (sheet !== 'glass' && trees.length && inland(x, z) > 0) piece.shade((q) => throughTrees(trees, q.x, q.y, q.z), first);
      }
      addPlatformSounds(area, name, place, model.blocks);
      area.surface = WOODEN.test(name) ? 'wood' : METAL.test(name) ? 'metal' : 'earth';
      for (const { box, at: where, turn: tilt, shade } of model.blocks) if (!shade) area.block({ parent: place, box, at: where, turn: tilt });
      area.surface = 'earth';
    });
  }
  const small: Mesh[] = [];
  for (const [key, piece] of pieces) {
    const [sheet, , , size] = key.split(' ') as [Sheet, ...string[]];
    const mesh = new Mesh(piece.build(), paints[sheet]);
    mesh.renderOrder = sheet === 'glass' ? 13 : 0;
    area.scene.add(mesh);
    mesh.geometry.computeBoundingSphere();
    if (size) small.push(mesh);
  }
  area.onUpdate(() => {
    const eyes = area.game.player.head();
    for (const mesh of small) mesh.visible = mesh.geometry.boundingSphere!.center.distanceTo(eyes) < SEEN;
  });
  /** Something that moves: a door, a swing. */
  const shared = new Map<Builder, ReturnType<Builder['build']>>();
  const loose = (name: string, turn = 0) => {
    const group = new Group();
    for (const [sheet, look] of Object.entries(modelOf(name, turn).looks) as [Sheet, Builder][]) {
      const geometry = shared.get(look) ?? look.build();
      shared.set(look, geometry);
      group.add(new Mesh(geometry, paints[sheet]));
    }
    return group;
  };
  return { places, loose };
}
export type Placed = ReturnType<typeof placeThings>;
