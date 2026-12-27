import RAPIER from '@dimforge/rapier3d-compat';
import { Mesh, Object3D, Quaternion, Vector3 } from 'three';
import places from '../../art/guestBook.json';
import sheet from '../../art/guestBook.webp?url';
import type { Area, V3 } from '../../engine/area';
import { loadPictures } from '../../engine/art';
import { Builder, type Uv } from '../../engine/build';
import type { Grip, Handle } from '../../engine/hands';
import { litPaint } from '../../engine/paint';
import type { Night } from './night';

/** After Brian's pictures (docs/art_reference/03.guest.book*). tools/art/guest_book.py makes the sheet. */
const PICTURES = await loadPictures({ sheet });

/** How wide, thick and high the shut book is. It lies on its back, and its lower half stays where it is. */
export const BOOK: V3 = [0.226, 0.036, 0.272];
const [WIDE, THICK, HIGH] = BOOK;
/** How thick a cover is, and how far the pages stay inside its edges. */
const [COVER, MARGIN] = [0.0075, 0.007];
/** The page and the strip on it that Wally writes on, in parts of its height. */
const LAST_LINE = 26 / 624;
/** Metres round the free edge of the cover in which a hand takes the cover and not the whole book. */
const EDGE = 0.035;

const on = (view: keyof typeof places, u: number, v: number): [number, number] => {
  const [x, y, w, h] = places[view];
  return [x + Math.max(0.003, Math.min(0.997, u)) * w, y + Math.max(0.003, Math.min(0.997, v)) * h];
};

/**
 * One half of the book: a cover with half the pages on it. The spine is at x 0 and the outside looks down at y 0.
 * `side` is 1 for the half that reaches to the right, and -1 for the one that reaches to the left.
 */
function half(side: 1 | -1) {
  const wood: Uv = (p) => on('back', 0.35 + (p.x + p.z) * 0.9, 0.12 + Math.abs(p.y) * 3);
  const b = new Builder(wood);
  const look = side > 0 ? 'back' : 'front';
  const cover: Uv = (p, n) => (n.y < -0.7 ? on(look, 0.5 - p.x / WIDE, 0.5 + p.z / HIGH) : wood(p, n));
  b.box([WIDE, COVER, HIGH], [(side * WIDE) / 2, COVER / 2, 0], { uv: cover, gloss: 0.3 });
  // A round back of leather that both halves share.
  b.box([0.006, THICK / 2 - 0.0015, HIGH - 0.004], [side * 0.0025, THICK / 4 - 0.0007, 0], { color: 0x5a3420, uv: () => on('white', 0.5, 0.5) });
  // The pages: a block with its edges, and the open page on top, which bends at the middle.
  const [deep, long] = [WIDE - MARGIN - 0.004, HIGH - 2 * MARGIN];
  const top = THICK / 2;
  const paper: Uv = () => on('white', 0.5, 0.5);
  for (let i = 0; i < 4; i++) {
    const [low, up] = [COVER + ((top - COVER - 0.001) * i) / 4, COVER + ((top - COVER - 0.001) * (i + 1)) / 4];
    b.box([deep - 0.0008 * (i % 2), up - low, long - 0.0008 * (i % 2)], [side * (0.004 + deep / 2), (low + up) / 2, 0], { color: i % 2 ? 0xd9cba6 : 0xe9dec0, uv: paper });
  }
  const view = side > 0 ? 'register' : 'guests';
  const page = (v0: number, v1: number, up: number, picture: (u: number, v: number) => [number, number], target = b) => target.surface(8, 1, (u, t) => {
    const across = side > 0 ? u : 1 - u; // from the middle outward
    const bend = 0.003 * Math.exp(-(((across - 0.11) / 0.1) ** 2)); // the pages rise a little before they go down to the middle
    return [side * (0.003 + across * (deep + 0.001)), top + up + bend, (0.5 - (v1 + (v0 - v1) * t)) * -long];
  }, { uvAt: (u, t) => picture(u, v1 + (v0 - v1) * t), gloss: 0.04 });
  page(0, 1, 0, (u, v) => on(view, u, v));
  const line = new Builder(paper);
  page(1 - LAST_LINE, 1, 0.0004, (u, v) => on('signed', u, (v - 1 + LAST_LINE) / LAST_LINE), line);
  return { half: b, line };
}

/** What `area.find('guest_book_pages')` gives. */
export interface GuestBook extends Handle {
  readonly open: boolean;
  /** 0 is shut and 1 is open. */
  readonly value: number;
  moveTo(value: number): void;
  sign(): void;
}

