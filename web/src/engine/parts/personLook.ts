import {
  Bone, type BufferGeometry, CanvasTexture, Color, DoubleSide, Float32BufferAttribute, MathUtils, Matrix4, type MeshLambertMaterial, type Object3D, Skeleton, SkinnedMesh, Sphere, SRGBColorSpace, Uint16BufferAttribute,
  Vector3,
} from 'three';
import cast from '../../cast.json';
import { Builder } from '../build';
import { litPaint } from '../paint';
import type { V3 } from '../shapes';

type Who = keyof typeof cast;
type Cut = 'short' | 'parted' | 'quiff' | 'messy' | 'ring' | 'waves' | 'bob' | 'bun' | 'round' | 'long';

/** What somebody looks like. Whatever is left out is plain. */
interface Look {
  /** A slimmer body with narrow shoulders. */
  slim?: boolean;
  skin?: number;
  hair?: number;
  cut?: Cut;
  eyes?: number;
  /** 'reptile' is one of the old beings. */
  kind?: 'human' | 'reptile';
  /** The main garment. Without a colour it has the one from src/cast.json. */
  top?: number;
  cloth?: Cloth;
  /** Open at the front, with this underneath. */
  under?: number;
  /** How far down the opening goes, in metres above the ground for somebody of 1.75 m. */
  open?: number;
  buttons?: number;
  collar?: number;
  shortSleeves?: boolean;
  tie?: number;
  bowTie?: number;
  pearls?: boolean;
  apron?: number;
  braces?: number;
  badge?: boolean;
  garlic?: boolean;
  /** Reaches down to the knees, as a coat. */
  coat?: boolean;
  legs?: number;
  /** Instead of trousers. */
  skirt?: number;
  flared?: boolean;
  shoes?: number;
  belt?: number;
  beard?: number;
  moustache?: number;
  glasses?: number;
  hat?: 'fedora' | 'ranger' | 'cap' | 'tiara' | 'band';
  hatColor?: number;
  /** 0 to 1: how far the corners of the mouth go up. */
  smile?: number;
  /** Heavy eyelids. */
  tired?: boolean;
  /** Radians that the back is bent. */
  stoop?: number;
  /** The right hand comes off, and the area has it. */
  handless?: boolean;
  /** Blinks, breathes and sways in exact step with everybody else who does. */
  inStep?: boolean;
  /** When the area does not say. */
  pose?: Pose;
}

/** `hold` has the right forearm out in front, for a stick. `wave` has the left arm up and never stops. */
export type Pose = 'rest' | 'hold' | 'wave';

const PEABODY: Look = { top: 0xd0b06a, cloth: 'knit', under: 0xf4f1e8, open: 1.12, buttons: 0xf6efdc, collar: 0xf7f4ec, smile: 1, eyes: 0x4f86b8, skin: 0xf0c4a2, inStep: true, pose: 'hold' };
const LOOKS: Partial<Record<Who, Look>> = {
  wally: { cloth: 'weave', under: 0xe8e2d2, open: 1.0, hair: 0x5c3d24, cut: 'messy', legs: 0x3d4c63, eyes: 0x5d7a4a },
  dot: { slim: true, under: 0xf2ece0, open: 1.18, hair: 0x2b1f1d, cut: 'bob', glasses: 0x22201f, legs: 0x35323d, shoes: 0x2a2426 },
  camper: { cloth: 'plaid', under: 0xbdb6a4, open: 0.95, skin: 0xe2ac85, hair: 0x5b3a20, cut: 'messy', beard: 0x5b3a20, legs: 0x72634a, shoes: 0x5a3d28, tired: true, smile: 0.4, eyes: 0x5d6f3d },
  camper_dad: { ...PEABODY, bowTie: 0xa83a34, hair: 0x3a2618, cut: 'parted', legs: 0x6f6a60, shoes: 0x3a2618 },
  camper_mom: { ...PEABODY, slim: true, pearls: true, hair: 0xb98545, cut: 'waves', skirt: 0xd38f8f, shoes: 0xf2ece0 },
  owner: { slim: true, cloth: 'plaid', top: 0x7d4a3a, under: 0xd8d2c0, open: 1.05, hair: 0xb9b4aa, cut: 'bun', hat: 'cap', hatColor: 0x4c5f49, glasses: 0x3a3a3a, legs: 0x4a5a70, shoes: 0x4a4a3a, smile: 0.3, eyes: 0x5b7a86, pose: 'hold' },
  clerk: { slim: true, cloth: 'knit', under: 0xf6efe2, open: 1.1, buttons: 0xf2ead8, collar: 0xf6efe2, pearls: true, hair: 0x8a4a2c, cut: 'bun', glasses: 0x7a2f3a, skirt: 0x46566e, shoes: 0x2f2a30, smile: 0.9, handless: true },
  sheriff: { cloth: 'weave', collar: 0x8a7a5c, tie: 0x3a2f28, badge: true, belt: 0x2c2019, buttons: 0x4a3f30, hair: 0x4c4038, cut: 'short', moustache: 0x4c4038, hat: 'ranger', hatColor: 0x9a835c, legs: 0x584c3a, shoes: 0x2c2019, skin: 0xd9a27c, smile: 0.3 },
  grocer: { cloth: 'weave', shortSleeves: true, collar: 0xb9cda8, bowTie: 0x2f4a34, apron: 0xf1ede2, hair: 0xb8a68a, cut: 'ring', moustache: 0xb8a68a, legs: 0x4f4a45, skin: 0xefbf9f },
  waitress: { slim: true, cloth: 'weave', shortSleeves: true, collar: 0xfaf7f0, apron: 0xfaf7f0, buttons: 0xfaf7f0, skirt: 0xe0a0b0, hair: 0x8a5a35, cut: 'waves', hat: 'tiara', hatColor: 0xfaf7f0, shoes: 0xf2ece0, smile: 0.9 },
  local: { cloth: 'weave', under: 0xf1ede2, open: 1.12, collar: 0xf1ede2, tie: 0x7a3a36, hair: 0x6a4d32, cut: 'short', hat: 'fedora', hatColor: 0x6f695e, legs: 0x858f98, shoes: 0x3a2a20, smile: 0.8 },
  codger: { cloth: 'plaid', collar: 0x7d6a58, buttons: 0x3a3028, braces: 0x5a2f28, garlic: true, skin: 0xe3b295, hair: 0xe9e6de, cut: 'ring', beard: 0xe9e6de, hat: 'cap', hatColor: 0x565047, legs: 0x4d5257, shoes: 0x4a3222, stoop: 0.1, smile: 0.2, tired: true },
  scientist: { slim: true, top: 0xeeefec, under: 0x6f7fb5, open: 0.7, coat: true, collar: 0xeeefec, skin: 0x6f4730, hair: 0x1d1613, cut: 'round', glasses: 0x2c2a30, legs: 0x3d4252, eyes: 0x3a2417 },
  tourist: { slim: true, cloth: 'flowers', hair: 0x7b4d28, cut: 'long', hat: 'band', hatColor: 0xcf6f35, collar: 0xe3cfa6, legs: 0x8a5f3c, flared: true, shoes: 0x6a4630, smile: 0.8 },
  host: { cloth: 'weave', under: 0xfaf7f0, open: 1.12, collar: 0xfaf7f0, tie: 0xe2b93c, hair: 0xd9b45c, cut: 'quiff', legs: 0x9a6a96, shoes: 0xf2ece0, skin: 0xe0a273, smile: 1 },
  elder: { kind: 'reptile', skin: 0x5f8a5c },
  keeper: { kind: 'reptile', skin: 0x7c8f52 },
};

// --- What cloth, hair and skin are like close up ----------------------------------------------------------------------

const CLOTHS = ['plain', 'weave', 'knit', 'plaid', 'flowers', 'hair', 'skin', 'scales'] as const;
type Cloth = (typeof CLOTHS)[number];
/** Each is 256 dots square and half a metre wide. */
const TILE = 256;

