import { Group, Mesh, MeshBasicMaterial } from 'three';
import { Builder } from '../engine/build';

const ICE = 0xd3f4ff;
/** The strokes of a figure, from its middle, in figure heights: left, top, wide, high. */
const [W, H, T] = [0.54, 1, 0.13];
const STROKES = { a: [0, H / 2 - T / 2, W, T], b: [W / 2 - T / 2, H / 4, T, H / 2], c: [W / 2 - T / 2, -H / 4, T, H / 2], d: [0, T / 2 - H / 2, W, T], e: [T / 2 - W / 2, -H / 4, T, H / 2], f: [T / 2 - W / 2, H / 4, T, H / 2], g: [0, 0, W, T] };
const FIGURES = ['abcdef', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgedc', 'abc', 'abcdefg', 'abcdfg'];
const NAMES = Object.keys(STROKES) as (keyof typeof STROKES)[];

/** One stroke of a figure, `high` metres high, with its middle at x and y. */
function stroke(b: Builder, name: keyof typeof STROKES, x: number, y: number, z: number, high: number, color: number) {
  const [dx, dy, w, h] = STROKES[name].map((n) => n * high);
  b.surface(1, 1, (u, v) => [x + dx + (u - 0.5) * w, y + dy + (v - 0.5) * h, z], { color });
}

/** A number of figures that never change, for a dial. */
export function figures(b: Builder, text: string, x: number, y: number, z: number, high: number, color: number) {
  [...text].forEach((figure, i) => {
    for (const name of FIGURES[+figure]) stroke(b, name as keyof typeof STROKES, x + (i - (text.length - 1) / 2) * high * 0.74, y, z, high, color);
  });
}

/** Miles an hour from one end of the dial to the other, which is three quarters of a circle. */
export const DIAL = 80;
export const dialAngle = (mph: number) => ((-135 + (270 * mph) / DIAL) * Math.PI) / 180;
export const DIAL_AT = [-0.526, 0.09, 0.024] as const;
const NUMBER_AT = [-0.314, 0.093, 0.0245] as const;

/** The needle and the number behind the steering wheel, in the frame of the dashboard. They stand at 0 until `show`. */
export class Speedometer extends Group {
  private needle: Mesh;
  private number: Mesh;
  private shown = NaN;

  constructor() {
    super();
    const paint = new MeshBasicMaterial({ vertexColors: true, fog: false });
    this.needle = new Mesh(new Builder().surface(1, 2, (u, v) => [(u - 0.5) * 0.0042 * (1 - 0.6 * v), -0.008 + 0.042 * v, 0.001], { color: 0xff6a3c }).build(), paint);
    this.needle.position.set(...DIAL_AT);
    // Every stroke of both figures. `show` picks the lit ones.
    const all = new Builder();
    for (const column of [-0.5, 0.5]) for (const name of NAMES) stroke(all, name, column * 0.0225, 0, 0, 0.029, ICE);
    this.number = new Mesh(all.build(), paint);
    this.number.position.set(...NUMBER_AT);
    this.add(this.needle, this.number);
    this.show(0);
  }

  /** `speed` in metres a second. Parked it shows a P. */
  show(speed: number, parked = false) {
    const mph = Math.min(DIAL, speed * 2.23694);
    this.needle.rotation.z = -dialAngle(mph);
    const whole = parked ? -1 : Math.round(mph);
    if (whole === this.shown) return;
    this.shown = whole;
    const lit: number[] = [];
    const strokes = parked ? [null, 'abefg'] : [whole < 10 ? null : FIGURES[Math.floor(whole / 10)], FIGURES[whole % 10]];
    strokes.forEach((figure, column) => {
      for (const name of figure ?? '') {
        const first = (column * NAMES.length + NAMES.indexOf(name as keyof typeof STROKES)) * 4;
        lit.push(first, first + 1, first + 3, first, first + 3, first + 2);
      }
    });
    // A single figure stands in the middle.
    this.number.position.x = NUMBER_AT[0] - (whole < 10 ? 0.01125 : 0);
    this.number.geometry.setIndex(lit);
  }
}
