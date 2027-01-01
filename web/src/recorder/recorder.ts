import { Vector3, type Object3D, type Quaternion } from 'three';
import type { Game } from '../engine/game';
import type { Hand } from '../engine/hand';
import type { Handle } from '../engine/hands';
import type { Carry, Prop } from '../engine/physics';
import { columns, recordingPath, type Cell, type Header, type Row, type ToWorker } from './format';
import { metres, Samples, turns } from './samples';

export class Recorder {
  view?: XRRigidTransform | null;
  private started = performance.now();
  private header: Header;
  private hidden = false;
  private rows: Row[] = [];
  private pool: Cell[][] = [];
  private used = 0;
  private frame = 0;
  private gameTime = 0;
  private nextSample = 0;
  private lastBatch = 0;
  private partStart = 0;
  private partFrames = 0;
  private partTime = 0;
  private partHasRows = false;
  private rateFrames = 0;
  private rateTime = 0;
  rate = 'Recording';
  private nextTouch = 0;
  private names = new WeakMap<object, string>();
  private unnamed = 0;
  private sampler: Samples;

  constructor(private game: Game, private local: boolean, private send: (data: ToWorker) => void) {
    this.header = {
      version: 1, build: __BUILD__, session: crypto.randomUUID(), started: new Date().toISOString(),
      part: 1, area: game.area.id, userAgent: navigator.userAgent, frameRate: null, columns,
      units: 'Seconds; world metres; XYZW quaternions; m/s; spin in turns/s; angles in turns; button N in bit N',
    };
    this.sampler = new Samples(game, (thing) => this.name(thing));
    this.send({ kind: 'begin', session: recordingPath(this.header) });
    this.enter(game.area.id);
    if (document.hidden) this.visibility(true);
  }

  private now() { return (performance.now() - this.started) / 1000; }

  private name(thing: object): string {
    let name = this.names.get(thing);
    if (!name) {
      const tag = 'mesh' in thing ? (thing as Prop).tag || 'prop' : 'handle';
      name = this.game.area.recordingName(thing) ?? `${tag}#${++this.unnamed}`;
      this.names.set(thing, name);
    }
    return name;
  }

  enter(area: string) {
    this.names = new WeakMap();
    this.unnamed = 0;
    this.event('area', null, area);
  }

  private side(hand: Hand | Object3D | null) {
    if (!hand) return null;
    const { player } = this.game;
    if ('isObject3D' in hand) hand = player.hands.find((candidate) => candidate.hold === hand) ?? player.flatHand;
    return hand === player.flatHand ? 'right' : hand.source?.handedness ?? hand.look?.side ?? null;
  }

  event(event: string, hand: Hand | Object3D | null, data?: unknown, time = this.now()) {
    if (this.hidden) return;
    this.partHasRows = true;
    this.rows.push({ event, time: metres(time), hand: this.side(hand), data });
  }

  held(carry: Carry, centred: boolean, pinched: boolean, at: Vector3) {
    if (this.hidden) return;
    this.event('grab', carry.hand, {
      id: this.name(carry.prop), distance: this.distance(carry.prop, at), centred, pinched,
    });
  }

  grabbedPart(hand: Hand, part: Handle, from?: Prop) {
    const at = hand.hold.getWorldPosition(new Vector3());
    const distance = from ? this.distance(from, at) : metres(part.distance(at));
    this.event('grab', hand, {
      id: this.name(part), distance,
      centred: false, pinched: false,
    });
  }

  private distance(prop: Prop, at: Vector3) {
    let nearest = at.distanceTo(prop.collider.projectPoint(at, false)!.point as Vector3);
    for (const wall of prop.walls ?? []) nearest = Math.min(nearest, at.distanceTo(wall.projectPoint(at, false)!.point as Vector3));
    if (prop.head) nearest = Math.min(nearest, at.distanceTo(prop.head.projectPoint(at, false)!.point as Vector3));
    return metres(nearest);
  }

  missed(hand: Hand) {
    if (this.hidden) return;
    const at = hand.hold.getWorldPosition(new Vector3());
    const { physics, handles } = this.game.area;
    const nearest: { id: string; distance: number; available?: boolean }[] = [];
    const add = (thing: object, distance: number, available?: boolean) => {
      if (!Number.isFinite(distance) || nearest.length === 3 && distance >= nearest[2].distance) return;
      nearest.push({ id: this.name(thing), distance: metres(distance), available });
      nearest.sort((a, b) => a.distance - b.distance);
      if (nearest.length > 3) nearest.pop();
    };
    for (const prop of physics.props) add(prop, this.distance(prop, at), !prop.heavy && (!prop.held || prop.lever === 'seated'));
    for (const handle of handles) {
      const distance = handle.distance(at);
      const available = Number.isFinite(distance);
      add(handle, available ? distance : handle.distance(at, true), available);
    }
    this.event('missedGrab', hand, nearest);
  }

