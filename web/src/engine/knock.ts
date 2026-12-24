import { Vector3 } from 'three';
import type { Area } from './area';
import type { Prop, Surface } from './physics';
import type { Effect } from './sound';

/** Metres a second below which nothing is heard. */
const SOFT = 0.9;
const HARD = 5;
/** Seconds before the same thing is heard again. */
const PAUSE = 0.22;

/** Sound, pitch and loudness of each kind of thing on each surface. */
const SOUNDS: Record<string, Record<Surface, [Effect, number, number]>> = {
  axe: { wood: ['chop', 1, 1], metal: ['clang', 0.9, 1], tin: ['clang', 1.4, 0.8], earth: ['thud', 0.8, 1] },
  bar: { wood: ['hit_wood', 1, 0.9], metal: ['clang', 1.2, 0.9], tin: ['clang', 1.6, 0.8], earth: ['thud', 1.2, 0.8] },
  board: { wood: ['boards', 1, 1], metal: ['boards', 1.1, 0.9], tin: ['boards', 1.1, 0.9], earth: ['boards', 0.85, 0.7] },
  log: { wood: ['boards', 0.72, 0.9], metal: ['boards', 0.8, 0.9], tin: ['boards', 0.8, 0.9], earth: ['boards', 0.65, 0.6] },
  tin: { wood: ['clang', 1.9, 0.35], metal: ['clang', 1.7, 0.45], tin: ['clang', 2.1, 0.4], earth: ['clang', 1.6, 0.25] },
};
export type Knocks = 'axe' | 'bar' | 'board' | 'log' | 'tin';

/**
 * Lets something be heard when it hits something else, and lets an axe chop. How fast a held thing is, is measured by where
 * its tip has been: the physics pulls it toward the hand with all its might while it is stopped by a wall.
 */
export function listen(area: Area, prop: Prop, kind: Knocks) {
  const tool = kind === 'axe' || kind === 'bar';
  const tip = prop.tip ?? new Vector3();
  let last: Vector3 | null = null;
  let quiet = 0;
  const speeds = [0, 0, 0, 0];
  if (tool) area.onUpdate((dt) => {
    const at = prop.held && !prop.fitted ? prop.mesh.localToWorld(tip.clone()) : null;
    speeds.shift();
    speeds.push(at && last && dt ? Math.min(12, at.distanceTo(last) / dt) : 0);
    last = at;
  });
  for (const collider of [prop.collider, prop.head]) {
    if (!collider) continue;
    area.physics.onTouch(collider, ({ other, surface, speed: loose }) => {
      const speed = prop.held ? Math.max(...speeds) : loose;
      if (prop.fitted || (prop.held && !tool)) return;
      const hand = area.physics.handOf(prop);
      if (tool && other) for (const chop of area.chops) if (chop.struck(prop, other, speed)) quiet = area.time + PAUSE;
      // What a tool hits is heard through the tool.
      if (speed < SOFT || area.time < quiet || (!tool && other?.held)) return;
      quiet = area.time + PAUSE;
      const [effect, pitch, loud] = SOUNDS[kind][surface];
      const hard = Math.min(1, (speed - SOFT) / (HARD - SOFT));
      area.sound.play(effect, prop.mesh, pitch * (0.94 + Math.random() * 0.12), loud * (0.35 + 0.65 * hard));
      area.game.player.pulse(hand, 0.4 + 0.6 * hard, 50);
    });
  }
}
