import { Color, Group, Mesh, MeshBasicMaterial, Quaternion, Vector3 } from 'three';
import { Builder } from '../../engine/build';
import { smooth } from './land';

const ropeColor = 0xb9b2a0, pegColor = 0x55585a;

export function tentRigging(root: Group, shell: Builder, x: number, z: number) {
  // Replace the shared model's fixed guy lines with moving lines at the same eaves.
  const ropeRed = new Color(ropeColor).r, pegRed = new Color(pegColor).r;
  const indices: number[] = [];
  for (let i=0; i<shell.indices.length; i+=3) {
    const vertex=shell.indices[i]*3, red=shell.colors[vertex];
    if (Math.abs(shell.positions[vertex])>1.76 && (red===ropeRed || red===pegRed)) continue;
    indices.push(shell.indices[i],shell.indices[i+1],shell.indices[i+2]);
  }
  shell.indices=indices;

  const finish=new MeshBasicMaterial({ vertexColors:true, fog:false });
  const rope=new Builder(), peg=new Builder(), clod=new Builder();
  rope.pipe([[0,0,0],[0,-.55,0],[0,-1.1,0],[0,-1.65,0]],.012,{ sides:4, color:ropeColor });
  peg.pipe([[.025,.085,.015],[-.038,-.13,-.012]],.021,{ sides:4, color:pegColor });
  clod.ball(.10,[0,-.087,0],{ sides:4, scale:[1.35,.57,.72], color:0x514639 });
  clod.ball(.073,[.045,-.066,.04],{ sides:4, scale:[1,.43,.9], color:0x646247 });
  clod.pipe([[.04,-.05,.04],[.09,.015,.06],[.105,.052,.06]],.008,{ sides:3, color:0x87855a });
  const lineGeometry=rope.build(), pegGeometry=peg.build(), turfGeometry=clod.build();
  const down=new Vector3(0,-1,0), inverse=new Quaternion();
  const direction=new Vector3(), hanging=new Vector3();
  const lines=[-1,1].flatMap(side => [true,false].map(front => {
    const eave=new Vector3(side*1.78,1.61,front ? 2 : -1.9);
    const anchor=new Vector3(x+side*2.35,0,z+(front ? 2.3 : -2.2));
    const line=new Mesh(lineGeometry,finish), stake=new Mesh(pegGeometry,finish), turf=new Mesh(turfGeometry,finish);
    root.add(line,stake,turf);
    line.position.copy(eave);
    const release=side>0 ? (front ? .16 : .43) : (front ? .65 : .86);
    return { eave, anchor, line, stake, turf, release, side };
  }));

  function update(seconds: number, staticPose=false) {
    inverse.copy(root.quaternion).invert();
    for (const { eave, anchor, line, stake, turf, release, side } of lines) {
      const free=staticPose ? 0 : smooth(release,release+.38,seconds);
      const phase=(seconds-release)*6.7;
      if (staticPose) direction.set(side*.57,-1.61,eave.z>0 ? .3 : -.3);
      else direction.copy(anchor).sub(root.position).applyQuaternion(inverse).sub(eave);
      const anchoredLength=direction.length();
      hanging.set(side*.22+.42*Math.sin(phase),-1.53,-.32+.25*Math.sin(phase*.79)).applyQuaternion(inverse);
      direction.lerp(hanging,free).normalize();
      const length=anchoredLength*(1-free)+1.65*free;
      line.quaternion.setFromUnitVectors(down,direction);
      line.scale.y=length/1.65;
      stake.position.copy(eave).addScaledVector(direction,length);
      stake.rotation.set(.37*free*Math.sin(phase),0,.72*free*Math.cos(phase));
      turf.visible=free>.10;
      turf.position.copy(stake.position);
      turf.quaternion.copy(stake.quaternion);
      turf.scale.setScalar(free);
    }
  }
  update(0,true);
  return update;
}
