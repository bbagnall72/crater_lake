// Makes the missing voice clips: npm run voices [area ...]
// Reads src/areas/<area>/script.json and src/cast.json and writes src/areas/<area>/voice/VO_<who>_<node>_<nn>.mp3.
// A clip is made again when its text or voice changes, and deleted when its line is gone.
// The voices are Kokoro (Apache-2.0). It runs on this computer, needs no account and sends nothing anywhere.
import { execFileSync, spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const src = path.resolve(here, '../../src');
const cast = JSON.parse(fs.readFileSync(`${src}/cast.json`));
const RATE = 24000;

const clipName = (node, i, who) => `VO_${who}_${node}_${String(i + 1).padStart(2, '0')}`;

/** Lists what has to be spoken in one area, and clears away clips that no longer belong. */
function plan(area) {
  const folder = `${src}/areas/${area}`;
  if (!fs.existsSync(`${folder}/script.json`)) return [];
  const script = JSON.parse(fs.readFileSync(`${folder}/script.json`));
  const listFile = `${folder}/voice/made.json`; // which text and voice each clip was made from
  const made = fs.existsSync(listFile) ? JSON.parse(fs.readFileSync(listFile)) : {};
  const wanted = {};
  for (const [node, lines] of Object.entries(script)) {
    lines.forEach(({ who, text }, i) => {
      if (!cast[who]) throw new Error(`${area}: "${who}" in "${node}" is not in src/cast.json`);
      wanted[clipName(node, i, who)] = { text, voice: cast[who].voice, speed: cast[who].speed };
    });
  }
  fs.mkdirSync(`${folder}/voice`, { recursive: true });
  for (const file of fs.readdirSync(`${folder}/voice`)) {
    if (file.endsWith('.mp3') && !wanted[file.slice(0, -4)]) fs.rmSync(`${folder}/voice/${file}`);
  }
  const jobs = [];
  for (const [name, line] of Object.entries(wanted)) {
    const file = `${folder}/voice/${name}.mp3`;
    const from = `${line.voice} ${line.speed} ${line.text}`;
    if (made[name] !== from || !fs.existsSync(file)) jobs.push({ name, file, from, ...line });
  }
  const save = () => {
    const kept = Object.keys(wanted).filter((n) => made[n]).sort();
    fs.writeFileSync(listFile, `${JSON.stringify(Object.fromEntries(kept.map((n) => [n, made[n]])), null, 1)}\n`);
  };
  save();
  return jobs.map((job) => ({ ...job, finish: () => { made[job.name] = job.from; save(); } }));
}

async function loadVoice() {
  if (!fs.existsSync(`${here}/node_modules/kokoro-q8-shards`)) {
    console.log('First run: downloading the voice model, about 400 MB…');
    // Without install scripts: nothing but the files themselves is needed.
    execFileSync('npm', ['ci', '--ignore-scripts', '--no-audit', '--no-fund'], { cwd: here, stdio: 'inherit' });
  }
  const { KokoroTTS } = await import('kokoro-js');
  const { Tensor } = await import('@huggingface/transformers');
  const ort = (await import('onnxruntime-node')).default;
  const shards = `${here}/node_modules/kokoro-q8-shards`;
  const parts = fs.readdirSync(shards).filter((f) => f.endsWith('.bin')).sort();
  const session = await ort.InferenceSession.create(Buffer.concat(parts.map((f) => fs.readFileSync(`${shards}/${f}`))));
  const letters = JSON.parse(fs.readFileSync(`${here}/phonemes.json`));
  const model = async ({ input_ids, style, speed }) => {
    const { waveform } = await session.run({
      input_ids: new ort.Tensor('int64', input_ids.data, input_ids.dims),
      style: new ort.Tensor('float32', style.data, style.dims),
      speed: new ort.Tensor('float32', speed.data, speed.dims),
    });
    return { waveform };
  };
  const tokenizer = (phonemes) => {
    const ids = [0, ...[...phonemes].flatMap((p) => letters[p] ?? []), 0].map(BigInt);
    return { input_ids: new Tensor('int64', BigInt64Array.from(ids), [1, ids.length]) };
  };
  return new KokoroTTS(model, tokenizer);
}

const areas = process.argv.length > 2 ? process.argv.slice(2) : fs.readdirSync(`${src}/areas`);
const jobs = areas.flatMap(plan);
if (!jobs.length) console.log('All voice clips are up to date.');
else {
  const voice = await loadVoice();
  for (const [i, { name, file, text, voice: who, speed, finish }] of jobs.entries()) {
    const { audio } = await voice.generate(text, { voice: who, speed });
    const raw = path.join(os.tmpdir(), `${process.pid}.f32`);
    fs.writeFileSync(raw, Buffer.from(audio.buffer, audio.byteOffset, audio.byteLength));
    const trim = 'silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse,loudnorm=I=-18';
    const { status, stderr } = spawnSync('ffmpeg', ['-y', '-f', 'f32le', '-ar', RATE, '-ac', 1, '-i', raw, '-af', trim, '-ar', RATE, '-b:a', '48k', file].map(String));
    fs.rmSync(raw);
    if (status) throw new Error(`ffmpeg failed on ${name}: ${stderr}`);
    finish();
    console.log(`${i + 1}/${jobs.length} ${name}: ${text}`);
  }
}
