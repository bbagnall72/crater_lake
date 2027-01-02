import { Mesh, MeshBasicMaterial, PlaneGeometry, Vector3, type Object3D, type WebGLRenderer } from 'three';
import { INTERLUDES, STORY, storyNumber, titleOf, type AreaId } from '../story';
import { Area, type BuildArea } from './area';
import { Clearance } from './clearance';
import { Dialogue, type Script } from './dialogue';
import type { Selectable } from './hands';
import type { UnityHost } from '../host/unity';
import { Menu, type MenuRow } from './menu';
import { Messages } from './messages';
import { Player } from './player';
import { Progress } from './progress';
import { Sack } from './sack';
import { Sound } from './sound';
import { Things } from './things';
import { OutsideWords } from './outsideWords';
import { settings } from './settings';
import { Panel } from './text';
import type { Recorder } from '../recorder/recorder';
import { FrameRate } from './frameRate';

const builders = import.meta.glob<BuildArea>('../areas/*/index.ts', { import: 'default' });
const scripts = import.meta.glob<Script>('../areas/*/script.json', { import: 'default' });

const starts = import.meta.glob<Readonly<Record<string, string>>>('../areas/*/starts.ts', { import: 'default', eager: true });
export const startPlaces = (id: string) => Object.entries(starts[`../areas/${id}/starts.ts`] ?? {});

const BANNER = 'The Mystery of Crater Lake';

export const sceneChoices = [
  ['roadside', 'Scene 1 The shack'],
  ['lake-road', 'Scene 2 The drive'],
  ['campground', 'Scene 3 The campground'],
  ['dream', 'The dream'],
  ['morning', 'The morning'],
] as const;
export type SceneChoice = typeof sceneChoices[number][0];

export function assumeScene(progress: Progress, scene: SceneChoice) {
  progress.assume(scene === 'morning' ? 'campground' : scene);
  if (scene === 'dream' || scene === 'morning') progress.set('camper.met');
  if (scene === 'morning') {
    progress.mark('campground.slept');
    progress.mark('dream.woke');
  }
}

export const isBuilt = (id: string) => `../areas/${id}/index.ts` in builders;

/** The first area at or after this one in the story that can be played. */
function nextBuilt(id: string): AreaId | null {
  const number = storyNumber(id) ?? 0;
  return STORY.find((a) => a.number >= number && isBuilt(a.id))?.id ?? null;
}

/** Runs one area at a time and everything that stays between them: the player, the sack, the notepad, menus and progress. */
export class Game {
  recorder: Recorder | null = null;
  toggleRecording?: () => void;
  progress = new Progress((flag, on) => this.recorder?.event('flag', null, { flag, on }));
  sound = new Sound();
  dialogue = new Dialogue();
  sack = new Sack(this);
  things = new Things(this);
  player: Player;
  readonly frameRate: FrameRate;
  area!: Area;
  menu: Menu | null = null;
  /** Shown on a normal screen, next to the mouse. */
  hint: (text: string) => void = () => {};
  /** Leaves VR, or goes back to the start page on a normal screen. */
  quit: () => void = () => {};
  /** For the debug menu and the test room: the frame rate in the headset. */
  rate = '';

  /** The start screen is up: the world is there, but its time has not begun. */
  starting = false;

  private begun = false;
  private changing = false;
  private retired: Generator[] = [];
  private keepItems = true;
  private menuIsDebug = false;
  private menuIsGraphics = false;
  private darkness = 0;
  private darknessWish = 0;
  private whenFaded: (() => void) | null = null;
  private toastLeft = 0;
  private nextToasts: { text: string; seconds: number }[] = [];
  private curtain = new Mesh(new PlaneGeometry(4, 4), new MeshBasicMaterial({ color: 0, transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false }));
  private bars = [1, -1].map((side) => {
    const bar = new Mesh(new PlaneGeometry(6, 1), new MeshBasicMaterial({ color: 0, depthTest: false, depthWrite: false, fog: false, transparent: true }));
    bar.position.set(0, side * 1.6, -1);
    bar.renderOrder = 990;
    return bar;
  });
  private subtitles = new Panel({ width: 1.1, height: 0.2, paper: '#0b1114', centred: true, onTop: true, line: 0.05 });
  private toasts = new Panel({ width: 0.75, height: 0.12, paper: '#5a4312', centred: true, onTop: true, line: 0.04 });
  private outside = new OutsideWords();
  private clearance = new Clearance(this);
  /** Everything that hangs before the eyes. */
  readonly messages = new Messages(this.clearance);
  private notepad = new Panel({ width: 0.34, height: 0.44, paper: '#f4eaa8', ink: '#2b2b55', line: 0.032, handwritten: true, onTop: true });

