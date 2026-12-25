import { DirectionalLight, Fog, Mesh, Vector3, type IUniform } from 'three';
import type { Area } from '../../engine/area';
import { Daylight } from '../../engine/paint';
import { parkTruck } from '../../truck';
import { Wind } from '../roadside/wind';
import { addCamp, addFire } from './camp';
import { addForest } from './forest';
import { addGround, addLake, groundReader } from './ground';
import { HAZE, LAYOUT, SHORE, THINGS, TRUCK, type Point } from './layout';
import { SUN, sunFor, WEATHER } from './models/light';
import { placeThings } from './place';
import { addSky } from './sky';
import { addSounds } from './sounds';
import { addWorkingThings } from './working';

/**
 * Area 3, after Brian's map and pictures (docs/art_reference/03.*). The truck is parked at the office; the story is on
 * campsites 9 and 10. Theo's map is in the bear-proof locker, which opens only while the plate in front of it is loaded.
 */
export default function build(area: Area) {
  area.recordings('campground');
  area.outdoors({ sky: HAZE, ground: 0x59634a, fog: 200, light: 1, ambience: 'none' });
  const [tx, tz, turn] = TRUCK;
  area.start = { at: [tx - 1.9, 0, tz + 1.2], turn: 158 };

  // The ground of the engine stays for the physics; the picture of the ground takes its place.
  for (const object of [...area.scene.children]) {
    if (object instanceof Mesh) object.visible = false;
    if (object instanceof DirectionalLight) object.position.set(...SUN).multiplyScalar(20);
  }
  const fog = area.scene.fog as Fog;
  [fog.near, fog.far] = [35, 560];

  const time: IUniform<number> = { value: 0 };
  const gust: IUniform<number> = { value: 0.15 };
  const wind = new Wind(area);
  area.onUpdate((dt) => { time.value += dt; gust.value = wind.force; });

  const daylight = new Daylight(1, new Vector3(...SUN));
  addSky(area, daylight);
  addGround(area, daylight);
  addLake(area, daylight, time);
  addForest(area, daylight, groundReader(), time, gust);
  const placed = placeThings(area, daylight);
  const truck = parkTruck(area, [tx, 0, tz], turn, { daylight, sun: sunFor(turn), weather: WEATHER });
  addWorkingThings(area, placed, daylight, wind, time);
  addFire(area, THINGS.fire_stones[0].slice(0, 2) as Point);
  addFire(area, THINGS.fire_stones[2].slice(0, 2) as Point, 0.8, false);
  addCamp(area, placed.loose);
  // The truck and the people have many corners. From across the campground, behind all the trees, nobody can see them.
  const far = [truck, ...area.characters.map(({ group }) => group)].map((thing) => ({ thing, at: thing.position.clone() }));
  area.onUpdate(() => { const eyes = area.game.player.head(); for (const { thing, at } of far) thing.visible = at.distanceTo(eyes) < 58; });
  addEdges(area);
  addSounds(area, wind);
  addWayOut(area, truck);

  if (!area.has('campers.odd')) area.note('camp_locker', 'Tent sites 9 and 10: get the food locker open.');
  if (area.has('town.explored')) void area.wait(2).then(() => area.remark('theo_gone'));
  else if (!area.has('camper.met')) void area.wait(1.5).then(() => area.remark('arrive'));
}

/** Where the campground ends: the forest, the fence of the private land, and the water beside the dock. */
function addEdges(area: Area) {
  const wall = ([x0, z0]: number[], [x1, z1]: number[]) => {
    const long = Math.hypot(x1 - x0, z1 - z0);
    area.edge({ box: [long + 0.2, 4, 0.2], at: [(x0 + x1) / 2, 1.9, (z0 + z1) / 2], turn: [0, (-Math.atan2(z1 - z0, x1 - x0) * 180) / Math.PI, 0] });
  };
  const [[x, z, turn]] = THINGS.dock;
  const a = (turn * Math.PI) / 180;
  const dock = (across: number, along: number): Point => [x + across * Math.cos(a) + along * Math.sin(a), z - across * Math.sin(a) + along * Math.cos(a)];
  // Along the water, close to it, with an opening for the dock.
  const land = SHORE.filter(([px]) => px < 60 && px > -63).map(([px, pz], i, all): Point => {
    const [before, after] = [all[Math.max(0, i - 1)], all[Math.min(all.length - 1, i + 1)]];
    const [dx, dz] = [after[0] - before[0], after[1] - before[1]];
    const long = Math.hypot(dx, dz);
    return [px - (dz / long) * 0.8, pz + (dx / long) * 0.8]; // the land is on the right hand from east to west
  });
  const east = land.filter(([px]) => px > dock(0.85, 1)[0] + 0.3);
  const west = land.filter(([px]) => px < dock(-0.85, 1)[0] - 0.3);
  const line: Point[] = [...east, dock(0.82, 1), dock(0.82, 11.8), dock(-0.82, 11.8), dock(-0.82, 1), ...west];
  line.slice(1).forEach((p, i) => wall(line[i], p));
  // The forest all round.
  const [N, E, W] = [-39.3, 40.4, -61.8];
  wall([W, N], [34, N]);
  wall([34, N], [34, N - 6]);
  wall([39.4, N], [39.4, N - 6]);
  wall([34, N - 6], [39.4, N - 6]);
  wall([39.4, N], [E, N]);
  wall([E, N], [E, 40]);
  wall([W, N], [W, -10]);
  // The fence round the private land in the south west.
  wall([-54.6, -0.9], [-38.4, -0.9]);
  wall([-38.4, -0.9], [-38.4, 23]);
}

function addWayOut(area: Area, truck: ReturnType<typeof parkTruck>) {
  let leaving = false;
  const leave = () => {
    if (leaving) return;
    if (!area.has('camper.met') || !area.has('campers.odd')) return area.remark('not_yet');
    leaving = true;
    area.check('camp_truck');
    area.go('main-street');
  };
  area.zone({ name: 'way_out', at: [LAYOUT.roads[0].line[0][0], 1, -36.5], size: [5, 2, 2], onEnter: leave });
  // Or by truck. From the driver's side, once there is a reason to go.
  const seat = area.group([-0.95, 1, -0.45], 0, truck);
  const spot = area.decor({ parent: seat, box: [0.12, 0.5, 0.9], at: [0, 0, 0], color: 0xffffff });
  spot.material = Object.assign((spot.material as import('three').Material).clone(), { visible: false });
  area.selectable({ name: 'truck.drive', object: spot, label: 'Drive into town', enabled: () => !leaving && area.has('camper.met') && area.has('campers.odd'), action: leave });
}
