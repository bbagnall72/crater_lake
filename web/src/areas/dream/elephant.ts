import { CatmullRomCurve3, DoubleSide, Group, Mesh, MeshPhongMaterial, Vector3 } from 'three';
import { Builder } from '../../engine/build';
import type { V3 } from '../../engine/area';
import { plain } from '../../objects/furniturePaint';
import { random } from './land';

function tapered(b: Builder, knots: V3[], radius: number, color: number) {
  const curve = new CatmullRomCurve3(knots.map(p => new Vector3(...p)));
  const right = new Vector3(1, 0, 0), across = new Vector3(), up = new Vector3();
  b.surface(12, 20, (u,v) => {
    const tangent = curve.getTangent(v);
    across.crossVectors(right,tangent).normalize();
    up.crossVectors(tangent,across).normalize();
    const a = u * Math.PI * 2;
    const r = radius * (1-v)**.83 + .004;
    return curve.getPoint(v).addScaledVector(across,r*Math.cos(a)).addScaledVector(up,r*Math.sin(a)).toArray();
  }, { color, tintAt: (u,v) => .75+.22*v+.15*Math.sin(u*Math.PI*2) });
}

export function mammoth() {
  const root = new Group(), head = new Group();
  const body = new Builder(plain);
  const fur = { color: 0x504137, sides: 22 };
  body.ball(1,[0,2.22,-.23],{ ...fur, scale: [1.06,1.16,1.75], turn: [-9,0,0] });
  body.ball(1,[0,2.62,.62],{ ...fur, color: 0x645044, scale: [1.01,1.13,1.10] });
  body.ball(1,[0,2.65,1.14],{ ...fur, color: 0x6a5343, scale: [.80,.89,.77] });
  for (const x of [-.71,.71]) for (const z of [-1.05,.86]) {
    const lean = z < 0 ? .15 : -.04;
    body.lathe([[0,.012],[.34,.012],[.39,.08],[.36,.45],[.31,.83],[.34,1.19],[.49,1.77],[0,2.16]],
      [x,0,z],{ ...fur, color: 0x483a32, sides: 13, turn: [lean*36,0,x*8] });
    for (const toe of [-.14,0,.14]) body.ball(.094,[x+toe,.10,z+.32],{ color: 0x655245, sides: 6, scale: [1,.74,.46] });
    for (let i=0;i<58;i++) {
      const a=i*2.399963, h=.32+(i%21)*.064, r=.35+.08*h;
      const dx=Math.cos(a)*r, dz=Math.sin(a)*r;
      body.quad([[x+dx-.045,h,z+dz],[x+dx+.05,h+.03,z+dz],
        [x+dx*.94,h-.18-(i%7)*.018,z+dz*1.04],[x+dx*.95-.027,h-.12,z+dz]],
      { color: i%3===0 ? 0x564132 : 0x48372d });
    }
  }
  tapered(body,[[0,2.52,-1.77],[-.03,2.16,-2.02],[.14,1.78,-2.17],[.22,1.59,-2.21]],.107,0x48362d);

  // Wool falls in clumps over the shoulders and hangs lower round the front legs.
  const rng = random(3106);
  const wool = [0x49382f,0x5c4638,0x5d4b40,0x745848,0x7e6654,0x503e34,0x382b25];
  for (let i=0;i<1950;i++) {
    const a=rng()*Math.PI*2, t=rng()*2-1, r=Math.sqrt(1-t*t);
    const front=i<680;
    const z=(front ? .64 : -.24)+(front ? 1.13 : 1.73)*t;
    const x=(front ? 1.03 : 1.07)*r*Math.cos(a);
    const y=(front ? 2.63 : 2.25)+(front ? 1.14 : 1.17)*r*Math.sin(a);
    const length=(front ? .58 : .39)*(.27+rng()*.8);
    const width=.013+rng()*.055;
    const sway=(rng()-.5)*.13;
    body.quad([[x-width,y,z],[x+width,y+.018,z+Math.cos(a)*width],
      [x+sway,y-length,z-.09],[x+sway-width*.25,y-length*.81,z-.08]], { color: wool[Math.floor(rng()*wool.length)] });
  }
  for (const s of [-1,1]) {
    body.ball(.48,[s*.68,2.61,1.23],{ ...fur, scale: [.29,1.02,.68], turn: [0,s*13,-s*20] });
    tapered(body,[[s*.49,2.45,1.58],[s*.62,1.83,1.77],[s*.98,1.40,2.16],[s*1.24,1.54,2.64],[s*1.25,1.93,2.96],[s*1.11,2.30,3.02]],.22,0xc8ae84);
  }
  const coat = new MeshPhongMaterial({ vertexColors: true, side: DoubleSide, shininess: 2, specular: 0x201a15, emissive: 0x1c1410 });
  root.add(new Mesh(body.build(),coat));

  head.position.set(0,2.74,1.12);
  head.rotation.x = -.15;
  const tube = new Builder(plain);
  const brass = { color: 0xa18451, sides: 14 };
  const bell = new Builder(plain);
  const flare = [[.15,0],[.17,.24],[.23,.45],[.36,.65],[.56,.85],[.78,.99],[.82,1.015],[.797,1.04],[.735,1.016],[.51,.86],[.33,.66],[.20,.47],[.105,.23],[0,.16]] as const;
  for (let i=0;i<flare.length-1;i++) {
    const [a,b] = [flare[i],flare[i+1]];
    bell.surface(38,3,(u,v) => {
      const phi=u*Math.PI*2;
      const dent=(.009*Math.sin(9*phi)+.005*Math.cos(17*phi))*Math.sin((i+v)*.75)**2;
      const r=a[0]+(b[0]-a[0])*v+dent;
      return [r*.87*Math.cos(phi),.45+r*.87*Math.sin(phi),.70+a[1]+(b[1]-a[1])*v+dent];
    },{ color: i>=11 ? 0x262117 : i>=8 ? 0x796349 : 0xb69b65, tintAt: u => .84+.12*Math.sin(35*u)+.08*Math.cos(u*16) });
  }
  tube.pipe([[0,.3,.85],[-.02,.13,.73],[-.21,-.02,.68],[-.48,-.26,.56],[-.47,-.54,.39],[-.25,-.66,.27],[.28,-.62,.29],[.49,-.42,.40],[.48,-.19,.55],[.25,-.10,.59]],.118,brass);
  for (let i=0;i<3;i++) {
    const x=.20-i*.169;
    tube.pipe([[x,.10,.69],[x,-.32,.80],[x-.043,-.43,.87],[x-.131,-.39,.92],[x-.139,-.16,.94],[x-.108,-.07,.92],[x-.043,-.07,.84]],.034,{ ...brass, color: 0xb49d72, sides: 9 });
    tube.rod(.046,.19,[x,.10,.71],{ ...brass, color: 0x806640 });
    tube.rod(.063,.019,[x,.207,.71],{ ...brass, color: 0xcbb480 });
  }
  const metal = new MeshPhongMaterial({ vertexColors: true, side: DoubleSide, specular: 0xaa9270, shininess: 26, emissive: 0x251c0f });
  metal.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 wear;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n wear=position;');
    shader.fragmentShader = 'varying vec3 wear;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float mark=sin(21.*wear.x+sin(wear.y*25.)*2.)*sin(26.*wear.z+sin(wear.x*67.))+sin(dot(wear,vec3(102.,83.,71.)))*.24;
      diffuseColor.rgb*=.71+.26*smoothstep(-.9,.3,mark);
      diffuseColor.rgb+=vec3(.023,.036,.019)*smoothstep(.38,.93,mark);
    `);
  };
  head.add(new Mesh(tube.build(),metal),new Mesh(bell.build(),metal));
  root.add(head);
  const aim = new Vector3();
  const mouth = new Vector3(0,.45,1.69);
  const horn = new Group();
  horn.position.copy(mouth);
  head.add(horn);
  return {
    root, head, horn,
    face(at: Vector3) { root.lookAt(aim.copy(at).setY(root.position.y)); },
    pitch(at: Vector3, part: number) {
      root.worldToLocal(aim.copy(at)).sub(head.position);
      const down = Math.atan2(-aim.y,Math.max(.1,aim.z)) + Math.atan2(mouth.y, mouth.z);
      head.rotation.x = -.15 + (down+.15)*part;
    },
  };
}
