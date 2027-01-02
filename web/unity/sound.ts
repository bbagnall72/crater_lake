import { Object3D, Vector3 } from 'three';
import { AMBIENCES, EFFECTS, FILES, OUTDOORS, RECORDED, filesOf, type Ambience, type Effect } from '../src/engine/sound';
import type { AudioStart, UnityHost } from '../src/host/unity';

declare const unityHost: UnityHost;
declare const unitySeconds: () => number;

type Clip = { file: string; duration: number; sampleRate: number; getChannelData(channel: number): Float32Array };
const noSound = () => {};
const position = new Vector3();
const place = (from?: Object3D) => from && { object: from.id, position: from.getWorldPosition(position).toArray() };
export const voiceNumber = (() => { let next = 0; return () => ++next; })();

/** Audio stays on the host. Durations and the game clock keep dialogue and music cues in the simulation. */
export class Sound {
  readonly listener = Object.assign(new Object3D(), { type: 'AudioListener', context: { async suspend() {} } });
  readonly played: Effect[] = [];
  private recordings = new Map<string, Promise<Clip | null>>();
  private clips = new Map<string, Clip>();
  private voices = new Map<number, number>();
  private ambienceId?: number;
  private air: Ambience = 'none';
  private loudness = NaN;
  private inside = NaN;
  private quiet = 0;
  private closed = false;

  constructor() {
    for (const file of Object.values(FILES)) void this.load(file);
  }

  async load(file: string): Promise<Clip | null> {
    if (!file || this.closed) return null;
    const existing = this.recordings.get(file);
    if (existing) return existing;
    const loading: Promise<Clip | null> = Promise.resolve()
      .then(() => this.recordings.get(file) === loading ? unityHost.audioClip(file) : null).then((audio) => {
      if (!audio) return null;
      const clip = { file, duration: audio.duration, sampleRate: audio.sampleRate ?? 44100,
        getChannelData: () => audio.samples ?? new Float32Array(0) };
      if (this.recordings.get(file) === loading) this.clips.set(file, clip);
      return clip;
    }).catch(() => null);
    this.recordings.set(file, loading);
    return loading;
  }

