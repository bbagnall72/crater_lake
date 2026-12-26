import { CatmullRomCurve3, Color, CylinderGeometry, Mesh, MeshBasicMaterial, Quaternion, TubeGeometry, Vector3, Vector4 } from 'three';
import type { Area, V3 } from '../../engine/area';
import type { Daylight } from '../../engine/paint';
import { CLOTH, TIN } from '../../engine/physics';
import { turnOf } from '../../engine/shapes';
import type { Wind } from '../roadside/wind';
import { wear } from './camp';
import { THINGS } from './layout';
import { FLAP, SOCK, tentDoor } from './models/camper';
import { haloes, type Night } from './night';
import type { Placed } from './place';
import { SHEETS } from './pictures';

const SOCKS = ['sock_grey', 'sock_blue', 'sock_green'] as const;
const WOOL = { ...CLOTH, density: 90 };

/** Theo's socks: some lie about his tent, and the others hang on a line. */
export function addSocks(area: Area, { loose }: Placed, daylight: Daylight, wind: Wind) {
  const sock = (name: string, look: (typeof SOCKS)[number], at: V3, turn: V3) => {
    const prop = area.prop({ name, tag: 'sock', box: SOCK, at, turn, color: 0xd6d0c2, material: WOOL, knocks: 'paper' });
    const drawn = loose(look);
    wear(prop, drawn);
    return { prop, drawn };
  };
  const [tent] = THINGS.tent_small;
  ([[1.5, 1.2, 40, 0], [0.7, 2.1, 100, 1], [2, 0.7, -20, 0], [1.1, 2.6, 160, 2]] as const).forEach(([x, z, turn, kind], i) => sock(`sock_${i + 1}`, SOCKS[kind], [tent[0] + x, SOCK[1] / 2 + 0.002, tent[1] + z], [0, turn, 0]));

  // From the big pine to a pole.
  const [[px, pz]] = THINGS.line_pole;
  const [from, to] = [new Vector3(-45.42, 1.93, -18.83), new Vector3(px, 1.86, pz)];
  const line = new CatmullRomCurve3(Array.from({ length: 9 }, (_, i) => { const p = from.clone().lerp(to, i / 8); p.y -= 0.16 * (1 - (i / 4 - 1) ** 2); return p; }));
  const cord = new Mesh(new TubeGeometry(line, 16, 0.004, 4), daylight.paint({ color: 0xcfc8b4, vertexColors: false }));
  area.scene.add(cord);
  const across = to.clone().sub(from).normalize();
  const face = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.atan2(-across.z, across.x));
  ([[0.2, 0, 1], [0.29, 0, -1], [0.43, 1, 1], [0.52, 1, 1], [0.66, 2, -1], [0.75, 2, 1]] as const).forEach(([where, kind, way], i) => {
    const at = line.getPointAt(where);
    // Its opening is up, the toes point along the line.
    const turn = face.clone().multiply(turnOf(way > 0 ? [90, 0, 0] : [90, 180, 0]));
    const { prop, drawn } = sock(`line_sock_${i + 1}`, SOCKS[kind], [at.x, at.y - SOCK[2] / 2 + 0.018, at.z], [0, 0, 0]);
    prop.mesh.quaternion.copy(turn);
    area.physics.moveTo(prop, prop.mesh.position.clone());
    prop.home.copy(prop.mesh.position);
    prop.homeTurn.copy(turn);
    area.physics.fix(prop, 0.05);
    const peg = loose('clothes_peg');
    peg.position.copy(at).y += 0.008;
    peg.quaternion.copy(face);
    area.scene.add(peg);
    let pinned = true;
    prop.onFree = () => { pinned = false; drawn.position.set(0, 0, 0); drawn.quaternion.identity(); };
    // It swings about the line.
    const [top, swing, out] = [new Vector3(0, 0, -SOCK[2] / 2 + 0.018), new Quaternion(), new Vector3(1, 0, 0)];
    area.onUpdate(() => {
      if (!pinned || prop.held) return;
      const t = area.time;
      const lift = Math.min(0.9, 0.55 * wind.force ** 1.5) + (0.05 + 0.2 * wind.force) * Math.sin(t * 2.7 + i * 1.3) + 0.09 * wind.force * Math.sin(t * 6.1 + i * 2.1);
      swing.setFromAxisAngle(out, -lift);
      drawn.quaternion.copy(swing);
      drawn.position.copy(top).sub(top.clone().applyQuaternion(swing));
    });
  });
}

