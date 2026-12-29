import type { V3 } from '../engine/shapes';
import { Path, Shape, ShapeGeometry, Vector2, Vector3 } from 'three';
import type { Builder } from '../engine/build';
import { along, draw, extrude, PLAIN, slide, spot, threeWays } from './sheet';

/** Small parts of the truck after Brian's pictures. Their front looks along z. */

/** The battery, 27 cm wide. It stands on 0. The red post is at -x. */
export function drawBattery(): Builder {
  const [wide, high, deep] = [0.266, 0.177, 0.139];
  const b = draw();
  b.box([0.25, 0.135, 0.124], [0, 0.0675, 0]).box([wide, 0.012, deep], [0, 0.006, 0]).box([0.262, 0.008, 0.134], [0, 0.135, 0], { gloss: 0.15 });
  b.box([0.25, 0.022, 0.13], [0, 0.148, 0], { gloss: 0.12 });
  const v = (p: Vector3) => 1 - p.y / high;
  b.project(threeWays(slide('battery_side', (p) => 0.5 - p.z / deep, v), slide('battery_top', (p) => 0.5 + p.x / wide, (p) => 0.5 + p.z / deep), slide('battery_front', (p) => 0.5 + p.x / wide, v)));
  for (const [x, color] of [[-0.102, 0xc02a1c], [0.102, 0x26282a]]) b.rod(0.0115, 0.022, [x, 0.17, 0.034], { top: 0.009, sides: 12, color, gloss: 0.2, uv: PLAIN });
  b.pipe([[-0.058, 0.158, -0.005], [-0.05, 0.166, -0.035], [-0.035, 0.168, -0.046], [0.035, 0.168, -0.046], [0.05, 0.166, -0.035], [0.058, 0.158, -0.005]], 0.0055, { sides: 6, color: 0x1c1d1f, gloss: 0.15, uv: PLAIN });
  return b;
}

/** The washer bottle, 20 cm wide and half full. It stands on 0. */
export function drawWasher(): Builder {
  const [wide, high, deep] = [0.2, 0.178, 0.1];
  const step = wide / 281;
  const at = (x: number, y: number) => new Vector2((x - 390.5) * step, (496 - y) * step);
  // Without the lugs, which are thin.
  const outline = new Shape([[282, 484], [290, 492], [425, 492], [433, 484], [434, 412], [458, 394], [492, 386], [500, 376], [500, 292], [490, 284], [366, 284], [350, 300], [334, 326], [288, 334], [281, 344]].map(([x, y]) => at(x, y)));
  const b = draw().add(extrude(outline, 0.092, 0.012), { gloss: 0.25 });
  for (const [x, y] of [[516, 331], [264, 399], [452, 426], [310, 298], [378, 274]]) b.box([0.022, 0.022, 0.006], [at(x, y).x, at(x, y).y, 0]);
  const neck = at(464, 272);
  b.rod(0.0165, 0.03, [neck.x, neck.y - 0.002, 0.012], { sides: 14 });
  const v = (p: Vector3) => 1 - p.y / high;
  b.project(threeWays(slide('washer_side', (p) => 0.45 + p.z / (deep * 1.4), v), slide('washer_top', (p) => 0.5 + p.x / wide, (p) => 0.42 + p.z / deep), slide('washer_front', (p) => 0.5 + p.x / wide, v)));
  // Under the cap: the rim of the neck, and the blue washer fluid right up to it.
  b.lathe([[0.0165, -0.002], [0.0165, 0.0015], [0.0135, 0.0015], [0.0135, -0.001]], [neck.x, neck.y + 0.013, 0.012], { sides: 16, color: 0xc9cdd0, uv: PLAIN });
  b.rod(0.0138, 0.0008, [neck.x, neck.y + 0.0132, 0.012], { sides: 14, color: 0x1c62c4, uv: PLAIN, gloss: 0.35 });
  // The little black pump in front.
  b.rod(0.009, 0.034, [at(384, 440).x, at(384, 440).y, 0.054], { sides: 9, color: 0x1a1b1d, uv: PLAIN }).box([0.013, 0.012, 0.014], [at(384, 428).x, at(384, 428).y + 0.008, 0.054], { color: 0x141516, uv: PLAIN });
  b.rod(0.0045, 0.03, [at(408, 474).x, at(408, 474).y, 0.054], { turn: [0, 0, 90], sides: 7, color: 0x1a1b1d, uv: PLAIN });
  return b;
}

