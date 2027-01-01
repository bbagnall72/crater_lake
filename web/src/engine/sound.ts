import type { GroundKind } from './footsteps';
import { AudioListener, PositionalAudio, Vector3, type Object3D } from 'three';

/** Stand-in sound effects made from tones and noise, so that the prototype needs no recordings. */
const EFFECTS = {
  click: { noise: 0.25, tone: 900, end: 500, seconds: 0.05 },
  thud: { noise: 0.5, tone: 110, end: 50, seconds: 0.18 },
  creak: { noise: 0.1, tone: 180, end: 260, seconds: 0.35 },
  crack: { noise: 0.9, tone: 300, end: 80, seconds: 0.3 },
  crash: { noise: 1, tone: 80, end: 30, seconds: 0.9 },
  /** A thread or a hinge that gives way. */
  squeak: { noise: 0.12, tone: 620, end: 980, seconds: 0.16 },
  tick: { noise: 0.3, tone: 1500, end: 1100, seconds: 0.03 },
  scribble: { noise: 0.2, tone: 2400, end: 1900, seconds: 0.25 },
  good: { noise: 0, tone: 520, end: 1040, seconds: 0.35 },
  bad: { noise: 0, tone: 240, end: 150, seconds: 0.3 },
  twang: { noise: 0.1, tone: 420, end: 180, seconds: 0.3 },
  ring: { noise: 0, tone: 1250, end: 1250, seconds: 0.7 },
  /** Metal on wood, on metal, and wood on wood. */
  chop: { noise: 0.8, tone: 190, end: 80, seconds: 0.2 },
  hit_wood: { noise: 0.7, tone: 160, end: 90, seconds: 0.15 },
  split: { noise: 0.9, tone: 260, end: 70, seconds: 0.35 },
  clang: { noise: 0.2, tone: 1700, end: 1500, seconds: 0.4 },
  boards: { noise: 0.6, tone: 140, end: 70, seconds: 0.3 },
  /** A nail that is being pulled, and the moment it lets go. */
  pry: { noise: 0.1, tone: 700, end: 1100, seconds: 0.3 },
  pry_off: { noise: 0.6, tone: 500, end: 120, seconds: 0.5 },
  pull: { noise: 0.3, tone: 1300, end: 900, seconds: 0.04 },
  hood_open: { noise: 0.5, tone: 300, end: 120, seconds: 0.2 },
  hood_shut: { noise: 0.8, tone: 100, end: 45, seconds: 0.4 },
  /** The tailgate: its handle, when it comes down, when it hangs flat, and when it is pushed shut. */
  tailgate_handle: { noise: 0.5, tone: 700, end: 300, seconds: 0.08 },
  tailgate_groan: { noise: 0.2, tone: 300, end: 380, seconds: 0.4 },
  tailgate_down: { noise: 0.7, tone: 120, end: 50, seconds: 0.3 },
  tailgate_shut: { noise: 0.8, tone: 130, end: 50, seconds: 0.25 },
  /** The handle on the inside of a door lets the lock go. */
  latch: { noise: 0.5, tone: 900, end: 300, seconds: 0.08 },
  door_open: { noise: 0.4, tone: 400, end: 200, seconds: 0.12 },
  window_motor: { noise: 0.25, tone: 190, end: 220, seconds: 1.0 },
  mirror_motor: { noise: 0.18, tone: 450, end: 490, seconds: 0.5 },
  window_stop: { noise: 0.34, tone: 220, end: 110, seconds: 0.09 },
  central_lock: { noise: 0.48, tone: 390, end: 115, seconds: 0.13 },
  door_shut: { noise: 0.7, tone: 110, end: 50, seconds: 0.25 },
  /** What small things sound like when they fall: a full tin, a plate, a steel tool, and a pillow. */
  can: { noise: 0.3, tone: 900, end: 600, seconds: 0.2 },
  dish: { noise: 0.15, tone: 2100, end: 1900, seconds: 0.25 },
  tool: { noise: 0.25, tone: 1900, end: 1700, seconds: 0.25 },
  pillow: { noise: 0.7, tone: 120, end: 70, seconds: 0.2 },
  drawer_open: { noise: 0.5, tone: 220, end: 180, seconds: 0.4 },
  drawer_shut: { noise: 0.6, tone: 150, end: 60, seconds: 0.2 },
  /** A metal cap on its thread, and the moment it comes off. */
  lid_turn: { noise: 0.3, tone: 1200, end: 1000, seconds: 0.06 },
  lid: { noise: 0.3, tone: 1500, end: 1100, seconds: 0.12 },
  /** Thin steel that slides through a tube. */
  dipstick: { noise: 0.3, tone: 1300, end: 2200, seconds: 0.3 },
  /** A wind chime in a light, a fair and a strong wind, and when somebody runs into it. */
  chime_low_1: { noise: 0, tone: 1760, end: 1760, seconds: 2 },
  chime_low_2: { noise: 0, tone: 1560, end: 1560, seconds: 2 },
  chime_low_3: { noise: 0, tone: 1980, end: 1980, seconds: 2 },
  chime_medium_1: { noise: 0, tone: 1760, end: 1760, seconds: 3 },
  chime_medium_2: { noise: 0, tone: 1560, end: 1560, seconds: 3 },
  chime_medium_3: { noise: 0, tone: 1980, end: 1980, seconds: 3 },
  chime_high_1: { noise: 0.1, tone: 1760, end: 1980, seconds: 3 },
  chime_high_2: { noise: 0.1, tone: 1980, end: 1760, seconds: 3 },
  chime_wild_1: { noise: 0.4, tone: 2100, end: 1700, seconds: 2 },
  chime_wild_2: { noise: 0.4, tone: 1900, end: 2200, seconds: 2 },
  cricket_1: { noise: 0, tone: 4300, end: 4300, seconds: 0.4 },
  cricket_2: { noise: 0, tone: 4500, end: 4500, seconds: 0.4 },
  cricket_3: { noise: 0, tone: 4800, end: 4800, seconds: 0.4 },
  cricket_4: { noise: 0, tone: 5400, end: 5400, seconds: 0.4 },
  crow_1: { noise: 0.4, tone: 900, end: 700, seconds: 0.4 },
  crow_2: { noise: 0.4, tone: 950, end: 700, seconds: 0.4 },
  raven: { noise: 0.4, tone: 500, end: 400, seconds: 0.4 },
  geese: { noise: 0.2, tone: 500, end: 650, seconds: 0.4 },
  blackbird: { noise: 0.1, tone: 2600, end: 3400, seconds: 0.8 },
  robin_1: { noise: 0, tone: 2400, end: 3000, seconds: 0.4 },
  robin_2: { noise: 0, tone: 3000, end: 2400, seconds: 0.4 },
  chipmunk_1: { noise: 0.1, tone: 3200, end: 2600, seconds: 0.1 },
  chipmunk_2: { noise: 0.1, tone: 3600, end: 3000, seconds: 0.1 },
  squirrel_1: { noise: 0.5, tone: 1500, end: 1100, seconds: 0.3 },
  squirrel_2: { noise: 0.5, tone: 1700, end: 1300, seconds: 0.3 },
  squirrel_3: { noise: 0.5, tone: 1400, end: 1200, seconds: 0.3 },
  crow_3: { noise: 0.4, tone: 850, end: 650, seconds: 0.4 },
  /** A whole flock, and one of them that flies up. */
  crows: { noise: 0.5, tone: 900, end: 650, seconds: 1.5 },
  wings: { noise: 0.8, tone: 300, end: 200, seconds: 0.4 },
  chickadee: { noise: 0, tone: 3800, end: 3200, seconds: 0.5 },
  cardinal_1: { noise: 0, tone: 3000, end: 2000, seconds: 0.6 },
  cardinal_2: { noise: 0, tone: 2800, end: 2100, seconds: 0.6 },
  wood_thrush: { noise: 0, tone: 2300, end: 3100, seconds: 0.8 },
  blue_jay: { noise: 0.3, tone: 2200, end: 1700, seconds: 0.4 },
  woodpecker: { noise: 0.7, tone: 700, end: 600, seconds: 0.4 },
  /** A felled trunk that is dragged over the ground, goes over an edge and hits what is below. */
  log_slide: { noise: 0.8, tone: 90, end: 70, seconds: 2 },
  log_crash: { noise: 1, tone: 90, end: 35, seconds: 1.5 },
  log_hit: { noise: 0.9, tone: 110, end: 45, seconds: 0.6 },
  log_splash: { noise: 0.9, tone: 400, end: 120, seconds: 1.2 },
  rocks_fall: { noise: 0.9, tone: 160, end: 80, seconds: 2 },
  /** These go on for as long as they are wanted: see `Area.loop`. */
  wind_trees: { noise: 1, tone: 120, end: 110, seconds: 5 },
  river_far: { noise: 1, tone: 90, end: 85, seconds: 5 },
  engine_idle: { noise: 0.4, tone: 60, end: 58, seconds: 1.4 },
  /** The calm air behind everything outdoors, in place of the noise of `ambience('wind')`. */
  wind_calm: { noise: 1, tone: 120, end: 110, seconds: 5 },
  tyres_dirt: { noise: 1, tone: 140, end: 120, seconds: 2 },
  /** The relay of the hazard lights, and a push button that stays in, and comes out again. */
  hazard_on: { noise: 0.4, tone: 1100, end: 900, seconds: 0.03 },
  hazard_off: { noise: 0.4, tone: 800, end: 700, seconds: 0.03 },
  switch_in: { noise: 0.4, tone: 700, end: 400, seconds: 0.05 },
  switch_out: { noise: 0.4, tone: 600, end: 900, seconds: 0.05 },
  splash: { noise: 0.7, tone: 500, end: 200, seconds: 0.5 },
  engine: { noise: 0.4, tone: 70, end: 55, seconds: 1.4 },
  pulse: { noise: 0.35, tone: 34, end: 58, seconds: 6 },
} as const;

