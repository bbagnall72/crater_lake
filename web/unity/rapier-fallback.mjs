// Rebuild vendor/rapier.js.gz when updating the locked Rapier module.
// Run wasm2js (Binaryen 134.0.0) with --all-features -O2 on
// node_modules/@dimforge/rapier3d-compat/dist/rapier_wasm3d_bg.wasm, then pass
// the generated ES module to this script. Normal builds use the checked-in output.
import { readFile, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { minify } from 'vite';

const input = await readFile(process.argv[2], 'utf8');
const importLine = /^\s*import \* as \S+ from '\.\/rapier_wasm3d_bg\.js';/;
const entry = '\nvar retasmFunc = asmFunc(';
const grow = 'var newBuffer = new ArrayBuffer(newPages << 16);\n    var newHEAP8 = new Int8Array(newBuffer);\n    newHEAP8.set(HEAP8);';
if (!importLine.test(input) || !input.includes(entry) || !input.includes(grow))
  throw new Error('Unexpected wasm2js output');

// wasm-bindgen discards its cached views when memory grows and detaches.
const body = input.slice(0, input.indexOf(entry)).replace(importLine, '')
  .replace(grow, 'var newBuffer = buffer.transfer(newPages * 65536);');
const code = 'globalThis.craterRapier = (imports) => {\n' + body + '\nreturn asmFunc(imports);\n};\n';
const result = await minify('rapier.js', code, { mangle: true, compress: false });
await writeFile(new URL('vendor/rapier.js.gz', import.meta.url), gzipSync(result.code, { level: 9 }));
