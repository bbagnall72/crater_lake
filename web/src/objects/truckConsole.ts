import type { Builder } from '../engine/build';
import { curve, on, plain, steps } from './truckInside';

const TONE = 1.25;
/** The level part in front of the armrest, where the levers stand. */
export const DECK = 0.9;
/** From the side picture to metres: the front goes in under the dashboard, and the armrest begins behind the levers. */
const ALONG = curve([[57, -0.93], [185, -0.72], [352, -0.33], [512, -0.1], [638, 0.075]]);
/** The same for the picture from above. */
const ABOVE = curve([[387, -0.93], [420, -0.82], [480, -0.7], [642, -0.33], [812, -0.1], [958, 0.075]]);
const HIGH = curve([[458, 0.985], [522, DECK + 0.004], [682, 0.645]]);
const HALF = 0.122;

/** Between the front seats, after docs/art_reference/00.truck.center.console.jpeg. Its gear lever is `gearLever`. */
export function truckConsole(b: Builder) {
  const [top, side, back] = [on('console_top'), on('console_side'), on('console_back')];
  // The body. Its upper edge has the silver rail, and its sides lean in a little toward the top.
  const columns = steps([57, 100, 150, 200, 300, 386, 450, 540, 590, 632]);
  const upper = curve([[57, 580], [92, 580], [118, 510], [180, 508], [205, 522], [600, 522], [632, 545]]);
  const lower = curve([[57, 660], [200, 668], [262, 660], [330, 660], [380, 678], [632, 678]]);
  const swell = curve([[508, 0], [548, 0.006], [556, -0.004], [600, -0.004], [622, 0.012], [682, 0.008]]);
  for (const way of [-1, 1]) {
    b.surface(9, 6, (u, t) => {
      const px = columns(way > 0 ? 1 - u : u);
      const py = lower(px) + (upper(px) - lower(px)) * t;
      return [way * (HALF + swell(py) - (px > 600 ? 0.006 : 0)), HIGH(py), ALONG(px)];
    }, { uvAt: (u, t) => { const px = columns(way > 0 ? 1 - u : u); return side(px, lower(px) + (upper(px) - lower(px)) * t); }, tintAt: () => TONE });
  }
  // From above: the rails stand up beside the tray, the cup holders and the place of the levers.
  const deckZ = steps([387, 424, 480, 560, 642, 700]);
  const deckX = steps([342, 330, 306, 300, 226, 154, 148, 124, 112]);
  const deckY = curve([[112, 0], [124, 0.006], [148, 0.004], [154, -0.012], [300, -0.012], [306, 0.004], [330, 0.006], [342, 0]]);
  b.surface(8, 5, (u, t) => {
    const [py, px] = [deckX(u), deckZ(1 - t)];
    const tray = px < 470 && py > 154 && py < 300 ? 0.03 : 0;
    return [((227 - py) / 115) * HALF, DECK + 0.004 + deckY(py) - tray, ABOVE(px)];
  }, { uvAt: (u, t) => top(deckZ(1 - t), deckX(u)), tintAt: () => TONE });
  // The padded armrest, with the silver latch and the cup holders behind it.
  const lidZ = steps([644, 650, 670, 740, 812, 826, 846, 856, 900, 946, 957]);
  const lidY = curve([[644, 0.03], [650, 0.055], [670, 0.075], [740, 0.081], [812, 0.078], [826, 0.081], [846, 0.08], [856, 0.066], [946, 0.066], [957, 0.05]]);
  const round = (s: number) => 0.024 * (1 - Math.sqrt(Math.max(0, 1 - Math.abs(s) ** 6)));
  b.surface(10, 10, (u, t) => {
    const s = 2 * u - 1;
    const px = lidZ(1 - t);
    return [s * (HALF + 0.004), DECK + lidY(px) - round(s), ABOVE(px)];
  }, { uvAt: (u, t) => top(lidZ(1 - t), 326 - 198 * u), tintAt: () => TONE });
  for (const way of [-1, 1]) {
    const px = steps([352, 372, 440, 520, 600, 637]);
    b.surface(5, 2, (u, t) => {
      const at = px(way > 0 ? 1 - u : u);
      return [way * (HALF + 0.004 - 0.008 * (1 - t)), DECK + 0.002 + (0.05 - (at > 630 ? 0.01 : 0)) * t, ALONG(at)];
    }, { uvAt: (u, t) => side(px(way > 0 ? 1 - u : u), 519 - 40 * t), tintAt: () => TONE });
  }
  b.surface(4, 1, (u, t) => [(0.5 - u) * 2 * HALF, DECK + 0.056 * t, -0.33 - 0.004 * t], { uvAt: (u, t) => top(655 + 6 * t, 140 + 180 * u), tintAt: () => TONE * 0.75 });
  // The end that the back seats see: cup holder lid, vents and sockets.
  b.surface(4, 6, (u, t) => {
    const y = 0.645 + (DECK + 0.052 - 0.645) * t;
    return [(u - 0.5) * 2 * (HALF + 0.002), y, 0.075 - 0.03 * (1 - t) ** 2 + (t > 0.95 ? -0.002 : 0)];
  }, { uvAt: (u, t) => back(1042 + 200 * u, 330 - 208 * t), tintAt: () => TONE * 1.1 });
}

/** The gear lever of the picture. Where the player drives, the gas lever stands there instead. */
export function gearLever(b: Builder) {
  const at = [-0.052, -0.5] as const;
  b.box([0.07, 0.006, 0.1], [at[0], DECK - 0.006, at[1]], { uv: plain, color: 0x26272a });
  b.rod(0.011, 0.1, [at[0], DECK + 0.045, at[1] + 0.006], { sides: 10, uv: plain, color: 0xb9bdc0, turn: [8, 0, 0] });
  b.ball(0.03, [at[0], DECK + 0.108, at[1] + 0.012], { sides: 12, scale: [0.85, 0.8, 1.25], uv: () => on('console_top')(700, 220), color: 0xc8c8c8 });
}