let sheet: CanvasTexture | null = null;
function clothSheet(): CanvasTexture {
  if (sheet) return sheet;
  const canvas = Object.assign(document.createElement('canvas'), { width: TILE * 4, height: TILE * 2 });
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, canvas.width, canvas.height);
  const grey = (dark: number) => `rgba(0,0,0,${dark})`;
  const draw: Record<Cloth, () => void> = {
    plain: () => {},
    weave: () => { for (let y = 0; y < TILE; y += 2) for (let x = 0; x < TILE; x += 2) { g.fillStyle = grey(((x + y) % 4 ? 0.02 : 0.09) + Math.random() * 0.05); g.fillRect(x, y, 2, 2); } },
    knit: () => {
      for (let x = 0; x < TILE; x += 8) {
        g.fillStyle = grey(0.2);
        g.fillRect(x, 0, 2, TILE);
        for (let y = 0; y < TILE; y += 5) { g.fillStyle = grey(0.1); g.fillRect(x + 2, y, 3, 2); g.fillRect(x + 5, y + 2, 3, 2); }
      }
    },
    plaid: () => {
      for (const [wide, step, from, ink] of [[22, 64, 6, 'rgba(20,16,14,0.5)'], [5, 64, 42, 'rgba(150,30,20,0.65)'], [3, 64, 54, 'rgba(255,225,140,0.9)']] as const) {
        g.fillStyle = ink;
        for (let at = from; at < TILE; at += step) { g.fillRect(at, 0, wide, TILE); g.fillRect(0, at, TILE, wide); }
      }
    },
    flowers: () => {
      for (let i = 0; i < 70; i++) {
        const [x, y, size] = [12 + ((i * 97) % 232), 12 + ((i * 61) % 232), 5 + (i % 3) * 2];
        g.fillStyle = ['#e8823a', '#a8432c', '#7c8a3c'][i % 3];
        for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(x + Math.cos(k * 1.257) * size * 0.7, y + Math.sin(k * 1.257) * size * 0.7, size * 0.5, 0, 7); g.fill(); }
        g.fillStyle = '#fbe9b0';
        g.beginPath(); g.arc(x, y, size * 0.35, 0, 7); g.fill();
      }
    },
    hair: () => { for (let i = 0; i < 900; i++) { g.fillStyle = Math.random() < 0.6 ? grey(0.05 + Math.random() * 0.2) : 'rgba(255,255,255,0.25)'; g.fillRect(Math.random() * TILE, Math.random() * TILE - 60, 1 + Math.random() * 2, 60 + Math.random() * 90); } },
    skin: () => { for (let i = 0; i < 1600; i++) { g.fillStyle = `rgba(150,60,30,${Math.random() * 0.05})`; g.beginPath(); g.arc(Math.random() * TILE, Math.random() * TILE, 1 + Math.random() * 3, 0, 7); g.fill(); } },
    scales: () => {
      g.lineWidth = 1.5;
      for (let y = 0; y < TILE + 8; y += 8) for (let x = 0; x < TILE + 12; x += 12) { g.strokeStyle = grey(0.35); g.beginPath(); g.arc(x + ((y / 8) % 2) * 6, y, 6.5, 0, Math.PI); g.stroke(); }
    },
  };
  CLOTHS.forEach((cloth, i) => {
    g.save();
    g.beginPath();
    g.rect((i % 4) * TILE, Math.floor(i / 4) * TILE, TILE, TILE);
    g.clip();
    g.translate((i % 4) * TILE, Math.floor(i / 4) * TILE);
    draw[cloth]();
    g.restore();
  });
  sheet = new CanvasTexture(canvas);
  sheet.colorSpace = SRGBColorSpace;
  sheet.anisotropy = 4;
  return sheet;
}

/** Lays cloth round something: `wide` and `high` are parts of its half metre. It is folded back at the front and at the back. */
const wrapped = (cloth: Cloth, wide = 1, high = 1) => (u: number, v: number): [number, number] => {
  const i = CLOTHS.indexOf(cloth);
  const inside = (n: number) => 0.02 + 0.96 * Math.min(1, Math.max(0, n));
  return [((i % 4) + inside((1 - Math.abs(2 * u - 1)) * wide)) / 4, 1 - (Math.floor(i / 4) + 1 - inside(v * high)) / 2];
};

// --- The skeleton -----------------------------------------------------------------------------------------------------

/** Metres for somebody of 1.75 m. The head has the same size for everybody. */
const TALL = 1.75;
const HEAD_AT = 0.92 * TALL;
/** A little larger than life, which looks friendlier. */
const headSize = ({ kind }: Look) => (kind === 'reptile' ? 1 : 1.1);
const [HIP, KNEE] = [0.9, 0.48];
const [SHOULDER, ELBOW] = [1.395, 1.125];
const [EYE_X, EYE_Y] = [0.034, 0.02];
const EYE_R = 0.0175;
/** How deep the middle of an eye is under the skin. */
const EYE_IN = 0.006;
const MOUTH_Y = -0.062;

const BONES = ['trunk', 'chest', 'head', 'jaw', 'mouth', 'lids', 'armL', 'armR', 'foreL', 'foreR', 'fingers', 'tips', 'thighL', 'thighR', 'shinL', 'shinR'] as const;
type BoneName = (typeof BONES)[number];
type Bones = Record<BoneName, Bone>;
/** Where each one turns, and what it hangs on. Those of the head are measured from the middle of the head. */
function joints({ slim, kind }: Look): Record<BoneName, [V3, BoneName | null]> {
  const w = slim ? 0.86 : 1;
  const eyes: V3 = kind === 'reptile' ? [0, 0.042, 0.052] : [0, EYE_Y, onFace(EYE_X, EYE_Y)[2] - EYE_IN];
  return {
    trunk: [[0, 0.95, 0], null], chest: [[0, 1.25, 0], 'trunk'], head: [[0, HEAD_AT, 0], 'trunk'],
    jaw: [[0, -0.02, 0.01], 'head'], mouth: [[0, MOUTH_Y, 0.1], 'head'], lids: [eyes, 'head'],
    armL: [[0.18 * w, SHOULDER, 0], 'trunk'], armR: [[-0.18 * w, SHOULDER, 0], 'trunk'], foreL: [[0.225 * w + 0.004, ELBOW, 0], 'armL'], foreR: [[-0.225 * w - 0.004, ELBOW, 0], 'armR'],
    fingers: [[-0.25 * w - 0.01, 0.795, 0.01], 'foreR'], tips: [[-0.243 * w - 0.01, 0.755, 0.01], 'fingers'],
    thighL: [[0.085 * w, HIP, 0], null], thighR: [[-0.085 * w, HIP, 0], null], shinL: [[0.085 * w, KNEE, 0], 'thighL'], shinR: [[-0.085 * w, KNEE, 0], 'thighR'],
  };
}
const ON_HEAD: BoneName[] = ['jaw', 'mouth', 'lids'];

/** Which bone a point follows, or two of them and how much of the second. */
type Hold = BoneName | ((at: Vector3) => [BoneName, BoneName, number]);

const smooth = (from: number, to: number, x: number) => { const t = Math.min(1, Math.max(0, (x - from) / (to - from))); return t * t * (3 - 2 * t); };
const bump = (x: number, y: number, [cx, cy, wx, wy]: number[]) => Math.exp(-(((x - cx) / wx) ** 2) - (((y - cy) / wy) ** 2));

/** Height, half the width, depth in front and behind, and how far the middle is to the side and to the front. */
type Ring = [y: number, w: number, front?: number, back?: number, x?: number, z?: number];
/** A soft line through the rings. */
function ringAt(rings: Ring[], v: number): [number, number, number, number, number, number] {
  const at = Math.min(0.99999, Math.max(0, v)) * (rings.length - 1);
  const i = Math.floor(at);
  const t = at - i;
  const get = (j: number, k: number) => { const r = rings[Math.min(rings.length - 1, Math.max(0, j))]; return r[k] ?? (k === 2 ? r[1] : k === 3 ? r[2] ?? r[1] : 0); };
  return [0, 1, 2, 3, 4, 5].map((k) => {
    const [a, b, c, d] = [get(i - 1, k), get(i, k), get(i + 1, k), get(i + 2, k)];
    const soft = b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
    return Math.min(Math.max(b, c), Math.max(Math.min(b, c), soft));
  }) as [number, number, number, number, number, number];
}
/** `turn` goes round once from the back, over the left side of the picture, to the front at a half. */
function onRing([y, w, front, back, x, z]: number[], turn: number): V3 {
  const a = turn * Math.PI * 2;
  const deep = -Math.cos(a);
  return [x - Math.sin(a) * w, y, z + deep * (deep > 0 ? front : back)];
}

/** The triangles that are more than a line: where a sheet comes together in a point there are some that are not. */
function solid({ positions: p, indices }: Builder): number[] {
  const same = (a: number, b: number) => Math.hypot(p[a * 3] - p[b * 3], p[a * 3 + 1] - p[b * 3 + 1], p[a * 3 + 2] - p[b * 3 + 2]) < 1e-5;
  const kept: number[] = [];
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = indices.slice(i, i + 3);
    if (!same(a, b) && !same(b, c) && !same(c, a)) kept.push(a, b, c);
  }
  return kept;
}

class Figure {
  body = new Builder();
  head = new Builder();
  private holds = new Map<Builder, [number, number, number][]>([[this.body, []], [this.head, []]]);

  /** Everything that `draw` adds follows these bones. */
  part(builder: Builder, hold: Hold, draw: (b: Builder) => void) {
    const holds = this.holds.get(builder)!;
    draw(builder);
    for (let i = holds.length; i < builder.corners; i++) {
      const [one, two, part] = typeof hold === 'string' ? [hold, hold, 0] as const : hold(new Vector3().fromArray(builder.positions, i * 3));
      holds.push([BONES.indexOf(one), BONES.indexOf(two), part]);
    }
  }

  build(size: number, headSize: number): BufferGeometry {
    const whole = new Builder();
    for (let i = 0; i < this.head.positions.length; i++) this.head.positions[i] *= headSize;
    for (let i = 0; i < this.body.positions.length; i++) this.body.positions[i] *= size;
    whole.join(this.body).join(this.head, [0, HEAD_AT * size, 0]);
    whole.indices = solid(whole);
    const geometry = whole.build();
    const holds = [...this.holds.values()].flat();
    geometry.setAttribute('skinIndex', new Uint16BufferAttribute(holds.flatMap(([a, b]) => [a, b, 0, 0]), 4));
    geometry.setAttribute('skinWeight', new Float32BufferAttribute(holds.flatMap(([, , part]) => [1 - part, part, 0, 0]), 4));
    return geometry;
  }
}

