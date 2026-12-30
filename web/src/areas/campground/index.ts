import { addBev } from './bev';
import { addGroundSounds } from './footing';
import { addExamined } from './examine';
import { Color, DirectionalLight, Fog, Mesh, Vector3, Vector4, type IUniform } from 'three';
import type { Area } from '../../engine/area';
import { Daylight } from '../../engine/paint';
import { parkTruck } from '../../truck';
import { Wind } from '../../nature/wind';
import { addArrival } from './arrival';
import { addBikes } from './bikes';
import { addCamp } from './camp';
import { addBags } from './bags';
import { addSocks, addTentDoors } from './camper';
import { addCampLamps, addPostLights } from './lamps';
import { addBed, addCheckIn, TENT } from './checkin';
import { addTentFurniture } from './tentFurniture';
import { addDumpster } from './dumpster';
import { Fires } from './fire';
import { addCampRadio } from './radio';
import { addForest } from './forest';
import { addGround, addLake, groundReader } from './ground';
import { HAZE, LAYOUT, SHORE, THINGS, TRUCK, type Point } from './layout';
import { SUN, sunFor, WEATHER } from './models/light';
import { Night, NIGHT_HAZE } from './night';
import { addLitWindows } from './litWindows';
import { placeThings } from './place';
import { addSky } from './sky';
import { addSounds } from './sounds';
import { addWorkingThings } from './working';

/** Metres at which loose things are still drawn. */
const SEEN = 24;

/**
 * Area 3, after Brian's map and pictures (docs/art_reference/03.*). The truck is parked at the office; the story is on
 * campsites 9 and 10. It is played twice: at night the owner
 * has to be found to check in, and after a night in the tent of site 1 it is morning. Theo's map is in the bear-proof locker, which opens only while the plate in front of it is loaded.
 */
export default function build(area: Area) {
  area.rooms.cullOutdoorProps = true;
  area.recordings('campground');
  // Wally comes here late at night, and wakes up in daylight.
  const dark = !area.marked('slept') && !area.has('campers.odd') && !area.has('town.explored');
  const back = area.has('town.explored');
  area.outdoors({ sky: dark ? NIGHT_HAZE : HAZE, ground: 0x59634a, fog: 200, light: dark ? 0.07 : 1, ambience: 'none' });
  const [tx, tz, turn] = TRUCK;
  area.start = dark || back ? { at: [tx - 0.3, 0, tz + 2.3], turn: 88 } : TENT;

  // The ground of the engine stays for the physics; the picture of the ground takes its place.
  for (const object of [...area.scene.children]) {
    if (object instanceof Mesh) object.visible = false;
    if (object instanceof DirectionalLight) {
      object.position.set(...SUN).multiplyScalar(20);
      if (dark) object.color = new Color(0x9fb8ff);
    }
  }
  const fog = area.scene.fog as Fog;
  [fog.near, fog.far] = dark ? [12, 260] : [35, 560];

  const time: IUniform<number> = { value: 0 };
  const ring = { value: new Vector4(0, 0, 1, 0) };
  const gust: IUniform<number> = { value: 0.15 };
  const wind = new Wind(area, { trees: 4, house: 1, wires: 1 });
  area.onUpdate((dt) => { time.value += dt; gust.value = wind.force; });

  const daylight = new Daylight(1, new Vector3(...SUN), 6);
  const night = dark ? new Night(area) : undefined;
  addSky(area, daylight, dark);
  addGround(area, daylight);
  addLake(area, daylight, time, ring, dark);
  addForest(area, daylight, groundReader(), time, gust);
  addGroundSounds(area);
  const placed = placeThings(area, daylight, dark, night);
  const truck = parkTruck(area, [tx, 0, tz], turn, { daylight, sun: sunFor(turn), weather: WEATHER, detailsWithin: 10 }, !dark && !back);
  area.rooms.trackShell(truck);
  const officeScore = addWorkingThings(area, placed, daylight, wind, night);
  const fires = new Fires(area, wind, night);
  const firelight = fires.add(THINGS.fire_stones[0].slice(0, 2) as Point);
  fires.add(THINGS.fire_stones[2].slice(0, 2) as Point, 0.8, false);
  addCamp(area, placed.loose, dark, firelight);
  addBikes(area, dark);
  const dumpster = addDumpster(area);
  addBags(area, placed, dumpster);
  addSocks(area, placed, daylight, wind);
  addPostLights(area, dark);
  addCampLamps(area, placed, night);
  addBed(area, placed.loose, dark, dark ? addCampRadio(area) : undefined);
  addTentFurniture(area, placed.places);
  addTentDoors(area, placed, daylight);
  const wakeup = !dark && !back && area.marked('slept') && !area.marked('reveille') && !area.has('campers.odd');
  if (night) {
    addLitWindows(area);
    addArrival(area, truck, night);
    const score = () => officeScore(fires);
    area.register('office_score', score);
    addCheckIn(area, placed.loose, night, ring, score);
  } else addBev(area, undefined, wakeup ? TENT.at : undefined);
  // Loose things are small. From across the road they are a few dots.
  area.onUpdate(() => {
    const eyes = area.game.player.head();
    truck.visible = truck.position.distanceToSquared(eyes) < 58 ** 2;
    for (const { mesh, body } of area.physics.props) if (body.isEnabled()) mesh.visible = mesh.position.distanceToSquared(eyes) < SEEN * SEEN;
  });
  addEdges(area);
  // The mammoth's note goes on into the morning. The birds begin after it, and Bev's bugle after them.
  if (wakeup && area.progress.marked('dream.woke')) void area.wait(1.8).then(() => addSounds(area, wind, dark));
  else addSounds(area, wind, dark);
  addWayOut(area, truck, dark);
  addExamined(area, placed.places['office 0'], dark);
  night?.fall(area.game.player.rig);

  if (dark) {
    area.note('checkin', 'Check in at the campground office.');
    void area.wait(3).then(() => area.remark('arrive'));
    return;
  }
  if (!area.has('campers.odd')) area.note('camp_locker', 'Tent sites 9 and 10: get the food locker open.');
  void area.wait(2).then(() => { if (back) area.remark('theo_gone'); else if (!wakeup && !area.has('campers.odd')) area.remark('morning'); });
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

function addWayOut(area: Area, truck: ReturnType<typeof parkTruck>, dark: boolean) {
  let leaving = false;
  const leave = () => {
    if (leaving) return;
    if (dark) return area.remark('not_yet_night');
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
