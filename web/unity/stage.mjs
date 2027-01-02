import { execFileSync } from 'node:child_process';
import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const files = JSON.parse(await readFile('dist-unity/assets.json', 'utf8'));
const output = 'dist-unity/files';

/** As PNG. The ffmpeg of GitHub's machines fails on some WebP pictures, so Google's own decoder reads those. */
function png(bytes, webp) {
  const [program, options] = webp ? ['dwebp', ['-quiet', '-o', '-', '--', '-']]
    : ['ffmpeg', ['-v', 'error', '-i', 'pipe:0', '-frames:v', '1', '-c:v', 'png', '-f', 'image2pipe', 'pipe:1']];
  return execFileSync(program, options, { input: bytes, maxBuffer: 64 << 20 });
}

const pad = (bytes, fill) => Buffer.concat([bytes, Buffer.alloc((4 - bytes.length % 4) % 4, fill)]);

// Unity's image decoder reads JPEG and PNG, including images carried inside a GLB.
function glbChunk(type, bytes, fill = 0) {
  bytes = pad(bytes, fill);
  const header = Buffer.alloc(8);
  header.writeUInt32LE(bytes.length);
  header.write(type, 4, 'ascii');
  return Buffer.concat([header, bytes]);
}

async function stageModel(file, target) {
  const source = await readFile(file);
  const jsonEnd = 20 + source.readUInt32LE(12);
  const model = JSON.parse(source.toString('utf8', 20, jsonEnd));
  const images = model.images?.filter((image) => image.bufferView !== undefined && /image\/(webp|avif)/.test(image.mimeType));
  if (!images?.length) return writeFile(target, source);
  const binary = source.subarray(jsonEnd + 8);
  const chunks = [binary];
  let end = binary.length;
  for (const image of images) {
    const view = model.bufferViews[image.bufferView];
    const start = view.byteOffset ?? 0;
    const pixels = png(binary.subarray(start, start + view.byteLength), image.mimeType === 'image/webp');
    image.bufferView = model.bufferViews.length;
    image.mimeType = 'image/png';
    model.bufferViews.push({ buffer: 0, byteOffset: end, byteLength: pixels.length });
    const aligned = pad(pixels, 0);
    chunks.push(aligned);
    end += aligned.length;
  }
  for (const texture of model.textures ?? []) {
    const webp = texture.extensions?.EXT_texture_webp;
    if (!webp) continue;
    texture.source = webp.source;
    delete texture.extensions.EXT_texture_webp;
  }
  for (const key of ['extensionsUsed', 'extensionsRequired']) {
    if (model[key]) model[key] = model[key].filter((name) => name !== 'EXT_texture_webp');
  }
  model.buffers[0].byteLength = end;
  const json = glbChunk('JSON', Buffer.from(JSON.stringify(model)), 32);
  const data = glbChunk('BIN\0', Buffer.concat(chunks));
  const header = Buffer.from(source.subarray(0, 12));
  header.writeUInt32LE(header.length + json.length + data.length, 8);
  await writeFile(target, Buffer.concat([header, json, data]));
}

await rm(output, { recursive: true, force: true });
for (const file of files) {
  if (!file.startsWith('src/') || file.split('/').some((part) => part === '..' || part === '.'))
    throw new Error('Invalid Unity asset path: ' + file);
  const target = join(output, file);
  await mkdir(dirname(target), { recursive: true });
  const ext = extname(file).toLowerCase();
  const options = ['.mp3', '.wav', '.ogg'].includes(ext)
    ? ['-vn', '-c:a', 'libvorbis', '-q:a', '4', '-f', 'ogg']
    : null;
  if (options) execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', file, ...options, target], { stdio: 'inherit' });
  else if (ext === '.webp' || ext === '.avif') await writeFile(target, png(await readFile(file), ext === '.webp'));
  else if (ext === '.glb') await stageModel(file, target);
  else await copyFile(file, target);
}
console.log(`Staged ${files.length} Unity assets`);