function tube(b: Builder, rings: Ring[], across: number, up: number, color: number, cloth: Cloth = 'plain', wide = 1, high = 1, tintAt?: (u: number, v: number) => number) {
  b.surface(across, up, (u, v) => onRing(ringAt(rings, v), u), { color, uvAt: wrapped(cloth, wide, high), tintAt });
}
/** A little round bulge that looks to the front. */
function dome(b: Builder, [x, y, z]: V3, r: number, high: number, color: number, sides = 8) {
  b.surface(sides, 1, (u, v) => { const a = u * Math.PI * 2; return [x + Math.cos(a) * r * (1 - v), y + Math.sin(a) * r * (1 - v), z + high * v]; }, { color, uvAt: wrapped('plain') });
}
/** The front half of an eyeball. */
function eyeball(b: Builder, [x, y, z]: V3) {
  b.surface(10, 3, (u, v) => {
    const [a, up] = [u * Math.PI * 2, (v * Math.PI) / 2];
    return [x + Math.cos(a) * Math.cos(up) * EYE_R, y + Math.sin(a) * Math.cos(up) * EYE_R * 0.86, z + Math.sin(up) * EYE_R * 0.86];
  }, { color: 0xf6f2ea, uvAt: wrapped('plain') });
}
const darker = (color: number, by: number) => new Color(color).multiplyScalar(by).getHex();
const mixed = (a: number, b: number, part: number) => new Color(a).lerp(new Color(b), part).getHex();

// --- The head ---------------------------------------------------------------------------------------------------------

const SKULL: Ring[] = [
  [-0.122, 0, 0, 0, 0, 0.045], [-0.119, 0.028, 0.03, 0.03, 0, 0.045], [-0.1, 0.052, 0.082, 0.052, 0, 0.012], [-0.07, 0.069, 0.099, 0.07], [-0.035, 0.077, 0.102, 0.084], [0, 0.082, 0.102, 0.096],
  [0.035, 0.085, 0.1, 0.103], [0.072, 0.083, 0.095, 0.1], [0.106, 0.067, 0.076, 0.081], [0.127, 0.037, 0.042, 0.046], [0.135, 0],
];
const SNOUT: Ring[] = [
  [-0.1, 0, 0, 0, 0, 0.05], [-0.095, 0.035, 0.08, 0.05, 0, 0.05], [-0.07, 0.058, 0.115, 0.07, 0, 0.03], [-0.035, 0.066, 0.13, 0.1], [0, 0.072, 0.115, 0.11], [0.035, 0.078, 0.09, 0.112],
  [0.07, 0.07, 0.075, 0.1], [0.1, 0.045, 0.05, 0.075], [0.112, 0, 0, 0, 0, -0.01],
];
/** Sockets, brows, cheeks, the part round the mouth, and the chin: where, how large, and how far out. */
const FEATURES = [
  [EYE_X, EYE_Y - 0.001, 0.021, 0.015, -0.009], [0.032, 0.046, 0.026, 0.01, 0.0035], [0.046, -0.022, 0.024, 0.022, 0.004], [0, MOUTH_Y, 0.034, 0.02, 0.005], [0, -0.1, 0.022, 0.016, 0.006],
];
/** On the skin, or `out` metres above it. More corners are at the front, where the face is. */
function onHead(skull: Ring[], turn: number, v: number, out = 0): V3 {
  const ring = ringAt(skull, v);
  const [x, y, z] = onRing(ring, turn);
  const front = smooth(0.02, 0.07, z);
  const face = skull === SKULL ? FEATURES.reduce((sum, f) => sum + bump(Math.abs(x), y, f) * f[4], 0) * front : 0;
  if (!out) return [x, y, z + face];
  const way = new Vector3(x / Math.max(0.05, ring[1]), (y - 0.01) / 0.13, z / Math.max(0.05, ring[2])).normalize().multiplyScalar(out);
  return [x + way.x, y + way.y, z + face + way.z];
}
const turnAt = (u: number) => u + (0.55 * Math.sin(u * Math.PI * 2)) / (Math.PI * 2);
/** The height on the skull, as a part of the way up. */
function partAt(skull: Ring[], y: number) {
  let [low, high] = [0, 1];
  for (let i = 0; i < 14; i++) { const half = (low + high) / 2; if (ringAt(skull, half)[0] < y) low = half; else high = half; }
  return low;
}
/** The point of the face in front of x and y. */
function onFace(x: number, y: number, out = 0): V3 {
  const v = partAt(SKULL, y);
  const turn = 0.5 + Math.asin(Math.min(1, Math.max(-1, x / ringAt(SKULL, v)[1]))) / (Math.PI * 2);
  const at = onHead(SKULL, turn, v);
  return [at[0], at[1], at[2] + out];
}

const jawed = (at: Vector3): [BoneName, BoneName, number] => ['head', 'jaw', smooth(MOUTH_Y + 0.004, MOUTH_Y - 0.022, at.y) * smooth(-0.01, 0.05, at.z)];

function drawHead(f: Figure, look: Look) {
  const { skin = 0xeebd98, hair = 0x4a3324, cut = 'short', eyes = 0x5a4030, smile = 0.6, tired } = look;
  const lip = mixed(skin, 0xa8352f, look.slim ? 0.62 : 0.36);
  f.part(f.head, jawed, (b) => {
    b.surface(20, 15, (u, v) => onHead(SKULL, turnAt(u), v), { color: skin, uvAt: wrapped('skin') });
    // Rosy cheeks, and shadow in the sockets and under the jaw.
    b.shade((at) => {
      const x = Math.abs(at.x);
      const front = smooth(0.03, 0.08, at.z);
      const rosy = bump(x, at.y, [0.05, -0.022, 0.024, 0.02]) * front * 0.2;
      const dark = 1 - bump(x, at.y, [EYE_X, EYE_Y - (tired ? 0.012 : 0), 0.022, 0.014]) * front * (tired ? 0.34 : 0.18) - smooth(-0.095, -0.122, at.y) * 0.3 - bump(x, at.y, [0.02, -0.03, 0.012, 0.012]) * front * 0.12;
      return new Color(dark, dark * (1 - rosy), dark * (1 - rosy * 0.9));
    });
  });
  f.part(f.head, 'head', (b) => {
    const z = onFace(0, -0.01)[2] - 0.006;
    tube(b, [[-0.037, 0, 0, 0, 0, z], [-0.035, 0.012, 0.014, 0.01, 0, z], [-0.026, 0.0165, 0.026, 0.01, 0, z], [-0.013, 0.0125, 0.023, 0.01, 0, z], [0.008, 0.0085, 0.013, 0.01, 0, z], [0.034, 0.007, 0.005, 0.005, 0, z]], 8, 6, mixed(skin, 0xc8543c, 0.1), 'skin', 0.1, 0.1, (_, v) => (v < 0.12 ? 0.72 : 1));
    for (const side of [-1, 1]) {
      b.ball(0.03, [side * 0.083, -0.002, -0.008], { sides: 6, scale: [0.35, 1, 0.62], turn: [0, side * -22, side * -8], color: mixed(skin, 0xc8543c, 0.14) });
      // The eye: white, iris, pupil and a spark of light.
      const at = onFace(side * EYE_X, EYE_Y);
      const eye: V3 = [at[0], at[1], at[2] - EYE_IN];
      eyeball(b, eye);
      const front = eye[2] + EYE_R * 0.86;
      dome(b, [eye[0] + side * 0.0012, eye[1], front - 0.0024], 0.0102, 0.0034, darker(eyes, 0.55), 10);
      dome(b, [eye[0] + side * 0.0012, eye[1], front - 0.0012], 0.0086, 0.0028, eyes, 10);
      dome(b, [eye[0] + side * 0.0012, eye[1], front + 0.0004], 0.0044, 0.0014, 0x120d0b);
      dome(b, [eye[0] + side * 0.0012 + 0.0028, eye[1] + 0.0034, front + 0.0014], 0.0019, 0.0008, 0xffffff, 5);
      lid(b, eye, -75, -30, mixed(skin, 0xa8553f, 0.12));
      // The brow.
      const brow = cut === 'ring' || look.beard ? hair : darker(hair, 0.8);
      const thick = look.slim ? 0.003 : 0.0048;
      b.surface(6, 2, (u, v) => {
        const out = side > 0 ? u : 1 - u;
        const p = onFace(side * (0.014 + 0.041 * out), 0.05 + 0.007 * Math.sin(0.5 + out * 2.7) - 0.004 * out + (v - 0.5) * 2 * thick * (1 - 0.7 * out * out));
        return [p[0], p[1], p[2] + (v > 0.1 && v < 0.9 ? 0.0035 : -0.001)];
      }, { color: brow, uvAt: wrapped('hair', 0.2, 0.1) });
    }
  });
  f.part(f.head, 'lids', (b) => {
    for (const side of [-1, 1]) { const at = onFace(side * EYE_X, EYE_Y); lid(b, [at[0], at[1], at[2] - EYE_IN], tired ? 14 : 27, 130, mixed(skin, 0xa8553f, 0.18)); }
  });
  // Lips, and the dark between them, which grows when the mouth opens.
  const curve = (x: number) => MOUTH_Y + smile * 9 * x * x;
  const half = 0.025 + smile * 0.003;
  const strip = (b: Builder, low: (t: number) => number, high: (t: number) => number, out: number, color: number, bulge = 0) => b.surface(8, 2, (u, v) => {
    const t = 2 * u - 1;
    return onFace(t * half, curve(t * half) + low(t) + (high(t) - low(t)) * v, out + bulge * Math.sin(v * Math.PI) * (1 - t * t));
  }, { color, uvAt: wrapped('plain') });
  const round = (t: number) => Math.sqrt(Math.max(0, 1 - t * t));
  const opening = (at: Vector3): [BoneName, BoneName, number] => ['head', 'mouth', at.y < curve(at.x) - 0.0004 ? round(at.x / half) : 0];
  f.part(f.head, opening, (b) => strip(b, () => -0.0014, () => 0.0012, 0.001, 0x3a1412));
  f.part(f.head, 'head', (b) => strip(b, () => 0.0002, (t) => 0.0062 * round(t) - 0.0016 * Math.exp(-((t / 0.16) ** 2)), 0.0022, lip, 0.0018));
  f.part(f.head, opening, (b) => strip(b, (t) => -0.0012 - 0.0076 * round(t), () => -0.0006, 0.0022, mixed(lip, 0xffffff, 0.06), 0.003));
  if (look.beard) drawBeard(f, look.beard);
  if (look.moustache ?? look.beard) f.part(f.head, 'head', (b) => {
    for (const side of [-1, 1]) b.surface(6, 3, (u, v) => {
      const out = side > 0 ? u : 1 - u;
      const p = onFace(side * out * 0.034, MOUTH_Y + 0.017 - out * out * 0.016 + (v - 0.5) * 0.019 * (1 - out * 0.7));
      return [p[0], p[1], p[2] + Math.sin(v * Math.PI) * 0.009 * (1 - out * 0.6) - 0.001];
    }, { color: look.moustache ?? look.beard!, uvAt: wrapped('hair', 0.2, 0.1) });
  });
  drawHair(f, hair, cut, look);
  if (look.glasses !== undefined) drawGlasses(f, look.glasses, !!look.slim);
}

