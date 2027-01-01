// Play the dream in the emulated headset. The fixed 72 Hz story clock makes each
// stereo exposure reproducible, and leaves the normal WebXR frame loop running.
import fs from 'node:fs';
import { launch } from './lib.mjs';

const folder=process.argv[2] || 'tests/out/dream-review';
fs.mkdirSync(folder,{ recursive:true });
const { open, check, finish }=await launch(5278);
const page=await open('?area=dream&emulate&culling-pixels',1344,756);
await page.click('#vr');
await page.waitForFunction(() => game.renderer.xr.isPresenting && game.renderer.xr.getSession().__proj);
await page.evaluate(async () => {
  const { AdditiveBlending, AmbientLight, Color, DirectionalLight, Group, PerspectiveCamera, Scene, Vector3, WebGLRenderer }=await import('/node_modules/three/build/three.module.js');
  const { animals, gait, paradeClock, sculpture }=await import('/src/areas/dream/paradeArt.ts');
  const { TITLE_FLIGHT }=await import('/src/areas/dream/parade.ts');
  const { CUE }=await import('/src/areas/dream/cues.ts');
  const { renderer, player, sound }=game;
  let closedAt;
  const area=game.area, timeline=area.find('dream_state');
  const procession=area.scene.getObjectByName('Dream procession');
  await sound.listener.context.suspend();
  const update=game.update.bind(game);
  game.update=()=>{};
  const load=game.load.bind(game);
  let loading;
  game.load=(...args) => loading=load(...args).finally(()=>{ loading=undefined; });
  const draw=renderer.render.bind(renderer);
  const camera=new PerspectiveCamera(2*Math.atan(378/820)*180/Math.PI,16/9,.05,145000);
  let capture, grip, hand, turnAt, codaAt, reveilleAt, time=0, ticks=0;
  let envelope={ draws:0, triangles:0, additive:0, drift:0 };
  const seenEffects=[];
  const finale={};
  let totalEffects=0;
  const textures=new Map();
  player.placeAt(player.feet(),180);
  xrDevice.controllers.left.position.set(-.25,1.0,.15);
  xrDevice.controllers.right.position.set(.25,1.0,.15);
  const start=player.rig.position.clone();

  const texture=value => {
    if (value?.isTexture && value.image?.width && !textures.has(value.id)) {
      const { width, height, src }=value.image;
      textures.set(value.id,{width,height,src,mipmaps:value.generateMipmaps});
    }
  };
  area.scene.traverse(obj => {
    for (const material of [].concat(obj.material || [])) {
      Object.values(material).forEach(texture);
      Object.values(material.uniforms || {}).forEach(entry=>texture(entry.value));
    }
  });

  const frame=async () => {
    time++;
    if (!grip && timeline.phase==='opening' && sound.played.filter(effect=>effect==='dream_knock').length>=2) {
      const flap=area.find('dream_flap_2');
      hand=new Group();
      hand.position.copy(flap.part.getWorldPosition(new Vector3()));
      grip={ handle:flap.grab(hand), frames:0 };
    }
    if (grip && grip.frames++<30) {
      hand.position.x+=.018;
      grip.handle.update(1/72);
    } else if (grip && grip.frames===31) {
      grip.handle.release();
    }
    if (timeline.phase==='coda' && codaAt===undefined) codaAt=time;
    if (time===codaAt+180) xrDevice.quaternion.set(0,1,0,0);
    update(1/72);
    if (timeline.phase==='coda') {
      const age=time-codaAt;
      const sample=Number.isNaN(age) ? 'scratch' : age===70 ? 'held' : age===106 ? 'falling' : age===177 ? 'cleared' : undefined;
      if (sample) {
        const batches=procession.children.filter(obj=>obj.isInstancedMesh && obj.count);
        finale[sample]={ visible:procession.visible,count:batches.reduce((n,obj)=>n+obj.count,0),
          matrices:batches.map(obj=>obj.instanceMatrix.version),height:batches[0]?.position.y,
          pelicans:procession.children.filter(obj=>obj.visible && obj.name.startsWith('Pelican')).map(obj=>obj.position.y) };
      }
    }
    if (timeline.phase==='turning' && turnAt===undefined) turnAt=time;
    if (timeline.phase==='closed' && closedAt===undefined) closedAt=time;
    if (reveilleAt===undefined && game.area.id==='campground' && game.area.marked('reveille')) reveilleAt=time/72;
    if (sound.played.length>totalEffects) {
      for (const effect of sound.played.slice(totalEffects)) seenEffects.push({effect,time:time/72,music:timeline.music});
      totalEffects=sound.played.length;
    }
    await Promise.resolve();
    await Promise.resolve();
    if (game.area===area) {
      let draws=0, triangles=0, additive=0;
      area.scene.traverseVisible(obj => {
        if (!obj.geometry || (!obj.isMesh && !obj.isLine && !obj.isPoints)) return;
        const instanced=obj.isInstancedMesh ? obj.count : 1;
        if (!instanced) return;
        for (const material of [].concat(obj.material || [])) {
          if (material.visible===false) continue;
          const passes=material.transparent && material.side===2 && !material.forceSinglePass ? 2 : 1;
          draws+=passes;
          if (material.blending===AdditiveBlending) additive+=passes;
        }
        if (obj.isMesh) {
          const geometry=obj.geometry;
          triangles+=Math.min(geometry.drawRange.count,geometry.index?.count ?? geometry.attributes.position.count)*instanced/3;
        }
      });
      envelope.draws=Math.max(envelope.draws,draws);
      if (triangles>envelope.triangles) Object.assign(envelope,{ triangles:Math.ceil(triangles), busiest:timeline.music });
      envelope.additive=Math.max(envelope.additive,additive);
      const { x,z }=player.rig.position;
      envelope.drift=Math.max(envelope.drift,Math.hypot(x-start.x,z-start.z));
    }
    await loading;
    if(time%48===0) await new Promise(resolve=>setTimeout(resolve,0));
  };

  function matched(scene, flat) {
    player.camera.getWorldPosition(camera.position);
    camera.up.set(0,1,0);
    if (flat==='tent-closed' || flat==='tent-hanging') {
      const tent=area.scene.getObjectByName('Dream tent');
      const center=tent.getWorldPosition(new Vector3());
      camera.position.set(4.2,1.28,4.45).add(center).y-=tent.position.y;
      camera.lookAt(center.add(new Vector3(0,.95-tent.position.y,0)));
    } else if (/^moon-\d/.test(flat)) {
      const center=area.scene.getObjectByName('Dream Moon').getWorldPosition(new Vector3());
      if (flat==='moon-05') camera.lookAt(center);
      else camera.lookAt(center.lerp(new Vector3(center.x,1.5,center.z),.42));
    } else if (flat.startsWith('crow-')) {
      const bird=area.scene.getObjectByName('Dream crow');
      camera.lookAt(bird.getWorldPosition(new Vector3()).add(new Vector3(0,-.24,0)));
    } else if (flat.startsWith('moon')) {
      const moon=area.scene.getObjectByName('Dream Moon');
      const center=moon.getWorldPosition(new Vector3());
      const offset={moon:[0,0,-3.85],'moon-back':[0,0,3.85],'moon-left':[-3.85,0,0],
        'moon-right':[3.85,0,0],'moon-top':[0,3.85,0],'moon-bottom':[0,-3.85,0]}[flat];
      if (offset[1]) camera.up.set(0,0,offset[1]>0 ? 1 : -1);
      camera.position.set(...offset).add(center);
      camera.lookAt(center);
    } else if (flat.startsWith('mammoth')) {
      const animal=area.scene.getObjectByName('Tuba mammoth');
      if (flat==='mammoth-side') camera.position.set(animal.position.x+8.9,animal.position.y+2.8,animal.position.z+.65);
      if (flat==='mammoth-right') camera.position.set(animal.position.x-8.9,animal.position.y+2.8,animal.position.z+.65);
      if (flat==='mammoth-front') camera.position.set(animal.position.x,animal.position.y+2.8,animal.position.z+8.9);
      if (flat==='mammoth-back') camera.position.set(animal.position.x,animal.position.y+2.8,animal.position.z-8.9);
      if (flat==='mammoth') camera.position.set(animal.position.x+2.75,animal.position.y+1.55,animal.position.z+7.9);
      camera.lookAt(animal.position.x,animal.position.y+2.27,animal.position.z+.34);
    } else if (flat==='canoe-bird') {
      camera.lookAt(procession.children.find(bird=>bird.name==='CanoeBird' && bird.visible).getWorldPosition(new Vector3()));
    } else if (flat.startsWith('rider-')) {
      const canoe=area.scene.getObjectByName(flat==='rider-bev' ? 'Bev canoe' : 'Theo canoe');
      camera.lookAt(canoe.localToWorld(new Vector3(0,.37,0)));
    } else if (flat.startsWith('canoe-')) {
      const canoe=area.scene.getObjectByName(flat==='canoe-bev' ? 'Bev canoe' : 'Theo canoe');
      const center=canoe.getWorldPosition(new Vector3());
      camera.position.copy(canoe.localToWorld(new Vector3(3.05,1.7,3.55)));
      camera.lookAt(center.add(new Vector3(0,.42,0)));
    } else if (flat==='knock') {
      camera.position.z-=.45;
      camera.lookAt(camera.position.x,1.56,camera.position.z+3.5);
    } else if (flat.endsWith('-up')) {
      camera.up.set(0,0,1);
      camera.lookAt(camera.position.x,camera.position.y+1,camera.position.z);
    } else if (flat.endsWith('-back')) {
      camera.lookAt(camera.position.x,camera.position.y-.055,camera.position.z-1);
    } else if (flat.startsWith('finale')) {
      camera.lookAt(camera.position.x,camera.position.y+.19,camera.position.z+1);
    } else {
      const lake=flat==='lake'||flat.startsWith('parade')||flat.startsWith('ending');
      camera.lookAt(camera.position.x,camera.position.y+((lake?412:445)-378)/820,camera.position.z+1);
    }
    const hidden=[player.rig];
    if (flat.startsWith('moon')) hidden.push(area.scene.getObjectByName('Dream tent'));
    if (flat.startsWith('tent-')) hidden.push(area.scene.getObjectByName('Dream Moon'));
    const was=hidden.map(obj=>obj.visible), target=renderer.getRenderTarget();
    renderer.xr.enabled=false;
    renderer.setRenderTarget(null);
    hidden.forEach(obj=>obj.visible=false);
    try {
      draw(scene,camera);
      return renderer.domElement.toDataURL('image/jpeg',.95);
    } finally {
      renderer.xr.enabled=true;
      renderer.setRenderTarget(target);
      hidden.forEach((obj,i)=>obj.visible=was[i]);
    }
  }

  renderer.render=(scene,cam) => {
    if (!capture) {
      if (++ticks%36===0) draw(scene,cam);
      return;
    }
    const {flat,resolve,reject}=capture;
    capture=undefined;
    try {
      draw(scene,cam);
      const stereo=renderer.xr.getSession().__proj.picture();
      const render={ ...renderer.info.render };
      const photo=flat ? matched(scene,flat) : undefined;
      resolve({ stereo, photo, render, scene:game.area.id, phase:timeline.phase, music:timeline.music, time:time/72 });
    } catch (error) { reject(error); }
  };

  const marks=new Map([
    ['knock',()=>time>=117],
    ...['moon','moon-back','moon-left','moon-right','moon-top','moon-bottom'].map(name=>[name,()=>time>=turnAt+299]),
    ['tent-closed',()=>time>=closedAt+72],
    ['tent-hanging',()=>timeline.music>=.95],
    ...[5,20,40,60].map(beat=>['moon-'+String(beat).padStart(2,'0'),()=>timeline.music>=beat]),
    ['meadow',()=>timeline.music>=CUE.meadow],
    ['meadow-up',()=>timeline.music>=CUE.meadow],
    ['meadow-back',()=>timeline.music>=CUE.meadow],
    ['meteor-26',()=>timeline.music>=26],
    ['impact-33',()=>timeline.music>=33],
    ['shock-38',()=>timeline.music>=38.65],
    ['impact-45',()=>timeline.music>=45],
    ['lake',()=>timeline.music>=58],
    ['lake-up',()=>timeline.music>=58],
    ['lake-back',()=>timeline.music>=58],
    ['canoe-bird',()=>timeline.music>=77.85],
    ['parade-62',()=>timeline.music>=62.5],
    ['parade-66',()=>timeline.music>=66],
    ['parade-70',()=>timeline.music>=70],
    ['parade-75',()=>timeline.music>=75],
    ['ending-animals',()=>timeline.music>=TITLE_FLIGHT.flight-.4],
    ['ending-distance',()=>timeline.music>=TITLE_FLIGHT.flight+8],
    ['ending-drift',()=>timeline.music>=145],
    ['ending-close',()=>timeline.music>=TITLE_FLIGHT.readable-2],
    ['ending-held',()=>timeline.music>=TITLE_FLIGHT.readable+5],
    ...['canoe-bev','canoe-theo','rider-bev','rider-theo'].map(name=>[name,()=>timeline.music>=TITLE_FLIGHT.readable]),
    ['parade-85',()=>timeline.music>=85],
    ['parade-90',()=>timeline.music>=90],
    ['parade-100',()=>timeline.music>=100],
    ['crow-108',()=>timeline.music>=108],
    ['crow-111',()=>timeline.music>=111],
    ['crow-114',()=>timeline.music>=114],
    ['finale-live',()=>timeline.music>=122],
    ['finale-scratch',()=>timeline.phase==='coda'],
    ['finale-held',()=>time>=codaAt+70],
    ['finale-fall',()=>time>=codaAt+106],
    ['finale-clear',()=>time>=codaAt+177],
    ...['mammoth-side','mammoth-right','mammoth-front','mammoth-back'].map(name=>[name,()=>time>=codaAt+180]),
    ['mammoth',()=>time>=codaAt+262],
  ]);
  const queue=[];
  window.dreamReview={
    async next() {
      while (!queue.length) {
        await frame();
        for (const [flat,ready] of marks) if (ready()) {
          queue.push({ name:flat,flat });
          marks.delete(flat);
        }
        if (time%432===0) queue.push({ name:`frame-${String(time/72).padStart(3,'0')}` });
        if (time>17500) throw new Error(`Dream stuck at ${timeline.phase} / ${timeline.music} / ${time/72}`);
      }
      const { name,flat }=queue.shift();
      const picture=await new Promise((resolve,reject)=>capture={flat,resolve,reject});
      return {name,...picture};
    },
    portraits() {
      const scene=new Scene();
      scene.background=new Color(0x60534d);
      const key=new DirectionalLight(0xffe1bc,2.3);
      key.position.set(-3,5,5);
      const rim=new DirectionalLight(0xffcb85,2.5);
      rim.position.set(1,3,-5);
      scene.add(key,rim,new AmbientLight(0xffe9d9,.73));
      const names=[...animals,'Pelican','CanoeBird'];
      const studio=new WebGLRenderer({ antialias:true, preserveDrawingBuffer:true });
      studio.setSize(900,506);
      try {
        return names.map((name,i)=>{
          const clock=paradeClock();
          clock.time.value=1.368;
          const figure=sculpture(name,clock,i<animals.length ? gait(name) : 'wing');
          figure.geometry.computeBoundingBox();
          const box=figure.geometry.boundingBox;
          const center=box.getCenter(new Vector3());
          const scale=box.getSize(new Vector3()).length();
          scene.add(figure);
          if (name==='CanoeBird') camera.position.set(scale*.68,scale*.37,scale*.39).add(center);
          else camera.position.set(scale*.90,scale*(i<animals.length ? .17 : .25),scale*.78).add(center);
          camera.lookAt(center);
          studio.render(scene,camera);
          const jpg=studio.domElement.toDataURL('image/jpeg',.96);
          scene.remove(figure);
          figure.material.dispose();
          return [name,jpg];
        });
      } finally {
        studio.dispose();
      }
    },
    state:()=>({scoreEnd:CUE.end, errors:window.questErrors,rate:window.questRequestedRate,envelope,textures:[...textures.values()],seenEffects,codaAt:codaAt/72,reveilleAt,finale }),
  };
});

