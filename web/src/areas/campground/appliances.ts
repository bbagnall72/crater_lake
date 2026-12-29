import { Mesh, Vector3, type MeshStandardMaterial, type Object3D } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Area, V3 } from '../../engine/area';
import { litPaint } from '../../engine/paint';
import { type SwingBox } from '../../engine/parts/swing';
import { FLOOR, OFFICE_ROOM } from './models/office';
import type { Night } from './night';
import model from './art/appliances.glb?url';

const { scene } = await new GLTFLoader().loadAsync(model);
const models = Object.fromEntries(['freezer', 'cabinet', 'cabinet_inside', 'door', 'door_inside', 'left_lid', 'right_lid', 'ice_door'].map((name) => {
  const mesh = scene.getObjectByName(name) as Mesh;
  mesh.geometry.setAttribute('gloss', mesh.geometry.getAttribute('_gloss'));
  return [name, mesh];
}));

export function addAppliances(area: Area, office: Object3D, doorOpening: () => number, night?: Night) {
  const atlas = (models.freezer.material as MeshStandardMaterial).map!;
  const freezerPaint = litPaint(atlas, night ? 0.21 : 0.85);
  const fridgePaint = litPaint(atlas, night ? 0.31 : 0.79);
  const reflection = new Vector3(0.39, 0.42, -0.82).transformDirection(office.matrixWorld);
  const paintSky = fridgePaint.onBeforeCompile;
  // A broad reflection catches the rolled enamel and a tighter highlight catches the chrome.
  fridgePaint.onBeforeCompile = (shader, renderer) => {
    paintSky.call(fridgePaint, shader, renderer);
    shader.uniforms.applianceReflection = { value: reflection };
    shader.uniforms.applianceLight = { value: night ? 0.32 : 1 };
    shader.fragmentShader = `uniform vec3 applianceReflection; uniform float applianceLight;
` + shader.fragmentShader.replace(
      '#include <opaque_fragment>', `
        vec3 reflected = reflect(normalize(vPlace - cameraPosition), normalize(vFacing));
        float facingLight = max(dot(reflected, applianceReflection), 0.0);
        float enamel = smoothstep(0.40, 0.64, vGloss) * (1.0 - smoothstep(0.68, 0.85, vGloss));
        float chrome = smoothstep(0.70, 0.88, vGloss);
        outgoingLight += vec3(0.82, 0.94, 1.0) * applianceLight *
          (enamel * 0.46 * pow(facingLight, 6.0) + chrome * (0.10 + 0.42 * pow(facingLight, 13.0)));
        #include <opaque_fragment>`,
    );
  };
  fridgePaint.customProgramCacheKey = () => 'refrigerator reflection';
  if (!night) freezerPaint.color.setRGB(0.96, 0.95, 0.92);
  freezerPaint.vertexColors = fridgePaint.vertexColors = false;
  night?.lightOffice(fridgePaint);

  const freezer = area.group([-2.98, FLOOR, 4.24], 0, office);
  const cabinet = area.group([2.31, FLOOR, 2.99], 180, office);
  const doorPin: V3 = [0.35, 0, 0.018];
  const doorLeaf: SwingBox = { box: [0.677, 1.507, 0.103], at: [-doorPin[0], 0.789, 0.048 - doorPin[2]] };
  const doorAttachments: SwingBox[] = [
    { box: [0.222, 0.035, 0.033], at: [-0.162 - doorPin[0], 0.992, 0.12 - doorPin[2]] },
    ...[[-0.135, 1.311, 0.23], [0.13, 1.311, 0.23], [0.13, 1.139, 0.23],
      [0, 0.938, 0.518], [0, 0.639, 0.518], [0, 0.277, 0.518]].map(([x, y, w]): SwingBox => ({
      box: [w, 0.061, 0.087], at: [x - doorPin[0], y, -0.063 - doorPin[2]],
    })),
  ];
  const door = area.hinge({
    name: 'refrigerator_door', parent: cabinet, at: doorPin, axis: 'y', degrees: 100,
    handle: [-0.548, 0.992, 0.118], outward: [0, 0, 1], heavy: 0.21,
    sounds: { start: 'pull', close: 'door_shut', open: 'thud' },
    swing: { ...doorLeaf, attachments: doorAttachments,
      massAt: [-0.35, 0.789, 0.030], pin: [-0.032, 1, -0.005], inertia: 0.15, drag: 0.62, maxSpeed: 2.8,
      seal: { degrees: 9, pull: 2.7 } },
  });
  const mount = (name: string, parent: Object3D, paint: typeof freezerPaint, offset?: V3) => {
    const draw = new Mesh(models[name].geometry, paint);
    draw.name = name;
    if (offset) draw.position.set(...offset).negate();
    parent.add(draw);
    return draw;
  };
  mount('freezer', freezer, freezerPaint);
  mount('cabinet', cabinet, fridgePaint);
  mount('door', door.part, fridgePaint, doorPin);
  const inside = [mount('cabinet_inside', cabinet, fridgePaint), mount('door_inside', door.part, fridgePaint, doorPin)];
  const icePin: V3 = [0, 1.219, -0.049];
  const iceLeaf: SwingBox = { box: [0.508, 0.214, 0.053], at: [0, 0.107, -0.009] };
  const iceDoor = area.hinge({
    name: 'refrigerator_ice_door', parent: cabinet, at: icePin, axis: 'x', degrees: 90,
    handle: [0.162, 0.174, 0.039], outward: [0, 0, 1], sounds: { close: 'latch', open: 'lid' },
    swing: { ...iceLeaf, massAt: [0, 0.107, 0], inertia: 0.028, drag: 2.6, seal: { degrees: 9, pull: 12 } },
  });
  inside.push(mount('ice_door', iceDoor.part, fridgePaint, icePin));
  door.meets(iceDoor);

  const freezerBlock = (box: V3, at: V3) => area.block({ parent: freezer, box, at });
  for (const [side, name] of [[-1, 'left_lid'], [1, 'right_lid']] as const) {
    const pin: V3 = [side * 0.01, 0.946, 0.004];
    const leaf: SwingBox = { box: [0.38, 0.044, 0.399], at: [side * 0.196, -0.002, 0] };
    const lid = area.hinge({
      name: `freezer_${side < 0 ? 'left' : 'right'}_lid`, parent: freezer, at: pin, axis: 'z', degrees: side * 85,
      grips: [[side * 0.327, 0.048, 0.013]], sounds: { open: 'thud', close: 'lid' },
      swing: { ...leaf, massAt: [side * 0.193, 0, 0], inertia: 0.053, drag: 4, push: false, maxSpeed: 2.25 },
    });
    mount(name, lid.part, freezerPaint, pin);
    area.block({ parent: lid.part, ...leaf });
  }

  area.surface = 'metal';
  freezerBlock([1.10, 0.23, 0.715], [0, 0.115, 0]);
  for (const side of [-1, 1]) {
    freezerBlock([0.17, 0.71, 0.715], [side * 0.465, 0.585, 0]);
    freezerBlock([0.80, 0.71, 0.18], [0, 0.585, side * 0.27]);
  }
  const block = (box: V3, at: V3) => area.block({ parent: cabinet, box, at });
  block([0.67, 1.52, 0.053], [0, 0.782, -0.552]);
  for (const side of [-1, 1]) block([0.07, 1.5, 0.558], [side * 0.31, 0.78, -0.277]);
  block([0.61, 0.32, 0.566], [0, 0.16, -0.277]);
  block([0.55, 0.064, 0.51], [0, 1.171, -0.273]);
  block([0.55, 0.066, 0.51], [0, 1.473, -0.273]);
  for (const side of [-1, 1]) block([0.050, 0.23, 0.435], [side * 0.24, 1.31, -0.29]);
  area.block({ parent: iceDoor.part, ...iceLeaf });
  for (const y of [0.563, 0.733]) block([0.53, 0.014, 0.39], [0, y - 0.001, -0.304]);
  for (const box of [doorLeaf, ...doorAttachments]) area.block({ parent: door.part, ...box });
  area.surface = 'earth';

  const light = area.lamp([0, 1.451, -0.095], { parent: cabinet, color: 0xffedd3, reach: 1.17, strength: 0 });
  light.decay = 1.05;
  const air = new Vector3();
  const wall = (head: Vector3, onDeck = false) => {
    office.worldToLocal(air.copy(head));
    const { outside, floor, ceiling } = OFFICE_ROOM;
    const margin = Math.min(outside - Math.abs(air.x), outside - Math.abs(air.z), air.y - floor, ceiling - air.y);
    // The chest freezer sits outside under the porch roof. Its back is just beyond the front wall.
    const across = onDeck ? outside - air.z : -margin;
    return Math.max(0, Math.min(1, 0.5 + across / 0.35)) * (1 - 0.35 * doorOpening());
  };
  compressor(area, 'freezer', area.group([0, 0.23, -0.35], 0, freezer), (head) => wall(head, true), 17, [78, 64, 86], [32, 26, 39], 0.97);
  compressor(area, 'fridge', area.group([0, 0.21, -0.57], 0, cabinet), wall, 2, [57, 71, 48], [25, 37, 29], 1);
  const near = cabinet.getWorldPosition(new Vector3());
  area.onUpdate(() => {
    const inRange = area.game.player.head().distanceToSquared(near) < 26 ** 2;
    freezer.visible = cabinet.visible = inRange;
    const open = door.value > 0.009;
    for (const draw of inside) draw.visible = open;
    light.visible = inRange && open;
    light.intensity = light.visible ? 0.59 : 0;
  });
}

/** The cycle runs even when the listener is across the campground. */
function compressor(area: Area, name: 'freezer' | 'fridge', from: Object3D, wall: (head: Vector3) => number,
  first: number, runs: number[], rests: number[], pitch: number) {
  const [reach, rolloff, loud] = [3, 5, 0.57];
  const hum = area.loop(`${name}_run`, from, reach, 0.14, rolloff);
  const at = from.getWorldPosition(new Vector3());
  let change = first;
  let cycle = 0;
  let on = false;
  let warmed = 0;
  let stopTransient = () => {};
  area.onLeave(() => stopTransient());
  area.onUpdate(() => {
    const head = area.game.player.head();
    const part = wall(head);
    if (area.time >= change) {
      on = !on;
      if (head.distanceToSquared(at) < 15 ** 2) {
        stopTransient();
        stopTransient = area.sound.play(on ? `${name}_start` : `${name}_stop`, from, pitch, loud, reach, undefined, rolloff, part);
      }
      if (on) {
        warmed = area.time + 0.34;
        change += runs[cycle];
      } else {
        change += rests[cycle];
        cycle = (cycle + 1) % runs.length;
      }
    }
    hum.set(on && area.time >= warmed ? loud : 0, pitch, part);
  });
}
