import { Group, Mesh, MeshPhongMaterial, type Texture } from 'three';
import { Builder } from '../../engine/build';
import { plain } from '../../objects/furniturePaint';
import { random, smooth } from './land';
import { dome, eye, focal, lakeHorizon, projectionRoundness, relief, strip } from './matte';

const LEVEL=-1.24;
const edge=(x: number) => 10.6+1.55*Math.sin(x*.105)+.56*Math.cos(x*.28);
const shore=(x: number,z: number) => .24-2.35*smooth(edge(x)-6,edge(x)+3.6,z);

export function beach(pebbles: Texture, skyPhoto: Texture, wallPhoto: Texture, islandPhoto: Texture, ripples: Texture, reflection: Texture) {
  const root=new Group(), dim={ value:0 }, clock={ value:0 };
  const sky=dome(skyPhoto,true);
  const wall=relief(strip(160,[178,191,211,232,256,284,315,343,371,396,416,434],(a,row) => {
    const r=830+54*Math.sin(a*7+row*.035)+22*Math.sin(a*19-row*.08);
    const z=r*projectionRoundness(a);
    return [-Math.sin(a)*r,eye+(lakeHorizon-row)*z/focal,Math.cos(a)*r];
  }),wallPhoto,`
    vec4 col=wrapSilhouette(plate,painted.x,clamp((painted.y-178.)/256.,.002,.997));
    if(col.a<.40) discard;
    gl_FragColor=vec4(col.rgb*(1.-animate*.75),1.);
  `,dim);

  const islandGeometry=strip(64,Array.from({length:17},(_,i) => 305+i*133/16),(a,row) => {
    const u=a/(Math.PI*2)+.5;
    const arch=Math.sin(Math.PI*u);
    const z=269-46*arch*Math.sin(Math.PI*(row-305)/133)+1.8*Math.sin(u*53.)*arch;
    return [-(259+614*u-672)*z/focal,eye+(lakeHorizon-row)*z/focal,z];
  });
  const island=relief(islandGeometry,islandPhoto,`
    vec4 col=texture2D(plate,vec2(painted.x/6.283185+.5,clamp((painted.y-305.)/133.,.002,.997)));
    if(col.a<.38) discard;
    gl_FragColor=vec4(col.rgb*(1.-animate*.61),1.);
  `,dim);

  const water=relief(strip(96,[.05,1200],(a,r) => [Math.sin(a)*r,LEVEL,Math.cos(a)*r]),ripples,`
    vec2 p=point.xz;
    float a=atan(-p.x,p.y);
    float row=412.+(1.93+1.24)*820./max(1.,length(p)*roundness(a));
    float crossWave=sin(p.x*.96+p.y*2.71-animate*1.45)*cos(p.x*1.29-p.y*.73);
    vec2 uv=p*vec2(.24,.61);
    vec3 ripple=texture2D(plate,uv+vec2(animate*.018,crossWave*.12-animate*.10)).rgb;
    vec3 broad=texture2D(plate,uv*vec2(-.71,.53)+vec2(.31,crossWave*.145+animate*.09)).rgb;
    float glint=smoothstep(.05,.30,.53*ripple.r+.47*broad.r);
    vec3 paintedWater=wrapPlate(reflection,a+crossWave*.0013,clamp((row-425.+crossWave*.63)/227.,.004,.996)).rgb;
    vec3 looseRipples=mix(ripple,broad,.48);
    float closeWater=smoothstep(605.,665.,row);
    float sunPath=exp(-pow(p.x/(1.7+length(p)*.041),2.));
    vec3 nearWater=mix(looseRipples,looseRipples*vec3(2.6,2.15,1.46),sunPath*(.36+.42*glint));
    vec3 water=mix(paintedWater,nearWater,.15+.32*smoothstep(.6,1.55,abs(a))+.53*closeWater)*(.87+.22*glint);
    float bank=10.6+1.55*sin(p.x*.105)+.56*cos(p.x*.28);
    float wave=bank+.69+.23*sin(animate*1.8+p.x*.22)+.11*sin(p.x*2.4+animate);
    float foam=exp(-abs(p.y-wave)*11.)*(.26+.74*glint);
    water=mix(water,vec3(.68,.67,.58),foam*.37);
    gl_FragColor=vec4(water*(1.-dim*.76),1.);
  `,clock);
  water.material.uniforms.dim=dim;
  water.material.uniforms.reflection={ value:reflection };
  water.material.fragmentShader='uniform float dim; uniform sampler2D reflection;\n'+water.material.fragmentShader;

  const ground=new Builder(plain);
  ground.surface(56,25,(u,v) => {
    const x=(u-.5)*330;
    const z=edge(x)+(v-.74)*(v>.74 ? 19 : 310);
    const rise=13+8*Math.sin(x*.029)+7*Math.cos(x*.064-z*.063);
    const inland=smooth(25,110,-z)*rise;
    return [x,shore(x,z)+inland,z];
  });
  const gravel=relief(ground.build(),pebbles,`
    vec2 p=point.xz;
    vec2 warped=p+vec2(.46*sin(p.y*.79)+.34*cos(p.x*.66),.49*sin(p.x*1.21)+.29*cos(p.y*.88));
    vec3 stones=texture2D(plate,vec2(warped.x*.51+warped.y*.18,warped.y*1.20-warped.x*.49)).rgb;
    vec3 sand=texture2D(plate,vec2(p.x*.19-p.y*.17,p.y*.77+p.x*.22)).rgb;
    float bank=10.6+1.55*sin(p.x*.105)+.56*cos(p.x*.28);
    float wet=smoothstep(-2.4,.2,p.y-bank+.19*sin(animate*1.85+p.x*.22));
    float patches=.49+.21*sin(p.x*.75+cos(p.y*.67)*2.8)+.18*cos(p.y*.78+sin(p.x*.64)*2.4);
    vec3 color=mix(stones,sand,.17+.29*wet+.51*patches);
    float inland=smoothstep(22.,70.,-p.y);
    float growth=.68+.22*sin(p.x*.23+cos(p.y*.31)*2.7);
    color=mix(color,color*vec3(.61,.68,.50)+vec3(.005,.013,.004),inland*growth);
    vec3 glaze=mix(vec3(.105,.113,.129),vec3(.38,.258,.12),exp(-pow(abs(p.x)/2.4,2.)));
    color=mix(color,color*.58+glaze*wet*.21,wet);
    float crest=bank+.06+.20*sin(animate*1.8+p.x*.22)+.065*sin(p.x*4.8);
    color=mix(color,vec3(.52,.51,.43),exp(-abs(p.y-crest)*23.)*wet*.23);
    gl_FragColor=vec4(color*(1.-dim*.65),1.);
  `,clock);
  gravel.material.uniforms.dim=dim;
  gravel.material.fragmentShader='uniform float dim;\n'+gravel.material.fragmentShader;

  const stones=new Builder(plain);
  const rng=random(172);
  const colors=[0x5b514d,0x76634f,0x8c7966,0x4e5056,0x9b8778,0x645951];
  for (let i=0;i<282;i++) {
    const x=(rng()-.5)*43, z=-16+rng()*28;
    if (z>edge(x)+.6) continue;
    const size=.023+rng()**4*.175;
    stones.ball(size,[x,shore(x,z)-.018,z],{ sides: size>.095 ? 6 : 4, scale: [1+rng()*.47,.44+rng()*.26,.68+rng()*.53], turn: [rng()*30,rng()*180,0], color: colors[i%colors.length] });
  }
  const rocks=new Mesh(stones.build(),new MeshPhongMaterial({
    vertexColors:true, fog:false, shininess:27, specular:0x544737, emissive:0x242127,
  }));
  root.add(sky.mesh,wall,island,water,gravel,rocks);
  return {
    root,
    update(seconds: number,darkness: number) {
      clock.value=sky.time.value=seconds;
      dim.value=sky.dim.value=darkness;
      rocks.material.color.setScalar(1-.62*darkness);
    },
  };
}
