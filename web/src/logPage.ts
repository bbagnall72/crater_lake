import type { Play } from './playLog';
import { titleOf } from './story';

/** What log-service/worker.js sends back. Players can put anything in it, so it is only ever shown as plain text. */
interface Logged extends Play { started: number; seen: number; ip: string; country: string; region: string; city: string; network: string; browser: string; }
interface Log { total: number; plays: Logged[]; you: string; }

const KEY = 'crater-lake-log-passphrase';
const PROBLEMS: Record<number, string> = {
  401: 'That is not the passphrase.',
  429: 'Too many wrong tries. Wait 15 minutes and try again.',
  503: 'The log has no passphrase yet. Add the secret LOG_PASSPHRASE in GitHub and publish again.',
};

const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const door = element<HTMLFormElement>('door');
const inside = element('inside');
const passphrase = element<HTMLInputElement>('passphrase');
const mine = element<HTMLInputElement>('mine');
let log: Log | null = null;

function make(tag: string, text = '', kind = '') {
  const e = document.createElement(tag);
  e.textContent = text;
  e.className = kind;
  return e;
}

function duration(seconds: number) {
  if (seconds < 60) return `${Math.round(seconds)} s`;
  const minutes = Math.round(seconds / 60);
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

function countryName(code: string) {
  try { return (code && new Intl.DisplayNames('en', { type: 'region' }).of(code)) || 'Unknown country'; } catch { return code; }
}

/** The first of these that fits the browser's description of itself. More telling names come first. */
const DEVICES: [RegExp, string][] = [[/Quest 3S/, 'Quest 3S'], [/Quest 3/, 'Quest 3'], [/Quest Pro/, 'Quest Pro'], [/Quest 2/, 'Quest 2'], [/Quest|OculusBrowser/, 'Quest'], [/iPhone/, 'iPhone'], [/iPad/, 'iPad'], [/Android/, 'Android'], [/Windows/, 'Windows'], [/CrOS/, 'Chromebook'], [/Macintosh/, 'Mac'], [/Linux/, 'Linux']];
const BROWSERS: [RegExp, string][] = [[/OculusBrowser/, 'Quest Browser'], [/Edg/, 'Edge'], [/OPR/, 'Opera'], [/Firefox|FxiOS/, 'Firefox'], [/SamsungBrowser/, 'Samsung Internet'], [/Chrome|CriOS/, 'Chrome'], [/Safari/, 'Safari']];
const find = (list: [RegExp, string][], agent: string) => list.find(([pattern]) => pattern.test(agent))?.[1] ?? 'unknown';

function row(p: Logged) {
  const tr = document.createElement('tr');
  const cell = (...lines: (string | HTMLElement)[]) => {
    const td = document.createElement('td');
    td.append(...lines.filter(Boolean).map((l) => (typeof l === 'string' ? make('div', l) : l)));
    tr.append(td);
  };
  const when = new Date(p.started);
  cell(when.toLocaleDateString(undefined, { dateStyle: 'medium' }), when.toLocaleTimeString(undefined, { timeStyle: 'short' }), p.playedBefore ? 'Has been here before' : 'First visit in this browser');
  cell([p.city, p.region, countryName(p.country)].filter(Boolean).join(', '), p.ip, p.network, p.cameFrom && `Came from ${p.cameFrom}`);
  cell(duration(p.vrSeconds + p.screenSeconds), p.vrSeconds ? `${duration(p.vrSeconds)} in VR` : '', p.screenSeconds ? `${duration(p.screenSeconds)} on the screen` : '');
  cell(
    ...p.areas.map((a) => make('div', `${titleOf(a.id)}: ${duration(a.seconds)}${a.done ? ', finished' : ''}${a.rate ? `, ${a.rate} frames a second` : ''}`)),
    p.ending && `Reached ending ${p.ending}`,
    p.problem && make('div', `VR problem: ${p.problem}`, 'bad'),
  );
  const device = make('div', `${find(DEVICES, p.browser)}, ${find(BROWSERS, p.browser)}`);
  device.title = p.browser;
  cell(device, `Screen ${p.screen}`, `${p.language}, ${p.timeZone}`, p.build);
  return tr;
}

function show() {
  if (!log) return;
  const { you, total } = log;
  const plays = log.plays.filter((p) => !mine.checked || p.ip !== you);
  const sum = (of: (p: Logged) => number) => plays.reduce((all, p) => all + of(p), 0);
  const different = (of: (p: Logged) => string) => new Set(plays.map(of)).size;
  const totals: [string | number, string][] = [
    [plays.length, 'plays'], [different((p) => p.ip), 'internet addresses'], [different((p) => p.country), 'countries'],
    [duration(sum((p) => p.vrSeconds + p.screenSeconds)), 'played'], [duration(sum((p) => p.vrSeconds)), 'of it in VR'], [plays.filter((p) => p.ending).length, 'reached an ending'],
  ];
  element('totals').replaceChildren(...totals.map(([value, label]) => {
    const div = make('div');
    div.append(make('b', `${value}`), label);
    return div;
  }));
  element('plays').replaceChildren(...plays.map(row));
  element('message').textContent = total > log.plays.length ? `Showing the newest ${log.plays.length} of ${total} plays.` : plays.length ? '' : 'Nobody has played yet.';
}

function lock(message = '') {
  sessionStorage.removeItem(KEY);
  log = null;
  element('plays').replaceChildren();
  door.hidden = false;
  inside.hidden = true;
  element('message').textContent = message;
}

async function open(words: string) {
  element('message').textContent = 'Opening…';
  const response = await fetch(`${__LOG_URL__}/log`, { headers: { Authorization: `Bearer ${encodeURIComponent(words)}` } }).catch(() => null);
  if (!response?.ok) return lock(response ? PROBLEMS[response.status] ?? `The log service answered with error ${response.status}.` : 'The log service cannot be reached. If it was set up only just now, try again in a few minutes.');
  log = await response.json();
  sessionStorage.setItem(KEY, words); // until this tab is closed
  passphrase.value = '';
  door.hidden = true;
  inside.hidden = false;
  show();
}

door.onsubmit = (e) => { e.preventDefault(); void open(passphrase.value); };
element('refresh').onclick = () => void open(sessionStorage.getItem(KEY) ?? '');
element('close').onclick = () => lock();
mine.onchange = show;
if (!__LOG_URL__) {
  door.hidden = true;
  element('message').textContent = 'The play log is not switched on yet. The steps are in web/log-service/README.md in the repository.';
} else {
  const known = sessionStorage.getItem(KEY);
  if (known) void open(known);
}