  constructor(renderer: WebGLRenderer, private host?: UnityHost, private availableAreas?: readonly AreaId[]) {
    this.player = new Player(renderer, this);
    const { camera } = this.player;
    this.frameRate = new FrameRate(camera, host?.stats?.bind(host));
    this.player.rig.add(this.sound.listener);
    camera.add(this.curtain, this.messages);
    this.curtain.position.z = -0.3;
    this.curtain.renderOrder = 995;
    this.subtitles.position.set(0, -0.42, -1.3);
    this.toasts.position.set(0, -0.02, -1.3);
    this.messages.show(this.subtitles).show(this.toasts);
    this.bars.forEach((bar, i) => {
      bar.visible = false;
      this.messages.show(bar, [-0.6, 0.6].map((x) => new Vector3(x, i ? -0.75 : 0.75, -1)));
    });
    addEventListener('pagehide', () => { if (this.area && !this.changing) this.things.save(); });
    this.notepad.visible = this.curtain.visible = this.subtitles.visible = this.toasts.visible = false;
  }

  /** Loads an area straight away, without a fade. */
  async load(id: AreaId, keepPlace = false, seamless = false, from?: string) {
    const path = `../areas/${id}/index.ts`;
    const [build, script] = await Promise.all([builders[path](), scripts[path.replace('index.ts', 'script.json')]?.()]);
    const restoreHands = seamless ? this.player.transferHands() : undefined;
    const feet = keepPlace ? this.player.feet() : null;
    this.closeMenu();
    this.leave(seamless);
    const area = new Area(this, id, startPlaces(id).some(([place]) => place === from) ? from : undefined);
    this.area = area;
    this.recorder?.enter(area.id);
    area.script = script ?? {};
    this.progress.enter(id);
    this.dialogue.prepare(area);
    area.scene.add(this.player.rig, this.outside);
    this.player.see();
    const building = build(area);
    if (building) await building;
    area.physics.update(1 / 72); // so that the floor is there before the player stands on it
    area.scene.updateMatrixWorld(true);
    if (feet) this.player.placeFeet(feet);
    else this.player.placeAt(new Vector3(...area.start.at), area.start.turn);
    this.things.putBack();
    this.sack.unpack();
    restoreHands?.();
    area.trackPropsForDrawing();
  }

  async prepare(id: AreaId) {
    const area = new Area(this, id);
    area.script = await scripts[`../areas/${id}/script.json`]?.() ?? {};
    return area;
  }

  /** Installs an already built scene and physics world between two renders. */
  handoff(area: Area, place: () => void, keepView = false) {
    const restoreHands = this.player.transferHands();
    this.closeMenu();
    this.leave(true, keepView);
    this.area = area;
    this.recorder?.enter(area.id);
    area.scene.removeFromParent();
    area.setSceneTransform();
    area.scene.updateMatrixWorld(true); // everything in it still stands where it was as a part of the other scene
    this.progress.enter(area.id);
    this.dialogue.prepare(area);
    area.scene.add(this.player.rig, this.outside);
    this.player.see();
    place();
    this.things.putBack();
    this.sack.unpack();
    restoreHands();
    area.trackPropsForDrawing();
  }

  retire(area: Area) { this.retired.push(area.disposeSteps()); }
  retireScenery(steps: Generator) { this.retired.push(steps); }

  /** Fades to another area. When it has not been built yet, the story skips ahead to the next one that has. */
  async go(id: AreaId, keepPlaceOrHandoff: boolean | (() => void | Promise<void>) = false, from?: string) {
    if (this.changing || !this.canVisit(id)) return;
    const wanted = id === 'test-room' || isBuilt(id) ? id : nextBuilt(id);
    if (!wanted) return this.toast(`"${titleOf(id)}" has not been built yet. You have reached the end for now.`, 6);
    this.changing = true;
    try {
      if (typeof keepPlaceOrHandoff === 'function') await keepPlaceOrHandoff();
      else await this.fade(() => this.load(wanted, keepPlaceOrHandoff, false, from));
    } finally {
      this.changing = false;
    }
    if (wanted !== id) this.toast(`"${titleOf(id)}" has not been built yet. Skipped to "${titleOf(wanted)}".`, 6);
  }

  /** Jumps to an area as if everything before it has been done. */
  async jump(id: AreaId, from?: string) {
    if (this.canVisit(id)) await this.startAfresh(id, () => this.progress.assume(id), from);
  }

