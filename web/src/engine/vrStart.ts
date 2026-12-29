import { settings } from './settings';
import type { WebGLRenderer } from 'three';

/*
 * Starts VR with a safety net, ported from Colosseum Fighter. In a headset a failure looks like plain blackness, so
 * every step is written down, and if no picture arrives the session is closed and the page says what happened.
 * The notes stay on the device.
 */
const LOG_KEY = 'crater-lake-vr-log';
const SIMPLE_KEY = 'crater-lake-vr-simple';
const WATCHDOG_MS = 500;
const WATCHDOG_TICKS = 16;
const MAX_BAD_FRAMES = 60;

function load(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}
function store(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch { /* private window */ }
}
function describe(e: unknown): string {
  return (e instanceof Error ? `${e.name}: ${e.message}` : String(e)).slice(0, 220);
}

export interface VrHooks {
  begun(): void;
  /** `problem` is null after a normal exit. `details` is the log after a problem, otherwise the frame rate. */
  ended(problem: string | null, details: string): void;
}

export class VrStart {
  session: XRSession | null = null;
  starting = false;
  /** Set after a failed try: the next one leaves out everything optional. */
  simple = load(SIMPLE_KEY) === '1';

  private frames = 0;
  private seconds = 0;
  private badFrames = 0;
  private startedAt = 0;
  private stage = '';
  private problem: string | null = null;
  private lines: string[] = [];
  private seen = new Set<string>();

  constructor(private renderer: WebGLRenderer, private hooks: VrHooks) {
    // Shader and driver errors only reach the console, which nobody can see in a headset.
    const consoleError = console.error.bind(console);
    console.error = (...args: unknown[]) => {
      consoleError(...args);
      if (this.session || this.starting) this.fault('console', args.map(describe).join(' '));
    };
    addEventListener('error', (e) => { if (this.session) this.fault('page', e.error ?? e.message); });
    addEventListener('unhandledrejection', (e) => { if (this.session) this.fault('promise', e.reason); });
    renderer.domElement.addEventListener('webglcontextlost', () => {
      if (this.session || this.starting) this.fail('The graphics system stopped.');
    });
  }

  /** Takes the notes of a try that never finished, for example because the browser was closed while black. */
  static takeUnfinished(): string | null {
    const log = load(LOG_KEY);
    store(LOG_KEY, null);
    return log && !log.includes('END') ? log : null;
  }

  async enter() {
    if (this.starting || this.session) return;
    this.starting = true;
    this.startedAt = performance.now();
    this.lines = [];
    this.seen.clear();
    this.frames = this.seconds = this.badFrames = 0;
    this.problem = null;
    try {
      this.mark(`asking for VR${this.simple ? ' (simple mode)' : ''}`);
      const session = await navigator.xr!.requestSession('immersive-vr', {
        requiredFeatures: ['local-floor'],
        optionalFeatures: this.simple ? [] : ['bounded-floor', 'layers'],
      });
      this.session = session;
      this.mark(`VR allowed, ${session.visibilityState}`);
      session.addEventListener('end', () => this.finish());
      session.addEventListener('visibilitychange', () => this.mark(`headset says ${session.visibilityState}`));
      this.watch(session);

      // three.js picks its drawing path by looking for this method, so removing it selects the older, simpler one.
      const binding = (globalThis as any).XRWebGLBinding?.prototype;
      if (this.simple && binding?.createProjectionLayer) delete binding.createProjectionLayer;

      await (this.renderer.getContext() as any).makeXRCompatible?.();
      this.mark('graphics ready');
      this.renderer.xr.setFramebufferScaleFactor(settings.batterySaver ? 0.85 : 1);
      this.renderer.xr.setFoveation(settings.batterySaver ? 1 : 0.6);
      await this.renderer.xr.setSession(session);
      if (this.session !== session) return;
      this.mark('drawing started');
      this.starting = false;
      this.hooks.begun();

      // Never await this: the Quest Browser only answers while frames are being drawn, so waiting here would hang.
      const s = session as any;
      const rates: number[] = Array.from(s.supportedFrameRates ?? []);
      const rate = Math.max(0, ...rates.filter((hz) => hz <= 72));
      if (rate) s.updateTargetFrameRate?.(rate).catch(() => {});
    } catch (e) {
      this.fault(this.stage, e);
      if (this.session) this.fail(`It stopped at "${this.stage}".`);
      else this.fail(`VR could not start. ${describe(e)}`);
    }
  }

  /** Runs one headset frame. An error in one frame must not end the drawing loop, which would leave the headset black. */
  frame(work: () => void, seconds: number) {
    try {
      work();
      this.badFrames = 0;
    } catch (e) {
      this.fault(`frame ${this.frames}`, e);
      if (++this.badFrames > MAX_BAD_FRAMES) return this.fail('The game hit an error.');
    }
    this.frames++;
    this.seconds += seconds;
    if (this.frames === 1) this.mark('first frame');
    if (this.frames === 300 && !this.seen.size) store(SIMPLE_KEY, null);
  }

  private mark(step: string) {
    this.stage = step;
    this.lines.push(`${((performance.now() - this.startedAt) / 1000).toFixed(1)}s ${step}`);
    if (this.lines.length > 40) this.lines.splice(20, 1);
    store(LOG_KEY, this.lines.join('\n'));
  }

  private fault(where: string, e: unknown) {
    const what = describe(e);
    if (this.seen.has(what) || this.seen.size > 8) return;
    this.seen.add(what);
    this.mark(`PROBLEM ${where}: ${what}`);
  }

  /** Counts only time when the headset is showing the page, so a permission question does not trip it. */
  private watch(session: XRSession) {
    let last = 0;
    let quiet = 0;
    const id = setInterval(() => {
      if (this.session !== session) return clearInterval(id);
      if (this.frames !== last) {
        last = this.frames;
        quiet = 0;
      } else if (session.visibilityState === 'visible' && ++quiet >= WATCHDOG_TICKS) {
        clearInterval(id);
        this.fail(this.frames ? 'The picture stopped.' : `No picture arrived. It stopped at "${this.stage}".`);
      }
    }, WATCHDOG_MS);
  }

  private fail(why: string) {
    this.problem = why;
    this.starting = false;
    this.mark(`GAVE UP ${why}`);
    const session = this.session;
    if (!session) return this.report();
    session.end().catch(() => {});
    setTimeout(() => { if (this.session === session) this.finish(); }, 1500);
  }

  private finish() {
    if (!this.session) return;
    this.session = null;
    this.starting = false;
    if (!this.frames && !this.problem) this.problem = 'VR closed before a picture arrived.';
    this.report();
  }

  private report() {
    const rate = this.frames > 60 ? `${Math.round(this.frames / this.seconds)} frames a second` : '';
    this.mark(`END ${rate}`);
    if (this.problem) {
      this.simple = true;
      store(SIMPLE_KEY, '1');
    }
    this.hooks.ended(this.problem, this.problem ? this.lines.join('\n') : rate);
  }
}