/** Where the cap of the washer bottle sits, measured from the bottle. */
export const WASHER_CAP: V3 = [0.0523, 0.1725, 0.012];

/** The screw cap of the washer bottle, with a grip all round. */
export function drawWasherCap(): Builder {
  const b = draw().rod(0.0235, 0.011, [0, 0, 0], { sides: 18, gloss: 0.3 });
  b.project((p, n) => (n.y > 0.5 ? spot('washer_top', 0.752 + (p.x / 0.0235) * 0.11, 0.3 + (p.z / 0.0235) * 0.24) : spot('washer_top', 0.75, 0.2)));
  for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2; b.box([0.0024, 0.0095, 0.0024], [Math.cos(a) * 0.0236, 0, Math.sin(a) * 0.0236], { turn: [0, -a * 57.3, 0], color: 0x1c1d1f, uv: PLAIN }); }
  return b.rod(0.018, 0.0006, [0, -0.0056, 0], { sides: 14, color: 0x0e0f10, uv: PLAIN });
}

/** Metres for each point of the picture of the hood handle, 17 cm long. */
const HANDLE_STEP = 0.17 / 422;
/** Down along the handle, from its hinge, and how far it stands out from the truck. */
const onHandle = (x: number, y: number) => new Vector2((x - 330) * HANDLE_STEP, (352 - y) * HANDLE_STEP);
const placed = (points: [number, number][], thick: number) =>
  along(extrude(new Shape(points.map(([x, y]) => onHandle(x, y))), thick, 0.0025), new Vector3(0, -1, 0), new Vector3(0, 0, 1), new Vector3(-1, 0, 0));

/** The red lever that opens the hood. It hangs down from its hinge, which is at 0, and is pulled toward z. */
export function drawHoodLever(): Builder {
  const hinge = onHandle(330, 305).y;
  const b = draw();
  const lever: [number, number][] = [[289, 306], [292, 286], [310, 264], [370, 237], [450, 219], [560, 210], [690, 215], [709, 224], [711, 241], [700, 250], [620, 246], [470, 247], [395, 264], [376, 283], [368, 318], [350, 337], [320, 336], [300, 325]];
  b.add(placed(lever, 0.04), { gloss: 0.3 });
  b.add(placed([[418, 254], [566, 250], [560, 262], [568, 322], [440, 318]], 0.012), { gloss: 0.2 });
  const side = slide('handle_side', (p) => (330 - p.y / HANDLE_STEP - 289) / 422, (p) => (352 - p.z / HANDLE_STEP - 210) / 161);
  const top = slide('handle_top', (p) => (330 - p.y / HANDLE_STEP - 289) / 422, (p) => 0.48 + p.x / 0.058);
  b.project((p, n) => (Math.abs(n.x) > 0.5 ? side : n.z > 0 ? top : () => spot('handle_top', 0.6, 0.5))(p, n));
  // Wider at the hinge than where the fingers go.
  for (let i = 0; i < b.corners; i++) {
    b.positions[i * 3] *= 1 + 0.4 * Math.max(0, Math.min(1, (b.positions[i * 3 + 1] + 0.035) / 0.03));
    b.positions[i * 3 + 2] -= hinge;
  }
  return b;
}
/** How long the red lever is from its hinge. */
export const HOOD_LEVER = 0.17;

