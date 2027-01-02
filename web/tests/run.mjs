// Runs all checks, a few at a time, and prints each one's result. With more of them at once areas load slower than their game time runs.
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
const waiting = ['story', 'area', 'vr', 'continuity', 'physics', 'hands', 'footsteps', 'washroom', 'shy', 'examine', 'lookout', 'cargo', 'recorded', 'arrival'];
const codes = [];
const jobs = Math.min(waiting.length, Math.max(1, Number(process.env.TEST_JOBS) || 4));
await Promise.all(Array.from({ length: jobs }, async () => { while (waiting.length) codes.push(await run(waiting.shift())); }));
process.exit(codes.some(Boolean) ? 1 : 0);
