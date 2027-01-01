import { DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedMesh, MathUtils, Object3D, Vector3 } from 'three';
import { CUE } from './cues';
import { smooth } from './land';
import { air, clearView, faceLocal } from './paradeAir';
import { type Animal, animals, gait, paradeClock, sculpture, titleArt } from './paradeArt';
import { heraldCanoes } from './paradeCanoes';
import { paradeVehicles } from './paradeProps';

const position=new Vector3(), aim=new Vector3(), forward=new Vector3();
const puff=new Vector3();
const standing=new Object3D();
const lineLength=40, wrap=350;

// The passage of time, in metres behind the head of each line. The two giants
// change places between the lines, so the player has one of each beside them.
const ages: [Animal, number][][] = [0,1].map(line => [
  [line ? 'Salmon' : 'Trout',0],[line ? 'Trout' : 'Salmon',1.9],[line ? 'Salmon' : 'Trout',3.8],[line ? 'Trout' : 'Salmon',5.7],
  ['Turtle',8.2],['Snake',11.6],['Crocodile',15.6],
  ...(line ? [['Pterodactyl',17.5],['Longneck',25.5],['Triceratops',36]] : [['Pterodactyl',17.5],['Triceratops',22.6],['Longneck',35.4]]) as [Animal, number][],
  ['Heron',42.6],['Owl',44.2],['Heron',45.8],
]);
const mammals: Animal[]=['Squirrel','Raccoon','Rabbit','Goat','Deer','Bear','Fox','Moose'];
/** How far out of the line, and how high above the ground, the big and the flying ones go. */
const berth: Partial<Record<Animal, [number, number]>> = {
  Triceratops: [3.7,0], Longneck: [4,0], Pterodactyl: [2.8,6.1], Owl: [0,1.75],
};

// Everything comes from so far off that nobody can tell yet what it is.
const [distance0,stroll,hurry,arrives]=[150,1.6,7.7,26];
/** Metres that the lines have come nearer: quick while they are specks, at a stroll once they can be recognized. */
function covered(travel: number) {
  const u=Math.min(1,travel/arrives);
  return stroll*travel+hurry*arrives*(u-u**3+u**4/2);
}
// By this point the heads of both lines have passed every standing spot in the tent.
const flight=CUE.animals+(distance0+1.8-hurry*arrives/2)/stroll;
const close=14, drift=1.50, rise=.25;
const readable=flight+(distance0-close)/drift;
export const TITLE_FLIGHT = { flight, readable };

