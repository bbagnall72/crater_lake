// Hands tasks to GPT (OpenAI's Codex, signed in with a ChatGPT plan), several at the same time. See README.md here.
import { execFileSync, spawn } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

const WEB = path.resolve(import.meta.dirname, '../..');
const REPO = path.dirname(WEB);
const JOBS = process.env.GPT_JOBS ?? '/tmp/gpt';
const CODEX = path.join(os.homedir(), '.codex');
const AT_ONCE = Number(process.env.GPT_AT_ONCE) || 1; // one after the other, or all are cut off when the 5-hour allowance ends

const git = (dir, ...args) => execFileSync('git', args, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const shell = (dir, command) => execFileSync('bash', ['-c', command], { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const folder = (name) => path.join(JOBS, name);
const read = (name) => JSON.parse(fs.readFileSync(path.join(folder(name), 'job.json'), 'utf8'));
const write = (name, job) => fs.writeFileSync(path.join(folder(name), 'job.json'), JSON.stringify(job, null, 1));
const jobs = () => (fs.existsSync(JOBS) ? fs.readdirSync(JOBS).filter((name) => fs.existsSync(path.join(folder(name), 'job.json'))) : []);
const stop = (text) => { console.error(text); process.exit(1); };

/** Installs Codex when it is missing and starts the sign-in when nobody is signed in. */
function setup() {
  try { execFileSync('codex', ['--version'], { stdio: 'ignore' }); } catch { shell(WEB, 'npm install -g @openai/codex'); }
  fs.mkdirSync(CODEX, { recursive: true, mode: 0o700 });
  const config = path.join(CODEX, 'config.toml');
  if (!fs.existsSync(config)) fs.writeFileSync(config, 'cli_auth_credentials_store = "file"\n');
  try {
    execFileSync('codex', ['login', 'status'], { stdio: 'ignore' });
    console.log('Signed in.');
  } catch {
    console.log('Not signed in. Run in the background: codex login --device-auth');
  }
}

/** A copy of the project as it is on main, on no branch, with its own packages. */
function copy(name) {
  const tree = path.join(folder(name), 'copy');
  git(REPO, 'fetch', '-q', 'origin', 'main');
  fs.mkdirSync(folder(name), { recursive: true });
  git(REPO, 'worktree', 'add', '-q', '--detach', tree, 'origin/main');
  if (!fs.existsSync(path.join(WEB, 'node_modules'))) shell(WEB, 'npm ci');
  shell(WEB, `cp -r node_modules "${tree}/web/node_modules"`);
  return tree;
}

/** One turn of GPT in the copy of a task. Everything it does goes to log.jsonl; only the report comes back. */
function turn(name, text, pictures = []) {
  const job = read(name);
  // Lines like "model: gpt-6.2-sol" and "effort: high" in the text hold until another one says otherwise.
  job.model = text.match(/^model: (\S+)$/m)?.[1] ?? job.model ?? 'gpt-6.2-sol';
  job.effort = text.match(/^effort: (\S+)$/m)?.[1] ?? job.effort ?? 'low';
  const tree = path.join(folder(name), 'copy');
  const report = path.join(folder(name), 'report.md');
  fs.rmSync(report, { force: true });
  const args = ['exec', ...(job.thread ? ['resume', job.thread] : []), '--json', '-o', report,
    '-c', 'sandbox_mode="workspace-write"', '-c', 'sandbox_workspace_write.network_access=true', '-c', 'approval_policy="never"',
    '-c', 'project_doc_max_bytes=0', // CLAUDE.md and the like are for whoever hands out the work
    // Every call reads the whole talk again, which was three quarters of the cost: sum it up before it grows long.
    '-c', 'model_auto_compact_token_limit=80000', '-c', 'tool_output_token_limit=5000',
    '-m', job.model, '-c', `model_reasoning_effort="${job.effort}"`,
    ...pictures.flatMap((picture) => ['-i', picture]), '-'];
  const began = Date.now();
  return new Promise((done) => {
    const log = fs.createWriteStream(path.join(folder(name), 'log.jsonl'), { flags: 'a' });
    const child = spawn('codex', args, { cwd: tree, env: { ...process.env, PORT_SHIFT: String(job.shift) } });
    let [rest, trouble] = ['', ''];
    child.stdout.on('data', (data) => {
      log.write(data);
      const lines = (rest + data).split('\n');
      rest = lines.pop();
      for (const line of lines) {
        let event;
        try { event = JSON.parse(line); } catch { continue; }
        if (event.type === 'thread.started') { job.thread = event.thread_id; write(name, job); }
        if (event.type === 'turn.completed') for (const [key, count] of Object.entries(event.usage ?? {})) job.tokens[key] = (job.tokens[key] ?? 0) + count;
        if (event.type === 'turn.failed' || event.type === 'error') trouble = event.error?.message ?? event.message ?? line;
      }
    });
    child.stderr.on('data', (data) => log.write(JSON.stringify({ stderr: String(data) }) + '\n'));
    child.stdin.end(text);
    child.on('close', (code) => {
      log.end();
      job.cut = !!code; // `go` goes on with it
      job.minutes += (Date.now() - began) / 60000;
      write(name, job);
      const said = fs.existsSync(report) ? fs.readFileSync(report, 'utf8').trim() : '';
      git(tree, 'add', '-AN');
      console.log(`\n=== ${name}: ${code ? `FAILED ${trouble}` : 'finished'} after ${job.minutes.toFixed(1)} min\n${said}\n${git(tree, 'diff', '--stat', 'HEAD')}`);
      done(code);
    });
  });
}

/** Lines like "picture: docs/art_reference/x.jpeg" show GPT that picture from the start. */
const picturesIn = (name, text) => [...text.matchAll(/^picture: (.+)$/gm)].map((m) => path.resolve(folder(name), 'copy', m[1].trim()));

/** Lets GPT work on several tasks, a few at a time. */
async function pool(work) {
  let bad = 0;
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    for (let next = work.shift(); next; next = work.shift()) if (await next()) bad++;
  }));
  usage();
  process.exit(bad ? 1 : 0);
}

