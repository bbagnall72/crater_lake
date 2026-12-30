import { Bone, Group, Vector3 } from 'three';
import { PersonLook } from '../../engine/parts/personLook';
import { smooth } from './land';
import { type paradeClock, sculpture } from './paradeArt';
import { faceLocal } from './paradeAir';

const up = new Vector3(0,1,0);
const look = new Vector3(), lean = new Vector3(), top = new Vector3(), grip = new Vector3();
const blade = new Vector3(0,-.97,0);

export function heralds(clock: ReturnType<typeof paradeClock>) {
  const paddlers = (['owner','camper'] as const).map((who,i) => {
    const root = new Group(), seat = new Group();
    const paddle = sculpture('Paddle',clock);
    root.add(sculpture('Canoe',clock),seat,paddle);
    seat.position.set(0,-.88,-.19);
    const rider = new PersonLook(who,new Bone(),seat);
    const side = i ? -1 : 1;
    const splash = new Vector3();
    return {
      root, splash,
      update(t: number) {
        root.visible = t>=29 && t<47;
        if (!root.visible) return 0;
        const distance = 99*Math.exp(-.47*(t-29)), past = smooth(36.4,44.7,t);
        root.position.set(side*(2.04+.061*distance+5.7*past),.83+.135*distance+4*past,4.2+distance-29*past);
        look.set(-side*.06-side*.68*past,-.045,-1).add(root.position);
        faceLocal(root,look);
        const cycle = (t-23.58)*Math.PI*2/1.598+i*.8;
        root.rotateZ(side*.065*Math.sin(cycle));
        const pull = Math.cos(cycle), lift = Math.sin(cycle);
        lean.set(-side*(.49+.19*pull),1,.48*pull).normalize();
        // Both grip points come from the same shaft transform.
        paddle.quaternion.setFromUnitVectors(up,lean);
        top.set(side*.025,.59+.10*lift, .13+.23*pull);
        paddle.position.copy(top).addScaledVector(lean,-.68);
        grip.copy(top).addScaledVector(lean,-.51);
        rider.paddle(top.sub(seat.position),grip.sub(seat.position),side,pull);
        splash.copy(blade).applyQuaternion(paddle.quaternion).add(paddle.position);
        root.updateWorldMatrix(true,false);
        splash.applyMatrix4(root.matrix);
        return Math.max(0,-lift);
      },
    };
  });
  return paddlers;
}
