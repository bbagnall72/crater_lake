import { DoubleSide, Mesh, MeshPhongMaterial, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { loadPictures } from '../../engine/art';
import fur from './art/mammoth-wool.webp?url';
import url from './art/parade.glb?url';

export const animals = ['Deer','Bear','Fox','Rabbit','Squirrel','Raccoon','Moose','Trout','Salmon'] as const;
export type Animal = typeof animals[number];
type Sculpture = Animal | `${Animal}Far` | 'Pelican' | 'Hummingbird' | 'Canoe' | 'Paddle' | 'MammothBody' | 'MammothHead';
type Motion = 'walk' | 'swim' | 'wing' | 'wool' | 'still';

const [model,wool]=await Promise.all([new GLTFLoader().loadAsync(url),loadPictures({ fur })]);
const uniform = (value = 0) => ({ value });
export function paradeClock() {
  return { time: uniform(), beat: uniform(), light: uniform(1), gust: uniform() };
}

export function sculpture(name: Sculpture, clock: ReturnType<typeof paradeClock>, motion: Motion = 'still') {
  const source = model.scene.getObjectByName(name) as Mesh;
  const paint = new MeshPhongMaterial({
    vertexColors: true, side: DoubleSide, shininess: 25, fog: false,
    specular: 0x827769,
  });
  const pivots: number[] = source.userData.pivots ?? [];
  const limbPivots = Array.from({ length: 4 }, (_,i) => new Vector3(...pivots.slice(i*3,i*3+3)));
  const flapping = name === 'Pelican' ? 'sin(dreamTime*3.6)*.49+.18' : 'sin(dreamTime*126.)*.86';
  const movement = {
    walk: `
      float swing=sin(dreamBeat + ((part==1. || part==4.) ? 0. : 3.14159));
      if (part>=1. && part<=4.) {
        center=limbPivots[int(part)-1];
        pitch=rot(swing*.28);
      }
      if (part==5.) yaw=rot(sin(dreamBeat)*.19);
    `,
    swim: `
      yaw=rot(-smoothstep(.12,1.2,-position.z)*sin(dreamBeat*1.25+position.z*2.)*.32);
      if (part==6.) leap.z=pow(.5+.5*sin(dreamBeat*.5),2.)*.30;
    `,
    wing: `
      if (part==1. || part==2.) roll=rot((part==1. ? -1. : 1.)*(${flapping}));
      if (part==3.) { center=vec3(0.,.248,-1.403); roll=rot(dreamTime*78.); }
    `,
    wool: `
      if (finish>.89) leap.xz=vec2(.031,.051)*(.27+dreamGust)*sin(position.y*6.+position.z*8.+dreamTime*7.);
    `,
    still: '',
  }[motion];
  paint.customProgramCacheKey = () => motion === 'wing' ? name : motion;
  paint.onBeforeCompile = shader => {
    if (motion==='wool') shader.uniforms.woolPhoto={ value:wool.fur };
    shader.uniforms.dreamTime = clock.time;
    shader.uniforms.dreamBeat = clock.beat;
    shader.uniforms.dreamLight = clock.light;
    shader.uniforms.dreamGust = clock.gust;
    shader.uniforms.limbPivots = { value: limbPivots };
    shader.vertexShader = `
      varying vec3 sculpturePoint;
      varying float sculptureFinish;
      uniform float dreamTime,dreamBeat,dreamGust;
      uniform vec3 limbPivots[4];
      mat2 rot(float a) { return mat2(cos(a),sin(a),-sin(a),cos(a)); }
    ` + shader.vertexShader.replace('#include <beginnormal_vertex>', `
      #include <beginnormal_vertex>
      float part=floor(uv.x*8.+.5), finish=1.-uv.y;
      vec3 center=vec3(0.),leap=vec3(0.);
      mat2 pitch=mat2(1.),yaw=mat2(1.),roll=mat2(1.);
      ${movement}
      objectNormal.yz=pitch*objectNormal.yz;
      objectNormal.xz=yaw*objectNormal.xz;
      objectNormal.xy=roll*objectNormal.xy;
    `).replace('#include <begin_vertex>', `
      #include <begin_vertex>
      transformed-=center;
      transformed.yz=pitch*transformed.yz;
      transformed.xz=yaw*transformed.xz;
      transformed.xy=roll*transformed.xy;
      transformed+=center+leap;
      sculpturePoint=position;
      sculptureFinish=finish;
    `);
    shader.fragmentShader = `
      varying vec3 sculpturePoint;
      varying float sculptureFinish;
      uniform float dreamLight;
      ${motion==='wool' ? 'uniform sampler2D woolPhoto;' : ''}
    ` + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec3 p=sculpturePoint;
      float f=sculptureFinish;
      float hair=sin(p.x*138.+sin(p.y*9.+p.z*16.)*.7)*sin(p.z*153.+p.y*13.);
      float clump=sin(p.x*45.+sin(p.y*9.+p.z*7.)*.8)*sin(p.z*59.+p.y*7.);
      float tarnish=sin(p.x*44.+sin(p.y*19.))*sin(p.z*57.+cos(p.x*37.)*1.8);
      float grain=sin(p.x*89.+p.y*100.+sin(p.z*9.)*.85);
      float brass=step(.28,f)*(1.-step(.47,f));
      float wood=step(.48,f)*(1.-step(.63,f));
      float fur=1.-step(.23,f)+step(.89,f);
      diffuseColor.rgb *= (1.+(hair*.19+clump*.19)*fur+grain*.075*wood)*dreamLight;
      diffuseColor.rgb *= 1.-.29*brass*smoothstep(.35,.91,tarnish);
      ${motion==='wool' ? `
        vec2 locks=vec2((p.x+.74*p.z)*2.05+.047*sin(p.y*6.+p.z*7.),p.y*.92);
        vec3 textile=texture2D(woolPhoto,locks).rgb;
        float fibres=sin((p.x+.71*p.z)*271.+sin(p.y*7.1+p.z*13.)*1.75);
        diffuseColor.rgb*=mix(vec3(1.),vec3(.53)+textile*2.35+fibres*.075,fur);
        float patina=smoothstep(.06,.59,.65*tarnish+.35*sin(p.y*24.+p.z*14.));
        diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.35,.64,.59),patina*brass*.55);
      ` : ''}
    `).replace('#include <specularmap_fragment>', `
      #include <specularmap_fragment>
      specularStrength*=.055+brass*.84+step(.64,f)*(1.-step(.87,f))*.16;
    `).replace('#include <emissivemap_fragment>', `
      #include <emissivemap_fragment>
      totalEmissiveRadiance+=diffuseColor.rgb*vec3(.28,.205,.13);
    `);
  };
  return new Mesh(source.geometry,paint);
}

export function titleArt() {
  return ['TitleSmall','TitleLarge'].map(name => {
    const mesh = (model.scene.getObjectByName(name) as Mesh).clone();
    mesh.material = new MeshPhongMaterial({
      color: 0xffc364, emissive: 0x825818, specular: 0xffeac1, shininess: 63, fog: false,
    });
    return mesh;
  });
}