  private canVisit(id: AreaId) {
    if (!this.availableAreas || this.availableAreas.includes(id)) return true;
    this.closeMenu();
    this.toast('You have reached the end of this build.');
    return false;
  }

  /** Starts the current area again from its beginning. What was brought along stays in the backpack. */
  async restart() {
    const { id } = this.area;
    this.things.save();
    this.progress.packHands();
    await this.startAfresh(id, () => this.progress.forget(id));
  }

  stop() {
    this.closeMenu();
    this.leave();
    for (const steps of this.retired) for (const _ of steps) { void _; }
    this.retired.length = 0;
  }

  get fadeOpacity() { return this.darkness; }

  get fading() { return this.darknessWish > 0 || this.darkness > 0; }

  /** Darkens the view, does something, and brings the view back. */
  async fade(during: () => void | Promise<void>) {
    this.darknessWish = 1;
    await this.untilFaded();
    await during();
    this.darknessWish = 0;
    await this.untilFaded();
  }

  /** A short message in the middle of the view, where eyes in a headset can read it. One that comes while another is up waits its turn. */
  toast(text: string, seconds = 2.5) {
    this.recorder?.event('toast', null, text);
    if (this.toastLeft > 0) {
      this.nextToasts = [...this.nextToasts, { text, seconds }].slice(-2);
      this.toastLeft = Math.min(this.toastLeft, seconds > 2.5 ? 1.5 : this.toastLeft);
    } else this.showToast(text, seconds);
    if (text.includes('notepad')) this.sound.play('scribble');
  }

  private showToast(text: string, seconds: number) {
    this.toasts.write(text);
    this.outside.note.write(text);
    this.toastLeft = seconds;
  }

  /** Everything that can be pointed at now. An open menu comes before the world. */
  selectables(): Selectable[] { return this.menu ? this.menu.selectables : this.area.selectables; }

  select(target: Selectable) {
    this.sound.play('click');
    target.action();
  }

  choose(answers: string[]): Promise<number> {
    return new Promise((done) => {
      this.openMenu(answers.map((text, i) => ({ name: `answer.${i}`, text, action: () => { this.closeMenu(); done(i); } })));
    });
  }

  toggleNotepad(hand: Object3D | null) {
    this.notepad.visible = !this.notepad.visible;
    if (!this.notepad.visible) return;
    (hand ?? this.player.camera).add(this.notepad);
    this.notepad.position.set(...(hand ? [0.05, 0.2, -0.12] : [-0.32, 0, -0.75]) as [number, number, number]);
    this.notepad.rotation.set(hand ? -0.5 : 0, 0, 0);
    this.notepad.material.depthTest = !!hand; // on a normal screen nothing may cover it
    this.sound.play('scribble');
  }

  /** The debug menu: jump to any area, start the area again, start the story again, or quit. */
  toggleMenu() {
    if (this.starting) {
      if (this.menu) this.showStart(); // in front of the eyes again
      return;
    }
    if (this.menu) {
      if (this.menuIsDebug) this.closeMenu();
      return; // an answer has to be chosen first
    }
    this.showDebugMenu();
  }

  /** Holds the story until the player has chosen on the start screen. */
  holdForStart(begun: boolean) {
    this.starting = true;
    this.begun = begun;
  }

  showStart() {
    const finished = !!this.availableAreas && this.area.id === 'roadside' && this.progress.has('truck.fixed');
    const begin = () => { this.closeMenu(); this.starting = false; };
    const anew = () => {
      this.closeMenu();
      void this.startAfresh('roadside', () => this.progress.startOver()).finally(() => { this.starting = false; });
    };
    const graphics = this.host?.options?.().length && this.host.setOption;
    this.openMenu([
      ...(finished ? [
        { name: 'start.finished', text: 'You have finished scene 1', faded: true, action: () => {} },
        { name: 'start.drive', text: 'Continue to the drive', action: () => { begin(); void this.go('lake-road'); } },
      ] : this.begun ? [{ name: 'start.continue', text: 'Continue', action: begin }] : []),
      { name: 'start.new', text: 'New game', action: this.begun ? () => this.askAnew(anew) : begin },
      ...(graphics ? [{ name: 'start.graphics', text: 'Graphics', action: () => this.showGraphics() }] : []),
      { name: 'start.quit', text: 'Quit', paper: '#8a3428', action: () => this.quit() },
    ], '', 9, undefined, BANNER);
  }

  private askAnew(yes: () => void) {
    this.openMenu([
      { name: 'start.yes', text: 'Yes, start a new game', paper: '#8a3428', action: yes },
      { name: 'start.no', text: 'No, go back', action: () => this.showStart() },
    ], 'This erases your saved game', 9, undefined, BANNER);
  }

