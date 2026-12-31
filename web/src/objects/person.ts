import { AnimationMixer, Frustum, LoopOnce, Matrix4, MeshBasicMaterial, SkinnedMesh, Sphere, Vector3, type AnimationAction, type Bone, type Group, type Object3D, type PointLight } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { Area } from '../engine/area';
import type { Figure } from '../engine/parts/character';
import { personDetail } from './personDetail';
import actions from './people_actions.glb?url';

const castSize = new WeakMap<Area, number>();
const loader = new GLTFLoader();
const load = (url: string) => loader.loadAsync(url);
const cache = new Map<string, ReturnType<typeof load>>();
function asset(url: string) {
  if (!cache.has(url)) cache.set(url, load(url));
  return cache.get(url)!;
}

type Motion = 'idle' | 'walk' | 'fish' | 'reel' | 'sit' | 'sit_idle' | 'sit_down' | 'wave' | 'point' | 'talk' | 'look' | 'roast' | 'welcome';

/** Pass drawn to area.character. A scripted action takes priority until released. */
export function person(area: Area, url: string, seated = false, night = false, options: {
  lowDetail?: readonly number[];
  scale?: number;
  phase?: number;
  reach?: number;
  firelight?: PointLight | null;
  followSpeaker?: boolean;
  gazeRange?: number;
  paint?: (material: MeshBasicMaterial) => void;
  onReady?: (root: Object3D) => (time: number) => void;
} = {}) {
  let requested: Motion | undefined;
  function drawn(anchor: Bone, body: Group): Figure {
    const index = castSize.get(area) ?? 0;
    castSize.set(area, index + 1);
    const phase = options.phase ?? (index + 1) * 0.73;
    const blinkPeriod = 3.7 + (index * 0.37) % 1.6;
    anchor.position.set(0, seated ? 1.11 : 1.64 * (options.scale ?? 1), seated ? -0.16 : 0);
    body.add(anchor);
    let tick: Figure['update'] | undefined;
    void Promise.all([asset(url), asset(actions)]).then(([model, library]) => {
      const root = clone(model.scene);
      root.scale.setScalar(options.scale ?? 1);
      const pose = options.onReady?.(root);
      const mixer = new AnimationMixer(root);
      const clips = new Map(library.animations.map(clip => [clip.name, mixer.clipAction(clip)]));
      const head = root.getObjectByName('head')!;
      const shoulder = root.getObjectByName('shoulderR')!;
      const restHeight = shoulder.position.y;
      const animated = head.quaternion.clone();
      let cloth!: MeshBasicMaterial;
      let skin!: SkinnedMesh;
      root.traverse(o => {
        if (!(o instanceof SkinnedMesh)) return;
        skin = o;
        cloth = new MeshBasicMaterial({ map: o.material.map, color: night ? 0xb7b2bb : 0xffffff, side: o.material.side });
        options.paint?.(cloth);
        o.material = cloth;
        o.frustumCulled = false;
      });
      const detail = options.lowDetail && personDetail(skin, cloth, options.lowDetail);
      root.visible = false;
      body.add(root);
      const bounds = new Sphere(new Vector3(), options.reach ?? 1.15);
      const view = new Frustum(), matrix = new Matrix4(), eyes = new Vector3();
      if (detail) {
        // Include the reach of animated arms and legs in the renderer's frustum test.
        skin.boundingSphere = new Sphere(new Vector3(0, seated ? 0.7 : 0.9, 0), bounds.radius);
        skin.frustumCulled = true;
      }
      let current: AnimationAction | undefined;
      let yaw = 0, pitch = 0;
      tick = (dt, time, state) => {
        const camera = area.game.player.camera;
        camera.getWorldPosition(eyes);
        body.getWorldPosition(bounds.center);
        bounds.center.y += seated ? 0.7 : 0.9;
        if (!detail) view.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
        const distance = eyes.distanceToSquared(bounds.center);
        // The renderer tests the bounds against both XR eyes. The flat camera's frustum can miss one of them.
        root.visible = detail ? true : distance <= 1600 && view.intersectsSphere(bounds);
        if (!root.visible) return;
        detail && detail(Math.sqrt(distance));
        // The atlas already includes shading. Match the changing intensity of the nearby fire.
        if (options.firelight) {
          const light = options.firelight.intensity;
          cloth.color.setRGB(0.32 + 0.06 * light, 0.28 + 0.026 * light, 0.24 + 0.011 * light);
        }
        const motion = requested ?? (seated ? 'sit_idle' : state.walking ? 'walk' : state.speaking ? 'talk' : 'idle');
        const next = clips.get(motion)!;
        if (current !== next) {
          next.reset().play();
          next.time = motion === 'idle' || motion === 'sit_idle' || motion === 'walk'
            ? phase % next.getClip().duration : options.phase ?? 0;
          if (motion === 'sit_down') {
            next.setLoop(LoopOnce, 1);
            next.clampWhenFinished = true;
          }
          if (current) next.crossFadeFrom(current, 0.22, false);
          current = next;
        }
        next.timeScale = motion === 'walk' ? state.walking / 1.1 || 1
          : motion === 'idle' || motion === 'sit_idle' ? 0.94 + (index * 0.047) % 0.15 : 1;
        head.quaternion.copy(animated);
        mixer.update(dt);
        animated.copy(head.quaternion);
        pose?.(next.time);
        const speaker = options.followSpeaker && area.game.dialogue.speaker;
        if (speaker && !state.speaking) speaker.head.getWorldPosition(eyes);
        body.worldToLocal(eyes).sub(anchor.position);
        const near = eyes.lengthSq() < (options.gazeRange ?? 4) ** 2 && motion !== 'point';
        const ease = 1 - Math.exp(-5 * dt);
        const limit = Math.PI / 3;
        yaw += ((near ? Math.max(-limit, Math.min(limit, Math.atan2(eyes.x, eyes.z))) : head.rotation.y) - yaw) * ease;
        pitch += ((near ? -Math.atan2(eyes.y, Math.hypot(eyes.x, eyes.z)) * 0.65 : 0) - pitch) * ease;
        head.rotation.y = yaw;
        head.rotation.x += pitch;
        const shapes = skin.morphTargetInfluences!, keys = skin.morphTargetDictionary!;
        shapes[keys.relax] = 1 - Math.min(1, Math.max(0, shoulder.position.y - restHeight) / 0.032);
        shapes[keys.blink] = Math.max(0, 1 - Math.abs((time + index * 1.31) % blinkPeriod - 2) * 11);
        shapes[keys.mouth] = state.speaking ? area.game.dialogue.loudness(time) : 0;
      };
    });
    return { update(dt, time, state) { tick?.(dt, time, state); } };
  }
  return { drawn, play(motion?: Motion) { requested = motion; } };
}
