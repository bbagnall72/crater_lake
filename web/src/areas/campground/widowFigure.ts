import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { AnimationMixer, Group, MeshBasicMaterial, SkinnedMesh } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import model from './art/widow.glb?url';

export const widowUV = (x: number, y: number, w = 1, h = 1) => (u: number, v: number): [number, number] =>
  [(x + 0.5 + (w - 1) * u) / 1024, 1 - (y + 0.5 + (h - 1) * (1 - v)) / 1024];

const loading = new GLTFLoader().loadAsync(model);

export function widowFigure() {
  const mesh = new Group();
  const material = new MeshBasicMaterial({ vertexColors: true });
  let mixer: AnimationMixer | undefined;
  void loading.then(({ scene: source, animations }) => {
    const scene = clone(source);
    scene.traverse((part) => {
      if (part instanceof SkinnedMesh) {
        material.map = part.material.map;
        part.material = material;
        part.frustumCulled = false;
      }
    });
    mesh.add(scene);
    mixer = new AnimationMixer(scene);
    mixer.clipAction(animations[0]).play();
  });
  return { mesh, material, dance(t: number) { mixer?.setTime(t); } };
}
