import { AdditiveBlending, BufferGeometry, Float32BufferAttribute, Mesh, ShaderMaterial, Vector3 } from 'three';
import type { Area } from '../../engine/area';
import { addWidowRoom, MUSIC } from './widowRoom';
import { NEIGHBOR, THINGS } from './layout';
import { panesOf } from './models/buildings';

/** Metres that the light of a window reaches over the wall around it. */
const SPILL = 0.55;
/** The cottages where a light is on, in a window or on the porch, by the number on their key: somebody lives there. */
export const OCCUPIED: Record<number, string> = { 1: 'cottage_red', 2: 'cottage_white', 3: 'cottage_yellow', 5: 'cottage_blue', 7: 'cottage_orange' };
/** Who is still up. */
const AWAKE: [name: string, number: number, /** Which of its windows, and how they are: 0 dark, 1 open curtains, 2 drawn curtains, 3 somebody inside, 4 heavy closed curtain. */ looks: number[]][] = [
  ['cottage_white', 0, [1, 3, 2, 1, 2, 2, 1, 0]], ['cottage_blue', 0, [2, 1, 1, 0, 1, 3, 2, 2]],
  ['trailer_a', 0, [2, 0, 2, 0, 2, 0]], ['trailer_b', 1, [1, 1, 4, 4, 2]], ['trailer_c', 0, [3, 1, 0, 1, 2, 2]],
];
/**
 * Lights in the windows of whoever is still awake. Behind each open window is a small room, worked out by following the look
 * of each eye into it, so that it has depth without having corners. All windows are one draw.
 */