/** The guest book. Take it anywhere, or lift its cover by the free edge: it falls open to the left. */
export function addGuestBook(area: Area, at: V3, turn: number, night?: Night) {
  const prop = area.prop({ name: 'guest_book', tag: 'guest_book', box: [WIDE, THICK / 2, HIGH], at: [at[0], at[1] - THICK / 4, at[2]], turn: [0, turn, 0], color: 0x6b3d22, material: { density: 500, bounce: 0.05, friction: 0.7 }, knocks: 'board' });
  prop.slip = 1.2; // doors swing shut on it
  const paint = litPaint(PICTURES.sheet, 0.16);
  night?.lightOffice(paint);
  (prop.mesh as Mesh).material = Object.assign(litPaint(), { visible: false });
  const [right, left] = [half(1), half(-1)];
  const [under, over] = [new Mesh(right.half.build(), paint), new Mesh(left.half.build(), paint)];
  under.position.set(-WIDE / 2, -THICK / 4, 0);
  // The upper half turns about the spine, at the height where the pages meet.
  const spine = new Object3D();
  spine.position.set(-WIDE / 2, THICK / 4, 0);
  over.position.y = -THICK / 2;
  spine.add(over);
  const written = new Mesh(right.line.build(), paint);
  written.visible = area.marked('checked_in');
  under.add(written);
  prop.mesh.add(under, spine);
  const solid = area.physics.addPart(prop, RAPIER.ColliderDesc.cuboid(WIDE / 2, THICK / 4 - 0.0005, HIGH / 2).setTranslation(0, THICK / 2, 0), { density: 500, bounce: 0.05, friction: 0.7 });

  let [value, speed] = [0, 0];
  let wish: number | null = null;
  let held = false;
  const [way, middle, spot] = [new Quaternion(), new Vector3(), new Vector3()];
  const Z = new Vector3(0, 0, 1);
  /** Turned by half a circle when the book is shut. */
  const show = () => {
    const angle = -Math.PI * (1 - value);
    spine.rotation.z = angle;
    way.setFromAxisAngle(Z, angle);
    middle.set(-WIDE / 2, -THICK / 4, 0).applyQuaternion(way).add(spine.position);
    solid.setTranslationWrtParent(middle);
    solid.setRotationWrtParent(way);
  };
  /** Where a place in the world is round the spine: 0 for a shut book, 1 for an open one. Below the table counts as the nearer end. */
  const around = (place: Vector3) => {
    prop.mesh.worldToLocal(spot.copy(place)).sub(spine.position);
    const part = Math.atan2(spot.y, spot.x) / Math.PI;
    return part < 0 ? (part < -0.5 ? 1 : 0) : part;
  };
  const book = {
    /** Called when it has been opened. */
    onOpen: undefined as (() => void) | undefined,
  };
  const handle: GuestBook = {
    meshes: [over],
    get open() { return value > 0.7; },
    get value() { return value; },
    distance(place) {
      const { x, y, z } = over.worldToLocal(spot.copy(place));
      const out = Math.hypot(x + WIDE - 0.01, y - THICK / 4, Math.max(0, Math.abs(z) - HIGH / 2 + 0.03));
      // At its edge the cover is nearer than the book that it belongs to.
      return out < EDGE ? out - EDGE : Infinity;
    },
    grab(hand): Grip {
      held = true;
      wish = null;
      const place = new Vector3();
      const from = value - around(hand.getWorldPosition(place));
      return {
        update: (dt) => {
          const goal = Math.max(0, Math.min(1, from + around(hand.getWorldPosition(place))));
          const next = value + Math.max(-dt * 5, Math.min(dt * 5, goal - value));
          speed = (next - value) / Math.max(dt, 1e-3);
          value = next;
        },
        release: () => { held = false; },
      };
    },
    click() { wish = value > 0.5 ? 0 : 1; },
    moveTo(part) { wish = part; },
    sign() { written.visible = true; },
  };
  area.handles.push(handle);
  area.register('guest_book_pages', handle);
  show();

  let [last, wasOpen] = [value, false];
  area.onUpdate((dt) => {
    if (value && !prop.body.isEnabled()) [value, wish] = [0, null]; // shut in the backpack
    if (wish !== null) {
      value += Math.max(-dt * 1.8, Math.min(dt * 1.8, wish - value));
      if (value === wish) wish = null;
    } else if (!held && value > 0 && value < 1) {
      // Let go, it falls to the side that it leans to.
      speed += (value > 0.5 ? 1 : -1) * dt * (3 + 14 * Math.abs(value - 0.5));
      value = Math.max(0, Math.min(1, value + speed * dt));
    }
    if (value === last) return;
    if (last === 0) area.sound.play('pillow', prop.mesh, 1.5, 0.35);
    if (value === 0 || value === 1) {
      area.sound.play('boards', prop.mesh, 1.25, Math.min(0.7, 0.2 + 0.12 * Math.abs(speed)));
      speed = 0;
    }
    last = value;
    show();
    if (value > 0.7 && !wasOpen) { wasOpen = true; book.onOpen?.(); }
    if (value < 0.3) wasOpen = false;
  });
  return book;
}
