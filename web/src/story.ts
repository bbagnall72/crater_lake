/**
 * The story contract. Every area, in story order, with what it needs, what it leaves behind and where it leads.
 * docs/PROTOTYPE_PLAN.md describes the same areas in words. This file already covers all of them, so building an area
 * should not need a change here. An area becomes playable as soon as src/areas/<id>/index.ts exists.
 */
export interface StoryArea {
  id: string;
  number: number;
  act: number;
  title: string;
  /** Story flags that are true once this area is finished. The debug menu sets them when it jumps past the area. */
  sets: readonly string[];
  /** Carried items the player picks up here and takes along. Each one is a file in src/items. */
  gives: readonly string[];
  /** Areas the player can walk to from here. The first one is where the story goes next. */
  exits: readonly string[];
}

export const STORY = [
  { id: 'roadside', number: 1, act: 1, title: 'Roadside and abandoned house', sets: ['truck.fixed'], gives: ['wrench', 'crowbar', 'flashlight', 'picnic_photo'], exits: ['lake-road'] },
  { id: 'lake-road', number: 2, act: 1, title: 'Lake road', sets: ['pulse.seen', 'town.reached'], gives: [], exits: ['campground'] },
  { id: 'campground', number: 3, act: 2, title: 'Campground', sets: ['camper.met', 'campers.odd'], gives: [], exits: ['main-street'] },
  { id: 'main-street', number: 4, act: 2, title: 'Main street', sets: ['town.explored'], gives: [], exits: ['motel', 'campground', 'scout-camp', 'fire-tower', 'codger'] },
  { id: 'motel', number: 5, act: 2, title: 'Motel', sets: ['motel.window_seen'], gives: [], exits: ['scout-camp', 'main-street'] },
  { id: 'scout-camp', number: 6, act: 2, title: 'Boy Scout camp and dock', sets: ['scout.bridge_down', 'scout.cache_open'], gives: ['bow', 'torch'], exits: ['fire-tower', 'main-street'] },
  { id: 'fire-tower', number: 7, act: 2, title: 'Fire tower', sets: ['lake.anomaly_seen'], gives: [], exits: ['codger', 'main-street'] },
  { id: 'codger', number: 8, act: 2, title: "Old Codger's place", sets: ['codger.trusts'], gives: ['glyph_sheet'], exits: ['balloon', 'main-street'] },
  { id: 'balloon', number: 9, act: 2, title: 'Balloon ride', sets: ['balloon.landed'], gives: [], exits: ['observatory'] },
  { id: 'observatory', number: 10, act: 2, title: 'Mountain observatory', sets: ['glyphs.decoded', 'entrance.located'], gives: [], exits: ['hidden-entrance'] },
  { id: 'hidden-entrance', number: 11, act: 2, title: 'Hidden entrance', sets: ['entrance.open'], gives: [], exits: ['ring-hub'] },
  { id: 'ring-hub', number: 12, act: 3, title: 'Ring tunnel hub', sets: ['hub.ball_solved', 'hub.totems_solved'], gives: [], exits: ['pods', 'core'] },
  { id: 'pods', number: 13, act: 3, title: 'Simulation pod chamber', sets: ['pods.seen'], gives: [], exits: ['core', 'ring-hub'] },
  { id: 'core', number: 14, act: 3, title: 'Android control core', sets: ['androids.off'], gives: [], exits: ['aftermath'] },
  { id: 'aftermath', number: 15, act: 3, title: 'Town after the shutdown', sets: ['robots.known'], gives: [], exits: ['sanctuary'] },
  { id: 'sanctuary', number: 16, act: 4, title: 'Inner sanctuary', sets: ['choice.made'], gives: [], exits: ['endings'] },
  { id: 'endings', number: 17, act: 4, title: 'Two endings', sets: ['game.finished'], gives: [], exits: [] },
] as const satisfies readonly StoryArea[];

/** The first night in area 3 leads here and then rejoins area 3 at dawn. */
export const INTERLUDES = [
  { id: 'dream', after: 'campground', title: "Wally's dream", sets: [], gives: [], exits: ['campground'] },
] as const;

export const interlude = (id: string) => INTERLUDES.find((a) => a.id === id);

/** `choice.expose` is true after choosing ending A and false after choosing ending B. */
export type StoryFlag = (typeof STORY)[number]['sets'][number] | 'choice.expose';
export type AreaId = (typeof STORY)[number]['id'] | (typeof INTERLUDES)[number]['id'] | 'test-room';
export type ItemId = (typeof STORY)[number]['gives'][number];

export const storyArea = (id: string): Omit<StoryArea, 'number' | 'act'> | undefined => STORY.find((a) => a.id === id) ?? interlude(id);
export const storyNumber = (id: string) => STORY.find((a) => a.id === id)?.number;
export const titleOf = (id: string) => storyArea(id)?.title ?? 'Physics test room';
