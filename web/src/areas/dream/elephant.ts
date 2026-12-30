import { DoubleSide, Group, Mesh, PlaneGeometry, ShaderMaterial, Vector3 } from 'three';
import { air } from './paradeAir';
import { paradeClock, sculpture } from './paradeArt';
import { smooth } from './land';

export function mammoth() {
  const root = new Group(), head = new Group(), horn = new Group();
  root.name = 'Tuba mammoth';
  horn.name = 'Tuba bell';
  const clock = paradeClock();
  const body = sculpture('MammothBody',clock,'wool');
  const brass = sculpture('MammothHead',clock,'wool');
  const mouth = new Vector3(0,.74,1.86);
  horn.position.copy(mouth);
  horn.rotation.x = -Math.atan2(.32,1.37);
  head.add(brass,horn);
  root.add(body,head);
  const vapor = air(124);
  root.add(vapor.mesh);
  const tremor = new Mesh(new PlaneGeometry(2.75,2.75),new ShaderMaterial({
    side: DoubleSide, transparent: true, depthWrite: false,
    uniforms: { force: { value: 0 }, time: clock.time },
    vertexShader: `
      varying vec2 p;
      void main() { p=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }
    `,
    fragmentShader: `
      varying vec2 p;
      uniform float force,time;
      void main() {
        float r=length(p);
        float wave=sin(36.*r-11.*time+sin(15.*p.x+time*3.)*1.75);
        float rim=(1.-smoothstep(.55,.99,r))*smoothstep(.01,.39,r);
        gl_FragColor=vec4(.91,.74,.59,rim*force*(.008+.033*pow(max(0.,wave),4.)));
      }
    `,
  }));
  tremor.position.z = .36;
  horn.add(tremor);
  const aim = new Vector3(), bell = new Vector3(), p = new Vector3();
  const leaning = new Vector3(0,2.24,1.02);
  const standing = new Vector3(0,3.48,.70);
  return {
    root,
    face(at: Vector3) { root.lookAt(aim.copy(at).setY(root.position.y)); },
    pitch(at: Vector3, part: number) {
      head.position.copy(standing).lerp(leaning,part);
      root.worldToLocal(aim.copy(at));
      // Pull back to retain clearance when the player steps into the approach.
      head.position.z-=part*Math.max(0,2.72-Math.hypot(aim.y-head.position.y,aim.z-head.position.z));
      aim.sub(head.position);
      const range = Math.hypot(aim.y,aim.z);
      const offset=(mouth.y*1.37-mouth.z*.32)/Math.hypot(1.37,.32);
      const down = Math.atan2(-aim.y,Math.max(.1,aim.z))+Math.atan2(.32,1.37)
        +Math.asin(Math.min(.5,offset/Math.max(.3,range)));
      head.rotation.x=-.04+(down+.04)*part;
    },
    breathe(t: number, note = 0) {
      clock.time.value=t;
      clock.gust.value=note;
      tremor.visible=note>0;
      tremor.material.uniforms.force.value=note;
      bell.copy(mouth).applyEuler(head.rotation).add(head.position);
      vapor.start();
      for (let i=0;i<36;i++) {
        const age=(t*.70+i/36)%1;
        const angle=i*2.39996+age*3;
        const w=(.06+.48*age)*(i%7)/7;
        p.set(Math.cos(angle)*w,Math.sin(angle)*w+age*.43,age*(.72+.8*note));
        p.applyEuler(head.rotation).add(bell);
        vapor.add(p,.095+.36*age,(1-age)*smooth(0,.19,age)*(.071+.06*note),1);
      }
      if (note>0) for (let i=0;i<86;i++) {
        const age=(t*(.64+(i%3)*.09)+i*.618)%1;
        const seed=Math.sin(i*26.83);
        const z=1.5+4.8*age+2.1*Math.sin(i*6.43)**2;
        p.set(seed*(.33+age*2.7),.035+age*(i%7)*.058,z);
        vapor.add(p,.025+.066*age,note*(1-age)*(.14+.09*Math.abs(seed)),.44);
      }
      vapor.finish(.83);
    },
  };
}
