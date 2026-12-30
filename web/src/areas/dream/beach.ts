import { Group, IcosahedronGeometry, Mesh, MeshPhongMaterial, OctahedronGeometry, type Texture } from 'three';
import { Builder } from '../../engine/build';
import { plain } from '../../objects/furniturePaint';
import { random, smooth } from './land';
import { foliageCards } from './grove';
import { dome, eye, focal, lakeHorizon, projectionRoundness, relief, strip } from './matte';

const LEVEL=-1.24;
const edge=(x: number) => 10.6+1.55*Math.sin(x*.105)+.56*Math.cos(x*.28);
const shore=(x: number,z: number) => .28-2.35*smooth(edge(x)-7.8,edge(x)+4.65,z);

export function beachHeight(x: number,z: number) {
  const inland=smooth(4.5,16,-z);
  const bank=2.6+1.78*Math.sin(x*.098-z*.064)+.71*Math.cos(x*.217+z*.17);
  const dunes=inland*bank*(.62+.38*Math.cos(z*.24+x*.09))+
    smooth(13,49,-z)*(4.7+2.7*Math.cos(x*.073-z*.055))+
    smooth(49,140,-z)*(11+6*Math.sin(x*.041+z*.048));
  return shore(x,z)+dunes;
}

const shoreline = `
  float bank=10.6+1.55*sin(p.x*.105)+.56*cos(p.x*.28);
  float wash=p.y-bank+.25;
  float chop=sin(p.x*.53-p.y*.81)+.47*sin(p.x*2.84+p.y*2.3);
  float swash=.20*sin(animate*1.71+p.x*.22)+.095*chop;
  float broken=smoothstep(-.85,.57,sin(p.x*17.7+p.y*8.)+sin(p.x*8.37-p.y*23.1)*.54);
`;