  fetch(folder: string) { for (const _ of this.fetchSteps(folder)) { void _; } }
  *fetchSteps(folder: string) {
    for (const file of filesOf(folder)) {
      void this.load(file);
      yield;
    }
  }
  forget(folder: string) {
    const files = folder.startsWith('src/areas/')
      ? Array.from(this.recordings.keys()).filter((file) => file.replace(/^\//, '').startsWith(folder + '/'))
      : filesOf(folder);
    for (const file of files) {
      this.clips.delete(file);
      this.recordings.delete(file);
      unityHost.audioForget?.(file);
    }
  }
  wake() {}

  private start(sound: AudioStart) {
    const id = voiceNumber();
    if (!this.closed) {
      unityHost.audioStart(id, sound);
      const loops = sound.kind === 'loop' || sound.kind === 'ambience';
      this.voices.set(id, unitySeconds() + (loops ? Infinity : (sound.duration ?? 0) / sound.pitch));
    }
    return id;
  }
  private stopVoice(id: number | undefined, fade = 0) {
    if (id !== undefined && this.voices.delete(id)) unityHost.audioStop(id, fade);
  }
  private placed(kind: AudioStart['kind'], clip: Clip, from: Object3D | undefined, pitch: number, loud: number,
    reach: number, outdoors: boolean, control?: (gain: AudioParam) => void, rolloff = 1, wall = 0) {
    const id = this.start({ kind, file: clip.file, duration: clip.duration, ...place(from), pitch, loud, reach, rolloff, wall, outdoors });
    const set = (value: number) => { if (this.voices.has(id)) unityHost.audioSet(id, value, pitch, wall); };
    control?.({
      get value() { return loud; },
      set value(value: number) { loud = value; set(value); },
      setValueAtTime: set, setTargetAtTime: set, linearRampToValueAtTime: set,
      exponentialRampToValueAtTime: set, cancelScheduledValues() {},
    } as unknown as AudioParam);
    return () => this.stopVoice(id);
  }

  play(effect: Effect, from?: Object3D, pitch = 1, loud = 1, reach = 4, control?: (gain: AudioParam) => void, rolloff = 1, wall = 0) {
    this.played.push(effect);
    const clip = this.clips.get(RECORDED[effect] ?? '');
    const outdoors = OUTDOORS.test(effect);
    if (clip) return this.placed('effect', clip, from, pitch, loud, reach, outdoors, control, rolloff, wall);
    const synth = EFFECTS[effect as keyof typeof EFFECTS];
    if (!synth) return noSound;
    const id = this.start({ kind: 'effect', effect, synth, duration: synth.seconds * pitch, ...place(from), pitch, loud, reach, outdoors });
    return () => this.stopVoice(id);
  }
  speak(clip: Clip, from?: Object3D, pitch = 1, loud = 1, reach = 4, outdoors = false,
    control?: (gain: AudioParam) => void, rolloff = 1, wall = 0) {
    return this.placed('speech', clip, from, pitch, loud, reach, outdoors, control, rolloff, wall);
  }

  song(effect: Effect) {
    const file = RECORDED[effect] ?? '';
    const clips = this.clips;
    let id: number | undefined, began = 0, previous = NaN, stopped = false;
    return {
      get duration() { return clips.get(file)?.duration; },
      get elapsed() { return id === undefined ? null : unitySeconds() - began; },
      get running() { return true; },
      set: (loud: number) => {
        if (stopped) return false;
        const clip = clips.get(file);
        if (id === undefined && clip) {
          began = unitySeconds();
          id = this.start({ kind: 'music', file, duration: clip.duration, loud, pitch: 1 });
          this.played.push(effect);
        } else if (id !== undefined && loud !== previous) unityHost.audioSet(id, loud, 1, 0);
        previous = loud;
        return id !== undefined;
      },
      stop: (fade = 0.2) => { this.stopVoice(id, fade); id = undefined; stopped = true; },
    };
  }

  loop(effect: Effect, from?: Object3D, reach = 4, fade = 0.15, rolloff = 1) {
    const file = RECORDED[effect] ?? '';
    let id: number | undefined, lastLoud = NaN, lastPitch = NaN, lastWall = NaN, stopped = false;
    const outdoors = OUTDOORS.test(effect);
    return {
      set: (loud: number, pitch = 1, wall = 0) => {
        if (stopped) return;
        if (loud <= 0) { this.stopVoice(id, fade); id = undefined; return; }
        if (id === undefined) {
          const clip = this.clips.get(file);
          if (!clip) return;
          id = this.start({ kind: 'loop', file, duration: clip.duration, ...place(from), loud, pitch, reach, rolloff, wall, outdoors });
        } else if (loud !== lastLoud || pitch !== lastPitch || wall !== lastWall) unityHost.audioSet(id, loud, pitch, wall);
        [lastLoud, lastPitch, lastWall] = [loud, pitch, wall];
      },
      stop: () => { this.stopVoice(id, fade); stopped = true; },
    };
  }

  heldRecording(file: string, from: Object3D, region: [number, number], reach: number, loud: number) {
    let id: number | undefined, stopped = false;
    const released = new Set<number>();
    void this.load(file);
    return {
      set: (held: boolean) => {
        if (!held && id !== undefined) {
          unityHost.audioRelease(id);
          this.voices.set(id, unitySeconds() + Math.max(0, (this.clips.get(file)?.duration ?? 0) - region[0]));
          released.add(id);
          id = undefined;
        } else if (held && !stopped && id === undefined && this.clips.has(file)) {
          id = this.start({ kind: 'loop', file, ...place(from), region, reach, loud, pitch: 1, outdoors: true });
          for (const voice of released) if (!this.voices.has(voice)) released.delete(voice);
        }
      },
      stop: () => { this.stopVoice(id); for (const voice of released) this.stopVoice(voice); stopped = true; },
    };
  }

  ambience(air: Ambience, loud = 0.25) {
    if (this.air === air && loud === this.loudness) return;
    if (this.air === air && this.ambienceId !== undefined) unityHost.audioSet(this.ambienceId, loud, 1, 0);
    else {
      this.stopVoice(this.ambienceId, 0.2);
      this.ambienceId = air === 'none' ? undefined : this.start({ kind: 'ambience', effect: air, loud, pitch: 1, ambience: AMBIENCES[air] });
    }
    this.air = air;
    this.loudness = loud;
  }
  shelter(part: number) {
    if (part === this.inside) return;
    this.inside = part;
    unityHost.audioShelter(part, this.quiet);
  }
  sleepQuiet(part: number, silent = false) {
    const quiet = part * (silent ? 1 : 0.85);
    if (quiet === this.quiet) return;
    this.quiet = quiet;
    unityHost.audioShelter(this.inside || 0, quiet);
  }
  breath() { this.start({ kind: 'effect', effect: 'breath', duration: 1.14, loud: 1, pitch: 1 }); }
  step() { for (const [id, until] of this.voices) if (until <= unitySeconds()) this.voices.delete(id); }
  stop() {
    this.closed = true;
    for (const id of this.voices.keys()) this.stopVoice(id);
    this.clips.clear();
    this.recordings.clear();
  }
}
