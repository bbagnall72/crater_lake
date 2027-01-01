import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';

export const sides = ['left', 'right'];
const isPart = (name) => /\.jsonl(?:\.gz)?$/i.test(name);
const poseFields = ['x', 'y', 'z', 'qx', 'qy', 'qz', 'qw'];
const repository = 'repos/bbagnall72/crater_lake';

function api(endpoint) {
  return execFileSync('gh', ['api', '--method', 'GET', repository + endpoint], { maxBuffer: 64 * 1024 * 1024 });
}

function sessions() {
  const root = JSON.parse(api('/git/trees/main'));
  const logs = root.tree.find((entry) => entry.path === 'play-logs' && entry.type === 'tree');
  if (!logs) return new Map();
  const result = JSON.parse(api('/git/trees/' + logs.sha + '?recursive=1'));
  if (result.truncated) throw new Error('GitHub truncated the play-logs tree');
  const sessions = new Map();
  for (const entry of result.tree) {
    const [date, session, file, extra] = entry.path.split('/');
    if (entry.type !== 'blob' || !file || extra || !isPart(file) ||
      !/^\d{4}-\d\d-\d\d$/.test(date) || !/^[\w-]+$/.test(session)) continue;
    const name = date + '/' + session;
    if (!sessions.has(name)) sessions.set(name, []);
    sessions.get(name).push({ file, sha: entry.sha });
  }
  return sessions;
}

export function list() {
  const found = [...sessions()].sort(([a], [b]) => b.localeCompare(a));
  return found.length ? found.map(([name, parts]) => name + '  (' + parts.length + ' parts)').join('\n') : 'No published recordings.';
}

export function get(wanted) {
  const matches = [...sessions()].filter(([name]) =>
    name === wanted || name.split('/')[1] === wanted || name.split('/')[1].slice(7) === wanted);
  if (matches.length !== 1) throw new Error(matches.length ? 'Session is ambiguous. Use the full date/session from list.' : 'Session not found. Run list.');
  const [name, parts] = matches[0];
  const folder = path.join('/tmp/play', name.split('/')[1]);
  fs.mkdirSync(folder, { recursive: true });
  for (const { file, sha } of parts) {
    const blob = JSON.parse(api('/git/blobs/' + sha));
    if (blob.encoding !== 'base64') throw new Error('Unexpected encoding for ' + file);
    const bytes = Buffer.from(blob.content, 'base64');
    decode(bytes, file); // Validate before replacing a previously downloaded part.
    fs.writeFileSync(path.join(folder, file), bytes);
  }
  return folder;
}

function decode(bytes, name) {
  const lines = (/\.gz$/i.test(name) ? gunzipSync(bytes) : bytes).toString('utf8').trim().split(/\r?\n/);
  const [header, ...rows] = lines.map((line, index) => {
    try { return JSON.parse(line); }
    catch { throw new Error(name + ':' + (index + 1) + ' is not valid JSON'); }
  });
  if (header?.version !== 1 || !header.session || !Number.isInteger(header.part) || !Array.isArray(header.columns)) {
    throw new Error(name + ' is not a version 1 recording part');
  }
  return { header, rows };
}

function readParts(input) {
  if (fs.statSync(input).isDirectory()) {
    return fs.readdirSync(input, { withFileTypes: true, recursive: true })
      .filter((entry) => entry.isFile() && isPart(entry.name))
      .map((entry) => decode(fs.readFileSync(path.join(entry.parentPath, entry.name)), entry.name));
  }
  if (!input.toLowerCase().endsWith('.zip')) return [decode(fs.readFileSync(input), input)];
  const file = path.resolve(input);
  return execFileSync('unzip', ['-Z', '-1', file], { encoding: 'utf8' }).trim().split('\n').filter(isPart)
    .map((name) => decode(execFileSync('unzip', ['-p', file, name], { maxBuffer: 32 * 1024 * 1024 }), name));
}

export function readRecording(input) {
  const parts = readParts(input).sort((a, b) => a.header.part - b.header.part);
  if (!parts.length) throw new Error('No recording parts in ' + input);
  const header = parts[0].header;
  const frames = [], events = [], visits = [];
  let visit, revision = 0, previousPart = parts[0].header.part - 1;
  const startVisit = (area) => { visit = { area, id: visits.length, frames: [] }; visits.push(visit); };
  for (const part of parts) {
    if (part.header.session !== header.session) throw new Error('Input contains several sessions. Choose one session folder.');
    if (part.header.part <= previousPart) throw new Error('Duplicate recording part ' + part.header.part);
    if (part.header.part !== previousPart + 1) { revision++; visit = undefined; }
    previousPart = part.header.part;
    if (visit?.area !== part.header.area) startVisit(part.header.area);
    const index = new Map(part.header.columns.map((field, i) => [field, i]));
    for (const row of part.rows) {
      if (!Array.isArray(row)) {
        if (row.event === 'area') startVisit(row.data);
        if (row.event === 'pageHidden' || row.event === 'pageShown') revision++;
        events.push({ ...row, area: visit.area, visit: visit.id, revision });
        continue;
      }
      const get = (key) => row[index.get(key)] ?? null;
      const pose = (prefix) => {
        const values = poseFields.map((field) => get(prefix + '.' + field));
        return values.every(Number.isFinite) ? values : null;
      };
      const area = get('area');
      if (area !== visit.area) startVisit(area);
      const frame = {
        time: get('sessionSeconds'), dt: get('frameSeconds'), number: get('frame'), area, visit: visit.id, revision,
        head: pose('head'), rig: pose('rig'),
      };
      for (const side of sides) {
        const hand = (key) => get(side + '.' + key);
        frame[side] = {
          controller: pose(side + '.controller'), drawn: pose(side + '.drawn'), heldPose: pose(side + '.held'),
        };
        for (const key of ['grip', 'trigger', 'buttons', 'near', 'pointing', 'held', 'targetGap', 'targetAngle', 'part', 'partValue', 'partGap']) {
          frame[side][key] = hand(key);
        }
      }
      frames.push(frame);
      visit.frames.push(frame);
    }
  }
  events.sort((a, b) => a.time - b.time);
  return { header, frames, events, visits };
}

export function nearest(frames, time) {
  if (!frames.length) return;
  let lo = 0, hi = frames.length - 1;
  while (lo < hi) {
    const middle = (lo + hi) >>> 1;
    if (frames[middle].time < time) lo = middle + 1;
    else hi = middle;
  }
  return lo && time - frames[lo - 1].time <= frames[lo].time - time ? frames[lo - 1] : frames[lo];
}

export const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export const cm = (value) => Number.isFinite(value) ? (value * 100).toFixed(1) + ' cm' : '—';
