import type { Builder } from '../engine/build';
import { curve, on, pillow, plain, steps } from '../objects/truckInside';

/** How the leather shines against the rest of the cab. */
const TONE = 1.25;
/** Heights on the two pictures, in metres above the ground: the feet, the cushion, the top of the back, the headrest. */
const FRONT_HIGH = curve([[70, 1.52], [192, 1.335], [520, 0.825], [612, 0.72], [680, 0.645]]);
const REAR_HIGH = curve([[108, 1.5], [218, 1.33], [470, 0.815], [592, 0.7], [650, 0.645]]);

/** One of the front seats, looking to -z, after docs/art_reference/00.truck.front.seat.jpeg. */
export function frontSeat(b: Builder, x: number, z: number, wide: number) {
  // Someone sitting on it has the left of the front picture at their right hand.
  const across = (px: number) => x + ((px - 385) / 330) * wide * -1;
  const deep = (px: number) => z - 0.31 + (1163 - px) * 0.001576;
  // The back, with its bolsters.
  pillow(b, {
    rows: [520, 480, 420, 350, 290, 240, 205, 192, 189], front: 'seat', side: 'seat_side', x: across, y: FRONT_HIGH, z: deep, soft: 0.05, cells: 14, tone: TONE,
    left: curve([[189, 305], [205, 281], [240, 262], [290, 248], [350, 238], [420, 233], [480, 238], [520, 262]]),
    right: curve([[189, 466], [205, 489], [240, 508], [290, 521], [350, 531], [420, 536], [480, 531], [520, 507]]),
    near: curve([[189, 806], [205, 826], [240, 846], [290, 874], [350, 903], [420, 926], [480, 928], [520, 920]]),
    far: curve([[189, 752], [205, 742], [300, 741], [420, 779], [520, 806]]),
    relief: (s, row) => -curve([[0, 0.034], [0.5, 0.03], [0.62, 0.004], [0.8, 0], [1, 0]])(Math.abs(s)) * Math.min(1, Math.max(0, (row - 200) / 90)),
  });
  pillow(b, {
    rows: [191, 186, 165, 130, 92, 78, 74], front: 'seat', side: 'seat_side', x: across, y: FRONT_HIGH, z: deep, soft: 0.03, cells: 8, tone: TONE * 0.95,
    left: curve([[74, 334], [78, 322], [92, 314], [130, 307], [165, 306], [186, 313], [191, 322]]),
    right: curve([[74, 437], [78, 448], [92, 456], [130, 462], [165, 463], [186, 457], [191, 447]]),
    near: curve([[74, 806], [78, 818], [92, 832], [130, 841], [165, 836], [186, 822], [191, 815]]),
    far: curve([[74, 788], [92, 776], [165, 762], [191, 766]]),
  });
  for (const side of [-1, 1]) b.rod(0.006, 0.05, [x + side * 0.07, 1.335, z + 0.27], { sides: 8, uv: plain, color: 0xaab0b4 });

  // The cushion: its top has the quilting of the back, and its front rolls over the edge.
  const quilt = on('seat');
  const edge = (u: number) => 1 - Math.abs(2 * u - 1) ** 7;
  const along = steps([0, 0.03, 0.1, 0.25, 0.5, 0.8, 1]);
  const top = (u: number, t: number): [number, number, number] => {
    const s = Math.abs(2 * u - 1);
    const bolster = 0.022 * curve([[0, 0], [0.5, 0], [0.75, 1], [0.9, 0.9], [1, 0]])(s);
    const roll = 0.045 * (1 - Math.sqrt(Math.max(0, 1 - Math.max(0, 1 - t / 0.14) ** 2)));
    return [x + (0.5 - u) * wide * (0.98 + 0.03 * (1 - t)), 0.822 + 0.012 * (1 - t) + bolster - roll - 0.028 * (1 - edge(u)), z - 0.318 + 0.4 * t];
  };
  b.surface(12, 6, (u, t) => top(u, along(t)), {
    uvAt: (u, t) => { const v = along(t); return v < 0.13 ? quilt(244 + 284 * u, 556 - v * 190) : quilt(246 + 280 * u, 298 + 205 * v); }, tintAt: () => TONE * 1.05,
  });
  b.surface(12, 3, (u, t) => {
    const [px, py, pz] = top(u, 0);
    return [px, 0.705 + (py - 0.705) * t, pz + 0.035 * (1 - t) ** 2 + 0.03 * (1 - edge(u))];
  }, { uvAt: (u, t) => quilt(248 + 276 * u, 611 - 55 * t), tintAt: () => TONE });
  // The plastic side with its switches, and under it the rail on the floor.
  const shell = on('seat_side');
  const sheetTop = curve([[806, 500], [840, 500], [880, 515], [925, 545], [1000, 470], [1060, 462], [1120, 468], [1152, 490], [1163, 520]]);
  const sheetLow = curve([[806, 575], [830, 605], [865, 642], [1095, 642], [1130, 606], [1163, 560]]);
  const place = steps([1163, 1152, 1130, 1095, 1040, 990, 925, 880, 840, 806]);
  for (const side of [-1, 1]) {
    // The leather goes down behind it.
    b.surface(6, 2, (u, v) => {
      const [px, py, pz] = top(side < 0 ? 1 : 0, along(side < 0 ? u : 1 - u));
      return [px + side * 0.006 * Math.sin(v * Math.PI), py - (py - 0.7) * (1 - v), pz];
    }, { uvAt: (u, v) => quilt(side < 0 ? 262 - 10 * v : 512 + 10 * v, 320 + 170 * (side < 0 ? u : 1 - u)), tintAt: (_, v) => TONE * (0.55 + 0.4 * v) });
    b.surface(9, 4, (u, t) => {
      const px = place(side < 0 ? u : 1 - u);
      const [low, high] = [FRONT_HIGH(sheetLow(px)), FRONT_HIGH(sheetTop(px))];
      return [x + side * (wide / 2 + 0.013 - 0.008 * t ** 3), low + (high - low) * 0.56 * t, deep(px)];
    }, { uvAt: (u, t) => { const px = 985 + (place(side < 0 ? u : 1 - u) - 985) * 0.95; return shell(px, sheetLow(px) + (sheetTop(px) - sheetLow(px)) * (0.05 + 0.88 * t)); }, tintAt: () => TONE });
    b.box([0.05, 0.05, 0.5], [x + side * wide * 0.36, 0.67, z - 0.02], { uv: plain, color: 0x1c1d1f });
  }
  b.box([wide * 0.96, 0.06, 0.42], [x, 0.7, z - 0.05], { uv: plain, color: 0x18191b });
  // The buckle of the belt, beside the console.
  const inward = -Math.sign(x);
  b.box([0.022, 0.07, 0.034], [x + inward * (wide / 2 + 0.008), 0.865, z + 0.1], { uv: plain, color: 0x17181a, turn: [18, 0, 0] });
  b.box([0.024, 0.016, 0.03], [x + inward * (wide / 2 + 0.008), 0.9, z + 0.111], { uv: plain, color: 0xc4382c, turn: [18, 0, 0] });
}