/** Part of a shell round the eye, between two angles above the horizon. */
function lid(b: Builder, [x, y, z]: V3, low: number, high: number, color: number) {
  const r = EYE_R * 1.1;
  b.surface(7, 3, (u, v) => {
    const [side, up] = [(u - 0.5) * 2.9, ((low + (high - low) * v) * Math.PI) / 180];
    return [x + Math.sin(side) * r, y + Math.sin(up) * Math.cos(side) * r * 0.9, z + Math.cos(up) * Math.cos(side) * r * 0.92];
  }, { color, uvAt: wrapped('skin', 0.1, 0.1), tintAt: (_, v) => (v === 0 ? 0.25 : 1) });
}

function drawBeard(f: Figure, color: number) {
  f.part(f.head, jawed, (b) => b.surface(14, 6, (u, v) => {
    const a = (u - 0.5) * 2;
    const top = Math.abs(a) < 0.25 ? MOUTH_Y - 0.013 : MOUTH_Y - 0.013 + smooth(0.2, 0.42, Math.abs(a)) * 0.028 + smooth(0.6, 1, Math.abs(a)) * 0.05;
    const part = partAt(SKULL, top) * v;
    const [x, y, z] = onHead(SKULL, 0.5 + a * 0.24, part, 0.0145 * Math.min(1, (1 - v) * 5) * (1 + 0.15 * Math.sin(u * 40)) - 0.001);
    return [x, y - 0.02 * (1 - v) * (1 - a * a), z];
  }, { color, uvAt: wrapped('hair', 0.6, 0.4) }));
}

/** Where hair begins: a line of angle away from the front (0 to 1) and height. */
const LINES: Record<'man' | 'woman' | 'low', [number, number][]> = {
  man: [[0, 0.09], [0.15, 0.095], [0.25, 0.08], [0.33, 0.035], [0.42, -0.004], [0.55, 0.012], [0.66, -0.04], [1, -0.062]],
  woman: [[0, 0.088], [0.16, 0.086], [0.28, 0.056], [0.36, 0.0], [0.45, -0.045], [0.6, -0.06], [1, -0.075]],
  low: [[0, 0.078], [0.18, 0.073], [0.28, 0.045], [0.36, -0.03], [0.45, -0.07], [0.6, -0.085], [1, -0.09]],
};
const along = (line: [number, number][], at: number) => {
  const i = Math.max(1, line.findIndex(([a]) => a >= at));
  const [[a, y], [c, z]] = [line[i - 1], line[i]];
  return y + (z - y) * smooth(a, c, at);
};
/** Where the hair is parted. */
const PART = 0.22;
/** How thick the hair is, for the angle away from the front with its sign, and for the part of the way up from the hairline. */
const THICK: Record<Cut, (side: number, up: number) => number> = {
  short: (_, up) => 0.007 + 0.009 * up,
  parted: (side, up) => 0.008 + 0.014 * up * (1 - 0.9 * Math.exp(-(((side - PART) / 0.05) ** 2))) + 0.017 * bump(side, up, [-0.02, 0.3, 0.16, 0.35]),
  quiff: (side, up) => 0.008 + 0.014 * up + 0.036 * bump(side, up, [0, 0.35, 0.22, 0.4]),
  messy: (side, up) => 0.014 + 0.014 * up + 0.007 * Math.sin(side * 31 + up * 9) + 0.006 * Math.sin(side * 13 - up * 17),
  ring: () => 0.009,
  waves: (side, up) => 0.02 + 0.012 * up + 0.006 * Math.sin(up * 15 + Math.abs(side) * 9) + 0.014 * (1 - up) * smooth(0.25, 0.5, Math.abs(side)),
  bob: (side, up) => 0.013 + 0.012 * up + 0.014 * (1 - up) * smooth(0.25, 0.45, Math.abs(side)),
  bun: (side, up) => 0.01 + 0.007 * up + 0.002 * Math.sin(side * 40),
  round: (side) => 0.034 - 0.012 * Math.exp(-((side / 0.2) ** 2)),
  long: (side, up) => 0.011 + 0.008 * up - 0.008 * Math.exp(-((side / 0.03) ** 2)) * up,
};

function drawHair(f: Figure, color: number, cut: Cut, { hat }: Look) {
  const line = LINES[cut === 'waves' || cut === 'bun' || cut === 'round' ? 'woman' : cut === 'bob' || cut === 'long' ? 'low' : 'man'];
  const pressed = hat && hat !== 'tiara' && hat !== 'band' ? 0.55 : 1;
  // The thin crown of an old man: only a ring of hair round the back.
  const top = cut === 'ring' ? partAt(SKULL, 0.082) : 1;
  f.part(f.head, 'head', (b) => {
    const from = b.corners;
    b.surface(24, 7, (u, v) => {
      const turn = turnAt(u);
      const side = (turn - 0.5) * 2;
      const low = partAt(SKULL, cut === 'ring' ? Math.max(along(line, Math.abs(side)), side * side < 0.09 ? 0.081 : -1) : along(line, Math.abs(side)));
      const edge = Math.min(1, Math.sqrt(v * 7)) * (cut === 'ring' ? Math.min(1, (1 - v) * 4) : 1);
      return onHead(SKULL, turn, low + (top - low) * v, THICK[cut](side, v) * pressed * edge - 0.0015 * (1 - edge));
    }, { color, uvAt: wrapped('hair'), tintAt: (u, v) => (0.78 + 0.22 * Math.min(1, v * 3)) * (cut === 'parted' ? 1 - 0.55 * Math.exp(-((((turnAt(u) - 0.5) * 2 - PART) / 0.04) ** 2)) * smooth(1, 0.7, v) : 1) });
    if (cut === 'messy') for (let i = 0; i < 9; i++) {
      const turn = 0.5 + Math.sin(i * 2.4) * 0.36;
      const [x, y, z] = onHead(SKULL, turn, 0.78 + 0.16 * ((i * 0.37) % 1), 0.016);
      b.rod(0.015, 0.045, [x, y, z], { sides: 5, top: 0, turn: [z * 420 + 20, 0, -x * 620 + Math.sin(i * 5) * 30], color });
    }
    if (cut === 'bun') b.ball(0.042, [0, 0.085, -0.095], { sides: 12, scale: [1.1, 0.95, 0.85], color });
    // Hair that hangs down over the shoulders, or curls up at the neck.
    if (cut === 'long') b.surface(14, 5, (u, v) => {
      const a = (u - 0.5) * 4.1;
      const wide = 0.1 + 0.012 * (1 - v);
      return [-Math.sin(a) * -wide, -0.235 + v * 0.25, -Math.cos(a) * wide * 1.06 - 0.006];
    }, { color, uvAt: wrapped('hair') });
    if (cut === 'waves') b.surface(16, 6, (u, v) => {
      const [a, round] = [(u - 0.5) * 3.9, v * Math.PI * 2];
      const r = 0.03 * Math.sqrt(Math.sin(Math.PI * (0.04 + 0.92 * u))) * (1 + 0.1 * Math.sin(u * 44));
      const wide = 0.092 + Math.cos(round) * r;
      return [Math.sin(a) * wide, -0.062 - 0.012 * Math.cos(a) + Math.sin(round) * r, -Math.cos(a) * wide * 1.04 - 0.004];
    }, { color, uvAt: wrapped('hair') });
    // Balls and rods have no cloth of their own.
    for (let i = from; i < b.corners; i++) if (!b.uvs[i * 2] && !b.uvs[i * 2 + 1]) [b.uvs[i * 2], b.uvs[i * 2 + 1]] = wrapped('hair')(0.2 + ((i * 0.13) % 0.3), 0.5);
  });
}

