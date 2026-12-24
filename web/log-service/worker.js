/*
 * The play log. The game posts what was played to /play, and the log page reads everything from /log with the
 * passphrase. The internet address and place come from Cloudflare, never from the game, so a player cannot fake them.
 * Anyone can post to /play, so everything that arrives is checked, cut to size and counted.
 */
import { DurableObject } from 'cloudflare:workers';

const HOUR = 3600e3;
const KEEP = 365 * 24 * HOUR;
const MOST_BYTES = 16_000;
const MOST_ROWS = 1000; // sent to the log page
const PLAYS_PER_HOUR = 60; // from one address
const PLAYS_PER_DAY = 3000; // from everyone
const WRONG_TRIES = 8; // from one address
const TRY_AGAIN_AFTER = HOUR / 4;

const text = (value, most = 80) => (typeof value === 'string' ? value.slice(0, most) : '');
const number = (value, most = 1e6) => (Number.isFinite(value) ? Math.min(most, Math.max(0, Math.round(value))) : 0);

/** Keeps only what is known, so that nobody can store anything else here. */
function clean(play) {
  return {
    build: text(play.build),
    vrSeconds: number(play.vrSeconds),
    screenSeconds: number(play.screenSeconds),
    areas: (Array.isArray(play.areas) ? play.areas : []).slice(0, 30).map((a) => ({
      id: text(a?.id, 30), seconds: number(a?.seconds), done: a?.done === true, rate: number(a?.rate, 500),
    })),
    ending: text(play.ending, 1),
    playedBefore: play.playedBefore === true,
    problem: text(play.problem, 200),
    language: text(play.language, 40),
    timeZone: text(play.timeZone, 60),
    screen: text(play.screen, 40),
    cameFrom: text(play.cameFrom, 200),
  };
}

/** One home connection usually has a whole block of IPv6 addresses, so those count as one. */
const connection = (ip) => (ip.includes(':') ? ip.split(':').slice(0, 4).join(':') : ip);

export class Store extends DurableObject {
  constructor(state, env) {
    super(state, env);
    this.sql = state.storage.sql;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS plays (id TEXT PRIMARY KEY, started INTEGER, seen INTEGER, ip TEXT, connection TEXT, place TEXT, play TEXT);
      CREATE INDEX IF NOT EXISTS plays_started ON plays (started);
      CREATE TABLE IF NOT EXISTS wrong (connection TEXT, at INTEGER);
    `);
  }

  /** The game sends the whole play every time, so a message that got lost does no harm. */
  async save(id, ip, place, play) {
    const now = Date.now();
    const known = this.sql.exec('UPDATE plays SET seen = ?, play = ? WHERE id = ?', now, play, id).rowsWritten;
    if (known) return true;
    const from = connection(ip);
    const [{ day, hour }] = this.sql.exec(
      'SELECT count(*) AS day, count(CASE WHEN started > ? AND connection = ? THEN 1 END) AS hour FROM plays WHERE started > ?', now - HOUR, from, now - 24 * HOUR,
    ).toArray();
    if (day >= PLAYS_PER_DAY || hour >= PLAYS_PER_HOUR) return false;
    this.sql.exec('INSERT INTO plays VALUES (?, ?, ?, ?, ?, ?, ?)', id, now, now, ip, from, place, play);
    if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(now + 24 * HOUR);
    return true;
  }

  /** Once a day as long as there are plays: what is older than a year goes, also when nobody visits any more. */
  async alarm() {
    const now = Date.now();
    this.sql.exec('DELETE FROM plays WHERE started < ?', now - KEEP);
    this.sql.exec('DELETE FROM wrong WHERE at < ?', now - TRY_AGAIN_AFTER);
    const [{ left }] = this.sql.exec('SELECT count(*) AS left FROM plays').toArray();
    if (left) await this.ctx.storage.setAlarm(now + 24 * HOUR);
  }

  /** Counting and reading happen in one go, so that many guesses at the same time do not slip through. */
  read(ip, allowed) {
    const now = Date.now();
    const from = connection(ip);
    this.sql.exec('DELETE FROM wrong WHERE at < ?', now - TRY_AGAIN_AFTER);
    const [{ tries }] = this.sql.exec('SELECT count(*) AS tries FROM wrong WHERE connection = ?', from).toArray();
    if (tries >= WRONG_TRIES) return { status: 429 };
    if (!allowed) {
      this.sql.exec('INSERT INTO wrong VALUES (?, ?)', from, now);
      return { status: 401 };
    }
    const [{ total }] = this.sql.exec('SELECT count(*) AS total FROM plays').toArray();
    const plays = this.sql.exec('SELECT started, seen, ip, place, play FROM plays ORDER BY started DESC LIMIT ?', MOST_ROWS).toArray()
      .map(({ started, seen, ip, place, play }) => ({ started, seen, ip, ...JSON.parse(place), ...JSON.parse(play) }));
    return { status: 200, total, plays };
  }
}

async function same(a, b) {
  const [x, y] = await Promise.all([a, b].map((s) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))));
  return crypto.subtle.timingSafeEqual(x, y);
}

async function answer(request, env) {
  const { pathname } = new URL(request.url);
  const ip = request.headers.get('CF-Connecting-IP') ?? 'unknown';
  const store = env.STORE.get(env.STORE.idFromName('all'));

  if (pathname === '/play' && request.method === 'POST') {
    if (!env.ORIGINS.split(' ').includes(request.headers.get('Origin'))) return [403];
    if (Number(request.headers.get('Content-Length')) > MOST_BYTES) return [413];
    const body = await request.text();
    if (body.length > MOST_BYTES) return [413];
    let play;
    try { play = JSON.parse(body); } catch { return [400]; }
    if (!/^[0-9a-f-]{36}$/.test(play?.id)) return [400];
    const { country, region, city, asOrganization } = request.cf ?? {};
    const place = { country: text(country), region: text(region), city: text(city), network: text(asOrganization), browser: text(request.headers.get('User-Agent'), 300) };
    return [(await store.save(play.id, ip, JSON.stringify(place), JSON.stringify(clean(play)))) ? 204 : 429];
  }

  if (pathname === '/log' && request.method === 'GET') {
    const passphrase = env.LOG_PASSPHRASE?.trim();
    if (!passphrase) return [503];
    // Encoded by the page, because a header cannot hold every letter.
    let given = '';
    try { given = decodeURIComponent(request.headers.get('Authorization')?.replace('Bearer ', '') ?? ''); } catch { /* counts as wrong */ }
    const { status, ...log } = await store.read(ip, await same(given.trim(), passphrase));
    return [status, status === 200 ? { ...log, you: ip } : undefined];
  }
  return [404];
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin');
    const headers = new Headers({ 'Cache-Control': 'no-store', Vary: 'Origin' });
    if (env.ORIGINS.split(' ').includes(origin)) {
      headers.set('Access-Control-Allow-Origin', origin);
      headers.set('Access-Control-Allow-Headers', 'Authorization');
      headers.set('Access-Control-Max-Age', '86400');
    }
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    const [status, body] = await answer(request, env);
    if (body) headers.set('Content-Type', 'application/json');
    return new Response(body ? JSON.stringify(body) : null, { status, headers });
  },
};