/** The bench behind them, after docs/art_reference/00.truck back seats.jpeg. */
export function rearBench(b: Builder, z: number, wide: number) {
  const across = (px: number) => -((px - 430) / 704) * wide;
  const deep = (px: number) => z - 0.31 + (1258 - px) * 0.00153;
  const backs = [
    { rows: [462, 440, 400, 340, 290, 240, 222, 218], left: [[218, 150], [240, 134], [290, 124], [400, 114], [440, 120], [462, 128]], right: [[218, 326], [240, 332], [462, 332]], relief: [[-1, 0], [-0.75, 0], [-0.5, 0.03], [0.55, 0.03], [0.85, 0], [1, 0.004]] },
    { rows: [462, 440, 400, 340, 290, 240, 222, 218], left: [[218, 338], [240, 334], [462, 334]], right: [[218, 710], [240, 726], [290, 736], [400, 747], [440, 740], [462, 730]], relief: [[-1, 0.01], [-0.83, 0.012], [-0.8, -0.012], [-0.25, -0.012], [-0.22, 0.012], [0, 0], [0.18, 0.004], [0.35, 0.03], [0.72, 0.03], [0.88, 0], [1, 0]] },
  ] as { rows: number[]; left: [number, number][]; right: [number, number][]; relief: [number, number][] }[];
  for (const { rows, left, right, relief } of backs) {
    pillow(b, {
      rows, front: 'bench', side: 'bench_side', x: across, y: REAR_HIGH, z: deep, soft: 0.03, cells: left[0][1] < 200 ? 10 : 20, tone: TONE,
      left: curve(left), right: curve(right), near: curve([[218, 936], [240, 948], [340, 992], [440, 1022], [462, 1026]]), far: curve([[218, 882], [290, 872], [400, 900], [462, 922]]),
      relief: (s, row) => -curve(relief)(s) * Math.min(1, Math.max(0, (row - 225) / 60)),
    });
  }
  for (const [from, to, high, low] of [[183, 273, 110, 207], [390, 470, 169, 234], [588, 678, 110, 207]]) {
    const span = low - high;
    const inset = curve([[0, 14], [0.05, 6], [0.2, 1], [0.7, 0], [0.95, 5], [1, 10]]);
    pillow(b, {
      rows: [low, low - span * 0.05, low - span * 0.3, low - span * 0.7, high + span * 0.06, high + 1], front: 'bench', side: 'bench_side', x: across, y: REAR_HIGH, z: (px) => deep(px) - 0.01, soft: 0.025, cells: 6, tone: TONE,
      left: (row) => from + inset((row - high) / span), right: (row) => to - inset((row - high) / span),
      near: (row) => 938 - (row - high) * 0.02 - inset((row - high) / span), far: () => 896,
    });
    if (high < 150) for (const side of [-1, 1]) b.rod(0.006, 0.06, [across((from + to) / 2) + side * 0.055, 1.335, deep(912)], { sides: 8, uv: plain, color: 0xaab0b4 });
  }
  // Two cushions, from their front edge to the back.
  const picture = on('bench');
  for (const [from, to] of [[80, 311], [313, 781]]) {
    const cells = to - from > 300 ? 16 : 8;
    const rows = steps([592, 552, 543, 520, 488, 466]);
    const out = curve([[466, 0.44], [488, 0.3], [520, 0.12], [543, 0.012], [552, 0], [592, 0.03]]);
    const up = curve([[466, 0.815], [488, 0.815], [520, 0.822], [543, 0.806], [552, 0.785], [592, 0.7]]);
    const slim = curve([[466, 22], [488, 12], [543, 2], [592, 6]]);
    b.surface(cells, 5, (u, t) => {
      const r = rows(t);
      const s = Math.abs(2 * u - 1) ** 8;
      return [across(from + slim(r) + (to - from - 2 * slim(r)) * u), up(r) - 0.02 * s, z - 0.318 + out(r) + (r > 540 ? 0.02 * s : 0)];
    }, { uvAt: (u, t) => { const r = rows(t); return picture(from + slim(r) + (to - from - 2 * slim(r)) * (0.01 + 0.98 * u), r); }, tintAt: () => TONE });
  }
  b.box([wide * 0.98, 0.09, 0.4], [0, 0.735, z - 0.06], { uv: plain, color: 0x1b1c1e });
  for (const px of [140, 280, 352, 716]) b.box([0.05, 0.08, 0.3], [across(px), 0.67, z - 0.02], { uv: plain, color: 0x151617 });
}