const counts=[];
while (true) {
  const { name,stereo,photo,...record }=await page.evaluate(()=>dreamReview.next());
  const write=(file,data)=>fs.writeFileSync(`${folder}/${file}`,Buffer.from(data.split(',')[1],'base64'));
  write(`${name}.png`,stereo);
  if (photo) write(`${name}.jpg`,photo);
  counts.push({name,...record});
  if (record.scene==='campground' && name.startsWith('frame-') && await page.evaluate(()=>dreamReview.state().reveilleAt!==undefined)) break;
}
for (const [name,photo] of await page.evaluate(()=>dreamReview.portraits())) {
  fs.writeFileSync(`${folder}/${name}.jpg`,Buffer.from(photo.split(',')[1],'base64'));
}
const state=await page.evaluate(()=>dreamReview.state());
const dream=counts.filter(c=>c.scene==='dream');
const peak={draws:Math.max(...dream.map(c=>c.render.calls)), triangles:Math.max(...dream.map(c=>c.render.triangles))};
fs.writeFileSync(`${folder}/frames.json`,JSON.stringify({peak,state,counts},null,2)+'\n');
check('emulated Quest reaches campground',counts.at(-1).scene==='campground');
check('dream stereo frame budgets',peak.draws<=200&&peak.triangles<=180000,JSON.stringify(peak));
check('all dream simulation steps within stereo budgets',state.envelope.draws*2<=200&&state.envelope.triangles*2<=180000&&state.envelope.additive<=2,JSON.stringify(state.envelope));
const cue=name=>state.seenEffects.find(entry=>entry.effect===name);
check('delayed strike and record scratch meet score marks',Math.abs(cue('dream_impact')?.music-39.31)<1/72&&cue('dream_scratch')?.music===state.scoreEnd);
const {scratch,held,falling,cleared}=state.finale;
check('the full procession and flock freeze for one second at the scratch',scratch?.count===80&&scratch.pelicans.length===5&&
  JSON.stringify(scratch)===JSON.stringify(held),JSON.stringify(state.finale));
check('the frozen figures descend and clear the sky',falling?.visible&&falling.height<0&&
  falling.pelicans.every((y,i)=>y<held.pelicans[i])&&cleared?.visible===false);
check('the horn waits for the headset turn without forced walking',cue('dream_horn')?.time>=state.codaAt+5&&state.envelope.drift<.02);
check('the morning bugle follows the tent drop',state.reveilleAt>cue('dream_drop')?.time);
check('WebXR framebuffer and target rate',!state.errors?.length && state.rate===72,JSON.stringify({rate:state.rate,errors:state.errors??[]}));
await finish();
