import {
  BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Group, Mesh,
  MeshBasicMaterial, Vector3, type Texture,
} from 'three';
import { dome, eye, focal, meadowHorizon, projectionRoundness, relief, strip } from './matte';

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

function grass() {
  const positions: number[] = [], colors: number[] = [], tips: number[] = [];
  const rng = random(2009);
  const green = new Color(0x5c6c34);
  const straw = new Color(0xc4a45b);
  for (let i = 0; i < 5700; i++) {
    const a = rng()*Math.PI*2;
    const r = 1.5+24*rng()**1.4;
    const x = Math.cos(a)*r, z = Math.sin(a)*r;
    if (Math.abs(x) < 1.9 && Math.abs(z) < 2.1) continue;
    const y = groundHeight(x,z)-.025;
    const c = green.clone().lerp(straw,rng()*.9);
    for (let blade = 0; blade < 3; blade++) {
      const d = rng()*Math.PI*2, w = .011+rng()*.025, h = .13+rng()*.30;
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


const groundHeight = (x: number, z: number) =>
  .28+smooth(4,18,Math.hypot(x,z))*(.27*Math.sin(x*.32+z*.45)+.18*Math.cos(x*.58-z*.29));

function trees(atlas: Texture) {
  const rng=random(903), position: number[] = [], uv: number[] = [], height: number[] = [], ids: number[] = [];
  const rows = [[28,76],[49,125],[84,136],[143,173],[244,192]];
  for (const [band,[radius,count]] of rows.entries()) for (let i=0; i<count; i++) {
    const a=(i+rng())/count*Math.PI*2, r=radius*(.78+.46*rng());
    const x=Math.sin(a)*r, z=Math.cos(a)*r;
    // The illuminated clearing remains open towards the impact.
    if (z>0 && Math.abs(x)<r*(.49-band*.06) && rng()<.92) continue;
    const h=(1.4+rng()*2.65)*(1+radius/190), w=h*(.53+rng()*.40);
    const y=groundHeight(x,z)+(band ? Math.sin(a*4+band)*r*.012 : 0)-.25;
    const tree=Math.floor(rng()*4);
    const u0=(tree+.020)/4, u1=(tree+.980)/4;
    const dx=Math.cos(a)*w/2, dz=-Math.sin(a)*w/2;
    const k=position.length/3;
    position.push(x-dx,y,z-dz, x+dx,y,z+dz, x-dx,y+h,z-dz, x+dx,y+h,z+dz);
    height.push(0,0,h,h);
    uv.push(u0,.994,u1,.994,u0,.006,u1,.006);
    ids.push(k,k+1,k+2,k+1,k+3,k+2);
  }
  const geometry=new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(position,3));
  geometry.setAttribute('uv',new Float32BufferAttribute(uv,2));
  geometry.setAttribute('treeHeight',new Float32BufferAttribute(height,1));
  geometry.setIndex(ids);
  const time={ value: 0 };
  const material=new MeshBasicMaterial({ map: atlas, alphaTest: .42, side: DoubleSide, color: 0x8e9772 });
  material.onBeforeCompile = shader => {
    shader.uniforms.shockTime=time;
    shader.vertexShader='attribute float treeHeight; uniform float shockTime;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec2 away=position.xz-vec2(0.,8000.);
      float age=shockTime-(12.+length(away)/1600.);
      transformed.xz+=normalize(away)*treeHeight*.12*smoothstep(-.16,.15,age)*(1.-smoothstep(.27,1.8,age));
    `);
  };
  return { mesh:new Mesh(geometry,material), time };
}

export function landscape(plate: Texture, mask: Texture, grassPhoto: Texture, atlas: Texture) {
  const root=new Group(), sky=dome(plate), blades=grass(), forest=trees(atlas);
  const flash={ value:0 };
  const land=relief(strip(192,[431,452,487,544,622,756],(a,row,band) => {
    const r=[1470,950,420,188,65,5][band];
    const projection=projectionRoundness(a);
    return [-Math.sin(a)*r, eye+(meadowHorizon-row)*r*projection/focal, Math.cos(a)*r];
  }),plate,`
    vec4 earth=wrapPlate(plate,painted.x,painted.y/756.);
    if(wrapPlate(distantSilhouette,painted.x,painted.y/756.).r<.48) discard;
    gl_FragColor=vec4(earth.rgb*(1.+animate*vec3(1.5,1.04,.61)),1.);
  `,flash);

  land.material.uniforms.distantSilhouette={ value:mask };
  land.material.fragmentShader='uniform sampler2D distantSilhouette;\n'+land.material.fragmentShader;

  const floorGeometry=strip(96,[0,1,5,9,13,19],(a,r) => {
    const x=Math.sin(a)*r,z=Math.cos(a)*r;
    return [x,groundHeight(x,z)-.018,z];
  });
  const floor=relief(floorGeometry,grassPhoto,`
    vec2 p=point.xz;
    vec3 grass=texture2D(plate,p*vec2(.27,.57)+vec2(p.y*.17,-p.x*.27)).rgb;
    grass=mix(grass,texture2D(plate,p*vec2(-.19,.29)+vec2(.37,.31)).rgb,.36);
    float gold=.45+.55*smoothstep(-.48,.72,p.y/(1.+length(p)));
    vec3 tint=mix(vec3(.64,.95,.61),vec3(1.42,1.19,.65),gold);
    grass*=.98+.10*sin(p.x*.59+cos(p.y*.79))*sin(p.y*1.17+p.x*.35);
    gl_FragColor=vec4(grass*tint*(1.+animate*vec3(1.35,1.0,.50)),1.);
  `,flash);
  root.add(sky.mesh,land,floor,forest.mesh,blades.mesh);
  return {
    root, blades, trees:forest.time,
    brighten(value: number) {
      flash.value=sky.flash.value=value;
      blades.mesh.material.color.setRGB(.86+value*1.24,.87+value*.96,.66+value*.49);
      forest.mesh.material.color.setRGB(.33+value*.91,.39+value*.56,.24+value*.20);
    },
  };
}

export const IMPACT=new Vector3(0,0,8000);
