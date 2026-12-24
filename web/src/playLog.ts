import type { Game } from './engine/game';
import { storyArea, type StoryFlag } from './story';

const EVERY = 60; // seconds of play between two messages
const NEW_PLAY_AFTER = 30 * 60e3; // coming back to an open page after this long is a new play

/** What is known about the time in one area. `rate` is frames a second in the headset. */
export interface AreaPlay { id: string; seconds: number; done: boolean; rate: number; }

/** What the game sends. log-service/worker.js adds the internet address, the place and the browser. */
export interface Play {
  build: string;
  vrSeconds: number;
  screenSeconds: number;
  areas: AreaPlay[];
  /** 'A' or 'B' once an ending has been seen. */
  ending: string;
  playedBefore: boolean;
  problem: string;
  language: string;
  timeZone: string;
  screen: string;
  cameFrom: string;
}

/** Tells the play log who plays what. Does nothing in builds without a log service, so tests leave no trace. */
export class PlayLog {
  private id = '';
  private vrSeconds = 0;
  private screenSeconds = 0;
  private areas = new Map<string, { seconds: number; done: boolean; frames: number; vrSeconds: number; doneBefore: boolean }>();
  private ending = '';
  private problem = '';
  private playing = false;
  private unsent = 0;
  private stoppedAt = 0;

  constructor(private game: Game, private playedBefore: boolean) {
    if (!__LOG_URL__) return;
    const leaving = () => { if (this.playing) this.send(); };
    addEventListener('pagehide', leaving);
    document.addEventListener('visibilitychange', () => { if (document.hidden) leaving(); });
  }

  begin() {
    this.open();
    this.playing = true;
    this.frame(0, false);
    this.send();
  }

  private open() {
    if (this.playing) return;
    if (!this.id || Date.now() - this.stoppedAt > NEW_PLAY_AFTER) {
      if (this.id) this.playedBefore = true;
      this.id = crypto.randomUUID();
      this.vrSeconds = this.screenSeconds = 0;
      this.ending = this.problem = '';
      this.areas.clear();
    }
  }

  /** `problem` says why VR stopped, if it was not the player's wish. */
  end(problem = '') {
    if (!this.playing && !problem) return;
    this.open(); // VR can fail before play has begun
    if (problem) this.problem = problem;
    this.playing = false;
    this.stoppedAt = Date.now();
    this.send();
  }

  /** Every frame. A long gap, such as a headset that was put down, is not counted as play. */
  frame(seconds: number, inVr: boolean) {
    if (!this.playing) return;
    const time = seconds > 1 ? 0 : seconds;
    const { area, progress } = this.game;
    const story = storyArea(area.id);
    // While the menu jumps to another area, the progress is ahead of what has been played.
    const settled = progress.area === area.id;
    const complete = settled && !!story && story.sets.every((flag) => progress.has(flag as StoryFlag));
    let here = this.areas.get(area.id);
    if (!here) {
      if (!settled) return;
      this.areas.set(area.id, here = { seconds: 0, done: false, frames: 0, vrSeconds: 0, doneBefore: complete });
    }
    if (settled && !complete) here.doneBefore = false; // started again
    if (complete && !here.doneBefore && !here.done) {
      here.done = true;
      if (area.id === 'endings') this.ending = progress.has('choice.expose') ? 'A' : 'B';
    }
    here.seconds += time;
    if (inVr) {
      this.vrSeconds += time;
      here.vrSeconds += time;
      if (time) here.frames++;
    } else this.screenSeconds += time;
    this.unsent += time;
    if (this.unsent >= EVERY) this.send();
  }

  private send() {
    this.unsent = 0;
    if (!__LOG_URL__) return;
    const play: Play & { id: string } = {
      id: this.id,
      build: __BUILD__,
      vrSeconds: this.vrSeconds,
      screenSeconds: this.screenSeconds,
      areas: [...this.areas].map(([id, a]) => ({ id, seconds: a.seconds, done: a.done, rate: a.vrSeconds > 5 ? a.frames / a.vrSeconds : 0 })),
      ending: this.ending,
      playedBefore: this.playedBefore,
      problem: this.problem,
      language: navigator.language,
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      screen: `${screen.width} x ${screen.height}`,
      cameFrom: document.referrer,
    };
    // `keepalive` lets the last message through while the page closes. Without an answer the game just goes on.
    fetch(`${__LOG_URL__}/play`, { method: 'POST', body: JSON.stringify(play), keepalive: true }).catch(() => {});
  }
}
