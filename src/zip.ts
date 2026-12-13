// One file out of a zip, enough for the backups dedicated-server images keep
// (a zip of the savegame folder): stored or deflated entries, no zip64.

import { inflateRawSync } from 'node:zlib';
import { bufferOf } from './sections.ts';

/**
 * The file in `zip` whose path is `name` or ends in `/name`, or null when
 * there is none or it is compressed some way other than deflate.
 */
export function extractFromZip(zip: Uint8Array, name: string): Buffer | null {
  const data = bufferOf(zip);
  const end = data.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (end < 0 || end + 22 > data.length) return null;
  const entries = data.readUInt16LE(end + 10);
  let at = data.readUInt32LE(end + 16);
  for (let i = 0; i < entries && at + 46 <= data.length; i++) {
    if (data.readUInt32LE(at) !== 0x02014b50) return null;
    const method = data.readUInt16LE(at + 10);
    const size = data.readUInt32LE(at + 20);
    const nameLength = data.readUInt16LE(at + 28);
    const extra = data.readUInt16LE(at + 30);
    const comment = data.readUInt16LE(at + 32);
    const local = data.readUInt32LE(at + 42);
    const path = data.toString('utf8', at + 46, at + 46 + nameLength);
    if (path === name || path.endsWith(`/${name}`)) {
      const start = local + 30 + data.readUInt16LE(local + 26) + data.readUInt16LE(local + 28);
      const body = data.subarray(start, start + size);
      return method === 0 ? body : method === 8 ? inflateRawSync(body) : null;
    }
    at += 46 + nameLength + extra + comment;
  }
  return null;
}
