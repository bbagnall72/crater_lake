import type { Object3D } from 'three';
import cast from '../cast.json';
import type { Area } from './area';
import type { Character, Who } from './parts/character';

export interface Line { who: Who; text: string; }
/** The spoken lines of an area, in src/areas/<id>/script.json. Each node is a list of lines said one after the other. */
export type Script = Record<string, Line[]>;

const LETTERS_PER_SECOND = 15;
const GAP = 0.3;
/** Longest a line waits for its voice to arrive before it is shown without. */
const PATIENCE = 2.5;

/** Voice files are named after the speaker, the node and the line's place in it, starting at 1. */
export const clipName = (node: string, index: number, who: string) => `VO_${who}_${node}_${String(index + 1).padStart(2, '0')}`;

const clipUrls = import.meta.glob<string>('../areas/*/voice/*.mp3', { eager: true, query: '?url', import: 'default' });

type Voices = { clips: Map<string, AudioBuffer>; loading: Set<string> };

/** Speaks an area's lines with subtitles and voice clips, one conversation at a time. */
export class Dialogue {
  /** Shown under the player's view. Empty when nobody speaks. */
  subtitle = '';
  private voice?: AudioBuffer;
  private started = 0;

  /** Short RMS window in the current line, for faces with a mouth shape. */
  loudness(time: number) {
    if (!this.voice) return 0;
    const samples = this.voice.getChannelData(0);
    const start = Math.max(0, Math.floor((time - this.started) * this.voice.sampleRate));
    let energy = 0;
    for (let i = start; i < Math.min(start + 512, samples.length); i += 4) energy += samples[i] ** 2;
    return Math.min(1, Math.sqrt(energy / 128) * 9);
  }

  /** Suppress lip opening during low, muffled voicing and the silence before a consonant burst. */
  mouthOpening(time: number) {
    const clip = this.voice;
    if (!clip) return 0;
    const samples = clip.getChannelData(0);
    const lag = Math.max(1, Math.round(clip.sampleRate / 4800));
    const start = Math.max(lag, Math.floor((time - this.started) * clip.sampleRate));
    const end = Math.min(start + Math.round(clip.sampleRate * 0.012), samples.length);
    let energy = 0, detail = 0, count = 0;
    for (let i = start; i < end; i += lag) {
      energy += samples[i] ** 2;
      detail += (samples[i] - samples[i - lag]) ** 2;
      count++;
    }
    if (!count || energy <= 1e-8) return 0;
    const voice = Math.sqrt(energy / count) * 9;
    const clear = Math.min(1, Math.max(0, (detail / energy - 0.045) / 0.13));
    return Math.min(1, Math.max(0, (voice - 0.07) / 0.73)) * clear;
  }

  speaker: Character | null = null;
  busy = false;
  /** Where somebody who is not here is heard from, such as a telephone, and the metres at which it is as loud as it gets. */
  private devices = new Map<string, { object: Object3D; reach: number }>();
  private skipping = false;
  private silence: () => void = () => {};
  private clips = new Map<string, AudioBuffer>();
  private loading = new Set<string>();
  private voices = new WeakMap<Area, Voices>();

  /** From now on this voice comes out of a thing in the area. */
  hearFrom(who: Who, object: Object3D, reach: number) { this.devices.set(who, { object, reach }); }

  /** Starts downloading the voice clips of an area. */
  prepare(area: Area) {
    this.stop();
    this.devices.clear();
    for (const _ of this.preload(area)) { void _; }
    const { clips, loading } = this.voices.get(area)!;
    this.clips = clips;
    this.loading = loading;
  }

  /** Lets a neighboring area start downloads individually before the handoff. */
  *preload(area: Area) {
    if (this.voices.has(area)) return;
    const clips = new Map<string, AudioBuffer>(), loading = new Set<string>();
    this.voices.set(area, { clips, loading });
    const base = `../areas/${area.id}/voice/`;
    for (const [path, url] of Object.entries(clipUrls)) {
      if (!path.startsWith(base)) continue;
      const name = path.slice(base.length, -4);
      loading.add(name);
      void area.sound.load(url).then((clip) => {
        loading.delete(name);
        if (clip) clips.set(name, clip);
      });
      yield;
    }
  }

  static hasClip(area: string, name: string) {
    return `../areas/${area}/voice/${name}.mp3` in clipUrls;
  }

  /** Waits for its turn, then speaks all lines of a node. Supply a player to route the clips through a device. */
  async say(area: Area, node: string, play?: (clip: AudioBuffer) => () => void) {
    const lines = area.script[node];
    if (!lines) throw new Error(`${area.id}/script.json has no node "${node}"`);
    if (this.busy) await area.until(() => !this.busy);
    this.busy = true;
    for (const [i, { who, text }] of lines.entries()) {
      const name = clipName(node, i, who);
      // The first lines of an area can come before their voices have been downloaded.
      const patience = area.time + PATIENCE;
      if (this.loading.has(name)) await area.until(() => !this.loading.has(name) || area.time >= patience);
      const clip = this.clips.get(name);
      this.speaker = area.characters.find((c) => c.who === who) ?? null;
      this.subtitle = `${cast[who].name}: ${text}`;
      this.skipping = false;
      const device = this.devices.get(who);
      this.voice = clip;
      this.started = area.time;
      if (clip) this.silence = play ? play(clip) : device ? area.sound.speak(clip, device.object, 1, 1, device.reach) : area.sound.speak(clip, this.speaker?.head);
      const end = area.time + GAP + (clip?.duration ?? 0.8 + text.length / LETTERS_PER_SECOND);
      await area.until(() => this.skipping || area.time >= end);
      this.silence();
    }
    this.voice = undefined;
    this.speaker = null;
    this.subtitle = '';
    this.busy = false;
  }

  /**
   * Calls out the first line of a node at once, whoever is speaking: ouch! The player's own line breaks off for it. Returns
   * how many seconds it takes.
   */
  shout(area: Area, node: string): number {
    const [{ who, text }] = area.script[node];
    const clip = this.clips.get(clipName(node, 0, who));
    if (this.busy && !this.speaker) this.skip();
    if (clip) area.sound.speak(clip);
    const words = `${cast[who].name}: ${text}`;
    const seconds = clip?.duration ?? 0.8 + text.length / LETTERS_PER_SECOND;
    if (!this.busy) {
      this.subtitle = words;
      void area.wait(seconds).then(() => { if (!this.busy && this.subtitle === words) this.subtitle = ''; });
    }
    return seconds;
  }

  /**
   * One line of a node in the background, such as a radio: nobody waits for it, and its words are shown only while nobody else
   * speaks. Returns how many seconds it takes.
   */
  aside(area: Area, node: string, index: number, play: (clip: AudioBuffer) => void): number {
    const { who, text } = area.script[node][index];
    const clip = this.clips.get(clipName(node, index, who));
    if (clip) play(clip);
    const words = `${cast[who].name}: ${text}`;
    const seconds = clip?.duration ?? 0.8 + text.length / LETTERS_PER_SECOND;
    if (!this.busy) {
      this.subtitle = words;
      void area.wait(seconds).then(() => { if (this.subtitle === words) this.subtitle = ''; });
    }
    return seconds;
  }

  /** Jumps to the next line. */
  skip() { this.skipping = true; }

  /** Cuts everything off, when the area is left. */
  stop() {
    this.silence();
    this.subtitle = '';
    this.voice = undefined;
    this.speaker = null;
    this.busy = false;
  }
}
