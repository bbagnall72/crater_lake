import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { AnimationMixer, Group, MeshBasicMaterial, SkinnedMesh, type AnimationAction } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import model from './art/widow.glb?url';

export const widowUV = (x: number, y: number, w = 1, h = 1) => (u: number, v: number): [number, number] =>
  [(x + 0.5 + (w - 1) * u) / 1024, 1 - (y + 0.5 + (h - 1) * (1 - v)) / 1024];

export type Camper = 'widow' | 'neighbor';
// The people of OpenGame are not in the repository (tools/opengame). Where they are missing, the widow as we drew her dances in both.
const fetched = import.meta.glob<string>('../../objects/opengame/*.glb', { query: '?url', import: 'default', eager: true });
const file = (name: string): string | undefined => fetched[`../../objects/opengame/${name}.glb`];
/** How tall each is next to the 1.8 m of every OpenGame person, and what they do. The second move comes back now and then. */
const CAST: Record<Camper, { scale: number; moves: [string, string?] }> = {
  widow: { scale: 0.9, moves: ['move_swing_dance'] },
  neighbor: { scale: 0.97, moves: ['move_breathing_idle', 'move_laughing'] },
};
/** Seconds: he laughs this long, once in so many. */
const [LAUGH, ROUND, BLEND] = [9.7, 34, 0.7];

const loader = new GLTFLoader();
const loading = Object.fromEntries((Object.keys(CAST) as Camper[]).map((who) => {
  const moves = CAST[who].moves.map((name) => file(name!));
  const person = file(who);
  const files = person && moves.every(Boolean) ? [person, ...moves as string[]] : [model];
  return [who, Promise.all(files.map((url) => loader.loadAsync(url)))];
})) as Record<Camper, Promise<Awaited<ReturnType<typeof loader.loadAsync>>[]>>;

export function widowFigure(who: Camper) {
  const mesh = new Group();
  const material = new MeshBasicMaterial();
  let mixer: AnimationMixer | undefined;
  let laugh: AnimationAction | undefined, rest: AnimationAction;
  void loading[who].then(([{ scene: source, animations }, ...moves]) => {
    const scene = clone(source);
    scene.traverse((part) => {
      if (part instanceof SkinnedMesh) {
        material.map = part.material.map;
        material.vertexColors = !!part.geometry.attributes.color;
        material.needsUpdate = true;
        part.material = material;
        part.frustumCulled = false;
      }
    });
    if (moves.length) scene.scale.setScalar(CAST[who].scale);
    mesh.add(scene);
    mixer = new AnimationMixer(scene);
    rest = mixer.clipAction((moves[0]?.animations ?? animations)[0]).play();
    laugh = moves[1] && mixer.clipAction(moves[1].animations[0]).play();
  });
  return {
    mesh, material,
    dance(t: number) {
      if (laugh) {
        const into = ((t + 20) % ROUND) - (ROUND - LAUGH);
        const weight = Math.max(0, Math.min(1, into / BLEND, (LAUGH - into) / BLEND));
        laugh.setEffectiveWeight(weight);
        rest.setEffectiveWeight(1 - weight);
      }
      mixer?.setTime(t);
    },
  };
}
