// Shared by the checks: serves the page, opens it in a browser and counts failures.
import { createRequire } from 'module';
import fs from 'fs';
import { createServer } from 'vite';

// Playwright is not a dependency; it is found wherever it is installed on the machine. Set PW to its path if needed.
const { chromium } = createRequire(import.meta.url)(process.env.PW ?? 'playwright');

/** Each check that runs at the same time needs its own port. PORT_SHIFT moves them all, for a second copy of the project that is tested at the same time. */
export async function launch(base) {
  const port = base + (Number(process.env.PORT_SHIFT) || 0);
  fs.mkdirSync('tests/out', { recursive: true });
  const server = await createServer({ server: { port, strictPort: true, hmr: false, watch: null }, logLevel: 'error' });
  await server.listen();
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  let bad = 0;
  const check = (name, passed, details = '') => {
    console.log(passed ? 'PASS' : 'FAIL', name, details);
    if (!passed) bad++;
  };
  const errors = [];
  const open = async (query, width, height) => {
    const page = await browser.newPage({ viewport: { width, height } });
    page.on('pageerror', (e) => errors.push(e.stack));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(`http://localhost:${port}/${query}`);
    await page.waitForFunction('!document.getElementById("flat").disabled', undefined, { timeout: 90000 });
    return page;
  };
  /** Ends the process: with an error if a check failed or the page logged an error that was not expected. */
  const finish = async (expected = /^$/) => {
    await browser.close();
    await server.close();
    const unexpected = errors.filter((e) => !expected.test(e));
    if (unexpected.length) console.log(unexpected);
    process.exit(bad || unexpected.length ? 1 : 0);
  };
  return { open, check, finish };
}
