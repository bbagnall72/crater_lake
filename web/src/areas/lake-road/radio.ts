import { PositionalAudio } from 'three';
import type { Area } from '../../engine/area';
import type { TruckScreen } from '../../truck/screen';

const FM = 'Now: Loud Guitars';
/** Seconds that the screen shows the radio after the knob was turned or something new came on. */
const SHOWN = 10;
/** Metres from the radio at which it is as loud as it was set: in the cab, and for whoever stands outside. */
const [INSIDE, OUTSIDE] = [0.8, 2.6];
const TUNING_SECONDS = 4;
const tracks = {
  fm: new URL('../../sounds/lake-road/radio/fm.mp3', import.meta.url).href,
  tuning: new URL('../../sounds/lake-road/radio/tuning.mp3', import.meta.url).href,
  slow: new URL('../../sounds/lake-road/radio/am.mp3', import.meta.url).href,
  deep: new URL('../../sounds/lake-road/radio/am_deep.mp3', import.meta.url).href,
  lights: new URL('../../sounds/lake-road/radio/am_lights.mp3', import.meta.url).href,
};
/** What the old station plays, over and over, and what its announcer says after each song. */
const AM = [
  { track: 'slow', title: 'Hold Me at the Rim', after: 'break_1' },
  { track: 'deep', title: 'Nineteen Hundred Feet Deep', after: 'break_2' },
  { track: 'lights', title: 'Lights on the Rim', after: 'break_3' },
] as const;

/** The amplifier belongs to the dashboard, including the announcers and the interference. */
export class Radio {
  volume = 0.5;
  program: 'fm_intro' | 'fm' | 'tuning' | 'weather' | 'am' | 'break' = 'fm_intro';
  powered = false;
  private displayUntil = 0;
  /** Which song of the old station. */
  song = 0;
  private signedOff = false;
  private speaking = 0;
  private media = new Audio();
  private standby = new Audio();
  private queued: keyof typeof tracks | null = null;
  private selected: keyof typeof tracks | null = null;
  private playing = false;
  private voices = new Set<AudioBufferSourceNode>();
  private tuningSince = 0;
  private place: PositionalAudio;
  private music: GainNode;
  private speech: GainNode;
  private signoff: GainNode;
  private lowCut: BiquadFilterNode;
  private highCut: BiquadFilterNode;
  /** The cab round it, for whoever stands outside. */
  private walls: BiquadFilterNode;

  constructor(private area: Area, private screen: TruckScreen) {
    this.place = new PositionalAudio(area.sound.listener);
    this.place.setRefDistance(INSIDE);
    screen.parent!.add(this.place);
    const context = this.place.context;
    this.music = context.createGain();
    this.speech = context.createGain();
    this.signoff = context.createGain();
    this.lowCut = context.createBiquadFilter();
    this.lowCut.type = 'highpass';
    this.highCut = context.createBiquadFilter();
    this.highCut.Q.value = 0.5;
    const output = context.createGain();
    for (const player of [this.media, this.standby]) {
      player.preload = 'auto';
      player.addEventListener('ended', () => {
        if (player !== this.media) return;
        this.playing = false;
        if (this.program === 'am') void this.between();
      });
      context.createMediaElementSource(player).connect(this.music);
    }
    this.music.connect(output);
    this.preload('fm');
    this.speech.connect(this.lowCut);
    this.signoff.connect(this.lowCut);
    this.lowCut.connect(this.highCut).connect(output);
    this.walls = context.createBiquadFilter();
    this.walls.frequency.value = 20000;
    output.connect(this.walls);
    this.place.setNodeSource(this.walls as unknown as AudioScheduledSourceNode);
    area.onLeave(() => {
      for (const voice of this.voices) voice.stop();
      for (const player of [this.media, this.standby]) {
        player.pause();
        player.removeAttribute('src');
        player.load();
      }
      this.place.disconnect();
      this.place.removeFromParent();
    });
    area.register('truck_radio', this);
  }

  setVolume(value: number) {
    const wasOn = this.volume > 0;
    this.volume = value < 0.001 ? 0 : value;
    this.displayUntil = this.area.time + SHOWN;
    if (this.powered && wasOn && !this.volume && !this.signedOff && this.past) {
      this.signedOff = true;
      void this.announce('radio_off', this.signoff);
    }
  }

  resumeAM() {
    this.program = 'am';
    this.powered = true; // the map has already returned
  }

  async introduce() {
    await this.announce('fm_intro');
    if (this.program === 'fm_intro') this.program = 'fm';
  }

  async retune() {
    this.program = 'tuning';
    this.tuningSince = this.area.time;
    await this.area.wait(TUNING_SECONDS);
    this.program = 'weather';
    await this.announce('weather');
    this.program = 'am';
    await this.area.say('radio_year');
  }