function drawGlasses(f: Figure, color: number, cat: boolean) {
  f.part(f.head, 'head', (b) => {
    const front = onFace(0, 0.02)[2] + 0.0145;
    for (const side of [-1, 1]) {
      const rim = Array.from({ length: 13 }, (_, i): V3 => {
        const a = (i / 12) * Math.PI * 2;
        const [x, y] = [Math.cos(a), Math.sin(a)];
        return [side * (0.035 + x * 0.0255), 0.018 + y * 0.0205 + (cat ? Math.max(0, x * y) * 0.012 : 0), front - Math.max(0, x) * 0.008];
      });
      b.pipe(rim, 0.0019, { sides: 4, color });
      b.pipe([[side * 0.06, 0.024, front - 0.008], [side * 0.081, 0.022, 0.05], [side * 0.088, 0.016, -0.005]], 0.0018, { sides: 4, color });
    }
    b.pipe([[-0.01, 0.021, front], [0, 0.0235, front + 0.002], [0.01, 0.021, front]], 0.0018, { sides: 4, color });
  });
}

function drawHat(f: Figure, hat: NonNullable<Look['hat']>, color: number) {
  f.part(f.head, 'head', (b) => {
    const band = darker(color, 0.45);
    const wool = (rings: Ring[], up: number, tint = color) => tube(b, rings, 18, up, tint, 'weave');
    if (hat === 'fedora' || hat === 'ranger') {
      const wide = hat === 'ranger' ? 0.175 : 0.148;
      const y = 0.066;
      wool([[y, 0.09, 0.105, 0.105], [y - 0.004, wide * 0.9, wide, wide * 1.02], [y + 0.004, wide * 0.93, wide * 1.04, wide * 1.06], [y + 0.008, 0.092, 0.108, 0.108]], 4);
      wool([[y + 0.006, 0.094, 0.111, 0.113], [y + 0.028, 0.092, 0.108, 0.111]], 1, band);
      wool([[y + 0.028, 0.091, 0.107, 0.11], [y + 0.07, 0.085, 0.099, 0.104], [y + 0.1, 0.066, 0.07, 0.09], [y + 0.104, 0.05, 0.05, 0.07], [y + 0.092, 0, 0, 0, 0, -0.005]], 6);
    } else if (hat === 'cap') {
      wool([[0.055, 0.088, 0.103, 0.107], [0.075, 0.102, 0.118, 0.115], [0.098, 0.1, 0.12, 0.108], [0.122, 0.07, 0.088, 0.075], [0.134, 0, 0, 0, 0, 0.005]], 6);
      b.surface(10, 2, (u, v) => { const a = (u - 0.5) * 2.1; const r = 1 + 0.42 * Math.sin((1 - v) * 1.57); return [Math.sin(a) * 0.09 * (1 + 0.1 * (1 - v)), 0.066 - 0.012 * (1 - v) - 0.01 * a * a, 0.02 + Math.cos(a) * 0.09 * r]; }, { color: darker(color, 0.8), uvAt: wrapped('weave') });
    } else if (hat === 'tiara') {
      b.surface(10, 2, (u, v) => { const a = (u - 0.5) * 2.3; return [Math.sin(a) * 0.1, 0.104 - 0.012 * a * a * 2 + v * 0.038 * Math.cos(a * 1.1), 0.0 + Math.cos(a) * 0.085]; }, { color, uvAt: wrapped('plain') });
    } else tube(b, [[0.05, 0.096, 0.108, 0.117], [0.062, 0.099, 0.112, 0.12], [0.074, 0.096, 0.108, 0.117]], 18, 2, color);
  });
}

// --- The body ---------------------------------------------------------------------------------------------------------

const MAN: Ring[] = [[0.92, 0.166, 0.112, 0.108], [1, 0.158, 0.106, 0.1], [1.08, 0.154, 0.105, 0.097], [1.18, 0.166, 0.114, 0.104], [1.29, 0.18, 0.12, 0.112], [1.365, 0.184, 0.11, 0.11], [1.42, 0.158, 0.082, 0.09], [1.456, 0.092, 0.064, 0.075], [1.474, 0.056, 0.054, 0.058]];
const WOMAN: Ring[] = [[0.92, 0.158, 0.108, 0.112], [1, 0.138, 0.096, 0.094], [1.07, 0.121, 0.089, 0.082], [1.17, 0.134, 0.106, 0.088], [1.26, 0.15, 0.128, 0.096], [1.35, 0.158, 0.106, 0.098], [1.412, 0.136, 0.076, 0.082], [1.452, 0.078, 0.056, 0.066], [1.474, 0.05, 0.05, 0.053]];

const breathing = (at: Vector3): [BoneName, BoneName, number] => ['trunk', 'chest', smooth(1.08, 1.2, at.y) * smooth(1.46, 1.38, at.y)];
/** Follows the legs a little, so that a skirt swings. */
const swinging = (at: Vector3): [BoneName, BoneName, number] => ['trunk', at.x > 0 ? 'thighL' : 'thighR', smooth(0.92, 0.5, at.y) * smooth(0, 0.12, Math.abs(at.x)) * 0.75];

