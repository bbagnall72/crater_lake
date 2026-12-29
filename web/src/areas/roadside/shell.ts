import { LinearFilter, Mesh, Vector3, type PointLight } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Area } from '../../engine/area';
import { loadPictures } from '../../engine/art';
import type { Daylight } from '../../engine/paint';
import { PICTURES } from './pictures';
import model from './art/shack.glb?url';
import day from './art/shack-day.webp?url';
import room from './art/shack-room.webp?url';
import bulbMap from './art/shack-lamp.webp?url';

const [{ scene }, maps] = await Promise.all([
  new GLTFLoader().loadAsync(model),
  loadPictures({ day, room, bulbMap }, ['day', 'room', 'bulbMap']),
]);
for (const map of Object.values(maps)) {
  map.channel = 1;
  map.generateMipmaps = false;
  map.minFilter = LinearFilter;
}

/** The lamp's map is baked at rest. Approximate swing by the ratio of the two squared distances. */
export function addShell(area: Area, daylight: Daylight) {
  const { lamp, bulb, strength } = area.find<{ lamp: PointLight; bulb: Mesh; strength: number }>('shack_lamp');
  const rest = bulb.getWorldPosition(new Vector3());
  const current = rest.clone();
  const power = { value: lamp.intensity / strength };
  // Small contact shadows for loose objects on the floor and porch.
  const contacts = Array.from({ length: 8 }, () => new Vector3());
  area.onUpdate(() => {
    let count = 0;
    for (const prop of area.physics.props) {
      const p = prop.mesh.position;
      if (prop.held || !prop.mesh.parent || p.y < .29 || p.y > .56 || p.x < 8.6 || p.x > 15.8 || p.z < -10.2 || p.z > -2.65) continue;
      contacts[count++].copy(p);
      if (count === contacts.length) break;
    }
    while (count < contacts.length) contacts[count++].set(0, 0, 0);
    power.value = lamp.intensity / strength;
    if (power.value) bulb.getWorldPosition(current);
  });
  for (const name of ['Inside', 'Outside']) {
    const inside = name === 'Inside';
    const mesh = scene.getObjectByName(name)!.clone() as Mesh;
    const material = daylight.paint({ map: PICTURES.boards, lightMap: inside ? maps.room : maps.day });
    material.customProgramCacheKey = () => 'shack' + name;
    // The tin sheets use U coordinates shifted by ten repeats so both surfaces share a draw.
    // Lightmaps store the square root of irradiance to retain detail in deep shadows.
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, {
        tin: { value: PICTURES.tin }, bulbMap: { value: maps.bulbMap }, power,
        contacts: { value: contacts }, rest: { value: rest }, current: { value: current },
      });
      shader.vertexShader = 'varying vec3 place;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nplace = position;');
      shader.fragmentShader = `
        varying vec3 place;
        uniform sampler2D tin, bulbMap;
        uniform vec3 rest, current, contacts[8];
        uniform float power;
        ${shader.fragmentShader}`
        .replace('#include <map_fragment>', `
          if (vMapUv.x > 9.0) {
            vec3 metal = texture2D(tin, vMapUv).rgb;
            diffuseColor.rgb *= mix(metal, vec3(0.48,0.49,0.5),0.36);
          } else {
            vec3 wood = texture2D(map,vMapUv).rgb;
            ${inside ? `
            diffuseColor.rgb *= wood * vec3(1.44, 0.94, 0.58);` : `
            // Compress the range of the silvered boards while retaining the grain.
            float foot = smoothstep(0.03, 0.85, place.y);
            float eaves = smoothstep(2.05, 2.76, place.y) * (1.0 - smoothstep(2.76, 3.1, place.y));
            diffuseColor.rgb *= mix(wood, vec3(0.18, 0.135, 0.095), 0.33)
              * (0.44 + 0.56 * foot) * (1.0 - 0.37 * eaves);`}
          }`)
        .replace('lightMapTexel.rgb * lightMapIntensity * RECIPROCAL_PI', `lightMapTexel.rgb * lightMapTexel.rgb * ${inside ? '3.2 + mix(0.093,0.072,step(13.1,place.x))' : '2.18 + 0.038'}`)
        .replace('#include <aomap_fragment>', `
          ${inside ? `
          vec3 a = place - rest, b = place - current;
          vec3 glow = texture2D(bulbMap, vLightMapUv).rgb;
          reflectedLight.indirectDiffuse += glow * glow * 3.4 * power * (0.4 + dot(a,a)) / (0.4 + dot(b,b));` : ''}
          if (place.y > 0.26 && place.y < 0.32) {
            float shade = 0.0;
            for (int i=0; i<8; i++) {
              vec3 d = place - contacts[i];
              d.y *= 0.5;
              shade = max(shade, 1.0 - dot(d,d)*38.0);
            }
            reflectedLight.indirectDiffuse *= 1.0 - 0.52*shade*shade;
          }`);
    };
    mesh.material = material;
    area.scene.add(mesh);
  }
}
