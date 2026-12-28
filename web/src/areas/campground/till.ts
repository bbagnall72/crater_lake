import RAPIER from '@dimforge/rapier3d-compat';
import { BufferAttribute, CanvasTexture, Mesh, MeshBasicMaterial, MeshLambertMaterial, PlaneGeometry, SphereGeometry, SRGBColorSpace, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Area, V3 } from '../../engine/area';
import { Builder } from '../../engine/build';
import { litPaint } from '../../engine/paint';
import type { Effect } from '../../engine/sound';
import { newStore, onStore, onTill, storePaint, TILL } from '../../objects/store';
import type { Night } from './night';

const [CREAM, BLACK, ORANGE, SILVER] = ['#eadcae', '#2f2b27', '#d8662a', '#cfccc4'];
type Work = { dollars: number } | { tens: number } | { cents: number } | { drawer: 'sale' | 'none' };
interface Key { text: string; paint: string; at: V3; work: Work }

/**
 * The keys, as on the machines of the National Cash Register Company: tens of cents in the upper row, cents in the lower one,
 * dollars at their right ends. Of the two on the left, the orange one rings up a sale, and the white one is NO SALE, which
 * opens the drawer without one.
 */
const KEYS: Key[] = [
  ...Array.from({ length: 10 }, (_, i): Key => ({ text: i < 9 ? `${i + 1}0` : '$5', paint: i > 0 && i < 5 ? CREAM : BLACK, at: keyAt(0.3 + i * 0.066, 0.455, 0.026), work: i < 9 ? { tens: i + 1 } : { dollars: 5 } })),
  ...Array.from({ length: 10 }, (_, i): Key => ({ text: i < 9 ? `${i + 1}` : '$1', paint: i > 0 && i < 6 ? CREAM : BLACK, at: keyAt(0.275 + i * 0.066, 0.535, 0.048), work: i < 9 ? { cents: i + 1 } : { dollars: 1 } })),
  { text: 'NO\nSALE', paint: SILVER, at: keyAt(0.075, 0.535, 0.048), work: { drawer: 'none' } },
  { text: 'SALE', paint: ORANGE, at: keyAt(0.15, 0.535, 0.048), work: { drawer: 'sale' } },
];
function keyAt(u: number, v: number, out: number): V3 { return [onTill.x(u), onTill.y(v), onTill.z(0.745) + out]; }
/** Degrees that the keys look up from the front, metres that one goes down, and how near a finger has to be. */
const [TILT, DOWN, TOUCH] = [52, 0.011, 0.0135];
/** How far the drawer comes out, and the seconds after the key: first the bell and the wheels, then the drawer. */
const [OUT, LATER] = [0.2, 0.95];
/** The front of the drawer: half its width, its lower and upper edge, and where it is when shut. */
const FRONT = { x: 0.166, low: onTill.y(0.953), high: onTill.y(0.803), z: onTill.z(0.997) };

/** A small canvas as a picture, with v going down. */
function canvas(wide: number, high: number) {
  const element = document.createElement('canvas');
  [element.width, element.height] = [wide, high];
  const map = new CanvasTexture(element);
  map.colorSpace = SRGBColorSpace;
  map.flipY = false;
  map.anisotropy = 4;
  return { map, pen: element.getContext('2d')! };
}

