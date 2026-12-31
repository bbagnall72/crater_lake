import {
  CircleGeometry,
  Color,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  SphereGeometry,
  Vector3,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Area } from '../engine/area';
import url from '../art/golfCarts.glb?url';
import { HAZE } from './metal';

const fleet = new GLTFLoader().loadAsync(url).then(({ scene }) => {
  scene.traverse((o) => {
    if (o instanceof Mesh) {
      o.material.envMap = HAZE;
      o.material.envMapIntensity = o.material.metalness ? 1 : 0.36;
    }
  });
  return scene;
});

function driver(parent: Group, sun: boolean) {
  const parts: SphereGeometry[] = [];
  const skin = 0xe3b58e,
    shirt = sun ? 0x527fa3 : 0x518779,
    pants = 0x424454;
  const z = sun ? -0.26 : -0.14;
  function oval(color: number, x: number, y: number, depth: number, w: number, h: number, d: number) {
    const shape = new SphereGeometry(1, 9, 6);
    shape.scale(w, h, d);
    shape.translate(x, y, depth);
    const shade = new Color(color);
    const position = shape.getAttribute('position');
    const colors = position.clone();
    for (let i = 0; i < colors.count; i++) colors.setXYZ(i, shade.r, shade.g, shade.b);
    shape.setAttribute('color', colors);
    parts.push(shape);
  }
  oval(shirt, 0, 1.035, z, 0.214, 0.3, 0.135);
  oval(skin, 0, 1.343, z + 0.03, 0.109, 0.146, 0.119);
  oval(0x443328, 0, 1.415, z, 0.117, 0.095, 0.125);
  oval(skin, 0, 1.34, z + 0.146, 0.022, 0.026, 0.024);
  const arms: ((angle: number) => void)[] = [];
  for (const s of [-1, 1]) {
    oval(0x372827, s * 0.042, 1.37, z + 0.14, 0.009, 0.012, 0.008);
    oval(pants, s * 0.125, sun ? 0.858 : 0.849, z + 0.15, 0.091, 0.092, 0.239);
    oval(pants, s * 0.125, 0.59, z + 0.34, 0.071, 0.293, 0.076);
    oval(0x392f27, s * 0.125, sun ? 0.353 : 0.307, z + 0.391, 0.074, 0.06, 0.132);
    const shoulder = new Vector3(s * 0.18, 1.155, z + 0.045);
    const hand = new Mesh(new SphereGeometry(0.048, 8, 5), new MeshStandardMaterial({ color: skin }));
    const sleeve = new Mesh(new SphereGeometry(1, 8, 5), new MeshStandardMaterial({ color: shirt }));
    parent.add(hand, sleeve);
    arms.push((angle: number) => {
      const pivot = sun ? 0.929 : 0.89;
      hand.position.set(s * (sun ? 0.29 : 0.19), sun ? 0.976 : 1.037, (sun ? 0.108 : 0.255) - pivot);
      hand.position.applyAxisAngle(Object3D.DEFAULT_UP, angle);
      hand.position.z += pivot;
      sleeve.position.lerpVectors(shoulder, hand.position, 0.5);
      sleeve.scale.set(0.062, 0.062, shoulder.distanceTo(hand.position) * 0.55);
      sleeve.lookAt(parent.localToWorld(hand.position.clone()));
    });
  }
  parent.add(new Mesh(mergeGeometries(parts), new MeshStandardMaterial({ vertexColors: true })));
  return (a: number) => arms.forEach((move) => move(a));
}