  private showScenes() {
    this.openMenu([
      ...sceneChoices.map(([scene, text]) => ({ name: `jump.${scene}`, text, action: () => {
        const id = scene === 'morning' ? 'campground' : scene;
        void this.startAfresh(id, () => assumeScene(this.progress, scene), scene === 'morning' ? 'dream' : undefined);
      } })),
      { name: 'scenes.back', text: 'Back', action: () => this.showDebugMenu() },
    ], 'Scenes');
    this.menuIsDebug = true;
  }

  private showDebugMenu() {
    const refresh = () => this.showDebugMenu();
    const jump = (id: AreaId, text: string): MenuRow => ({
      name: `jump.${id}`, text, faded: !isBuilt(id),
      action: () => {
        if (!this.canVisit(id)) return;
        if (id === 'test-room' || isBuilt(id)) void this.jump(id);
        else this.toast('Not built yet');
      },
    });
    this.openMenu([
      ...(this.area.id === 'dream' ? [{
        name: 'skip.dream', text: 'Skip dream', action: () => {
          this.closeMenu();
          this.area.find<() => void>('skip_dream')();
        },
      }] : []),
      ...(this.toggleRecording ? [{
        name: 'record', text: this.recorder ? '● Stop recording' : '● Record my play', paper: this.recorder ? '#8a3428' : undefined,
        action: () => { this.closeMenu(); this.toggleRecording?.(); },
      }] : []),
      ...(this.availableAreas ? [{ name: 'scenes', text: 'Scenes', action: () => this.showScenes() }] : [
      ...STORY.flatMap((a) => [
        jump(a.id, `${a.number}. ${a.title}`),
        ...INTERLUDES.filter((scene) => scene.after === a.id).map((scene) => jump(scene.id, scene.title)),
      ]),
      jump('test-room', 'Physics test room'),
      ]),
      { name: 'restart', text: 'Start this area again', action: () => void this.restart() },
      { name: 'new_story', text: 'Start the story again', action: () => void this.startAfresh('roadside', () => this.progress.startOver()) },
      { name: 'captions', text: `Captions when people speak: ${settings.captions ? 'on' : 'off'}`, action: () => { settings.set({ captions: !settings.captions }); refresh(); } },
      { name: 'fps', text: `${settings.fps ? '✓' : '□'} Show FPS`, action: () => { settings.set({ fps: !settings.fps }); refresh(); } },
      ...(this.host?.options?.().length && this.host.setOption ? [
        { name: 'graphics', text: 'Graphics', action: () => this.showGraphics() },
      ] : []),
      { name: 'footsteps', text: `Footsteps: ${settings.footsteps ? 'on' : 'off'}`, action: () => { settings.set({ footsteps: !settings.footsteps }); refresh(); } },
      { name: 'hands', text: `Hands: ${settings.hands ? 'shown' : 'hidden'}`, action: () => { settings.set({ hands: !settings.hands }); refresh(); } },
      { name: 'turning', text: `Turning: ${settings.turn ? settings.turn + '° snap' : 'off'}`, action: () => {
        settings.set({ turn: settings.turn === 30 ? 45 : settings.turn === 45 ? 0 : 30 });
        refresh();
      } },
      { name: 'height', text: `Height: ${this.player.crouched ? 'crouched' : 'standing'}`, action: () => {
        this.player.crouched = !this.player.crouched;
        refresh();
      } },
      ...(!this.host ? [{ name: 'battery_saver', text: `Battery saver: ${settings.batterySaver ? 'on' : 'off'}`, action: () => {
        settings.set({ batterySaver: !settings.batterySaver });
        this.player.renderer.xr.setFoveation(settings.batterySaver ? 1 : 0.6);
        refresh();
        if (this.player.renderer.xr.isPresenting) this.toast('Resolution changes next time you enter VR.');
      } }] : []),
      { name: 'close', text: 'Close this menu', action: () => this.closeMenu() },
      { name: 'quit', text: 'Quit the game', paper: '#8a3428', action: () => { this.closeMenu(); this.quit(); } },
    ], `${titleOf(this.area.id)}  ${this.recorder?.rate ?? this.rate}`);
    this.menuIsDebug = true;
  }