function drawKeys() {
  const [CELL, ACROSS, WIDE, HIGH] = [64, 8, 512, 192];
  const { map, pen } = canvas(WIDE, HIGH);
  const b = new Builder();
  const face = new Vector3(0, 1, 0).applyAxisAngle(new Vector3(1, 0, 0), (TILT * Math.PI) / 180);
  const up = new Vector3(0, face.z, -face.y);
  const parts = KEYS.map(({ text, paint, at: [x, y, z] }, i) => {
    const [cx, cy] = [(i % ACROSS) * CELL, Math.floor(i / ACROSS) * CELL];
    pen.fillStyle = paint;
    pen.fillRect(cx, cy, CELL, CELL);
    pen.fillStyle = paint === BLACK ? '#efe6cf' : '#241c16';
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    const lines = text.split('\n');
    pen.font = `700 ${lines.length > 1 || text.length > 3 ? 19 : 34}px sans-serif`;
    lines.forEach((line, k) => pen.fillText(line, cx + CELL / 2, cy + CELL / 2 + (k - (lines.length - 1) / 2) * 20));
    const from = b.corners;
    const plain = () => [(cx + 3) / WIDE, (cy + 3) / HIGH] as [number, number];
    b.box([0.0035, 0.03, 0.003], [x, y - 0.012, z - 0.4 * (z - onTill.z(0.745))], { color: 0x8a8782, gloss: 0.3, turn: [-35, 0, 0], uv: () => [(20 % ACROSS * CELL + 3) / WIDE, (2 * CELL + 3) / HIGH] });
    b.rod(0.0078, 0.007, [x, y, z], { sides: 12, turn: [TILT, 0, 0], gloss: 0.35, uv: plain });
    const middle = new Vector3(x, y, z).addScaledVector(face, 0.0038);
    const corner = (s: number, t: number) => middle.clone().add(new Vector3(s * 0.0052, 0, 0)).addScaledVector(up, t * 0.0052).toArray() as V3;
    b.quad([corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)], { gloss: 0.3, uvAt: (u, v) => [(cx + 5 + u * (CELL - 10)) / WIDE, (cy + 5 + (1 - v) * (CELL - 10)) / HIGH] });
    return { from, to: b.corners };
  });
  const mesh = new Mesh(b.build(), litPaint(map, 0.2));
  const rest = (mesh.geometry.attributes.position as BufferAttribute).array.slice();
  return {
    mesh,
    /** Moves one key: 0 is up, 1 is all the way down. */
    push(i: number, part: number) {
      const place = mesh.geometry.attributes.position as BufferAttribute;
      for (let c = parts[i].from; c < parts[i].to; c++) place.setXYZ(c, rest[c * 3], rest[c * 3 + 1] - DOWN * part, rest[c * 3 + 2] - DOWN * 0.45 * part);
      place.needsUpdate = true;
    },
  };
}

/** The tray behind the front: bills at the back, coins in front. It is measured from the front of the shut drawer. */
function drawDrawer() {
  const b = newStore();
  const { x, low, high } = FRONT;
  const [LONG, floor, wall] = [0.3, low + 0.008, low + 0.05];
  const dark = { color: 0x2b2622, gloss: 0.12 };
  b.quad([[-x, low, 0.003], [x, low, 0.003], [x, high, 0.003], [-x, high, 0.003]], { gloss: 0.25, uvAt: (u, v) => onStore('till_front', 0.032 + 0.936 * u, 0.953 - 0.15 * v) });
  b.box([2 * x, high - low, 0.012], [0, (low + high) / 2, -0.0035], dark);
  b.box([2 * x - 0.02, 0.004, LONG], [0, floor - 0.002, -LONG / 2], { color: 0x4a4038 });
  for (const s of [-1, 1]) b.box([0.004, wall - floor, LONG], [s * (x - 0.01), (wall + floor) / 2, -LONG / 2], dark);
  b.box([2 * x - 0.02, wall - floor, 0.004], [0, (wall + floor) / 2, -LONG], dark);
  b.box([2 * x - 0.02, wall - floor - 0.006, 0.004], [0, (wall + floor) / 2 - 0.003, -0.085], dark);
  const slot = (2 * x - 0.02) / 5;
  for (let i = 0; i < 5; i++) {
    const cx = -x + 0.01 + slot * (i + 0.5);
    if (i) b.box([0.003, wall - floor - 0.006, LONG], [cx - slot / 2, (wall + floor) / 2 - 0.003, -LONG / 2], dark);
    // Bills, not quite straight, under the spring that holds them down.
    const pile = 0.004 + 0.003 * ((i * 3) % 4);
    b.box([0.052, pile, 0.13], [cx, floor + pile / 2, -0.155], { color: [0x9aa583, 0x8c9a78, 0xa3a98a, 0x93a082, 0x9ca78a][i], turn: [0, (i % 2 ? 1 : -1) * 1.5, 0] });
    b.box([0.014, 0.003, 0.1], [cx, floor + pile + 0.0035, -0.17], { color: 0xb9b6ae, gloss: 0.5 });
    for (let k = 0; k < 5; k++) b.rod(0.0085 + 0.0012 * (i % 3), 0.0018, [cx + 0.014 * Math.sin(k * 2.4 + i), floor + 0.001 + 0.0018 * k, -0.045 + 0.018 * Math.cos(k * 2.1 + i * 2)], { color: i < 2 ? 0xa8683e : 0xc4c4c0, sides: 9, gloss: 0.5, turn: [(k % 3) * 4, 0, (k % 2) * 5] });
  }
  return b;
}