function track(z: number, side: number, at: Vector3) {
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

export function parade(hum: (bird: Object3D) => void, crow: Parameters<typeof paradeVehicles>[1]) {
  const root = new Group(), clock = paradeClock();
  root.name='Dream procession';
  const makeBatch = (figure: ReturnType<typeof sculpture>) => {
    const geometry=figure.geometry.clone();
    const motion=new InstancedBufferAttribute(new Float32Array(12*2),2).setUsage(DynamicDrawUsage);
    geometry.setAttribute('paradeMotion',motion);
    const batch=new InstancedMesh(geometry,figure.material,motion.count);
    batch.name=figure.name;
    batch.count=0;
    batch.userData=figure.userData;
    batch.frustumCulled=false;
    batch.instanceMatrix.setUsage(DynamicDrawUsage);
    root.add(batch);
    return { batch,motion };
  };
  const near=animals.map((species,i) => makeBatch(sculpture(species,clock,gait(species))));
  const mid=animals.map((species,i) => makeBatch(sculpture(`${species}Mid`,clock,gait(species))));
  const far=animals.map((species,i) => makeBatch(sculpture(`${species}Far`,clock,gait(species))));
  const batches=[...near,...mid,...far];
  const cast = [1,-1].map((side,line) => Array.from({ length:lineLength },(_,i) => {
    const past=ages[line], late=i-past.length;
    const [name,behind]=late<0 ? past[i] : [mammals[(late+line*2)%mammals.length],48+late*2.7+late*late*.07] as const;
    const [out,high]=berth[name] ?? [0,0];
    return { name,behind,out,high,species:animals.indexOf(name),side,size:.90+.16*Math.sin(i*27+side)**2 };
  }));

  const title=titleArt();
  title.material.depthTest=true;

  const canoes = heraldCanoes(clock);
  canoes.root.position.set(0,-4.55,-4.25);
  canoes.root.scale.setScalar(1.28);
  const titles=new Group();
  titles.name='Title and canoes';
  titles.add(title,canoes.root);
  title.scale.setScalar(.95*Math.hypot(close,rise*close));
  title.material.opacity=0;
  titles.position.z=distance0;
  titles.visible=false;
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
  const vehicles = paradeVehicles(root,crow);
  const dust = air(280);
  root.add(titles,dust.mesh);
  let previousDescent=0;
  let flightEye: number | undefined;

  function pelicanTrack(index: number, t: number, at: Vector3) {
    const [across,high,lag]=flock[index];
    const z=155+lag-2.4*(t-CUE.animals);
    return at.set(z*across+3.1*Math.sin(t*.23),3+z*high+1.1*Math.sin(t*.9-index*.46)
      +2.2*smooth(118,123,t),z);
  }

  return {
    root,
    update(t: number, head: Vector3, direction: Vector3) {
      clock.time.value=t;
      clock.beat.value=(t-13.18)*146.7/60*Math.PI*2;
      const climb=smooth(118,123,t);
      const travel=t-CUE.animals;
      for (const {batch} of batches) batch.count=0;
      if (t>=CUE.animals) for (const [line,animalsInLine] of cast.entries()) {
        for (const [i,{ name,behind,out,high,species,size,side }] of animalsInLine.entries()) {
          const z=MathUtils.euclideanModulo(16+distance0+behind+line*1.1-covered(travel),wrap)-16;
          track(z,side,position);
          track(z-.1,side,aim);
          forward.subVectors(aim,position);
          position.y+=climb*(.74+3.1*smooth(0,47,position.z)-2.5*smooth(70,180,position.z)
            +.42*Math.sin(position.z*.15+side));
          position.x+=side*out;
          const fish=gait(name)==='swim';
          if (fish) position.y+=.67+.22*Math.sin(t*3.1+i);
          if (high) position.y+=high+.16*Math.sin(t*.8+i);
          clearView(position,head,4.15,side);
          standing.position.copy(position);
          if (!fish) forward.y*=.18;
          standing.lookAt(aim.copy(position).add(forward));
          if (fish) standing.rotateZ(.12*Math.sin(clock.beat.value*.73+i));
          standing.scale.setScalar(size*smooth(0,2,travel-i*.05));
          standing.updateMatrix();
          const distance=position.distanceToSquared(head);
          const dx=head.x-position.x, dz=head.z-position.z;
          const heading=Math.hypot(forward.x,forward.z);
          const ahead=(dx*forward.x+dz*forward.z)/heading;
          const across=(dx*forward.z-dz*forward.x)/heading;
          const glance=MathUtils.clamp(Math.atan2(across,ahead),-.62,.62)
            *smooth(-1,2,ahead)*(1-smooth(13**2,28**2,distance));
          const nearRange=name==='Triceratops' || name==='Longneck' ? 15 : name==='Deer' ? 11
            : name==='Rabbit' || name==='Squirrel' ? 6.5 : 8.4;
          const models=distance<nearRange**2 && position.z>head.z-1.5 ? near : distance<(nearRange+11)**2 && position.z>head.z-7 ? mid : far;
          const {batch,motion}=models[species];
          batch.setMatrixAt(batch.count,standing.matrix);
          motion.setXY(batch.count++,fish ? travel*1.24+i*.17 : (stroll*travel-behind)/size,glance);
        }
      }
      for (const {batch,motion} of batches) if (batch.count) {
        batch.instanceMatrix.needsUpdate=true;
        motion.needsUpdate=true;
      }

      dust.start();
      titles.visible=t>=flight;
      if (titles.visible) {
        flightEye ??= head.y;
        const age=t-flight;
        const depth=Math.max(close,distance0-drift*age);
        titles.position.set(0,flightEye+rise*depth,depth);
        const opacity=smooth(0,8,age);
        title.material.opacity=opacity;
        canoes.fade(opacity);
        faceLocal(title,aim.copy(head).sub(titles.position));
        canoes.update(age);
        for (const [i,{ splash,power }] of canoes.paddlers.entries()) {
          for (let j=0;j<16;j++) {
            const age=(t*2.2+j/16)%1;
            const angle=j*2.39996+i;
            puff.copy(splash).add(titles.position);
            puff.x+=age*.65*Math.cos(angle);
            puff.y+=age*.44*(1-age);
            puff.z+=age*(.65+.25*Math.sin(angle));
            dust.add(puff,.037+.036*age,.68*(1-age)*power*opacity,0);
          }
        }
      }

      for (const [i,entry] of canoeBirds.entries()) {
        const { bird, hover, along, across }=entry;
        if (i>=3) {
          const age=t-CUE.animals-1.7, side=i%2 ? 1 : -1;
          bird.visible=age>=0 && t<CUE.crow-1.5;
          if (!bird.visible) continue;
          const z=5.8+(i-3)*1.89+2.65*Math.sin(age*.48+i*1.52)+95*(1-smooth(0,17,age));
          bird.position.set(side*(2.55+(i-3)*.52+1.19*Math.cos(age*.51+i)),1.02+.27*i+.49*Math.sin(age*1.7+i)+22*(1-smooth(0,17,age)),z);
          faceLocal(bird,aim.copy(bird.position).add(forward.set(side*Math.sin(age*.51+i),.14*Math.cos(age*1.7+i),-.63)));
          bird.rotateZ(.24*Math.sin(age*.94+i));
          continue;
        }
        const side=i===1 ? 1 : -1, age=t-(CUE.animals+17.4+i*2.1);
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

      vehicles.update(t,head,direction);
      for (const [i,{bird,distant}] of pelicans.entries()) {
        pelicanTrack(i,t,position);
        bird.visible=t>=CUE.animals && position.distanceToSquared(head)<64**2;
        distant.visible=t>=CUE.animals && !bird.visible;
        if (t<CUE.animals) continue;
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
      const titleOpacity=1-smooth(0,.8,fall);
      title.material.opacity=titleOpacity;
      canoes.fade(titleOpacity);
      titles.position.y-=4.6*(descent-previousDescent);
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
