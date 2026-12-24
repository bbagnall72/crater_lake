// Checks the play log from end to end: the service runs on this computer, the game reports to it, the log page reads it.
// Not part of "npm test", because it downloads Cloudflare's tool the first time.
import { spawn } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

const PORT = 5273;
const SERVICE = 'http://127.0.0.1:8797';
const ORIGIN = `http://localhost:${PORT}`;
const PASSPHRASE = 'four wörds & 100% $HOME';
process.env.LOG_URL = SERVICE; // before vite reads its settings
const { launch } = await import('./lib.mjs');

const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'log-test-'));
const envFile = path.join(folder, 'secrets.env');
fs.writeFileSync(envFile, `LOG_PASSPHRASE='${PASSPHRASE.replace('$', '\\$')}'\nORIGINS=${ORIGIN}\n`);
const wrangler = fs.readFileSync('log-service/publish.mjs', 'utf8').match(/'(wrangler@[\d.]+)'/)[1];
const service = spawn('npx', ['--yes', wrangler, 'dev', '--port', '8797', '--ip', '127.0.0.1', '--persist-to', folder, '--env-file', envFile], {
  cwd: 'log-service', detached: true, env: { ...process.env, WRANGLER_SEND_METRICS: 'false' },
});
let output = '';
service.stdout.on('data', (d) => { output += d; });
service.stderr.on('data', (d) => { output += d; });
process.on('exit', () => { try { process.kill(-service.pid); } catch { /* stopped already */ } });
for (let i = 0; !(await fetch(SERVICE).catch(() => null)); i++) {
  if (i > 120) { console.log(output); process.exit(1); }
  await new Promise((r) => setTimeout(r, 1000));
}

const { open, check, finish } = await launch(PORT);
const read = (words, headers = {}) => fetch(`${SERVICE}/log`, { headers: { Authorization: `Bearer ${encodeURIComponent(words)}`, ...headers } });
const post = (body, origin = ORIGIN) => fetch(`${SERVICE}/play`, { method: 'POST', body, headers: { Origin: origin } }).then((r) => r.status);
const id = () => crypto.randomUUID();

// The game reports what is played.
const page = await open('?area=roadside', 960, 600);
check('the start page says that play is logged', await page.isVisible('#logged'));
let plays = (await (await read(PASSPHRASE)).json()).plays;
check('opening the page is not a play', plays.length === 0, `${plays.length}`);
await page.click('#flat');
await page.waitForTimeout(3000);
await page.evaluate(() => { for (const f of ['pulse.seen', 'truck.fixed']) window.game.progress.set(f); });
await page.waitForTimeout(500);
await page.evaluate(() => { void window.game.jump('motel'); });
await page.waitForFunction('window.game.area.id === "motel"');
await page.waitForTimeout(1500);
await page.keyboard.press('Escape');
await page.waitForTimeout(500);
const log = await (await read(PASSPHRASE)).json();
const [play] = log.plays;
check('one play is one line', log.plays.length === 1, JSON.stringify(play));
check('it has the areas, and only what was really played is finished', JSON.stringify(play?.areas.map((a) => [a.id, a.done])) === '[["roadside",true],["motel",false]]');
check('it has the time, address, country and browser', play?.screenSeconds >= 2 && !!play.ip && !!play.country && /Chrome/.test(play.browser));

// The service refuses what it should.
check('no passphrase, no log', (await read('')).status === 401);
check('messages from other pages are refused', (await post(JSON.stringify({ id: id() }), 'https://example.com')) === 403);
check('nonsense is refused', (await post('{')) === 400 && (await post('null')) === 400 && (await post('{"id":"1"}')) === 400);
check('large messages are refused', (await post(JSON.stringify({ id: id(), build: 'x'.repeat(20000) }))) === 413);
const nasty = '<img src=x onerror="window.broken = true">';
check('unknown fields are dropped', (await post(JSON.stringify({ id: id(), problem: nasty, cameFrom: nasty, extra: 'extra!', areas: [{ id: nasty, seconds: 'x' }, null] }))) === 204
  && !(await (await read(PASSPHRASE)).text()).includes('extra!'));

// The log page.
const viewer = await open('', 1280, 720);
await viewer.click('text=Play log');
await viewer.fill('#passphrase', 'wrong words');
await viewer.click('#door button');
await viewer.waitForFunction('document.getElementById("message").textContent.includes("not the passphrase")');
check('a wrong passphrase shows nothing', !(await viewer.isVisible('#inside')));
await viewer.fill('#passphrase', PASSPHRASE);
await viewer.click('#door button');
await viewer.waitForSelector('#plays tr');
const shown = await viewer.innerText('#plays');
check('the log page lists the plays', (await viewer.locator('#plays tr').count()) === 2 && shown.includes('Roadside and abandoned house') && shown.includes('finished'), shown);
check('what players send stays plain text', !(await viewer.evaluate('window.broken')) && shown.includes('<img'));
await viewer.screenshot({ path: 'tests/out/log.png' });
await viewer.click('#mine');
check('own plays can be hidden', (await viewer.locator('#plays tr').count()) === 0);
await page.reload();
await page.waitForFunction('!document.getElementById("flat").disabled');
await page.screenshot({ path: 'tests/out/start.png' });

// Guessing. Two wrong tries were used above.
const codes = await Promise.all(Array.from({ length: 12 }, () => read('guess').then((r) => r.status)));
check('guessing stops after eight wrong tries', codes.filter((c) => c === 401).length === 6 && codes.filter((c) => c === 429).length === 6, codes.join(' '));
check('after that even the right words have to wait', (await read(PASSPHRASE)).status === 429);
let accepted = 0;
for (let i = 0; i < 70; i++) if ((await post(JSON.stringify({ id: id() }))) === 204) accepted++;
check('one address cannot fill the log', accepted === 58, `${accepted}`);
await finish(/status of 401/);