/** Both little windows at the top, for the clerk and for the customer. */
function drawWindows() {
  const { map, pen } = canvas(256, 100);
  const glass = (x0: number, x1: number, z: number, back: boolean) => {
    const plane = new PlaneGeometry(Math.abs(x1 - x0), onTill.y(0.103) - onTill.y(0.208));
    const uv = plane.attributes.uv as BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
    if (back) plane.rotateY(Math.PI);
    return plane.translate((x0 + x1) / 2, (onTill.y(0.103) + onTill.y(0.208)) / 2, z);
  };
  const mesh = new Mesh(mergeGeometries([glass(0.003, 0.139, onTill.z(0.333) + 0.0015, false), glass(-0.138, -0.022, onTill.z(0.045) - 0.0015, true)]), litPaint(map, 0.3));
  mesh.geometry.setAttribute('color', new BufferAttribute(new Float32Array(mesh.geometry.attributes.position.count * 3).fill(1), 3));
  mesh.geometry.setAttribute('gloss', new BufferAttribute(new Float32Array(mesh.geometry.attributes.position.count).fill(0.3), 1));
  return {
    mesh,
    /** `high` is how far each of the three tabs has come up, from 0 to 1. */
    show(figures: number[], high: number[], sale: string) {
      pen.fillStyle = '#17140f';
      pen.fillRect(0, 0, 256, 100);
      pen.textAlign = 'center';
      pen.textBaseline = 'middle';
      figures.forEach((figure, i) => {
        const [x, y] = [[78, 152, 212][i], 50 + (1 - high[i]) * 70];
        pen.fillStyle = '#26211a';
        pen.fillRect(x - 27, y - 43, 54, 90);
        pen.fillStyle = '#efe3c2';
        pen.font = '700 74px serif';
        pen.fillText(String(figure), x, y + 4);
      });
      pen.fillStyle = '#efe3c2';
      pen.fillRect(111, 74, 9, 9);
      pen.fillStyle = '#c8572a';
      pen.fillRect(6, 14, 36, 72);
      pen.fillStyle = '#f4e8cc';
      pen.font = `700 ${sale.length > 1 ? 15 : 44}px serif`;
      sale.split(' ').forEach((word, i, all) => pen.fillText(word, 24, 52 + (i - (all.length - 1) / 2) * 20));
      map.needsUpdate = true;
    },
  };
}

/** What `area.find('till_works')` gives. */
export interface TillWorks { press(text: string): void; readonly shown: string; readonly open: number; shut(): void }

