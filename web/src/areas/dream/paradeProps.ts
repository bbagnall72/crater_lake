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
import { crowFace, dreamCrowWings } from './crowDetail';
import { crowShadow } from './crowShadow';
import { CUE } from './cues';
import { smooth } from './land';

const pictures = await loadPictures({ buildings, feathers, truckPhoto });
const aim = new Vector3();

// Keep the pickup’s outer shape and painted details in a single shell.
const truckGeometry = await (async () => {
  const { body, housings, glass, covers } = drawTruckShell(true,false,true);
  const panels = new Builder(onSheet(PLAIN));
  for (const front of [true,false]) door(panels,front);
  const gate = new Builder(onSheet(PLAIN));
  tailgate(gate);
  body.join(housings).join(covers).join(glass).join(panels).join(panels,[0,0,0],[0,0,0],true).join(hood(),HOOD).join(gate);
  const full = body.build();
  const simplified = typeof WebAssembly === "undefined"
    ? full : await new SimplifyModifier().modify(full,Math.floor(body.corners*.83));
  if (simplified !== full) full.dispose();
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

type CrowSound = (bird: Group, effect: 'crow_1' | 'crow_3' | 'wings') => void;

export function paradeVehicles(root: Group, sound: CrowSound) {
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
  const tiny = 1.6/(box.max.z-box.min.z);
  const roof = ROOF*tiny;
  truck.scale.setScalar(tiny);
  const load = new Group();
  load.name = "Dream pickup";
  const wheels = new Mesh(wheelGeometry,truck.material);
  truck.add(wheels);
  truck.position.z=.32*tiny;
  load.add(truck);
  root.add(load);

  const bird = new Group();
  bird.name = "Dream crow";
  const { head, flying, look } = drawCrow();
  const crowPaint = new MeshBasicMaterial({ vertexColors: true, map: pictures.feathers, color: 0xf6d1ac, fog: false });
  const feet = new Builder();
  const snatch = new Builder();
  const claw = { sides: 4, uv: () => look(470,500), color: 0xb5a9a0 };
  for (const side of [-1,1]) {
    feet.pipe([[0,.086,side*.028],[.010,.041,side*.036],[.014,.015,side*.036]],.007,claw);
    for (const toe of [-1,0,1]) {
      const z=side*.036+toe*.013;
      snatch.pipe([[.013,.015,side*.036],[.037,.009,z],[.054,.002,z],[.058,-.006,z]],.0046,claw);
    }
    snatch.pipe([[.013,.015,side*.036],[-.015,.008,side*.038],[-.027,-.006,side*.039]],.0046,claw);
  }
  const talons = new Group();
  const toes = new Mesh(snatch.build(),crowPaint);
  toes.geometry.translate(-.013,-.015,0);
  toes.position.set(.013,.015,0);
  talons.add(new Mesh(feet.build(),crowPaint),toes);
  bird.add(new Mesh(flying,crowPaint),new Mesh(crowFace(head),crowPaint),talons);
  const [arm,hand] = dreamCrowWings(look);
  const wings = [-1,1].map(side => {
    const shoulder = new Group();
    shoulder.position.set(-.05,.17,side*.042);
    const wrist = new Group();
    wrist.position.set(0,0,side*.153);
    const upper = new Mesh(arm,crowPaint), tip = new Mesh(hand,crowPaint);
    if (side<0) { upper.scale.z=-1; tip.scale.z=-1; }
    shoulder.add(upper,wrist);
    wrist.add(tip);
    bird.add(shoulder);
    return { shoulder,wrist,side };
  });
  const shadow=crowShadow();
  root.add(bird,shadow.mesh);
  bird.scale.setScalar(4/(2*(.042+.153+.231)));
  const pickup = new Vector3(1.25,1.92,6.95);
  const perch = pickup.clone().add(new Vector3(0,roof,0));
  const wingPhase=2*Math.PI*1.7;
  const bearing=new Vector3(), roofOffset=new Vector3();
  let caws=0, lastBeat=-1;
  const curve = (...points: number[][]) => new CatmullRomCurve3(points.map(point=>new Vector3(...point)));
  const approach = curve(
    [-7,7,38],[-4.8,5.7,22],[-3.9,4.6,12],[.6,4.4,10.1],[4.45,3.8,7.3],
    [3.7,3.3,4.8],[.4,3,4.6],[-.5,2.65,8.2],perch.toArray(),
  );
  const escape = curve(
    perch.toArray(),[1.53,2.37,6.35],[2.42,2.79,5.05],[3.75,3.08,2.0],
    [4.65,3.7,1.3],[4.72,4.85,4.45],[4,6.5,11],[1.0,10,24],[.1,15,42],
  );
  const landing = approach.getTangent(1), takeoff = escape.getTangent(0);
  const landed = 3.7, lifted = landed+1;
  return {
    update(t: number, head: Vector3, direction: Vector3) {
      [...trailers,desk].forEach((prop,i) => {
        // High enough to sail over the longest neck.
        const age=t-CUE.furniture-i*1.55, u=smooth(0,7.8-i*1.5,age), side=i===1 ? -1 : 1;
        prop.visible = age>=0 && age<7.85-i*1.5;
        prop.position.set(side*(5.6+4.6*u+i),8.9+u-i*.25,23-24*u);
        prop.rotation.set(.09*Math.sin(u*5+i),side*(1.58+.55*u),side*(.05+.07*Math.sin(u*5)));
      });
      const age=t-CUE.crow;
      load.visible = bird.visible = age>=0 && age<14;
      shadow.mesh.visible=false;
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
        const progress=smooth(0,.18,u)*.08+.50*u+.42*u*u;
        escape.getPoint(progress,bird.position);
        escape.getTangent(progress,aim);
      }

      const grip=smooth(landed,lifted,age);
      const climb=Math.max(0,age-lifted);
      const landingBrake=smooth(landed-.55,landed,age);
      const airborne=smooth(lifted-.39,lifted+.45,age);
      const rock=smooth(0,.45,climb);
      const phase=(age-lifted)*wingPhase+.7;
      const beat=Math.sin(phase), effort=airborne*(1-.45*smooth(3.7,7.2,climb));
      bird.position.y+=.15*rock*beat;
      const bank=.30*Math.sin(age*3)*(1-landingBrake)-.14*rock+.04*rock*Math.sin(phase);
      const pitch=.15*aim.y-.40*(1-landingBrake)-.43*rock+.18*airborne*Math.exp(-.7*climb)-.09*rock*beat;
      bird.rotation.set(bank,Math.atan2(-aim.z,aim.x),pitch,'YXZ');
      const glide=(1-landingBrake)*(.37+.26*Math.sin(age*12.2));
      const flap=glide+effort*(.14+.93*beat);
      const fold=landingBrake*(1-airborne);
      for (const { shoulder,wrist,side } of wings) {
        shoulder.rotation.set(side*(flap+.12*fold),-side*.90*fold,0);
        wrist.rotation.set(side*(.25*Math.cos(phase)*effort-.22*fold),-side*.72*fold,0);
      }
      talons.visible=age>landed-.69;
      talons.position.y=.045*(1-smooth(landed-.65,landed,age));
      toes.rotation.z=.54-.99*grip;
      wheels.position.y=-.31*smooth(0,.4,climb);
      load.rotation.set(.21*Math.sin(climb*3.7)*rock,1.36+.52*Math.sin(climb*1.09)*rock,
        .24*Math.sin(climb*2.8)*rock);
      load.position.copy(pickup);
      if (age>=lifted) load.position.copy(bird.position).sub(roofOffset.set(0,roof,0).applyEuler(load.rotation));
      shadow.update(bird.position,bird.rotation.y,flap);

      const away=bearing.copy(bird.position).sub(head).normalize().dot(direction)<.58;
      if ((caws===0 && age>=.65) || (caws===1 && age>=2.5 && (away || age>=3.45)) ||
          (caws===2 && age>=lifted+.75 && (away || age>=9))) {
        sound(bird,caws===1 ? 'crow_3' : 'crow_1');
        caws++;
      }
      const stroke=Math.floor((phase+Math.PI*.55)/(2*Math.PI));
      if (effort>.36 && climb<3.8 && stroke>lastBeat) {
        lastBeat=stroke;
        sound(bird,'wings');
      }
    },
  };
}