/**
 * Recordings that only one area needs: src/sounds/<area>/<effect>.mp3. They are downloaded when the player comes there
 * (`area.recordings`), and until then they are silent.
 */
const LOCAL = [
  'dream_score', 'dream_knock', 'dream_slam', 'dream_lift', 'dream_yell',
  'dream_impact', 'dream_scratch', 'dream_drone', 'dream_hum', 'dream_horn', 'dream_drop',
  'water_lap_1', 'water_lap_2', 'water_lap_3', 'water_lap_4', 'water_lap_5', 'water_lap_6', 'water_lap_7', 'water_lap_8', 'water_lap_9', 'water_lap_10', 'water_lap_11',
  'fire_pop_1', 'fire_pop_2', 'fire_pop_3', 'fire_pop_4', 'fire_pop_5', 'fire_pop_6', 'fire_pop_7', 'fire_pop_8', 'fire_pop_9', 'fire_pop_10',
  'frog_green_1', 'frog_green_2', 'frog_green_3', 'frog_green_4', 'frog_green_5', 'frog_green_6', 'frog_green_7', 'frog_leopard_1', 'frog_leopard_2', 'frog_leopard_3', 'frog_gray_1', 'frog_peeper_1', 'frog_peeper_2', 'frog_peeper_3', 'frog_peeper_4', 'frog_peeper_5', 'frog_toad_1', 'frog_toad_2', 'frog_toad_3',
  'stove_latch', 'stove_door',
  'bag_rustle', 'bag_thud', 'book_lift', 'bulb_tink',
  'flush_toilet', 'flush_urinal', 'dock_creak_1', 'dock_creak_2', 'dock_creak_3', 'dock_creak_4', 'dock_creak_5',
  'till_key_1', 'till_key_2', 'till_key_3', 'till_open', 'till_shut', 'camper_song', 'valleys_promise', 'chickadee_2', 'chickadee_3', 'chickadee_4', 'chipmunk_3', 'chipmunk_4', 'chipmunk_5', 'chipmunk_6',
  'cooling_1', 'cooling_2', 'cooling_3', 'cooling_4', 'cooling_5', 'cooling_6', 'cooling_7', 'cooling_8', 'coyote_1',
  'coyote_2', 'crow_4', 'crow_5', 'crow_6', 'crow_7', 'crow_8', 'crow_9', 'desk_bell', 'dove_1', 'dove_2', 'dove_3',
  'camp_radio_program', 'fire', 'flag', 'gull_1', 'gull_2', 'gull_3', 'gull_4', 'hermit_thrush', 'horseshoe_1',
  'horseshoe_2', 'lake_hum', 'lamp_buzz', 'loon_1', 'loon_2', 'loon_3', 'nuthatch', 'owl_1', 'owl_2',
  'owl_3', 'owl_4', 'owl_5', 'owl_6', 'pileated', 'pine_warbler', 'plank_break_1', 'plank_break_2', 'radio_off', 'radio_on', 'screen_door_open',
  'screen_door_shut_1', 'screen_door_shut_2', 'song_sparrow_1', 'song_sparrow_2', 'splash_1', 'splash_2', 'squirrel_4',
  'squirrel_5', 'squirrel_6', 'squirrel_7', 'squirrel_8', 'swing_1', 'swing_2', 'swing_3', 'tap_water', 'vireo_1',
  'fridge_start', 'fridge_run', 'fridge_stop', 'freezer_start', 'freezer_run', 'freezer_stop',
  'pickup_idle', 'pickup_low', 'pickup_mid', 'pickup_start',
  'vireo_2', 'vireo_3', 'warbler_1', 'warbler_2', 'white_throat_1',
  'bottle_1', 'bottle_2', 'bottle_3', 'generator',
  'gust_trees_strong', 'gust_trees_long', 'gust_trees_short', 'gust_trees_soft', 'gust_house_strong', 'gust_house_whine', 'gust_house_soft', 'gust_wires_long', 'gust_wires_strong', 'gust_wires_soft',
  'wind_wheat_1', 'wind_wheat_2', 'wind_wheat_3',
  'white_throat_2', 'white_throat_3', 'white_throat_4', 'wind_leaves_1', 'wind_leaves_2',
] as const;
export type StepTake = `step_${GroundKind}_${1 | 2 | 3 | 4}`;
export type CreakTake = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
export type Effect = keyof typeof EFFECTS | (typeof LOCAL)[number] | StepTake | `board_${'load' | 'release'}_${CreakTake}` | 'chair_drop';

