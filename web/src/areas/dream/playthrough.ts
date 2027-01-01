import { Group, InstancedMesh, Matrix4, Quaternion, Vector3 } from 'three';
import type { Tester } from '../../../tests/tester';
import { moonRadius, nightMoonAt } from '../../nature/moon';
import { CUE } from './cues';
import { TITLE_FLIGHT } from './parade';

function checkInstrumentHeads(procession: Group) {
  const instruments = {
    Deer: 'french horn', Bear: 'bass drum', Fox: 'trumpet', Rabbit: 'clarinet',
    Squirrel: 'violin', Raccoon: 'banjo', Moose: 'harp', Goat: 'oboe',
    Trout: 'trombone', Salmon: 'saxophone',
    Turtle: 'concertina', Snake: 'flute', Crocodile: 'accordion', Triceratops: 'french horns', Longneck: 'alphorn',
    Pterodactyl: 'bagpipe', Heron: 'heron oboe', Owl: 'ocarina',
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

  const start = game.player.feet();
  const tent = t.area.scene.getObjectByName('Dream tent')!.position.clone();
  const checkWall = async (x: number, y: number, axis: 'x' | 'z', edge: number) => {
    await t.stick(x,y,1.8);
    const reached = game.player.feet()[axis]-tent[axis];
    await t.stick(x,y,.25);
    if (Math.abs(reached-edge) > .19 || Math.abs(game.player.feet()[axis]-tent[axis]-reached) > .015) {
      throw new Error(`The tent wall at ${axis}=${edge} did not stop the player (at ${reached})`);
    }
  };
  await checkWall(-1,0,'x',1.33);
  await checkWall(1,0,'x',-1.33);
  await t.walkTo(tent.x-1.28,start.z,.016);
  await checkWall(0,1,'z',-1.68);
  const knocks = () => game.sound.played.filter(effect => effect === 'dream_knock').length;
  const heardBefore = knocks();
  await t.run(121);
  if (knocks() < heardBefore+2 || state.music !== 0 || !phase('opening')()) {
    throw new Error('Waiting inside the tent stops the knocking or starts the score');
  }
  await t.walkTo(tent.x-1.26,start.z,.07);
  await t.select('open_dream_flap');
  await t.until('the moon turns',phase('turning'),3);
  await t.walkTo(start.x,start.z,.08);
  await checkWall(0,-1,'z',.93);
  await t.walkTo(start.x,start.z,.03);
  await t.until('the flaps close',phase('closed'),12);
  await t.run(2.9);
  if (heard('dream_lift') || !phase('closed')()) throw new Error('The tent flies before the canvas has time to settle');
  const beforeLift = game.player.feet();
  const facing = game.player.camera.getWorldDirection(new Vector3());
  await t.until('the meadow and score',phase('reveal'),6);
  await t.stick(0,1,.5);
  const afterLift = game.player.feet();
  if (Math.hypot(afterLift.x-beforeLift.x,afterLift.z-beforeLift.z) > .001 ||
    facing.angleTo(game.player.camera.getWorldDirection(new Vector3())) > .001) {
    throw new Error('The canvas lift changes the player position or fails to freeze it');
  }
  if (!heard('dream_yell') || !heard('dream_slam') || !heard('dream_lift')) throw new Error('The opening sound sequence is incomplete');

  const render = () => {
    const { player } = game;
    player.renderer.render(t.area.scene,player.camera);
    const { calls, triangles } = player.renderer.info.render;
    if (calls > 200 || triangles > 180000) throw new Error(`Dream budget exceeded at ${state.music.toFixed(1)} s: ${calls} draws and ${triangles} triangles`);
  };
  const at = (beat: number) => t.until(`the score reaches ${beat} s`,() => state.music >= beat,45);
  const named = (name: string) => t.area.scene.getObjectByName(name)!;
  const animals = (species: string) => ['', 'Mid', 'Far'].flatMap(detail => {
    const batch = named(species+detail) as InstancedMesh;
    const matrix = new Matrix4();
    return Array.from({ length: batch.count }, (_,i) => {
      batch.getMatrixAt(i,matrix);
      return new Vector3().setFromMatrixPosition(matrix);
    });
  });
  const leadingAnimals = () => [...animals('Trout'),...animals('Salmon')];
  const canoes = [named('Bev canoe'),named('Theo canoe')];
  const checkPaddlers = () => {
    for (const canoe of canoes) {
      const [right,left] = ['armR','armL'].map(name => {
        const arm = canoe.getObjectByName(name)!;
        return arm.children[0].getWorldPosition(new Vector3()).sub(arm.getWorldPosition(new Vector3())).normalize();
      });
      if (Math.abs(right.y) < .25 && Math.abs(left.y) < .25 && right.dot(left) < -.8) {
        throw new Error(`${canoe.name} shows a T-pose`);
      }
    }
  };
  checkPaddlers();
  const moon = named('Dream Moon');
  const direction = () => moon.getWorldPosition(new Vector3()).sub(game.player.head()).normalize();
  const elevations: number[] = [];
  const meteor = named('Dream meteorite');
  const course: Vector3[] = [];
  let startDistance = Infinity;
  for (const beat of [5,20,21,24,26,29,32,33,CUE.shock,40,45,58,59.5,60,61,63,70,72,72.5,73,73.5,74,74.5,80]) {
    await at(beat);
    if (beat > CUE.meteor && beat < CUE.impact) course.push(meteor.position.clone());
    if ([5,20,40].includes(beat)) elevations.push(Math.asin(direction().y));
    if (beat === CUE.shock && !heard('dream_impact')) throw new Error('The blast arrives at the wrong time');
    if (beat < CUE.shock && heard('dream_impact')) throw new Error('The blast sound overtakes the wave');
    if (beat >= 58 && beat <= 61) {
      const head = game.player.head();
      const goal = nightMoonAt(head.x,head.z,new Vector3());
      const angle = direction().angleTo(goal.clone().sub(head));
      if (!moon.visible || (beat < 60 ? angle <= .00001 : angle > .00001)) {
        throw new Error(`The moon misses its campground direction at ${beat} s`);
      }
      if (beat >= 60 && (moon.getWorldPosition(new Vector3()).distanceTo(goal) > .001 ||
        Math.abs(moon.scale.y*1.49-moonRadius) > .001)) throw new Error('The moon misses the campground distance or size');
    }
    if (beat === CUE.animals) startDistance = Math.min(...leadingAnimals().map(animal => animal.z));
    if (beat === 63) {
      const head = game.player.head();
      const place = new Matrix4();
      for (const batch of named('Dream procession').children) if (batch instanceof InstancedMesh) for (let i=0; i<batch.count; i++) {
        batch.getMatrixAt(i,place);
        if (new Vector3().setFromMatrixPosition(place).distanceTo(head) < 100) throw new Error(`${batch.name} starts too near to come out of the distance`);
      }
      if (named('Title and canoes').position.distanceTo(head) < 150) throw new Error('The title starts too near');
    }
    if (beat === 70) checkInstrumentHeads(named('Dream procession') as Group);
    if (beat >= 72) checkPaddlers();
    render();
  }
  const ways = course.slice(1).map((point,i) => point.clone().sub(course[i]).normalize());
  if (ways.length < 4 || ways.some(way => way.dot(ways[0]) < .999999)) throw new Error('The meteorite leaves its straight course');
  const [low,middle,high] = elevations;
  if (Math.abs((middle-low)/15-(high-middle)/20) > .0001 || low >= middle || middle >= high) {
    throw new Error('The moon does not rise at a steady angular speed');
  }

  const titleGroup = named('Title and canoes');
  const card = titleGroup.children[0];
  const shot = () => [card,...canoes].map(obj=>obj.getWorldPosition(new Vector3()));
  await at(TITLE_FLIGHT.flight-.2);
  if (titleGroup.visible) throw new Error('The title arrives before the animals reach the tent');
  await at(TITLE_FLIGHT.flight);
  if (!titleGroup.visible || Math.abs(titleGroup.position.z-startDistance) > .18 ||
    ![-1,1].every(side => leadingAnimals().some(animal => side*animal.x > 0 && Math.abs(animal.z) < 3))) {
    throw new Error('The title must start at the animals’ starting distance when they are on both sides');
  }
  const passing = () => animals('Turtle').find(animal => animal.x>0 && animal.z>0 && animal.z<10)!.z;
  const first = shot(), animalStart = passing();
  await at(TITLE_FLIGHT.flight+1);
  const second = shot();
  const step = second[0].clone().sub(first[0]);
  for (let i=1;i<first.length;i++) {
    if (second[i].sub(first[i]).distanceTo(step) > .00001 || first[i].z >= first[0].z) {
      throw new Error('The canoes drift relative to the title card');
    }
  }
  if (first[1].distanceTo(first[2]) < 4) throw new Error('The two canoes are not apart');
  if (step.z >= 0 || step.length() >= animalStart-passing()) throw new Error('The title and canoes catch up to the animals');

  const legs = canoes.flatMap(canoe => {
    const bones: typeof canoe[] = [];
    canoe.traverse(obj => {
      if (/^(hips|thigh|shin|foot|toe)/i.test(obj.name)) bones.push(obj);
    });
    if (bones.length < 8) throw new Error(`${canoe.name} leg bones are missing`);
    return bones;
  });
  const prior = legs.map(bone => bone.getWorldQuaternion(new Quaternion()));
  const next = new Quaternion();
  await t.run(3.6,() => {
    legs.forEach((bone,i) => {
      bone.getWorldQuaternion(next);
      const degrees = prior[i].angleTo(next)*180/Math.PI*72;
      if (degrees > 20) throw new Error(`${bone.name} turns ${degrees.toFixed(1)}° per second`);
      prior[i].copy(next);
    });
    return false;
  });
  for (const beat of [98,101,104.2]) { await at(beat); render(); }

  const crow = named('Dream crow'), pickup = named('Dream pickup');
  let secondsInView = 0;
  const giants = ['Triceratops','Longneck'].flatMap(name => ['','Mid','Far'].map(detail => named(name+detail) as InstancedMesh));
  while (state.music < CUE.crow+14) {
    const head = game.player.head();
    const delta = crow.getWorldPosition(new Vector3()).sub(head);
    if (crow.visible && delta.length() < 38 && delta.z > 0 && Math.abs(delta.x) < 5) secondsInView+=.25;
    const crowAt = crow.getWorldPosition(new Vector3());
    if (crow.visible) for (const giant of giants) for (let i=0; i<giant.count; i++) {
      const place = new Matrix4();
      giant.getMatrixAt(i,place);
      const beside = new Vector3().setFromMatrixPosition(place).sub(crowAt);
      if (Math.abs(beside.z) < 4 && Math.abs(beside.x) < 3 && crowAt.y < 7) throw new Error(`The crow flies through a ${giant.name}`);
    }
    if (state.music >= 108 && state.music < 108.25) {
      const truck = pickup.getWorldPosition(new Vector3()).sub(head);
      if (!pickup.visible || Math.abs(truck.y) > .4 || truck.length() < 6 || truck.length() > 8) {
        throw new Error('The crow does not grip its truck at eye height in front of the tent');
      }
    }
    await at(state.music+.249);
  }
  if (secondsInView < 12) throw new Error(`The crow only stays in view for ${secondsInView} s`);
  if (!heard('dream_hum')) throw new Error('The canoe birds pass in silence');
  for (const beat of [145,175,TITLE_FLIGHT.readable]) { await at(beat); render(); }
  const close = shot();
  await at(TITLE_FLIGHT.readable+5);
  if (!titleGroup.visible || close[0].distanceTo(game.player.head()) > 16 ||
    shot().some((position,i) => position.distanceTo(close[i]) > .001)) {
    throw new Error('The title does not hold close enough to read for five seconds');
  }
  await t.until('the music stops',phase('coda'),10);
  if (!heard('dream_scratch') || state.music !== CUE.end) throw new Error('The record scratch misses the end of the score');
  await t.run(11.95);
  await t.until('Wally repeats his warning',() => game.dialogue.subtitle.includes("There's something behind me."),.6);
  if (state.phase !== 'coda' || heard('dream_horn')) throw new Error('The dream ended while Wally was still facing the lake');

  look(0);
  await t.until('the mammoth aims its horn',phase('aim'),2);
  render();
  await t.until('the mammoth plays',phase('horn'),3);
  const noteAt = t.area.time;
  await t.until('the tent falls and Wally wakes',phase('done'),8);
  if (Math.abs(t.area.time-noteAt-6.39) > .12) throw new Error('The fade misses the last second of the tuba note');
  if (!heard('dream_horn') || !heard('dream_drop') || !game.progress.marked('dream.woke')) throw new Error('The dream did not complete its wake sequence');
}
