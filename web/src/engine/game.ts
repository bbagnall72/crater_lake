import { Mesh, MeshBasicMaterial, PlaneGeometry, Vector3, type Object3D, type WebGLRenderer } from 'three';
import { STORY, storyArea, titleOf, type AreaId } from '../story';
import { Area, type BuildArea } from './area';
import { Dialogue, type Script } from './dialogue';
import type { Selectable } from './hands';
import { Menu, type MenuRow } from './menu';
import { Player } from './player';
import { Progress } from './progress';
import { Sack } from './sack';
import { Sound } from './sound';
import { Panel } from './text';

const builders = import.meta.glob<BuildArea>('../areas/*/index.ts', { import: 'default' });
const scripts = import.meta.glob<Script>('../areas/*/script.json', { import: 'default' });

export const isBuilt = (id: string) => `../areas/${id}/index.ts` in builders;

/** The first area at or after this one in the story that can be played. */
function nextBuilt(id: string): AreaId | null {
  const number = storyArea(id)?.number ?? 0;
  return STORY.find((a) => a.number >= number && isBuilt(a.id))?.id ?? null;
}

/** Runs one area at a time and everything that stays between them: the player, the sack, the notepad, menus and progress. */
export class Game {
  progress = new Progress();
  sound = new Sound();
  dialogue = new Dialogue();
  sack = new Sack(this);
  player: Player;
  area!: Area;
  menu: Menu | null = null;
  /** Shown on a normal screen, next to the mouse. */
  hint: (text: string) => void = () => {};
  /** Leaves VR, or goes back to the start page on a normal screen. */
  quit: () => void = () => {};
  /** For the debug menu and the test room: the frame rate in the headset. */
  rate = '';

  private changing = false;
  private keepItems = true;
  private menuIsDebug = false;
  private darkness = 0;
  private darknessWish = 0;
  private whenFaded: (() => void) | null = null;
  private toastLeft = 0;
  private curtain = new Mesh(new PlaneGeometry(4, 4), new MeshBasicMaterial({ color: 0, transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false }));
  private bars = [1, -1].map((side) => {
    const bar = new Mesh(new PlaneGeometry(6, 1), new MeshBasicMaterial({ color: 0, depthTest: false, depthWrite: false, fog: false, transparent: true }));
    bar.position.set(0, side * 1.6, -1);
    bar.renderOrder = 990;
    return bar;
  });
  private subtitles = new Panel({ width: 1.1, height: 0.2, paper: '#0b1114', centred: true, onTop: true, line: 0.05 });
  private toasts = new Panel({ width: 0.6, height: 0.07, paper: '#5a4312', centred: true, onTop: true, line: 0.04 });
  private notepad = new Panel({ width: 0.34, height: 0.44, paper: '#f4eaa8', ink: '#2b2b55', line: 0.032, handwritten: true, onTop: true });

  constructor(renderer: WebGLRenderer) {
    this.player = new Player(renderer, this);
    const { camera } = this.player;
    camera.add(this.sound.listener, this.curtain, this.subtitles, this.toasts, ...this.bars);
    this.curtain.position.z = -0.3;
    this.curtain.renderOrder = 995;
    this.subtitles.position.set(0, -0.42, -1.3);
    this.toasts.position.set(0, 0.4, -1.3);
    this.notepad.visible = this.curtain.visible = this.subtitles.visible = this.toasts.visible = false;
  }

  /** Loads an area straight away, without a fade. */
  async load(id: AreaId) {
    const path = `../areas/${id}/index.ts`;
    const [build, script] = await Promise.all([builders[path](), scripts[path.replace('index.ts', 'script.json')]?.()]);
    this.closeMenu();
    this.leave();
    const area = new Area(this, id);
    this.area = area;
    area.script = script ?? {};
    this.progress.enter(id);
    this.dialogue.prepare(area);
    area.scene.add(this.player.rig);
    build(area);
    area.physics.update(1 / 72); // so that the floor is there before the player stands on it
    area.scene.updateMatrixWorld(true);
    this.player.placeAt(new Vector3(...area.start.at), area.start.turn);
  }

