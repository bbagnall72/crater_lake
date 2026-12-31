import { Vector3 } from 'three';
import type { Area } from './area';
import { CLOTH, METAL, RUBBER, STONE, TIN, type Material, type Prop, type Surface } from './physics';
import type { Effect } from './sound';

/** Metres a second below which nothing is heard. In the hand it takes more, or everything would rattle while it is carried. */
const SOFT = 0.6;
const SOFT_IN_HAND = 1;
const HARD = 5;
/** Seconds before the same thing is heard again. */
const PAUSE = 0.18;

/** Sound, pitch and loudness of each kind of thing on each surface. */
const SOUNDS = {
  axe: { wood: ['chop', 1, 1], metal: ['clang', 0.9, 1], tin: ['clang', 1.4, 0.8], earth: ['thud', 0.8, 1] },
  bar: { wood: ['hit_wood', 1, 0.9], metal: ['clang', 1.2, 0.9], tin: ['clang', 1.6, 0.8], earth: ['tool', 0.6, 0.9] },
  /** A wrench, a spark plug, a flashlight. */
  tool: { wood: ['tool', 0.8, 0.6], metal: ['clang', 1.7, 0.6], tin: ['can', 1.3, 0.7], earth: ['tool', 1, 0.8] },
  book: { wood: ['bag_thud', 0.93, 0.28], metal: ['bag_thud', 1, 0.28], tin: ['bag_thud', 1, 0.28], earth: ['bag_thud', 0.85, 0.23] },
  board: { wood: ['boards', 1, 1], metal: ['boards', 1.1, 0.9], tin: ['boards', 1.1, 0.9], earth: ['boards', 0.85, 0.7] },
  chair: { wood: ['chair_drop', 0.96, 0.88], metal: ['chair_drop', 1.04, 0.82], tin: ['chair_drop', 1.06, 0.82], earth: ['chair_drop', 0.91, 0.76] },
  log: { wood: ['boards', 0.72, 0.9], metal: ['boards', 0.8, 0.9], tin: ['boards', 0.8, 0.9], earth: ['boards', 0.65, 0.6] },
  /** A small thing of wood or plastic. */
  small: { wood: ['hit_wood', 1.35, 0.6], metal: ['hit_wood', 1.5, 0.6], tin: ['hit_wood', 1.6, 0.6], earth: ['hit_wood', 1.1, 0.4] },
  tin: { wood: ['can', 1, 0.8], metal: ['can', 1.15, 0.9], tin: ['can', 1.25, 0.9], earth: ['can', 0.9, 0.5] },
  /** A large empty can. */
  drum: { wood: ['can', 0.55, 1], metal: ['can', 0.62, 1], tin: ['can', 0.68, 1], earth: ['can', 0.5, 0.7] },
  dish: { wood: ['dish', 1, 0.9], metal: ['dish', 1.1, 1], tin: ['dish', 1.15, 1], earth: ['dish', 0.95, 0.6] },
  /** An empty bottle of glass, and one with something in it. */
  bottle: { wood: ['bottle_1', 1, 1], metal: ['bottle_2', 1.12, 1], tin: ['bottle_2', 1.2, 1], earth: ['bottle_3', 0.85, 0.7] },
  cloth: { wood: ['pillow', 1, 0.9], metal: ['pillow', 1, 0.9], tin: ['pillow', 1, 0.9], earth: ['pillow', 0.85, 0.8] },
  paper: { wood: ['pillow', 1.9, 0.25], metal: ['pillow', 1.9, 0.25], tin: ['pillow', 1.9, 0.25], earth: ['pillow', 1.7, 0.2] },
  ball: { wood: ['thud', 1.4, 0.7], metal: ['thud', 1.6, 0.7], tin: ['thud', 1.6, 0.7], earth: ['thud', 1.3, 0.7] },
  stone: { wood: ['hit_wood', 0.6, 1], metal: ['clang', 0.7, 0.9], tin: ['clang', 0.9, 0.9], earth: ['thud', 0.8, 1] },
} satisfies Record<string, Record<Surface, [Effect, number, number]>>;
export type Knocks = keyof typeof SOUNDS;
/** Recordings of the same thing: each time another one of them is heard. */
const ALIKE: Partial<Record<Effect, Effect[]>> = { bottle_1: ['bottle_1', 'bottle_2', 'bottle_3'] };

const BY_MATERIAL = new Map<Material, Knocks>([[METAL, 'tool'], [TIN, 'tin'], [CLOTH, 'cloth'], [RUBBER, 'ball'], [STONE, 'stone']]);
/** What something sounds like that nobody has chosen a sound for. */
export const knocksOf = (material: Material): Knocks => BY_MATERIAL.get(material) ?? 'small';

/**
 * Lets something be heard when it hits something else, and lets an axe chop. How fast a held thing is, is measured by where
 * its tip has been: the physics pulls it toward the hand with all its might while it is stopped by a wall.
 */
export function listen(area: Area, prop: Prop, kind: Knocks) {
  const tool = kind === 'axe' || kind === 'bar';
  let last: Vector3 | null = null;
  let quiet = 0;
  let before: Effect | null = null;
  const speeds = [0, 0, 0, 0];
  area.whenGone(prop, area.onUpdate((dt) => {
    if (!prop.held && !last) return;
    const at = prop.held && !prop.fitted ? prop.mesh.localToWorld(prop.tip?.clone() ?? new Vector3()) : null;
    speeds.shift();
    speeds.push(at && last && dt ? Math.min(12, at.distanceTo(last) / dt) : 0);
    last = at;
  }));
  for (const collider of [prop.collider, prop.head, ...(kind === 'chair' ? prop.walls ?? [] : [])]) {
    if (!collider) continue;
    area.physics.onTouch(collider, ({ other, surface, speed: loose }) => {
      if (prop.fitted || prop.stuck) return;
      const speed = prop.held ? Math.max(...speeds) : loose;
      const hand = area.physics.handOf(prop);
      if (tool && !other && prop.held && area.bites.some((bite) => bite.struck(prop, speed))) { quiet = area.time + PAUSE; return; }
      if (tool && other) for (const chop of [...area.chops]) if (chop.struck(prop, other, speed)) quiet = area.time + PAUSE;
      // What something in the hand hits is heard through the thing in the hand.
      const least = prop.held ? SOFT_IN_HAND : SOFT;
      if (speed < least || area.time < quiet || (!prop.held && other?.held)) return;
      quiet = area.time + PAUSE;
      const [usual, pitch, loud] = SOUNDS[kind][surface];
      const others = ALIKE[usual]?.filter((one) => one !== before) ?? [usual];
      const effect = before = others[Math.floor(Math.random() * others.length)];
      const hard = Math.min(1, (speed - least) / (HARD - least));
      area.sound.play(effect, prop.mesh, pitch * (0.94 + Math.random() * 0.12), loud * (0.3 + 0.7 * hard));
      area.game.player.pulse(hand, 0.4 + 0.6 * hard, 50);
    });
  }
}
