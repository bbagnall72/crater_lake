import { WebGLRenderer } from 'three';
import { Game, isBuilt, startPlaces } from './engine/game';
import { loadPhysics } from './engine/physics';
import { restWhatIsStill, skipDarkLamps } from './engine/stillness';
import { recordingPanel } from './recorder/panel';
import { VrStart } from './engine/vrStart';
import { INTERLUDES, STORY, type AreaId } from './story';

const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const start = element('start');
const vrButton = element<HTMLButtonElement>('vr');
const flatButton = element<HTMLButtonElement>('flat');
const areaList = element<HTMLSelectElement>('area');
const hint = element('hint');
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

/** Lets the player start anywhere. The first line goes on where they left off. */
function fillAreaList(game: Game) {
  const add = (value: string, text: string, disabled = false) => {
    const option = new Option(text, value);
    option.disabled = disabled;
    areaList.add(option);
  };
  add('', 'Go on where I left off');
  for (const { id, number, title } of STORY) add(id, `${number}. ${title}${isBuilt(id) ? '' : ' (not built yet)'}`, !isBuilt(id));
  for (const { id, after, title } of INTERLUDES) {
    const before = [...areaList.options].findIndex((option) => option.value === after);
    areaList.add(new Option(`     ${title}`, id), before + 1);
  }
  for (const { id } of STORY) {
    const before = [...areaList.options].findIndex((option) => option.value === id);
    for (const [i, [place, title]] of startPlaces(id).entries()) {
      areaList.add(new Option('     ' + title, id + ':' + place), before + 1 + i);
    }
  }
  add('test-room', 'Physics test room');
  areaList.onchange = () => {
    const [id, from] = areaList.value.split(':');
    if (id) void game.jump(id as AreaId, from);
  };
}

async function boot() {
  restWhatIsStill();
  skipDarkLamps();
  element('build').textContent = `Build: ${__BUILD__}`;
  const query = new URLSearchParams(location.search);
  if (import.meta.env.DEV && query.has('emulate')) await installFakeHeadset();

  const renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.xr.enabled = true;
  renderer.xr.setReferenceSpaceType('local-floor');
  document.body.prepend(renderer.domElement);

  await loadPhysics();
  const game = new Game(renderer);
  const { player } = game;
  game.hint = (text) => { hint.textContent = text; };
  addEventListener('pointermove', (e) => { hint.style.transform = `translate(${e.clientX + 16}px, ${e.clientY + 16}px)`; });

  const wanted = query.get('area') as AreaId | null;
  if (wanted && isBuilt(wanted)) {
    game.progress.assume(wanted);
    await game.load(wanted, false, false, query.get('from') ?? undefined);
  } else {
    await game.load(isBuilt(game.progress.area) ? game.progress.area : 'test-room');
  }
  fillAreaList(game);
  const recording = recordingPanel(game, query.has('record'));
  game.toggleRecording = recording.toggle;

  const resize = () => {
    if (renderer.xr.isPresenting) return;
    renderer.setSize(innerWidth, innerHeight);
    player.camera.fov = 70; // the headset leaves its own values behind
    player.camera.aspect = innerWidth / innerHeight;
    player.camera.updateProjectionMatrix();
  };
  addEventListener('resize', resize);
  resize();

  let playing = false;
  const play = () => {
    playing = true;
    recording.enter();
    start.style.display = 'none';
    game.sound.wake();
  };
  const stop = () => {
    recording.stop();
    playing = player.flat = false;
    start.style.display = 'flex';
    hint.textContent = '';
  };
  // Everything is saved as it happens, so the next visit goes on from here.
  game.quit = () => {
    const session = renderer.xr.getSession();
    if (session) void session.end();
    else stop();
  };
  const vr = new VrStart(renderer, {
    begun: () => {
      player.switchView();
      play();
    },
    ended: (problem, details) => {
      recording.stop();
      player.switchView();
      resize();
      stop();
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
    game.frameRate.update(seconds, playing, renderer.xr.isPresenting);
    const work = () => {
      try {
        game.update(playing ? dt : 0.001); // the story waits behind the start page
        game.recorder?.sample(dt, seconds);
      } catch (error) {
        if (renderer.xr.isPresenting) game.recorder?.event('error', null, error instanceof Error ? error.stack : String(error));
        throw error;
      }
      try {
        if (game.recorder) recording.showClock();
        renderer.render(game.area.scene, player.camera);
      }
      catch (error) {
        if (renderer.xr.isPresenting) game.recorder?.event('error', null, error instanceof Error ? error.stack : String(error));
        throw error;
      }
      finally { game.area.rooms.restore(); }
    };
    if (!renderer.xr.isPresenting) {
      if (!vr.starting) work();
      return;
    }
    vr.frame(work, dt);
    frames++;
    elapsed += seconds;
    if (elapsed >= 2) {
      game.rate = `${Math.round(frames / elapsed)} frames a second, ${renderer.info.render.calls} draws`;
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
    game.sound.wake(); // must happen during the click itself
    void vr.enter();
  };
  flatButton.disabled = false;
  flatButton.onclick = () => {
    player.flat = true;
    play();
  };
  addEventListener('keydown', (e) => { if (e.code === 'Escape' && player.flat) stop(); });
  if (import.meta.env.DEV) Object.assign(window, { game: Object.assign(game, { renderer }) });
}

boot().catch((e) => {
  say(`The page could not start: ${e.message}`);
  console.error(e);
});
