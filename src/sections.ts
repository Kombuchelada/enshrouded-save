// The save's container: "SV2C", then blocks that each start "S2BH", the last
// of them a directory of named sections. docs/FORMAT.md has the layout.

import { zstdDecompressSync } from 'node:zlib';

/** One named section: its block type and its body (decompressed, when the block was zstd). */
export type Section = { type: number; body: Buffer };

const ascii = (s: string) => Buffer.from(s, 'latin1');
const MAGIC = ascii('SV2C');
const BLOCK = ascii('S2BH');
const ZSTD = Buffer.from([0x28, 0xb5, 0x2f, 0xfd]);

/** The bytes as a Buffer, without copying them. */
export const bufferOf = (data: Uint8Array): Buffer => (Buffer.isBuffer(data) ? data : Buffer.from(data.buffer, data.byteOffset, data.byteLength));

/** Whether these bytes start like a world save. */
export const isSave = (data: Uint8Array): boolean => bufferOf(data).subarray(0, 4).equals(MAGIC);

/**
 * A guid in the save's byte order (the first three fields little-endian), as
 * text, the way the game's own tools and kfc-parser print it.
 */
export function guidAt(b: Buffer, at: number): string {
  const hex = (from: number, to: number, reverse: boolean) => {
    const bytes = [...b.subarray(at + from, at + to)];
    return (reverse ? bytes.toReversed() : bytes).map((x) => x.toString(16).padStart(2, '0')).join('');
  };
  return `${hex(0, 4, true)}-${hex(4, 6, true)}-${hex(6, 8, true)}-${hex(8, 10, false)}-${hex(10, 16, false)}`;
}

/** Every named section of a save, in the directory's order. Throws when the bytes are not a world save. */
export function readSections(save: Uint8Array): Map<string, Section> {
  const data = bufferOf(save);
  if (!isSave(data)) throw new Error('not an Enshrouded world save (no SV2C header)');
  const dir = data.subarray(data.lastIndexOf(BLOCK));
  const namesAt = dir.indexOf(ascii('world_metadata'));
  // The directory's first row is always world_metadata's: name length 14, at offset 48.
  const first = Buffer.alloc(8);
  first.writeUInt32LE(14, 0);
  first.writeUInt32LE(48, 4);
  let row = dir.indexOf(first);
  if (namesAt < 0 || row < 0 || row > namesAt) throw new Error('the save’s directory wasn’t found');
  const out = new Map<string, Section>();
  let nameAt = namesAt;
  for (; row + 20 <= namesAt; row += 20) {
    const length = dir.readUInt32LE(row);
    const offset = dir.readUInt32LE(row + 4);
    const size = dir.readUInt32LE(row + 8);
    const name = dir.toString('latin1', nameAt, nameAt + length);
    nameAt += length;
    const raw = data.subarray(offset, offset + size);
    if (!raw.subarray(0, 4).equals(BLOCK)) continue;
    const type = raw.readUInt16LE(8);
    const z = raw.indexOf(ZSTD);
    const body = type & 0x100 && z >= 0 && z < 40 ? zstdDecompressSync(raw.subarray(z)) : raw;
    out.set(name, { type: type & 0xff, body });
  }
  return out;
}
