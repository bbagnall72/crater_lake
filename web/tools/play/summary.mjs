import { cm, distance, nearest, sides } from './recording.mjs';

const LAG_METRES = 0.05, LAG_DEGREES = 20, LAG_SECONDS = 0.1;
const JITTER_STEP = 0.002, CALM_METRES = 0.004, CALM_DEGREES = 2, JITTER_REVERSALS = 3;
const REGRAB_SECONDS = 1, RETRY_SECONDS = 6, MARK_SECONDS = 6, FLICKER_SECONDS = 0.35;
const SLOW_SECONDS = 1 / 50, EVENT_CONTEXT = 0.25, MAX_GAP = 0.25;
const PART_EPSILON = 0.01;

const clock = (time) => time.toFixed(3).padStart(8) + 's';
const context = (row) => clock(row.time) + '  ' + row.area + '  ' + (row.hand ?? '—') + '  ' + (row.thing ?? '—');
const signedDot = (a, b) => a.reduce((sum, value, i) => sum + value * b[i], 0);
const step = (a, b) => a.slice(0, 3).map((value, i) => value - b[i]);
const angle = (a, b) => {
  const q = a.slice(3), r = b.slice(3);
  return 360 / Math.PI * Math.acos(Math.min(1, Math.abs(signedDot(q, r)) / (Math.hypot(...q) * Math.hypot(...r))));
};
const same = (a, b) => a && b && a.visit === b.visit && a.revision === b.revision;

function windowAt(rows, time, before, after) {
  let lo = 0, hi = rows.length;
  while (lo < hi) {
    const middle = (lo + hi) >>> 1;
    if (rows[middle].time < time - before) lo = middle + 1;
    else hi = middle;
  }
  const result = [];
  while (lo < rows.length && rows[lo].time <= time + after) result.push(rows[lo++]);
  return result;
}

function handRuns(frames, side) {
  const runs = [];
  let run;
  for (const frame of frames) {
    const hand = frame[side];
    const id = hand.held ?? hand.part;
    const kind = hand.held ? 'held' : 'part';
    const previous = run?.at(-1);
    if (!id) { run = null; continue; }
    if (!same(previous, frame) || frame.time - previous.time > MAX_GAP ||
      previous[side][kind] !== id || (previous[side].held ? 'held' : 'part') !== kind) {
      run = [];
      runs.push({ rows: run, id, kind, side });
    }
    run.push(frame);
  }
  return runs;
}

const peak = (previous, value) => Number.isFinite(value) ? Math.max(previous ?? 0, value) : previous;

function heldFindings(run, add, stat) {
  const { rows, side, id } = run;
  let lag, jitter, previousStep;
  const reportLag = () => {
    if (lag && lag.end.time - lag.start.time > LAG_SECONDS) {
      add(lag.start, side, id, 70 + Math.min(20, Math.max(lag.gap / LAG_METRES, lag.turn / LAG_DEGREES)),
        `held lag ${(lag.end.time - lag.start.time).toFixed(2)} s · peak ${cm(lag.gap)}, ${lag.turn.toFixed(1)}°`);
    }
    lag = undefined;
  };
  const reportJitter = () => {
    if (jitter?.reversals >= JITTER_REVERSALS) {
      add(jitter.start, side, id, 63 + Math.min(10, jitter.reversals),
        `held jitter · ${jitter.reversals} reversals while the hand was calm · peak step ${cm(jitter.step)}`);
    }
    jitter = previousStep = undefined;
  };
  rows.forEach((frame, i) => {
    const hand = frame[side];
    const dt = i ? frame.time - rows[i - 1].time : 0;
    stat.seconds += dt;
    if (Number.isFinite(hand.targetGap)) {
      stat.lagTotal += hand.targetGap * dt;
      stat.lagTime += dt;
      stat.lagSamples += hand.targetGap;
      stat.lagCount++;
    }
    const turn = (hand.targetAngle ?? 0) * 360;
    if (hand.targetGap > LAG_METRES || turn > LAG_DEGREES) {
      lag ??= { start: frame, gap: 0, turn: 0 };
      lag.end = frame;
      lag.gap = peak(lag.gap, hand.targetGap);
      lag.turn = Math.max(lag.turn, turn);
    } else reportLag();

    const previous = rows[i - 1]?.[side];
    const real = hand.controller ?? hand.drawn, last = previous?.controller ?? previous?.drawn;
    if (!real || !last || !hand.heldPose || !previous?.heldPose) return reportJitter();
    const delta = step(hand.heldPose, previous.heldPose), length = Math.hypot(...delta);
    if (distance(real, last) > CALM_METRES || angle(real, last) > CALM_DEGREES || length < JITTER_STEP) return reportJitter();
    jitter ??= { start: rows[i - 1], reversals: 0, step: 0 };
    if (previousStep && signedDot(delta, previousStep) < 0) jitter.reversals++;
    jitter.step = Math.max(jitter.step, length);
    previousStep = delta;
  });
  reportLag();
  reportJitter();
}

