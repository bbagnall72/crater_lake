import { BufferGeometry, DoubleSide, Float32BufferAttribute, Mesh, MeshBasicMaterial, type Texture } from 'three';

interface Tree {
  x: number;
  y: number;
  z: number;
  width: number;
  height: number;
  picture: number;
  shade: number;
  crossed?: boolean;
}

/** Distant trees and bushes share an alpha-tested draw. Crossed cards keep their volume along the path. */
export function foliageCards(atlas: Texture, trees: Tree[], mist = false) {
  const vertices: number[] = [], uv: number[] = [], colors: number[] = [], rise: number[] = [], indices: number[] = [];
  for (const { x,y,z,width,height,picture,shade,crossed } of trees) {
    const angle=Math.atan2(x,z);
    for (let i=0;i<(crossed ? 2 : 1);i++) {
      const a=angle+i*Math.PI/2;
      const dx=Math.cos(a)*width/2, dz=-Math.sin(a)*width/2;
      const u0=(picture+.028)/4, u1=(picture+.972)/4, k=vertices.length/3;
      vertices.push(x-dx,y,z-dz,x+dx,y,z+dz,x-dx,y+height,z-dz,x+dx,y+height,z+dz);
      uv.push(u0,.995,u1,.995,u0,.005,u1,.005);
      for (const lift of [.78,.78,1,1]) colors.push(shade*lift,shade*lift,shade*lift);
      rise.push(0,0,height,height);
      indices.push(k,k+1,k+2,k+1,k+3,k+2);
    }
  }
  const geometry=new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(vertices,3));
  geometry.setAttribute('uv',new Float32BufferAttribute(uv,2));
  geometry.setAttribute('color',new Float32BufferAttribute(colors,3));
  geometry.setAttribute('treeRise',new Float32BufferAttribute(rise,1));
  geometry.setIndex(indices);
  const clock={ value:0 }, flash={ value:0 };
  const material=new MeshBasicMaterial({ map:atlas, alphaTest:.45, vertexColors:true, fog:false, side:DoubleSide });
  if (mist) material.onBeforeCompile=shader => {
    Object.assign(shader.uniforms,{ treeClock:clock, treeFlash:flash });
    shader.vertexShader='attribute float treeRise; uniform float treeClock; varying vec2 treeHollow;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec2 away=position.xz-vec2(0.,8000.);
      float age=treeClock-(12.+length(away)/1600.);
      transformed.xz+=normalize(away)*treeRise*.12*smoothstep(-.16,.15,age)*(1.-smoothstep(.27,1.8,age));
      float distanceFromEye=length((modelViewMatrix*vec4(position,1.)).xyz);
      treeHollow=vec2(distanceFromEye,treeRise/max(2.,position.y*.20+2.));
    `);
    shader.fragmentShader='varying vec2 treeHollow; uniform float treeFlash;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float haze=smoothstep(27.,160.,treeHollow.x)*(.44-.25*smoothstep(.1,2.8,treeHollow.y));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.027,.031,.027),haze)*(1.+treeFlash*vec3(1.7,1.03,.5));
    `);
  };
  return { mesh:new Mesh(geometry,material),clock,flash };
}
