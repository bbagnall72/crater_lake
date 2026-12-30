import { CanvasTexture, CatmullRomCurve3, DoubleSide, Group, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace, Vector3 } from 'three';
import { Builder } from '../../engine/build';
import { plain } from '../../objects/furniturePaint';

const line = (side: number) => new CatmullRomCurve3([
  new Vector3(0,112,322), new Vector3(side*48,67,232), new Vector3(side*18,28,129),
  new Vector3(side*39,9,63), new Vector3(side*14,3.7,21), new Vector3(side*11,5,-6), new Vector3(side*45,13,-54),
]);

/** Two winding files start in the light and pass the viewer on either side. */
export const paths = [line(-1),line(1)];
const leading = new CatmullRomCurve3([
  new Vector3(0,112,322), new Vector3(-18,50,161), new Vector3(2,16,66),
  new Vector3(-4,4.5,15), new Vector3(-6,5.8,-13), new Vector3(-32,12,-43),
]);
const place = new Vector3(), aim = new Vector3();

export function parade() {
  const root = new Group();
  const paint = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide, fog: false });
  const proxy = new Builder(plain);
  proxy.ball(1,[0,0,0],{ sides: 8, scale: [.66,.48,1.46], color: 0xb99a68 });
  proxy.ball(.49,[0,.31,.91],{ sides: 7, color: 0xd3bc88 });
  for (const x of [-.36,.36]) for (const z of [-.65,.65]) proxy.rod(.11,.65,[x,-.38,z],{ sides: 5, color: 0x977d58 });
  const figure = proxy.build();
  const files = paths.map(() => Array.from({ length: 14 }, (_,i) => {
    const animal = new Mesh(figure,paint);
    animal.scale.setScalar(.78+.45*(Math.sin(i*61)**2));
    root.add(animal);
    return animal;
  }));

  const boat = new Group();
  const wood = new Builder(plain);
  wood.surface(20,8,(u,v) => {
    const angle = Math.PI*v;
    return [Math.cos(angle)*.59*Math.sin(Math.PI*u)**.65, Math.sin(angle)*-.35+.28*(Math.abs(2*u-1)**4), 4.35*u-2.18];
  },{ color: 0xab693f, tintAt: (_u,v) => .73+.27*Math.abs(v*2-1) });
  for (const z of [-.70,.76]) wood.box([.89,.08,.32],[0,-.04,z],{ color: 0x99694b });
  boat.add(new Mesh(wood.build(),paint));
  const paddles = [.76,-.70].map((z,i) => {
    const rider = new Builder(plain);
    rider.ball(.22,[0,.81,z],{ sides: 8, color: i ? 0xdabb94 : 0xd5ac88 });
    rider.ball(.38,[0,.35,z],{ sides: 8, color: i ? 0xb38652 : 0x876783, scale: [.79,1.14,.61] });
    rider.ball(.236,[0,.94,z],{ sides: 8, color: i ? 0x745540 : 0x68483a, scale: [1,.60,1] });
    rider.rod(.083,.29,[-.28,.455,z+.22],{ sides: 6, turn: [58,0,-30], color: i ? 0xb38652 : 0x876783 });
    rider.rod(.083,.29,[.27,.46,z+.23],{ sides: 6, turn: [58,0,30], color: i ? 0xb38652 : 0x876783 });
    boat.add(new Mesh(rider.build(),paint));
    const oar = new Builder(plain);
    oar.rod(.032,1.80,[0,0,0],{ sides: 6, color: 0xc69c6b, turn: [0,0,55] });
    oar.ball(.23,[i ? .77 : -.77,i ? -.53 : .53,0],{ sides: 7, scale: [1.30,.48,.20], turn: [0,0,-35], color: 0xb17e4b });
    const mesh = new Mesh(oar.build(),paint);
    mesh.rotation.z = i ? 0 : Math.PI;
    mesh.position.set(i ? .35 : -.35,.38,z+.28);
    boat.add(mesh);
    return mesh;
  });
  root.add(boat);

  const canvas = document.createElement('canvas');
  canvas.width=768;
  canvas.height=160;
  const text = canvas.getContext('2d')!;
  text.font='bold 108px Georgia';
  text.textAlign='center';
  text.textBaseline='middle';
  text.strokeStyle='#5a2e23';
  text.lineWidth=6;
  text.fillStyle='#fff0c1';
  text.strokeText('CRATER LAKE',384,84);
  text.fillText('CRATER LAKE',384,84);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  const title = new Mesh(new PlaneGeometry(22,4.6),new MeshBasicMaterial({ map, alphaTest: .35, side: DoubleSide, fog: false }));
  title.rotation.y = Math.PI;
  root.add(title);

  function follow(mesh: Group | Mesh, path: CatmullRomCurve3, progress: number) {
    mesh.visible = progress >= 0 && progress < 1;
    if (!mesh.visible) return;
    path.getPoint(progress,mesh.position);
    mesh.lookAt(path.getPoint(Math.min(1,progress+.006),aim));
  }
  return {
    root,
    update(time: number) {
      for (const [row,animals] of files.entries()) for (const [i,animal] of animals.entries()) {
        const t=(time-25-i*.94-row*.42)/21;
        follow(animal,paths[row],t);
        if (animal.visible) animal.position.y+=.31*Math.sin(time*4.1+i);
      }
      const progress=(time-24)/20;
      follow(boat,leading,progress);
      for (const [i,paddle] of paddles.entries()) paddle.rotation.x=.65*Math.sin(time*3.4+i*1.1);
      const titleAt=(time-29.6)/20;
      title.visible=titleAt>=.48 && titleAt<.93;
      if (title.visible) {
        leading.getPoint(titleAt,place);
        title.position.copy(place).y+=5.6;
      }
    },
  };
}
