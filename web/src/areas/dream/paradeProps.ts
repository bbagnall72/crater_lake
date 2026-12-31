import { CatmullRomCurve3, Group, Mesh, MeshBasicMaterial, Vector3 } from 'three';
import { SimplifyModifier } from 'three/addons/modifiers/SimplifyModifier.js';
import { loadPictures } from '../../engine/art';
import { Builder } from '../../engine/build';
import { table, tabletop } from '../../objects/canvasFurniture';
import { PLAIN, onSheet } from '../../objects/truckSheet';
import { tailgate } from '../../truck/bed';
import { door } from '../../truck/doors';
import { hood } from '../../truck/hood';
import { drawTruckShell } from '../../truck/look';
import { FRONT_WHEEL, HOOD, REAR_WHEEL, ROOF, WHEEL } from '../../truck/shape';
import buildings from './art/dream-trailers.webp?url';
import truckPhoto from './art/dream-truck.webp?url';
import { MODELS } from '../campground/models/buildings';
import feathers from './art/dream-crow.webp?url';
import { drawCrow } from '../lake-road/crowLook';
import { crowWings } from '../lake-road/crowFlight';
import { CUE } from './cues';
import { smooth } from './land';

const pictures = await loadPictures({ buildings, feathers, truckPhoto });
const aim = new Vector3();

// The flying pickup is half a metre long. Keep the outer shape and painted details.
const truckGeometry = await (async () => {
  const { body, housings, glass, covers } = drawTruckShell(true,false,true);
  const panels = new Builder(onSheet(PLAIN));
  for (const front of [true,false]) door(panels,front);
  const gate = new Builder(onSheet(PLAIN));
  tailgate(gate);
  body.join(housings).join(covers).join(glass).join(panels).join(panels,[0,0,0],[0,0,0],true).join(hood(),HOOD).join(gate);
  const full = body.build();
  const simplified = await new SimplifyModifier().modify(full,Math.floor(body.corners*.83));
  full.dispose();
  simplified.computeBoundingBox();
  return simplified;
})();
const wheelGeometry = (() => {
  const wheels = new Builder(onSheet(PLAIN));
  const wheel = new Builder(onSheet(PLAIN));
  wheel.lathe([[.30,-.11],[.38,-.08],[.38,.08],[.30,.11],[0,.11]],[0,0,0],{ sides: 10, color: 0x222124 });
  wheel.rod(.23,.024,[0,.116,0],{ sides: 10, color: 0x74777a });
  for (const side of [-1,1]) for (const z of [FRONT_WHEEL,REAR_WHEEL]) {
    wheels.join(wheel,[side*.79,WHEEL,z],[0,0,-side*90]);
  }
  return wheels.build();
})();

