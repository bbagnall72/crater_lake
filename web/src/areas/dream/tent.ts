import { DoubleSide, Mesh, MeshBasicMaterial, type Texture } from 'three';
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

export function dreamTent(area: Area, gear: Texture, furniturePhoto: Texture, x: number, z: number) {
  const root = area.group([x, 0, z]);
  root.name = 'Dream tent';
  const mover = area.mover(root);
  const paint = new MeshBasicMaterial({ map: gear, side: DoubleSide, vertexColors: true, color: 0xb1a9bb, alphaTest: .4, fog: false });
  const model = canvas();
  root.add(new Mesh(model.looks.gear!.build(),paint));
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
  const shadow={ value:0 }, cloth={ value:0 }, darkness={ value:1 };
  const moonShadow=(material: MeshBasicMaterial) => {
    material.onBeforeCompile=shader => {
      Object.assign(shader.uniforms,{ moonShadow:shadow, cloth, darkness });
      shader.vertexShader='varying vec3 canvasPoint; uniform float cloth;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        canvasPoint=position;
        transformed.z+=cloth*sin(clamp(position.y/1.9,0.,1.)*3.14159)*sin(position.x*2.4+.8);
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
      const lift=.16*smooth(.06,.48,seconds);
      const travel=Math.max(0,(seconds-1.48)/6.52);
      const distance=travel**3;
      const shiver=.027*Math.sin(seconds*39)*(1-smooth(.07,.52,seconds));
      cloth.value=shiver;
      darkness.value=.27+.73*smooth(.48,2.4,seconds);
      root.position.set(x-325*distance,lift+410*distance,z+575*distance);
      root.rotation.set(.73*travel**2,.82*travel**2,shiver-.32*travel**2);
      root.visible=seconds<8;
    },
    drop(x: number,y: number,z: number,seconds: number) {
      root.visible=true;
      root.rotation.set(0,0,0);
      root.position.set(x,y-DECK+34*(1-smooth(0,.65,seconds)),z);
    },
  };
}