/** Facing +Z. Keep the traffic nonblocking until a drivable cart needs these hulls. */
export function golfCart(area: Area, sun: boolean, occupied = false) {
  const cart = area.group();
  cart.visible = false;
  const prefix = sun ? 'Sun' : 'Rose';
  const near = new Group(),
    far = new Group();
  cart.add(near, far);
  const arms = occupied ? driver(cart, sun) : undefined;
  const shadow = new Mesh(
    new CircleGeometry(1, 18),
    new MeshBasicMaterial({
      color: 0x201811,
      transparent: true,
      opacity: 0.31,
      depthWrite: false,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.scale.set(0.62, 1.17, 1);
  shadow.position.y = 0.018;
  cart.add(shadow);
  const unit = 2.4 / 310;
  const axleOffset = (sun ? 63 : 69) * unit;
  const wheelbase = (sun ? 183 : 184) * unit;
  const track = (sun ? 52 : 53) * unit;
  const pairs: InstancedMesh[] = [];
  const wheelMatrix = new Matrix4();
  let angle = 0, distance = 0, turn = 0, frontDistance = 0;
  let front: Object3D | undefined;
  const steer = new Group();
  near.add(steer);
  function pose() {
    steer.rotation.y = angle;
    if (front) front.rotation.x = frontDistance / ((sun ? 29 : 23) * unit);
    for (const pair of pairs) {
      for (let i = 0; i < 2; i++) {
        const x = i === 0 ? track : -track;
        const spin = (distance - x * turn) / ((sun ? 29 : 25) * unit);
        pair.setMatrixAt(i, wheelMatrix.makeRotationX(spin).setPosition(x, 0, 0));
      }
      pair.instanceMatrix.needsUpdate = true;
    }
  }
  // Complementary coverage keeps depth writes and avoids a translucent double image.
  const fade = { value: 0 };
  function paint(source: MeshStandardMaterial, distant: boolean) {
    const material = source.clone();
    material.customProgramCacheKey = () => distant ? 'cartFar' : 'cartNear';
    material.onBeforeCompile = (shader) => {
      shader.uniforms.cartFade = fade;
      shader.fragmentShader = 'uniform float cartFade;\n' + shader.fragmentShader.replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
         float pixel = fract(52.982 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711, .00584))));
         if (pixel ${distant ? '>=' : '<'} cartFade) discard;`,
      );
    };
    return material;
  }
  void fleet.then((scene) => {
    cart.visible = true;
    steer.position.copy(scene.getObjectByName(prefix + 'Steer')!.position);
    for (const source of scene.children) {
      if (!source.name.startsWith(prefix) || source.name.endsWith('Right')) continue;
      const axle = source.name.endsWith('Left');
      const part = new Group();
      part.name = source.name;
      part.position.copy(source.position);
      if (axle) part.position.x = 0;
      source.traverse((mesh) => {
        if (!(mesh instanceof Mesh)) return;
        const material = paint(mesh.material, part.name.endsWith('Far'));
        if (axle) {
          const pair = new InstancedMesh(mesh.geometry, material, 2);
          pairs.push(pair);
          part.add(pair);
        } else part.add(new Mesh(mesh.geometry, material));
      });
      if (part.name.endsWith('Front')) front = part;
      if (/Front|Steer/.test(part.name)) {
        part.position.sub(steer.position);
        steer.add(part);
      } else (part.name.endsWith('Far') ? far : near).add(part);
    }
    pose();
  });
  arms?.(0);
  area.onUpdate(() => {
    fade.value = Math.max(0, Math.min(1, (cart.position.distanceTo(area.game.player.head()) - 21) / 4));
    far.visible = fade.value > 0;
    near.visible = fade.value < 1;
  });
  return {
    cart,
    axleOffset,
    wheelbase,
    playerInPath() {
      const head = area.game.player.head();
      const dx = head.x - cart.position.x, dz = head.z - cart.position.z;
      const sin = Math.sin(cart.rotation.y), cos = Math.cos(cart.rotation.y);
      const ahead = dx * sin + dz * cos;
      return Math.abs(dx * cos - dz * sin) < 1.05 && ahead > -1.2 && ahead < 1.85;
    },
    colliders: [
      { box: [1.1, 0.75, 1.24], at: [0, 0.51, -0.52] },
      { box: [0.62, 0.58, 1.1], at: [0, 0.35, 0.62] },
    ],
    steer(a: number) {
      if (angle !== a) {
        angle = a;
        pose();
        arms?.(a);
      }
    },
    roll(metres: number) {
      distance += metres;
      turn += metres * Math.tan(angle) / wheelbase;
      frontDistance += metres / Math.cos(angle);
      pose();
    },
  };
}
