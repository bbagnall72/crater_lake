import { Builder } from '../../engine/build';
import { crowWings } from '../lake-road/crowFlight';

type FeatherUV = (x: number, y: number) => [number, number];

// The sign in this atlas sits on a white tile. Use its clean margin for bare keratin and eyes.
const plain = (): [number,number] => [.92,.9];

export function crowFace(head: Builder) {
  // Replace the painted bill at the front of the head with a hooked upper ridge and lower jaw.
  for (let i=0;i<head.positions.length;i+=3) head.positions[i]=Math.min(head.positions[i],.186);
  const bill = (rows: number[][], color: number) => {
    head.surface(rows.length-1,8,(u,v) => {
      const row=u*(rows.length-1);
      const i=Math.min(rows.length-2,Math.floor(row));
      const [x,y,w,h]=rows[i].map((a,j) => a+(rows[i+1][j]-a)*(row-i));
      const angle=-v*Math.PI*2;
      return [x,y+h*Math.cos(angle),w*Math.sin(angle)];
    },{ uv:plain,color,tintAt:(_,v) => .8+.27*Math.cos(v*Math.PI*2)+.11*Math.abs(Math.sin(v*Math.PI*2)) });
  };
  bill([[.155,.318,.033,.021],[.190,.321,.023,.018],[.228,.317,.011,.010],[.265,.307,.001,.001]],0x494e58);
  bill([[.158,.299,.029,.013],[.192,.300,.020,.009],[.230,.301,.009,.005],[.263,.302,.001,.001]],0x353841);
  for (const side of [-1,1]) {
    head.ball(.013,[.170,.330,side*.034],{ uv:plain,color:0x2d3038,scale:[1,.85,.54],sides:8 });
    head.ball(.008,[.174,.329,side*.041],{ uv:plain,color:0x110f13,scale:[1,.94,.65],sides:8 });
    head.ball(.0027,[.178,.332,side*.045],{ uv:plain,color:0xb6b1a4,sides:5 });
  }
  return head.build();
}

export function dreamCrowWings(look: FeatherUV) {
  const [arm, wrist] = crowWings(look);
  wrist.dispose();
  const hand=new Builder();
  // The coverts overlap the roots of the primaries. Each vane has its own curved tip and camber.
  hand.surface(3,6,(u,v) => {
    const a=-v*Math.PI*2, span=-.018+.148*u, chord=(1-Math.cos(a))*.5;
    return [.042-.064*u-(.119-.054*u)*chord,-.012*u+.021*Math.sin(a)-.032*chord,span];
  },{ uvAt:(u,v) => look(442+u*75,454+(1-Math.cos(v*Math.PI*2))*24) });
  for (const [i,span] of [.232,.230,.212,.184,.148,.105].entries()) {
    hand.surface(5,6,(u,v) => {
      const a=-v*Math.PI*2, width=Math.sin(Math.PI*(.31+.69*u));
      const base=.074-i*.013;
      return [
        -.007-i*.011-u*(.048+i*.012)+.018*width*Math.cos(a),
        -.011-i*.006-u*(.008+i*.008)-.006*Math.sin(Math.PI*u)+width*(.006*Math.cos(a)+.003*Math.sin(a)),
        base+(span-base)*u+.012*width*Math.sin(a),
      ];
    },{ uvAt:(u,v) => look(505+u*61+i*2,516+u*53+6*Math.cos(v*Math.PI*2)),
      tintAt:(u,v) => .82+.24*Math.abs(Math.cos(v*Math.PI))+.09*u });
  }
  return [arm,hand.build()] as const;
}