function drawBody(f: Figure, look: Look, top: number) {
  const { slim, skin = 0xeebd98, cloth = 'plain', legs = 0x4a4f57, shoes = 0x3a2a20, under, collar } = look;
  const jacket = under !== undefined && look.skirt === undefined;
  const torso = [...(slim ? WOMAN : MAN)];
  // A jacket hangs over the trousers. What goes with a skirt ends inside it.
  if (jacket) torso.splice(0, 2, [0.835, 0.178, 0.126, 0.126], [0.93, 0.176, 0.122, 0.121], [1.0, slim ? 0.148 : 0.166, 0.11, 0.105]);
  else if (look.skirt !== undefined) torso.splice(0, 2, [1.03, 0.116, 0.084, 0.077]);
  const w = slim ? 0.86 : 1;
  const armpit = (at: Vector3) => 1 - 0.2 * smooth(0.11, 0.15, Math.abs(at.x)) * smooth(1.38, 1.3, at.y) * smooth(0.9, 1.05, at.y);
  /** The point of the clothes in front of x and y. */
  const onChest = (x: number, y: number, out: number): V3 => {
    let v = 0;
    for (let i = 0; i < torso.length - 1; i++) if (y >= torso[i][0]) v = (i + Math.min(1, (y - torso[i][0]) / (torso[i + 1][0] - torso[i][0]))) / (torso.length - 1);
    const [, wide, front] = ringAt(torso, v);
    return [x, y, front * Math.sqrt(Math.max(0.05, 1 - (x / wide) ** 2)) + out];
  };
  /** A piece of cloth on the front, `half` metres to both sides. */
  const panel = (b: Builder, low: number, high: number, half: (v: number) => number, out: number, color: number, up = 8, how: Cloth = 'plain') =>
    b.surface(4, up, (u, v) => onChest((2 * u - 1) * half(v), low + (high - low) * v, u === 0 || u === 1 ? out * 0.3 : out), { color, uvAt: wrapped(how, 0.4, 1) });

  // Neck.
  f.part(f.body, (at) => ['trunk', 'head', smooth(1.46, 1.54, at.y)], (b) => {
    tube(b, [[1.42, 0.07 * w, 0.062, 0.07], [1.47, 0.056 * w, 0.055, 0.058], [1.53, 0.052 * w, 0.05, 0.056, 0, -0.004], [1.575, 0.054 * w, 0.05, 0.056, 0, -0.006]], 12, 4, skin, 'skin', 0.3, 0.2, (_, v) => 1 - 0.38 * smooth(0.35, 0.8, v));
  });
  f.part(f.body, breathing, (b) => {
    const from = b.corners;
    tube(b, torso, 18, 10, top, cloth);
    b.shade(armpit, from);
    const open = look.open ?? 0;
    if (under !== undefined) {
      panel(b, open, 1.455, (v) => 0.004 + 0.05 * w * smooth(0, 1, v), 0.004, under, 7, 'weave');
      // The turned back edges of a jacket or a cardigan.
      const edge = cloth === 'knit' ? darker(top, 0.9) : darker(top, 1.08);
      for (const side of [-1, 1]) b.surface(2, 9, (u, v) => {
        const x = 0.004 + 0.05 * w * smooth(0, 1, v) + ((side > 0 ? u : 1 - u) - 0.15) * (cloth === 'knit' ? 0.013 : 0.012 + 0.03 * smooth(0.1, 0.7, v) * smooth(1, 0.75, v));
        return onChest(side * x, open + (1.452 - open) * v, u === 0.5 ? 0.009 : 0.005);
      }, { color: edge, uvAt: wrapped(cloth, 0.3) });
    }
    if (look.buttons !== undefined) {
      const highest = under === undefined ? 1.4 : open - 0.02;
      for (let y = highest; y > 0.98; y -= 0.075) dome(b, onChest(0, y, 0.001), 0.0065, 0.004, look.buttons, 6);
    }
    if (look.tie !== undefined) panel(b, 1.1, 1.445, (v) => 0.028 - 0.017 * v, 0.011, look.tie, 4);
    if (look.tie !== undefined || look.bowTie !== undefined) dome(b, onChest(0, 1.45, 0.006), 0.012, 0.012, (look.tie ?? look.bowTie)!, 6);
    if (look.bowTie !== undefined) for (const side of [-1, 1]) b.surface(3, 2, (u, v) => {
      const out = side > 0 ? u : 1 - u;
      return [side * out * 0.045, 1.45 + (v - 0.5) * (0.014 + 0.022 * out), onChest(0, 1.45, 0)[2] + 0.012 + 0.006 * Math.sin(v * Math.PI)];
    }, { color: look.bowTie, uvAt: wrapped('plain') });
    if (look.braces !== undefined) for (const side of [-1, 1]) b.surface(1, 8, (u, v) => onChest(side * 0.075 + (u - 0.5) * 0.026, 0.95 + 0.47 * v, 0.004), { color: look.braces, uvAt: wrapped('weave', 0.1) });
    if (look.badge) for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; dome(b, [0.085 + Math.sin(a) * 0.012, 1.31 + Math.cos(a) * 0.012, onChest(0.085, 1.31, 0.002)[2]], 0.011, 0.005, 0xe2b84a, 4); }
    if (look.pearls) for (let i = 0; i < 13; i++) { const a = (i / 12 - 0.5) * 2.6; dome(b, [Math.sin(a) * 0.066, 1.437 + 0.024 * (1 - Math.cos(a)), 0.01 + Math.cos(a) * 0.072], 0.0068, 0.009, 0xfaf4e6, 6); }
    if (look.garlic) for (let i = 0; i < 7; i++) { const a = (i / 6 - 0.5) * 2.5; const x = Math.sin(a) * 0.1; const y = 1.4 - 0.13 * Math.cos(a) ** 2; b.ball(0.019, onChest(x, y, 0.014), { sides: 5, scale: [1, 1.15, 1], color: i % 2 ? 0xf0e8d6 : 0xe2d3c6 }); }
    // Collar with two points.
    if (collar !== undefined) b.surface(18, 2, (u, v) => {
      const front = Math.abs(u - 0.5) * 2;
      const [x, , z] = onRing([0, 0.071 * w - 0.012 * v, 0.066 - 0.006 * v, 0.074 - 0.008 * v, 0, 0], u);
      const point = Math.exp(-(((front - 0.13) / 0.075) ** 2));
      return [x * (1 + 0.12 * point * (1 - v)), 1.448 - 0.034 * point * (1 - v) + 0.04 * v - 0.012 * (1 - front) * v, z + 0.022 * point * (1 - v) + 0.004];
    }, { color: collar, uvAt: wrapped('weave') });
  });

  // From the waist down.
  if (look.skirt !== undefined) {
    f.part(f.body, swinging, (b) => tube(b, [[0.47, 0.232, 0.205, 0.205], [0.62, 0.212, 0.18, 0.182], [0.8, 0.185, 0.148, 0.15], [0.93, 0.163, 0.116, 0.12], [1.03, 0.132, 0.1, 0.094], [1.065, 0.127, 0.095, 0.088]], 22, 6, look.skirt!, 'weave', 1, 1, (u, v) => 1 - 0.13 * (1 - v) * (Math.round(u * 22) % 2)));
  } else {
    f.part(f.body, 'trunk', (b) => {
      tube(b, [[0.815, 0], [0.82, 0.075 * w, 0.075, 0.085], [0.87, 0.157 * w, 0.105, 0.112], [0.93, 0.163, 0.109, 0.112], [0.965, 0.158, 0.107, 0.104]], 16, 4, legs, 'weave', 1, 0.3);
      if (!jacket) {
        tube(b, [[0.945, 0.166, 0.113, 0.11], [0.965, 0.17, 0.117, 0.114], [0.985, 0.164, 0.112, 0.108]], 16, 2, look.belt ?? 0x3a2a1e);
        b.box([0.036, 0.03, 0.008], [0, 0.966, 0.116], { color: 0xc9a25a });
      }
    });
  }
  if (look.coat) f.part(f.body, swinging, (b) => b.surface(18, 5, (u, v) => {
    const at = onRing(ringAt([[0.52, 0.195, 0.15, 0.16], [0.75, 0.18, 0.13, 0.138], [0.96, 0.162, 0.113, 0.118]], v), 0.5 + (u - 0.5) * 0.9 + 0.5);
    return at;
  }, { color: top, uvAt: wrapped('weave') }));
  if (look.apron !== undefined) f.part(f.body, (at) => (at.y > 1.05 ? ['trunk', 'chest', 1] : swinging(at)), (b) => {
    const low = slim ? 0.56 : 0.6;
    const high = slim ? 1.05 : 1.3;
    b.surface(8, 9, (u, v) => {
      const [x, y] = [(2 * u - 1) * (0.135 - 0.045 * smooth(0.98, 1.2, low + (high - low) * v)), low + (high - low) * v];
      const skirt = 0.128 + (look.skirt === undefined ? 0 : (1 - v) * 0.09);
      return [x, y, y < 0.98 ? Math.max(onChest(x, 0.98, 0)[2], skirt * Math.sqrt(1 - (x / 0.24) ** 2)) + 0.01 : onChest(x, y, 0.01)[2]];
    }, { color: look.apron, uvAt: wrapped('weave') });
    tube(b, [slim ? [1.03, 0.136, 0.104, 0.098] : [1.0, 0.163, 0.119, 0.107], slim ? [1.07, 0.131, 0.099, 0.092] : [1.035, 0.161, 0.119, 0.105]], 16, 1, look.apron!);
  });
  for (const side of [-1, 1]) {
    const [thigh, shin, arm, fore] = side > 0 ? ['thighL', 'shinL', 'armL', 'foreL'] as const : ['thighR', 'shinR', 'armR', 'foreR'] as const;
    const x = 0.085 * w * side;
    f.part(f.body, (at) => [thigh, shin, smooth(KNEE + 0.06, KNEE - 0.06, at.y)], (b) => {
      const bare = look.skirt !== undefined;
      const from = b.corners;
      if (bare) tube(b, [[0.07, 0.03, 0.03, 0.034, x], [0.14, 0.031, 0.031, 0.036, x], [0.31, 0.045, 0.042, 0.054, x], [0.46, 0.046, 0.048, 0.046, x], [0.7, 0.066, 0.068, 0.068, x], [0.86, 0.074, 0.08, 0.08, x]], 10, 9, mixed(skin, 0xd8a07c, 0.35), 'skin');
      else {
        const hem = look.flared ? 0.1 : 0.058;
        tube(b, [[0.045, hem, hem * 1.55, hem * 1.12, x], [0.1, hem, hem * 1.2, hem * 1.05, x], [0.3, look.flared ? 0.068 : 0.06, 0.064, 0.066, x], [0.48, 0.063 * w, 0.07, 0.064, x], [0.68, 0.077 * w, 0.085, 0.08, x], [0.82, 0.086 * w, 0.102, 0.1, x], [0.9, 0.07 * w, 0.09, 0.09, x]], 10, 8, legs, 'weave', 0.4);
      }
      b.shade((at) => 1 - 0.28 * smooth(0.03, -0.05, (at.x - x) * side) * smooth(0.3, 0.75, at.y), from);
    });
    f.part(f.body, shin, (b) => {
      const s = slim ? 0.86 : 1;
      const z = 0.012;
      tube(b, [[0, 0.049 * s, 0.166 * s, 0.075, x, z], [0.018, 0.05 * s, 0.168 * s, 0.076, x, z]], 12, 1, darker(shoes, 0.45));
      const instep: Ring[] = look.skirt !== undefined
        ? [[0.016, 0.046 * s, 0.163 * s, 0.071, x, z], [0.04, 0.045 * s, 0.15 * s, 0.069, x, z], [0.056, 0.038 * s, 0.09 * s, 0.062, x, z], [0.058, 0.03 * s, 0.06, 0.05, x, z]]
        : [[0.016, 0.047 * s, 0.163 * s, 0.071, x, z], [0.042, 0.049 * s, 0.158 * s, 0.072, x, z], [0.064, 0.044 * s, 0.1 * s, 0.066, x, z], [0.1, 0.04 * s, 0.05, 0.05, x, 0]];
      tube(b, instep, 12, 4, shoes, 'weave', 0.3, 0.2);
      if (look.skirt !== undefined) b.ball(0.03, [x, 0.05, 0.05], { sides: 6, scale: [1, 0.5, 1.9], color: mixed(skin, 0xd8a07c, 0.35) });
    });
    // Arms.
    const elbow = (at: Vector3): [BoneName, BoneName, number] => [arm, fore, smooth(ELBOW + 0.05, ELBOW - 0.05, at.y)];
    const t = slim ? 0.8 : 1;
    const armRings: Ring[] = [
      [0.868, 0.029 * t, 0.034 * t, 0.034 * t, 0.249], [0.9, 0.034 * t, 0.038 * t, 0.038 * t, 0.247], [1.0, 0.041 * t, 0.044 * t, 0.044 * t, 0.239], [1.125, 0.046 * t, 0.048 * t, 0.049 * t, 0.227],
      [1.24, 0.051 * t, 0.055 * t, 0.056 * t, 0.21], [1.33, 0.054 * t, 0.062 * t, 0.064 * t, 0.19], [1.38, 0.05 * t, 0.058 * t, 0.062 * t, 0.17], [1.408, 0.036 * t, 0.042 * t, 0.048 * t, 0.15], [1.42, 0, 0, 0, 0.13],
    ].map(([y, r, front, back, out]) => [y, r, front, back, (out * w + (slim ? 0.012 * smooth(1.35, 0.9, y) : 0)) * side]);
    f.part(f.body, elbow, (b) => {
      const from = b.corners;
      const bare = armRings.slice(0, 5).map((r): Ring => [r[0], r[1] * 0.84, r[2]! * 0.84, r[3]! * 0.84, r[4]]);
      if (look.shortSleeves) {
        tube(b, bare, 9, 5, skin, 'skin', 0.35);
        const [y, r, front, back, out] = armRings[4];
        tube(b, [[y - 0.03, r * 0.95, front! * 0.95, back! * 0.95, out], [y - 0.032, r * 1.12, front! * 1.1, back! * 1.1, out], [y - 0.008, r * 1.12, front! * 1.1, back! * 1.1, out], ...armRings.slice(5)], 10, 6, top, cloth, 0.35, 0.4);
      } else {
        tube(b, armRings, 10, 10, top, cloth, 0.35);
        const cuff = under !== undefined && cloth !== 'plaid' && !look.coat ? collar ?? under : darker(top, 0.85);
        const [y, r, front, back, out] = armRings[0];
        tube(b, [[y - 0.012, r * 1.1, front! * 1.08, back! * 1.08, out], [y + 0.012, r * 1.12, front! * 1.1, back! * 1.1, out]], 10, 1, cuff);
      }
      b.shade((at) => 1 - 0.22 * smooth(0, 0.05, armRings[3][4]! * side - at.x * side) * smooth(1.4, 1.3, at.y), from);
    });
    drawHand(f, side, armRings[0][4]!, skin, t, side < 0 && !!look.handless, fore);
  }
}

