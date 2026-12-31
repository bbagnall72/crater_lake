import { AnimationMixer, Group, MeshBasicMaterial, Quaternion, SkinnedMesh, Vector3, type Bone } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import bev from '../../objects/bev.glb?url';
import theo from '../../objects/camping.glb?url';
import actions from '../../objects/people_actions.glb?url';
import { CUE } from './cues';
import { type paradeClock, sculpture } from './paradeArt';

const loader=new GLTFLoader();
const [bevModel,theoModel,motions]=await Promise.all([bev,theo,actions].map(url=>loader.loadAsync(url)));
const seated=motions.animations.find(clip=>clip.name==='sit_idle')!;
const up=new Vector3(0,1,0);
const shaft=new Vector3(), top=new Vector3(), grip=new Vector3();
const blade=new Vector3(0,-1.02,0);
const target=new Vector3(), axis=new Vector3(), elbow=new Vector3(), pole=new Vector3(), reach=new Vector3();
const rotation=new Quaternion();

function campgroundPaddler(scene: Group) {
  const person=clone(scene);
  person.traverse(obj=>{
    if (!(obj instanceof SkinnedMesh)) return;
    obj.material=new MeshBasicMaterial({map:obj.material.map,color:0xffe5cf,side:obj.material.side});
    obj.frustumCulled=false;
  });
  const arms=['R','L'].map(handedness=>{
    const upper=person.getObjectByName(`arm${handedness}`) as Bone;
    const lower=upper.children[0] as Bone;
    const hand=person.getObjectByName(`hand${handedness}`) as Bone;
    return {
      upper,lower,hand,
      first:lower.position.length(),second:hand.position.length(),
      upperAxis:lower.position.clone().normalize(),lowerAxis:hand.position.clone().normalize(),
    };
  });
  const shins=['shinR','shinL'].map(name => person.getObjectByName(name)!);
  const mixer=new AnimationMixer(person);
  mixer.clipAction(seated).play();
  return {
    person,
    pose(t: number, side: number, highGrip: Vector3, lowGrip: Vector3) {
      mixer.setTime(t*.63);
      for (const shin of shins) shin.rotateX(-.95);
      person.updateWorldMatrix(true,true);
      for (const [i,{upper,lower,hand,first,second,upperAxis,lowerAxis}] of arms.entries()) {
        const outward=i ? 1 : -1;
        const boat=person.parent!;
        target.copy(outward===side ? lowGrip : highGrip);
        upper.parent!.worldToLocal(boat.localToWorld(target));
        axis.subVectors(target,upper.position);
        const length=Math.min(axis.length(),first+second-.001);
        axis.normalize();
        pole.set(outward*.63,-.91,-.38);
        pole.addScaledVector(axis,-pole.dot(axis)).normalize();
        const along=(first**2+length**2-second**2)/(2*length);
        elbow.copy(axis).multiplyScalar(along).addScaledVector(pole,Math.sqrt(Math.max(0,first**2-along**2)));
        upper.quaternion.setFromUnitVectors(upperAxis,reach.copy(elbow).normalize());
        rotation.copy(upper.quaternion).invert();
        reach.copy(axis).multiplyScalar(length).sub(elbow).applyQuaternion(rotation).normalize();
        lower.quaternion.setFromUnitVectors(lowerAxis,reach);
        hand.rotation.set(0,0,outward*.29);
      }
    },
  };
}

/** Bev and the camping man, each in a canoe of their own, side by side in front of the title. */
export function heraldCanoes(clock: ReturnType<typeof paradeClock>) {
  const root=new Group();
  const paddlers=[bevModel,theoModel].map((model,i) => {
    const frame=new Group(), seat=new Group(), paddle=sculpture('Paddle',clock);
    frame.name=i ? 'Theo canoe' : 'Bev canoe';
    const rider=campgroundPaddler(model.scene);
    // The seated clip puts the hips 0.447 m up and just aft of the model origin.
    rider.person.position.set(0,-.524,0);
    const hull=sculpture('Canoe',clock);
    hull.scale.y=1.22;
    // Bev is half a length ahead.
    frame.position.set(i ? 2.75 : -2.65,i ? .12 : 0,i ? .95 : -.55);
    seat.add(rider.person,paddle);
    frame.add(hull,seat);
    root.add(frame);
    return { frame, seat, rider, paddle, side:i ? -1 : 1, splash:new Vector3(), power:0 };
  });

  const canoes = {
    root, paddlers,
    update(t: number) {
      const stroke=(t-CUE.title)*Math.PI*2/2.5;
      root.updateMatrix();
      for (const [i,entry] of paddlers.entries()) {
        const { frame, rider, paddle, side, splash }=entry;
        const cycle=stroke+i*1.22;
        // Hull and paddler rock about the same point while the canoe goes along with the title. Both bows point at the viewer.
        frame.rotation.set(.025*Math.cos(cycle),Math.PI+(i ? .1 : -.1),.026*Math.sin(cycle));
        const pull=Math.cos(cycle), power=Math.sin(cycle);
        shaft.set(-side*(.62+.075*pull),1,-.41*pull).normalize();
        top.set(-side*.075,.67-.135*power,.39+.16*pull);
        paddle.quaternion.setFromUnitVectors(up,shaft);
        paddle.position.copy(top).addScaledVector(shaft,-.68);
        grip.copy(top).addScaledVector(shaft,-.52);
        rider.pose(t,side,top,grip);
        splash.copy(blade).applyQuaternion(paddle.quaternion).add(paddle.position);
        splash.applyQuaternion(frame.quaternion).add(frame.position).applyMatrix4(root.matrix);
        entry.power=Math.max(0,power);
      }
    },
  };
  canoes.update(CUE.title);
  return canoes;
}