  /** The old station is on. */
  private get past() { return this.program === 'weather' || this.program === 'am' || this.program === 'break'; }

  /** After a song the announcer talks, in the background, and then the next one comes. While the radio is off nothing goes on. */
  private async between() {
    const { after } = AM[this.song];
    this.program = 'break';
    await this.announce(after, this.speech, true);
    this.song = (this.song + 1) % AM.length;
    this.displayUntil = this.area.time + SHOWN;
    this.program = 'am';
  }

  update(powered: boolean, fade: number, seated: boolean) {
    const { time } = this.area;
    // The screen belongs to the map. The radio takes it when it comes on, while its people speak, and when it changes by itself.
    if ((powered && !this.powered) || this.speaking || this.program === 'tuning') this.displayUntil = time + SHOWN;
    this.powered = powered;
    const now = this.place.context.currentTime;
    const tune = this.program === 'tuning';
    const { past } = this;
    const level = powered ? this.volume ** 1.2 * fade : 0;
    this.music.gain.setTargetAtTime(level * (tune ? 0.82 : 0.65), now, 0.045);
    this.speech.gain.setTargetAtTime(level * (this.program === 'break' ? 0.75 : 0.95), now, 0.035);
    this.signoff.gain.setTargetAtTime(powered ? 0.19 * fade : 0, now, 0.035);
    this.lowCut.frequency.value = past ? 390 : 125;
    this.highCut.frequency.value = past ? 2550 : 6200;
    this.place.setRefDistance(seated ? INSIDE : OUTSIDE);
    this.walls.frequency.setTargetAtTime(seated ? 20000 : 2100, now, 0.2);

    const track = tune ? 'tuning' : past ? AM[this.song].track : 'fm';
    if (track !== this.selected && level > 0) {
      this.media.pause();
      this.playing = false;
      this.selected = track;
      if (this.queued === track) {
        [this.media, this.standby] = [this.standby, this.media];
        this.queued = null;
      } else {
        this.media.src = tracks[track];
      }
      this.media.loop = track === 'fm';
      if (tune) this.media.currentTime = this.area.time - this.tuningSince;
    }
    if (tune) this.preload('slow');
    else if (this.program === 'am' && this.selected === track) this.preload(AM[(this.song + 1) % AM.length].track);

    const play = !!level && this.selected === track && this.place.context.state === 'running' &&
      (tune || this.program === 'am' || this.program === 'fm');
    if (play !== this.playing) {
      this.playing = play;
      if (play) void this.media.play().catch(() => {});
      else this.media.pause();
    }

    const show = seated && time < this.displayUntil;
    const volume = show ? Math.round(this.volume * 100) : -1;
    const station = show ? (tune ? '—' : past ? '580 AM' : '98.7 FM') : '';
    const onAir = tune ? 'Tuning…' : this.program === 'weather' ? 'Crater Lake weather' : this.program === 'break' ? 'Back in a moment' : past ? AM[this.song].title : FM;
    const title = !show ? '' : this.volume ? onAir : 'Radio off';
    const sweep = Math.floor((this.area.time - this.tuningSince) * 8) * 0.175;
    const needle = tune && show && this.volume ? Math.round(2 + 36 * Math.abs(sweep % 2 - 1)) : 20;
    if (volume !== this.screen.volume || station !== this.screen.station || title !== this.screen.title || needle !== this.screen.needle) {
      this.screen.show(volume, station, title, needle);
    }
  }

  private preload(track: keyof typeof tracks) {
    if (this.queued === track) return;
    this.standby.src = tracks[track];
    this.queued = track;
  }

  private async announce(node: string, gain = this.speech, pauseWhenOff = false) {
    this.speaking++;
    const { dialogue } = this.area.game;
    for (let i = 0; i < this.area.script[node].length; i++) {
      if (pauseWhenOff && (!this.powered || !this.volume)) await this.area.until(() => this.powered && this.volume > 0);
      const captionAfter = node === 'radio_off' && dialogue.busy;
      const seconds = dialogue.aside(this.area, node, i, (clip) => this.voice(clip, gain));
      // The one-off sign-off is audible at once. Hold its caption until Wally's line is readable.
      if (captionAfter) void this.area.until(() => !dialogue.busy).then(() => {
        dialogue.aside(this.area, node, i, () => {});
      });
      await this.area.wait(seconds + (i + 1 < this.area.script[node].length ? 0.3 : 0));
    }
    this.speaking--;
  }

  private voice(clip: AudioBuffer, gain: GainNode) {
    const source = gain.context.createBufferSource();
    source.buffer = clip;
    source.connect(gain);
    this.voices.add(source);
    source.onended = () => {
      this.voices.delete(source);
      source.disconnect();
    };
    source.start();
  }
}
