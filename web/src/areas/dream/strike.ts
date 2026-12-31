import { DoubleSide, Group, Mesh, PlaneGeometry, Quaternion, ShaderMaterial, Vector3, type Texture } from 'three';
import { CUE } from './cues';
import { IMPACT, noise, smooth } from './land';
import { eye, focal, meadowHorizon } from './matte';

/** From the place of the strike back to where the meteorite is first seen. */
export const COURSE=new Vector3(-1700,8500,1500);

const parts=[
  { name:'base', box:[348,365,972,500], delay:0, span:2.0, depth:90 },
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
  const root=new Group(), target=new Vector3(), tail=new Vector3(), turn=new Quaternion();
  const head=new Group();
  head.name='Dream meteorite';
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
      const age=time-CUE.impact;
      const trail=1-smooth(0,1.45,age);
      head.visible=time>=CUE.meteor && trail>0;
      if (head.visible) {
        // One straight line at one speed, from the first glint to the ground. It comes from the side away from the moon.
        const remaining=Math.max(0,-age/(CUE.impact-CUE.meteor));
        head.position.copy(IMPACT).addScaledVector(COURSE,remaining);
        const distance=head.position.distanceTo(eyes);
        head.lookAt(root.localToWorld(target.copy(eyes)));
        tail.copy(COURSE).applyQuaternion(turn.copy(head.quaternion).invert());
        head.rotateZ(Math.atan2(tail.y,tail.x)-Math.PI);
        const flare=.012+.988*smooth(CUE.meteor,CUE.meteor+6,time);
        head.scale.set(distance*.99*flare,distance*.31*flare*(.58+.42*trail),1);
        meteor.material.uniforms.time.value=time;
        meteor.material.uniforms.opacity.value=smooth(CUE.meteor,CUE.meteor+.35,time)*trail;
      }
      mushroom.visible=age>=0;
      if (mushroom.visible) {
        mushroom.rotation.y=Math.atan2(eyes.x-IMPACT.x,eyes.z-IMPACT.z)-Math.PI;
        for (const {mesh,x,y,z,part} of cards) {
          const growth=smooth(part.delay,part.delay+part.span*14/5.9,age);
          const w=.22+.78*growth;
          const h=(part.name==='base' ? .33 : .12)+(part.name==='base' ? .67 : .88)*growth;
          mesh.position.set(-x*w,y*h,z);
          mesh.scale.set(-w,h,1);
          mesh.material.uniforms.time.value=age;
          const fire=part.name==='base' ? .76*Math.exp(-age/1.4) : 0;
          mesh.material.uniforms.opacity.value=Math.max(fire,Math.sqrt(growth))*(1-.09*smooth(7,10,age));
        }
      }
      return age<0 ? .16*smooth(CUE.meteor,CUE.impact-1,time)
        : .95*Math.exp(-age*6)+.23*(1-smooth(.6,15,age));
    },
  };
}