/** Glass with a light in it: it is bright whatever falls on it. */
function shining([x, y, z]: V3, radius: number, high: number, color: number) {
  const glass = new Mesh(new CylinderGeometry(radius * 0.94, radius, high, 10, 1, true).translate(x, y, z), new MeshBasicMaterial({ color }));
  glass.material.userData.shines = true;
  return glass;
}

/** The petrol lantern beside Theo's tent. It can be carried about, and its light goes along. */
export function addLantern(area: Area, { loose }: Placed, night?: Night) {
  const HIGH = 0.27;
  const prop = area.prop({ name: 'lantern', tag: 'lantern', cylinder: [0.074, HIGH], at: [-46, HIGH / 2 + 0.002, -21.4], turn: [0, 25, 0], color: 0x2f5a3c, material: TIN, knocks: 'tin' });
  const look = loose('lantern');
  look.position.y = -HIGH / 2;
  wear(prop, look);
  if (!night) return;
  const flame = [0, 0.168 - HIGH / 2, 0] as const;
  look.add(shining([0, 0.168, 0], 0.0515, 0.084, 0xffd79a));
  const halo = haloes([[0, 0, 0, 0.55]], new Color(0.9, 0.5, 0.2), true);
  area.scene.add(halo);
  const glow = night.glow([0, 0, 0], 0xff9c4a, 0, 8);
  const lamp = night.follow(new Vector4(0, 0, 0, 0.6));
  area.onUpdate(() => {
    halo.position.copy(prop.mesh.localToWorld(new Vector3(...flame)));
    // The light is a bit above it, or the ground under it would be far too bright.
    glow.at.copy(halo.position).y += 0.12;
    glow.power = 0.85 * (1 + 0.04 * Math.sin(area.time * 11) + 0.03 * Math.sin(area.time * 17.3));
    lamp.set(glow.at.x, glow.at.y, glow.at.z, 0.6);
  });
}

/** The canvas tents have a door of two halves. A hand pulls each to the side or shut, and whoever just walks in pushes them apart. */
export function addTentDoors(area: Area, { places }: Placed, daylight: Daylight) {
  const paint = daylight.paint({ map: SHEETS.gear, gloss: true, alphaTest: 0.4 });
  THINGS.tent_canvas.forEach((_, i) => {
    const tent = places[`tent_canvas ${i}`];
    const { door, move } = tentDoor();
    const mesh = new Mesh(door, paint);
    mesh.frustumCulled = false;
    tent.add(mesh);
    const halves = ([-1, 1] as const).map((s, side) => {
      const { z, foot, top, half } = FLAP;
      const slide = 0.56;
      const start = i ? 1 : 0;
      const flap = area.slider({ name: `tent_${i + 1}_door_${side + 1}`, parent: tent, at: [s * 0.02, (top + foot) / 2, z + 0.065], slide: [s * slide, 0, 0], start, ghost: 'always', sounds: { start: 'pillow', open: 'pillow', close: 'pillow' } });
      area.block({ parent: flap.part, box: [0.1, top - foot, 0.05], at: [0, 0, 0] });
      let [shown, edge] = [-1, start as number];
      area.onUpdate((dt) => {
        // The cloth comes after the hand.
        edge += (flap.value - edge) * Math.min(1, dt * 14);
        if (Math.abs(edge - shown) < 0.002) return;
        shown = edge;
        move(side as 0 | 1, edge);
      });
      return { flap, half };
    });
    const at = new Vector3();
    area.onUpdate(() => {
      tent.worldToLocal(at.copy(area.game.player.head()));
      if (Math.abs(at.z - FLAP.z - 0.06) > 0.42 || Math.abs(at.x) > FLAP.half) return;
      for (const { flap } of halves) if (!flap.held && flap.value < 0.75) flap.moveTo(0.8);
    });
  });
}

/** The lantern hangs still, but not in a storm. */
export function hangLantern(area: Area, { places, loose }: Placed, end: V3, wind: Wind, night: boolean) {
  const lantern = loose('electric_lantern');
  lantern.position.set(...end);
  if (night) lantern.add(shining([0, -0.269, 0], 0.036, 0.094, 0xffe0aa));
  places['tent_canvas 0'].add(lantern);
  area.onUpdate(() => { lantern.rotation.set(0.012 * Math.sin(area.time * 1.9) * (0.3 + wind.force), 0, 0.02 * Math.sin(area.time * 2.3) * (0.3 + wind.force)); });
}