  /** Fades to another area. When it has not been built yet, the story skips ahead to the next one that has. */
  async go(id: AreaId) {
    if (this.changing) return;
    const wanted = id === 'test-room' || isBuilt(id) ? id : nextBuilt(id);
    if (!wanted) return this.toast(`"${titleOf(id)}" has not been built yet. You have reached the end for now.`, 6);
    this.changing = true;
    await this.fade(() => this.load(wanted));
    this.changing = false;
    if (wanted !== id) this.toast(`"${titleOf(id)}" has not been built yet. Skipped to "${titleOf(wanted)}".`, 6);
  }

  /** Jumps to an area as if everything before it has been done. */
  async jump(id: AreaId) {
    await this.startAfresh(id, () => this.progress.assume(id));
  }

  /** Starts the current area again from its beginning. */
  async restart() {
    const { id } = this.area;
    await this.startAfresh(id, () => this.progress.forget(id));
  }

  /** Darkens the view, does something, and brings the view back. */
  async fade(during: () => void | Promise<void>) {
    this.darknessWish = 1;
    await this.untilFaded();
    await during();
    this.darknessWish = 0;
    await this.untilFaded();
  }

  toast(text: string, seconds = 2.5) {
    this.toasts.write(text);
    this.toastLeft = seconds;
    if (text.includes('notepad')) this.sound.play('scribble');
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
    this.sound.play('scribble');
  }

  /** The debug menu: jump to any area, start the area again, start the story again, or quit. */
  toggleMenu() {
    if (this.menu) {
      if (this.menuIsDebug) this.closeMenu();
      return; // an answer has to be chosen first
    }
    const jump = (id: AreaId, text: string): MenuRow => ({
      name: `jump.${id}`, text, faded: !isBuilt(id), action: () => (isBuilt(id) ? void this.jump(id) : this.toast('Not built yet')),
    });
    this.openMenu([
      ...STORY.map((a) => jump(a.id, `${a.number}. ${a.title}`)),
      jump('test-room', 'Physics test room'),
      { name: 'restart', text: 'Start this area again', action: () => void this.restart() },
      { name: 'new_story', text: 'Start the story again', action: () => void this.startAfresh('roadside', () => this.progress.startOver()) },
      { name: 'close', text: 'Close this menu', action: () => this.closeMenu() },
      { name: 'quit', text: 'Quit the game', paper: '#8a3428', action: () => { this.closeMenu(); this.quit(); } },
    ], `${titleOf(this.area.id)}  ${this.rate}`);
    this.menuIsDebug = true;
  }

  update(dt: number) {
    this.player.update(dt);
    this.sack.update();
    this.area.update(dt);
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

    this.subtitles.visible = !!this.dialogue.subtitle;
    if (this.dialogue.subtitle) this.subtitles.write(this.dialogue.subtitle);
    this.toastLeft -= dt;
    this.toasts.visible = this.toastLeft > 0;
    if (this.notepad.visible) {
      const { notes } = this.progress;
      this.notepad.write(notes.length ? notes.map((n) => `${n.done ? '✓' : '○'} ${n.text}`).join('\n') : 'Nothing written yet.');
    }
  }

  /** Changes the progress and moves on, without taking along what the player has in their hands. */
  private async startAfresh(id: AreaId, change: () => void) {
    if (this.changing) return;
    this.player.letGoOfAll();
    change();
    this.keepItems = false;
    await this.go(id);
    this.keepItems = true;
  }

  private openMenu(rows: MenuRow[], title = '') {
    this.closeMenu();
    this.menuIsDebug = false;
    this.menu = new Menu(rows, this.player, title);
    this.area.scene.add(this.menu);
  }

  private closeMenu() {
    this.menu?.dispose();
    this.menu = null;
  }

  /** Puts carried items back in the sack and clears the old area away. */
  private leave() {
    if (!this.area) return;
    this.sack.clear();
    this.player.letGoOfAll();
    this.dialogue.stop();
    if (this.keepItems) for (const prop of this.area.physics.props) if (prop.item && prop.taken) this.progress.putInSack(prop.item);
    this.player.rig.removeFromParent();
    this.notepad.removeFromParent();
    this.notepad.visible = false;
    this.area.dispose();
  }

  private untilFaded(): Promise<void> {
    return new Promise((done) => { this.whenFaded = done; });
  }
}
