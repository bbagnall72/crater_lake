import { DoubleSide, Group, Mesh, MeshBasicMaterial, PlaneGeometry, Vector3 } from 'three';
import { SimplifyModifier } from 'three/addons/modifiers/SimplifyModifier.js';
import { loadPictures } from '../../engine/art';
import { Builder } from '../../engine/build';
import { PLAIN, onSheet } from '../../objects/truckSheet';
import { tailgate } from '../../truck/bed';
import { door } from '../../truck/doors';
import { hood } from '../../truck/hood';
import { drawTruckShell } from '../../truck/look';
import { HOOD, ROOF } from '../../truck/shape';
import buildings from './art/dream-trailers.webp?url';
import truckPhoto from './art/dream-truck.webp?url';
import { MODELS } from '../campground/models/buildings';
import feathers from './art/dream-crow.webp?url';
import { drawCrow } from '../lake-road/crowLook';
import { crowWings } from '../lake-road/crowFlight';
import frames from './art/parade-frames.webp?url';
import { smooth } from './land';
import { clearView, faceLocal } from './paradeAir';

const pictures = await loadPictures({ buildings, feathers, frames, truckPhoto });
const photoSizes = [ .80,.75,.75,1.31,1.19,1.22,.79 ];
const aim = new Vector3();

// The flying pickup is only forty centimetres long. Keep the outer shape and painted details.
const truckGeometry = await (async () => {
  const { body, housings, glass, covers } = drawTruckShell(true);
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

export function snapshots(root: Group) {
  const paint = new MeshBasicMaterial({ map: pictures.frames, color: 0xf1d9b7, fog: false });
  const backing = new MeshBasicMaterial({ color: 0x594435, side: DoubleSide, fog: false });
  const photos = photoSizes.map((ratio,i) => {
    const frame = new Group();
    const height = i===0 ? 1.55 : 1.24;
    const width = height*ratio;
    const picture = new PlaneGeometry(width,height);
    const uv = picture.getAttribute('uv');
    for (let j=0;j<uv.count;j++) {
      uv.setXY(j,(i%4*256+3+250*uv.getX(j))/1024,(Math.floor(i/4)*256+3+250*(1-uv.getY(j)))/512);
    }
    const back = new Builder();
    back.box([width,height,.047],[0,0,-.026]);
    frame.add(new Mesh(back.build(),backing),new Mesh(picture,paint));
    root.add(frame);
    return frame;
  });
  return (t: number, head: Vector3) => {
    for (let i=0;i<photos.length;i++) {
      const frame=photos[i], age=t-(39+i*.78), side=i%2 ? -1 : 1;
      frame.visible = age>=0 && age<8.1;
      if (!frame.visible) continue;
      const distance=24*Math.exp(-.63*age), pass=smooth(3.25,7.4,age);
      frame.position.set(side*(2.75+.31*distance+4.5*pass),1.65+.12*distance+.44*Math.sin(i*2)+.85*pass,3.2+distance-19*pass);
      clearView(frame.position,head,2.15,side);
      faceLocal(frame,head);
      frame.rotateY(.67*Math.cos(age*.75+i)-.07);
      frame.rotateX(.33*Math.sin(age*.92+i));
      frame.rotateZ(.56*Math.sin(age*.86+i*.93));
    }
  };
}

export function paradeVehicles(root: Group) {
  const paint = new MeshBasicMaterial({ map: pictures.buildings, vertexColors: true, color: 0xf9d2ac, fog: false });
  const trailers = [MODELS.trailer_a(),MODELS.trailer_b()].map(({ looks }) => {
    const mesh = new Mesh(looks.buildings!.build(),paint);
    root.add(mesh);
    return mesh;
  });

  const truck = new Mesh(truckGeometry,new MeshBasicMaterial({
    vertexColors: true,map: pictures.truckPhoto,color: 0xffceaa,fog: false,
  }));
  const box = truck.geometry.boundingBox!;
  const tiny = .4/(box.max.z-box.min.z);
  const roof = ROOF*tiny;
  truck.scale.setScalar(tiny);
  root.add(truck);

  const bird = new Group();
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
  const path = (age: number, at: Vector3) => at.set(
    -4.6+5.3*smooth(0,2.15,age), 1.02+.15*Math.sin(age*3)+.13*age, 10.2-3.05*age,
  );
  const touch = new Vector3();
  return {
    truck, path,
    update(t: number, head: Vector3) {
      trailers.forEach((trailer,i) => {
        const age=t-44.6-i*.82, u=smooth(0,9.4,age), side=i ? -1 : 1;
        trailer.visible = age>=0 && age<9.8;
        trailer.position.set(side*(9-2.1*Math.sin(Math.PI*u)+11*u*u),1.28+4.7*(1-u)+2.5*u,39-53*u);
        clearView(trailer.position,head,7,side);
        trailer.rotation.set(.08*Math.sin(u*8+i),side*(1.58+.79*u),side*(.05+.07*Math.sin(u*5)));
      });
      const age=t-45.85, picked=2.16;
      const carried=age-picked;
      truck.visible = age>=0 && age<7.8;
      bird.visible = age>.94 && age<7.8;
      if (!truck.visible) return;
      path(Math.min(picked,age),truck.position);
      path(Math.min(picked+.12,age+.035),aim);
      faceLocal(truck,aim);
      truck.rotateY(Math.PI);
      if (!bird.visible) { clearView(truck.position,head,1.25,1); return; }
      path(picked,touch);
      clearView(touch,head,1.4,1);
      const dive=1-smooth(.94,picked,age), climb=Math.max(0,carried);
      bird.position.set(touch.x+5.2*dive-2.8*climb,touch.y+roof+3.4*dive+1.19*climb**1.27,touch.z+1.5*dive-.92*climb);
      clearView(bird.position,head,1.4,-1);
      const banking = .23*dive-.23*Math.min(1,climb);
      bird.rotation.set(banking,2.84-.17*dive,-.31*dive+.13*Math.min(1,climb));
      const flap = Math.sin(t*29)*.72;
      for (const { shoulder,wrist,side } of wings) {
        shoulder.rotation.x = side*flap;
        wrist.rotation.x = side*.35*Math.cos(t*29);
      }
      toes.visible = age>picked-.52;
      if (carried>=0) {
        truck.position.copy(bird.position).y-=roof;
        truck.rotation.z = banking*.6+.07*Math.sin(5*climb);
      } else clearView(truck.position,head,1.4,1);
    },
  };
}
