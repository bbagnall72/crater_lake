import { existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { copyFile, readFile, mkdir, writeFile } from 'node:fs/promises';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, parseAst, Visitor } from 'vite';

const root = fileURLToPath(new URL('../', import.meta.url));
const testing = process.argv.includes('--test');
const entry = testing ? 'unity/test.ts' : 'unity/main.ts';
const [platform, system] = await Promise.all(['platform', 'system'].map((name) =>
  readFile(new URL(name + '.mjs', import.meta.url), 'utf8')));
const sound = resolve(root, 'src/engine/sound.ts');
const text = resolve(root, 'src/engine/text.ts');
const screen = resolve(root, 'src/truck/screenDrawing.ts');
const radio = resolve(root, 'src/areas/lake-road/radio.ts');
const campBuffers = resolve(root, 'src/areas/lake-road/campBuffers.ts');
const batches = resolve(root, 'src/areas/campground/batches.ts');
const campUploads = resolve(root, 'src/areas/lake-road/campUploads.ts');
const areas = ['roadside', 'lake-road', 'campground', 'dream'];
const builtAssets = new Set();
const asset = /\.(?:avif|glb|jpe?g|png|webp|mp3|ogg|bin|wav)(?:\?url)?$/i;
const pathOf = (file) => relative(root, file).replaceAll('\\', '/');

const result = await build({
  root, configFile: false, logLevel: 'warn',
  plugins: [{
    name: 'unity-host', enforce: 'pre',
    resolveId(source, importer) {
      if (importer && source.startsWith('.') && asset.test(source)) {
        return '\0unity-asset:' + pathOf(resolve(dirname(importer), source.replace(/\?url$/, '')));
      }
    },
    load(id) {
      if (id.startsWith('\0unity-asset:')) {
        const file = id.slice(13);
        builtAssets.add(file);
        return 'export default ' + JSON.stringify(file);
      }
      // The browser joins things for fewer draws and sorts them out anew at each turn of the head. Unity leaves out
      // what is not in view by itself, and would have to load the joined shape again each time.
      if (id === batches) return 'export function tileSurface() {} export function* tileSurfaceSteps() {} export function* batchCells() {}';
      // Warm the native scene cache in the same batches as the WebGL renderer.
      if (id === campBuffers) return `export class CampBuffers {
        constructor(renderer) { this.renderer = renderer; }
        *upload(meshes) {
          const seen = new Set();
          for (const mesh of meshes) if (!seen.has(mesh.geometry)) {
            seen.add(mesh.geometry);
            this.renderer.prepareMesh(mesh);
            yield 'uploading geometry';
          }
        }
        dispose() {}
      }`;
      if (id === campUploads) return `export function* uploadCampTextures(renderer, textures) {
        for (const texture of textures) {
          renderer.initTexture(texture);
          yield 'uploading texture ' + texture.id;
        }
      }`;
    },
    transform(code, id) {
      if (id.includes('/@dimforge/rapier3d-compat/')) return code
        .replace(/\bglobalThis\b/g, 'unityGlobal')
        .replace(/\bWebAssembly\b/g, 'rapierWebAssembly');
      if (!id.startsWith(root) || id.includes('/node_modules/')) return;
      if (id.endsWith('/src/engine/game.ts') || id.endsWith('/src/engine/dialogue.ts'))
        code = code.replace(/'\.\.\/areas\/\*\/([^']+)'/g, (_, entry) =>
          JSON.stringify(areas.map((area) => '../areas/' + area + '/' + entry)));
      if (id.startsWith(resolve(root, 'src')) && code.includes('import.meta.glob')) {
        code = code.replace(/(import\.meta\.glob(?:<[^>]+>)?\()'([^']+opengame[^']*)'/g, "$1'./unity-fallback-people/*.glb'");
      }
      code = code.replace(/new URL\('([^']+)', import\.meta\.url\)/g, (_, file) => {
        const path = pathOf(resolve(dirname(id), file));
        if (asset.test(file)) builtAssets.add(path);
        return 'new URL(' + JSON.stringify(path) + ')';
      });
      if (id === sound) {
        code = code.slice(0, code.indexOf('export class Sound')) +
          'export { EFFECTS, FILES, RECORDED, filesOf, OUTDOORS, AMBIENCES }; export { Sound } from "../../unity/sound";';
      }
      if (id === text) {
        const from = code.indexOf('    const { width, height } = this.canvas;');
        const to = code.indexOf('    this.material.map!.needsUpdate = true;', from);
        if (from < 0 || to < 0) throw new Error('Panel.write canvas code moved');
        code = code.slice(0, from) + '    Object.assign(this.canvas, { panelText: { text, look: this.look } });\n' + code.slice(to);
      }
      if (id === screen) {
        code = code.replace("this.box(0, 0, 496, 384, '#e3e6ed');", "this.ctx.canvas.beginDrawing();\n    this.box(0, 0, 496, 384, '#e3e6ed');");
      }
      if (id === radio) code = code.replace("import { PositionalAudio } from 'three'", "import { PositionalAudio, Audio } from '../../../unity/radioAudio'");
      return code;
    },
  }],
  build: {
    target: 'es2023', write: false, minify: false, modulePreload: false, reportCompressedSize: false,
    lib: { entry: resolve(root, entry), formats: ['es'] },
    rolldownOptions: { input: resolve(root, entry), preserveEntrySignatures: 'strict', output: { format: 'es' } },
  },
});
const { output } = Array.isArray(result) ? result[0] : result;
const chunks = output.filter((file) => file.type === 'chunk');
const main = chunks.find((file) => file.isEntry).fileName;
if (output.length !== chunks.length) throw new Error('Unity build emitted external files');

