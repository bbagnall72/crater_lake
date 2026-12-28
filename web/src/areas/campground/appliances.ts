import { Mesh, Vector3, type MeshStandardMaterial, type Object3D } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Area, V3 } from '../../engine/area';
import { litPaint } from '../../engine/paint';
import { FLOOR } from './models/office';
import type { Night } from './night';
import model from './art/appliances.glb?url';

const { scene } = await new GLTFLoader().loadAsync(model);
const models = Object.fromEntries(['freezer', 'cabinet', 'door'].map((name) => {
  const mesh = scene.getObjectByName(name) as Mesh;
  mesh.geometry.setAttribute('gloss', mesh.geometry.getAttribute('_gloss'));
  return [name, mesh];
}));

export function addAppliances(area: Area, office: Object3D, night?: Night) {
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
  if (!night) freezerPaint.color.setRGB(0.82, 0.81, 0.77);
  freezerPaint.vertexColors = fridgePaint.vertexColors = false;
  night?.lightOffice(fridgePaint);

  const freezer = area.group([-2.98, FLOOR, 4.24], 0, office);
  const cabinet = area.group([2.31, FLOOR, 2.99], 180, office);
  const doorPin: V3 = [0.35, 0, 0.018];
  const door = area.hinge({
    name: 'refrigerator_door', parent: cabinet, at: doorPin, axis: 'y', degrees: 100,
    handle: [-0.548, 0.992, 0.118], outward: [0, 0, 1], heavy: 0.21,
    sounds: { start: 'pull', close: 'door_shut' },
  });
  const mount = (name: string, parent: Object3D, paint: typeof freezerPaint, offset?: V3) => {
    const draw = new Mesh(models[name].geometry, paint);
    draw.name = name;
    if (offset) draw.position.set(...offset).negate();
    parent.add(draw);
  };
  mount('freezer', freezer, freezerPaint);
  mount('cabinet', cabinet, fridgePaint);
  mount('door', door.part, fridgePaint, doorPin);

  area.surface = 'metal';
  area.block({ parent: freezer, box: [1.115, 0.94, 0.735], at: [0, 0.47, 0] });
  const block = (box: V3, at: V3) => area.block({ parent: cabinet, box, at });
  block([0.67, 1.52, 0.053], [0, 0.782, -0.552]);
  for (const side of [-1, 1]) block([0.07, 1.5, 0.558], [side * 0.31, 0.78, -0.277]);
  block([0.61, 0.32, 0.566], [0, 0.16, -0.277]);
  block([0.61, 0.419, 0.57], [0, 1.343, -0.282]);
  for (const y of [0.563, 0.733]) block([0.53, 0.014, 0.39], [0, y - 0.001, -0.304]);
  const doorBlock = (box: V3, [x, y, z]: V3) => area.block({ parent: door.part, box, at: [x - doorPin[0], y, z - doorPin[2]] });
  doorBlock([0.677, 1.507, 0.103], [0, 0.789, 0.048]);
  doorBlock([0.222, 0.035, 0.033], [-0.162, 0.992, 0.12]);
  for (const [x, y, w] of [[-0.135, 1.311, 0.23], [0.13, 1.311, 0.23], [0.13, 1.139, 0.23],
    [0, 0.938, 0.518], [0, 0.639, 0.518], [0, 0.277, 0.518]]) {
    doorBlock([w, 0.061, 0.087], [x, y, -0.063]);
  }
  area.surface = 'earth';

  const light = area.lamp([0, 1.418, -0.096], { parent: cabinet, color: 0xffe7b2, reach: 1.17, strength: 0 });
  const freezerHum = area.loop('lamp_buzz', freezer, 1.25);
  const fridgeHum = area.loop('lamp_buzz', cabinet, 1.1);
  const near = cabinet.getWorldPosition(new Vector3());
  area.onUpdate(() => {
    const inRange = area.game.player.head().distanceToSquared(near) < 26 ** 2;
    freezer.visible = cabinet.visible = inRange;
    light.intensity = inRange && door.value > 0.009 ? 1.24 : 0;
    freezerHum.set(0.075, 0.68);
    fridgeHum.set(0.065, 0.61);
  });
}
