// Run from web/ to bake the campground's signs, till faces and office bin lid stops.
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'vite';

const { chromium } = createRequire(import.meta.url)(process.env.PW ?? 'playwright');
const server = await createServer({
  server: { port: 0, hmr: false, watch: null },
  logLevel: 'error',
  plugins: [{
    name: 'camp-static-inputs',
    resolveId: (id) => id === '/camp-static-inputs.js' ? '/camp-static-inputs.js' : null,
    load: (id) => id === '/camp-static-inputs.js' ? `
      export { default as physics } from '@dimforge/rapier3d-compat';
      export { Group, Vector3 } from 'three';
      export { swingLimit } from '/src/engine/parts/swing.ts';
      export { FLOOR, OFFICE_BINS, OFFICE_BIN_LEAF, OFFICE_ROOM } from '/src/areas/campground/models/office.ts';
      export { CART_LID } from '/src/objects/store.ts';
    ` : null,
  }],
});
await server.listen();
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const { port } = server.httpServer.address();
  await page.route('**/camp-labels', (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
  await page.goto(`http://localhost:${port}/camp-labels`);
  const { images, stops } = await page.evaluate(async () => {
    const { Panel } = await import('/src/engine/text.ts');
    const images = {};
    for (const [i, label] of ['MAIN STREET\n↑', '← BOAT LAUNCH', '↑ TENT SITES\n1 to 10', 'BEACH\nand dock'].entries()) {
      const board = new Panel({ width: 0.82, height: 0.27, ink: '#3a2110', paper: '#c89c68', line: 0.085, centred: true }, label);
      images[`board-${i}`] = board.material.map.image.toDataURL();
    }
    const theo = new Panel({ width: 0.7, height: 0.2, paper: '#2d5a3c', line: 0.075, centred: true }, "THEO'S\n(sorry)");
    const locker = new Panel({ width: 0.9, height: 0.5, paper: '#d8cdb0', ink: '#3a2a18', line: 0.085, centred: true },
      'BEAR-PROOF LOCKER\n1. Load the plate.\n2. Twist. 3. Lift.\nBears: no leaning.');
    images['theo-sign'] = theo.material.map.image.toDataURL();
    images['locker-sign'] = locker.material.map.image.toDataURL();
    const make = (width, height) => {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const pen = canvas.getContext('2d');
      pen.textAlign = 'center';
      pen.textBaseline = 'middle';
      return pen;
    };
    const keys = make(512, 192);
    const colors = ['#eadcae', '#2f2b27', '#d8662a', '#cfccc4'];
    for (let i = 0; i < 22; i++) {
      const x = i % 8 * 64, y = Math.floor(i / 8) * 64;
      const label = i < 9 ? `${i + 1}0` : i === 9 ? '$5' : i < 19 ? String(i - 9) : i === 19 ? '$1' : i === 20 ? 'NO\nSALE' : 'SALE';
      const color = i === 20 ? 3 : i === 21 ? 2 : (i > 0 && i < 5) || (i > 10 && i < 16) ? 0 : 1;
      keys.fillStyle = colors[color];
      keys.fillRect(x, y, 64, 64);
      keys.fillStyle = color === 1 ? '#efe6cf' : '#241c16';
      keys.font = `700 ${label.length > 3 ? 19 : 34}px sans-serif`;
      const lines = label.split('\n');
      lines.forEach((line, k) => keys.fillText(line, x + 32, y + 32 + (k - (lines.length - 1) / 2) * 20));
    }
    images['till-keys'] = keys.canvas.toDataURL();
    const display = make(512, 256);
    display.fillStyle = '#17140f';
    display.fillRect(0, 0, 512, 256);
    display.fillStyle = '#efe3c2';
    display.fillRect(111, 74, 9, 9);
    for (let digit = 0; digit < 10; digit++) {
      const x = digit < 8 ? 60 * digit : 264 + 60 * (digit - 8);
      const y = digit < 8 ? 110 : 0;
      display.fillStyle = '#26211a';
      display.fillRect(x, y, 54, 90);
      display.fillStyle = '#efe3c2';
      display.font = '700 74px serif';
      display.fillText(String(digit), x + 27, y + 47);
    }
    for (const [word, x, size] of [['$', 392, 44], ['NO SALE', 434, 15]]) {
      display.fillStyle = '#c8572a';
      display.fillRect(x, 0, 36, 72);
      display.fillStyle = '#f4e8cc';
      display.font = `700 ${size}px serif`;
      word.split(' ').forEach((line, i, all) => display.fillText(line, x + 18, 38 + (i - (all.length - 1) / 2) * 20));
    }
    images['till-display'] = display.canvas.toDataURL();
    const { physics, Group, Vector3, swingLimit, FLOOR, OFFICE_BINS, OFFICE_BIN_LEAF, OFFICE_ROOM, CART_LID } = await import('/camp-static-inputs.js');
    await physics.init();
    const front = OFFICE_ROOM.outside;
    const rail = [
      { box: [0.09, 0.05, 1.60], at: [3.62, FLOOR + 0.9, front + 0.83] },
      { box: [0.06, 0.05, 1.60], at: [3.62, FLOOR + 0.14, front + 0.83] },
      { cylinder: [0.105, 2.18], at: [3.62, FLOOR + 1.09, 5.52] },
      { box: [7.60, 2.65, 0.20], at: [0, FLOOR + 1.325, front - 0.10] },
    ];
    for (let i = 0; i < 7; i++) {
      rail.push({ box: [0.047, 0.716, 0.047], at: [3.62, FLOOR + 0.518, front + 0.03 + 1.60 * (i + 0.5) / 7] });
    }
    const back = { box: [0.544, 0.83, 0.083], at: [0, 0.535, 0.017 - 0.295] };
    const hang = swingLimit(CART_LID, 0, -270, OFFICE_BIN_LEAF, [back]);
    const stops = Object.fromEntries(OFFICE_BINS.map(({ kind, at, turn }) => {
      const base = new Group();
      base.position.set(...at);
      base.rotation.y = (turn * Math.PI) / 180;
      base.updateMatrix();
      const pin = new Vector3(...CART_LID).applyMatrix4(base.matrix).toArray();
      return [kind, swingLimit(pin, turn, hang, OFFICE_BIN_LEAF, rail)];
    }));
    return { images, stops };
  });
  for (const [name, data] of Object.entries(images)) writeFileSync(`src/areas/campground/art/${name}.png`, Buffer.from(data.split(',')[1], 'base64'));
  writeFileSync('src/areas/campground/art/office-bin-stops.json', JSON.stringify(stops, null, 2) + '\n');
} finally {
  await browser.close();
  await server.close();
}
