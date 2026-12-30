import {
  AdditiveBlending, Color, DoubleSide, Group, Mesh, MeshBasicMaterial, PlaneGeometry, ShaderMaterial,
  SphereGeometry, Vector3, type Texture,
} from 'three';
import { IMPACT, smooth } from './land';

const across = 9200, down = 80000/6;
const velocity = new Vector3(across,down,Math.sqrt(17000**2-down**2-across**2));
const trailLength = 18400;

export function strike(pictures: Record<'cap' | 'ring' | 'stem' | 'base', Texture>) {
  const root = new Group();
  const meteor = new Group();
  const head = new Mesh(new SphereGeometry(1,12,8), new MeshBasicMaterial({ color: 0xfff7d6, fog: false }));
  meteor.add(head);
  const halo = new Mesh(new PlaneGeometry(1,1),new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
    vertexShader: 'varying vec2 v; void main() { v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `
      varying vec2 v;
      void main() {
        float r=length(v-.5)*2.;
        float heat=exp(-r*4.8)*(1.-smoothstep(.50,.99,r));
        gl_FragColor=vec4(vec3(1.,.48,.15),heat*1.7);
      }
    `,
  }));
  meteor.add(halo);
  const trail = new Mesh(new PlaneGeometry(1,1),new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
    uniforms: { time: { value: 0 } },
    vertexShader: `
      varying vec2 v;
      void main() { v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }
    `,
    fragmentShader: `
      varying vec2 v;
      uniform float time;
      void main() {
        float p=v.y, w=abs(v.x-.5);
        float wobble=sin(73.*p-time*21.)*.015+cos(128.*p+time*12.)*.015;
        float curls=.62+.22*sin(p*92.+v.x*22.)+.16*cos(p*63.-v.x*33.);
        float smoke=exp(-pow((w+wobble)/(.14+.25*p),2.))*(1.-p)*curls;
        float fire=exp(-pow(w/(.27-.23*p),2.)-p*5.9);
        float core=exp(-pow(w/.10,2.)-p*18.);
        vec3 color=vec3(1.,.45,.14)*fire+vec3(.78,.41,.24)*smoke+vec3(1.,.94,.77)*core;
        gl_FragColor=vec4(color,clamp(smoke*.65+fire+core,0.,1.));
      }
    `,
  }));
  meteor.add(trail);
  root.add(meteor);

  const mushroom = new Group();
  mushroom.position.copy(IMPACT);
  const parts = [
    { map: pictures.base, x: 0, y: 470, z: 40, w: 5480, h: 1220, start: 0 },
    { map: pictures.stem, x: 0, y: 1640, z: 0, w: 2650, h: 2860, start: .25 },
    { map: pictures.cap, x: 20, y: 3520, z: -85, w: 4500, h: 2160, start: .40 },
    { map: pictures.ring, x: 0, y: 3020, z: -125, w: 6890, h: 1830, start: .72 },
  ];
  const cards = parts.map((part,i) => {
    part.map.flipY = true;
    part.map.needsUpdate = true;
    const mesh = new Mesh(new PlaneGeometry(part.w,part.h),new MeshBasicMaterial({
      map: part.map, transparent: true, depthWrite: false, side: DoubleSide, fog: false,
    }));
    mesh.position.set(part.x,part.y,part.z);
    mesh.renderOrder = i+1;
    mushroom.add(mesh);
    return mesh;
  });
  root.add(mushroom);
  const sun = new Mesh(new SphereGeometry(1,14,8), new MeshBasicMaterial({ color: new Color(0xffdd9e), fog: false }));
  sun.position.copy(IMPACT).y = 132;
  root.add(sun);

  const direction = velocity.clone().normalize();
  const relative = new Vector3(), right = new Vector3(), normal = new Vector3();
  const center = new Vector3();
  const update = (time: number, eyes: Vector3) => {
    meteor.visible = time >= 6 && time < 12;
    if (meteor.visible) {
      const remaining = 12-time;
      meteor.position.copy(IMPACT).addScaledVector(velocity,remaining);
      const d = meteor.position.distanceTo(eyes);
      head.scale.setScalar(d*.023);
      halo.scale.setScalar(d*.19);
      halo.lookAt(root.localToWorld(relative.copy(eyes)));
      center.copy(direction).multiplyScalar(trailLength*.505);
      trail.position.copy(center);
      relative.copy(eyes).sub(meteor.position).sub(center);
      right.crossVectors(direction,relative).normalize();
      normal.crossVectors(right,direction).normalize();
      trail.up.copy(direction);
      trail.lookAt(meteor.localToWorld(center.copy(trail.position)).add(normal));
      trail.scale.set(d*.10,trailLength,1);
      trail.material.uniforms.time.value = time;
    }
    const age = time-12;
    mushroom.visible = age >= 0;
    sun.visible = age >= 0 && age < 1.7;
    if (sun.visible) sun.scale.setScalar(90+age*360);
    if (mushroom.visible) {
      mushroom.rotation.y = Math.atan2(eyes.x,eyes.z-8000)-Math.PI;
      for (const [i,mesh] of cards.entries()) {
        const { start, y } = parts[i];
        const bloom = smooth(start,start+(i === 0 ? 3.4 : 5.3),age);
        const spread = .16+.84*bloom;
        mesh.scale.set(spread*(i === 3 ? 1+.14*smooth(4,8,age) : 1),.23+.77*bloom,1);
        mesh.position.y = y*(.10+.90*bloom);
        mesh.material.opacity = bloom*(1-.12*smooth(7,11,age));
      }
    }
    const flash = age < 0 ? 0 : .83*Math.exp(-age*2.5)+.12*(1-smooth(.7,8,age));
    return flash;
  };
  return { root, update };
}
