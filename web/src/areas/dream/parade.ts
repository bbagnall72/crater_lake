import { DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedMesh, MathUtils, Object3D, Vector3 } from 'three';
import { smooth } from './land';
import { air, clearView, faceLocal } from './paradeAir';
import { animals, paradeClock, sculpture, titleArt } from './paradeArt';
import { heralds } from './paradeCanoes';
import { paradeVehicles, snapshots } from './paradeProps';

const position=new Vector3(), aim=new Vector3(), forward=new Vector3();
const puff=new Vector3();
const standing=new Object3D();
const lineLength=40, interval=1.55;

function track(u: number, side: number, at: Vector3) {
  const z=-16+106*u+250*u**3.42;
  const d=Math.max(0,z);
  const bend=smooth(9,82,d);
  const inland=smooth(101,334,d);
  const curve=.56*smooth(9,26,d)*(1-smooth(32,65,d));
  const x=4.23+11.4*bend+curve-11.4*inland+side*2.1*Math.sin(d*.041)*bend*(1-inland);
  const y=-.10+.027*d+.00070*d*d+.033*d*Math.sin(Math.PI*d/340);
  return at.set(side*(x+3.5*smooth(1,16,-z)),y,z);
}

const flock=[
  [-.31,.244,19],[-.19,.295,10],[-.065,.331,0],[.067,.308,13],[.204,.264,27],
];