export function beach(pebbles: Texture, skyPhoto: Texture, upperClouds: Texture, wallPhoto: Texture, islandPhoto: Texture,
  ripples: Texture, reflection: Texture, sandPhoto: Texture, pinePhoto: Texture) {
  const root=new Group(), dim={ value:0 }, clock={ value:0 };
  const sky=dome(skyPhoto,upperClouds,true);
  const wall=relief(strip(112,[178,196,219,245,273,306,341,376,409,434],(a,row) => {
    const r=830+54*Math.sin(a*7+row*.035)+22*Math.sin(a*19-row*.08);
    const z=r*projectionRoundness(a);
    const recess=smooth(.70,1.56,Math.abs(a));
    const h=(lakeHorizon-row)*z/focal;
    return [-Math.sin(a)*r,eye+h*(1-.69*recess)+recess*(7*Math.sin(a*7)+10*Math.cos(a*2.4)),Math.cos(a)*r];
  }),wallPhoto,`
    float a=painted.x;
    float outer=clamp(.51+.29*sin(a*2.7+.6)+.15*cos(a*4.4+1.6),.022,.977);
    float front=clamp(column(clamp(a,-.686,.686))/1344.,.004,.996);
    float u=mix(front,outer,smoothstep(.677,.98,abs(a)));
    vec4 col=texture2D(plate,vec2(u,clamp((painted.y-178.)/256.,.002,.997)));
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
    ${shoreline}
    float crest=swash+.48+.24*sin(p.x*.49-animate*.85);
    float smallWave=exp(-abs(wash-crest)*6.4);
    float nextWave=exp(-abs(wash-crest-1.13-.28*sin(p.x*.31+animate*.49))*7.1);
    float foam=(smallWave*.71+nextWave*.31)*(.40+.60*broken);
    water*=1.-.12*exp(-abs(wash-crest-.24)*4.);
    water=mix(water,vec3(.68,.66,.59),foam);
    gl_FragColor=vec4(water*(1.-dim*.76),1.);
  `,clock);
  water.material.uniforms.dim=dim;
  water.material.uniforms.reflection={ value:reflection };
  water.material.fragmentShader='uniform float dim; uniform sampler2D reflection;\n'+water.material.fragmentShader;

  const ground=new Builder(plain);
  const bands=[-176,-142,-112,-87,-67,-51,-39,-30,-24,-20,-16,-12,-9,-6,-4,-2.5,-1.4,-.7,-.25,.15,.52,1.15,2.1,3.6,6];
  ground.surface(58,bands.length-1,(u,v) => {
    const x=(u-.5)*(64+260*Math.abs(2*u-1)**2.2);
    const row=Math.max(0,Math.min(bands.length-2,Math.floor(v*(bands.length-1))));
    const blend=v*(bands.length-1)-row;
    const z=edge(x)+bands[row]+(bands[row+1]-bands[row])*blend;
    return [x,beachHeight(x,z),z];
  });
  const gravel=relief(ground.build(),pebbles,`
    vec2 p=point.xz;
    vec2 warped=p+vec2(.29*sin(p.y*.79)+.24*cos(p.x*.66),.38*sin(p.x*1.21)+.29*cos(p.y*.88));
    vec3 coarse=texture2D(plate,vec2(warped.x*.51+warped.y*.18,warped.y*1.20-warped.x*.49)).rgb;
    vec3 grit=texture2D(plate,vec2(p.x*.19-p.y*.17,p.y*.77+p.x*.22)).rgb;
    ${shoreline}
    float wet=smoothstep(-5.1,-1.45,wash+swash*.27+.15*chop);
    float patches=.49+.21*sin(p.x*.75+cos(p.y*.67)*2.8)+.18*cos(p.y*.78+sin(p.x*.64)*2.4);
    vec3 color=mix(coarse,grit,.17+.37*wet+.41*patches);
    vec3 sand=texture2D(dune,vec2(warped.x*.25-p.y*.17,p.y*.91+p.x*.31)).rgb;
    float inland=smoothstep(1.0,14.,-p.y);
    float growth=smoothstep(.16,.83,sin(p.x*.26+cos(p.y*.26)*1.8)*cos(p.y*.31-p.x*.24));
    vec3 normal=normalize(cross(dFdx(point),dFdy(point)));
    float lambert=.67+.33*abs(dot(normal,vec3(-.46,.85,.25)));
    vec3 duneColor=mix(sand*vec3(.92,.90,.78),sand*vec3(.66,.70,.52),growth*.70)*lambert;
    color=mix(color,duneColor,inland*(.82+.18*growth));
    vec3 glaze=mix(vec3(.027,.036,.048),vec3(.20,.137,.065),exp(-pow(abs(p.x)/2.8,2.)));
    color=mix(color,color*.38+glaze*.24,wet);
    float runup=wash+.98-swash+.14*chop;
    float lip=exp(-abs(runup)*15.)*(.10+.90*broken);
    color=mix(color,vec3(.59,.58,.51),lip*.61);
    gl_FragColor=vec4(color*(1.-dim*mix(.68,.49,inland)),1.);
  `,clock);
  gravel.material.uniforms.dim=dim;
  gravel.material.uniforms.dune={ value:sandPhoto };
  gravel.material.fragmentShader='uniform float dim; uniform sampler2D dune;\n'+gravel.material.fragmentShader;

  const stones=new Builder(plain);
  const rng=random(172);
  const colors=[0x5b514d,0x76634f,0x8c7966,0x4e5056,0x9b8778,0x645951];
  const cobble=new OctahedronGeometry(1), stoneShape=new IcosahedronGeometry(1), boulder=new IcosahedronGeometry(1,1);
  for (const geometry of [stoneShape,boulder]) {
    const shape=geometry.getAttribute('position');
    for (let i=0;i<shape.count;i++) {
      const x=shape.getX(i),y=shape.getY(i),z=shape.getZ(i);
      const cut=1+.13*Math.sin(6.4*x+8.3*y-4.2*z);
      shape.setXYZ(i,x*cut,y*cut,z*cut);
    }
    geometry.computeVertexNormals();
    const normals=geometry.getAttribute('normal');
    for (let i=0;i<shape.count;i++) {
      const x=shape.getX(i),y=shape.getY(i),z=shape.getZ(i),r=Math.hypot(x,y,z);
      normals.setXYZ(i,.48*normals.getX(i)+.52*x/r,.48*normals.getY(i)+.52*y/r,.48*normals.getZ(i)+.52*z/r);
    }
  }
  function stone(x: number,z: number,size: number) {
    const wet=smooth(edge(x)-2.6,edge(x),z);
    const form=size>.31 ? boulder : size>.11 ? stoneShape : cobble;
    stones.add(form,{
      at:[x,beachHeight(x,z)-.14*size,z], scale:[size*(1+rng()*.43),size*(.44+rng()*.35),size*(.75+rng()*.54)],
      turn:[rng()*31,rng()*180,rng()*22],color:wet>.6 ? 0x4e4743 : colors[Math.floor(rng()*colors.length)],
    });
  }
  for (let i=0;i<525;i++) {
    const x=(rng()-.5)*(i<315 ? 38 : 31);
    const z=i<315 ? edge(x)-6.6*rng()**1.38 : -9+19*rng();
    if (z<edge(x)+.25) stone(x,z,.024+rng()**3.9*.137);
  }
  for (const [x,z,size] of [[-2.7,4.8,.34],[4.45,6.7,.46],[3.1,10,.27],[-6.3,9.3,.42],[-9.6,8.3,.61],
    [9.5,8.3,.63],[1.22,7.8,.23],[-1.33,10.55,.27],[-3.35,-4.8,.46],[4.4,-4.9,.34],[7.4,-10.4,.74],[-11.8,-9.4,.87]]) {
    stone(x,z,size);
    stone(x+size*1.67,z-size*.5,size*.51);
  }
  cobble.dispose();
  stoneShape.dispose();
  boulder.dispose();
  const rocks=new Mesh(stones.build(),new MeshPhongMaterial({
    vertexColors:true, fog:false, shininess:27, specular:0x544737, emissive:0x242127,
  }));
  const grove: Parameters<typeof foliageCards>[1]=[];
  for (const [cx,cz,spread,count] of [[-19,-16,10,26],[15,-18,9,22],[-2,-29,11,30],
    [35,-25,15,28],[-40,-29,20,32],[21,-48,21,35],[-24,-61,28,41],[56,-59,26,36],[-67,-65,29,44],[4,-93,58,60]]) {
    for (let i=0;i<count;i++) {
      const a=rng()*Math.PI*2,r=spread*Math.sqrt(rng()),x=cx+Math.cos(a)*r,z=cz+Math.sin(a)*r*.62;
      const height=(2.5+5.6*rng())*(cz<-54 ? 1.25 : 1);
      grove.push({ x,y:beachHeight(x,z)-.13,z,height,width:height*(.42+.27*rng()),
        picture:Math.floor(rng()*4),shade:.66+.34*rng(),crossed:z>-26 });
    }
  }
  const pines=foliageCards(pinePhoto,grove).mesh;
  root.add(sky.mesh,wall,island,water,gravel,rocks,pines);
  return {
    root, ground:gravel,
    update(seconds: number,darkness: number) {
      clock.value=sky.time.value=seconds;
      dim.value=sky.dim.value=darkness;
      rocks.material.color.setScalar(1-.51*darkness);
      pines.material.color.setRGB(1-.26*darkness,1-.21*darkness,1-.16*darkness);
    },
  };
}
