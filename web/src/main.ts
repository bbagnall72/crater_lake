import { WebGLRenderer } from 'three';
import { loadPhysics } from './physics';
import { Player } from './player';
import { TestRoom } from './testRoom';
import { VrStart } from './vrStart';

const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const start = element('start');
const vrButton = element<HTMLButtonElement>('vr');
const flatButton = element<HTMLButtonElement>('flat');
const note = element('note');
const log = element('log');

function say(message: string, details = '') {
  note.textContent = message;
  log.textContent = details;
  log.style.display = details ? 'block' : 'none';
}

/** The simulated headset is for automated tests only and is left out of the published page. */
async function installFakeHeadset() {
  const { XRDevice, metaQuest3 } = await import('iwer');
  const device = new XRDevice(metaQuest3);
  device.installRuntime({ forceInstall: true });
  (window as any).xrDevice = device;
  const quirks = '../tests/quest.js';
  (await import(/* @vite-ignore */ quirks)).likeQuest();
}

async function boot() {
  element('build').textContent = `Build: ${__BUILD__}`;
  if (import.meta.env.DEV && new URLSearchParams(location.search).has('emulate')) await installFakeHeadset();

  const renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.xr.enabled = true;
  renderer.xr.setReferenceSpaceType('local-floor');
  renderer.xr.setFoveation(0.6);
  document.body.prepend(renderer.domElement);

  await loadPhysics();
  const room = new TestRoom();
  const player = new Player(renderer, room);
  const resize = () => {
    if (renderer.xr.isPresenting) return;
    renderer.setSize(innerWidth, innerHeight);
    player.camera.fov = 70; // the headset leaves its own values behind
    player.camera.aspect = innerWidth / innerHeight;
    player.camera.updateProjectionMatrix();
  };
  addEventListener('resize', resize);
  resize();

  const updateSign = (rate: string) => room.setSign([
    'Crater Lake test room', 'Left stick: walk', 'Right stick: turn', 'Grip or trigger: pick up, let go to throw',
    'A or X: put everything back', 'B or Y: drop ten boxes', 'Meta button: leave VR', rate, __BUILD__,
  ]);
  updateSign('');

  const stopFlat = () => {
    player.flat = false;
    start.style.display = 'flex';
  };
  const vr = new VrStart(renderer, {
    begun: () => {
      player.resetView();
      start.style.display = 'none';
    },
    ended: (problem, details) => {
      player.resetView();
      resize();
      stopFlat();
      vrButton.textContent = problem ? 'Try VR again (simple mode)' : 'Enter VR';
      if (problem) say(`${problem} Press the button to try again in simple mode. If that fails too, please send a photo of this page.`, details);
      else say(details ? `Last VR visit: ${details}.` : '');
    },
  });

  let last = 0;
  let frames = 0;
  let elapsed = 0;
  renderer.setAnimationLoop((time) => {
    const seconds = (time - last) / 1000;
    last = time;
    const dt = Math.min(0.05, Math.max(0.001, seconds));
    const work = () => {
      player.update(dt);
      room.update(dt);
      renderer.render(room.scene, player.camera);
    };
    if (!renderer.xr.isPresenting) {
      if (!vr.starting) work();
      return;
    }
    vr.frame(work, dt);
    frames++;
    elapsed += seconds;
    if (elapsed >= 2) {
      updateSign(`${Math.round(frames / elapsed)} frames a second, ${room.physics.props.length} loose objects`);
      frames = elapsed = 0;
    }
  });

  const unfinished = VrStart.takeUnfinished();
  if (unfinished) {
    vr.simple = true;
    say('The last VR try did not finish, so the next one uses simple mode.', unfinished);
  }
  const supported = (await navigator.xr?.isSessionSupported('immersive-vr').catch(() => false)) ?? false;
  vrButton.disabled = !supported;
  vrButton.textContent = !supported ? 'VR needs a headset' : vr.simple ? 'Enter VR (simple mode)' : 'Enter VR';
  if (!supported) say('To enter VR, open this page in the browser on your Quest.');
  vrButton.onclick = () => {
    vrButton.textContent = 'Starting VR…';
    void vr.enter();
  };
  flatButton.disabled = false;
  flatButton.onclick = () => {
    player.flat = true;
    start.style.display = 'none';
  };
  addEventListener('keydown', (e) => { if (e.code === 'Escape' && player.flat) stopFlat(); });
  if (import.meta.env.DEV) Object.assign(window, { game: { renderer, room, player } });
}

boot().catch((e) => {
  say(`The page could not start: ${e.message}`);
  console.error(e);
});