export function parade(hum: (bird: Object3D) => void) {
  const root = new Group(), clock = paradeClock();
  root.name='Dream procession';
  const makeBatch = (figure: ReturnType<typeof sculpture>) => {
    const geometry=figure.geometry.clone();
    const motion=new InstancedBufferAttribute(new Float32Array(12*2),2).setUsage(DynamicDrawUsage);
    geometry.setAttribute('paradeMotion',motion);
    const batch=new InstancedMesh(geometry,figure.material,motion.count);
    batch.name=figure.name;
    batch.userData=figure.userData;
    batch.frustumCulled=false;
    batch.instanceMatrix.setUsage(DynamicDrawUsage);
    root.add(batch);
    return { batch,motion };
  };
  const near=animals.map((species,i) => makeBatch(sculpture(species,clock,i<animals.length-2 ? 'walk' : 'swim')));
  const mid=animals.map((species,i) => makeBatch(sculpture(`${species}Mid`,clock,i<animals.length-2 ? 'walk' : 'swim')));
  const far=animals.map((species,i) => makeBatch(sculpture(`${species}Far`,clock,i<animals.length-2 ? 'walk' : 'swim')));
  const batches=[...near,...mid,...far];
  const cast = [1,-1].map((side,line) => Array.from({ length:lineLength },(_,i) => {
    const order=[4,3,5,7,9,8,0,1,2,6];
    const species=order[(i+line*2)%order.length];
    return { species,side,size:.90+.16*Math.sin(i*27+side)**2 };
  }));

  const title=titleArt();
  const canoes = heralds(clock);
  const canoeBirds = Array.from({ length: 7 },(_,i) => {
    const bird = sculpture('CanoeBird',clock,'wing');
    bird.scale.setScalar(i<3 ? .69+i*.035 : .88+i*.023);
    root.add(bird);
    return { bird, sounded: false, hovering: false, hover: new Vector3(), along: new Vector3(), across: new Vector3() };
  });
  const pelicans = flock.map(() => {
    const bird=sculpture('Pelican',clock,'wing'), distant=sculpture('PelicanFar',clock,'wing');
    for (const form of [bird,distant]) form.scale.setScalar(2.55);
    root.add(bird,distant);
    return {bird,distant};
  });
  const photos = snapshots(root);
  const vehicles = paradeVehicles(root);
  const dust = air(280);
  root.add(title,...canoes.map(c=>c.root),dust.mesh);
  let previousDescent=0;

  function pelicanTrack(index: number, t: number, at: Vector3) {
    const [across,high,lag]=flock[index];
    const z=160+lag-3.6*(t-26);
    return at.set(z*across+3.1*Math.sin(t*.23),3+z*high+1.1*Math.sin(t*.9-index*.46)
      +2.2*smooth(53,59,t),z);
  }

  return {
    root,
    update(t: number, head: Vector3, direction: Vector3) {
      clock.time.value=t;
      clock.beat.value=(t-23.58)*112.7/60*Math.PI*2;
      const climb=smooth(52.5,58,t);
      for (const {batch} of batches) batch.count=0;
      if (t>=26) for (const [line,animalsInLine] of cast.entries()) {
        for (const [i,{ species,size,side }] of animalsInLine.entries()) {
          const travel=t-26;
          const phase=MathUtils.euclideanModulo(i+line*.43-travel/interval,lineLength)/lineLength;
          track(phase,side,position);
          track(phase-.001,side,aim);
          forward.subVectors(aim,position);
          position.y+=climb*(.74+3.1*smooth(0,47,position.z)-2.5*smooth(70,180,position.z)
            +.42*Math.sin(position.z*.15+side));
          const fish=species>=animals.length-2;
          if (fish) position.y+=.67+.22*Math.sin(t*3.1+i);
          clearView(position,head,4.15,side);
          standing.position.copy(position);
          if (!fish) forward.y*=.18;
          standing.lookAt(aim.copy(position).add(forward));
          if (fish) standing.rotateZ(.12*Math.sin(clock.beat.value*.73+i));
          standing.scale.setScalar(size);
          standing.updateMatrix();
          const distance=position.distanceToSquared(head);
          const dx=head.x-position.x, dz=head.z-position.z;
          const heading=Math.hypot(forward.x,forward.z);
          const ahead=(dx*forward.x+dz*forward.z)/heading;
          const across=(dx*forward.z-dz*forward.x)/heading;
          const glance=MathUtils.clamp(Math.atan2(across,ahead),-.62,.62)
            *smooth(-1,2,ahead)*(1-smooth(13**2,28**2,distance));
          const nearRange=animals[species]==='Deer' ? 14.4 : 11.5;
          const models=distance<nearRange**2 && position.z>head.z-1.5 ? near : distance<30**2 ? mid : far;
          const {batch,motion}=models[species];
          batch.setMatrixAt(batch.count,standing.matrix);
          motion.setXY(batch.count++,fish ? travel*1.24+i*.17 : (106*phase+250*phase**3.42)/-size,glance);
        }
      }
      for (const {batch,motion} of batches) if (batch.count) {
        batch.instanceMatrix.needsUpdate=true;
        motion.needsUpdate=true;
      }

      dust.start();
      title.visible=t>=32.3 && t<55.5;
      if (title.visible) {
        const distance=112-89*smooth(33,50,t)-35*smooth(50,55.5,t);
        title.position.set(0,2.35+Math.max(0,distance)*.172+25*smooth(50,55.5,t),distance);
        title.scale.setScalar(Math.max(12,distance*(.47+.13*smooth(33,50,t))));
        faceLocal(title,aim.set(0,2.05,0));
        title.material.opacity=smooth(32.3,33,t);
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

      for (const [i,entry] of canoeBirds.entries()) {
        const { bird, hover, along, across }=entry;
        if (i>=3) {
          const age=t-26, side=i%2 ? 1 : -1;
          bird.visible=age>=0;
          if (!bird.visible) continue;
          const z=5.8+(i-3)*1.89+2.65*Math.sin(age*.48+i*1.52);
          bird.position.set(side*(2.55+(i-3)*.52+1.19*Math.cos(age*.51+i)),1.02+.27*i+.49*Math.sin(age*1.7+i),z);
          faceLocal(bird,aim.copy(bird.position).add(forward.set(side*Math.sin(age*.51+i),.14*Math.cos(age*1.7+i),-.63)));
          bird.rotateZ(.24*Math.sin(age*.94+i));
          continue;
        }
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
        faceLocal(bird,aim.copy(head).addScaledVector(across,side*(.76+4*depart)));
        bird.rotateZ(.12*Math.sin(age*14)-side*.22+side*.75*depart);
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
      for (const [i,{bird,distant}] of pelicans.entries()) {
        pelicanTrack(i,t,position);
        bird.visible=t>=26 && position.distanceToSquared(head)<64**2;
        distant.visible=t>=26 && !bird.visible;
        if (t<26) continue;
        const form=bird.visible ? bird : distant;
        form.position.copy(position);
        pelicanTrack(i,t+.07,aim);
        faceLocal(form,aim);
        form.rotateY(.47+.13*Math.sin(t*.56+i*.29));
        form.rotateZ(.145*Math.sin(t*.98+i*.27));
      }
      dust.finish(1);
    },
    settle(age: number, dim: number) {
      if (age<=1 || !root.visible) return;
      const fall=age-1;
      const descent=fall*fall;
      clock.light.value=1-.63*dim;
      clock.fade.value=smooth(.40,1.41,fall);
      for (const [i,{ batch }] of batches.entries()) batch.position.y=-descent*(4.45+.21*(i%animals.length));
      for (const [i,{bird,distant}] of pelicans.entries()) {
        const form=bird.visible ? bird : distant;
        form.position.y-=(descent-previousDescent)*(2.2+i*.16);
      }
      previousDescent=descent;
      if (fall>=1.42) root.visible=false;
    },
  };
}