/** The palm looks at the thigh, the thumb to the front. */
function drawHand(f: Figure, side: number, x: number, skin: number, size: number, off: boolean, fore: BoneName) {
  const s = 0.55 + 0.45 * size;
  if (off) return f.part(f.body, fore, (b) => { b.rod(0.019, 0.05, [x, 0.86, 0], { sides: 10, color: 0xaebac4 }); b.rod(0.009, 0.075, [x, 0.845, 0], { sides: 8, color: 0xdfe8ee }); });
  const palm = mixed(skin, 0xc8543c, 0.08);
  f.part(f.body, fore, (b) => {
    tube(b, [[0.782, 0.0115 * s, 0.037 * s, 0.034 * s, x, 0.004], [0.8, 0.0145 * s, 0.04 * s, 0.036 * s, x, 0.004], [0.835, 0.0165 * s, 0.037 * s, 0.033 * s, x], [0.885, 0.0195 * s, 0.026 * s, 0.026 * s, x]], 8, 3, skin, 'skin', 0.2, 0.2);
    tube(b, [[0.768, 0, 0, 0, x - side * 0.02, 0.052 * s], [0.773, 0.0075 * s, 0.0085 * s, 0.0085 * s, x - side * 0.019, 0.051 * s], [0.798, 0.0095 * s, 0.0105 * s, 0.0105 * s, x - side * 0.012, 0.042 * s], [0.832, 0.0115 * s, 0.013 * s, 0.013 * s, x - side * 0.004, 0.025 * s]], 5, 4, palm, 'skin', 0.1, 0.1);
  });
  f.part(f.body, side < 0 ? (at) => ['fingers', 'tips', smooth(0.768, 0.742, at.y)] : fore, (b) => {
    for (let i = 0; i < 4; i++) {
      const [z, long] = [(-0.0255 + i * 0.0195) * s + 0.004, [0.058, 0.07, 0.074, 0.066][i]];
      const [low, r] = [0.79 - long * s, (i ? 0.0096 : 0.0085) * s];
      tube(b, [[low, 0, 0, 0, x - side * 0.021, z + 0.004], [low + 0.004, r * 0.8, r * 0.8, r * 0.8, x - side * 0.02, z + 0.004], [low + long * 0.5, r, r, r, x - side * 0.007, z + 0.002], [0.797, r * 1.08, r * 1.08, r * 1.08, x, z]], 5, 3, i % 2 ? skin : darker(skin, 0.94), 'skin', 0.05, 0.1);
    }
  });
}

/** One of the old beings: a scaly head with a snout and a crest, a robe, and hands like everybody's. */
function drawReptile(f: Figure, { skin = 0x5f8a5c }: Look, robe: number) {
  f.part(f.head, (at) => ['head', 'jaw', smooth(-0.045, -0.065, at.y) * smooth(0, 0.06, at.z)], (b) => {
    b.surface(22, 13, (u, v) => onHead(SNOUT, turnAt(u), v), { color: skin, uvAt: wrapped('scales'), tintAt: (_, v) => 1.15 - 0.5 * smooth(0.42, 0.2, v) * smooth(0.12, 0.2, v) });
  });
  f.part(f.head, 'head', (b) => {
    for (const side of [-1, 1]) {
      b.ball(0.021, [side * 0.056, 0.042, 0.052], { sides: 10, color: 0xe8c64a });
      b.ball(0.012, [side * 0.063, 0.043, 0.0635], { sides: 7, scale: [0.35, 1, 0.75], turn: [0, side * 35, 0], color: 0x15110c });
      b.ball(0.0045, [side * 0.016, -0.012, 0.121], { sides: 5, color: 0x1f2a1c });
    }
    for (let i = 0; i < 5; i++) b.rod(0.018, 0.07 - i * 0.006, [0, 0.118 - i * i * 0.007, 0.0 - i * 0.032], { sides: 5, top: 0, scale: [0.5, 1, 1.2], turn: [-18 - i * 17, 0, 0], color: 0xa8763a });
    // A line for the mouth, all the way round the snout.
    b.surface(16, 1, (u, v) => { const [x, y, z] = onHead(SNOUT, 0.5 + (u - 0.5) * 0.62, partAt(SNOUT, -0.05 + v * 0.004 + 0.01 * (2 * u - 1) ** 2), 0.0015); return [x, y, z]; }, { color: 0x2a3322, uvAt: wrapped('plain') });
  });
  f.part(f.head, 'lids', (b) => {
    for (const side of [-1, 1]) b.surface(8, 3, (u, v) => {
      const [a, up] = [(u - 0.5) * 3, ((38 + v * 90) * Math.PI) / 180];
      return [side * 0.056 + Math.sin(a) * 0.0232, 0.042 + Math.sin(up) * Math.cos(a) * 0.0232, 0.052 + Math.cos(up) * Math.cos(a) * 0.0232];
    }, { color: darker(skin, 0.85), uvAt: wrapped('scales', 0.1, 0.1) });
  });
  f.part(f.body, (at) => ['trunk', 'head', smooth(1.44, 1.53, at.y)], (b) => tube(b, [[1.4, 0.085], [1.47, 0.062], [1.58, 0.058]], 12, 4, skin, 'scales', 0.6, 0.3, (_, v) => 1 - 0.3 * v));
  f.part(f.body, (at) => (at.y > 1 ? breathing(at) : swinging(at)), (b) => {
    const trim = 0xc9a25a;
    tube(b, [[0.01, 0.2, 0.19, 0.2], [0.3, 0.182, 0.165, 0.175], [0.7, 0.17, 0.135, 0.14], [1.0, 0.162, 0.115, 0.115], [1.2, 0.175, 0.118, 0.114], [1.35, 0.185, 0.112, 0.112], [1.43, 0.14, 0.088, 0.094], [1.475, 0.08, 0.07, 0.078]], 24, 14, robe, 'weave', 1, 1, (u, v) => 1 - 0.2 * (1 - v) * (Math.round(u * 24) % 2));
    tube(b, [[1.45, 0.112, 0.092, 0.1], [1.47, 0.1, 0.086, 0.094], [1.5, 0.086, 0.078, 0.092]], 18, 2, trim);
    b.surface(2, 12, (u, v) => { const y = 0.03 + v * 1.4; const front = ringAt([[0, 0, 0.196], [0.3, 0, 0.17], [0.7, 0, 0.14], [1, 0, 0.12], [1.2, 0, 0.124], [1.43, 0, 0.096]], v); return [(u - 0.5) * 0.05, y, front[2] + 0.003]; }, { color: trim, uvAt: wrapped('weave', 0.2) });
  });
  for (const side of [-1, 1]) {
    const [arm, fore] = side > 0 ? ['armL', 'foreL'] as const : ['armR', 'foreR'] as const;
    f.part(f.body, (at) => [arm, fore, smooth(ELBOW + 0.05, ELBOW - 0.05, at.y)], (b) => tube(b, [[0.86, 0.056, 0.085, 0.08, 0.247 * side], [0.88, 0.058, 0.086, 0.08, 0.247 * side], [1.12, 0.055, 0.062, 0.062, 0.227 * side], [1.32, 0.06, 0.066, 0.066, 0.196 * side], [1.4, 0.052, 0.058, 0.058, 0.174 * side], [1.44, 0, 0, 0, 0.15 * side]], 12, 9, robe, 'weave', 0.4));
    drawHand(f, side, 0.249 * side, skin, 1, false, fore);
    f.part(f.body, side > 0 ? 'shinL' : 'shinR', (b) => tube(b, [[0, 0.05, 0.17, 0.05, 0.085 * side], [0.03, 0.05, 0.165, 0.05, 0.085 * side], [0.07, 0.03, 0.06, 0.04, 0.085 * side]], 10, 3, skin, 'scales', 0.3, 0.2));
  }
}

