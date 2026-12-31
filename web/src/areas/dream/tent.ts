import { DoubleSide, Mesh, MeshBasicMaterial, Vector3, type Texture } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Area } from '../../engine/area';
import { Builder } from '../../engine/build';
import { bedCover, table, tabletop } from '../../objects/canvasFurniture';
import { canvas, DECK, FLAP, POLE_END, tentDoor } from '../../objects/canvasTent';
import { cot } from '../../objects/cot';
import { litPaint } from '../../engine/paint';
import { plain } from '../../objects/furniturePaint';
import { lantern } from '../../objects/lantern';
import { smooth } from './land';
import { tentRigging } from './tentRigging';

export function dreamTent(area: Area, gear: Texture, furniturePhoto: Texture, x: number, z: number) {
  const root = area.group([x, 0, z]);
  root.name = 'Dream tent';
  const mover = area.mover(root);
  const pinned=new Vector3(-1.96,0,-2.17), offset=new Vector3();
  const paint = new MeshBasicMaterial({ map: gear, side: DoubleSide, vertexColors: true, color: 0xb1a9bb, alphaTest: .4, fog: false });
  const model = canvas();
  const shell=model.looks.gear!;
  const rigging=tentRigging(root,shell,x,z);
  root.add(new Mesh(shell.build(),paint));
  for (const block of model.blocks) if (!block.shade) area.block({ ...block, parent: root });
  const furnitureFinish=litPaint(furniturePhoto,.8);
  const { lamp } = lantern();
  lamp.traverse(obj => {
    if (obj instanceof Mesh && obj.material.map) obj.material=furnitureFinish;
  });
  lamp.position.set(...POLE_END).y -= .29;
  root.add(lamp);
  const cotMesh = cot();
  cotMesh.material=furnitureFinish.clone();
  cotMesh.material.onBeforeCompile=furnitureFinish.onBeforeCompile;
  cotMesh.material.side=DoubleSide;
  cotMesh.position.set(0, DECK, -1.23);
  root.add(cotMesh);
  area.block({ parent: root, box: [1.95,.414,.62], at: [0,DECK+.207,-1.23] });
  area.block({ parent: root, box: [.61,.52,.43], at: [.63,DECK+.26,-.56] });
  const cover = new Mesh(bedCover().looks.gear!.build(),paint);
  cover.position.set(.90,DECK+.418,-1.23);
  root.add(cover);
  const furniture = new Builder(plain);
  table(furniture,.63,-.56);
  tabletop(furniture,.63,-.56,0);
  furniture.add(new RoundedBoxGeometry(.29,.11,.54,2,.052),{ at: [-.74,.475,-1.23], color: 0xd8ceb4 });
  const things = new Mesh(furniture.build(),new MeshBasicMaterial({ vertexColors: true, color: 0xa7a0ae, fog: false }));
  things.position.y = DECK;
  root.add(things);

  const { door, move } = tentDoor();
  const shadow={ value:0 }, cloth={ value:0 }, clothTime={ value:0 }, darkness={ value:1 };
  const moonShadow=(material: MeshBasicMaterial) => {
    material.onBeforeCompile=shader => {
      Object.assign(shader.uniforms,{ moonShadow:shadow, cloth, clothTime, darkness });
      shader.vertexShader='varying vec3 canvasPoint; uniform float cloth, clothTime;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        canvasPoint=position;
        float wallFlex=sin(clamp((position.y-.19)/1.62,0.,1.)*3.14159);
        transformed.z+=cloth*wallFlex*sin(position.x*2.4+clothTime*8.);
        transformed.x+=cloth*wallFlex*.72*sin(position.z*3.1-clothTime*9.);
        transformed.y+=cloth*.68*smoothstep(1.49,1.66,abs(position.x))
          *smoothstep(1.47,1.74,position.y)*sin(position.z*6.4+clothTime*11.);
      `);
      shader.fragmentShader='varying vec3 canvasPoint; uniform float moonShadow, darkness;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec2 moon=(canvasPoint.xy-vec2(-.10,1.40))/vec2(.72,.75);
        float radius=length(moon);
        float wall=1.-smoothstep(.06,.12,abs(canvasPoint.z-${FLAP.z.toFixed(3)}));
        float silhouette=1.-smoothstep(.81,1.01,radius);
        diffuseColor.rgb*=1.+wall*moonShadow*(.28-.88*silhouette);
        diffuseColor.rgb+=vec3(.051,.068,.092)*wall*moonShadow*exp(-pow(abs(radius-1.06)*7.,2.));
        diffuseColor.rgb*=darkness;
      `);
    };
    return material;
  };
  moonShadow(paint);
  root.add(new Mesh(door,paint));
  const { z: track, foot, top, half } = FLAP;
  const place = area.group([-.20,1.45,track+.11],0,root);
  const halves = ([-1,1] as const).map((side,i) => {
    const flap = area.slider({
      name: `dream_flap_${i+1}`, parent: root, at: [side*.02,(top+foot)/2,track+.065],
      slide: [side*(half-.12),0,0], ghost: 'always', sounds: { start: 'pillow', open: 'pillow', close: 'pillow' },
    });
    area.block({ parent: flap.part, box: [.10,top-foot,.05], at: [0,0,0] });
    return flap;
  });
  const edges = [0,0];
  const pegs = [-1,1].map(side => area.group([side*1.65,.1,track+.24],0,root));
  let hit = -99, shutAt = -1, dentBefore = 0;
  area.onUpdate(dt => {
    if (!root.visible) return;
    const elapsed=area.time-hit;
    const dent=elapsed<.35 ? .067*Math.sin(elapsed*50)*Math.exp(-elapsed*14) : 0;
    for (const [i,flap] of halves.entries()) {
      if (shutAt >= 0 && area.time-shutAt < .24) flap.moveTo(0);
      const from = edges[i];
      edges[i] += (flap.value-edges[i])*Math.min(1,dt*(shutAt<0 ? 14 : 25));
      if (Math.abs(edges[i]-flap.value)<.002) edges[i] = flap.value;
      if (from!==edges[i] || dent!==dentBefore) move(i as 0|1,edges[i],i===0 ? dent : dent*.43);
    }
    shadow.value=(1-smooth(.50,2.9,elapsed))*(1-Math.max(...edges));
    dentBefore = dent;
  });
  return {
    root, place,
    opened: () => edges.some(value => value>.72),
    knock() { hit=area.time; area.sound.play('dream_knock',place,1,.84,1.15); },
    shut() { shutAt=area.time; area.sound.play('dream_slam',place); },
    strain(seconds: number) {
      darkness.value=1-.73*smooth(0,.55,seconds);
      const tug=(at: number) => smooth(at,at+.13,seconds)*(1-smooth(at+.13,at+.49,seconds));
      clothTime.value=seconds;
      cloth.value=.012*Math.sin(seconds*2)+.068*tug(3)-.056*tug(4.5);
    },
    peg(index: number) { area.sound.play('creak',pegs[index],1+index*.13,.43,2.5); },
    release() {
      area.physics.setGhost(mover,true);
      area.sound.play('hit_wood',pegs[0],1.32,.58,3);
      area.sound.play('dream_lift',place,1,.60,3);
    },
    fly(seconds: number) {
      if (!root.visible) return;
      const tip=smooth(.02,1.15,seconds);
      const lift=1.15*smooth(.71,2.38,seconds);
      const swing=Math.sin(seconds*5.2)*smooth(.21,.72,seconds)*(1-smooth(2.1,4.5,seconds));
      const travel=Math.max(0,(seconds-1.48)/6.52);
      const distance=travel**3;
      const shiver=.027*Math.sin(seconds*39)*(1-smooth(.07,.52,seconds));
      clothTime.value=seconds;
      cloth.value=shiver+.12*smooth(.08,.68,seconds)*(1-.56*smooth(2.18,4.7,seconds));
      darkness.value=.27+.73*smooth(.12,1.72,seconds);
      root.rotation.set(-.32*tip+.07*swing+.73*travel**2-.44*smooth(1.23,2.48,seconds),.13*tip+.82*travel**2,.43*tip+.12*swing-.32*travel**2);
      offset.copy(pinned).applyEuler(root.rotation).negate().add(pinned);
      root.position.set(x+offset.x-1.85*smooth(.72,2.67,seconds)-325*distance,offset.y+lift+410*distance,z+offset.z+1.8*smooth(.32,1.36,seconds)+2.4*smooth(.75,2.70,seconds)+575*distance);
      rigging(seconds);
      root.visible=seconds<8;
    },
    drop(x: number,y: number,z: number,seconds: number) {
      root.visible=true;
      root.rotation.set(0,0,0);
      root.position.set(x,y-DECK+34*(1-smooth(0,.65,seconds)),z);
      rigging(0,true);
    },
  };
}
