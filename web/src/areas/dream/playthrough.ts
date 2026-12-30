import { Group, InstancedMesh, Vector3 } from 'three';
import type { Tester } from '../../../tests/tester';
import type { Mechanism } from '../../engine/parts/mechanism';

function checkInstrumentHeads(procession: Group) {
  const instruments = {
    Deer: 'french horn', Bear: 'bass drum', Fox: 'trumpet', Rabbit: 'clarinet',
    Squirrel: 'violin', Raccoon: 'banjo', Moose: 'harp', Goat: 'oboe',
    Trout: 'trombone', Salmon: 'saxophone',
  };
  for (const [species, instrument] of Object.entries(instruments)) {
    let visible = 0;
    for (const detail of ['', 'Mid', 'Far']) {
      const name = species + detail;
      const batch = procession.getObjectByName(name);
      if (!(batch instanceof InstancedMesh) || batch.userData.instrument !== instrument) {
        throw new Error(`${name} needs a ${instrument} head`);
      }
      const { uv, position } = batch.geometry.attributes;
      let head = 0, headFront = -Infinity, bodyFront = -Infinity, headBack = Infinity;
      for (let i = 0; i < position.count; i++) {
        const part = Math.round(uv.getX(i)*8);
        const z = position.getZ(i);
        if (part >= 6) {
          head++;
          headFront = Math.max(z,headFront);
          headBack = Math.min(z,headBack);
        } else {
          bodyFront = Math.max(z,bodyFront);
        }
      }
      if (head < 6 || headFront <= bodyFront+.05 || (!detail && headBack > bodyFront)) {
        throw new Error(`${name} is missing instrument geometry at the front of its body`);
      }
      visible += batch.count;
    }
    if (!visible) throw new Error(`${species} has no instances in the procession`);
  }
}

export default async function dreamEvents(t: Tester) {
  const { game } = t;
  const state = t.area.find<{ phase: string; music: number }>('dream_state');
  const heard = (effect: string) => game.sound.played.includes(effect as (typeof game.sound.played)[number]);
  const phase = (wanted: string) => () => state.phase === wanted;
  await (game.sound.listener.context as AudioContext).suspend();
  const look = (turn: number) => game.player.placeAt(game.player.feet(),turn);
  look(180);
  await t.until("Wally asks who's there", () => game.dialogue.subtitle.includes("Who's there?"), 12);
  if (!heard('dream_knock')) throw new Error('No knock at the tent');
  await t.quiet();

  const flap = t.area.find<Mechanism>('dream_flap_2');
  const hand = new Group();
  hand.position.copy(flap.part.getWorldPosition(new Vector3()));
  const grip = flap.grab(hand);
  for (let i=0; i<30; i++) {
    hand.position.x += .018;
    grip.update(1/72);
    await t.run(1/72);
  }
  grip.release();
  await t.until('the moon turns',phase('turning'),2);
  await t.until('the meadow and score',phase('reveal'),12);
  if (!heard('dream_yell') || !heard('dream_slam') || !heard('dream_lift')) throw new Error('The opening sound sequence is incomplete');
  await t.until('the delayed impact sound',() => heard('dream_impact'),19);
  if (state.music < 17 || state.music >= 18) throw new Error('The blast arrives at the wrong time');

  const render = () => {
    const { player } = game;
    player.renderer.render(t.area.scene,player.camera);
    const { calls, triangles } = player.renderer.info.render;
    if (calls > 200 || triangles > 180000) throw new Error(`Dream budget exceeded at ${state.music.toFixed(1)} s: ${calls} draws and ${triangles} triangles`);
  };
  render();
  for (const beat of [26,30,36,39,42,48,54]) {
    await t.until(`the lake procession reaches ${beat} s`,() => state.music >= beat,24);
    if (beat === 30) checkInstrumentHeads(t.area.scene.getObjectByName('Dream procession') as Group);
    render();
  }
  if (!heard('dream_hum')) throw new Error('The canoe birds pass in silence');
  await t.until('the music stops',phase('coda'),24);
  if (!heard('dream_scratch') || state.music !== 60) throw new Error('The record scratch misses the end of the score');
  await t.run(11.95);
  await t.until('Wally repeats his warning',() => game.dialogue.subtitle.includes("There's something behind me."),.6);
  if (state.phase !== 'coda' || heard('dream_horn')) throw new Error('The dream ended while Wally was still facing the lake');

  look(0);
  await t.until('the mammoth aims its horn',phase('aim'),2);
  render();
  await t.until('the mammoth plays',phase('horn'),3);
  const noteAt = t.area.time;
  await t.until('the tent falls and Wally wakes',phase('done'),6);
  if (Math.abs(t.area.time-noteAt-4.68) > .12) throw new Error('The fade misses the last second of the tuba note');
  if (!heard('dream_horn') || !heard('dream_drop') || !game.progress.marked('dream.woke')) throw new Error('The dream did not complete its wake sequence');
}