/** Recordings that take the place of a stand-in: src/sounds/<effect>.mp3. Where they come from is in src/sounds/CREDITS.md. */
const FILES = import.meta.glob<string>('../sounds/*.mp3', { eager: true, query: '?url', import: 'default' });
const LOCAL_FILES = import.meta.glob<string>('../sounds/*/*.mp3', { eager: true, query: '?url', import: 'default' });
const RECORDED = Object.fromEntries(Object.entries({ ...FILES, ...LOCAL_FILES }).map(([path, url]) => [path.match(/([^/]+)\.mp3$/)![1], url])) as Partial<Record<Effect, string>>;
const filesOf = (folder: string) => Object.keys(LOCAL_FILES).filter((path) => path.includes(`/sounds/${folder}/`)).map((path) => LOCAL_FILES[path]);

/** `wind` is the default outdoors. `hum` is machinery. Loudness goes from 0 to 1. */
export type Ambience = 'wind' | 'hum' | 'water' | 'cave' | 'none';
const AMBIENCES: Record<Exclude<Ambience, 'none'>, { filter: number; wobble: number; tone?: number }> = {
  wind: { filter: 420, wobble: 0.12 },
  water: { filter: 1400, wobble: 0.5 },
  cave: { filter: 130, wobble: 0.07 },
  hum: { filter: 90, wobble: 0.2, tone: 55 },
};

