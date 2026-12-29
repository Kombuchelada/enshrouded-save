// A world save built here in the game's layout (docs/FORMAT.md), for tests:
// a directory of named sections, world_metadata, base sections with their
// area's voxels, and an entity palette with records.

import { deflateRawSync, zstdCompressSync } from 'node:zlib';

/** A guid's 16 bytes as the game stores them: the first three fields little-endian. */
export function guidBytes(guid: string): Buffer {
  const b = Buffer.from(guid.replaceAll('-', ''), 'hex');
  return Buffer.concat([b.subarray(0, 4).toReversed(), b.subarray(4, 6).toReversed(), b.subarray(6, 8).toReversed(), b.subarray(8)]);
}

export const u16 = (n: number) => Buffer.from([n & 0xff, n >> 8]);
export const u32 = (n: number) => {
  const b = Buffer.alloc(4);
  b.writeUInt32LE(n);
  return b;
};

/** A save: the header, each section's block, and the directory block naming them. */
export function save(sections: [string, Buffer][]): Buffer {
  const head = Buffer.concat([Buffer.from('SV2C'), Buffer.alloc(44)]);
  const parts: Buffer[] = [head];
  const rows: Buffer[] = [];
  let at = head.length;
  for (const [name, b] of sections) {
    rows.push(Buffer.concat([u32(name.length), u32(at), u32(b.length), u32(0), u32(0)]));
    parts.push(b);
    at += b.length;
  }
  const dir = Buffer.concat([Buffer.from('S2BH'), u32(2), u16(13), u16(1), Buffer.alloc(8), ...rows, Buffer.from(sections.map(([n]) => n).join(''))]);
  parts.push(dir);
  return Buffer.concat(parts);
}

export function metadata(name: string, ageNs: bigint): Buffer {
  const b = Buffer.alloc(0x4b + name.length + 8);
  Buffer.from('S2BH').copy(b);
  b.writeUInt32LE(2, 4);
  b.writeUInt16LE(11, 8);
  b.writeUInt32LE(name.length, 0x47);
  b.write(name, 0x4b, 'utf8');
  b.writeBigUInt64LE(ageNs, 0x4b + name.length);
  return b;
}

/** Material ids as the voxels name them: 0x82 a ruin's wall, 0x8f a wood block (ids from 128 are blocks). */
export const CITYWALL = 0x82;
export const WOOD = 0x8f;
export const materialGuid = (id: number) => `a1d0c9b8-0000-4000-8000-0000000000${id.toString(16)}`;
const MATERIALS = { [CITYWALL]: materialGuid(CITYWALL), [WOOD]: materialGuid(WOOD) };

/**
 * A base section: its guid at 0x0e, its build area in voxels (0.5 m) at 0x1e,
 * its material table at 0x4b (id v is entry v - 1), then one chunk of 64
 * sub-blocks from 0x103b, each a material id (all 512 voxels) or a mixed
 * payload. Sub-blocks not given are air.
 */
export function base(guid: string, x: number, z: number, voxels: number, subBlocks: (number | Buffer)[] = [], materials: Record<number, string> = MATERIALS): Buffer {
  const b = Buffer.alloc(0x103b);
  Buffer.from('S2BH').copy(b);
  b.writeUInt16LE(2, 8);
  guidBytes(guid).copy(b, 0x0e);
  [x, 1500, z, x + voxels, 1500 + voxels, z + voxels].forEach((v, i) => b.writeUInt32LE(v, 0x1e + 4 * i));
  for (const [id, material] of Object.entries(materials)) guidBytes(material).copy(b, 0x4b + 16 * (Number(id) - 1));
  const blocks = Array.from({ length: 64 }, (_, i) => {
    const s = subBlocks[i] ?? 0;
    return typeof s === 'number' ? Buffer.from([s]) : Buffer.concat([Buffer.from([0xc0 | (s.length >> 8), s.length & 0xff]), s]);
  });
  return Buffer.concat([b, u16(7328), u16(1664), u16(2912), u16(6), ...blocks]);
}

/** entity_chunk00: the palette, then each record as some bytes, its marker, its u16 palette index and a few more. */
export function entities(palette: string[], records: ['placed' | 'world', number][]): Buffer {
  const record = (kind: 'placed' | 'world', index: number) =>
    Buffer.concat([Buffer.from([0x40, 0x7c, 0x63]), Buffer.from(kind === 'placed' ? [0x00, 0x20] : [0xff, 0x1f]), u16(index), Buffer.from([0x00, 0x00, 0xe0])]);
  const body = Buffer.concat([u16(palette.length), ...palette.map(guidBytes), ...records.map(([k, i]) => record(k, i))]);
  return Buffer.concat([Buffer.from('S2BH'), u32(2), u16(0x103), u16(24), zstdCompressSync(body)]);
}

/** A one-file zip as backups are made: local header, data, central directory, end record. */
export function zip(name: string, data: Buffer, method: 0 | 8): Buffer {
  const body = method === 8 ? deflateRawSync(data) : data;
  const n = Buffer.from(name);
  const local = Buffer.concat([u32(0x04034b50), u16(20), u16(0), u16(method), u32(0), u32(0), u32(body.length), u32(data.length), u16(n.length), u16(0), n]);
  const central = Buffer.concat([u32(0x02014b50), u16(20), u16(20), u16(0), u16(method), u32(0), u32(0), u32(body.length), u32(data.length), u16(n.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(0), n]);
  const end = Buffer.concat([u32(0x06054b50), u16(0), u16(0), u16(1), u16(1), u32(central.length), u32(local.length + body.length), u16(0)]);
  return Buffer.concat([local, body, central, end]);
}

// One mixed 8³ sub-block copied from real saves: terrain and air (ids 0-2),
// then with one Rough Wood Block (0x8f) placed in it, then a second on top.
export const BEFORE = Buffer.from('afacf2ca2babbcb2cf3aafacb7db2babedf7ca2aafbcb2ca3eefacb2de6faaf2ef8aaafcbba22affaea8cabf2baaf2ef8a3fffbbe2cbffeeb8f3df37040f24b4c3d2e0effa01071322303fd8e6f4fc030b192836455362f8fe212e3c4b5968768346515f6e7c8996a26e7682909ca8b5bf989da3afbbc7d4d9bbbcc2cedae6f1f10001020001020001020001020001020001020001020001021cb9', 'hex');
export const ONE_BLOCK = Buffer.from('afacf2ca2babbcb2cf3aafacb7db2babedd77eabbcf2ca2afbbcb3ca7abfa9cabf2baaf2ef8aaafcbba22affaea8cabf2bfefcef8a2fffbbe3ce7fdf00040f24b4c3d2e0effa01071322303fd8e6f4fc030b192836455362f8fe212e3c4b5968768346515f6e7c8996a26e7682909ca8b5bf989da3afbbc7d4d9bbbcc2cedae6f1f1000102000102000102008f01020001020001020001020001029004', 'hex');
export const TWO_BLOCKS = Buffer.from('afacf2ca2babbcb2cf3aafacb7db2babedd787df2aafbcb2ca3eefacb2de6faaf2ef8aaafcbba22affaea8cabf2baaf2ef8a3fffbbe2cbffeeb8f3df37040f24b4c3d2e0effa01071322303fd8e6f4fc030b192836455362f8fe212e3c4b5968768346515f6e7c8996a26e7682909ca8b5bf989da3afbbc7d4d9bbbcc2cedae6f1f1000102000102000102008f0102000102000102000102000102394e', 'hex');
