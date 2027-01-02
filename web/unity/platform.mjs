// These bindings are local to the classic script. None are installed on globalThis.
const modules = new Map();
function __craterRegisterChunk(file, factory) { modules.set(file, { factory }); }
function __craterLoadChunk(file) {
  const module = modules.get(file);
  return module.ready ??= Promise.resolve().then(module.factory);
}

const unityHost = host;
const unitySeconds = () => clock / 1000;
const performance = { now: () => host.now() };
const unityGlobal = Object.create(globalThis, { performance: { value: performance } });
// PuerTS's V8 build omits the WebAssembly JavaScript API on Linux and Android.
// Only Rapier uses the translated module. Other libraries see the real global.
const rapierWebAssembly = globalThis.WebAssembly ?? {
  Instance: class {},
  instantiate: (_bytes, imports) => ({ instance: { exports: globalThis.craterRapier(imports) } }),
};
const navigator = { userAgent: '' };
const localStorage = {
  getItem: (key) => host.read(key),
  setItem: (key, value) => host.save(key, value),
  removeItem: (key) => host.save(key, null),
};
const addEventListener = () => {}; // Page and keyboard events belong to the browser entry.
const OffscreenCanvas = undefined;
class Event { constructor(type) { this.type = type; } }
const timers = new Map();
let clock = 0, nextTimer = 0;
function setTimeout(fn, ms = 0, ...args) {
  const id = ++nextTimer;
  const timer = { at: clock + ms, fn: () => fn(...args) };
  timers.set(id, timer);
  // Three's cached file reads can schedule a zero-delay callback during start.
  if (ms <= 0) Promise.resolve().then(() => { if (timers.delete(id)) timer.fn(); });
  return id;
}
function clearTimeout(id) { timers.delete(id); }
function tickTimers(dt) {
  clock += dt * 1000;
  for (const [id, timer] of [...timers]) {
    if (timer.at <= clock && timers.delete(id)) timer.fn();
  }
}
class MessageChannel {
  port1 = { onmessage: null, close() { this.onmessage = null; } };
  port2 = { postMessage: () => {
    const deliver = () => this.port1.onmessage?.();
    if (host.nextTask) host.nextTask(deliver);
    else Promise.resolve().then(deliver);
  }, close() {} };
}
class Worker {
  constructor(url) {
    this.file = url.href;
    if (!host.worker) Promise.resolve().then(() => {
      if (!this.closed) this.onerror?.(new Error('Worker unavailable'));
    });
  }
  postMessage(data) {
    if (!host.worker) return;
    Promise.resolve().then(() => {
      return host.worker(this.file, data);
    }).then((data) => { if (!this.closed) this.onmessage?.({ data }); },
      (error) => { if (!this.closed) this.onerror?.(error); });
  }
  terminate() { this.closed = true; }
}