/** A recording that goes on and on. Set it as often as you like; at 0 it is silent. It starts once it has been downloaded. */
export interface Loop {
  set(loud: number, pitch?: number, wall?: number): void;
  stop(): void;
}
/** Seconds at most in which the end of a loop runs into its beginning. */
const SEAM = 1;
/** How much louder the recording of calm air is played than the noise it takes the place of. */
const CALM_LOUD = 1.6;

/** Metres at which voices and most sounds are as loud as they get. */
const REACH = 4;
/** A sound that goes on is not played while it is quieter than this where the player is. */
const FAINT = 0.035;
/** What sounds in the open. Under a roof it is muffled. */
const OUTDOORS = /^(wind|gust|waves|water_lap|dock|boat|frog_|river|chime|flag$|fire(?:$|_)|camper_song|camp_radio_program|cricket|owl|loon|coyote|gull|splash_|crow|raven|geese|blackbird|robin|chipmunk|squirrel|chickadee|cardinal|wood|blue_jay|white_throat|song_sparrow|pine_warbler|warbler|vireo|hermit|nuthatch|dove|pileated|lake_hum)/;
/** Behind closed walls: the highest tones that still come through, and how loud. */
const INDOORS = { tone: 520, loud: 0.3 };

export class Sound {
  readonly listener = new AudioListener();
  private context = this.listener.context as AudioContext;
  private noise = this.makeNoise();
  private bed: { kind: Ambience; gain: GainNode; stop: () => void } | null = null;
  private clips = new Map<string, AudioBuffer>();
  private loops = new Map<Effect, AudioBuffer>();
  private ambientGain = this.context.createGain();
  private outside = this.makeOutside();
  /** How many effects have been played, for tests. */
  played: Effect[] = [];

