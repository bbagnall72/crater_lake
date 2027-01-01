import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { launch } from './lib.mjs';

const exec = promisify(execFile);
const run = (args, options) => exec(process.execPath, args, { ...options, maxBuffer: 16 * 1024 * 1024 });
const play = (...args) => run(['tools/play/play.mjs', ...args]);
const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'crater-play-test-'));
let checkBrowser;

try {
  const { stdout } = await run(['tests/recorder.mjs'], { env: { ...process.env, PLAY_FIXTURE: fixture } });
  console.log(stdout.trimEnd());
  const { stdout: report } = await play('sum', fixture);
  assert.match(report, /\d+s\s+test-room\s+right\s+\S+\s+missed grab · nearest surface [\d.]+ cm/);
  assert.match(report, /\d+s\s+test-room\s+right\s+crate\.low\s+grab · surface [\d.]+ cm/);
  assert.match(report, /\d+s\s+test-room\s+left\s+—\s+mark · that felt wrong/);
  assert.match(report, /test-room\/crate\.low \| 1 \|/);
  console.log('PASS Summary names the live missed grab, crate grab and mark');

  const reference = JSON.parse(fs.readFileSync(path.join(fixture, 'reference.json'), 'utf8'));
  const { stdout: sheet } = await play('show', fixture, String(reference.time), String(reference.time), '1');
  const replay = 'data:image/jpeg;base64,' + fs.readFileSync(sheet.trim()).toString('base64');
  checkBrowser = await launch(5285);
  const page = await checkBrowser.open('?area=test-room', 640, 360);
  const comparison = await page.evaluate(async ({ reference, replay }) => {
    const open = async (src) => {
      const image = new Image();
      image.src = src;
      await image.decode();
      return image;
    };
    const tiles = await Promise.all([reference.viewer, reference.close, replay].map(open));
    const [viewer, close, sheet] = tiles;
    const canvas = document.createElement('canvas');
    canvas.width = 1304;
    canvas.height = 800;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#12191e';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const width = 640, height = 360;
    const panels = [
      [viewer, 0, 0, 8, 36], [sheet, 16, 58, 656, 36],
      [close, 0, 0, 8, 432], [sheet, 672, 58, 656, 432],
    ];
    for (const [source, sx, sy, x, y] of panels) ctx.drawImage(source, sx, sy, width, height, x, y, width, height);
    function measure(x, y, w, h, orangeOnly) {
      const a = ctx.getImageData(x, y, w, h).data;
      const b = ctx.getImageData(x + 648, y, w, h).data;
      let pixels = 0, error = 0;
      for (let i = 0; i < a.length; i += 4) {
        if (orangeOnly && !(a[i] > 90 && a[i] > a[i + 1] * 1.22 && a[i + 1] > a[i + 2] * 1.35)) continue;
        pixels++;
        for (let channel = 0; channel < 3; channel++) error += Math.abs(a[i + channel] - b[i + channel]);
      }
      return { pixels, error: error / (3 * pixels) };
    }
    ctx.fillStyle = '#f2f5f7';
    ctx.font = 'bold 19px sans-serif';
    ctx.fillText('Live recording', 8, 25);
    ctx.fillText('Replay at ' + reference.time.toFixed(3) + ' s', 656, 25);
    ctx.fillText('Live right hand', 8, 421);
    ctx.fillText('Replayed right hand', 656, 421);
    return {
      viewer: measure(8, 36, width, height, false),
      crate: measure(218, 512, 250, 210, true),
      close: measure(218, 512, 250, 210, false),
      picture: canvas.toDataURL('image/jpeg', 0.95),
    };
  }, { reference, replay });
  fs.writeFileSync('tests/out/play-comparison.jpg', Buffer.from(comparison.picture.split(',')[1], 'base64'));
  const { viewer, crate, close } = comparison;
  checkBrowser.check('Replay matches live viewpoint and visibly holds the orange crate',
    viewer.error < 17 && crate.pixels > 1200 && crate.error < 27 && close.error < 20, JSON.stringify({ viewer, crate, close }));
  console.log(path.resolve('tests/out/play-comparison.jpg'));
  console.log(sheet.trim());
} catch (error) {
  console.error(error.stdout ?? '', error.stderr ?? '', error.stack);
  if (checkBrowser) checkBrowser.check('Play tool', false);
  else process.exitCode = 1;
} finally {
  fs.rmSync(fixture, { recursive: true, force: true });
  if (checkBrowser) await checkBrowser.finish();
}