/** The cash register on the counter. Its keys work, the amount stands in both windows, and the drawer springs open with a bell. */
export function addTill(area: Area, at: V3, turn: number, night?: Night) {
  const prop = area.prop({ name: 'till', tag: 'till', dress: 'till', box: TILL, at, turn: [0, turn, 0], color: 0x8e1f1c, material: { density: 90, bounce: 0.05, friction: 0.8 }, knocks: 'tool' });
  // It is bolted to the counter.
  prop.heavy = true;
  area.physics.fix(prop, Infinity);
  const [keys, windows] = [drawKeys(), drawWindows()];
  const { x, low, high, z } = FRONT;
  const drawer = new Mesh(drawDrawer().build(), storePaint());
  if (night) {
    const { material } = prop.mesh as Mesh;
    if (material instanceof MeshLambertMaterial) night.lightOffice(material);
    for (const part of [keys.mesh, windows.mesh, drawer]) night.lightOffice(part.material);
  }
  drawer.position.z = z;
  const hole = new Mesh(new PlaneGeometry(2 * x, high - low), new MeshBasicMaterial({ color: 0x080706 }));
  hole.position.set(0, (low + high) / 2, z + 0.001);
  hole.visible = false;
  prop.mesh.add(keys.mesh, windows.mesh, drawer, hole);
  // The drawer is solid too: a hand feels it, and things can be laid in front of it.
  const [half, middle] = [0.14, (low + high) / 2];
  const solid = area.physics.addPart(prop, RAPIER.ColliderDesc.cuboid(x, (high - low) / 2 - 0.004, half).setTranslation(0, middle, z - half), { density: 20, bounce: 0.05, friction: 0.5 });

  const amount = { dollars: 0, tens: 0, cents: 0 };
  const lift = [1, 1, 1];
  let [flag, fresh, open, speed, springs, closing, clicks, shown] = ['$', true, 0, 0, -1, false, 0, 0];
  const down = KEYS.map(() => ({ wish: 0, part: 0, since: 9 }));
  const show = () => windows.show([amount.dollars, amount.tens, amount.cents], lift, flag);
  const press = (i: number) => {
    const { work } = KEYS[i];
    down[i].since = 0;
    const before = [amount.dollars, amount.tens, amount.cents];
    area.sound.play(`till_key_${1 + (clicks++ % 3)}` as Effect, keys.mesh, 0.96 + 0.05 * (clicks % 3), 0.75, 1.6);
    if ('drawer' in work) {
      if (work.drawer === 'none') Object.assign(amount, { dollars: 0, tens: 0, cents: 0 });
      flag = work.drawer === 'none' ? 'NO SALE' : '$';
      fresh = true;
      if (open < 0.02 && springs < 0) { springs = LATER; closing = false; area.sound.play('till_open', prop.mesh, 1, 0.9, 2.6); }
    } else {
      // The first key after a sale begins the next one.
      if (fresh) Object.assign(amount, { dollars: 0, tens: 0, cents: 0 });
      [fresh, flag] = [false, '$'];
      if ('dollars' in work) amount.dollars = (amount.dollars + work.dollars) % 10;
      else Object.assign(amount, work);
    }
    [amount.dollars, amount.tens, amount.cents].forEach((n, k) => { if (n !== before[k]) lift[k] = 0; });
    show();
  };
  show();

  const headset = () => area.game.player.renderer.xr.isPresenting;
  const unseen = new MeshBasicMaterial({ visible: false });
  const spot = new SphereGeometry(0.011, 6, 4);
  KEYS.forEach(({ text, at: place, work }, i) => {
    const target = new Mesh(spot, unseen);
    target.position.set(...place);
    prop.mesh.add(target);
    area.selectable({ name: `till.key_${i + 1}`, object: target, label: 'drawer' in work ? `${text.replace('\n', ' ')}: open the drawer` : `Press ${text}`, range: 1.4, enabled: () => !headset() && !prop.held, action: () => press(i) });
  });
  area.selectable({ name: 'till.drawer', object: drawer, label: 'Shut the drawer', range: 1.6, enabled: () => !headset() && open > 0.1, action: () => { closing = true; } });
  const works: TillWorks = {
    press: (text) => press(KEYS.findIndex((key) => key.text === text)), shut: () => { closing = true; },
    get shown() { return `${amount.dollars}.${amount.tens}${amount.cents}`; }, get open() { return open; },
  };
  area.register('till_works', works);

  const under = area.game.player.hands.map(() => -1);
  /** The finger and the palm of each hand in the last frame, as the till sees them. */
  const before = area.game.player.hands.map(() => [new Vector3(0, 0, 9), new Vector3(0, 0, 9)]);
  const tip = new Vector3();
  const control = new Vector3();
  const keyPoint = new Vector3();
  area.fingerControls.push((finger, reach) => {
    prop.mesh.worldToLocal(control.copy(finger));
    return KEYS.some(({ at }) => keyPoint.set(...at).distanceToSquared(control) < reach * reach);
  });
  area.onUpdate((dt) => {
    const near = prop.mesh.visible && prop.mesh.position.distanceTo(area.game.player.head()) < 1.8;
    for (const part of [keys.mesh, windows.mesh, drawer]) part.visible = prop.mesh.position.distanceTo(area.game.player.head()) < 14;
    let changed = false;
    lift.forEach((part, k) => { if (part < 1) { lift[k] = Math.min(1, part + dt * 7); changed = true; } });
    if (changed) show();
    for (const key of down) { key.wish = 0; key.since += dt; if (key.since < 0.13) key.wish = 1; }
    if (near && !prop.held) area.game.player.hands.forEach((hand, h) => {
      const end = hand.fingertip();
      if (!end) return;
      // The drawer goes in before a hand that pushes it, just as fast, and rolls on a little when the hand stops.
      [end, hand.hold.getWorldPosition(new Vector3())].forEach((place, k) => {
        const [now, was, thick] = [prop.mesh.worldToLocal(place.clone()), before[h][k], k ? 0.035 : 0.012];
        const pushes = open > 0 && springs < 0 && was.z - thick > z + open - 0.03 && now.z - thick < z + open && now.z > z - 0.12 && Math.abs(now.x) < x + 0.03 && now.y > low - 0.05 && now.y < high + 0.045;
        if (pushes) {
          const to = Math.max(0, now.z - thick - z);
          speed = Math.max(-2.5, Math.min(0, (to - open) / Math.max(dt, 0.004)));
          open = to;
          closing = false;
          if (Math.random() < 0.3) hand.pulse(0.15, 10);
        }
        was.copy(now);
      });
      tip.copy(end);
      prop.mesh.worldToLocal(tip);
      // A key goes down under the finger, and only once for each touch.
      let [best, away] = [-1, TOUCH];
      KEYS.forEach(({ at: [kx, ky, kz] }, i) => { const d = Math.hypot(tip.x - kx, (tip.y - ky) * 0.8, (tip.z - kz) * 0.8); if (d < away) [best, away] = [i, d]; });
      if (best >= 0) down[best].wish = 1;
      if (best >= 0 && under[h] < 0) { press(best); hand.pulse(0.45, 25); }
      under[h] = best;
    });
    down.forEach((key, i) => {
      const next = key.part + Math.max(-dt * 12, Math.min(dt * 22, key.wish - key.part));
      if (next !== key.part) keys.push(i, key.part = next);
    });
    const was = shown;
    if (springs >= 0 && (springs -= dt) < 0) speed = 0.75;
    if (closing) { open = Math.max(0, open - dt * 0.6); if (!open) closing = false; }
    else if (speed) {
      open = Math.max(0, open + speed * dt);
      if (open > OUT) { open = OUT; speed = speed > 0.2 ? -0.12 * speed : 0; }
      if (speed < 0) speed = Math.min(0, speed + dt * (speed < -0.15 ? 1.6 : 0.5));
    }
    // The latch takes the last bit. Slammed shut it is louder.
    if (open < 0.012 && was >= 0.012 && speed <= 0) { area.sound.play('till_shut', prop.mesh, 1, Math.min(1, 0.45 - speed * 0.45), 2.2); open = speed = 0; }
    shown = open;
    if (open === was) return;
    drawer.position.z = z + open;
    hole.visible = open > 0.002;
    solid.setTranslationWrtParent({ x: 0, y: middle, z: z - half + open });
  });
}