// Keep Vite's lazy area chunks, each as an async factory inside the single classic script.
const dependencies = new Map();
const registrations = chunks.map(({ code, fileName }) => {
  const ast = parseAst(code, undefined, fileName);
  const edits = [];
  const imports = [];
  const exports = [];
  const add = (node, value) => edits.push({ start: node.start, end: node.end, value });
  const literal = (node) => {
    if (!node || typeof node.value !== 'string') throw new Error('Expected a bundled path in ' + fileName);
    const name = pathOf(resolve(root, dirname(fileName), node.value));
    if (!chunks.some((chunk) => chunk.fileName === name)) throw new Error('Missing bundled chunk ' + name);
    return name;
  };
  for (const node of ast.body) {
    if (node.type === 'ImportDeclaration') {
      const file = literal(node.source);
      imports.push(file);
      const load = 'await __craterLoadChunk(' + JSON.stringify(file) + ')';
      const namespace = node.specifiers.find((s) => s.type === 'ImportNamespaceSpecifier');
      if (!node.specifiers.length) add(node, load + ';');
      else if (namespace) add(node, 'const ' + namespace.local.name + ' = ' + load + ';');
      else {
        const fields = node.specifiers.map((s) =>
          JSON.stringify(s.imported?.name ?? s.imported?.value ?? 'default') + ': ' + s.local.name);
        add(node, 'const { ' + fields.join(', ') + ' } = ' + load + ';');
      }
    }
    if (node.type === 'ExportNamedDeclaration' && !node.declaration) {
      let prefix = '';
      if (node.source) {
        const file = literal(node.source);
        imports.push(file);
        prefix = '__reexports' + imports.length;
        add(node, 'const ' + prefix + ' = await __craterLoadChunk(' + JSON.stringify(file) + ');');
      } else add(node, '');
      for (const { local, exported } of node.specifiers) {
        const name = local.name ?? local.value;
        exports.push(JSON.stringify(exported.name ?? exported.value) + ': ' + (prefix ? prefix + '[' + JSON.stringify(name) + ']' : name));
      }
    } else if (node.type.startsWith('Export')) throw new Error('Unexpected export format in ' + fileName);
  }
  new Visitor({ ImportExpression(node) {
    add(node, '__craterLoadChunk(' + JSON.stringify(literal(node.source)) + ')');
  }, MetaProperty(node) {
    if (node.meta.name === 'import') add(node, '{ url: ' + JSON.stringify(fileName) + ' }');
  } }).visit(ast);
  for (const { start, end, value } of edits.sort((a, b) => b.start - a.start)) code = code.slice(0, start) + value + code.slice(end);
  dependencies.set(fileName, imports);
  return '__craterRegisterChunk(' + JSON.stringify(fileName) + ', async () => {\n' + code + '\nreturn {' + exports.join(', ') + '};\n});';
});
const checked = new Set();
function checkImports(file, chain = []) {
  if (chain.includes(file)) throw new Error('Circular bundled chunks: ' + [...chain, file].join(' → '));
  if (checked.has(file)) return;
  for (const next of dependencies.get(file)) checkImports(next, [...chain, file]);
  checked.add(file);
}
for (const file of dependencies.keys()) checkImports(file);

const script = '(function () {\n"use strict";\n' + system +
  '\nfunction boot(host) {\n' + platform + '\n' + registrations.join('\n') +
  '\nreturn __craterLoadChunk(' + JSON.stringify(main) + ');\n}\n' +
  'globalThis.CraterLake = createGame(boot, ' + testing + ');\n})();\n';
const folder = resolve(root, testing ? 'tests/out' : 'dist-unity');
await mkdir(folder, { recursive: true });
await writeFile(resolve(folder, testing ? 'unity-test.js' : 'game.js'), script);
console.log(`Unity script: ${(script.length / 1024 / 1024).toFixed(2)} MiB`);

if (!testing) {
  const files = [...builtAssets].filter((file) => {
    const localSound = /^src\/sounds\/([^/]+)\//.exec(file);
    // Folders of areas that are not in the app stay out. Others, such as wind and stove, belong to everybody.
    return !localSound || areas.includes(localSound[1]) || !existsSync(resolve(root, 'src/areas', localSound[1]));
  }).sort();
  await writeFile(resolve(folder, 'assets.json'), JSON.stringify(files, null, 2) + '\n');
  const wasm = await readFile(resolve(root, 'node_modules/@dimforge/rapier3d-compat/dist/rapier_wasm3d_bg.wasm'));
  if (createHash('sha256').update(wasm).digest('hex') !==
      '17cfa80eebd8de0291b948496dbffba724b98b489687f8272ca236a7bbf1dd4b')
    throw new Error('Rapier changed. Regenerate the Unity fallback with unity/rapier-fallback.mjs.');
  // Android packaging unpacks a .gz and drops the ending, so the app would look for a file that is not there.
  await Promise.all([
    copyFile(new URL('native.mjs', import.meta.url), resolve(folder, 'native.js')),
    copyFile(new URL('vendor/rapier.js.gz', import.meta.url), resolve(folder, 'rapier.js.gz.bytes')),
    copyFile(resolve(root, 'node_modules/@dimforge/rapier3d-compat/LICENSE'), resolve(folder, 'rapier-LICENSE.txt')),
  ]);
}
