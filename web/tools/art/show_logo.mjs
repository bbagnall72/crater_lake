// Draws the logo of Wally's show, "True-ish Tales", as it is on the doors, the hood and the tailgate of the truck.
// Run from web/: node tools/art/show_logo.mjs   Needs Playwright and ffmpeg. The places on the sheet are also in src/objects/showLogo.ts.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

const font = (name, file) => `@font-face{font-family:${name};src:url(data:font/woff;base64,${readFileSync(new URL(`sources/fonts/${file}`, import.meta.url)).toString('base64')})}`;
const [CREAM, NIGHT, GLOW, RED] = ['#f4e9cf', '#14202e', '#8fe0c4', '#c8402c'];

/** A ghost with headphones who talks into an old microphone. Its middle is about 0,0 and it is 300 high. */
const ghost = `
  <g stroke-linejoin="round" stroke-linecap="round">
    <path d="M-92 128 C-104 40 -100 -40 -84 -78 C-66 -124 -34 -146 0 -146 C34 -146 66 -124 84 -78 C100 -40 104 40 92 128 C80 146 66 146 56 126 C46 106 34 106 24 126 C14 146 -10 146 -20 126 C-30 106 -44 106 -54 126 C-64 146 -82 146 -92 128 Z" fill="${CREAM}"/>
    <path d="M-92 128 C-104 40 -100 -40 -84 -78 C-78 -94 -70 -107 -61 -118 C-74 -60 -76 40 -54 126 C-64 146 -82 146 -92 128 Z" fill="${GLOW}" opacity=".55"/>
    <path d="M-88 -62 C-88 -190 88 -190 88 -62" fill="none" stroke="${RED}" stroke-width="17"/>
    <rect x="-113" y="-84" width="36" height="66" rx="15" fill="${RED}"/><rect x="77" y="-84" width="36" height="66" rx="15" fill="${RED}"/>
    <ellipse cx="-30" cy="-58" rx="15" ry="23" fill="${NIGHT}"/><ellipse cx="32" cy="-58" rx="15" ry="23" fill="${NIGHT}"/>
    <circle cx="-25" cy="-67" r="5" fill="${CREAM}"/><circle cx="37" cy="-67" r="5" fill="${CREAM}"/>
    <ellipse cx="3" cy="-8" rx="17" ry="21" fill="${NIGHT}"/>
  </g>`;
/** The microphone, 190 high, standing on 0. */
const mic = `
  <g stroke-linecap="round">
    <path d="M0 0 V-62" stroke="${CREAM}" stroke-width="12"/><path d="M-40 0 H40" stroke="${CREAM}" stroke-width="14"/>
    <path d="M-46 -122 C-46 -48 46 -48 46 -122" fill="none" stroke="${CREAM}" stroke-width="11"/>
    <rect x="-33" y="-196" width="66" height="116" rx="33" fill="${GLOW}" stroke="${NIGHT}" stroke-width="7"/>
    ${[-168, -150, -132, -114].map((y) => `<path d="M-23 ${y} H23" stroke="${NIGHT}" stroke-width="7"/>`).join('')}
  </g>`;
const star = (x, y, r) => `<path transform="translate(${x} ${y}) scale(${r})" d="M0 -1 L.22 -.22 L1 0 L.22 .22 L0 1 L-.22 .22 L-1 0 L-.22 -.22 Z" fill="${CREAM}"/>`;

const emblem = `<svg x="0" y="0" width="720" height="720" viewBox="-360 -360 720 720">
  <circle r="352" fill="${CREAM}"/><circle r="338" fill="${NIGHT}"/><circle r="236" fill="none" stroke="${CREAM}" stroke-width="7"/><circle r="229" fill="#1d3345"/>
  <circle cx="86" cy="-96" r="62" fill="#e9d9a4" opacity=".9"/><circle cx="66" cy="-108" r="13" fill="#cdbb82"/><circle cx="100" cy="-74" r="9" fill="#cdbb82"/>
  ${star(-150, -96, 15)}${star(-112, -150, 9)}${star(170, 20, 11)}${star(-178, 10, 8)}
  <g transform="translate(-34 34) scale(1.06)">${ghost}</g>
  <g transform="translate(108 196)">${mic}</g>
  <path id="up" d="M-262 0 A262 262 0 0 1 262 0" fill="none"/><path id="down" d="M-312 0 A312 312 0 0 0 312 0" fill="none"/>
  <text font-family="Slab" font-size="76" fill="${CREAM}" text-anchor="middle" letter-spacing="2"><textPath href="#up" startOffset="50%">TRUE-ISH TALES</textPath></text>
  <text font-family="Sans" font-size="58" fill="${GLOW}" text-anchor="middle" letter-spacing="5"><textPath href="#down" startOffset="50%">A PARANORMAL PODCAST</textPath></text>
</svg>`;
const words = `<svg x="0" y="728" width="1024" height="290" viewBox="0 0 1024 290">
  <rect x="4" y="4" width="1016" height="282" rx="44" fill="${CREAM}"/><rect x="15" y="15" width="994" height="260" rx="35" fill="${NIGHT}"/>
  <g transform="translate(140 152) scale(.72)">${ghost}</g>
  <text x="612" y="142" font-family="Slab" font-size="99" fill="${CREAM}" text-anchor="middle" textLength="700" lengthAdjust="spacingAndGlyphs">TRUE-ISH TALES</text>
  <path d="M264 168 H960" stroke="${RED}" stroke-width="8"/>
  <text x="612" y="232" font-family="Sans" font-size="55" fill="${GLOW}" text-anchor="middle" letter-spacing="7">PARANORMAL PODCAST</text>
</svg>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1024, height: 1024 } });
await page.setContent(`<style>${font('Slab', 'alfa-slab-one-latin-400-normal.woff')}${font('Sans', 'barlow-condensed-latin-700-normal.woff')}body{margin:0}</style><svg width="1024" height="1024">${emblem}${words}</svg>`);
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(300);
await page.screenshot({ path: '/tmp/show_logo.png', omitBackground: true });
await browser.close();
execFileSync('python3', ['-c', "from PIL import Image; Image.open('/tmp/show_logo.png').save('src/art/show_logo.webp', quality=90, method=6, exact=True)"]);
