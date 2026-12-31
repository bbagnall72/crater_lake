import { CUE } from './cues';
import {
  BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Group, Mesh,
  MeshBasicMaterial, Vector3, type Texture,
} from 'three';
import { Builder } from '../../engine/build';
import { plain } from '../../objects/furniturePaint';
import { foliageCards } from './grove';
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
  const green = new Color(0x4d632e), lit = new Color(0xab9147), c=new Color();
  for (let i = 0; i < 11500; i++) {
    const a = rng()*Math.PI*2, r=.72+21*rng()**1.51;
    const x=Math.cos(a)*r, z=Math.sin(a)*r;
    const gold=lightPatch(x,z);
    if (z*z+x*x<.9 || rng()<.12-.09*gold) continue;
    const y=groundHeight(x,z)-.013;
    c.copy(green).lerp(lit,.78*gold+.19*rng());
    const d=rng()*Math.PI*2, w=.003+rng()*.0055, h=.088+rng()*.123;
    if (Math.abs(x)<2 && z> -2.25 && z<2.25) continue;
    const dx=Math.cos(d)*w, dz=Math.sin(d)*w;
    positions.push(x-dx,y,z-dz,x+dx,y,z+dz,x+dx*4.7,y+h,z+dz*4.7);
    for (const f of [.32,.41,.94]) colors.push(c.r*f,c.g*f,c.b*f);
    tips.push(0,0,1);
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
      transformed.x += tip*(.016*wave+wind*(.079+.029*wave));
      transformed.y -= tip*wind*.036;
    `);
  };
  return { mesh: new Mesh(geo,material), wind, time };
}


function lightPatch(x: number, z: number) {
  const broad=Math.sin(z*.12+x*.24+.76*Math.sin(z*.17))+.69*Math.cos(x*.31-z*.16);
  return smooth(.12,1.04,broad+.38*Math.sin(x*.54+z*.40));
}

function groundHeight(x: number, z: number) {
  const r=Math.hypot(x,z);
  const rise=.88*Math.sin(z*.15+x*.10)+.53*Math.cos(x*.194-z*.078);
  const ridge=3.5*Math.sin(x*.068+z*.045)*Math.cos(z*.063-x*.038);
  const clearing=smooth(3.5,40,r)*(z>0 ? 1.45+3.15*smooth(0,26,z) : 1.45);
  const underDeck=.17*(1-smooth(3.05,4.2,r));
  return .28+smooth(2.1,16,r)*rise+smooth(12,61,r)*ridge-clearing-7.5*smooth(118,229,r)-underDeck;
}

function trees(atlas: Texture) {
  const rng=random(903);
  const crowns=new Builder(plain), trunks=new Builder(plain);
  const cards: Parameters<typeof foliageCards>[1]=[];
  // Counterpart groves frame the clearing at 15, 40 and 80 metres, with their gaps offset.
  const clumps=[
    [-9,13,4.9,15],[10,12,4.6,14],[-19,35,9,31],[20,34,10,29],[-32,73,17,48],[40,69,17,45],
    [-10,-12,5.8,17],[13,-12,6.4,17],[-23,-32,11,27],[24,-35,11,27],[-33,-72,15,39],[31,-73,17,38],
  ];
  for (const [cx,cz,spread,count] of clumps) for (let i=0;i<count;i++) {
    const a=rng()*Math.PI*2,r=spread*Math.sqrt(rng());
    const x=cx+Math.cos(a)*r,z=cz+Math.sin(a)*r,y=groundHeight(x,z)-.08;
    const bush=i%4===2 || i%6===5;
    const h=bush ? .45+rng()*1.02 : 2.3+rng()*3.2;
    const width=h*(bush ? 1.35 : .69+.38*rng());
    const shade=.36+rng()*.21+.38*lightPatch(x,z);
    if (Math.hypot(cx,cz)>23) {
      cards.push({ x,y,z,width,height:h,picture:Math.floor(rng()*4),shade,crossed:Math.hypot(x,z)<34 });
      continue;
    }
    if (!bush) trunks.rod(h*.019,h*.64,[x,y+h*.32,z],{ top:h*.011,sides:5,color:0x51402b });
    const crop=Math.floor(rng()*4), spin=rng()*6.28;
    for (let lobe=0;lobe<4;lobe++) {
      const base=lobe<3 ? .75 : .93;
      const angle=spin+lobe*2.094;
      const offset=lobe<3 ? width*.22 : width*.04;
      const px=x+offset*Math.cos(angle), pz=z+offset*Math.sin(angle);
      crowns.surface(8,5,(u,v) => {
        const t=u*Math.PI*2, q=v*Math.PI;
        const ragged=1+.105*Math.sin(t*3.+q*6.+angle)+.075*Math.cos(t*5.-q*3.);
        const rr=width*(lobe<3 ? .31 : .26)*Math.sin(q)*ragged;
        return [px+Math.cos(t)*rr,y+h*(base+.25*Math.cos(q)),pz+Math.sin(t)*rr];
      },{
        uvAt:(u,v) => [(crop+.23+.54*u)/4,.18+.37*v],
        tintAt:(u,v) => shade*(.48+.53*(1-v)+.19*Math.cos(u*6.28-.8)),
      });
    }
  }
  for (const [band,[radius,count]] of [[87,98],[128,147],[185,188],[252,210]].entries()) for (let i=0;i<count;i++) {
    const a=(i+rng())/count*Math.PI*2, r=radius*(.79+.44*rng());
    const x=Math.sin(a)*r,z=Math.cos(a)*r;
    if (z>0 && Math.abs(x)<r*(.30-band*.052) && rng()<.85) continue;
    const height=(2.1+rng()*3.8)*(1+radius/185);
    const y=groundHeight(x,z)-.23;
    cards.push({ x,y,z,height,width:height*(.55+.48*rng()),picture:Math.floor(rng()*4),shade:.42+.41*rng() });
  }
  const forest=foliageCards(atlas,cards,true);
  const canopy=new Mesh(crowns.build(),new MeshBasicMaterial({ map:atlas,vertexColors:true,side:DoubleSide,fog:false }));
  const bark=new Mesh(trunks.build(),new MeshBasicMaterial({ vertexColors:true,fog:false }));
  return { ...forest,canopy,bark };
}

export function landscape(plate: Texture, upperClouds: Texture, mask: Texture, grassPhoto: Texture, atlas: Texture) {
  const root=new Group(), sky=dome(plate,upperClouds), blades=grass(), forest=trees(atlas);
  const flash={ value:0 }, wave={ value:-1200 };
  const waveLight=`
    float falloff=max(.006,.021-.00001*max(0.,8000.-wave));
    float front=exp(-abs(length(point.xz-vec2(${IMPACT.x.toFixed(1)},${IMPACT.z.toFixed(1)}))-wave)*falloff);
    vec3 shockLight=vec3(.52,.39,.25)*front;
  `;
  const land=relief(strip(192,[431,452,487,544,622,756],(a,row,band) => {
    const r=[1470,950,420,188,65,5][band];
    const projection=projectionRoundness(a);
    return [-Math.sin(a)*r, eye+(meadowHorizon-row)*r*projection/focal, Math.cos(a)*r];
  }),plate,`
    vec4 earth=wrapPlate(plate,painted.x,painted.y/756.);
    if(wrapPlate(distantSilhouette,painted.x,painted.y/756.).r<.48) discard;
    ${waveLight}
    gl_FragColor=vec4(earth.rgb*(1.+animate*vec3(1.5,1.04,.61))+shockLight,1.);
  `,flash);

  land.material.uniforms.distantSilhouette={ value:mask };
  land.material.uniforms.wave=wave;
  land.material.fragmentShader='uniform sampler2D distantSilhouette; uniform float wave;\n'+land.material.fragmentShader;

  const floorGeometry=strip(72,[0,1,2.5,4,6,8,11,14,18,22,27,33,40,49,59,72,86,104,126,155,191,229],(a,r) => {
    const x=Math.sin(a)*r,z=Math.cos(a)*r;
    return [x,groundHeight(x,z),z];
  });
  const floor=relief(floorGeometry,grassPhoto,`
    vec2 p=point.xz;
    vec2 warp=vec2(sin(p.y*.45+p.x*.19),cos(p.x*.66-p.y*.23));
    vec3 first=texture2D(plate,vec2(p.x*.81+p.y*.28,p.y*.91-p.x*.38)+warp*.4).rgb;
    vec3 second=texture2D(plate,vec2(p.x*.35-p.y*.624,p.x*.53+p.y*.31)-warp*.16).rgb;
    vec3 grass=mix(first,second,.45);
    float broad=sin(p.y*.12+p.x*.24+.76*sin(p.y*.17))+.69*cos(p.x*.31-p.y*.16);
    float gold=smoothstep(.12,1.04,broad+.38*sin(p.x*.54+p.y*.40));
    vec3 normal=normalize(cross(dFdx(point),dFdy(point)));
    float radiance=.72+.28*abs(dot(normal,vec3(-.44,.82,.37)));
    vec3 green=grass*vec3(.55,.82,.58);
    vec3 tawny=grass*vec3(2.02,1.26,.63);
    vec3 turf=mix(green,tawny,gold*.86)*radiance;
    float hollow=1.-smoothstep(-3.2,-.7,point.y+.61*sin(p.x*.09-p.y*.18));
    float mist=hollow*smoothstep(20.,77.,length(p))*(.31+.22*cos(p.x*.13+p.y*.078));
    turf=mix(turf,vec3(.071,.076,.070),mist);
    float far=smoothstep(87.,209.,length(p));
    float a=atan(-p.x,p.y);
    vec3 distant=wrapPlate(meadowPlate,a,mix(.72,.86,far)).rgb;
    turf=mix(turf,distant,far);
    ${waveLight}
    gl_FragColor=vec4(turf*(1.+animate*vec3(1.35,1.0,.50))+shockLight,1.);
  `,flash);
  floor.material.uniforms.meadowPlate={ value:plate };
  floor.material.uniforms.wave=wave;
  floor.material.fragmentShader='uniform sampler2D meadowPlate; uniform float wave;\n'+floor.material.fragmentShader;
  root.add(sky.mesh,land,floor,forest.mesh,forest.canopy,forest.bark,blades.mesh);
  return {
    root, floor, blades, trees:forest.clock,
    wave(time: number) {
      const distance=Math.hypot(IMPACT.x,IMPACT.z);
      // The front decelerates from the strike to the near meadow, where it crosses the listener.
      const travel=Math.max(0,(time-CUE.impact-1)/(CUE.shock-CUE.impact-1));
      wave.value=distance*(2*travel-travel*travel*.94)/1.06;
      if (travel>1) wave.value=distance+700*(time-CUE.shock);
    },
    brighten(value: number) {
      flash.value=sky.flash.value=value;
      blades.mesh.material.color.setRGB(.86+value*1.24,.87+value*.96,.66+value*.49);
      forest.flash.value=value;
      forest.canopy.material.color.setRGB(.49+value*.88,.51+value*.58,.33+value*.31);
      forest.bark.material.color.setRGB(.65+value*.65,.72+value*.44,.54+value*.18);
    },
  };
}

export const IMPACT=new Vector3(-2220,0,8000);
