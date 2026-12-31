// WebGL entry points include browser and driver time on ANGLE SwiftShader.
// Allocation without source data and GPU-generated mipmaps submit no pixel bytes.
export function driveGl(gl, record) {
  let active = false;
  let time = 0, textures = 0, buffers = 0, links = 0;
  const names = new Set();
  for (let prototype = Object.getPrototypeOf(gl); prototype && prototype !== Object.prototype; prototype = Object.getPrototypeOf(prototype)) {
    for (const [name, descriptor] of Object.entries(Object.getOwnPropertyDescriptors(prototype))) {
      if (name !== 'constructor' && typeof descriptor.value === 'function') names.add(name);
    }
  }
  for (const name of names) {
    const call = gl[name];
    gl[name] = function (...args) {
      if (!active && !record) return call.apply(this, args);
      const start = performance.now();
      try { return call.apply(this, args); }
      finally {
        if (active) {
          time += performance.now() - start;
          if (name === 'linkProgram') links++;
          if (name === 'bufferData' || name === 'bufferSubData') {
            const data = args[name === 'bufferData' ? 1 : 2];
            if (ArrayBuffer.isView(data)) buffers += (args[4] || data.length - (args[3] || 0)) * data.BYTES_PER_ELEMENT;
            else if (data instanceof ArrayBuffer) buffers += data.byteLength;
          }
          if (name === 'texImage2D' || name === 'texSubImage2D') {
            const sub = name === 'texSubImage2D';
            const explicit = args.length >= 9;
            const image = args[explicit ? 8 : sub ? 6 : 5];
            if (image != null) {
              const width = explicit ? args[sub ? 4 : 3] : image.width ?? image.videoWidth;
              const height = explicit ? args[sub ? 5 : 4] : image.height ?? image.videoHeight;
              const format = args[explicit ? 6 : sub ? 4 : 3];
              const type = args[explicit ? 7 : sub ? 5 : 4];
              const channels = format === gl.RED ? 1 : format === gl.RG ? 2 : format === gl.RGB ? 3 : 4;
              const packed = type === gl.UNSIGNED_SHORT_5_6_5 || type === gl.UNSIGNED_SHORT_4_4_4_4 || type === gl.UNSIGNED_SHORT_5_5_5_1;
              textures += width * height * (packed ? 2 : channels * (type === gl.FLOAT ? 4 : type === gl.HALF_FLOAT ? 2 : 1));
            }
          }
          if (name === 'compressedTexImage2D' || name === 'compressedTexSubImage2D') {
            const data = args[name === 'compressedTexImage2D' ? 6 : 7];
            textures += typeof data === 'number' ? data : data.byteLength;
          }
        }
        if (record) record(name, start);
      }
    };
  }
  return {
    begin() { time = textures = buffers = links = 0; active = true; },
    end() { active = false; return { time, textures, buffers, links }; },
    time: () => time,
  };
}
