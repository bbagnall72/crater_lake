import { BufferGeometry, Float32BufferAttribute, Group, Mesh, ShaderMaterial, type Texture } from 'three';

/** The nose, lips and corneas displace one continuous surface under the six photographic projections. */
export function moonFace(plate: Texture) {
  const root=new Group();
  const geometry=new BufferGeometry(), points: number[] = [], uv: number[] = [], indices: number[] = [];
  const sides=68, parallels=38;
  const bell=(x: number,y: number,w: number,h: number) => Math.exp(-((x/w)**2+(y/h)**2));
  for (let j=0;j<=parallels;j++) for (let i=0;i<=sides;i++) {
    const u=i/sides,v=j/parallels, a=(u-.5)*2*Math.PI,b=v*Math.PI;
    const x=Math.sin(b)*Math.sin(a), y=Math.cos(b), z=Math.sin(b)*Math.cos(a);
    const xx=Math.abs(x), face=Math.max(0,z)**2;
    const nose=.145*bell(x,y+.086,.145,.17)+.078*bell(x,y+.121,.18,.056);
    const brows=.071*bell(xx-.355,y-.340,.17,.051);
    const lids=.064*bell(xx-.354,y-.211,.099,.054)-.039*bell(xx-.36,y-.22,.153,.105);
    const cheeks=.083*bell(xx-.40,y+.132,.17,.13);
    const mouth=y+.39-.39*x*x;
    const lips=.057*bell(x,mouth-.12,.39,.029)+.063*bell(x,mouth+.102,.34,.036);
    const recess=.088*bell(x,mouth,.37,.097);
    const jaw=.042*bell(x,y+.565,.40,.12);
    points.push(1.46*x,1.49*y,1.37*z+1.42*face*(nose+brows+lids+cheeks+lips-recess+jaw));
    uv.push(u,v);
    if (i && j) {
      const k=j*(sides+1)+i,p=k-sides-1;
      indices.push(p-1,k-1,p,p,k-1,k);
    }
  }
  geometry.setAttribute('position',new Float32BufferAttribute(points,3));
  geometry.setAttribute('uv',new Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const smile={ value:0 }, speech={ value:0 };
  const material=new ShaderMaterial({
    uniforms:{ plate:{ value:plate }, smile, speech },
    vertexShader:`
      varying vec2 paint;
      varying vec3 n, view, form;
      uniform float smile,speech;
      void main() {
        paint=uv;
        form=position;
        vec3 p=position;
        float jaw=exp(-pow(abs(p.x)/.65,2.)-pow(abs(p.y+.84)/.39,2.))*smoothstep(.52,1.05,p.z);
        p.y-=jaw*speech*.093;
        p.z+=jaw*speech*.031;
        n=normalize(normalMatrix*normal);
        vec4 v=modelViewMatrix*vec4(p,1.);
        view=-v.xyz;
        gl_Position=projectionMatrix*v;
      }
    `,
    fragmentShader:`
      varying vec2 paint;
      varying vec3 n,view,form;
      uniform sampler2D plate;
      uniform float smile,speech;
      void main() {
        vec2 p=paint;
        float face=smoothstep(.55,1.1,form.z);
        float grin=exp(-pow(abs(form.x)/.74,4.)-pow(abs(form.y+.54)/.23,4.))*face;
        p.x-=(p.x-.5)*grin*.18*smile;
        p.y+=grin*(.015*smile*smoothstep(.18,.62,abs(form.x))-.010*speech);
        vec3 photo=texture2D(plate,p).rgb;
        vec3 normal=normalize(n), looking=normalize(view);
        vec3 light=normalize(vec3(-.46,.65,.74));
        float crater=dot(photo,vec3(.2126,.7152,.0722));
        float lightFall=.79+.29*max(0.,dot(normal,light));
        float eyes=exp(-pow(abs(abs(form.x)-.517)/.105,4.)-pow(abs(form.y-.313)/.071,4.))*face;
        vec3 bounce=mix(vec3(.72,.83,1.03),vec3(1.08,1.1,1.13),lightFall);
        float glint=pow(max(0.,dot(reflect(-light,normal),looking)),44.);
        float tear=pow(max(0.,dot(reflect(-normalize(vec3(.28,.39,.88)),normal),looking)),26.);
        vec3 color=photo*lightFall*bounce+eyes*(vec3(.69,.79,.93)*glint+vec3(.17,.22,.29)*tear);
        color+=vec3(.12,.18,.25)*pow(max(0.,1.-abs(dot(normal,looking))),3.)*(.27+.45*crater);
        gl_FragColor=vec4(color,1.);
        #include <colorspace_fragment>
      }
    `,
  });
  root.add(new Mesh(geometry,material));
  return {
    root,
    expression(grin: number, speaking=0) { smile.value=grin; speech.value=speaking; },
  };
}