function partFindings(run, add, stat, events, range) {
  const { rows, id, side } = run;
  const first = rows[0], last = rows.at(-1);
  stat.seconds += last.time - first.time;
  let gap = null;
  for (const frame of rows) gap = peak(gap, frame[side].partGap);
  add(first, side, id, 35 + Math.min(29, (gap ?? 0) * 100), 'part grip · peak hand-to-grip gap ' + cm(gap));
  const release = windowAt(events, last.time, 0, MAX_GAP).find((row) =>
    same(row, last) && row.hand === side && row.data?.id === id && row.event === 'release');
  const from = rows.find((frame) => Number.isFinite(frame[side].partValue))?.[side].partValue;
  const to = last[side].partValue;
  if (!release || !Number.isFinite(from) || !Number.isFinite(to) || Math.abs(to - from) <= PART_EPSILON) return;
  const observed = to > from ? range?.max : range?.min;
  const beyond = to > from ? observed - to : to - observed;
  if (beyond > PART_EPSILON) {
    add(release, side, id, 57, `released before observed travel end · ${to} (recorded extreme ${observed})`);
  } else if (range?.min >= 0 && range?.max <= 1 && to > PART_EPSILON && to < 1 - PART_EPSILON) {
    add(release, side, id, 53, `possible early release at ${to} · assuming 0–1 travel`);
  }
}

function pointing(frames, add) {
  for (const side of sides) {
    let changes = [];
    for (const frame of frames) {
      const id = frame[side].pointing;
      const last = changes.at(-1);
      if (!id || !same(last, frame)) changes = [];
      if (!id || changes.at(-1)?.thing === id) continue;
      changes.push({ ...frame, thing: id });
      if (changes.length < 3) continue;
      const [a, b, c] = changes.slice(-3);
      if (a.thing === c.thing && c.time - b.time <= FLICKER_SECONDS) {
        add(c, side, c.thing, 52, 'pointing flicker · ' + a.thing + ' → ' + b.thing + ' → ' + c.thing);
      }
      changes.shift();
    }
  }
}

