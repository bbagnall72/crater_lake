// People and moves from OpenGame (https://opengame.io/gcd), made light for the headset: npm run people
// Their licence allows them inside a game, also one that a browser downloads, but not in a public repository. So nothing of it is
// committed: whoever builds the game fetches the originals and prepares them here. Without them the game shows its own figures.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, '../../src/objects/opengame');
const kept = join(here, '.originals');
const site = 'https://characters.opengame.io';
const { people, moves } = JSON.parse(readFileSync(join(here, 'people.json')));
mkdirSync(out, { recursive: true });
mkdirSync(kept, { recursive: true });

async function download(url, file) {
  for (let attempt = 1; ; attempt++) {
    try {
      const answer = await fetch(url, { signal: AbortSignal.timeout(90_000) });
      if (!answer.ok) throw new Error(`${answer.status} ${url}`);
      const bytes = Buffer.from(await answer.arrayBuffer());
      // The name holds the start of the file's SHA-256, so a changed model is noticed.
      const sum = /\.([0-9a-f]{16})\.glb/.exec(url)?.[1];
      if (!sum || !createHash('sha256').update(bytes).digest('hex').startsWith(sum)) throw new Error(`Not the expected file: ${url}`);
      writeFileSync(file, bytes);
      return;
    } catch (error) {
      if (attempt === 3) throw error;
    }
  }
}

for (const name of moves) {
  const file = join(out, `move_${name}.glb`);
  if (existsSync(file)) continue;
  const { results } = await (await fetch(`${site}/v1/animations?q=${name}`)).json();
  const move = results.find((one) => one.id === name);
  if (!move || new URL(move.glb).origin !== site) throw new Error(`No move ${name}`);
  await download(move.glb, file);
}
for (const [name, { model, triangles }] of Object.entries(people)) {
  const file = join(out, `${name}.glb`);
  if (existsSync(file)) continue;
  const original = join(kept, model);
  if (!existsSync(original)) await download(`${site}/p/${model}`, original);
  const { status } = spawnSync('python3', [join(here, 'prepare.py'), original, file, String(triangles)], { stdio: 'inherit' });
  if (status || !existsSync(file)) throw new Error(`Could not prepare ${name}`);
}
console.log(`OpenGame people and moves are in ${out}`);
