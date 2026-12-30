import {
  BackSide, BufferGeometry, DoubleSide, Float32BufferAttribute, Mesh, ShaderMaterial, SphereGeometry,
  type Texture,
} from 'three';

export const focal = 820;
export const eye = 1.93;
export const meadowHorizon = 445;
export const lakeHorizon = 412;

export function projectionRoundness(angle: number) {
  const t=Math.max(0,Math.min(1,(Math.abs(angle)-.62)/.63));
  const front=Math.max(.71,Math.cos(angle));
  return front+(1-front)*t*t*(3-2*t);
}

export const panorama = `
  float column(float a) { return 672.+820.*tan(a); }
  float roundness(float a) { return mix(max(.71,cos(a)),1.,smoothstep(.62,1.25,abs(a))); }
  vec2 sourceColumns(float a) {
    float side=abs(a), s=sign(a);
    float reflected=.71-abs(side-.71);
    float u=column(s*clamp(reflected,-.66,.678))/1344.;
    float front=column(s*min(side,.678))/1344.;
    u=mix(front,u,smoothstep(.69,.84,side));
    float back=.26+.112*sin(a*3.)+.05*cos((3.141593-side)*2.2);
    return clamp(vec2(u,back),.004,.996);
  }
  float sourceBlend(float a) { return smoothstep(1.17,2.08,abs(a)); }
  vec4 wrapPlate(sampler2D plate, float a, float row) {
    vec2 u=sourceColumns(a);
    return mix(texture2D(plate,vec2(u.x,row)),texture2D(plate,vec2(u.y,row)),sourceBlend(a));
  }
  vec4 wrapSilhouette(sampler2D plate, float a, float row) {
    vec2 u=sourceColumns(a);
    return texture2D(plate,vec2(mix(u.x,u.y,sourceBlend(a)),row));
  }
`;

export function strip(columns: number, rows: number[], point: (angle: number, row: number, band: number) => number[]) {
  const vertices: number[] = [], uv: number[] = [], indices: number[] = [];
  for (const [j,row] of rows.entries()) for (let i=0; i<=columns; i++) {
    const angle=(i/columns-.5)*Math.PI*2;
    vertices.push(...point(angle,row,j));
    uv.push(angle,row);
    if (j && i) {
      const k=j*(columns+1)+i, p=k-columns-1;
      indices.push(p-1,k-1,p,p,k-1,k);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(vertices,3));
  geometry.setAttribute('uv',new Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);
  return geometry;
}

export function dome(plate: Texture, lake = false) {
  const flash = { value: 0 }, dim = { value: 0 }, time = { value: 0 };
  const material = new ShaderMaterial({
    side: BackSide, depthWrite: false,
    uniforms: {
      plate: { value: plate }, flash, dim, time,
      horizon: { value: lake ? lakeHorizon : meadowHorizon },
      bottom: { value: lake ? 390 : 444 }, height: { value: lake ? 392 : 756 },
    },
    vertexShader: `
      varying vec3 ray;
      void main() {
        ray=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader: `
      varying vec3 ray;
      uniform sampler2D plate;
      uniform float horizon,bottom,height,flash,dim,time;
      ${panorama}
      void main() {
        vec3 d=normalize(ray);
        float a=atan(-d.x,d.z);
        float pitch=atan(d.y,length(d.xz));
        float perspective=roundness(a);
        float row=horizon-820.*tan(clamp(pitch,-1.15,1.15))/perspective;
        float foldedRow=sqrt(row*row+48.);
        foldedRow=mix(foldedRow,136.*(1.-exp(-foldedRow/136.)),1.-smoothstep(-45.,3.,row));
        vec3 col=wrapPlate(plate,a,clamp(foldedRow,1.,bottom)/height).rgb;
        vec2 cap=vec2(.61*d.x+.42*d.z+.50, .52*d.z-.83*d.y+.85);
        cap=1.-abs(mod(cap,2.)-1.);
        vec2 capUV=vec2(.026+.33*cap.x,(20.+158.*cap.y)/height);
        vec3 zenith=texture2D(plate,capUV).rgb;
        float join=pitch+.07*cos(a*2.)+.04*sin(a*5.+pitch*6.);
        col=mix(col,zenith,smoothstep(.40,1.21,join));
        ${lake ? `
          vec2 fromSun=vec2(a,(row-195.)/820.);
          float shafts=0.;
          for(int i=0;i<7;i++) {
            float slant=(float(i)-3.)*.28;
            float shaft=exp(-pow(abs(fromSun.x-fromSun.y*slant)/(.038+.15*max(0.,fromSun.y)),2.));
            shafts+=shaft*(.75+.25*sin(time*.45+float(i)*2.2));
          }
          col+=vec3(.32,.24,.14)*shafts*smoothstep(0.,.07,fromSun.y)*(1.-smoothstep(.19,.36,fromSun.y))*.21;
          col=mix(col,vec3(.008,.014,.025),dim*.73);
        ` : `
          col=mix(col,vec3(.82,.45,.20),flash*pow(max(0.,dot(d,normalize(vec3(0.,.1,1.)))),4.));
        `}
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new Mesh(new SphereGeometry(lake ? 3700 : 106000,48,22),material);
  mesh.renderOrder=12;
  mesh.frustumCulled=false;
  return { mesh, flash, dim, time };
}

export function relief(geometry: BufferGeometry, plate: Texture, fragment: string, animate = { value: 0 }) {
  return new Mesh(geometry,new ShaderMaterial({
    uniforms: { plate: { value: plate }, animate },
    side: DoubleSide,
    vertexShader: `
      varying vec2 painted;
      varying vec3 point;
      void main() {
        painted=uv; point=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader: `
      varying vec2 painted;
      varying vec3 point;
      uniform sampler2D plate;
      uniform float animate;
      ${panorama}
      void main() {
        ${fragment}
        #include <colorspace_fragment>
      }
    `,
  }));
}
