import {
  BackSide, BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Group, Mesh,
  MeshBasicMaterial, ShaderMaterial, SphereGeometry, Vector3,
} from 'three';
import { Builder } from '../../engine/build';
import { plain } from '../../objects/furniturePaint';

export const smooth = (a: number, b: number, t: number) => {
  const x = Math.max(0, Math.min(1, (t - a) / (b - a)));
  return x * x * (3 - 2 * x);
};

export function random(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export const noise = `
  float hash(vec2 v) { return fract(sin(dot(v, vec2(127.1,311.7))) * 43758.5453); }
  float noise(vec2 v) {
    vec2 p = floor(v), f = fract(v);
    f = f*f*(3.0-2.0*f);
    return mix(mix(hash(p),hash(p+vec2(1,0)),f.x),mix(hash(p+vec2(0,1)),hash(p+1.0),f.x),f.y);
  }
  float cloud(vec2 p) { return noise(p)*.52 + noise(p*2.03)*.27 + noise(p*4.15)*.14 + noise(p*8.1)*.07; }
`;

export function sky(day: boolean) {
  const flash = { value: 0 }, dim = { value: 0 };
  const material = new ShaderMaterial({
    side: BackSide, depthWrite: false,
    uniforms: { flash, dim, day: { value: day ? 1 : 0 } },
    vertexShader: `
      varying vec3 ray;
      void main() {
        ray=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader: `
      varying vec3 ray;
      uniform float flash, dim, day;
      ${noise}
      void main() {
        vec3 d=normalize(ray);
        float h=max(0.,d.y), az=atan(d.x,d.z);
        vec2 q=vec2(az*4.,h*7.);
        float cover=cloud(q+vec2(10,1));
        vec3 low=vec3(.30,.23,.185), high=vec3(.022,.042,.071);
        vec3 col=mix(low,high,smoothstep(0.,.75,h));
        float breaks=cloud(q*1.55+vec2(4,11));
        col=mix(col,vec3(.035,.045,.059),smoothstep(.32,.64,cover)*.82);
        col+=vec3(.17,.127,.095)*smoothstep(.6,.82,breaks)*(1.-smoothstep(.2,.9,h));
        float band=exp(-pow((h-.55+.21*sin(az*1.6))*7.,2.));
        col+=vec3(.17,.18,.21)*band*cloud(q*5.)*(1.-smoothstep(.24,.58,cover));
        vec2 st=vec2(az,h)*440.;
        float star=step(.993,hash(floor(st)))*(1.-smoothstep(.04,.30,length(fract(st)-.5)));
        col+=star*vec3(.53,.59,.64)*(1.-smoothstep(.3,.75,cover))*smoothstep(.05,.24,h);
        vec3 noon=mix(vec3(.99,.89,.72),vec3(.45,.66,.79),smoothstep(0.,.76,h));
        noon=mix(noon,vec3(1.,.955,.87),smoothstep(.51,.72,cover)*.69);
        col=mix(col,noon,day);
        col=mix(col,vec3(1.,.72,.45),flash*pow(max(0.,dot(d,normalize(vec3(0,.19,1)))),5.));
        col=mix(col,vec3(.070,.092,.112),dim*.87);
        gl_FragColor=vec4(col,1.);
      }
    `,
  });
  const dome = new Mesh(new SphereGeometry(105000, 40, 20), material);
  dome.renderOrder = -5;
  dome.frustumCulled = false;
  return { dome, flash, dim };
}

/** The playable patch is level. The slopes roll away in a series of ridges behind it. */
function groundHeight(x: number, z: number, day: boolean) {
  const r = Math.hypot(x, z);
  if (day) return .28 - 47 * smooth(28, 110, r);
  const roll = 6 * Math.sin(x * .032 + z * .027) + 5 * Math.cos(x * .065 - z * .036);
  return .28 + (roll - 4) * smooth(18, 57, r) + (21 + 19*Math.sin(x*.006+z*.015)) * smooth(125, 360, r);
}

function terrain(day: boolean) {
  const b = new Builder(plain);
  const rng = random(533);
  const base = new Color(), green = new Color(day ? 0x6e8b49 : 0x313c1e);
  const light = new Color(day ? 0xb7aa61 : 0x6a6031);
  const fog = new Color(day ? 0xc6cfb1 : 0x394b58);
  const spans = [-940, -700, -500, -350, -240, -160, -110, -78, -54, -40, -28, -18, -10, -4, 0, 4, 10, 18, 28, 40, 54, 78, 110, 160, 240, 350, 500, 700, 940];
  const places: [number, number, number][] = [];
  const indices = new Map<string, number>();
  const colors: Color[] = [];
  for (const z of spans) for (const x of spans) {
    const d = Math.hypot(x, z);
    indices.set(`${x},${z}`, places.length);
    places.push([x, groundHeight(x, z, day), z]);
    const t = .36 + .26 * Math.sin(x*.071 + z*.047) * Math.cos(x*.091-z*.028) + rng()*.2;
    colors.push(base.copy(green).lerp(light,t).lerp(fog,smooth(85,810,d)*(day ? .82 : .86)).clone());
  }
  const n = spans.length;
  const uv = (u: number, v: number) => Math.round(u*(n-1)) + Math.round(v*(n-1))*n;
  b.surface(n-1,n-1,(u,v) => places[uv(u,v)]);
  const surface = b.build();
  const { position, color } = surface.attributes;
  for (let i = 0; i < position.count; i++) {
    const c = colors[indices.get(`${position.getX(i)},${position.getZ(i)}`)!];
    color.setXYZ(i, c.r, c.g, c.b);
  }
  const mat = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide, fog: false });
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = 'varying vec2 soil;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n soil=position.xz;');
    shader.fragmentShader = 'varying vec2 soil;\n'+noise+shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      float mottling=noise(soil*.42)*.48+noise(soil*1.37)*.33+noise(soil*4.4)*.19;
      float grit=noise(soil*20.)-.5;
      diffuseColor.rgb *= .41+.93*mottling+.20*grit;
    `);
  };
  return new Mesh(surface, mat);
}

function trees(day: boolean) {
  const b = new Builder(plain);
  const heights: number[] = [];
  const rng = random(903);
  const greens = [0x222e25,0x303724,0x343624,0x41432b,0x353e2c,0x51513a].map((c) => new Color(c));
  const haze = new Color(0x4d6068);
  const rows = [[35,27], [57,64], [83,90], [121,115], [169,125], [230,156], [320,185], [470,195], [700,238]];
  for (const [radius, count] of rows) for (let i = 0; i < count; i++) {
    const angle = i / count * Math.PI * 2 + rng()*.12;
    const r = radius * (.85 + rng()*.34);
    const x = Math.sin(angle) * r, z = Math.cos(angle) * r;
    if (radius < 100 && Math.abs(x) < 15 && z > 0) continue;
    if (day && z > 13) continue;
    const y = groundHeight(x,z,day);
    const h = (3 + rng()*8) * (1 + radius/270);
    const w = h * (.17 + rng()*.10);
    const tint = greens[Math.floor(rng()*greens.length)].clone().lerp(haze,smooth(48,700,r)*.92);
    if (day) tint.lerp(new Color(0x748951),.65);
    if (rng() > .84 && radius < 180) {
      b.rod(w*.08,h*.65,[x,y+h*.325,z],{ sides: 5, color: 0x574538 });
      for (const [dx,dz,f] of [[0,0,1],[.63,.21,.64],[-.61,-.24,.75]]) {
        b.surface(5,1,(u,v) => {
          const a = u*Math.PI*2;
          return [x+dx*w+Math.cos(a)*w*f*(1-v),y+h*(.5+.08*Math.sin(17*a))*(1-v)+v*(y+h*(.57+.42*f)),z+dz*w+Math.sin(a)*w*f*(1-v)];
        }, { color: tint });
      }
    } else {
      if (radius < 100) b.rod(w*.12,h*.63,[x,y+h*.315,z],{ sides: 5, color: 0x3d3428 });
      const layers = radius < 240 ? 4 : 3;
      for (let k = 0; k < layers; k++) {
        const size = w * (1 - k*.20);
        const bottom = y+h*(.17+k*.17);
        const turn = rng()*Math.PI;
        b.surface(6,1,(u,v) => {
          const a = u*Math.PI*2+turn;
          return [x+Math.cos(a)*size*(.86+.14*Math.sin(5*a))*(1-v)+v*w*.11*k,bottom+Math.sin(a*3)*.11*h*(1-v)+v*h*(k===layers-1 ? .33 : .45),z+Math.sin(a)*size*(1-v)];
        }, { color: tint.clone().multiplyScalar(.77+k*.12) });
      }
    }
    for (let i=heights.length; i<b.corners; i++) heights.push(Math.max(0,b.positions[3*i+1]-y));
  }
  const time = { value: 0 };
  const geometry = b.build();
  geometry.setAttribute('treeHeight',new Float32BufferAttribute(heights,1));
  const material = new MeshBasicMaterial({ side: DoubleSide, vertexColors: true, fog: false });
  material.onBeforeCompile = shader => {
    shader.uniforms.shockTime = time;
    shader.vertexShader = 'attribute float treeHeight; uniform float shockTime;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec2 away=position.xz-vec2(0.,8000.);
      float age=shockTime-(12.+length(away)/1600.);
      float impulse=smoothstep(-.16,.15,age)*(1.-smoothstep(.26,1.8,age));
      transformed.xz+=normalize(away)*treeHeight*.17*impulse;
    `);
  };
  return { mesh: new Mesh(geometry,material), time };
}

function grass(day: boolean) {
  const positions: number[] = [], colors: number[] = [], tips: number[] = [];
  const rng = random(2009);
  const green = new Color(day ? 0x76874a : 0x3f4826);
  const straw = new Color(day ? 0xc8b578 : 0x816b3a);
  for (let i = 0; i < 5700; i++) {
    const a = rng()*Math.PI*2;
    const r = 1.5+57*rng()**1.5;
    const x = Math.cos(a)*r, z = Math.sin(a)*r;
    if (Math.abs(x) < 1.9 && Math.abs(z) < 2.1) continue;
    if (day && r > 39) continue;
    const y = groundHeight(x,z,day)-.025;
    const c = green.clone().lerp(straw,rng()*.9);
    for (let blade = 0; blade < 3; blade++) {
      const d = rng()*Math.PI*2, w = .011+rng()*.025, h = .16+rng()*.38;
      const dx = Math.cos(d)*w, dz = Math.sin(d)*w;
      positions.push(x-dx,y,z-dz, x+dx,y,z+dz, x+dx*4.5,y+h,z+dz*4.5);
      for (const f of [.44,.61,1.02]) colors.push(c.r*f,c.g*f,c.b*f);
      tips.push(0,0,1);
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position',new Float32BufferAttribute(positions,3));
  geo.setAttribute('color',new Float32BufferAttribute(colors,3));
  geo.setAttribute('tip',new Float32BufferAttribute(tips,1));
  const wind = { value: 0 }, time = { value: 0 };
  const material = new MeshBasicMaterial({ side: DoubleSide, vertexColors: true, fog: false });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { wind, time });
    shader.vertexShader = 'attribute float tip; uniform float wind, time;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      float wave = sin(time*3.7+position.x*.42-position.z*.57);
      transformed.x += tip*(.045*wave+wind*(.24+.1*wave));
      transformed.y -= tip*wind*.10;
    `);
  };
  return { mesh: new Mesh(geo,material), wind, time };
}

export function landscape(day: boolean) {
  const root = new Group();
  const atmosphere = sky(day);
  const blades = grass(day);
  const land = terrain(day), wood = trees(day);
  root.add(atmosphere.dome,land,wood.mesh,blades.mesh);
  const brighten = (flash: number, dim: number) => {
    atmosphere.flash.value = flash;
    atmosphere.dim.value = dim;
    for (const mesh of [land,wood.mesh,blades.mesh]) {
      const l = (1+3*flash)*(1-.84*dim);
      mesh.material.color.setRGB(l,l*(1-.17*flash),l*(1-.35*flash));
    }
  };
  return { root, blades, trees: wood.time, brighten };
}

export const IMPACT = new Vector3(0,0,8000);
