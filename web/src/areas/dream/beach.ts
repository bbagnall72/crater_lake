import {
  BackSide, Color, DoubleSide, Group, Mesh, MeshBasicMaterial, PlaneGeometry, ShaderMaterial, SphereGeometry,
  type Texture,
} from 'three';
import { Builder } from '../../engine/build';
import { plain } from '../../objects/furniturePaint';
import { noise, random, smooth } from './land';

const ISLAND = 287;
const WATER = -1.9;
const SUN = .33;
const vertex = `
  varying vec3 point;
  void main() {
    point = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }
`;

export function beach(pebbles: Texture, clouds: Texture) {
  const root = new Group();
  const dim = { value: 0 };
  const time = { value: 0 };
  const sky = new Mesh(new SphereGeometry(3700, 36, 18), new ShaderMaterial({
    side: BackSide, depthWrite: false, uniforms: { clouds: { value: clouds }, dim, sun: { value: SUN } }, vertexShader: vertex,
    fragmentShader: `
      varying vec3 point;
      uniform sampler2D clouds;
      uniform float dim, sun;
      ${noise}
      void main() {
        vec3 d=normalize(point);
        float a=atan(d.x,d.z), h=d.y;
        vec2 q=vec2(a*3.8,h*9.);
        float f=cloud(q)+.045*noise(q*25.);
        vec3 orange=mix(vec3(.37,.09,.06),vec3(1.,.57,.28),smoothstep(.31,.71,f));
        orange=mix(orange,vec3(.98,.64,.35),1.-smoothstep(.0,.22,h));
        orange=mix(orange,vec3(.255,.13,.155),smoothstep(.49,.95,h)*.86);
        float u=.5+tan(clamp(a,-1.,1.))*.65;
        float v=(sun-h)*2.25+.87;
        float photo=smoothstep(.01,.15,u)*(1.-smoothstep(.85,.99,u))*(1.-smoothstep(.67,1.,v))*smoothstep(-.07,.10,v);
        vec3 fire=pow(texture2D(clouds,clamp(vec2(u,v),.002,.998)).rgb,vec3(.68));
        orange=mix(orange,fire,photo*.98);
        vec2 p=vec2(a,h-sun);
        float r=length(p), angle=atan(p.x,p.y);
        float rays=pow(.5+.5*cos(angle*8.+.6),15.)*exp(-r*5.)*.55;
        float halo=exp(-r*12.)*.85+exp(-r*32.)*.8;
        orange+=vec3(1.,.76,.38)*(rays+halo);
        orange=mix(orange,vec3(1.,.995,.94),1.-smoothstep(.012,.023,r));
        gl_FragColor=vec4(mix(orange,orange*vec3(.18,.24,.34),dim),1.);
      }
    `,
  }));
  sky.renderOrder = -5;
  sky.frustumCulled = false;
  root.add(sky);

  const lakeGeometry = new PlaneGeometry(2400, 2400);
  lakeGeometry.rotateX(-Math.PI / 2);
  const lake = new Mesh(lakeGeometry, new ShaderMaterial({
    uniforms: { dim, time }, vertexShader: vertex,
    fragmentShader: `
      varying vec3 point;
      uniform float dim,time;
      ${noise}
      void main() {
        vec2 p=point.xz;
        float dist=length(vec2(p.x,p.y+900.));
        float z=p.y+900.;
        float fade=1./(1.+dist*.012);
        float longWaves=cloud(vec2(p.x*.24,z*.82-time*.65));
        float ripples=noise(vec2(p.x*1.9,z*7.6-time*1.4))-.5;
        float slope=sin(z*2.7+p.x*.4-time*1.5+longWaves*5.)*.5+.5;
        float strip=exp(-pow(p.x/(.78+z*.146)+(.5-longWaves)*.31,2.)*2.);
        float glint=strip*(.18+.75*smoothstep(.22,.88,longWaves+.27*slope));
        vec3 blue=mix(vec3(.27,.31,.36),vec3(.45,.47,.49),longWaves);
        blue+=vec3(.17,.15,.12)*(ripples*fade+(slope-.5)*.32);
        vec3 gold=vec3(1.,.79,.50)+vec3(.10,.15,.26)*slope;
        vec3 color=mix(blue,gold,glint);
        gl_FragColor=vec4(mix(color,color*vec3(.16,.21,.30),dim),1.);
      }
    `,
  }));
  lake.position.set(0, WATER, 900);
  root.add(lake);

  const rock = new Builder(plain);
  const ash = new Color(0x3b3438), stone = new Color(0x9b7f6d), snow = new Color(0xffebd5);
  const greenery = new Color(0x484637), moss = new Color(0x77704b);
  const rough = (a: number) => Math.sin(a*13.0)*.45+Math.sin(a*29.0+1)*.25+Math.cos(a*65.0)*.19+Math.sin(a*127)*.11;
  const localRng = random(133);
  const paintSurface = (across: number, up: number, point: Parameters<Builder['surface']>[2], paint: (u: number, v: number) => Color) => {
    const first = rock.colors.length;
    rock.surface(across, up, point);
    for (let j=0; j<=up; j++) for (let i=0; i<=across; i++) {
      const c = paint(i/across,j/up);
      const k = first+3*(j*(across+1)+i);
      rock.colors[k] = c.r;
      rock.colors[k+1] = c.g;
      rock.colors[k+2] = c.b;
    }
  };
  paintSurface(110, 18, (u,v) => {
    const a = (1-u)*Math.PI*2;
    const scale = (1-v)**1.26*(1+.10*rough(a));
    return [Math.cos(a)*78*scale+2*v, WATER+45*v**1.04+6*Math.sin(a*8)*v*(1-v), ISLAND+Math.sin(a)*57*scale];
  }, (u,v) => greenery.clone().lerp(moss,.28+.34*localRng()+.18*Math.sin(u*99+v*12)).multiplyScalar(.65+.34*v));
  const ridge = (a: number) => 113+36*Math.sin(a*3.0+1.4)-48*Math.sin(a*1.9+.25)+61*rough(a)+105*Math.exp(-(((a-.52)*3)**2));
  for (const side of [0, 1]) paintSurface(260, 17, (u,v) => {
    const a=(u-.5)*Math.PI*2;
    const creases = rough(a);
    const radius=side ? 760+233*v : 570+190*v;
    const h=side ? ridge(a)*(1-v) : ridge(a)*v**.83;
    return [Math.sin(a)*(radius+29*creases), WATER+h+v*(1-v)*25*Math.sin(a*69), 410+Math.cos(a)*(radius+29*creases)];
  }, (u,v) => {
    const a=(u-.5)*Math.PI*2;
    const y=side ? 1-v : v;
    const seams=.5+.5*rough(a+.014*Math.sin(v*7));
    const cliff=ash.clone().lerp(stone,.32+.43*seams+.16*localRng());
    const dust=smooth(.65,.85,y+(seams-.5)*.60+.12*Math.sin(u*442+v*7));
    const drift=smooth(.10,0,y)*smooth(.31,.59,seams)*.80;
    return cliff.lerp(snow, Math.max(dust*.91, drift)).lerp(stone,.15);
  });
  const mountains = new Mesh(rock.build(), new MeshBasicMaterial({ vertexColors: true, fog: false, side: DoubleSide }));
  mountains.material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 crag;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n crag=position;');
    shader.fragmentShader = 'varying vec3 crag;\n'+noise+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float ravine=noise(crag.xz*.29+vec2(crag.y*.072,crag.y*.094));
      float rockGrain=noise(crag.xz*1.02+crag.y*.54);
      float cliff=cloud(crag.xz*.078+crag.y*vec2(.039,.025));
      diffuseColor.rgb*=.43+.43*smoothstep(.22,.68,ravine)+.40*cliff+.25*rockGrain;
    `);
  };
  root.add(mountains);

  const edge = (x: number) => 7.4+1.65*Math.sin(x*.09)+.7*Math.cos(x*.28);
  const ground = new Builder(plain);
  ground.surface(88,20, (u,v) => {
    const x = (u-.5)*300;
    const z = edge(x)+ (v-.70)* (v > .7 ? 26 : 130);
    return [x, .28-2.9*smooth(edge(x)-3.8,edge(x)+3.1,z), z];
  }, { uv: p => [p.x*.51+p.z*.23, p.z*.67-p.x*.19], color: 0xffffff });
  const gravel = new Mesh(ground.build(), new MeshBasicMaterial({ map: pebbles, side: DoubleSide, fog: false }));
  root.add(gravel);
  const stones = new Builder(plain);
  const rng = random(172);
  const colors = [0x4d4039,0x6f5c4b,0x776150,0x464349,0x9b8170,0x745d56];
  for (let i=0; i<640; i++) {
    const x=(rng()-.5)*88, z=-32+rng()*42;
    if (z>edge(x)+1.6) continue;
    const size=.024+rng()**4*.22;
    const y=.28-2.9*smooth(edge(x)-3.8,edge(x)+3.1,z);
    stones.ball(size,[x,y,z],{ sides: 5, scale: [1+rng()*.35,.44+rng()*.20,.82+rng()*.35], turn: [0,rng()*180,0], color: colors[i%colors.length] });
  }
  const foreground = new Mesh(stones.build(), new MeshBasicMaterial({ vertexColors: true, fog: false }));
  root.add(foreground);
  return {
    root,
    update(seconds: number, darkness: number) {
      time.value = seconds;
      dim.value = darkness;
      for (const mesh of [mountains, gravel, foreground]) mesh.material.color.setScalar(1-.81*darkness);
    },
  };
}
