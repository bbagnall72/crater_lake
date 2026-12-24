// Puts the play log service on Cloudflare and tells the workflow its address. Run by .github/workflows/pages.yml.
// Without the secrets the game is published without a log. Setting it up: log-service/README.md
import { spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

const WRANGLER = 'wrangler@4.177.0';
const NAME = 'crater-lake-log';
const token = process.env.CLOUDFLARE_API_TOKEN?.trim();
const passphrase = process.env.LOG_PASSPHRASE?.trim();
const stop = (message, kind = 'error') => {
  console.log(`::${kind} title=Play log::${message}`);
  process.exit(kind === 'error' ? 1 : 0);
};
if (!token || !passphrase) stop(`Not set up yet. Missing secret: ${[!token && 'CLOUDFLARE_API_TOKEN', !passphrase && 'LOG_PASSPHRASE'].filter(Boolean).join(', ')}`, 'notice');
if (passphrase.length < 12) stop('LOG_PASSPHRASE is too short. Use at least 12 letters, for example four words.');

async function cloudflare(where, method = 'GET', body) {
  const response = await fetch(`https://api.cloudflare.com/client/v4${where}`, {
    method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body),
  });
  const answer = await response.json().catch(() => ({}));
  return { result: answer.success ? answer.result : null, why: `${response.status} ${(answer.errors ?? []).map((e) => `${e.code} ${e.message}`).join(', ')}` };
}

let account = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
if (!account) {
  const { result, why } = await cloudflare('/accounts');
  if (!result) stop(`Cloudflare does not accept CLOUDFLARE_API_TOKEN (${why}).`);
  if (result.length !== 1) stop(`The token reaches ${result.length} Cloudflare accounts. Add the secret CLOUDFLARE_ACCOUNT_ID to say which one.`);
  account = result[0].id;
}
console.log(`::add-mask::${account}`);

// A new account has no address for its services yet.
let { result: home, why } = await cloudflare(`/accounts/${account}/workers/subdomain`);
if (!home?.subdomain) {
  ({ result: home, why } = await cloudflare(`/accounts/${account}/workers/subdomain`, 'PUT', { subdomain: `lake-${crypto.randomUUID().slice(0, 8)}` }));
  if (!home?.subdomain) stop(`Cloudflare gave no address for the service (${why}).`);
}
const url = `https://${NAME}.${home.subdomain}.workers.dev`;
if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `url=${url}\n`);

const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'log-'));
const secrets = path.join(folder, 'secrets.json');
fs.writeFileSync(secrets, JSON.stringify({ LOG_PASSPHRASE: passphrase }), { mode: 0o600 });
const { status } = spawnSync('npx', ['--yes', WRANGLER, 'deploy', '--secrets-file', secrets], {
  cwd: import.meta.dirname, stdio: 'inherit', env: { ...process.env, CLOUDFLARE_API_TOKEN: token, CLOUDFLARE_ACCOUNT_ID: account, WRANGLER_SEND_METRICS: 'false' },
});
fs.rmSync(folder, { recursive: true });
if (status) stop('Publishing the service failed. The reason is in the lines above.');
console.log(`The play log service is at ${url}`);
