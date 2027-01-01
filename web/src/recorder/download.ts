import type { Part } from './storage';

const checksumTable = Uint32Array.from({ length: 256 }, (_, byte) => {
  for (let bit = 0; bit < 8; bit++) byte = (byte >>> 1) ^ (byte & 1 ? 0xedb88320 : 0);
  return byte;
});

/** The parts are already compressed, so the ZIP just holds the files together. */
export function archive(parts: Part[]) {
  const files: BlobPart[] = [];
  const directory: BlobPart[] = [];
  let offset = 0, directorySize = 0;
  const encoder = new TextEncoder();
  for (const { name, bytes } of parts) {
    let checksum = 0xffffffff;
    for (const byte of bytes) checksum = (checksum >>> 8) ^ checksumTable[(checksum ^ byte) & 255];
    checksum ^= 0xffffffff;
    const path = encoder.encode('recordings/' + name);
    const header = new DataView(new ArrayBuffer(30));
    header.setUint32(0, 0x04034b50, true);
    header.setUint16(4, 20, true);
    header.setUint16(12, 33, true); // DOS date for 1980-01-01
    header.setUint32(14, checksum, true);
    header.setUint32(18, bytes.length, true);
    header.setUint32(22, bytes.length, true);
    header.setUint16(26, path.length, true);
    const entry = new DataView(new ArrayBuffer(46));
    entry.setUint32(0, 0x02014b50, true);
    entry.setUint16(4, 20, true);
    new Uint8Array(entry.buffer, 6, 26).set(new Uint8Array(header.buffer, 4, 26));
    entry.setUint32(42, offset, true);
    files.push(header.buffer, path, bytes);
    directory.push(entry.buffer, path);
    offset += 30 + path.length + bytes.length;
    directorySize += 46 + path.length;
  }
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, parts.length, true);
  end.setUint16(10, parts.length, true);
  end.setUint32(12, directorySize, true);
  end.setUint32(16, offset, true);
  return new Blob([...files, ...directory, end.buffer], { type: 'application/zip' });
}