export function summarize({ header, frames, events, visits }) {
  const report = [], marks = [], slow = [], things = new Map(), releases = new Map(), retries = new Map();
  const add = (row, hand, thing, severity, text) => {
    report.push({ time: row.time, area: row.area, visit: row.visit, revision: row.revision, hand, thing, severity, text });
  };
  const thing = (row, id) => {
    const key = row.area + '/' + (id ?? '—');
    if (!things.has(key)) things.set(key, { area: row.area, id, grabs: 0, misses: 0, grabTotal: 0, grabCount: 0,
      lagTotal: 0, lagTime: 0, lagSamples: 0, lagCount: 0, seconds: 0 });
    return things.get(key);
  };
  for (const row of events) {
    const { data, hand, event } = row;
    const id = data?.id;
    const key = [row.visit, row.revision, hand, id].join('/');
    if (event === 'missedGrab') {
      const closest = [...(data ?? [])].sort((a, b) => a.distance - b.distance)[0];
      const stat = thing(row, closest?.id);
      stat.misses++;
      add(row, hand, closest?.id, 60 + Math.min(15, 1 / Math.max(0.01, (closest?.distance ?? 1) * 10)),
        'missed grab · ' + (closest ? 'nearest surface ' + cm(closest.distance) + (closest.available === false ? ' (unavailable)' : '') : 'no nearby candidate recorded'));
      if (closest) {
        const retryKey = [row.visit, row.revision, hand, closest.id].join('/');
        const prior = retries.get(retryKey);
        retries.set(retryKey, { time: row.time, count: 1 + (prior && row.time - prior.time <= RETRY_SECONDS ? prior.count : 0) });
      }
    } else if (event === 'grab') {
      const stat = thing(row, id);
      stat.grabs++;
      if (Number.isFinite(data?.distance)) { stat.grabTotal += data.distance; stat.grabCount++; }
      const retry = retries.get(key), release = releases.get(key);
      const tried = retry && row.time - retry.time <= RETRY_SECONDS ? retry.count + 1 : 1;
      add(row, hand, id, tried > 1 ? 78 + Math.min(10, tried) : 20,
        'grab · surface ' + cm(data?.distance) + (tried > 1 ? ` · tried ${tried} times before it worked` : ''));
      if (release && row.time - release.time <= REGRAB_SECONDS) {
        add(row, hand, id, 76, `let go and took again after ${(row.time - release.time).toFixed(2)} s`);
      }
      retries.delete(key);
      releases.delete(key);
    } else if (event === 'release' || event === 'slipped') {
      releases.set(key, row);
      add(row, hand, id, event === 'slipped' ? 90 : 15, event === 'slipped' ? 'slipped' : 'let go');
    } else if (event === 'touch' && id && id !== 'palm') {
      add(row, hand, id, 55 + Math.min(25, (data.speed ?? 0) * 5), `hit while held · ${data.other} at ${data.speed} m/s`);
    } else if (event === 'triggerMiss') add(row, hand, null, 54, 'trigger pressed at nothing');
    else if (event === 'triggerSelect') add(row, hand, data, 10, 'trigger selected');
    else if (event === 'mark') marks.push(row);
    else if (event === 'slowFrame' && data >= SLOW_SECONDS) slow.push(row);
  }

  const runs = sides.flatMap((side) => handRuns(frames, side));
  const ranges = new Map();
  for (const { rows, id, kind, side } of runs) {
    if (kind !== 'part') continue;
    const key = rows[0].area + '/' + id;
    const range = ranges.get(key) ?? { min: Infinity, max: -Infinity };
    for (const frame of rows) {
      const value = frame[side].partValue;
      if (!Number.isFinite(value)) continue;
      range.min = Math.min(range.min, value);
      range.max = Math.max(range.max, value);
    }
    ranges.set(key, range);
  }
  for (const run of runs) {
    const first = run.rows[0];
    const stat = thing(first, run.id);
    if (run.kind === 'held') heldFindings(run, add, stat);
    else partFindings(run, add, stat, events, ranges.get(first.area + '/' + run.id));
  }
  pointing(frames, add);

  const actions = report.filter((row) => row.hand).sort((a, b) => a.time - b.time);
  const slowKeys = new Set(slow.map((row) => row.revision + '/' + row.time));
  for (const frame of frames) {
    if (frame.dt > SLOW_SECONDS && !slowKeys.has(frame.revision + '/' + frame.time)) slow.push({ ...frame, data: frame.dt });
  }
  for (const row of slow) {
    const recent = windowAt(actions, row.time, EVENT_CONTEXT, EVENT_CONTEXT).filter((action) => same(action, row))
      .sort((a, b) => Math.abs(a.time - row.time) - Math.abs(b.time - row.time));
    const frame = nearest(visits[row.visit].frames, row.time);
    const activity = same(frame, row) && Math.abs(frame.time - row.time) <= EVENT_CONTEXT ? sides.flatMap((hand) => {
      const state = frame[hand];
      const id = state.held ?? state.part ?? state.pointing ?? state.near;
      return id ? [{ hand, thing: id, text: state.held ? 'holding' : state.part ? 'gripping' : state.pointing ? 'pointing' : 'near' }] : [];
    }) : [];
    const nearby = recent[0] ?? activity[0];
    add(row, nearby?.hand ?? null, nearby?.thing, 49 + Math.min(42, row.data * 180),
      `slow frame · ${(row.data * 1000).toFixed(1)} ms · ` +
      (recent.length ? `${nearby.text} at ${clock(nearby.time).trim()}` : nearby?.text ?? 'no nearby hand action'));
  }

  const output = [`Session ${header.session} · ${frames.length} samples · ${events.length} events`, 'Worst first'];
  for (const row of report.sort((a, b) => b.severity - a.severity || a.time - b.time)) output.push(context(row) + '  ' + row.text);
  if (!report.length) output.push('No findings.');
  for (const mark of marks) {
    output.push(context(mark) + '  mark · that felt wrong · previous 6 s');
    const prior = windowAt(actions, mark.time, MARK_SECONDS, 0);
    if (!prior.length) output.push(context(mark) + '  no hand events recorded in this window');
    for (const action of prior) output.push('  ' + context(action) + '  ' + action.text);
    for (const run of runs) {
      const first = run.rows[0], end = run.rows.at(-1);
      if (first.time > mark.time || end.time < mark.time - MARK_SECONDS) continue;
      const frame = run.rows.find((sample) => sample.time >= mark.time - MARK_SECONDS);
      output.push('  ' + context({ ...frame, hand: run.side, thing: run.id }) +
        `  ${run.kind === 'held' ? 'holding' : 'gripping'} through ${clock(Math.min(end.time, mark.time)).trim()}`);
    }
  }
  output.push('', 'Area / thing | grabs | misses | mean grab distance | mean lag | seconds held');
  for (const [key, stat] of [...things].sort(([a], [b]) => a.localeCompare(b))) {
    const lag = stat.lagTime ? stat.lagTotal / stat.lagTime : stat.lagSamples / stat.lagCount;
    output.push([key, stat.grabs, stat.misses, cm(stat.grabTotal / stat.grabCount), cm(lag), stat.seconds.toFixed(2)].join(' | '));
  }
  return output.join('\n');
}
