import {
  CanvasTexture, DoubleSide, Mesh, MeshBasicMaterial, MeshPhongMaterial, PlaneGeometry, SRGBColorSpace, Vector2, Vector3, Vector4,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { loadPictures } from '../../engine/art';
import fur from './art/parade-coat.webp?url';
import wool from './art/mammoth-wool.webp?url';
import mammothReference from './art/mammoth-projection.webp?url';
import wildlifeReference from './art/wildlife-projection.webp?url';
import { mammothColor, mammothProjection, wildlifeColor, wildlifeProjection } from './paradeProjection';
import scales from './art/reptile-scales.webp?url';
import ages from './art/ages.glb?url';
import url from './art/parade.glb?url';

export const animals = ['Deer','Bear','Fox','Rabbit','Squirrel','Raccoon','Moose','Goat','Trout','Salmon',
  'Turtle','Snake','Crocodile','Triceratops','Longneck','Pterodactyl','Heron','Owl'] as const;
export type Animal = typeof animals[number];
type Sculpture = Animal | `${Animal}${'Mid' | 'Far'}` | 'Pelican' | 'PelicanFar' | 'CanoeBird' | 'Canoe' | 'Paddle' | 'MammothBody' | 'MammothHead';
type Motion = 'walk' | 'tread' | 'slither' | 'swim' | 'flap' | 'wing' | 'wool' | 'still';

const gaits: Partial<Record<Animal, Motion>> = {
  Trout: 'swim', Salmon: 'swim', Snake: 'slither', Crocodile: 'tread', Triceratops: 'tread', Longneck: 'tread',
  Pterodactyl: 'flap', Owl: 'flap',
};
export const gait = (animal: Animal) => gaits[animal] ?? 'walk';
const reptiles = ['Turtle','Snake','Crocodile','Triceratops','Longneck'];

const [model,past,photos]=await Promise.all([new GLTFLoader().loadAsync(url),new GLTFLoader().loadAsync(ages),
  loadPictures({ fur,wool,scales,mammothReference,wildlifeReference },['fur','wool','scales'])]);
const references = ['Deer','Bear','Fox','Raccoon','Moose'];
const uniform = (value = 0) => ({ value });
export function paradeClock() {
  return { time: uniform(), beat: uniform(), light: uniform(1), gust: uniform(), fade: uniform() };
}

export function sculpture(name: Sculpture, clock: ReturnType<typeof paradeClock>, motion: Motion = 'still') {
  const source = (model.scene.getObjectByName(name) ?? past.scene.getObjectByName(name)) as Mesh;
  const pelican=name==='Pelican' || name==='PelicanFar', canoeBird=name==='CanoeBird', mammoth=motion==='wool';
  const mammothHead=name==='MammothHead';
  const instrument=source.userData.instrument;
  const referenceIndex=references.findIndex(species=>name===species || name===species+'Mid');
  const projected=referenceIndex>=0;
  const scaly=reptiles.findIndex(species=>name.startsWith(species));
  const paint = new MeshPhongMaterial({
    vertexColors: true, side: DoubleSide, shininess: 31, fog: false,
    specular: mammoth ? 0x877962 : 0xa48e73,
  });
  if (canoeBird) {
    paint.transparent=true;
    paint.forceSinglePass=true;
  }
  const pivots: number[] = source.userData.pivots ?? [];
  const limbPivots = Array.from({ length: 4 }, (_,i) => new Vector3(...pivots.slice(i*3,i*3+3)));
  const bounding=name.startsWith('Rabbit') || name.startsWith('Squirrel');
  const heavy=['Bear','Moose','Triceratops','Longneck','Turtle','Crocodile'].some(species=>name.startsWith(species));
  const step = `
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
    `;
  const movement = {
    walk: step,
    // Heavy bodies swing their tails against the step.
    tread: step+`
      if (part==0.) yaw=rot(smoothstep(tail.x,tail.y,-position.z)*sin(cycles*6.283)*.17);
    `,
    // Each part of the snake follows the same winding path over the sand.
    slither: `
      float along=position.z+cycles*stride;
      leap.x=.27*sin(along*3.4)*(1.-smoothstep(.1,.85,position.z)*.65);
      yaw=rot(-.55*cos(along*3.4)*(1.-smoothstep(-.4,.4,position.z)));
      center=vec3(0.,0.,position.z);
    `,
    flap: `
      center=limbPivots[0];
      if (part==1. || part==2.) {
        float side=part==1. ? -1. : 1.;
        float stroke=cycles*6.283;
        roll=rot(side*(.10+.36*sin(stroke)+.20*smoothstep(.3,1.,abs(position.x)/(wingspan))*sin(stroke-.9)));
      } else leap.y=-.05*wingspan*sin(cycles*6.283);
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
      if (part==4. || part==5.) {
        float side=part==4. ? -1. : 1.;
        roll=rot(side*(.14+.17*sin(dreamTime*145.)));
        yaw=rot(side*.25*cos(dreamTime*145.));
      }
    `,
    wool: `
      if (finish>.89) leap.xz=vec2(.023,.039)*(.27+dreamGust)*sin(position.y*6.+position.z*8.+dreamTime*7.);
    `,
    still: '',
  }[motion];

  paint.customProgramCacheKey = () => motion === 'wing' || mammoth ? name : projected ? 'wildlife' : scaly>=0 ? `scales-${motion}` : motion;
  paint.onBeforeCompile = shader => {
    shader.uniforms.coatPhoto={ value:mammoth ? photos.wool : scaly>=0 ? photos.scales : photos.fur };
    shader.uniforms.tail={ value:new Vector2().fromArray(source.userData.tail ?? [1,2]) };
    shader.uniforms.wingspan={ value:name.startsWith('Pterodactyl') ? 2.9 : 1. };
    shader.uniforms.scaleSize={ value:[2.1,3.1,1.35,.62,.55][scaly] ?? 1 };
    if (mammoth || projected) shader.uniforms.referencePhoto={ value:mammoth ? photos.mammothReference : photos.wildlifeReference };
    if (projected) shader.uniforms.referenceTile={ value:new Vector2(referenceIndex%4,Math.floor(referenceIndex/4)) };
    shader.uniforms.dreamTime=clock.time;
    shader.uniforms.dreamBeat=clock.beat;
    shader.uniforms.dreamLight=clock.light;
    shader.uniforms.dreamGust=clock.gust;
    shader.uniforms.dreamFade=clock.fade;
    shader.uniforms.limbPivots={ value:limbPivots };
    if (instrument) shader.uniforms.headPivot={ value:new Vector3().fromArray(source.userData.headPivot) };
    shader.uniforms.stride={ value:source.userData.stride ?? .83 };
    shader.uniforms.footfall={ value: bounding ? new Vector4(.06,0,.49,.44) : new Vector4(.25,.75,0,.5) };
    shader.uniforms.stance={ value:bounding ? .33 : heavy ? .70 : .64 };
    shader.uniforms.footLift={ value:bounding ? .67 : heavy ? .17 : .24 };
    shader.uniforms.boundLift={ value:bounding ? .055 : 0 };
    shader.vertexShader = `
      varying vec3 sculpturePoint, sculptureWorldNormal, sculptureLocalNormal;
      varying float sculptureFinish, sculpturePart;
      uniform float dreamTime,dreamBeat,dreamGust,stride;
      uniform vec3 limbPivots[4];
      uniform vec4 footfall;
      uniform float stance,footLift,boundLift,wingspan;
      uniform vec2 tail;
      ${instrument ? 'uniform vec3 headPivot;' : ''}
      #ifdef USE_INSTANCING
        attribute vec2 paradeMotion;
      #endif
      mat2 rot(float a) { return mat2(cos(a),sin(a),-sin(a),cos(a)); }
    ` + shader.vertexShader.replace('#include <beginnormal_vertex>', `
      #include <beginnormal_vertex>
      float part=floor(uv.x*8.+.5), finish=1.-uv.y;
      float cycles=dreamTime*1.9;
      #ifdef USE_INSTANCING
        cycles=paradeMotion.x/stride;
      #endif
      vec3 center=vec3(0.),leap=vec3(0.);
      mat2 pitch=mat2(1.),yaw=mat2(1.),roll=mat2(1.);
      ${movement}
      ${instrument ? `
        #ifdef USE_INSTANCING
          if (part>=6.) { center=headPivot; yaw=rot(-paradeMotion.y); }
        #endif
      ` : ''}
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
      ${motion==='walk' || motion==='tread' ? '' : 'transformed.yz=pitch*transformed.yz;'}
      transformed.xz=yaw*transformed.xz;
      transformed.xy=roll*transformed.xy;
      transformed+=center+leap;
      sculpturePoint=position;
      sculptureLocalNormal=normal;
      sculptureFinish=finish;
      sculpturePart=part;
    `);
    shader.fragmentShader = `
      varying vec3 sculpturePoint, sculptureWorldNormal, sculptureLocalNormal;
      varying float sculptureFinish, sculpturePart;
      uniform float dreamLight,dreamFade,scaleSize;
      uniform sampler2D coatPhoto;
      ${mammoth ? mammothProjection : projected ? wildlifeProjection : ''}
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
      ${scaly>=0 ? `
        if (f>.70 && f<.80 && sculpturePart<5.9) {
          vec3 side=pow(abs(normalize(sculptureLocalNormal)),vec3(4.));
          vec3 q=p*scaleSize;
          hair=dot(side,vec3(texture2D(coatPhoto,q.zy).r,texture2D(coatPhoto,q.xz).r,texture2D(coatPhoto,q.xy).r))/(side.x+side.y+side.z);
          diffuseColor.rgb*=.50+.92*hair;
        }
      ` : ''}
      float grain=sin(p.x*112.+p.y*19.+sin(p.z*8.+p.x*17.)*1.35);
      float tarnish=.48*sin(p.x*17.+sin(p.z*31.))*sin(p.z*29.+p.y*20.)
                   +.52*cos(p.z*13.-p.y*13.+sin(p.x*32.));
      diffuseColor.rgb *= (1.+(hair-.5)*${mammoth ? '.48' : '.42'}*fur+grain*.057*wood)*dreamLight;
      diffuseColor.rgb *= vec3(1.)-vec3(.24,.29,.36)*brass*smoothstep(.08,.8,tarnish);
      ${mammoth ? mammothColor(mammothHead) : projected ? wildlifeColor : ''}
      ${canoeBird ? `
        float part=floor(sculpturePart+.5);
        bool wingBlur=part==4. || part==5.;
        float sheen=.5+.5*sin(14.*normalize(sculptureWorldNormal).z-6.*normalize(sculptureWorldNormal).y);
        if (wingBlur) {
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.41,.61,.53),.34);
          diffuseColor.a=clamp((f-.64)/.24,0.,.52);
          if (diffuseColor.a<.004) discard;
        } else if (part==7.) {
          vec3 feather=mix(vec3(.010,.28,.153),vec3(.025,.19,.41),sheen);
          if (p.z>.104 && p.y<.079) feather=mix(vec3(.26,.013,.055),vec3(.65,.083,.063),sheen);
          diffuseColor.rgb=mix(diffuseColor.rgb,feather,.76);
        }
      ` : ''}
    `).replace('#include <specularmap_fragment>', `
      #include <specularmap_fragment>
      specularStrength*=.037+brass*.94+wood*.18+step(.64,f)*(1.-step(.87,f))*${canoeBird ? '.57' : '.13'};
      ${canoeBird ? 'if (wingBlur) specularStrength*=.08;' : ''}
      ${mammoth ? 'specularStrength*=1.-.98*brass*bore;' : ''}
    `).replace('#include <emissivemap_fragment>', `
      #include <emissivemap_fragment>
      vec3 worldN=normalize(sculptureWorldNormal);
      float facing=abs(dot(normal,normalize(vViewPosition)));
      float edge=pow(1.-facing,2.2)*smoothstep(-.09,.71,dot(worldN,normalize(vec3(.02,.42,1.))));
      ${mammoth ? `
        vec3 warmKey=mix(vec3(.97,.77,.60),vec3(.80,.68,.55),brass);
        totalEmissiveRadiance+=diffuseColor.rgb*warmKey*(.48+.52*goldKey)*(1.-.76*bore);
      ` : 'totalEmissiveRadiance+=diffuseColor.rgb*vec3(.32,.28,.23);'}
      ${mammoth ? `
        totalEmissiveRadiance+=edge*diffuseColor.rgb*vec3(.41,.25,.14)*dreamLight*(1.-bore);
      ` : 'totalEmissiveRadiance+=edge*vec3(.34,.173,.066)*dreamLight*(.38+.62*fur);'}
      ${instrument ? `
        if (sculpturePart>=5.9) {
          vec3 viewer=inverseTransformDirection(vViewPosition,viewMatrix);
          vec3 bounce=normalize(normalize(vec3(-.43,.82,-.41))+viewer);
          float gloss=pow(abs(dot(worldN,bounce)),9.);
          totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.87,.66)*gloss*(.78*brass+.41*wood);
        }
      ` : ''}
    `);
  };
  const mesh=new Mesh(source.geometry,paint);
  mesh.name=name;
  mesh.userData.stride=source.userData.stride;
  if (instrument) mesh.userData.instrument=instrument;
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
