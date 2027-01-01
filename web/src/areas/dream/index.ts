import RAPIER from '@dimforge/rapier3d-compat';
import {
  DirectionalLight, InstancedMesh, LinearFilter, Mesh, Object3D, PlaneGeometry, ShaderMaterial, Vector3, WebGLRenderTarget,
} from 'three';
import type { BufferGeometry } from 'three';
import type { Area } from '../../engine/area';
import { loadPictures } from '../../engine/art';
import { moonRadius, nightMoonAt } from '../../nature/moon';
import { DECK, FLAP } from '../../objects/canvasTent';
import campsite from '../campground/things.json';
import base from './art/base.webp?url';
import cap from './art/cap.webp?url';
import gear from './art/dream-canvas.webp?url';
import meadowPlate from './art/meadow-matte.webp?url';
import meadowMask from './art/meadow-mask.webp?url';
import meadowDome from './art/meadow-dome.webp?url';
import furniture from './art/dream-furniture.webp?url';
import grass from './art/meadow-grass.webp?url';
import trees from './art/dream-trees.webp?url';
import lakeSky from './art/lake-sky.webp?url';
import upperClouds from './art/lake-dome.webp?url';
import sand from './art/dune-sand.webp?url';
import pines from './art/dune-pines.webp?url';
import wall from './art/crater-wall.webp?url';
import island from './art/island-relief.webp?url';
import reflection from './art/lake-reflection.webp?url';
import ripples from './art/lake-ripple.webp?url';
import moonPlate from './art/moon-face.webp?url';
import meteor from './art/meteor.webp?url';
import pebbles from './art/pebbles.webp?url';
import ring from './art/ring.webp?url';
import stem from './art/stem.webp?url';
import { beach, beachHeight } from './beach';
import { CUE } from './cues';
import { mammoth } from './elephant';
import { IMPACT, landscape, smooth } from './land';
import { moonFace } from './moon';
import { parade } from './parade';
import { strike } from './strike';
import { dreamTent } from './tent';

const pictures=await loadPictures({
  gear,furniture,cap,ring,stem,base,pebbles,meadowPlate,meadowMask,meadowDome,grass,trees,lakeSky,upperClouds,wall,island,
  ripples,reflection,sand,pines,moonPlate,meteor,
},['meadowMask']);
for (const plate of [pictures.meadowPlate,pictures.lakeSky,pictures.meadowMask]) {
  plate.generateMipmaps=false;
  plate.minFilter=LinearFilter;
  plate.anisotropy=1;
}

/** Seconds into the mammoth's note when the tent falls. The note is held for 7.4 s and rings on into the morning. */
const DROP=5.7;

type Phase = 'opening' | 'turning' | 'closed' | 'reveal' | 'coda' | 'aim' | 'horn' | 'done';

/** Metres that the player can lean or step from where the tent left them. */
const LEAN = .6;

