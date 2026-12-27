// Runs all checks at the same time and prints each one's result.
import { spawn } from 'child_process';

const run = (name) => new Promise((done) => {
  let output = '';
  const child = spawn(process.execPath, [`tests/${name}.mjs`]);
  child.stdout.on('data', (d) => { output += d; });
  child.stderr.on('data', (d) => { output += d; });
  child.on('close', (code) => {
    console.log(`\n=== ${name}: ${code ? 'FAILED' : 'passed'}\n${output}`);
    done(code);
  });
});
const codes = await Promise.all(['vr', 'physics', 'hands', 'washroom', 'area', 'story', 'continuity', 'shy'].map(run));
process.exit(codes.some(Boolean) ? 1 : 0);