  constructor() {
    this.ambientGain.connect(this.listener.getInput());
    for (const url of Object.values(FILES)) void this.load(url);
  }

  /** Downloads the recordings of one area. Use `Area.recordings`, which lets go of them when the player leaves. */
  fetch(folder: string) { for (const _ of this.fetchSteps(folder)) { void _; } }

  *fetchSteps(folder: string) {
    for (const url of filesOf(folder)) {
      void this.load(url);
      yield;
    }
  }
  forget(folder: string) {
    for (const url of filesOf(folder)) this.clips.delete(url);
    for (const effect of LOCAL) this.loops.delete(effect);
  }

  /** Browsers only allow sound after a click or a tap. */
  wake() {
    void this.context.resume().catch(() => {});
  }

  /**
   * `pitch` 2 is an octave up and `loud` 1 is as loud as it gets. `reach` is how many metres away it is still as loud as that;
   * twice as far away it is half as loud. Returns a function that stops it, which only recordings need.
   */
  play(effect: Effect, from?: Object3D, pitch = 1, loud = 1, reach = REACH, control?: (gain: AudioParam) => void, rolloff = 1, wall = 0): () => void {
    this.played.push(effect);
    if (this.context.state !== 'running') return () => {};
    const recording = this.clips.get(RECORDED[effect] ?? '');
    if (recording) return this.speak(recording, from, pitch, loud, reach, OUTDOORS.test(effect), control, rolloff, wall);
    if (!(effect in EFFECTS)) return () => {};
    const { noise, tone, end, seconds } = EFFECTS[effect as keyof typeof EFFECTS];
    const now = this.context.currentTime;
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.5 * loud, now + Math.min(0.02, seconds / 5) + (seconds > 3 ? 1.5 : 0));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
    const note = this.context.createOscillator();
    note.type = seconds > 0.5 ? 'sawtooth' : 'triangle';
    note.frequency.setValueAtTime(tone * pitch, now);
    note.frequency.exponentialRampToValueAtTime(end * pitch, now + seconds);
    const hiss = this.context.createBufferSource();
    hiss.buffer = this.noise;
    hiss.loop = true;
    const [noteGain, hissGain, filter] = [this.context.createGain(), this.context.createGain(), this.context.createBiquadFilter()];
    noteGain.gain.value = 0.5 * (1 - noise * 0.6);
    hissGain.gain.value = noise * 0.6;
    filter.frequency.value = Math.max(300, tone * 4);
    note.connect(noteGain).connect(gain);
    hiss.connect(filter).connect(hissGain).connect(gain);
    this.output(gain, from, seconds, undefined, OUTDOORS.test(effect));
    for (const source of [note, hiss]) {
      source.start(now);
      source.stop(now + seconds);
    }
    return () => {};
  }

  /** 0 in the open, 1 inside a house with everything shut. Use `Area.shelter`. */
  shelter(part: number) {
    const now = this.context.currentTime;
    this.outside.filter.frequency.setTargetAtTime(20000 * (INDOORS.tone / 20000) ** part, now, 0.12);
    this.outside.gain.gain.setTargetAtTime(1 - (1 - INDOORS.loud) * part, now, 0.12);
  }

  sleepQuiet(part: number, silent = false) {
    this.ambientGain.gain.setTargetAtTime(1 - (silent ? 1 : 0.85) * part, this.context.currentTime, 0.12);
  }

  /** A short inhale and a longer, softer exhale. */
  breath() {
    if (this.context.state !== 'running') return;
    const now = this.context.currentTime;
    const source = this.context.createBufferSource();
    const filter = this.context.createBiquadFilter();
    const gain = this.context.createGain();
    source.buffer = this.noise;
    filter.frequency.value = 490;
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.13, now + 0.33);
    gain.gain.linearRampToValueAtTime(0.008, now + 0.49);
    gain.gain.linearRampToValueAtTime(0.08, now + 0.72);
    gain.gain.linearRampToValueAtTime(0, now + 1.14);
    source.connect(filter).connect(gain).connect(this.listener.getInput());
    source.start();
    source.stop(now + 1.14);
  }

  private makeOutside() {
    const [filter, gain] = [this.context.createBiquadFilter(), this.context.createGain()];
    filter.frequency.value = 20000;
    filter.connect(gain).connect(this.ambientGain);
    return { filter, gain };
  }

  /** A sound with a place in the world. */
  private placed(from: Object3D, reach: number, outdoors: boolean, rolloff = 1) {
    const place = new PositionalAudio(this.listener);
    place.setRefDistance(reach);
    place.setRolloffFactor(rolloff);
    if (outdoors) {
      place.gain.disconnect();
      place.gain.connect(this.outside.filter);
    }
    from.add(place);
    return place;
  }

  ambience(kind: Ambience, loudness = 0.25) {
    if (this.bed?.kind !== kind) {
      const old = this.bed;
      this.bed = null;
      if (old) {
        old.gain.gain.setTargetAtTime(0, this.context.currentTime, 0.4);
        setTimeout(old.stop, 2000);
      }
      if (kind !== 'none') this.bed = this.startBed(kind);
    }
    this.bed?.gain.gain.setTargetAtTime(loudness, this.context.currentTime, 0.5);
  }

  /** Downloads a voice clip. Resolves to null when it is missing, so a missing clip never stops the game. */
  async load(url: string): Promise<AudioBuffer | null> {
    const known = this.clips.get(url);
    if (known) return known;
    try {
      const clip = await this.context.decodeAudioData(await (await fetch(url)).arrayBuffer());
      this.clips.set(url, clip);
      return clip;
    } catch {
      return null;
    }
  }

  /** Plays a voice clip, from a character when one is given. Returns a function that stops it. */
  speak(clip: AudioBuffer, from?: Object3D, pitch = 1, loud = 1, reach = REACH, outdoors = false, control?: (gain: AudioParam) => void, rolloff = 1, wall = 0): () => void {
    if (this.context.state !== 'running') return () => {};
    const source = this.context.createBufferSource();
    source.buffer = clip;
    source.playbackRate.value = pitch;
    const gain = this.context.createGain();
    gain.gain.value = loud * (1 - 0.76 * wall);
    control?.(gain.gain);
    source.connect(gain);
    this.output(gain, from, clip.duration / pitch, reach, outdoors, rolloff, wall);
    source.start();
    return () => { try { source.stop(); } catch { /* already over */ } };
  }

  /** A piece of music, everywhere at once. Its clock starts when the recording does. */
  song(effect: Effect) {
    const url = RECORDED[effect] ?? '';
    const context = this.context;
    const clips = this.clips;
    let playing: { gain: GainNode; source: AudioBufferSourceNode; start: number; loud: number } | null = null;
    let stopped = false;
    return {
      get duration() { return clips.get(url)?.duration; },
      get elapsed() { return playing ? context.currentTime - playing.start : null; },
      get running() { return context.state === 'running'; },
      set: (loud: number) => {
        if (stopped) return false;
        const clip = context.state === 'running' && clips.get(url);
        if (!playing && clip) {
          const [gain, source] = [this.context.createGain(), this.context.createBufferSource()];
          gain.gain.value = loud;
          source.buffer = clip;
          source.connect(gain).connect(this.listener.getInput());
          const start = context.currentTime;
          source.start(start);
          this.played.push(effect);
          playing = { gain, source, start, loud };
        }
        if (playing && playing.loud !== loud) {
          playing.gain.gain.setTargetAtTime(loud, context.currentTime, 0.35);
          playing.loud = loud;
        }
        return !!playing;
      },
      stop: (fade = .2) => {
        stopped = true;
        if (!playing) return;
        const { gain, source } = playing;
        if (fade) gain.gain.setTargetAtTime(0, context.currentTime, fade);
        source.stop(context.currentTime + (context.state === 'running' ? fade * 5 : 0));
        playing = null;
      },
    };
  }

  /** A positioned recording with one attack, a sustain region, and a release after the loop. */
  heldRecording(url: string, from: Object3D, loop: [number, number], reach: number, loud: number) {
    let clip: AudioBuffer | null = null;
    let current: AudioBufferSourceNode | null = null;
    const voices = new Set<AudioBufferSourceNode>();
    let stopped = false;
    void this.load(url).then((recording) => { clip = recording; });
    return {
      set: (held: boolean) => {
        if (!held) {
          if (current) current.loop = false;
          current = null;
        } else if (!stopped && !current && clip && this.context.state === 'running') {
          const source = this.context.createBufferSource();
          const place = this.placed(from, reach, true);
          Object.assign(source, { buffer: clip, loop: true, loopStart: loop[0], loopEnd: loop[1] });
          place.setVolume(loud);
          place.setNodeSource(source);
          voices.add(source);
          current = source;
          source.onended = () => {
            voices.delete(source);
            place.disconnect();
            place.removeFromParent();
          };
          source.start();
        }
      },
      stop: () => {
        stopped = true;
        for (const source of voices) source.stop();
        current = null;
      },
    };
  }

  /** Use `Area.loop`, which stops it when the player leaves. Without a recording there is nothing to hear. */
  loop(effect: Effect, from?: Object3D, reach = REACH, fade?: number, rolloff = 1): Loop {
    let playing: { gain: GainNode; source: AudioBufferSourceNode; place?: PositionalAudio; filter?: BiquadFilterNode } | null = null;
    let stopped = false;
    let lastGain = NaN, lastPitch = NaN, lastWall = NaN;
    const start = (wall: number) => {
      const clip = this.context.state === 'running' && this.seamless(effect);
      if (!clip) return null;
      const [gain, source] = [this.context.createGain(), this.context.createBufferSource()];
      gain.gain.value = 0;
      Object.assign(source, { buffer: clip, loop: true });
      source.connect(gain);
      let place: PositionalAudio | undefined;
      let filter: BiquadFilterNode | undefined;
      if (from) {
        place = this.placed(from, reach, OUTDOORS.test(effect), rolloff);
        if (rolloff !== 1) {
          filter = this.context.createBiquadFilter();
          filter.frequency.value = this.throughWall(wall);
          place.setFilter(filter);
        }
        place.setNodeSource(gain as unknown as AudioBufferSourceNode);
      } else gain.connect(OUTDOORS.test(effect) ? this.outside.filter : this.listener.getInput());
      source.start();
      return { gain, source, place, filter };
    };
    const [here, ears] = [new Vector3(), new Vector3()];
    /** Whether it is so far away that nobody hears it. Then it is not played at all: each one that plays costs processor time. */
    const lost = (loud: number) => {
      if (loud <= 0) return true;
      if (!from) return false;
      from.getWorldPosition(here);
      this.listener.getWorldPosition(ears);
      return (loud * reach) / (reach + rolloff * Math.max(0, here.distanceTo(ears) - reach)) < (playing ? FAINT : FAINT * 1.3);
    };
    const end = () => {
      if (!playing) return;
      const { gain, source, place } = playing;
      playing = null;
      lastGain = lastPitch = lastWall = NaN;
      gain.gain.setTargetAtTime(0, this.context.currentTime, fade ?? 0.15);
      source.stop(this.context.currentTime + (fade ? fade * 6 : 1));
      source.onended = () => { place?.disconnect(); place?.removeFromParent(); gain.disconnect(); };
    };
    return {
      set: (loud, pitch = 1, wall = 0) => {
        if (!stopped && lost(loud)) return end();
        if (stopped || !(playing ??= start(wall))) return;
        const gain = loud * (1 - 0.76 * wall);
        if (gain === lastGain && pitch === lastPitch && wall === lastWall) return;
        const now = this.context.currentTime;
        if (gain !== lastGain) playing.gain.gain.setTargetAtTime(gain, now, fade ?? 0.1);
        if (wall !== lastWall) playing.filter?.frequency.setTargetAtTime(this.throughWall(wall), now, 0.09);
        if (pitch !== lastPitch) playing.source.playbackRate.setTargetAtTime(pitch, now, 0.1);
        lastGain = gain;
        lastPitch = pitch;
        lastWall = wall;
      },
      stop: () => {
        stopped = true;
        end();
      },
    };
  }

  /** The recording with its end faded into its beginning, so that no seam is heard. */
  private seamless(effect: Effect): AudioBuffer | null {
    const made = this.loops.get(effect);
    if (made) return made;
    const clip = this.clips.get(RECORDED[effect] ?? '');
    if (!clip) return null;
    const seam = Math.floor(Math.min(SEAM, clip.duration / 4) * clip.sampleRate);
    const long = clip.length - seam;
    const loop = this.context.createBuffer(clip.numberOfChannels, long, clip.sampleRate);
    const angle = Math.PI / (2 * seam);
    const sinStep = Math.sin(angle), cosStep = Math.cos(angle);
    for (let channel = 0; channel < clip.numberOfChannels; channel++) {
      const from = clip.getChannelData(channel);
      const to = loop.getChannelData(channel);
      to.set(from.subarray(0, long));
      // Advance the equal-power fade by one sample with a fixed rotation.
      let sin = 0, cos = 1;
      for (let i = 0; i < seam; i++) {
        to[i] = from[i] * sin + from[long + i] * cos;
        const nextSin = sin * cosStep + cos * sinStep;
        cos = cos * cosStep - sin * sinStep;
        sin = nextSin;
      }
    }
    this.loops.set(effect, loop);
    return loop;
  }

  private throughWall(wall: number) { return 20000 * (165 / 20000) ** wall; }

  /** Sends a sound to the ears directly or, with `from`, from a place in the world. */
  private output(gain: GainNode, from: Object3D | undefined, seconds: number, reach = 2, outdoors = false, rolloff = 1, wall = 0) {
    if (!from) {
      gain.connect(outdoors ? this.outside.filter : this.listener.getInput());
      return;
    }
    const place = this.placed(from, reach, outdoors, rolloff);
    if (wall) {
      const filter = this.context.createBiquadFilter();
      filter.frequency.value = this.throughWall(wall);
      place.setFilter(filter);
    }
    from.updateWorldMatrix(true, false);
    place.setNodeSource(gain as unknown as AudioBufferSourceNode);
    place.updateMatrixWorld(true);
    setTimeout(() => {
      place.disconnect();
      place.removeFromParent();
    }, seconds * 1000 + 300);
  }

  private startBed(kind: Exclude<Ambience, 'none'>) {
    const { filter, wobble, tone } = AMBIENCES[kind];
    const gain = this.context.createGain();
    gain.gain.value = 0;
    const calm = kind === 'wind' && RECORDED.wind_calm;
    if (calm) {
      // A real recording: noise that rises and falls sounds like a machine.
      const [source, louder] = [this.context.createBufferSource(), this.context.createGain()];
      louder.gain.value = CALM_LOUD;
      source.loop = true;
      source.connect(louder).connect(gain).connect(this.outside.filter);
      let over = false;
      void this.load(calm).then((clip) => {
        if (!clip || over) return;
        source.buffer = this.seamless('wind_calm');
        source.start(0, Math.random() * clip.duration * 0.5);
      });
      return { kind, gain, stop: () => { over = true; if (source.buffer) source.stop(); gain.disconnect(); } };
    }
    const hiss = this.context.createBufferSource();
    hiss.buffer = this.noise;
    hiss.loop = true;
    const pass = this.context.createBiquadFilter();
    pass.frequency.value = filter;
    // Noise played so slowly that it wanders: it rises and falls, but never at the same interval.
    const sway = this.context.createBufferSource();
    sway.buffer = this.noise;
    sway.loop = true;
    sway.playbackRate.value = (wobble * 2.5) / this.context.sampleRate;
    const swayGain = this.context.createGain();
    swayGain.gain.value = filter * 0.5;
    sway.connect(swayGain).connect(pass.frequency);
    hiss.connect(pass).connect(gain).connect(this.ambientGain);
    const sources: AudioScheduledSourceNode[] = [hiss, sway];
    if (tone) {
      const note = this.context.createOscillator();
      note.frequency.value = tone;
      note.connect(gain);
      sources.push(note);
    }
    sources.forEach((s) => s.start());
    return { kind, gain, stop: () => { sources.forEach((s) => s.stop()); gain.disconnect(); } };
  }

  private makeNoise() {
    const buffer = this.context.createBuffer(1, this.context.sampleRate * 3, this.context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }
}

export { EFFECTS, FILES, RECORDED, filesOf, OUTDOORS, AMBIENCES };