const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function atob(text) {
  const parts = [];
  let bits = 0, value = 0, part = '';
  for (let i = 0; i < text.length && text[i] !== '='; i++) {
    const digit = alphabet.indexOf(text[i]);
    if (digit < 0) continue;
    value = (value << 6) | digit;
    bits += 6;
    if (bits < 8) continue;
    bits -= 8;
    part += String.fromCharCode((value >>> bits) & 255);
    if (part.length === 8192) { parts.push(part); part = ''; }
  }
  return parts.join('') + part;
}
class TextDecoder {
  decode(bytes = new Uint8Array()) {
    const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes.buffer ?? bytes, bytes.byteOffset, bytes.byteLength);
    let text = '';
    for (let i = 0; i < view.length;) {
      const first = view[i++];
      if (first < 128) { text += String.fromCharCode(first); continue; }
      const rest = first < 224 ? 1 : first < 240 ? 2 : 3;
      let point = first & (127 >> (rest + 1));
      for (let j = 0; j < rest; j++) point = (point << 6) | (view[i++] & 63);
      text += String.fromCodePoint(point <= 0x10ffff ? point : 0xfffd);
    }
    return text.replace(/^\uFEFF/, '');
  }
}
class TextEncoder {
  encode(text) {
    const bytes = [];
    for (const char of text) {
      const c = char.codePointAt(0);
      if (c < 128) bytes.push(c);
      else if (c < 2048) bytes.push(192 | c >> 6, 128 | c & 63);
      else if (c < 65536) bytes.push(224 | c >> 12, 128 | c >> 6 & 63, 128 | c & 63);
      else bytes.push(240 | c >> 18, 128 | c >> 12 & 63, 128 | c >> 6 & 63, 128 | c & 63);
    }
    return Uint8Array.from(bytes);
  }
}
class Path2D { constructor(path) { this.path = path; } }
class Headers {}
class AbortController { signal = { aborted: false }; abort() { this.signal.aborted = true; } }
class AbortSignal {}
class Request { constructor(url, options) { this.url = url; this.signal = options?.signal; } }
const blobs = new Map();
let nextBlob = 0;
class Blob {
  constructor([view], { type }) {
    this.asset = { bytes: view instanceof ArrayBuffer ? view : view.buffer.slice(view.byteOffset, view.byteOffset + view.byteLength), mime: type };
  }
}
class URL {
  constructor(path) {
    this.href = path;
    this.protocol = /^[a-z][a-z\d+.-]*:/i.exec(path)?.[0] ?? '';
  }
  static createObjectURL(blob) {
    const url = 'blob:unity/' + ++nextBlob;
    blobs.set(url, blob.asset);
    return url;
  }
  static revokeObjectURL(url) { blobs.delete(url); }
}
const self = { URL, performance };
async function fetch(request) {
  const file = typeof request === 'string' ? request : request.url;
  const arrayBuffer = async () => {
    const embedded = blobs.get(file);
    if (embedded) return embedded.bytes;
    if (file.startsWith('data:')) return Uint8Array.from(atob(file.split(',')[1]), (c) => c.charCodeAt(0)).buffer;
    return new Uint8Array(await host.fetch(file)).slice().buffer;
  };
  const text = async () => new TextDecoder().decode(await arrayBuffer());
  return { status: 200, ok: true, url: file, arrayBuffer, text, json: async () => JSON.parse(await text()) };
}

function imageElement() {
  const events = new Map();
  return {
    addEventListener(kind, handler) { events.set(kind, handler); },
    removeEventListener(kind) { events.delete(kind); },
    set src(file) {
      this.asset = blobs.get(file) ?? file;
      Promise.resolve().then(() => host.image?.(this.asset) ?? { width: 0, height: 0 })
        .then((size) => { Object.assign(this, size); events.get('load')?.call(this); },
          (error) => events.get('error')?.call(this, error));
    },
  };
}
function canvasElement() {
  const canvas = { width: 300, height: 150, drawing: [] };
  const commands = canvas.drawing;
  const state = { font: '10px sans-serif' };
  const stack = [];
  const methods = {
    measureText: (text) => ({ width: host.measureText?.(state.font, text) ?? text.length * (parseFloat(/\d+(?:\.\d+)?px/.exec(state.font)?.[0]) || 10) * 0.55 }),
    createImageData: (width, height) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }),
    save() { stack.push({ ...state }); commands.push(['save']); },
    restore() {
      const previous = stack.pop();
      if (previous) {
        for (const key of Object.keys(state)) delete state[key];
        Object.assign(state, previous);
      }
      commands.push(['restore']);
    },
    putImageData(image, x, y, ...dirty) {
      if (x === 0 && y === 0 && image.width === canvas.width && image.height === canvas.height && !dirty.length && !commands.length) {
        canvas.data = image.data;
      } else commands.push(['putImageData', image, x, y, ...dirty]);
    },
  };
  canvas.beginDrawing = () => { commands.length = 0; delete canvas.data; };
  let gradient = 0;
  const context = new Proxy(state, {
    set(target, key, value) {
      target[key] = value;
      commands.push(['set', key, value?.gradient ?? value]);
      return true;
    },
    get(target, key) {
      if (key === 'canvas') return canvas;
      if (key in target || typeof key !== 'string') return target[key];
      if (key in methods) return methods[key];
      if (key.endsWith('Gradient')) return (...args) => {
        const id = ++gradient;
        commands.push([key, id, ...args]);
        return { gradient: id, addColorStop: (...stop) => commands.push(['addColorStop', id, ...stop]) };
      };
      return (...args) => {
        commands.push([key, ...args]);
      };
    },
  });
  canvas.getContext = () => context;
  return canvas;
}
const element = (name) => name === 'img' ? imageElement() : name === 'canvas' ? canvasElement() : { style: {} };
const document = { createElement: element, createElementNS: (_ns, name) => element(name), body: { append() {} } };
