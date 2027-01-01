import fs from 'node:fs';
import path from 'node:path';
import { launch } from '../../tests/lib.mjs';
import { cm, nearest, sides } from './recording.mjs';
import { installReplay } from './replay.mjs';

function exposures(frames, from, to, count) {
  const available = frames.filter((frame) => frame.head && frame.time >= from && frame.time <= to);
  if (!available.length && frames.length && from <= frames.at(-1).time && to >= frames[0].time) {
    const frame = nearest(frames.filter((row) => row.head), (from + to) / 2);
    if (frame) available.push(frame);
  }
  const times = Array.from({ length: count }, (_, i) => count === 1 ? (from + to) / 2 : from + (to - from) * i / (count - 1));
  return [...new Set(times.map((time) => nearest(available, time)).filter(Boolean))];
}

function stateAt(visit, frame, events) {
  const props = new Map(), parts = new Map();
  for (const sample of visit.frames) {
    if (sample.time > frame.time) break;
    for (const side of sides) {
      const hand = sample[side];
      if (hand.held && hand.heldPose) props.set(hand.held, hand.heldPose);
      if (hand.part && Number.isFinite(hand.partValue)) parts.set(hand.part, { value: hand.partValue, at: hand.drawn });
    }
  }
  const nearby = events.filter((row) => row.visit === frame.visit && row.revision === frame.revision && Math.abs(row.time - frame.time) <= 0.12);
  const labels = Object.fromEntries(sides.map((side) => {
    const hand = frame[side];
    const action = nearby.find((row) => row.hand === side && row.event === 'missedGrab');
    const candidate = action?.data?.reduce((nearest, entry) => entry.distance < nearest.distance ? entry : nearest,
      { distance: Infinity });
    const grab = nearby.find((row) => row.hand === side && row.event === 'grab');
    const id = hand.held ?? hand.part ?? candidate?.id ?? hand.pointing ?? hand.near;
    let description = id ?? 'no target', details = '';
    if (hand.held) {
      description = 'Holding ' + description;
      details = 'Target gap ' + cm(hand.targetGap) + (Number.isFinite(hand.targetAngle) ? '  ·  ' + (hand.targetAngle * 360).toFixed(1) + '°' : '');
    } else if (hand.part) {
      description = 'Gripping ' + description;
      details = 'Hand-to-grip gap ' + cm(hand.partGap);
    } else if (candidate?.id) {
      description = 'Missed ' + description;
      details = 'Nearest surface ' + cm(candidate.distance);
    } else if (hand.pointing) description = 'Pointing at ' + description;
    if (grab?.data.id === id && Number.isFinite(grab.data.distance)) details += (details ? '  ·  ' : '') + 'Grab ' + cm(grab.data.distance);
    return [side, { description, details }];
  }));
  const busy = sides.filter((side) => {
    const h = frame[side];
    return h.drawn && (h.held || h.part || h.pointing || h.grip > 0 || h.trigger > 0 || nearby.some((row) => row.hand === side));
  });
  return { props: [...props], parts: [...parts], labels, busy };
}

async function compose(rows) {
  const photoWidth = 640, photoHeight = 360, margin = 16, title = 42, caption = 54;
  const columns = Math.max(...rows.map((row) => row.tiles.length));
  const rowHeight = title + photoHeight + caption + margin;
  const sheet = document.createElement('canvas');
  sheet.width = columns * (photoWidth + margin) + margin;
  sheet.height = rows.length * rowHeight + margin;
  const ctx = sheet.getContext('2d');
  ctx.fillStyle = '#12191e';
  ctx.fillRect(0, 0, sheet.width, sheet.height);
  for (const [row, { heading, tiles }] of rows.entries()) {
    const top = margin + row * rowHeight;
    ctx.fillStyle = '#f2f5f7';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText(heading, margin, top + 26);
    for (const [column, { photo, label, detail }] of tiles.entries()) {
      const x = margin + column * (photoWidth + margin), y = top + title;
      const image = new Image();
      image.src = photo;
      await image.decode();
      ctx.drawImage(image, x, y, photoWidth, photoHeight);
      ctx.font = 'bold 18px sans-serif';
      ctx.fillStyle = '#f2f5f7';
      ctx.fillText(label, x, y + photoHeight + 21, photoWidth);
      ctx.font = '16px sans-serif';
      ctx.fillStyle = '#bdcbd4';
      ctx.fillText(detail, x, y + photoHeight + 43, photoWidth);
    }
  }
  return sheet.toDataURL('image/jpeg', 0.94);
}

export async function show({ header, frames, visits, events }, from, to, count) {
  const selected = exposures(frames, from, to, count);
  if (!selected.length) throw new Error('No sampled head poses in that time range.');
  const { open, finish, check } = await launch(5284);
  try {
    const query = new URLSearchParams({ emulate: '', area: selected[0].area });
    const page = await open('?' + query, 640, 360);
    await page.evaluate(() => { game.update = () => {}; });
    await page.click('#vr');
    await page.waitForFunction(() => game.renderer.xr.isPresenting && game.renderer.xr.getCamera().cameras.length > 0);
    await page.evaluate(installReplay);
    const rows = [], warnings = new Set();
    for (const frame of selected) {
      const state = stateAt(visits[frame.visit], frame, events);
      const shot = await page.evaluate(([frame, state]) => playFrame(frame, state), [frame, state]);
      const time = frame.time.toFixed(3) + ' s';
      const tiles = [{ photo: shot.viewer, label: 'Player view', detail: 'Recorded head pose' }];
      for (const [side, photo] of Object.entries(shot.close)) {
        const { description, details } = state.labels[side];
        tiles.push({ photo, label: side[0].toUpperCase() + side.slice(1) + ' hand · ' + description, detail: details || 'Distance unavailable' });
      }
      for (const warning of shot.warnings) warnings.add(frame.area + ' · ' + warning);
      rows.push({ heading: time + '   ' + frame.area + '   ·   Frame ' + frame.number, tiles });
    }
    for (const warning of warnings) console.error(warning);
    const sheet = await page.evaluate(compose, rows);
    const session = header.session.replace(/[^\w-]/g, '_');
    const output = path.resolve('tests/out', 'play-' + session + '-' + from + '-' + to + '.jpg');
    fs.writeFileSync(output, Buffer.from(sheet.split(',')[1], 'base64'));
    console.log(output);
  } catch (error) {
    check('Replay sheet', false, error.message);
  } finally {
    await finish();
  }
}
