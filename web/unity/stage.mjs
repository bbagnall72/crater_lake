import { execFileSync } from 'node:child_process';
import { copyFile, mkdir, readFile, rm } from 'node:fs/promises';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const files = JSON.parse(await readFile('dist-unity/assets.json', 'utf8'));
const output = 'dist-unity/files';
await rm(output, { recursive: true, force: true });
for (const file of files) {
  if (!file.startsWith('src/') || file.split('/').some((part) => part === '..' || part === '.'))
    throw new Error('Invalid scene 1 asset path: ' + file);
  const target = join(output, file);
  await mkdir(dirname(target), { recursive: true });
  const ext = extname(file).toLowerCase();
  const options = ['.mp3', '.wav', '.ogg'].includes(ext)
    ? ['-vn', '-c:a', 'libvorbis', '-q:a', '4', '-f', 'ogg']
    : ['.webp', '.avif'].includes(ext) ? ['-frames:v', '1', '-c:v', 'png', '-f', 'image2', '-update', '1'] : null;
  if (options) execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', file, ...options, target], { stdio: 'inherit' });
  else await copyFile(file, target);
}
console.log(`Staged ${files.length} scene 1 assets`);
