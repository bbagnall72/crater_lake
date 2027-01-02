// The dashboard radio uses a media player and a small audio graph. Its tuning,
// programme and dialogue stay in lake-road/radio.ts.
import { Object3D, Vector3 } from 'three';
import type { UnityHost } from '../src/host/unity';
import { voiceNumber } from './sound';

declare const unityHost: UnityHost;
declare const unitySeconds: () => number;

class Parameter {
  constructor(public value: number, private changed = () => {}) {}
  setTargetAtTime(value: number) {
    if (this.value === value) return;
    this.value = value;
    this.changed();
  }
}

class Node {
  gain = new Parameter(1, () => { for (const update of this.listeners) update(); });
  frequency = new Parameter(350);
  Q = new Parameter(1);
  target?: Node | PositionalAudio;
  listeners = new Set<() => void>();
  constructor(readonly context: Context) {}
  connect<T extends Node | PositionalAudio>(to: T) { this.target = to; return to; }
  place(): PositionalAudio | undefined {
    return this.target instanceof Node ? this.target.place() : this.target;
  }
}

class Voice extends Node {
  buffer?: { file: string; duration: number };
  onended?: () => void;
  private id?: number;
  private finish?: ReturnType<typeof setTimeout>;
  private gainNode?: Node;

  private update = () => {
    if (this.id !== undefined) unityHost.audioSet(this.id, this.gainNode?.gain.value ?? 1, 1, this.place()?.wall ?? 0);
  };

  start() {
    const clip = this.buffer;
    if (!clip) return;
    this.id = voiceNumber();
    this.gainNode = this.target instanceof Node ? this.target : undefined;
    this.gainNode?.listeners.add(this.update);
    const place = this.place();
    unityHost.audioStart(this.id, { kind: 'speech', file: clip.file, duration: clip.duration,
      ...place?.source(), loud: this.gainNode?.gain.value ?? 1, pitch: 1 });
    this.finish = setTimeout(() => { this.disconnect(); this.onended?.(); }, clip.duration * 1000);
  }
  disconnect() {
    clearTimeout(this.finish);
    this.gainNode?.listeners.delete(this.update);
    this.id = undefined;
  }
  stop() {
    if (this.id !== undefined) unityHost.audioStop(this.id, 0);
    this.disconnect();
  }
}

class Context {
  get currentTime() { return unitySeconds(); }
  readonly state = 'running';
  createGain() { return new Node(this); }
  createBiquadFilter() { return new Node(this); }
  createBufferSource() { return new Voice(this); }
  createMediaElementSource(player: Audio) {
    return { connect: (node: Node) => { player.connect(node); } };
  }
}

export class PositionalAudio extends Object3D {
  readonly context = new Context();
  private reach = 1;
  private walls?: Node;
  setRefDistance(reach: number) { this.reach = reach; }
  setNodeSource(node: Node) { this.walls = node; node.connect(this); }
  disconnect() { this.walls = undefined; }
  get wall() { return this.walls && this.walls.frequency.value < 4000 ? 1 : 0; }
  source() {
    return { object: this.id, position: this.getWorldPosition(new Vector3()).toArray(), reach: this.reach, wall: this.wall };
  }
}

export class Audio {
  loop = false;
  private file = '';
  private pending?: Promise<Awaited<ReturnType<UnityHost['audioClip']>>>;
  private onEnded?: () => void;
  private gain?: Node;
  private id?: number;
  private finish?: ReturnType<typeof setTimeout>;
  private request = 0;
  private began = 0;
  private offset = 0;

  set src(file: string) {
    if (file === this.file) return;
    this.pause();
    this.offset = 0;
    this.file = file;
    this.pending = file ? Promise.resolve().then(() => unityHost.audioClip(file)).catch(() => null) : undefined;
  }
  set currentTime(seconds: number) { this.offset = seconds; }
  addEventListener(_type: 'ended', fn: () => void) { this.onEnded = fn; }
  dispatchEvent(event: { type: string }) {
    if (event.type === 'ended') this.onEnded?.();
    return true;
  }
  removeAttribute(_name: 'src') { this.src = ''; }
  load() {}
  connect(node: Node) {
    this.gain = node;
    node.listeners.add(() => {
      if (this.id !== undefined) unityHost.audioSet(this.id, node.gain.value, 1, node.place()?.wall ?? 0);
    });
  }
  async play() {
    const current = ++this.request;
    const clip = await this.pending;
    if (!clip || this.id !== undefined || this.request !== current) return;
    if (this.offset >= clip.duration) this.offset = this.loop ? this.offset % clip.duration : 0;
    const id = this.id = voiceNumber();
    this.began = unitySeconds();
    unityHost.audioStart(id, { kind: 'music', file: this.file, duration: clip.duration, offset: this.offset, loop: this.loop,
      ...this.gain?.place()?.source(), loud: this.gain?.gain.value ?? 1, pitch: 1 });
    if (!this.loop) this.finish = setTimeout(() => {
      this.id = undefined;
      this.offset = 0;
      this.onEnded?.();
    }, (clip.duration - this.offset) * 1000);
  }
  pause() {
    ++this.request;
    if (this.id !== undefined) {
      unityHost.audioStop(this.id, 0);
      this.offset += unitySeconds() - this.began;
      this.id = undefined;
    }
    clearTimeout(this.finish);
  }
}