  private showGraphics() {
    const options = this.host?.options?.() ?? [];
    const rows = options.map(({ id, title, choices, value }): MenuRow => ({
      name: `graphics.${id}`, text: choices[value] ? `${title}: ${choices[value]}` : title,
      faded: !choices.length,
      action: () => {
        if (!choices.length) return;
        this.host?.setOption?.(id, (value + 1) % choices.length);
        this.showGraphics();
      },
    }));
    rows.push({ name: 'graphics.back', text: 'Back to menu', action: () => this.starting ? this.showStart() : this.showDebugMenu() });
    if (!this.menuIsGraphics || !this.menu?.updateRows(rows))
      this.openMenu(rows, 'Graphics', Math.ceil(rows.length / 2), 0.065);
    this.menuIsDebug = true;
    this.menuIsGraphics = true;
  }

  recordingRate(rate: string) {
    if (this.menuIsDebug && !this.menuIsGraphics) this.menu?.setTitle(`${titleOf(this.area.id)}  ${rate}`);
  }

  update(dt: number) {
    this.player.update(dt);
    this.sack.update();
    if (!this.starting) this.area.update(dt);
    this.player.drawHands(dt);
    if (!this.changing && !this.starting) this.things.update(dt);
    this.menu?.highlight(this.player.hands.find((h) => h.target)?.target ?? null);

    const step = dt / 0.35;
    this.darkness += Math.max(-step, Math.min(step, this.darknessWish - this.darkness));
    if (this.darkness === this.darknessWish) {
      this.whenFaded?.();
      this.whenFaded = null;
    }
    this.curtain.visible = this.darkness > 0;
    this.curtain.material.opacity = this.darkness;
    const bar = this.player.locked ? 1.05 : 1.6;
    this.bars.forEach((b, i) => { b.position.y += ((i ? -bar : bar) - b.position.y) * Math.min(1, dt * 5); b.visible = Math.abs(b.position.y) < 1.55; });

    const caption = settings.captions ? this.dialogue.subtitle : '';
    const inTruck = !!this.player.seat;
    const captions = inTruck ? this.outside.caption : this.subtitles;
    this.subtitles.visible = this.outside.caption.visible = false;
    captions.visible = !!caption;
    if (caption) captions.write(caption);
    this.toastLeft -= dt;
    if (this.toastLeft <= 0 && this.nextToasts.length) {
      const { text, seconds } = this.nextToasts.shift()!;
      this.showToast(text, seconds);
    }
    this.toasts.visible = !inTruck && this.toastLeft > 0;
    this.outside.note.visible = inTruck && this.toastLeft > 0;
    this.outside.visible = this.outside.note.visible || this.outside.caption.visible;
    this.outside.follow(this.player, dt);
    this.messages.update(dt);
    if (this.retired.length) {
      const until = performance.now() + 0.65;
      do {
        if (this.retired[0].next().done) this.retired.shift();
      } while (this.retired.length && performance.now() < until);
    }
    if (this.notepad.visible) {
      const { notes } = this.progress;
      this.notepad.write(notes.length ? notes.map((n) => `${n.done ? '✓' : '○'} ${n.text}`).join('\n') : 'Nothing written yet.');
    }
  }

  /** Changes the progress and moves on, without taking along what the player has in their hands. */
  private async startAfresh(id: AreaId, change: () => void, from?: string) {
    if (this.changing) return;
    this.player.letGoOfAll();
    change();
    this.keepItems = false;
    try { await this.go(id, false, from); }
    finally { this.keepItems = true; }
  }

  private openMenu(rows: MenuRow[], title = '', mostRows = Math.max(9, Math.ceil(rows.length / 3)), down?: number, banner?: string) {
    this.closeMenu();
    this.menuIsDebug = false;
    this.menuIsGraphics = false;
    this.menu = new Menu(rows, this.player, this.clearance, title, mostRows, down, banner);
    this.area.scene.add(this.menu);
  }

  private closeMenu() {
    this.menu?.dispose();
    this.menu = null;
  }

  /** Remembers where everything lies, takes along what is in the player's hands, and clears the old area away. */
  private leave(seamless = false, keepView = false) {
    if (!this.area) return;
    if (this.keepItems) {
      if (!seamless) for (const prop of this.player.held) if (!prop.item && this.sack.fits(prop)) this.sack.stow(prop, true);
      this.things.save();
      if (!seamless) this.progress.packHands();
    }
    this.sack.clear();
    this.player.letGoOfAll();
    this.dialogue.stop();
    if (this.host) this.sound.forget(`src/areas/${this.area.id}/voice`);
    this.player.rig.removeFromParent();
    this.outside.removeFromParent();
    this.notepad.removeFromParent();
    this.notepad.visible = false;
    if (seamless) {
      this.area.stop();
      if (!keepView) this.retire(this.area);
    } else this.area.dispose();
  }

  private untilFaded(): Promise<void> {
    return new Promise((done) => { this.whenFaded = done; });
  }
}
