import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Object3D, Points, ShaderMaterial, Vector3 } from 'three';

const worldTarget = new Vector3();

/** Turn towards a target expressed in the same space as the object's position. */
export function faceLocal(object: Object3D, target: Vector3) {
  worldTarget.copy(target);
  object.parent?.localToWorld(worldTarget);
  object.lookAt(worldTarget);
}

export function clearView(at: Vector3, head: Vector3, radius: number, side: number) {
  if (Math.abs(at.z-head.z)>=radius || Math.abs(at.y-head.y)>4) return;
  const across = Math.sqrt(radius**2-(at.z-head.z)**2);
  if (Math.abs(at.x-head.x)<across) at.x = head.x+side*across;
}

export function air(capacity: number) {
  const geometry = new BufferGeometry();
  const points = new Float32Array(capacity*3);
  const traits = new Float32Array(capacity*3);
  geometry.setAttribute('position',new BufferAttribute(points,3).setUsage(DynamicDrawUsage));
  geometry.setAttribute('particle',new BufferAttribute(traits,3).setUsage(DynamicDrawUsage));
  geometry.setDrawRange(0,0);
  const mesh = new Points(geometry,new ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { daylight: { value: 1 } },
    vertexShader: `
      attribute vec3 particle;
      varying vec3 puff;
      void main() {
        puff=particle;
        vec4 view=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*view;
        gl_PointSize=clamp(puff.x*projectionMatrix[1][1]*360./max(1.,-view.z),1.,100.);
      }
    `,
    fragmentShader: `
      varying vec3 puff;
      uniform float daylight;
      void main() {
        vec2 p=gl_PointCoord*2.-1.;
        float r=dot(p,p);
        float haze=(1.-smoothstep(0.,1.,r));
        float speck=1.-smoothstep(.05,.56,r);
        vec3 color=mix(vec3(1.,.74,.49),vec3(.94,.89,.84),puff.z);
        gl_FragColor=vec4(color*daylight,mix(speck,haze,puff.z)*puff.y);
      }
    `,
  }));
  mesh.frustumCulled = false;
  let count = 0;
  return {
    mesh,
    start() { count=0; },
    add(p: Vector3,size: number,opacity: number,cloud: number) {
      if (count>=capacity || opacity<=0) return;
      const i=count*3;
      points[i]=p.x; points[i+1]=p.y; points[i+2]=p.z;
      traits[i]=size; traits[i+1]=opacity; traits[i+2]=cloud;
      count++;
    },
    finish(dim = 1) {
      mesh.visible = count>0;
      mesh.material.uniforms.daylight.value=dim;
      geometry.getAttribute('position').needsUpdate=true;
      geometry.getAttribute('particle').needsUpdate=true;
      geometry.setDrawRange(0,count);
    },
  };
}
