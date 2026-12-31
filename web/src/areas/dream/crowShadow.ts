import { Mesh, PlaneGeometry, ShaderMaterial, Vector3 } from 'three';
import { beachHeight } from './beach';
import { smooth } from './land';

export function crowShadow() {
  const geometry=new PlaneGeometry(1,1,4,4).rotateX(-Math.PI/2);
  const material=new ShaderMaterial({
    transparent:true, depthWrite:false,
    uniforms:{ opacity:{ value:0 }, spread:{ value:1 } },
    vertexShader:`
      varying vec2 bird;
      void main() {
        bird=2.*uv-1.;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader:`
      varying vec2 bird;
      uniform float opacity, spread;
      float softShape(vec2 p, vec2 radii) {
        return 1.-smoothstep(.41,1.06,length(p/radii));
      }
      void main() {
        vec2 wing=vec2(abs(bird.x),bird.y);
        wing.y+=.48*wing.x;
        float wings=softShape(wing-vec2(.39*spread,.12),vec2(.57*spread,.26));
        float body=softShape(bird-vec2(0.,.08),vec2(.20,.59));
        float tail=softShape(bird-vec2(0.,-.48),vec2(.26,.18));
        gl_FragColor=vec4(.08,.045,.055,opacity*max(body,max(wings,tail)));
      }
    `,
  });
  const mesh=new Mesh(geometry,material);
  mesh.name='Dream crow shadow';
  mesh.frustumCulled=false;
  mesh.renderOrder=5;
  const points=geometry.getAttribute('position');
  return {
    mesh,
    update(bird: Vector3, yaw: number, flap: number) {
      const height=Math.max(0,bird.y);
      const x=bird.x+.42*height, z=bird.z-1.15*height;
      const size=1+.052*height;
      const sin=Math.sin(yaw), cos=Math.cos(yaw);
      material.uniforms.opacity.value=.51*(1-smooth(3.2,11,height));
      material.uniforms.spread.value=.55+.45*Math.abs(Math.cos(flap));
      mesh.visible=material.uniforms.opacity.value>0;
      if (!mesh.visible) return;
      for (let i=0;i<points.count;i++) {
        const u=(i%5/4-.5)*4.65*size, v=(Math.floor(i/5)/4-.5)*2.5*size;
        const px=x+sin*u-cos*v, pz=z+cos*u+sin*v;
        points.setXYZ(i,px,beachHeight(px,pz)+.045,pz);
      }
      points.needsUpdate=true;
    },
  };
}
