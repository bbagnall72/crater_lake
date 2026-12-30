import { DoubleSide, Group, Mesh, PlaneGeometry, ShaderMaterial, Vector3, type Texture } from 'three';
import { IMPACT, noise, smooth } from './land';
import { eye, focal, meadowHorizon } from './matte';

// Distance still to travel on the slant path. Its speed stays 17 km/s
// while the falling angle decreases during the final approach.
const terminal=2.65, shallow=1500, steep=16900, step=1/60;
const ramp=(steep-shallow)/terminal;
const distance=[0];
for (let i=1;i<=360;i++) {
  const vertical=shallow+ramp*Math.min((i-.5)*step,terminal);
  distance.push(distance[i-1]+Math.sqrt(17000**2-vertical**2)*step);
}
function approach(remaining: number) {
  const t=Math.min(remaining,terminal);
  const sample=Math.min(359,Math.floor(remaining/step));
  const ground=distance[sample]+(distance[sample+1]-distance[sample])*(remaining/step-sample);
  return [ground,shallow*t+.5*ramp*t*t+steep*(remaining-t)];
}
const parts=[
  { name:'base', box:[348,365,972,500], delay:0, span:3.0, depth:90 },
  { name:'stem', box:[552,205,789,460], delay:.12, span:5.0, depth:0 },
  { name:'cap', box:[492,58,848,288], delay:.20, span:5.3, depth:-92 },
  { name:'ring', box:[334,113,1023,277], delay:.63, span:5.9, depth:-171 },
] as const;

function plume(plate: Texture, flame = false) {
  return new ShaderMaterial({
    side:DoubleSide, transparent:true, depthWrite:false,
    uniforms:{ plate:{ value:plate }, time:{ value:0 }, opacity:{ value:0 }, flame:{ value:flame ? 1 : 0 } },
    vertexShader:`
      varying vec2 card;
      void main() {
        card=vec2(uv.x,1.-uv.y);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader:`
      varying vec2 card;
      uniform sampler2D plate;
      uniform float time, opacity, flame;
      ${noise}
      void main() {
        vec2 p=card;
        float roll=sin(p.x*13.-time*2.3+cos(p.y*9.+time)*1.1);
        float curl=cloud(p*vec2(5.,7.)+vec2(.5,-time*.47))-.5;
        float core=1.-flame*smoothstep(.64,.88,card.x);
        p+=core*vec2(.035*curl+.012*sin(p.y*13.-time*1.7),(.045*roll+.065*curl)*(.48+.52*sin(p.x*3.14159)));
        vec4 paint=texture2D(plate,clamp(p,.002,.998));
        float edge=smoothstep(0.,.028,p.x)*smoothstep(0.,.045,p.y)*(1.-smoothstep(.97,1.,p.x))*(1.-smoothstep(.94,1.,p.y));
        vec2 grid=(p+vec2(time*.29,0.))*vec2(63.,28.);
        float spark=step(.95,hash(floor(grid)))*(1.-smoothstep(.06,.32,length((fract(grid)-.5)*vec2(.45,1.))));
        float tail=flame*(1.-smoothstep(.21,.46,abs(card.y-.5)))*smoothstep(.13,.55,card.x)*(1.-smoothstep(.86,.98,card.x));
        paint.rgb=paint.rgb*(1.04+.22*flame)+vec3(1.,.31,.049)*spark*tail*.9;
        gl_FragColor=vec4(paint.rgb,min(1.,paint.a+spark*tail*.66)*edge*opacity);
        #include <colorspace_fragment>
      }
    `,
  });
}

export function strike(pictures: Record<(typeof parts)[number]['name']|'meteor',Texture>) {
  const root=new Group(), target=new Vector3();
  const head=new Group();
  const meteor=new Mesh(new PlaneGeometry(1,1),plume(pictures.meteor,true));
  meteor.position.x=-.386;
  head.add(meteor);
  meteor.renderOrder=4;
  const mushroom=new Group();
  mushroom.position.copy(IMPACT);
  const cards=parts.map((part,i) => {
    const [l,t,r,b]=part.box, z=IMPACT.z+part.depth, scale=z/focal;
    const mesh=new Mesh(new PlaneGeometry((r-l)*scale,(b-t)*scale),plume(pictures[part.name]));
    mesh.renderOrder=i+4;
    mushroom.add(mesh);
    return { mesh, x:((r+l)/2-672)*scale, y:eye+(meadowHorizon-(t+b)/2)*scale, z:part.depth, part };
  });
  root.add(head,mushroom);
  return {
    root,
    update(time: number,eyes: Vector3) {
      const age=time-12;
      head.visible=time>=6 && age<0;
      if (head.visible) {
        const [ground,height]=approach(-age);
        head.position.set(-.24*ground,height,IMPACT.z+.971*ground);
        const distance=head.position.distanceTo(eyes);
        head.lookAt(root.localToWorld(target.copy(eyes)));
        head.rotateZ(-.55+.055*Math.sin(time*2.5));
        head.scale.set(distance*.99,distance*.31,1);
        meteor.material.uniforms.time.value=time;
        meteor.material.uniforms.opacity.value=smooth(6,6.45,time);
      }
      mushroom.visible=age>=0;
      if (mushroom.visible) {
        mushroom.rotation.y=Math.atan2(eyes.x,eyes.z-IMPACT.z)-Math.PI;
        for (const {mesh,x,y,z,part} of cards) {
          const growth=smooth(part.delay,part.delay+part.span,age);
          const w=.22+.78*growth;
          const h=.12+.88*growth;
          mesh.position.set(-x*w,y*h,z);
          mesh.scale.set(-w,h,1);
          mesh.material.uniforms.time.value=age;
          mesh.material.uniforms.opacity.value=Math.sqrt(growth)*(1-.09*smooth(7,10,age));
        }
      }
      return age<0 ? 0 : smooth(0,.21,age)*(.55*Math.exp(-age*2.0)+.17*(1-smooth(.6,7.9,age)));
    },
  };
}
