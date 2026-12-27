import type { Area, V3 } from '../engine/area';
import type { Effect } from '../engine/sound';

export const range = (low: number, high: number) => low + Math.random() * (high - low);

interface Caller {
  at: V3;
  calls: Effect[];
  seconds: number;
  rest: [number, number];
  loud: number;
  reach: number;
  earshot: number;
  bouts?: boolean;
}

/** Fixed callers share a local voice limit and stop immediately when approached. */
export function shyCalls(area: Area, callers: Caller[], limit: number) {
  const voices = callers.map((caller) => ({
    ...caller, place: area.group(caller.at), pitch: range(0.92, 1.09),
    next: range(1, 12), until: 0, stop: undefined as (() => void) | undefined,
    hidden: false, resume: 0, left: 0, last: undefined as Effect | undefined,
  }));
  area.onUpdate(() => {
    const now = area.time;
    const feet = area.game.player.feet();
    for (const voice of voices) {
      const distance = Math.hypot(feet.x - voice.at[0], feet.z - voice.at[2]);
      if (distance <= 2.4) {
        voice.stop?.();
        voice.stop = undefined;
        voice.until = 0;
        voice.hidden = true;
        voice.left = 0;
        continue;
      }
      if (voice.hidden) {
        voice.hidden = false;
        voice.next = voice.resume = now + range(4, 20);
      }
      if (now >= voice.until) voice.stop = undefined;
      if (distance > voice.earshot || now < voice.next) continue;
      // One that was startled comes back in its time, also when enough others are calling.
      if (!voice.resume && voices.filter((v) => v.until > now).length >= limit) continue;
      voice.resume = 0;
      const fresh = voice.calls.filter((call) => call !== voice.last);
      const choices = fresh.length ? fresh : voice.calls;
      const call = voice.last = choices[Math.floor(range(0, choices.length))];
      voice.stop = area.sound.play(call, voice.place, voice.pitch, voice.loud, voice.reach);
      voice.until = now + voice.seconds / voice.pitch;
      if (!voice.left) voice.left = voice.bouts ? Math.floor(range(1, 6)) : 1;
      voice.next = voice.until + (--voice.left ? range(0.3, 2.1) : range(...voice.rest));
      if (!voice.left && voice.bouts && Math.random() < 0.32) {
        const neighbour = voices.find((v) => v !== voice && v.calls === voice.calls && !v.hidden &&
          v.until <= now && v.resume <= now && v.next > now + 4 && v.place.position.distanceTo(voice.place.position) < 12);
        if (neighbour) neighbour.next = voice.until + range(0.5, 2);
      }
    }
  });
}
