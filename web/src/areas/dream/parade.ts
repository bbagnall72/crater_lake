import { CatmullRomCurve3, DynamicDrawUsage, Group, InstancedMesh, Object3D, Vector3 } from 'three';
import { smooth } from './land';
import { air, clearView, faceLocal } from './paradeAir';
import { animals, paradeClock, sculpture, titleArt } from './paradeArt';
import { heralds } from './paradeCanoes';
import { paradeVehicles, snapshots } from './paradeProps';

const line = (side: number) => new CatmullRomCurve3([
  new Vector3(side*1.4,87,322), new Vector3(side*25,64,237),
  new Vector3(side*32,34,159), new Vector3(side*21,12,80), new Vector3(side*9,3.1,29),
  new Vector3(side*4.35,.46,8), new Vector3(side*5.0,.52,-11), new Vector3(side*13,4.5,-35),
]);

const paths = [line(-1),line(1)];
const position = new Vector3(), aim = new Vector3(), forward = new Vector3();
const puff = new Vector3();
const standing = new Object3D();
const arrival = [0,3.3,5.9,7.4,9.2,12.1,14.8,17.8];

function processionPhase(age: number) {
  const end = arrival.findIndex(at => at > age);
  if (end < 1) return -1;
  return (end-1+(age-arrival[end-1])/(arrival[end]-arrival[end-1]))/(arrival.length-1);
}

