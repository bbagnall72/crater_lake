import { Fog, Group, Vector3 } from 'three';
import type { Area } from '../../engine/area';
import type { Panel } from '../../engine/text';

const ROCK = 0x55564f;
const CROW = 0x17171b;

/** The road itself: asphalt, banks too high to leave, and forest. */
export function buildRoad(area: Area) {
  // Ground past the end of the usual slab, out to the lake.
  area.solid({ box: [300, 1, 160], at: [0, -0.5, -230], color: 0x4f5848 });
  area.decor({ box: [5, 0.02, 290], at: [0, 0.003, 15], color: 0x55534f });
  for (let z = 150; z > -120; z -= 9) area.decor({ box: [0.12, 0.01, 2], at: [0, 0.02, z], color: 0xc9b86a });
  for (const x of [-5.4, 5.4]) area.solid({ box: [0.8, 1.3, 270], at: [x, 0.65, 25], color: ROCK });
  const trees: [number, number][] = [];
  for (let i = 0; i < 260; i++) {
    const z = 158 - (i % 130) * 2.1;
    trees.push([(i < 130 ? -1 : 1) * (7.5 + ((i * 5.7) % 9)), z - ((i * 3.1) % 1.6)]);
  }
  area.trees(trees, { color: 0x2f3b34, solid: false });
}

/** The same signpost three times, with the same bullet hole. It says something else once you have gone by. */
export function signPost(area: Area, z: number, first: string, after: string): Panel & { flip(): void } {
  area.decor({ box: [0.12, 1.5, 0.12], at: [3.2, 0.75, z], color: 0x6a5a45 });
  const look = { at: [3.2, 1.75, z + 0.08] as [number, number, number], turn: -15, width: 1.5, height: 0.6, paper: '#2d5a3c', line: 0.18, centred: true };
  const panel = area.sign(look, first);
  area.decor({ ball: 0.025, at: [3.72, 1.94, z - 0.04], color: 0x101010 });
  return Object.assign(panel, { flip: () => panel.write(after) });
}

/** A fence full of crows. All of them look at the same thing at the same moment. */
export function crows(area: Area, z: number, watch: () => Vector3 | null) {
  area.decor({ box: [0.08, 0.08, 9], at: [-3.6, 1.05, z], color: 0x6a5a45 });
  for (const end of [-4.4, 0, 4.4]) area.decor({ box: [0.1, 1.05, 0.1], at: [-3.6, 0.52, z + end], color: 0x6a5a45 });
  const birds: Group[] = [];
  for (let i = 0; i < 8; i++) {
    const bird = area.group([-3.6, 1.2, z - 3.9 + i * 1.1]);
    area.decor({ parent: bird, ball: 0.11, at: [0, 0, 0], color: CROW });
    area.decor({ parent: bird, box: [0.05, 0.05, 0.18], at: [0, 0.08, 0.12], color: 0x8a7440 });
    birds.push(bird);
  }
  area.onUpdate(() => {
    const at = watch();
    for (const bird of birds) {
      if (at) bird.rotation.y = Math.atan2(at.x - bird.position.x, at.z - bird.position.z);
      else bird.rotation.y = 0;
    }
  });
}

/** The lake, perfectly round, with the lit town along its shores. Hidden in the fog until `clear`. */
export function lake(area: Area) {
  const centre = new Vector3(0, 0, -205);
  // Tipped a little toward the road, so that the whole circle can be seen from the cab.
  const [radius, tip] = [52, 8];
  const rise = Math.tan((tip * Math.PI) / 180);
  area.decor({ cylinder: [radius, 0.1], at: [centre.x, radius * rise, centre.z], turn: [tip, 0, 0], color: 0x3b7f99, glow: 0.6 });
  for (let i = 0; i < 24; i++) {
    const turn = (i * Math.PI) / 12 + 0.13;
    const [x, z] = [centre.x + Math.sin(turn) * 56, centre.z + Math.cos(turn) * 56];
    if (Math.abs(x) < 10 && z > centre.z) continue;
    const ground = Math.max(0, (centre.z + radius - z) * rise);
    const height = 2 + (i % 3) * 0.6;
    area.decor({ box: [3.2, height + ground, 3], at: [x, (height + ground) / 2, z], color: 0x3d3c44 });
    area.decor({ box: [0.9, 0.8, 0.1], at: [x, ground + height - 0.8, z + 1.56], color: 0xffd98a, glow: 1 });
  }
  const fog = area.scene.fog as Fog;
  let cleared = false;
  return () => {
    if (cleared) return;
    cleared = true;
    const [near, far] = [fog.near, fog.far];
    void area.animate(5, (part) => {
      fog.near = near + (90 - near) * part;
      fog.far = far + (330 - far) * part;
    });
  };
}