/** Black moulded release paddle. The barrel turns about x at the origin. */
export function drawHoodRelease(): Builder {
  const lever = draw();
  const plastic = { color: 0x282828, gloss: 0.13, uv: PLAIN };
  lever.lathe([[0, -0.026], [0.011, -0.026], [0.0135, -0.024], [0.0135, 0.024],
    [0.011, 0.026], [0, 0.026]], [0, 0, 0], { ...plastic, gloss: 0.22, sides: 20, turn: [0, 0, 90] });
  // Sections from the sloping shoulder down to the return of the finger lip.
  // Each section gives height, half width, front, and back.
  const sections = [
    [-0.004, 0.023, 0.007, -0.008],
    [-0.015, 0.027, 0.020, -0.004],
    [-0.027, 0.027, 0.025, 0.011],
    [-0.053, 0.0268, 0.033, 0.020],
    [-0.084, 0.0258, 0.037, 0.025],
    [-0.107, 0.0245, 0.039, 0.027],
    [-0.110, 0.0246, 0.040, 0.024],
    [-0.113, 0.0247, 0.041, 0.017],
    [-0.117, 0.0245, 0.041, 0.014],
    [-0.121, 0.0236, 0.039, 0.015],
    [-0.123, 0.022, 0.036, 0.019],
    [-0.124, 0.021, 0.028, 0.028],
  ];
  const round = (n: number) => Math.sign(n) * Math.abs(n) ** 0.32;
  lever.surface(24, sections.length - 1, (u, v) => {
    const row = v * (sections.length - 1);
    const i = Math.min(sections.length - 2, Math.floor(row));
    const [y, w, front, back] = sections[i].map((n, j) => n + (sections[i + 1][j] - n) * (row - i));
    const angle = 2 * Math.PI * u;
    const x = round(Math.cos(angle));
    return [x * w, y + x * 0.008 * Math.max(0, 1 + y / 0.04),
      (front + back + (front - back) * round(Math.sin(angle))) / 2 - 0.0015 * x ** 2];
  }, plastic);
  // The open hood, roof and wheels are a single printed silhouette.
  const badge = ([x, y]: number[]) => new Vector2(x * 0.001, -0.103 + y * 0.001);
  const car = new Shape([[-12, 0], [-12, 2], [-9, 3], [-12, 6], [-11, 7], [-6, 4],
    [-2, 7], [5, 7], [8, 4], [12, 3], [13, 1], [12, 0], [10, 0], [9, -2],
    [7, -2], [6, 0], [-5, 0], [-6, -2], [-8, -2], [-9, 0]].map(badge));
  car.holes.push(new Path([[-5, 4], [-2, 6], [4, 6], [6, 4]].map(badge)));
  const print = new ShapeGeometry(car);
  const points = print.attributes.position;
  for (let i = 0; i < points.count; i++) {
    const x = points.getX(i), y = points.getY(i);
    points.setZ(i, 0.0395 - (y + 0.107) * 0.087 - 0.0015 * (x / 0.025) ** 2);
  }
  lever.add(print, { color: 0xd5d5d5, uv: PLAIN });
  return lever;
}

/** The slot for the key. The dashboard is at z 0. */
export function drawLock(): Builder {
  const b = draw().lathe([[0.025, -0.02], [0.025, 0.004], [0.022, 0.009], [0.0165, 0.007], [0.016, 0.011], [0, 0.011]], [0, 0, 0], { turn: [90, 0, 0], sides: 22, gloss: 0.45 });
  return b.project(slide('lock', (p) => 0.5 + p.x / 0.05, (p) => 0.5 - p.y / 0.05));
}