  goal(carry: Carry, at: Vector3, turn: Quaternion) {
    this.sampler.goal(carry, at, turn);
  }

  release(carry: Carry, slipped: boolean) {
    const velocity = carry.prop.body.linvel();
    const spin = carry.prop.body.angvel();
    this.event(slipped ? 'slipped' : 'release', carry.hand, {
      id: this.name(carry.prop),
      velocity: [velocity.x, velocity.y, velocity.z].map(metres),
      spin: [spin.x, spin.y, spin.z].map((value) => turns(value / (2 * Math.PI))),
    });
  }

  partRelease(hand: Hand, part: Handle) { this.event('release', hand, { id: this.name(part) }); }

  propEvent(event: string, hand: Object3D | null, prop: Prop) { this.event(event, hand, this.name(prop)); }

  touch(hand: Object3D, prop: Prop | undefined, other: Prop | null, surface: string, speed: number) {
    const now = this.now();
    if (this.hidden || now < this.nextTouch) return;
    this.nextTouch = now + 0.05;
    this.event('touch', hand, { id: prop ? this.name(prop) : 'palm', other: other ? this.name(other) : surface, speed: metres(speed) }, now);
  }

  snapTurn(hand: Hand, angle: number) { this.event('snapTurn', hand, turns(angle / (2 * Math.PI))); }

  mark(hand: Hand) {
    this.event('mark', hand);
    const source = hand.source;
    hand.pulse(0.6, 30);
    setTimeout(() => { if (hand.source === source) hand.pulse(0.6, 30); }, 85);
    this.game.toast('Marked');
  }

  sample(dt: number, frameTime: number) {
    this.gameTime += dt;
    if (this.hidden) return;
    const now = this.now();
    if (now - this.partStart >= 30) this.flush(now, true);
    this.frame++;
    this.partFrames++;
    this.partTime += frameTime;
    this.rateFrames++;
    this.rateTime += frameTime;
    if (this.rateTime >= 1) {
      this.rate = `Recording · ${Math.round(this.rateFrames / this.rateTime)} FPS`;
      this.game.recordingRate(this.rate);
      this.rateFrames = this.rateTime = 0;
    }
    if (frameTime > 1 / 50) this.event('slowFrame', null, metres(frameTime), now);
    const { player, sack } = this.game;
    let active = false;
    if (player.flat) active = this.busy(player.flatHand);
    else {
      for (const hand of player.hands) if (this.busy(hand)) { active = true; break; }
      if (!active) for (const hand of player.hands) {
        if (hand.source && hand.hold.visible && (player.inReach(hand) || (sack.open && sack.at(hand.hold)))) {
          active = true;
          break;
        }
      }
    }
    if (active || now >= this.nextSample) {
      const row = this.pool[this.used] ?? (this.pool[this.used] = new Array<Cell>(columns.length).fill(null));
      this.sampler.write(row, now, this.gameTime, frameTime, this.frame, this.view);
      this.used++;
      this.rows.push(row);
      this.partHasRows = true;
      this.nextSample = active ? now + 1 / 12 : Math.max(now, this.nextSample + 1 / 12);
    }
    if (now - this.lastBatch >= 1) this.flush(now);
  }

  private busy(hand: Hand) {
    const buttons = hand.source?.gamepad?.buttons;
    return hand.gripping || !!(hand.carrying || hand.grip || hand.target || hand.nearControl)
      || (buttons?.[0]?.value ?? 0) > 0 || (buttons?.[1]?.value ?? 0) > 0
      || !!(buttons?.[0]?.pressed || buttons?.[1]?.pressed);
  }

  private flush(time: number, close = false) {
    if (this.rows.length || close && this.partHasRows) {
      this.header.frameRate = this.partTime > 0 ? Math.round(this.partFrames / this.partTime) : null;
      this.send({ kind: 'rows', header: this.header, rows: this.rows, local: this.local, close });
      this.rows.length = this.used = 0;
    }
    this.lastBatch = time;
    if (close && this.partHasRows) {
      this.header.part++;
      this.partStart = time;
      this.header.area = this.game.area.id;
      this.partTime = this.partFrames = 0;
      this.partHasRows = false;
    }
  }

  visibility(hidden: boolean) {
    if (hidden === this.hidden) return;
    if (hidden) {
      this.event('pageHidden', null);
      this.flush(this.now(), true);
    } else {
      this.partStart = this.now();
      this.header.area = this.game.area.id;
      this.rateFrames = this.rateTime = 0;
    }
    this.hidden = hidden;
    if (!hidden) this.event('pageShown', null);
  }

  finish() {
    this.flush(this.now(), true);
    this.send({ kind: 'finish', session: recordingPath(this.header) });
  }
}