export function paradeVehicles(root: Group) {
  const paint = new MeshBasicMaterial({ map: pictures.buildings, vertexColors: true, color: 0xf9d2ac, fog: false });
  const trailers = [MODELS.trailer_a(),MODELS.trailer_b()].map(({ looks }) => {
    const mesh = new Mesh(looks.buildings!.build(),paint);
    root.add(mesh);
    return mesh;
  });

  const furniture = new Builder();
  table(furniture,0,0);
  tabletop(furniture,0,0,0);
  const desk = new Mesh(furniture.build(),new MeshBasicMaterial({ vertexColors: true, color: 0xd0a274, fog: false }));
  root.add(desk);

  const truck = new Mesh(truckGeometry,new MeshBasicMaterial({
    vertexColors: true,map: pictures.truckPhoto,color: 0xffceaa,fog: false,
  }));
  const box = truck.geometry.boundingBox!;
  const tiny = .52/(box.max.z-box.min.z);
  const roof = ROOF*tiny;
  truck.scale.setScalar(tiny);
  truck.name = "Dream pickup";
  const wheels = new Mesh(wheelGeometry,truck.material);
  truck.add(wheels);
  root.add(truck);

  const bird = new Group();
  bird.name = "Dream crow";
  const { head, flying, look } = drawCrow();
  const crowPaint = new MeshBasicMaterial({ vertexColors: true, map: pictures.feathers, color: 0xf6d1ac, fog: false });
  // Use the road crow's extended feet while it grips the roof.
  const snatch = new Builder();
  for (const side of [-1,1]) {
    snatch.pipe([[0,.086,side*.028],[.013,.048,side*.036],[.021,.005,side*.036],
      [.045,0,side*.036],[.056,.008,side*.036]],.006,{ sides: 5,uv: () => look(470,500) });
  }
  const toes = new Mesh(snatch.build(),crowPaint);
  const flight = new Mesh(flying,crowPaint);
  bird.add(flight,new Mesh(head.build(),crowPaint),toes);
  const [arm,hand] = crowWings(look);
  const wings = [-1,1].map(side => {
    const shoulder = new Group();
    shoulder.position.set(-.05,.17,side*.042);
    const wrist = new Group();
    wrist.position.set(0,0,side*.153);
    const upper = new Mesh(arm,crowPaint), tip = new Mesh(hand,crowPaint);
    if (side<0) { upper.rotation.x=Math.PI; tip.rotation.x=Math.PI; }
    shoulder.add(upper,wrist);
    wrist.add(tip);
    bird.add(shoulder);
    return { shoulder,wrist,side };
  });
  root.add(bird);
  bird.scale.setScalar(1.18);
  const pickup = new Vector3(1.8,1.92,7.15);
  const perch = pickup.clone().add(new Vector3(0,roof,0));
  const curve = (...points: number[][]) => new CatmullRomCurve3(points.map(point=>new Vector3(...point)));
  const approach = curve(
    [-1,6,27],[.85,4,14],[4.05,3.5,10],[.85,3.2,6.8],[-2.35,3,10],
    [.85,2.85,13.2],[2,2.4,10],perch.toArray(),
  );
  const escape = curve(
    perch.toArray(),[1.55,2.65,5.3],[2.3,3.45,2.5],[2.4,5.1,.45],
    [2.3,7.2,1.6],[1.6,11,10],[.5,18,30],
  );
  const landing = approach.getTangent(1), takeoff = escape.getTangent(0);
  const landed = 3.7, lifted = landed+1;
  return {
    update(t: number) {
      [...trailers,desk].forEach((prop,i) => {
        const age=t-CUE.furniture-i*1.55, u=smooth(0,7.8-i*1.5,age), side=i===1 ? -1 : 1;
        prop.visible = age>=0 && age<7.85-i*1.5;
        prop.position.set(side*(5.6+4.6*u+i),3.6+u-i*.48,23-24*u);
        prop.rotation.set(.09*Math.sin(u*5+i),side*(1.58+.55*u),side*(.05+.07*Math.sin(u*5)));
      });
      const age=t-CUE.crow;
      truck.visible = bird.visible = age>=0 && age<14;
      if (!bird.visible) return;

      if (age<landed) {
        const u=age/landed, progress=1-(1-u)**1.38;
        approach.getPoint(progress,bird.position);
        approach.getTangent(progress,aim);
      } else if (age<lifted) {
        bird.position.copy(perch);
        aim.copy(landing).lerp(takeoff,smooth(landed,lifted,age));
      } else {
        const u=(age-lifted)/(14-lifted);
        const progress=.78*u+.22*u*u;
        escape.getPoint(progress,bird.position);
        escape.getTangent(progress,aim);
      }

      const grip=smooth(landed,landed+.76,age);
      const climb=Math.max(0,age-lifted);
      const bank=.19*Math.sin(age*4)*(1-smooth(landed-.4,landed,age))-.12*smooth(0,1,climb);
      bird.rotation.set(bank,Math.atan2(-aim.z,aim.x),.15*aim.y,'YXZ');
      const strokes=1-.88*smooth(landed-.45,landed+.12,age)*(1-smooth(lifted-.18,lifted+.45,age));
      const flap=Math.sin(age*22)*.74*strokes+.17*(1-strokes);
      for (const { shoulder,wrist,side } of wings) {
        shoulder.rotation.x = side*flap;
        wrist.rotation.x = side*.35*Math.cos(age*22)*strokes;
      }
      toes.visible = age>landed-.65;
      toes.rotation.z=-.35*grip;
      truck.position.copy(age<lifted ? pickup : bird.position);
      if (age>=lifted) truck.position.y-=roof;
      wheels.position.y=-.16*smooth(0,.28,climb);
      truck.rotation.set(.14*Math.sin(climb*4)*smooth(0,.6,climb),-.77+.2*smooth(0,1,climb),
        .12*Math.sin(climb*3)*smooth(0,.6,climb));
    },
  };
}
