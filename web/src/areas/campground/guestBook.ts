import RAPIER from '@dimforge/rapier3d-compat';
import { Mesh, Object3D, Quaternion, Vector3 } from 'three';
import places from '../../art/guestBook.json';
import sheet from '../../art/guestBook.webp?url';
import type { Area, V3 } from '../../engine/area';
import { loadPictures } from '../../engine/art';
import { Builder, type Uv } from '../../engine/build';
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
/** What he writes there reaches from here to here, in parts of the width of the page. It appears as he writes, in so many steps. */
const [BEGINS, ENDS, STEPS] = [0.07, 0.78, 120];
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
  const page = (v0: number, v1: number, up: number, picture: (u: number, v: number) => [number, number], target = b, cells = 8) => target.surface(cells, 1, (u, t) => {
    const across = side > 0 ? u : 1 - u; // from the middle outward
    const bend = 0.003 * Math.exp(-(((across - 0.11) / 0.1) ** 2)); // the pages rise a little before they go down to the middle
    return [side * (0.003 + across * (deep + 0.001)), top + up + bend, (0.5 - (v1 + (v0 - v1) * t)) * -long];
  }, { uvAt: (u, t) => picture(u, v1 + (v0 - v1) * t), gloss: 0.04 });
  page(0, 1, 0, (u, v) => on(view, u, v));
  const line = new Builder(paper);
  page(1 - LAST_LINE, 1, 0.0004, (u, v) => on('signed', u, (v - 1 + LAST_LINE) / LAST_LINE), line, STEPS);
  // An X in red ink where the next guest signs.
  const cross = new Builder(paper);
  for (const way of [-1, 1]) cross.box([0.0115, 0.0002, 0.0014], [0.003 + 0.04 * deep, top + 0.0031, (0.5 - LAST_LINE / 2) * long], { turn: [0, way * 48, 0], color: 0xc4201c, uv: paper });
  return { half: b, line, cross };
}

/** What `area.find('guest_book_pages')` gives. */
export interface GuestBook {
  readonly open: boolean;
  /** 0 is shut and 1 is open. */
  readonly value: number;
  /** From 0 to 1: how much of his line Wally has written. */
  write(part: number): void;
}

/** The guest book. It opens on a level surface and folds shut when picked up. */
export function addGuestBook(area: Area, at: V3, turn: number, night?: Night) {
  const prop = area.prop({ name: 'guest_book', tag: 'guest_book', pinch: 'bottom', box: [WIDE, THICK / 2, HIGH], at: [at[0], at[1] - THICK / 4, at[2]], turn: [0, turn, 0], color: 0x6b3d22, material: { density: 500, bounce: 0.05, friction: 0.7 }, knocks: 'board' });
  prop.grip = new Vector3(0, THICK / 4, HIGH / 2);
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
  const cross = new Mesh(right.cross.build(), paint);
  const write = (part: number) => {
    written.visible = part > 0;
    written.geometry.setDrawRange(0, 6 * Math.round(STEPS * (part < 1 ? BEGINS + (ENDS - BEGINS) * part : 1)));
  };
  write(area.marked('checked_in') ? 1 : 0);
  under.add(written, cross);
  prop.mesh.add(under, spine);
  const width = WIDE / 2;
  const depth = HIGH / 2;
  const thickness = THICK / 4 - 0.002;
  const solid = area.physics.addPart(prop, RAPIER.ColliderDesc.cuboid(width, thickness, depth), { density: 0, bounce: 0.05, friction: 0.7 });
  const sweep = new RAPIER.Cuboid(width, thickness, depth);
  const [way, worldWay] = [new Quaternion(), new Quaternion()];
  const [middle, worldMiddle, up] = [new Vector3(), new Vector3(), new Vector3()];
  const Z = new Vector3(0, 0, 1);
  const down = new Vector3(0, -1, 0);
  const world = area.physics.world;
  const flags = RAPIER.QueryFilterFlags.EXCLUDE_SENSORS;
  const ra = new RAPIER.Ray(worldMiddle, down);
  let value = 1;
  let still = 0.08;
  let retry = 0;
  let read = false;

  const pose = (part: number) => {
    const angle = -Math.PI * (1 - part);
    way.setFromAxisAngle(Z, angle);
    middle.set(-width, -THICK / 4, 0).applyQuaternion(way).add(spine.position);
    return angle;
  };
  const show = (part: number) => {
    spine.rotation.z = pose(part);
    // The moving half can be grabbed, but cannot shove loose objects or the book itself.
    solid.setSensor(part > 0 && part < 1);
    solid.setTranslationWrtParent(middle);
    solid.setRotationWrtParent(way);
  };
  const clear = (part: number) => {
    pose(part);
    prop.mesh.localToWorld(worldMiddle.copy(middle));
    worldWay.copy(prop.mesh.quaternion).multiply(way);
    return !world.intersectionWithShape(worldMiddle, worldWay, sweep, flags, undefined, undefined, prop.body);
  };
  const resting = () => {
    if (up.set(0, 1, 0).applyQuaternion(prop.mesh.quaternion).y < 0.995) return false;
    const v = prop.body.linvel();
    const w = prop.body.angvel();
    if (Math.hypot(v.x, v.y, v.z) > 0.035 || Math.hypot(w.x, w.y, w.z) > 0.15) return false;
    prop.mesh.getWorldPosition(worldMiddle);
    const hit = world.castRayAndGetNormal(ra, THICK / 4 + 0.006, true, flags, undefined, undefined, prop.body);
    return !!hit && hit.normal.y > 0.995;
  };
  const book: GuestBook = {
    get open() { return value > 0.7; },
    get value() { return value; },
    write,
  };
  area.register('guest_book_pages', book);
  prop.onGrab = () => {
    still = retry = 0;
    if (!read && night) area.remark('book');
    read = true;
  };
  show(value);

  area.onUpdate((dt) => {
    const enabled = prop.body.isEnabled();
    const ready = enabled && !prop.held && (value === 1 && prop.body.isSleeping() || resting());
    still = ready ? Math.min(0.08, still + dt) : 0;
    let next = value;
    if (!enabled) next = 0;
    else if (!ready) next = Math.max(0, value - dt / 0.3);
    else if (still === 0.08 && value < 1 && (retry -= dt) <= 0) {
      const end = Math.min(1, value + dt / 0.6);
      // Sample the arc in short steps, even on a slow frame.
      const steps = Math.ceil((end - value) / 0.02);
      for (let i = 1; i <= steps; i++) {
        const candidate = value + (end - value) * i / steps;
        if (!clear(candidate)) { retry = 0.12; break; }
        next = candidate;
      }
    }
    if (next === value) return;
    if (next > value && value === 0) area.sound.play('pillow', prop.mesh, 1.5, 0.25);
    if (next === 0) area.sound.play('boards', prop.mesh, 1.25, 0.7);
    value = next;
    show(value);
  });
}