export function* addLitWindows(area: Area) {
  const list: Record<'position' | 'spot' | 'pane' | 'way' | 'look', number[]> = { position: [], spot: [], pane: [], way: [], look: [] };
  const indices: number[] = [];
  const spillIndices: number[] = [];
  // The same for the light on the wall around each window.
  const spill: Record<'position' | 'spot' | 'pane', number[]> = { position: [], spot: [], pane: [] };
  const [p, right, out] = [new Vector3(), new Vector3(), new Vector3()];
  const up = new Vector3(0, 1, 0);
  for (const [house, [name, number, looks]] of AWAKE.entries()) {
    const [x, z, turn] = THINGS[name][number];
    for (const [i, { at, half: [w, h], turn: side, caravan }] of panesOf(name).entries()) {
      if (!looks[i]) continue;
      const a = ((turn + side) * Math.PI) / 180;
      right.set(Math.cos(a), 0, -Math.sin(a));
      out.set(Math.sin(a), 0, Math.cos(a));
      const middle = new Vector3(...at).applyAxisAngle(up, (turn * Math.PI) / 180).add(p.set(x, 0, z));
      const trailer = name === MUSIC.name && number === MUSIC.number;
      const widow = trailer && i < 2;
      if (widow) {
        yield* addWidowRoom(area, middle, turn + side, w, h, i === MUSIC.window && 'widow');
      } else if (name === NEIGHBOR.name && number === NEIGHBOR.number && i === NEIGHBOR.window) {
        yield* addWidowRoom(area, middle, turn + side, w, h, 'neighbor');
      } else {
        const first = list.position.length / 3;
        for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
          list.position.push(...p.copy(middle).addScaledVector(right, u * w).addScaledVector(up, v * h).toArray());
          list.spot.push(u * w, v * h);
          list.pane.push(w, h);
          list.way.push(right.x, right.z);
          list.look.push(looks[i], house * 1.7 + i * 0.61, caravan ? 1 : 0);
        }
        indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
      }
      middle.addScaledVector(out, 0.045);
      const glow = spill.position.length / 3;
      spillIndices.push(glow, glow + 1, glow + 2, glow, glow + 2, glow + 3);
      for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const [across, high] = [u * (w + SPILL), v * (h + SPILL)];
        spill.position.push(...p.copy(middle).addScaledVector(right, across).addScaledVector(up, high).toArray());
        spill.spot.push(across, high);
        spill.pane.push(w, h, trailer && i < 4 ? 0.19 : 1);
      }
    }
    yield;
  }
  const quads = <Name extends string>(lists: Record<Name, number[]>, sizes: Record<Name, number>, faces = indices) => {
    const geometry = new BufferGeometry().setIndex(faces);
    for (const name in sizes) geometry.setAttribute(name, new Float32BufferAttribute(lists[name], sizes[name]));
    return geometry;
  };
  const paint = new ShaderMaterial({
    uniforms: { time: { value: 0 } },
    vertexShader: `
      attribute vec2 spot; attribute vec2 pane; attribute vec2 way; attribute vec3 look;
      varying vec2 vSpot; varying vec2 vPane; varying vec3 vLook; varying vec3 vRay;
      void main() {
        vSpot = spot; vPane = pane; vLook = look;
        // The look from the eye, measured along the window: right, up and into the room.
        vec3 ray = (modelMatrix * vec4(position, 1.0)).xyz - cameraPosition;
        vRay = vec3(dot(ray.xz, way), ray.y, dot(ray.xz, vec2(way.y, -way.x)));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform float time;
      varying vec2 vSpot; varying vec2 vPane; varying vec3 vLook; varying vec3 vRay;
      float seedOf(float n) { return fract(sin(vLook.y * 12.9 + n * 78.2) * 437.5); }
      void main() {
        vec2 part = vSpot / vPane;
        bool caravan = vLook.z > 0.5;
        vec3 cloth = mix(vec3(0.95, 0.62, 0.30), vec3(0.98, 0.78, 0.48), seedOf(1.0));
        if (seedOf(2.0) > 0.72) cloth = vec3(0.86, 0.34, 0.20);
        // Folds of the curtain, and the lamp behind it that makes its middle brighter.
        float folds = 0.80 + 0.12 * sin(vSpot.x * 62.0 + 2.2 * sin(vSpot.y * 2.0 + vLook.y)) + 0.08 * sin(vSpot.x * 131.0);
        float edge = 1.0 - (vLook.x > 1.5 && vLook.x < 2.5 ? 0.985 : 0.34 + 0.10 * seedOf(3.0)) - 0.05 * part.y * part.y;
        float drawn = smoothstep(edge - 0.02, edge + 0.02, abs(part.x));
        vec2 lamp = (vSpot - vec2(0.2 * seedOf(5.0) - 0.1, 0.18)) / 0.7;
        vec3 curtain = cloth * folds * (0.42 + 0.85 * exp(-dot(lamp, lamp)));

        if (vLook.x > 3.5) {
          float pleat = 0.70 + 0.16 * cos(vSpot.x * 58.0) + 0.055 * cos(vSpot.x * 116.0);
          vec2 rim = smoothstep(vec2(0.90, 0.86), vec2(1.0), abs(part));
          vec3 closed = vec3(0.19, 0.085, 0.058) * pleat;
          closed += vec3(0.86, 0.40, 0.12) * max(rim.x, rim.y) * pleat;
          gl_FragColor = vec4(closed * mix(0.25, 1.0, smoothstep(0.010, 0.021, abs(vSpot.x))), 1.0);
          #include <colorspace_fragment>
          return;
        }
        vec3 room = vec3(0.0);
        if (drawn < 1.0) {
          float deep = caravan ? 1.7 : 2.6;
          vec3 low = vec3(-1.35 + 0.5 * seedOf(4.0), -1.15, 0.0);
          vec3 high = vec3(1.05 + 0.5 * seedOf(4.0), 0.78, deep);
          vec3 from = vec3(vSpot, 0.0);
          vec3 ray = normalize(vRay);
          vec3 to;
          to = abs((mix(low, high, step(0.0, ray)) - from) / (sign(ray) * max(abs(ray), vec3(0.0001))));
          float far = min(to.z, min(to.x, to.y));
          vec3 hit = from + ray * far;
          vec3 facing; vec3 tone;
          vec3 wall = mix(vec3(0.80, 0.62, 0.40), vec3(0.62, 0.70, 0.52), step(0.5, seedOf(6.0)));
          if (caravan) wall = vec3(0.70, 0.47, 0.27);
          if (far == to.z) {
            facing = vec3(0.0, 0.0, -1.0);
            tone = wall * (0.93 + 0.07 * step(0.5, fract(hit.x * 7.0)));
            // A picture in its frame, and a cupboard.
            vec2 framed = abs(hit.xy - vec2(-0.28 + 0.4 * seedOf(7.0), 0.18)) - vec2(0.22, 0.16);
            float hung = max(framed.x, framed.y);
            tone = mix(tone, vec3(0.22, 0.12, 0.06), step(hung, 0.03));
            tone = mix(tone, mix(vec3(0.25, 0.42, 0.40), vec3(0.75, 0.66, 0.42), smoothstep(0.1, 0.24, hit.y)), step(hung, 0.0));
            tone = mix(tone, vec3(0.38, 0.22, 0.11) * (0.85 + 0.15 * step(0.03, abs(fract(hit.x * 2.2) - 0.5))), step(hit.y, -0.32));
          } else if (far == to.y) {
            facing = vec3(0.0, -sign(ray.y), 0.0);
            tone = ray.y > 0.0 ? vec3(0.86, 0.80, 0.68) : vec3(0.36, 0.22, 0.12);
          } else {
            facing = vec3(-sign(ray.x), 0.0, 0.0);
            tone = wall * 0.9;
          }
          // A lamp with a shade stands in the room or hangs from its ceiling.
          vec3 bulb = vec3(0.32 - 0.5 * seedOf(8.0), caravan ? 0.42 : 0.36, deep * 0.62);
          vec3 toLamp = bulb - hit;
          float away = length(toLamp);
          room = tone * vec3(1.0, 0.80, 0.52) * (0.16 + 1.15 * max(0.0, dot(facing, toLamp / away) * 0.75 + 0.25) / (0.45 + away * away));
          vec3 onRay = from + ray * dot(bulb - from, ray);
          vec3 off = onRay - bulb;
          float shade = step(abs(off.y), 0.085) * step(abs(off.x), 0.115 - off.y * 0.5);
          room = mix(room, vec3(1.35, 1.02, 0.60), shade);
          room += vec3(1.0, 0.66, 0.30) * exp(-dot(off, off) * 14.0) * 0.4;
          if (vLook.x > 2.5 && vLook.x < 3.5) {
            // Somebody walks up and down, or sways to the music.
            float pace = sin(time * 0.23 + vLook.y * 9.0);
            float stands = 1.05;
            vec2 there = (from + ray * (stands / max(ray.z, 0.0001))).xy;
            vec2 me = there - vec2(0.42 * smoothstep(-0.7, 0.7, pace) - 0.24 + 0.022 * sin(time * 2.1), 0.012 * abs(sin(time * 2.1)));
            float head = length((me - vec2(0.0, 0.27)) * vec2(1.0, 0.82)) - 0.098;
            // Shoulders that slope, arms that hang down beside the body.
            vec2 trunk = abs(me - vec2(0.0, -0.52)) - vec2(0.075, 0.42);
            float body = length(max(trunk, 0.0)) + min(max(trunk.x, trunk.y), 0.0) - 0.095;
            vec2 arm = vec2(abs(me.x) - 0.165 - 0.05 * smoothstep(-0.05, -0.5, me.y), me.y + 0.34);
            body = min(body, length(vec2(arm.x, max(abs(arm.y) - 0.27, 0.0))) - 0.042);
            float neck = max(abs(me.x) - 0.045 - 0.09 * smoothstep(0.12, 0.0, me.y), abs(me.y - 0.1) - 0.1);
            float person = min(head, min(body, neck));
            float rim = smoothstep(-0.05, 0.0, person);
            vec3 dressed = me.y > 0.15 ? vec3(0.20, 0.10, 0.05) : vec3(0.17, 0.10, 0.11);
            room = mix(dressed * (0.3 + 1.3 * rim * rim), room, smoothstep(-0.006, 0.006, person));
          }
          // Glass shows a little of the night.
          room = room * 0.94 + vec3(0.004, 0.006, 0.010);
        }
        vec3 seen = mix(room, curtain, drawn);
        // The bars between the panes, dark against the light.
        float bar = caravan ? abs(vSpot.x) - 0.016 : abs(vSpot.y + 0.012) - 0.022;
        seen = mix(caravan ? vec3(0.030, 0.029, 0.028) : vec3(0.16, 0.135, 0.10), seen, smoothstep(0.0, 0.004, bar));
        gl_FragColor = vec4(seen, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  paint.userData.bridgeEffect = 'windows';
  const windows = new Mesh(quads(list, { position: 3, spot: 2, pane: 2, way: 2, look: 3 }), paint);
  windows.name = 'lit_windows';
  windows.renderOrder = 4;
  // It lies on the wall itself, so nothing can cut through it, from wherever one looks.
  const shine = new Mesh(quads(spill, { position: 3, spot: 2, pane: 3 }, spillIndices), new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: `attribute vec2 spot; attribute vec3 pane; varying vec2 vSpot; varying vec3 vSpill;
      void main() { vSpot = spot; vSpill = pane; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec2 vSpot; varying vec3 vSpill;
      void main() {
        float away = length(max(abs(vSpot) - vSpill.xy, 0.0)) / ${SPILL.toFixed(2)};
        float edge = max(0.0, 1.0 - away);
        // A little more below than above: that is where a lamp behind a window throws it.
        gl_FragColor = vec4(vec3(1.0, 0.62, 0.28) * (away > 0.0 ? 0.26 : 0.05) * vSpill.z * edge * edge * edge * (vSpot.y < 0.0 ? 1.0 : 0.8), 1.0);
        #include <colorspace_fragment>
      }`,
  }));
  shine.material.userData.bridgeEffect = 'windowSpill';
  shine.renderOrder = 5;
  area.scene.add(windows, shine);
  area.onUpdate((dt) => { paint.uniforms.time.value += dt; });

  // A song of 1958 comes out of one of them. It is loudest right at the window, and gone after a few steps.
  const [x, z, turn] = THINGS[MUSIC.name][MUSIC.number];
  const { at } = panesOf(MUSIC.name)[MUSIC.window];
  const place = area.group(new Vector3(...at).applyAxisAngle(up, (turn * Math.PI) / 180).add(p.set(x, 0, z)).toArray());
  area.register('camper_music', place);
  const song = area.loop('camper_song', place, 0.9);
  area.onUpdate(() => {
    const away = area.game.player.head().distanceTo(place.position);
    song.set(0.85 * Math.max(0, Math.min(1, (17 - away) / 9)));
  });
}