/** The edge of the fob on its picture. */
const FOB = [[0.87, 0], [0.95, 0.09], [0.99, 0.28], [0.99, 0.72], [0.95, 0.91], [0.87, 0.985], [0.4792, 0.9825], [0.2236, 0.9883], [0.1054, 0.9415], [0.0511, 0.8596], [0.0288, 0.6374], [0, 0.6199], [0, 0.3918], [0.0256, 0.3743], [0.0319, 0.269], [0.0575, 0.117], [0.0895, 0.0643], [0.1693, 0.0292], [0.3259, 0.0058]];
/** The key, all the way in: its head begins at the lock, `FOB_AT` in front of the slot, and sticks out toward z. */
const FOB_AT = 0.002;
export function drawKey(): Builder {
  const [long, high] = [0.082, 0.0456];
  const at = (u: number, v: number): [number, number] => [u * long, (0.5 - v) * high];
  const shape = new Shape(FOB.map(([u, v]) => new Vector2(...at(u, v))));
  shape.holes.push(new Path().absarc(...at(0.93, 0.47), 0.0052, 0, Math.PI * 2, true));
  const b = draw();
  b.box([0.0022, 0.008, 0.024], [0, 0, FOB_AT - 0.012], { color: 0xb3a88f, gloss: 0.45, uv: PLAIN });
  b.add(along(extrude(shape, 0.019, 0.003), new Vector3(0, 0, 1), new Vector3(0, 1, 0), new Vector3(-1, 0, 0)), { at: [0, 0, FOB_AT], gloss: 0.2 });
  const u = (p: Vector3) => (p.z - FOB_AT) / long;
  const from = 24;
  b.project(threeWays(slide('key_side', u, (p) => 0.5 - p.y / high), slide('key_top', u, (p) => 0.42 + p.x / 0.026), () => spot('key_side', 0.12, 0.3)), from);
  return b;
}

/** Wally's phone, 16 cm high. The screen looks along z. */
export const PHONE: [number, number, number] = [0.0755, 0.16, 0.0085];
function phoneOutline(inset = 0): Shape {
  const [wide, high] = PHONE;
  const r = 0.0125;
  const [x, y] = [wide / 2 - r, high / 2 - r];
  const edge = r - inset;
  return new Shape().absarc(x, y, edge, 0, Math.PI / 2).absarc(-x, y, edge, Math.PI / 2, Math.PI)
    .absarc(-x, -y, edge, Math.PI, Math.PI * 1.5).absarc(x, -y, edge, Math.PI * 1.5, Math.PI * 2);
}

/** The incoming call fits on the flat glass inside the bevel. */
export function drawPhoneScreen(): Builder {
  const [wide, high, thick] = PHONE;
  return draw().add(new ShapeGeometry(phoneOutline(0.0016), 5), {
    at: [0, 0, thick / 2 + 0.00015],
    uv: slide('phone_lit', (p) => 0.5 + p.x / wide, (p) => 0.5 - p.y / high),
  });
}

export function drawPhone(): Builder {
  const [wide, high, thick] = PHONE;
  const b = draw().add(extrude(phoneOutline(), thick, 0.0015), { gloss: 0.3 });
  const [front, back] = [slide('phone_dim', (p) => 0.5 + p.x / wide, (p) => 0.5 - p.y / high), slide('phone_back', (p) => 0.5 - p.x / wide, (p) => 0.5 - p.y / high)];
  b.project((p, n) => (n.z > 0.5 ? front : n.z < -0.5 ? back : () => spot('phone_back', 0.6, 0.7))(p, n));
  // The lenses stand out.
  for (const [cx, cy, size] of [[0.19, 0.09, 0.0068], [0.19, 0.19, 0.0068], [0.19, 0.29, 0.0068], [0.375, 0.09, 0.0045], [0.375, 0.19, 0.0045]]) {
    const from = b.corners;
    b.rod(size, 0.002, [(0.5 - cx) * wide, (0.5 - cy) * high, -thick / 2 - 0.001], { turn: [-90, 0, 0], sides: 14, gloss: 0.4 });
    b.project(back, from);
  }
  return b;
}
