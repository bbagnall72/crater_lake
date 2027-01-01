import { AdditiveBlending, BufferGeometry, DoubleSide, Float32BufferAttribute, Mesh, MeshBasicMaterial, Points, ShaderMaterial, Group } from 'three';
import type { Area } from '../../engine/area';
import { Builder } from '../../engine/build';
import { change } from '../../engine/shaders';
import { pane, LAMP_LOW, LAMP_HIGH, WHITE } from '../../truck/rearLamps';
import { noseAt } from '../../truck/shape';
import { dice } from './layout';

export function addHeadlights(area: Area, chassis: Group, cab: Group) {
  const knob = area.crank({
    name: 'headlight_switch', parent: cab, at: [-0.656, 1.103, -0.917], axis: 'z',
    turns: -0.34, start: 0.5, stops: [0, 0.5, 1], grips: [[0, 0, 0.022]],
    sounds: {},
  });
  // The desktop control reaches the same three detents as a hand twisting the knob.
  knob.click = () => knob.moveTo(knob.value < 0.25 ? 0.5 : knob.value > 0.75 ? 0 : 1);
  const paint = new MeshBasicMaterial({ vertexColors: true });
  const face = new Builder();
  face.rod(0.024, 0.009, [0, 0, 0.004], { sides: 12, turn: [90, 0, 0], color: 0x423e39 });
  face.rod(0.018, 0.019, [0, 0, 0.015], { sides: 12, turn: [90, 0, 0], color: 0x292a29 });
  face.box([0.003, 0.012, 0.002], [0, 0.007, 0.026], { color: 0xbab29d });
  knob.part.add(new Mesh(face.build(), paint));
  const status = new Builder();
  const [x, y, z] = [-0.65, 1.141, -0.906];
  for (const offset of [-0.006, 0, 0.006]) status.pipe([[x - 0.007, y + offset + 0.002, z], [x - 0.017, y + offset - 0.002, z]], 0.00085, { sides: 4, color: 0x99d0ad });
  status.pipe([[x - 0.003, y - 0.007, z], [x + 0.003, y - 0.007, z], [x + 0.009, y - 0.004, z], [x + 0.009, y + 0.004, z], [x + 0.003, y + 0.007, z], [x - 0.003, y + 0.007, z], [x - 0.003, y - 0.007, z]], 0.001, { sides: 4, color: 0x99d0ad });
  const indicator = new Mesh(status.build(), paint);
  indicator.name = 'headlight_indicator';
  cab.add(indicator);

  const lenses = new Builder();
  const right = new Builder();
  const red = { color: 0xc9271d, tintAt: (u: number, v: number) => 0.7 + 0.3 * Math.sin(Math.PI * v) * Math.sin(Math.PI * u) };
  pane(right, [LAMP_LOW + 0.007, WHITE.low], [0.05, 0.985], red, 0.006);
  pane(right, [WHITE.high, LAMP_HIGH - 0.007], [0.05, 0.985], red, 0.006);
  right.surface(6, 4, (u, v) => {
    const x = 0.776 - u * 0.122;
    return [x, 0.855 + 0.111 * v, noseAt(x) - 0.012];
  }, { color: 0xffe1ac, tintAt: (u, v) => 0.64 + 0.36 * Math.sin(Math.PI * u) * Math.sin(Math.PI * v) });
  lenses.join(right);
  lenses.join(right, [0, 0, 0], [0, 0, 0], true);
  const glow = new Mesh(lenses.build(), paint);
  glow.name = 'headlight_lenses';
  cab.add(glow);
  const air = addAir(chassis);
  let dark = false;
  let on = false;
  indicator.visible = glow.visible = air.visible = false;
  return {
    update(dt: number, powered: boolean, evening: number, quiet = false) {
      dark ||= evening >= 0.63;
      const lit = powered && (knob.value > 0.75 || (knob.value >= 0.25 && dark));
      if (lit !== on && !quiet) area.sound.play('click', knob.part, 0.64, 0.85);
      on = lit;
      indicator.visible = glow.visible = air.visible = lit;
      if (lit) air.time.value += dt;
      return lit ? 1 : 0;
    },
  };
}

/** A few feathered sheets of backscatter and a handful of motes, in two draw calls. */
function addAir(chassis: Group) {
  const group = new Group();
  chassis.add(group);
  const common = { blending: AdditiveBlending, transparent: true, depthWrite: false };
  const haze = new Builder();
  for (const side of [-1, 1]) {
    for (const tilt of [-0.48, 0, 0.48]) haze.surface(1, 8, (u, v) => {
      const ahead = 2 + 37 * v;
      const cross = (u * 2 - 1) * (0.18 + ahead * 0.13);
      return [side * (0.78 + ahead * 0.02) + cross, 0.72 - ahead * 0.017 + cross * tilt, -2.49 - ahead];
    }, { uvAt: (u, v) => [u, v] });
  }
  const mist = new Mesh(haze.build(), new MeshBasicMaterial({ ...common, color: 0xeac391, side: DoubleSide, opacity: 0.033 }));
  change(mist.material, 'headlight haze', {}, {
    varying: 'varying vec2 hazeUv;',
    after: 'hazeUv = uv;',
    paint: `
      float breadth = sin(hazeUv.x * 3.14159);
      float reach = smoothstep(0.0, 0.16, hazeUv.y) * (1.0 - smoothstep(0.18, 1.0, hazeUv.y));
      diffuseColor.a *= breadth * breadth * reach;`,
  });
  group.add(mist);
  const time = { value: 0 };
  const roll = dice(726);
  const points: number[] = [];
  for (let i = 0; i < 24; i++) points.push(roll(), roll(), roll());
  const dust = new Points(new BufferGeometry().setAttribute('position', new Float32BufferAttribute(points, 3)), new ShaderMaterial({
    ...common, uniforms: { time },
    vertexShader: `
      uniform float time; varying float mote;
      void main() {
        float at = fract(position.y + time * (0.025 + position.x * 0.04));
        float far = 4.0 + 20.0 * at;
        float cross = (position.x - 0.5) * far * 0.35;
        vec3 point = vec3(cross + 0.22 * sin(time * 3.1 + position.z * 33.0), 0.63 - position.z * 0.45 + 0.12 * sin(time * 2.4 + far), -2.49 - far);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(point, 1.0);
        gl_PointSize = 1.0 + 0.9 * position.z;
        mote = smoothstep(0.0, 0.2, at) * (1.0 - smoothstep(0.45, 1.0, at));
      }`,
    fragmentShader: `
      varying float mote;
      void main() {
        gl_FragColor = vec4(0.93, 0.73, 0.44, mote * 0.26 * (1.0 - smoothstep(0.0, 0.5, length(gl_PointCoord - 0.5))));
      }`,
  }));
  dust.frustumCulled = false;
  group.add(dust);
  return Object.assign(group, { time });
}