export function parade(hum: (bird: Object3D) => void) {
  const root = new Group(), clock = paradeClock();
  const makeBatch = (figure: ReturnType<typeof sculpture>) => {
    const batch=new InstancedMesh(figure.geometry,figure.material,12);
    batch.frustumCulled=false;
    batch.instanceMatrix.setUsage(DynamicDrawUsage);
    root.add(batch);
    return batch;
  };
  const near=animals.map((species,i) => makeBatch(sculpture(species,clock,i<7 ? 'walk' : 'swim')));
  const far=animals.map((species,i) => makeBatch(sculpture(`${species}Far`,clock,i<7 ? 'walk' : 'swim')));
  const batches=[...near,...far];
  const cast = paths.map((_curve,side) => Array.from({ length: 26 },(_,i) => {
    const species = (i*[7,5][side]+side*4)%animals.length;
    return { species, size: .86+.27*Math.sin(i*27+side)**2 };
  }));

  const title = new Group();
  title.add(...titleArt());
  const canoes = heralds(clock);
  const flyingHummers = Array.from({ length: 3 },(_,i) => {
    const bird = sculpture('Hummingbird',clock,'wing');
    bird.scale.setScalar(.57+i*.035);
    root.add(bird);
    return { bird, sounded: false, hovering: false, hover: new Vector3(), along: new Vector3(), across: new Vector3() };
  });
  const pelicans = Array.from({ length: 3 }, () => {
    const bird = sculpture('Pelican',clock,'wing');
    bird.scale.setScalar(1.18);
    root.add(bird);
    return bird;
  });
  const photos = snapshots(root);
  const vehicles = paradeVehicles(root);
  const dust = air(280);
  root.add(title,...canoes.map(c=>c.root),dust.mesh);
  let last = -1;

  function pelicanTrack(index: number, age: number, at: Vector3) {
    const side = index%2 ? -1 : 1, u = smooth(0,8.9,age);
    return at.set(side*(3+index*2.4+8*u*u-2*Math.sin(u*Math.PI)),3.6+index*.47+10*(1-u)**2+1.9*u*u,45-66*u);
  }

  return {
    root,
    update(t: number, head: Vector3, direction: Vector3, dim = 0) {
      clock.light.value=1-.69*dim;
      if (last===60 && t===60) return;
      last=t;
      clock.time.value=t;
      clock.beat.value=(t-23.58)*112.7/60*Math.PI*2;
      for (const batch of batches) batch.count=0;
      if (t>=27.65 && t<56) for (const [side,curve] of paths.entries()) {
        for (const [i,{ species,size }] of cast[side].entries()) {
          const phase = processionPhase(t-(16.9+i*.54+side*.32));
          if (phase<0) continue;
          curve.getPoint(phase,position);
          curve.getTangent(phase,forward);
          const fish=species>=7;
          if (fish) position.y+=.76+.33*Math.sin(t*3.1+i);
          else position.y+=.023*(1-Math.cos(clock.beat.value*2+i));
          clearView(position,head,4.0,side===0 ? -1 : 1);
          standing.position.copy(position);
          if (!fish) forward.y*=.12;
          standing.lookAt(aim.copy(position).add(forward));
          if (fish) standing.rotateZ(.15*Math.sin(clock.beat.value*.73+i));
          standing.scale.setScalar(size);
          standing.updateMatrix();
          const batch=(position.distanceToSquared(head)<46**2 ? near : far)[species];
          batch.setMatrixAt(batch.count++,standing.matrix);
        }
      }
      for (const batch of batches) if (batch.count) batch.instanceMatrix.needsUpdate=true;

      dust.start();
      title.visible=t>=31.8 && t<53;
      if (title.visible) {
        const distance=274*Math.exp(-.83*(t-31.8)), lift=smooth(43,50.6,t);
        title.position.set(.42*distance/274,3.53+.26*distance+12.6*lift,12+distance-31*lift);
        faceLocal(title,aim.set(0,2.6,-6));
      }
      for (const [i,canoe] of canoes.entries()) {
        const dive=canoe.update(t);
        if (!canoe.root.visible) continue;
        const before=canoe.root.position.x;
        clearView(canoe.root.position,head,3.2,i ? -1 : 1);
        const splash = canoe.splash;
        for (let j=0;j<16;j++) {
          const age=(t*3.9+j/16)%1;
          const angle=(j*2.39996+i);
          puff.set(splash.x+(canoe.root.position.x-before)+age*.65*Math.cos(angle),
            splash.y+age*.44*(1-age), splash.z+age*(.82+.35*Math.sin(angle)));
          dust.add(puff,.037+.036*age,.68*(1-age)*dive,0);
        }
      }

      for (const [i,entry] of flyingHummers.entries()) {
        const { bird, hover, along, across }=entry;
        const side=i===1 ? 1 : -1, age=t-(24.95+i*1.7);
        bird.visible=age>=0 && age<1.64;
        if (!bird.visible) continue;
        const close=smooth(0,.50,age), depart=smooth(1.11,1.64,age);
        if (!entry.hovering) {
          along.copy(direction).setY(0);
          if (along.lengthSq()<.01) along.set(0,0,1);
          along.normalize();
          across.set(along.z,0,-along.x);
          hover.copy(head).addScaledVector(along,1.04).addScaledVector(across,side*.30).y-=.07;
          if (age>=.5) entry.hovering=true;
        }
        bird.position.copy(hover).addScaledVector(across,side*(4*(1-close)+8*depart));
        bird.position.y += .72*(1-close)+3.6*depart+.018*Math.sin(age*31);
        bird.position.addScaledVector(along,3.3*(1-close)+3.4*depart);
        if (bird.position.distanceToSquared(head)<.66) {
          bird.position.sub(head).normalize().multiplyScalar(.82).add(head);
        }
        faceLocal(bird,aim.copy(head).addScaledVector(across,side*4*depart));
        bird.rotateZ(.12*Math.sin(age*14)+side*.75*depart);
        if (age>=.31 && !entry.sounded) {
          entry.sounded=true;
          hum(bird);
        }
      }

      photos(t,head);
      vehicles.update(t,head);
      if (vehicles.truck.visible && t<48.1) {
        for (let j=0;j<60;j++) {
          const age=(j+1)/32;
          const at=t-45.85-age;
          if (at<0) continue;
          vehicles.path(at,puff);
          puff.x+=.11*Math.sin(j*2.4);
          puff.y-=.08+.06*(j%3);
          dust.add(puff,.26+age*.10,.34*(1-age/2.1),1);
        }
      }
      for (const [i,bird] of pelicans.entries()) {
        const age=t-(48.9+i*.73), side=i%2 ? -1 : 1;
        bird.visible=age>=0 && age<10.1;
        if (!bird.visible) continue;
        pelicanTrack(i,age,bird.position);
        pelicanTrack(i,age+.04,aim);
        faceLocal(bird,aim);
        bird.rotateZ(side*.14*Math.sin(age*1.17));
        clearView(bird.position,head,4.6,side);
        for (let j=0;j<37;j++) {
          const back=(j+1)/19;
          if (age<back) continue;
          pelicanTrack(i,age-back,puff);
          const swirl=j*2.4+age*5;
          puff.x+=Math.cos(swirl)*(.17+.23*back);
          puff.y+=Math.sin(swirl)*(.16+.32*back)-.12*back;
          puff.z+=1.52;
          dust.add(puff,.33+back*.74,.16*(1-back/2.1),1);
        }
      }
      dust.finish(1-.68*dim);
    },
  };
}