export default function build(area: Area) {
  const { game, sound } = area;
  const { dialogue, player } = game;
  const [[x,z]] = campsite.tent_canvas;
  const origin = new Vector3(x,0,z);
  const state: { phase: Phase; music: number } = { phase: 'opening', music: 0 };
  const revisiting = area.marked('completed');
  area.register('dream_state',state);
  area.recordings('dream');
  area.indoors({ dark: 0x141722, fog: 650, light: .47 });
  const byTheFlap=new Vector3(x,DECK,z+FLAP.z-.62);
  area.start = { at: [byTheFlap.x,DECK,byTheFlap.z], turn: 180 };
  area.onLeave(() => { player.rooted=false; });
  area.block({ box: [420,1,420], at: [x,-3.5,z] });
  player.see(145000);

  const root = area.group([x,0,z]);
  const tent = dreamTent(area,pictures.gear,pictures.furniture,x,z,() => state.phase === 'opening');
  const meadow = landscape(pictures.meadowPlate,pictures.meadowDome,pictures.meadowMask,pictures.grass,pictures.trees);
  const impact = strike(pictures);
  const paradise = beach(pictures.pebbles,pictures.lakeSky,pictures.upperClouds,pictures.wall,pictures.island,
    pictures.ripples,pictures.reflection,pictures.sand,pictures.pines);
  const procession = parade(
    bird => sound.play('dream_hum',bird,1,.40,2.8),
    (bird,effect) => sound.play(effect,bird,effect==='wings' ? .72 : .89,effect==='wings' ? .58 : .94,18),
  );
  const animal = mammoth();
  paradise.root.add(procession.root);
  root.add(meadow.root,impact.root,paradise.root);
  area.scene.add(animal.root);
  const terrainCollider = (geometry: BufferGeometry) => area.physics.addFixed(root,RAPIER.ColliderDesc.trimesh(
    new Float32Array(geometry.getAttribute('position').array),new Uint32Array(geometry.getIndex()!.array),
  ));
  const meadowCollider=terrainCollider(meadow.floor.geometry);
  const beachCollider=terrainCollider(paradise.ground.geometry);
  beachCollider.setEnabled(false);
  let scratchAt=0;

  const face=moonFace(pictures.moonPlate);
  const moon=face.root;
  moon.name='Dream Moon';
  moon.position.set(0,1.62,3.50);
  root.add(moon);
  const NIGHT=.42, DAY=1.55;
  const key = new DirectionalLight(0x8fa8ff,NIGHT);
  key.position.set(-4,7,-6);
  const rim=new DirectionalLight(0xffc386,0);
  rim.position.set(2,5,8);
  area.scene.add(key,rim);

  const veil = new Mesh(new PlaneGeometry(2,2), new ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false,
    uniforms: { amount: { value: 0 }, white: { value: 1 } },
    vertexShader: 'void main() { gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader: 'uniform float amount,white; void main() { gl_FragColor=vec4(vec3(white),amount); }',
  }));
  veil.frustumCulled = false;
  veil.renderOrder = 90;
  area.scene.add(veil);
  // Upload the hidden sets and the first copy of each instanced animal during the tent opening.
  if (!revisiting) {
    const { renderer, camera } = player;
    const target = new WebGLRenderTarget(4,4);
    const previous = renderer.getRenderTarget();
    const xr = renderer.xr.enabled;
    renderer.xr.enabled = false;
    renderer.setRenderTarget(target);
    const offscreen = renderer.compileAsync(area.scene,camera);
    renderer.setRenderTarget(previous);
    renderer.xr.enabled = xr;
    void Promise.all([offscreen,renderer.compileAsync(area.scene,camera)]).then(() => {
      if (game.area!==area || state.phase!=='opening') return;
      const restore: (() => void)[] = [];
      const warm = (object: Object3D) => {
        const { visible, frustumCulled } = object;
        restore.push(() => { object.visible=visible; object.frustumCulled=frustumCulled; });
        object.visible=true;
        object.frustumCulled=false;
        if (object instanceof InstancedMesh) {
          const { count } = object;
          restore.push(() => { object.count=count; });
          object.count=1;
        }
      };
      const shown = renderer.getRenderTarget(), presenting = renderer.xr.enabled;
      try {
        for (const set of [meadow.root,impact.root,paradise.root,animal.root]) set.traverse(warm);
        renderer.xr.enabled=false;
        renderer.setRenderTarget(target);
        renderer.render(area.scene,camera);
      } finally {
        renderer.setRenderTarget(shown);
        renderer.xr.enabled=presenting;
        for (const reset of restore) reset();
      }
    }).catch(() => {}).finally(() => target.dispose());
  }
  meadow.root.visible = impact.root.visible = paradise.root.visible = animal.root.visible = veil.visible = false;

  const song = sound.song('dream_score');
  const drone = area.loop('dream_drone');
  area.onLeave(() => song.stop());
  dialogue.hearFrom('moon',tent.place,1.4);
  const impactSound = area.group([IMPACT.x,IMPACT.y,IMPACT.z],0,root);
  const dropSound = area.group([x,1,z]);
  const feet = new Vector3(), head = new Vector3(), localHead = new Vector3();
  const tracked = new Vector3(), direction = new Vector3(), bearing = new Vector3();
  const moonStart = moon.position.clone(), moonEnd = new Vector3(), moonLook = new Vector3();
  let tugs = 0;

  function followMoon(time: number) {
    // Linear angular travel with a short, symmetric ease at both ends.
    const ease = 4, duration = CUE.animals;
    const edge = Math.min(time,duration-time);
    const ramp = edge < ease ? edge*edge/(2*ease) : edge-ease/2;
    const part = time >= duration ? 1 : (time < duration/2 ? ramp : duration-ease-ramp)/(duration-ease);
    localHead.copy(head).sub(origin);
    nightMoonAt(localHead.x,localHead.z,moonEnd).sub(localHead);
    moonLook.copy(moonStart).sub(localHead);
    const startDistance = moonLook.length(), endDistance = moonEnd.length();
    const yaw = Math.atan2(moonLook.x,moonLook.z);
    const pitch = Math.asin(moonLook.y/startDistance);
    const azimuth = yaw+part*(Math.atan2(moonEnd.x,moonEnd.z)-yaw);
    const elevation = pitch+part*(Math.asin(moonEnd.y/endDistance)-pitch);
    const distance = startDistance*(endDistance/startDistance)**part;
    moon.position.set(Math.sin(azimuth)*Math.cos(elevation),Math.sin(elevation),Math.cos(azimuth)*Math.cos(elevation))
      .multiplyScalar(distance).add(localHead);
    const radius = 1.49*(moonRadius/1.49)**part;
    moon.scale.set(radius/1.46,radius/1.49,radius/1.49*(1-.96*smooth(.8,1,part)));
    moon.lookAt(head);
    face.expression(1);
  }
  let from = 0, lastWarning = 0, rumble = false, thump = false, clock = false;
  let frozen: Vector3 | undefined;
  let dropAt: Vector3 | undefined;

  function enter(phase: Phase) {
    state.phase = phase;
    from = area.time;
  }

  function wake(natural: boolean) {
    if (state.phase === 'done') return;
    enter('done');
    area.mark('completed');
    area.progress.mark('campground.slept');
    if (natural) area.mark('woke');
    const leave = () => game.go('campground',!natural && !!player.restingAt);
    if (game.fading) void area.until(() => !game.fading).then(leave);
    else void leave();
  }
  area.register('skip_dream',() => wake(false));
  if (revisiting) {
    void area.wait(0).then(() => wake(false));
    return;
  }

  const whispers = ['get_up','open_up','look_here'];
  void (async () => {
    await area.wait(1.4);
    let asked = false;
    for (let i=0; state.phase === 'opening'; i++) {
      tent.knock();
      await area.wait(.47);
      if (state.phase !== 'opening') return;
      await area.say(whispers[i%whispers.length]);
      if (state.phase !== 'opening') return;
      if (!asked && !player.restingAt) {
        asked = true;
        await area.say('who');
        if (state.phase !== 'opening') return;
        await area.wait(.42);
        if (state.phase === 'opening') tent.knock();
      }
      await area.wait(1.05);
    }
  })();

  area.onUpdate(() => {
    let elapsed = area.time-from;
    feet.copy(player.feet());
    const height = player.bedEyes(tracked);
    if (height === null) tracked.copy(feet);
    const untracked = height === null && player.renderer.xr.isPresenting;
    if (!untracked && player.restingAt && (height === null || height > .88 ||
      Math.abs(tracked.x-x) > .98 || Math.abs(tracked.z-(z-1.23)) > .32)) player.leaveBed();
    // Room-scale steps bypass the thumbstick's wall sweep. Keep the tracked
    // position inside the canvas. After lift-off only the thumbstick is dead: the head
    // always moves freely, up to a step away, or the world would sway along with it.
    const lean = frozen ? Math.hypot(tracked.x-frozen.x,tracked.z-frozen.z) : 0;
    const keep = Math.min(1,LEAN/Math.max(lean,1e-6));
    const [boundedX,boundedZ] = frozen ? [frozen.x+(tracked.x-frozen.x)*keep,frozen.z+(tracked.z-frozen.z)*keep] : tent.inside(tracked.x,tracked.z);
    if (!untracked && (boundedX !== tracked.x || boundedZ !== tracked.z)) {
      player.rig.position.x += boundedX-tracked.x;
      player.rig.position.z += boundedZ-tracked.z;
    }
    feet.x=boundedX;
    feet.z=boundedZ;
    head.copy(player.head());
    head.x=boundedX;
    head.z=boundedZ;
    if (state.phase === 'opening' && tent.opened()) {
      dialogue.skip();
      enter('turning');
      elapsed = 0;
      void (async () => {
        await area.wait(4);
        if (state.phase !== 'turning') return;
        dialogue.hearFrom('moon',moon,2);
        await area.say('greeting');
        await area.wait(1.5);
        if (state.phase !== 'turning') return;
        sound.play('dream_yell');
        await area.wait(.23);
        if (state.phase !== 'turning') return;
        tent.shut();
        enter('closed');
      })();
    }
    if (state.phase === 'turning') {
      moon.lookAt(head);
      moon.rotateY(Math.PI*(1-smooth(0,4,elapsed)));
      face.expression(smooth(2.80,5.06,elapsed),dialogue.loudness(area.time)*smooth(3.8,4.1,elapsed));
    }
    if (state.phase === 'closed') {
      tent.strain(elapsed);
      if (elapsed >= 3+tugs*1.5 && tugs < 2) {
        tent.peg(tugs++);
      }
      if (elapsed >= 6 && (song.duration || !song.running || elapsed >= 8)) {
        enter('reveal');
        elapsed = 0;
        frozen=feet.clone();
        player.rooted=true;
        player.leaveBed();
        clock = song.set(.84);
        tent.release();
      }
    }
    if (state.phase === 'reveal') {
      const time = state.music = Math.min(CUE.end,clock ? (song.elapsed ?? 0) : elapsed);
      tent.fly(time);
      key.intensity=NIGHT+(DAY-NIGHT)*smooth(1.5,6,time);
      followMoon(time);
      impact.root.visible = meadow.root.visible = time < CUE.beach;
      paradise.root.visible = time >= CUE.beach;
      if (time < CUE.beach) {
        const flash = impact.update(time,localHead.copy(head).sub(origin));
        const shock = smooth(CUE.shock-.2,CUE.shock+.35,time)*(1-smooth(CUE.shock+1,CUE.shock+4,time));
        meadow.brighten(flash);
        meadow.wave(time);
        meadow.blades.time.value = time;
        meadow.trees.value = time;
        meadow.blades.wind.value = .22+1.06*(1-smooth(0,8,time))+2.45*shock;
        if (time >= CUE.shock && !rumble) {
          rumble = true;
          sound.play('dream_impact',impactSound,1,.73,Math.hypot(IMPACT.x,IMPACT.z)+200);
        }
      } else {
        if (!beachCollider.isEnabled()) {
          meadowCollider.setEnabled(false);
          beachCollider.setEnabled(true);
          tent.clearDeck();
        }
        paradise.update(time,0);
        rim.intensity=.78;
        player.camera.getWorldDirection(direction);
        procession.update(time,localHead.copy(head).sub(origin),direction);
      }
      const sinceImpact=time-CUE.impact;
      const impactFlash=sinceImpact>=0 && sinceImpact<.55 ? .75*Math.exp(-8*sinceImpact) : 0;
      veil.material.uniforms.amount.value = impactFlash+smooth(CUE.white,CUE.beach,time)*(1-smooth(CUE.beach,CUE.beach+3,time));
      veil.visible = veil.material.uniforms.amount.value>0;
      if (time >= CUE.end) {
        enter('coda');
        scratchAt=area.time;
        elapsed = 0;
        song.stop(0);
        sound.play('dream_scratch');
        dialogue.shout(area,'behind');
        drone.set(.36);
        player.camera.getWorldDirection(direction).setY(0);
        if (direction.lengthSq() < .001) direction.set(0,0,1);
        animal.root.position.copy(feet).addScaledVector(direction.normalize(),-4.03);
        animal.root.position.y=beachHeight(animal.root.position.x-x,animal.root.position.z-z);
        animal.root.visible = true;
        animal.face(head);
        animal.pitch(head,0);
        lastWarning = area.time;
      }
    }
    if (state.phase === 'coda' || state.phase === 'aim') {
      const age=area.time-scratchAt;
      const dim=smooth(1,2.65,age);
      paradise.update(CUE.end,dim);
      procession.settle(age,dim);
      key.intensity = DAY*(1-.39*dim);
      rim.intensity=.78+.66*dim;
    }
    if (state.phase === 'coda') {
      animal.breathe(area.time);
      if (area.time-lastWarning >= 12) {
        dialogue.shout(area,'behind');
        lastWarning = area.time;
      }
      bearing.copy(animal.root.position).sub(head).setY(0).normalize();
      player.camera.getWorldDirection(direction).setY(0).normalize();
      if (area.time > from+.4 && direction.dot(bearing) >= Math.cos(40*Math.PI/180)) {
        enter('aim');
        elapsed = 0;
      }
    }
    if (state.phase === 'aim') {
      animal.face(head);
      animal.pitch(head,smooth(0,2.28,elapsed));
      animal.breathe(area.time);
      if (elapsed >= 2.70) {
        enter('horn');
        elapsed = 0;
        drone.set(0);
        // The bell is aimed at the listener. Its single sustained note carries across the area change.
        sound.play('dream_horn');
      }
    }
    if (state.phase === 'horn') {
      animal.pitch(head,1);
      animal.breathe(area.time,smooth(0,.14,elapsed));
    }
    if (state.phase === 'horn' && elapsed >= DROP) {
      dropAt ??= feet.clone();
      tent.drop(dropAt.x,dropAt.y,dropAt.z,elapsed-DROP);
      if (elapsed >= DROP+.65 && !thump) {
        thump = true;
        dropSound.position.copy(dropAt).y+=.9;
        sound.play('dream_drop',dropSound,1,.68,3);
      }
      veil.material.uniforms.white.value = 0;
      veil.material.uniforms.amount.value = smooth(DROP+.56,DROP+.69,elapsed);
      veil.visible = true;
      if (elapsed >= DROP+.69) wake(true);
    }
  });
}
