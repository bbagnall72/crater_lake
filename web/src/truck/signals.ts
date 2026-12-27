import { Builder } from '../engine/build';
import type { V3 } from '../engine/shapes';
import { onSheet, PLAIN } from '../objects/truckSheet';
import { BULBS, LAMP_HIGH, pane, REAR, WHITE } from './rearLamps';
import { AMBERS, lampGlass } from './front';
import { both, FACE, noseAt } from './shape';
import { mirrorSkin } from './doors';

/** What lights up while the truck blinks: the lamps at its corners, and one on each mirror, which moves with its door. */
export interface Signals { corners: Builder; front_right: Builder; front_left: Builder }

/** What shines while the truck blinks. It is laid over the lamps, and is added to what is seen there. */
export function drawSignals(): Signals {
  const halo = (b: Builder, at: V3, way: 1 | -1, color: number, size = 0.24) => {
    // A soft glow in the air round the lamp, facing forward or back.
    b.surface(16, 3, (u, v) => { const a = way * u * Math.PI * 2; const r = size * (1 - v); return [at[0] + Math.cos(a) * r, at[1] + Math.sin(a) * r, at[2]]; }, { color, tintAt: (_, v) => 0.3 * v * v });
  };
  const corners = new Builder(onSheet(PLAIN));
  both(corners, (b) => {
    const lit = (y: number, t: number) => 0.45 + 0.55 * Math.max(...BULBS.slice(2).map(([by, bt]) => Math.exp(-(((y - by) / 0.05) ** 2) - ((t - bt) / 0.14) ** 2)));
    pane(b, [WHITE.high, LAMP_HIGH], [0, 1], { color: 0xff3a1c, tintAt: lit }, 0.007);
    halo(b, [0.84, 1.12, REAR + 0.012], 1, 0xe01808);
    const amber = 0xff9a1c;
    const glow = (y: number, s: number) => 0.3 + 0.7 * Math.max(...AMBERS.map(([by, bs]) => Math.exp(-(((y - by) / 0.05) ** 2) - ((s - bs) / 0.09) ** 2)));
    lampGlass(b, 'side', { color: 0xd86a0c, tintAt: glow }, 0.009);
    lampGlass(b, 'tab', { color: 0xd86a0c, tintAt: glow }, 0.009);
    halo(b, [0.755, 0.885, noseAt(FACE) - 0.03], -1, amber, 0.16); // small enough that the grille and the bumper do not cut it off
  });
  const mirror = new Builder(onSheet(PLAIN));
  mirror.surface(6, 3, (u, v) => mirrorSkin(0.13 - u * 0.24, 0.32 + v * 0.2, 0.026), { color: 0xffa42a });
  return { corners, front_right: mirror, front_left: new Builder(onSheet(PLAIN)).join(mirror, undefined, undefined, true) };
}
