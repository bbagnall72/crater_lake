import {
  CanvasTexture, DoubleSide, Mesh, MeshBasicMaterial, MeshPhongMaterial, PlaneGeometry, SRGBColorSpace, Vector3, Vector4,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { loadPictures } from '../../engine/art';
import fur from './art/parade-coat.webp?url';
import wool from './art/mammoth-wool.webp?url';
import url from './art/parade.glb?url';

export const animals = ['Deer','Bear','Fox','Rabbit','Squirrel','Raccoon','Moose','Goat','Trout','Salmon'] as const;
export type Animal = typeof animals[number];
type Sculpture = Animal | `${Animal}${'Mid' | 'Far'}` | 'Pelican' | 'PelicanFar' | 'Hummingbird' | 'Canoe' | 'Paddle' | 'MammothBody' | 'MammothHead';
type Motion = 'walk' | 'swim' | 'wing' | 'wool' | 'still';

const [model,photos]=await Promise.all([new GLTFLoader().loadAsync(url),loadPictures({ fur,wool },['fur','wool'])]);
const uniform = (value = 0) => ({ value });
export function paradeClock() {
  return { time: uniform(), beat: uniform(), light: uniform(1), gust: uniform(), fade: uniform() };
}

export function sculpture(name: Sculpture, clock: ReturnType<typeof paradeClock>, motion: Motion = 'still') {
  const source = model.scene.getObjectByName(name) as Mesh;
  const pelican=name==='Pelican' || name==='PelicanFar', hummingbird=name==='Hummingbird', mammoth=motion==='wool';
  const paint = new MeshPhongMaterial({
    vertexColors: true, side: DoubleSide, shininess: 31, fog: false,
    specular: mammoth ? 0x877962 : 0xa48e73,
  });
  if (hummingbird) {
    paint.transparent=true;
    paint.forceSinglePass=true;
  }
  const pivots: number[] = source.userData.pivots ?? [];
  const limbPivots = Array.from({ length: 4 }, (_,i) => new Vector3(...pivots.slice(i*3,i*3+3)));
  const bounding=name.startsWith('Rabbit') || name.startsWith('Squirrel');
  const heavy=name.startsWith('Bear') || name.startsWith('Moose');
  const movement = {
    walk: `
      if (part>=1. && part<=4.) {
        vec3 hip=limbPivots[int(part)-1];
        float phase=fract(cycles+footfall[int(part)-1]);
        float recovery=clamp((phase-stance)/(1.-stance),0.,1.);
        float halfStance=stance*.5;
        float reach=phase<stance ? halfStance-phase : mix(-halfStance,halfStance,smoothstep(0.,1.,recovery));
        float ankle=1.-clamp(position.y/hip.y,0.,1.);
        leap.z=reach*stride*ankle;
        leap.y=footLift*hip.y*pow(sin(recovery*3.14159),2.)*ankle;
        pitch=rot(reach*.22*ankle);
      }
      leap.y+=boundLift*pow(max(0.,sin((cycles+.50)*6.283)),2.);
      if (part==5.) yaw=rot(sin(cycles*6.283)*.067);
    `,
    swim: `
      yaw=rot(-smoothstep(.11,1.30,-position.z)*sin(cycles*6.283+position.z*2.7)*.31);
      if (part==6.) leap.z=pow(.5+.5*sin(dreamBeat*.5),2.)*.20;
    `,
    wing: pelican ? `
      if (part==1. || part==2.) {
        float side=part==1. ? -1. : 1.;
        float beating=smoothstep(-.46,.65,sin(dreamTime*.74));
        float stroke=dreamTime*4.45;
        float wrist=smoothstep(1.12,2.78,abs(position.x));
        roll=rot(side*(.12+beating*(sin(stroke)*.59+wrist*sin(stroke-.78)*.29)));
      }
      if (part==3.) { center=vec3(0.,.248,-1.403); roll=rot(dreamTime*78.); }
    ` : `
      if (part==1. || part==2.) {
        float side=part==1. ? -1. : 1.;
        roll=rot(side*(.21+sin(dreamTime*145.)*.53));
        yaw=rot(side*cos(dreamTime*145.)*.57);
      } else if (part==4. || part==5.) {
        float side=part==4. ? -1. : 1.;
        yaw=rot(side*(.30*sin(dreamTime*213.+position.y*3.)));
      }
    `,
    wool: `
      if (finish>.89) leap.xz=vec2(.023,.039)*(.27+dreamGust)*sin(position.y*6.+position.z*8.+dreamTime*7.);
    `,
    still: '',
  }[motion];

  paint.customProgramCacheKey = () => motion === 'wing' ? name : motion;
  paint.onBeforeCompile = shader => {
    shader.uniforms.coatPhoto={ value:mammoth ? photos.wool : photos.fur };
    shader.uniforms.dreamTime=clock.time;
    shader.uniforms.dreamBeat=clock.beat;
    shader.uniforms.dreamLight=clock.light;
    shader.uniforms.dreamGust=clock.gust;
    shader.uniforms.dreamFade=clock.fade;
    shader.uniforms.limbPivots={ value:limbPivots };
    shader.uniforms.stride={ value:source.userData.stride ?? .83 };
    shader.uniforms.footfall={ value: bounding ? new Vector4(.06,0,.49,.44) : new Vector4(.25,.75,0,.5) };
    shader.uniforms.stance={ value:bounding ? .33 : heavy ? .70 : .64 };
    shader.uniforms.footLift={ value:bounding ? .67 : heavy ? .17 : .24 };
    shader.uniforms.boundLift={ value:bounding ? .055 : 0 };
    shader.vertexShader = `
      varying vec3 sculpturePoint, sculptureWorldNormal;
      varying float sculptureFinish, sculpturePart;
      uniform float dreamTime,dreamBeat,dreamGust,stride;
      uniform vec3 limbPivots[4];
      uniform vec4 footfall;
      uniform float stance,footLift,boundLift;
      #ifdef USE_INSTANCING
        attribute float gaitDistance;
      #endif
      mat2 rot(float a) { return mat2(cos(a),sin(a),-sin(a),cos(a)); }
    ` + shader.vertexShader.replace('#include <beginnormal_vertex>', `
      #include <beginnormal_vertex>
      float part=floor(uv.x*8.+.5), finish=1.-uv.y;
      float cycles=dreamTime*1.9;
      #ifdef USE_INSTANCING
        cycles=gaitDistance/stride;
      #endif
      vec3 center=vec3(0.),leap=vec3(0.);
      mat2 pitch=mat2(1.),yaw=mat2(1.),roll=mat2(1.);
      ${movement}
      objectNormal.yz=pitch*objectNormal.yz;
      objectNormal.xz=yaw*objectNormal.xz;
      objectNormal.xy=roll*objectNormal.xy;
      vec3 worldNormal=objectNormal;
      #ifdef USE_INSTANCING
        worldNormal=mat3(instanceMatrix)*worldNormal;
      #endif
      sculptureWorldNormal=normalize(mat3(modelMatrix)*worldNormal);
    `).replace('#include <begin_vertex>', `
      #include <begin_vertex>
      transformed-=center;
      // Pitch changes the lighting on flexed legs. Their stance translation is set in metres.
      ${motion==='walk' ? '' : 'transformed.yz=pitch*transformed.yz;'}
      transformed.xz=yaw*transformed.xz;
      transformed.xy=roll*transformed.xy;
      transformed+=center+leap;
      sculpturePoint=position;
      sculptureFinish=finish;
      sculpturePart=part;
    `);
    shader.fragmentShader = `
      varying vec3 sculpturePoint, sculptureWorldNormal;
      varying float sculptureFinish, sculpturePart;
      uniform float dreamLight,dreamFade;
      uniform sampler2D coatPhoto;
    ` + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      if (dreamFade>0. && fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))))<dreamFade) discard;
      vec3 p=sculpturePoint;
      float f=sculptureFinish;
      float brass=step(.28,f)*(1.-step(.47,f));
      float wood=step(.48,f)*(1.-step(.63,f));
      float fur=1.-step(.23,f)+step(.89,f);
      float hair=0.;
      if (fur>.5) {
        vec2 coat=vec2(p.x*.78+p.z*.53,p.y*.88-p.z*.31);
        ${mammoth ? `
          hair=texture2D(coatPhoto,vec2(p.x*.54+p.z*.65,p.y*.48)).r;
        ` : `
          hair=.59*texture2D(coatPhoto,coat*7.1).r+.41*texture2D(coatPhoto,coat.yx*10.4+.17).r;
        `}
      }
      float grain=sin(p.x*112.+p.y*19.+sin(p.z*8.+p.x*17.)*1.35);
      float tarnish=.48*sin(p.x*17.+sin(p.z*31.))*sin(p.z*29.+p.y*20.)
                   +.52*cos(p.z*13.-p.y*13.+sin(p.x*32.));
      diffuseColor.rgb *= (1.+(hair-.5)*${mammoth ? '.48' : '.42'}*fur+grain*.057*wood)*dreamLight;
      diffuseColor.rgb *= vec3(1.)-vec3(.24,.29,.36)*brass*smoothstep(.08,.8,tarnish);
      ${mammoth ? `
        diffuseColor.rgb *= mix(vec3(1.),vec3(.46,.51,.62),fur);
        float radial=length(vec2(p.x,.974*(p.y-.42)-.228*(p.z-.49)));
        float mouth=smoothstep(.17,.37,p.y)*smoothstep(.88,1.15,p.z);
        float bore=mouth*(1.-smoothstep(.07,.47,radial));
        vec3 patina=mix(vec3(.59,.65,.65),vec3(.94,.86,.73),smoothstep(-.47,.49,tarnish));
        diffuseColor.rgb*=mix(vec3(1.),patina*(1.-.78*bore),brass);
      ` : ''}
      ${hummingbird ? `
        float sheen=.5+.5*sin(14.*normalize(sculptureWorldNormal).z-6.*normalize(sculptureWorldNormal).y);
        if (sculpturePart>3.5) {
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.44,.68,.58),.56);
          diffuseColor.a=.19;
        } else if (f>.65 && p.y>.003 && p.z<.212) {
          vec3 feather=mix(vec3(.013,.256,.155),vec3(.025,.18,.33),sheen);
          if (p.z>.104 && p.y<.079) feather=mix(vec3(.28,.016,.05),vec3(.61,.105,.068),sheen);
          diffuseColor.rgb=mix(diffuseColor.rgb,feather,.78);
        }
      ` : ''}
    `).replace('#include <specularmap_fragment>', `
      #include <specularmap_fragment>
      specularStrength*=.037+brass*.94+wood*.18+step(.64,f)*(1.-step(.87,f))*${hummingbird ? '.57' : '.13'};
      ${mammoth ? 'specularStrength*=1.-.93*brass*bore;' : ''}
    `).replace('#include <emissivemap_fragment>', `
      #include <emissivemap_fragment>
      vec3 worldN=normalize(sculptureWorldNormal);
      float facing=abs(dot(normal,normalize(vViewPosition)));
      float edge=pow(1.-facing,2.2)*smoothstep(-.09,.71,dot(worldN,normalize(vec3(.02,.42,1.))));
      totalEmissiveRadiance+=diffuseColor.rgb*vec3(${mammoth ? '.56,.52,.48' : '.32,.28,.23'});
      totalEmissiveRadiance+=edge*vec3(${mammoth ? '.16,.096,.054' : '.34,.173,.066'})*dreamLight*(.38+.62*fur);
    `);
  };
  const mesh=new Mesh(source.geometry,paint);
  mesh.name=name;
  mesh.userData.stride=source.userData.stride;
  return mesh;
}

export function titleArt() {
  const canvas=document.createElement('canvas');
  canvas.width=1536;
  canvas.height=480;
  const pen=canvas.getContext('2d')!;
  pen.textAlign='center';
  pen.textBaseline='middle';
  const letters=(words: string, y: number, size: number) => {
    pen.font=`bold ${size}px Georgia, "DejaVu Serif", serif`;
    const gold=pen.createLinearGradient(0,y-size*.44,0,y+size*.44);
    gold.addColorStop(0,'#ffffd6');
    gold.addColorStop(.36,'#ffe388');
    gold.addColorStop(.62,'#f4be49');
    gold.addColorStop(1,'#ce7c19');
    pen.lineJoin='round';
    pen.shadowColor='#f5ab47';
    pen.shadowBlur=31;
    pen.strokeStyle='#3a1b09';
    pen.lineWidth=size*.106;
    pen.strokeText(words,768,y,1390);
    pen.shadowBlur=0;
    pen.strokeText(words,768,y,1390);
    pen.fillStyle=gold;
    pen.fillText(words,768,y,1390);
  };
  letters('THE MYSTERY OF',137,100);
  letters('CRATER LAKE',300,208);
  const map=new CanvasTexture(canvas);
  map.colorSpace=SRGBColorSpace;
  const title=new Mesh(new PlaneGeometry(1,480/1536),new MeshBasicMaterial({
    map,transparent:true,depthTest:false,depthWrite:false,toneMapped:false,fog:false,
  }));
  title.name='The Mystery of Crater Lake';
  title.renderOrder=18;
  return title;
}
