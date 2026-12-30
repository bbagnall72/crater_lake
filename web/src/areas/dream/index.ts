import {
  DirectionalLight, InstancedMesh, Mesh, Object3D, PlaneGeometry, ShaderMaterial, Vector3, WebGLRenderTarget,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Area } from '../../engine/area';
import { loadPictures } from '../../engine/art';
import { DECK } from '../../objects/canvasTent';
import gear from '../campground/art/gear.webp?url';
import campsite from '../campground/things.json';
import base from './art/base.webp?url';
import cap from './art/cap.webp?url';
import clouds from './art/clouds.webp?url';
import moonURL from './art/moon.glb?url';
import pebbles from './art/pebbles.webp?url';
import ring from './art/ring.webp?url';
import stem from './art/stem.webp?url';
import { beach } from './beach';
import { mammoth } from './elephant';
import { IMPACT, landscape, smooth } from './land';
import { parade } from './parade';
import { strike } from './strike';
import { dreamTent } from './tent';

const [pictures, model] = await Promise.all([
  loadPictures({ gear, cap, ring, stem, base, pebbles, clouds }),
  new GLTFLoader().loadAsync(moonURL),
]);

type Phase = 'opening' | 'turning' | 'reveal' | 'coda' | 'aim' | 'horn' | 'done';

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
  area.start = { at: [x,DECK,z+.35], turn: 180 };
  area.block({ box: [200,1,200], at: [x,DECK-.5,z] });
  player.see(145000);

  const root = area.group([x,0,z]);
  const tent = dreamTent(area,pictures.gear,x,z);
  const meadow = landscape(false);
  const impact = strike(pictures);
  const paradise = beach(pictures.pebbles,pictures.clouds);
  const procession = parade(bird => sound.play('dream_hum',bird,1,.40,2.8));
  const animal = mammoth();
  paradise.root.add(procession.root);
  root.add(meadow.root,impact.root,paradise.root);
  area.scene.add(animal.root);

  const moon = model.scene.clone(true);
  moon.position.set(0,1.62,3.50);
  root.add(moon);
  const jaw = moon.getObjectByName('Jaw');
  const eyes = ['EyeLeft','EyeRight'].map(name => moon.getObjectByName(name));
  const key = new DirectionalLight(0xbecbff,1.55);
  key.position.set(-4,7,-6);
  area.scene.add(key);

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
  let from = 0, lastWarning = 0, rumble = false, thump = false, clock = false;
  let heardTheKnock = false;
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

  function standing() {
    const height = player.bedEyes(tracked);
    return height === null || height > .88 || Math.abs(tracked.z-(z-1.23)) > .43;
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
      if (!asked && standing()) {
        asked = true;
        await area.say('who');
        if (state.phase !== 'opening') return;
        await area.wait(.42);
        tent.knock();
        heardTheKnock = true;
      }
      await area.wait(1.05);
    }
  })();

  area.onUpdate(() => {
    let elapsed = area.time-from;
    head.copy(player.head());
    feet.copy(player.feet());
    if (state.phase === 'opening' && player.restingAt && standing()) player.leaveBed();
    if (state.phase === 'opening' && heardTheKnock && tent.opened()) {
      dialogue.skip();
      enter('turning');
      elapsed = 0;
      void (async () => {
        await area.wait(4);
        if (state.phase !== 'turning') return;
        dialogue.hearFrom('moon',moon,2);
        await area.say('greeting');
        sound.play('dream_yell');
        await area.wait(.23);
        tent.shut();
        await area.wait(.36);
        if (state.phase !== 'turning') return;
        enter('reveal');
        meadow.root.visible = impact.root.visible = true;
        clock = song.set(.84);
        sound.play('dream_lift',tent.place,1,.85,3);
      })();
    }
    if (state.phase === 'turning') {
      moon.rotation.y = Math.PI*smooth(0,4,elapsed);
      for (const eye of eyes) eye?.lookAt(head);
      if (jaw) jaw.rotation.x = -.27*dialogue.loudness(area.time) * smooth(3.8,4.1,elapsed);
    }
    if (state.phase === 'reveal') {
      if (!clock && elapsed < .55) clock = song.set(.84);
      const time = state.music = clock ? (song.elapsed ?? 0) : elapsed;
      tent.fly(time);
      const rise = smooth(3,7.2,time), away = smooth(6.5,14,time);
      moon.position.set(-380*away,1.62+185*rise+230*away,3.5+133*rise+525*away);
      moon.scale.setScalar(1+1.48*away);
      moon.visible = time < 23;
      if (jaw) jaw.rotation.x = 0;
      impact.root.visible = meadow.root.visible = time < 23;
      paradise.root.visible = time >= 23;
      if (time < 23) {
        const flash = impact.update(time,localHead.copy(head).sub(origin));
        const shock = smooth(15.8,17.1,time)*(1-smooth(17.5,20.5,time));
        meadow.brighten(flash,0);
        meadow.blades.time.value = time;
        meadow.trees.value = time;
        meadow.blades.wind.value = .22+1.06*(1-smooth(0,2.7,time))+2.45*shock;
        if (time >= 17 && !rumble) {
          rumble = true;
          sound.play('dream_impact',impactSound,1,.97,8200);
        }
      } else {
        paradise.update(time,0);
        player.camera.getWorldDirection(direction);
        procession.update(time,localHead.copy(head).sub(origin),direction);
      }
      veil.material.uniforms.amount.value = smooth(20,22.95,time)*(1-smooth(23,24,time));
      veil.visible = time >= 20 && time < 24;
      if (time >= 60) {
        state.music = 60;
        enter('coda');
        elapsed = 0;
        song.stop(0);
        sound.play('dream_scratch');
        dialogue.shout(area,'behind');
        drone.set(.5);
        player.camera.getWorldDirection(direction).setY(0);
        if (direction.lengthSq() < .001) direction.set(0,0,1);
        animal.root.position.copy(feet).addScaledVector(direction.normalize(),-4.03);
        animal.root.visible = true;
        animal.face(head);
        animal.pitch(head,0);
        lastWarning = area.time;
      }
    }
    if (state.phase === 'coda') {
      const dim = smooth(0,1.65,elapsed);
      paradise.update(60,dim);
      procession.update(60,localHead.copy(head).sub(origin),direction,dim);
      animal.breathe(area.time);
      key.intensity = 1.55*(1-.57*dim);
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
      paradise.update(60,1);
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
    if (state.phase === 'horn' && elapsed >= 3.99) {
      dropAt ??= feet.clone();
      tent.drop(dropAt.x,dropAt.y,dropAt.z,elapsed-3.99);
      if (elapsed >= 4.64 && !thump) {
        thump = true;
        dropSound.position.copy(dropAt).y+=.9;
        sound.play('dream_drop',dropSound,1,1,3);
      }
      veil.material.uniforms.white.value = 0;
      veil.material.uniforms.amount.value = smooth(4.55,4.68,elapsed);
      veil.visible = true;
      if (elapsed >= 4.68) wake(true);
    }
  });
}