// --- Putting it together ----------------------------------------------------------------------------------------------

const drawn = new Map<Who, BufferGeometry>();
function geometryOf(who: Who, look: Look): BufferGeometry {
  let geometry = drawn.get(who);
  if (geometry) return geometry;
  const figure = new Figure();
  const { color, height } = cast[who];
  const top = look.top ?? new Color(color).getHex();
  if (look.kind === 'reptile') drawReptile(figure, look, top);
  else {
    drawHead(figure, look);
    if (look.hat) drawHat(figure, look.hat, look.hatColor ?? top);
    drawBody(figure, look, top);
  }
  geometry = figure.build(height / TALL, headSize(look));
  drawn.set(who, geometry);
  return geometry;
}

/** What somebody is doing now. */
export interface Doing {
  /** Metres a second. */
  walking: number;
  speaking: boolean;
  /** Switched off: nothing moves by itself. */
  dormant: boolean;
}

/** The drawing of a person: one mesh on a skeleton, which breathes, blinks, talks, walks and holds things. */
export class PersonLook {
  readonly mesh: SkinnedMesh;
  private bones = {} as Bones;
  private at = {} as Record<BoneName, Vector3>;
  private look: Look;
  private pose: Pose;
  private size: number;
  /** Everybody has a rhythm of their own. */
  private own: number;
  private stride = 0;
  private step = 0;
  private open = 0;

  /** `head` is where voices come from. It becomes one of the bones. */
  constructor(who: Who, private head: Bone, parent: Object3D, pose?: Pose) {
    this.look = LOOKS[who] ?? {};
    this.pose = pose ?? this.look.pose ?? 'rest';
    this.size = cast[who].height / TALL;
    this.own = this.look.inStep ? 0 : [...who].reduce((sum, letter) => sum * 7 + letter.charCodeAt(0), 0) % 97;
    const material: MeshLambertMaterial = litPaint(clothSheet());
    material.side = DoubleSide;
    this.mesh = new SkinnedMesh(geometryOf(who, this.look), material);
    const places = joints(this.look);
    const absolute = (name: BoneName): Vector3 => ON_HEAD.includes(name) ? new Vector3(...places[name][0]).multiplyScalar(headSize(this.look)).add(absolute('head')) : new Vector3(...places[name][0]).multiplyScalar(this.size);
    for (const name of BONES) {
      const bone = this.bones[name] = name === 'head' ? head : new Bone();
      const above = places[name][1];
      bone.position.copy(absolute(name));
      if (above) bone.position.sub(absolute(above));
      this.at[name] = bone.position.clone();
      (above ? this.bones[above] : parent).add(bone);
    }
    parent.add(this.mesh);
    const skeleton = new Skeleton(BONES.map((name) => this.bones[name]), BONES.map((name) => new Matrix4().setPosition(absolute(name).negate())));
    this.mesh.bind(skeleton, new Matrix4());
    // The simple shapes round it are pointed at instead.
    this.mesh.raycast = () => {};
    this.mesh.boundingSphere = new Sphere(new Vector3(0, cast[who].height / 2, 0), cast[who].height * 0.7);
    material.addEventListener('dispose', () => skeleton.dispose());
    this.update(0, 0, { walking: 0, speaking: false, dormant: false });
  }

  /** Hold the paddle by its handle and shaft. Targets are in the seated rider's space. */
  paddle(top: Vector3, shaft: Vector3, side: number, lean: number) {
    const { bones, at, size } = this;
    bones.thighL.rotation.set(-1.45,0,.12);
    bones.thighR.rotation.set(-1.45,0,-.12);
    bones.shinL.rotation.x = bones.shinR.rotation.x = 1.40;
    bones.trunk.rotation.set(.05+lean*.11,side*lean*.21,-side*.04);
    bones.fingers.rotation.z = .95;
    bones.tips.rotation.z = 1.15;

    for (const hand of [1,-1]) {
      const name = hand > 0 ? 'L' : 'R';
      const arm = bones[`arm${name}`], fore = bones[`fore${name}`];
      const upper = at[`fore${name}`];
      const palm = new Vector3(hand*.25*size,.81*size,.012).sub(at.trunk).sub(at[`arm${name}`]).sub(upper);
      const target = (hand === side ? shaft : top).clone().sub(at.trunk);
      target.applyQuaternion(bones.trunk.quaternion.clone().invert()).sub(arm.position);

      const a = upper.length(), b = palm.length();
      const distance = MathUtils.clamp(target.length(),Math.abs(a-b)+.001,a+b-.001);
      const along = target.normalize();
      const bend = new Vector3(hand,.26,-.15);
      bend.addScaledVector(along,-along.dot(bend)).normalize();
      const reach = (distance*distance+a*a-b*b)/(2*distance);
      const elbow = along.clone().multiplyScalar(reach).addScaledVector(bend,Math.sqrt(a*a-reach*reach));
      arm.quaternion.setFromUnitVectors(upper.clone().normalize(),elbow.clone().normalize());
      const pull = along.multiplyScalar(distance).sub(elbow).normalize().applyQuaternion(arm.quaternion.clone().invert());
      fore.quaternion.setFromUnitVectors(palm.normalize(),pull);
    }
  }

  update(dt: number, time: number, { walking, speaking, dormant }: Doing) {
    const { bones, at, own, look, size } = this;
    const soft = Math.min(1, dt * 8);
    this.stride += ((walking ? 1 : 0) - this.stride) * soft;
    this.step += (dt * walking * Math.PI * 2) / (1.35 * size);
    const alive = dormant ? 0 : 1;
    const breath = Math.sin(time * 1.5 + own) * alive;
    const idle = (1 - this.stride) * alive;

    // Weight goes from one leg to the other while the feet stay where they are.
    const shift = Math.sin(time * 0.42 + own) * 0.014 * idle;
    bones.trunk.position.x = at.trunk.x + shift;
    bones.trunk.rotation.set((look.stoop ?? 0) + breath * 0.006 + 0.03 * this.stride, Math.sin(this.step) * 0.07 * this.stride, -shift * 1.6);
    bones.chest.scale.set(1 + breath * 0.008, 1, 1 + breath * 0.02);
    this.head.rotation.z = shift * 1.6 + Math.sin(time * 0.31 + own * 2) * 0.02 * idle;
    this.head.rotation.y = Math.sin(time * 0.23 + own) * 0.05 * idle;

    for (const [side, thigh, shin, arm, fore] of [[1, bones.thighL, bones.shinL, bones.armL, bones.foreL], [-1, bones.thighR, bones.shinR, bones.armR, bones.foreR]] as const) {
      const name = side > 0 ? 'L' : 'R';
      const swing = Math.sin(this.step) * side * this.stride;
      thigh.position.x = at[`thigh${name}`].x + shift;
      thigh.rotation.set(-swing * 0.42 - 0.04 * this.stride, 0, -shift / (HIP * size));
      // The knee bends while the leg comes forward.
      shin.rotation.x = Math.max(0, Math.cos(this.step) * side) * 0.75 * this.stride + 0.03 * this.stride;
      arm.position.y = at[`arm${name}`].y + breath * 0.003;
      arm.rotation.set(swing * 0.42 - 0.02 - (look.stoop ?? 0), 0, side * (0.02 + breath * 0.004));
      fore.rotation.set(-0.16 - 0.25 * this.stride - Math.max(0, -swing) * 0.2, 0, 0);
    }
    bones.fingers.rotation.z = bones.tips.rotation.z = 0;
    if (this.pose === 'hold') {
      // The hand is as high as the stick of whoever holds one: about at the elbow.
      const long = 0.33 * size;
      const elbow = ELBOW * size;
      bones.armR.rotation.set(0.05, 0, -0.03);
      bones.foreR.rotation.set(-Math.acos(MathUtils.clamp((elbow - HOLD_AT) / long, -0.3, 0.95)) - 0.05 + breath * 0.008, 0, 0.12);
      bones.fingers.rotation.z = 1.2;
      bones.tips.rotation.z = 1.5;
    }
    if (this.pose === 'wave') {
      bones.armL.rotation.set(-0.25, 0, 2.2);
      bones.foreL.rotation.set(-0.2, 0, 0.45 + 0.45 * Math.sin(time * 5) * alive);
    }

    const mouth = speaking ? Math.max(0, 0.45 + 0.5 * Math.sin(time * 13.7) + 0.35 * Math.sin(time * 7.9 + 1)) : 0;
    this.open += (Math.min(1, mouth) - this.open) * Math.min(1, dt * 22);
    bones.jaw.rotation.x = this.open * 0.1;
    bones.mouth.position.set(at.mouth.x, at.mouth.y - 0.012 * this.open, at.mouth.z - 0.003 * this.open);
    bones.lids.rotation.x = alive * blink(time, own) * LID;
  }
}
/** Metres above the ground at which a stick is held. */
const HOLD_AT = 1.05;
/** Radians that the lids turn. */
const LID = 1;

/** 0 is open and 1 is shut. Once every few seconds, by the clock alone, so that some can do it in exact step. */
function blink(time: number, own: number): number {
  const every = 3.7;
  const at = time + own * 1.31;
  const n = Math.floor(at / every);
  const start = (Math.abs(Math.sin(n * 91.7 + own)) * 0.8) * every;
  const since = at - n * every - start;
  return since > 0 && since < 0.2 ? Math.sin((since / 0.2) * Math.PI) ** 0.6 : 0;
}