/** Goes on with tasks that were cut off, for example by the limit of the plan. Without names: all of them. */
async function go(names) {
  const text = (name) => (read(name).tokens?.output_tokens || spent(read(name))?.output_tokens ? 'You were cut off by the usage limit. Look at the state of your working copy and finish the task as it was given.' : fs.readFileSync(path.join(folder(name), 'task.md'), 'utf8'));
  await pool((names.length ? names : jobs().filter((name) => read(name).cut)).map((name) => () => turn(name, text(name), picturesIn(name, fs.readFileSync(path.join(folder(name), 'task.md'), 'utf8')))));
}

async function run(briefs) {
  const names = briefs.map((file) => path.basename(file, '.md'));
  for (const name of names) if (fs.existsSync(folder(name))) stop(`${name} exists already. Use "again", or "drop" it first.`);
  for (const name of names) {
    const shift = Math.max(0, ...jobs().map((other) => read(other).shift)) + 20; // its tests use ports of their own
    copy(name);
    write(name, { shift, tokens: {}, minutes: 0 });
  }
  const rules = fs.readFileSync(path.join(import.meta.dirname, 'RULES.md'), 'utf8');
  await pool(briefs.map((file, i) => () => {
    const brief = fs.readFileSync(file, 'utf8');
    const text = `${rules}\n# The task\n\n${brief}`;
    fs.writeFileSync(path.join(folder(names[i]), 'task.md'), text);
    return turn(names[i], text, picturesIn(names[i], brief));
  }));
}

/** Commits the work of a task, puts it on top of main, checks it and pushes it. One at a time. */
function land(name, message, areas) {
  const tree = path.join(folder(name), 'copy');
  if (!message) stop('land <name> "<message>" [area ...]');
  const lock = path.join(JOBS, '.landing');
  try { fs.mkdirSync(lock); } catch { stop('Another task is landing. Try again in a minute.'); }
  try {
    git(tree, 'add', '-A');
    if (git(tree, 'status', '--porcelain')) git(tree, 'commit', '-q', '-m', message);
    git(tree, 'fetch', '-q', 'origin', 'main');
    try { git(tree, 'rebase', 'origin/main'); } catch {
      const files = git(tree, 'diff', '--name-only', '--diff-filter=U');
      git(tree, 'rebase', '--abort');
      throw new Error(`Clashes with main in: ${files}\nSend it back: again ${name} "…"`);
    }
    const { shift } = read(name);
    for (const command of ['npm run build', ...areas.map((area) => `npm run test:area ${area}`)]) {
      try { shell(path.join(tree, 'web'), `PORT_SHIFT=${shift} ${command}`); } catch (e) { throw new Error(`${command} failed:\n${`${e.stdout}${e.stderr}`.slice(-3000)}`); }
    }
    git(tree, 'push', '-q', 'origin', 'HEAD:main');
    console.log(`${name} is on main: ${git(tree, 'log', '-1', '--format=%h %s')}`);
  } catch (e) {
    process.exitCode = 1;
    console.error(e.message);
  } finally {
    fs.rmdirSync(lock);
  }
}

function drop(name) {
  git(REPO, 'worktree', 'remove', '--force', path.join(folder(name), 'copy'));
  fs.rmSync(folder(name), { recursive: true });
}

/** Credits for a million tokens: new, remembered and written. From the price list of December 2026. */
const PRICES = { 'gpt-6.3-astra': [200, 10, 1000], 'gpt-6.2-sol': [50, 2.5, 250], 'gpt-6.1-terra': [25, 1.25, 125], 'gpt-6-luna': [2.5, 0.125, 12.5] };

const sessionFiles = () => {
  const sessions = path.join(CODEX, 'sessions');
  return fs.existsSync(sessions) ? fs.readdirSync(sessions, { recursive: true }).filter((f) => f.endsWith('.jsonl')).map((f) => path.join(sessions, f)) : [];
};

/** What a task has used so far, as Codex wrote it down itself: also of a turn that was cut off. */
function spent({ thread }) {
  let total;
  for (const file of thread ? sessionFiles().filter((f) => f.includes(thread)) : []) for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    if (line.includes('"total_token_usage"')) total = JSON.parse(line).payload?.info?.total_token_usage ?? total;
  }
  return total;
}

/** Tokens and minutes of each task, and how much of the plan is used, as Codex last heard it. */
function usage() {
  for (const name of jobs()) {
    const job = read(name);
    const total = spent(job) ?? {};
    const [fresh, old, out] = PRICES[job.model] ?? [0, 0, 0];
    const { input_tokens: read_ = 0, cached_input_tokens: known = 0, output_tokens: written = 0 } = total;
    const credits = ((read_ - known) * fresh + known * old + written * out) / 1e6;
    console.log(`${name}: ${job.model} ${job.effort}, ${job.minutes.toFixed(1)} min, about ${credits.toFixed(1)} credits (${(read_ / 1e6).toFixed(2)}M read, ${(written / 1e3).toFixed(1)}k written)${job.cut ? ', CUT OFF' : ''}`);
  }
  const files = sessionFiles();
  let latest;
  for (const file of files) for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    if (!line.includes('"rate_limits"')) continue;
    const { timestamp, payload } = JSON.parse(line);
    if (payload?.rate_limits && (!latest || timestamp > latest.timestamp)) latest = { timestamp, limits: payload.rate_limits };
  }
  for (const window of latest ? [latest.limits.primary, latest.limits.secondary] : []) {
    if (window) console.log(`Plan: ${window.used_percent}% of the ${Math.round(window.window_minutes / 60)}-hour allowance used, new at ${new Date(window.resets_at * 1000).toISOString()}`);
  }
}

const [command, ...rest] = process.argv.slice(2);
if (command === 'setup') setup();
else if (command === 'run' && rest.length) await run(rest);
else if (command === 'go') await go(rest);
else if (command === 'again' && rest[1]) {
  // The remarks themselves, or a file with them.
  const text = fs.existsSync(rest[1]) ? fs.readFileSync(rest[1], 'utf8') : rest[1];
  process.exitCode = await turn(rest[0], text, picturesIn(rest[0], text));
} else if (command === 'land') land(rest[0], rest[1], rest.slice(2));
else if (command === 'drop' && rest[0]) drop(rest[0]);
else if (command === 'usage') usage();
else stop('gpt.mjs setup | run <brief.md> ... | go [name ...] | again <name> "<what to change>" | land <name> "<message>" [area ...] | drop <name> | usage');
