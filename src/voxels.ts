// The voxels in a Flame Altar's build area. docs/FORMAT.md, "Altar areas"
// and "Mixed sub-blocks", has the layout this reads.
//
// A material id from 128 up is a building block; below that, terrain. One
// placed block is one voxel (0.5 m).

import { guidAt } from './sections.ts';
import type { Names } from './names.ts';

const GUID_AT = 0x0e;
const TABLE_AT = 0x4b;
const CHUNKS_AT = 0x103b;
const VOXELS = 512;

/** Material ids from this one up are building blocks. */
export const FIRST_BLOCK_ID = 128;

/**
 * The voxels of one mixed 8×8×8 sub-block, counted by material id (0 is
 * air). The counts always add up to 512. Throws on a payload that doesn't
 * parse.
 */
export function decodeSubBlock(payload: Uint8Array): Map<number, number> {
  const end = payload.length - 2; // the 2-byte check at the end
  if (end < 1) throw new Error('payload too short');
  let bit = 0;
  const next = () => {
    const at = bit >> 3;
    if (at >= end) throw new Error('the bit section runs past the payload');
    return (payload[at]! >> (bit++ & 7)) & 1;
  };
  let materialAt = end - 1;
  let current = 0;
  let previous = 0;
  const counts = new Map<number, number>();
  for (let total = 0; total < VOXELS; ) {
    const flag = next();
    let length = 1;
    while (next()) length = 2 * length + next();
    if (flag) {
      if (materialAt < (bit + 7) >> 3) throw new Error('material bytes overlap the bit section');
      previous = current;
      current = payload[materialAt--]!;
    } else {
      [previous, current] = [current, previous];
    }
    counts.set(current, (counts.get(current) ?? 0) + length);
    total += length;
    if (total > VOXELS) throw new Error(`material runs pass ${VOXELS}`);
  }
  return counts;
}

/** The building blocks in one altar's area. */
export type AreaBlocks = {
  /** The altar's guid. */
  id: string;
  /** Building-block voxels by block name, most first. */
  blocks: Record<string, number>;
  /** Sub-blocks that didn't parse, left out of `blocks`. */
  unread: number;
};

/** The guid of the altar a base section belongs to. */
export const altarIdOf = (base: Buffer): string => guidAt(base, GUID_AT);

/** Every building block in one base section's area: ruins the world put there as well as players' own. */
export function areaBlocks(base: Buffer, materials: Names['materials']): AreaBlocks {
  if (base.length < CHUNKS_AT) throw new Error('base section too short');
  const byId = new Map<number, number>();
  const add = (id: number, n: number) => {
    if (id >= FIRST_BLOCK_ID) byId.set(id, (byId.get(id) ?? 0) + n);
  };
  let unread = 0;
  for (let at = CHUNKS_AT; at + 8 <= base.length; ) {
    const x = base.readUInt16LE(at);
    const y = base.readUInt16LE(at + 2);
    const z = base.readUInt16LE(at + 4);
    const level = base.readUInt16LE(at + 6);
    if (x % 32 || y % 32 || z % 32 || level !== 6) break;
    at += 8;
    for (let i = 0; i < 64 && at < base.length; i++) {
      const head = base[at]!;
      if (head < 0xc0) {
        add(head, VOXELS);
        at += 1;
        continue;
      }
      const length = ((head & 0x3f) << 8) | base[at + 1]!;
      try {
        for (const [id, n] of decodeSubBlock(base.subarray(at + 2, at + 2 + length))) add(id, n);
      } catch {
        unread++;
      }
      at += 2 + length;
    }
  }
  const byName = new Map<string, number>();
  for (const [id, n] of byId) {
    const name = materials[guidAt(base, TABLE_AT + 16 * (id - 1))]?.[0] ?? `Unknown block ${id}`;
    byName.set(name, (byName.get(name) ?? 0) + n);
  }
  return { id: altarIdOf(base), blocks: Object.fromEntries([...byName].toSorted((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))), unread };
}

/** Each altar area's blocks as first seen, by altar guid: when, and by block name. */
export type Baseline = Record<string, { t: number; blocks: Record<string, number> }>;

export type Built = {
  /** Blocks added less blocks taken down, over every altar area, since each was first seen. */
  net: number;
  /** When the earliest of those areas was first seen, or null with no altars. */
  since: number | null;
  /** Net change by block name, largest gain first; blocks taken down are negative. */
  byBlock: { name: string; count: number }[];
};

/**
 * What players built in the altar areas. An altar's area also holds whatever
 * ruins the world put there, so a raw count says little: this compares each
 * area with how it was when first seen. An area missing from `baseline` is
 * added to it as it is now, at `t`, so pass the same baseline again (or keep
 * it, it is plain JSON) to count on from there.
 */
export function blocksBuilt(areas: Pick<AreaBlocks, 'id' | 'blocks'>[], baseline: Baseline, t: number): Built {
  const change = new Map<string, number>();
  let since: number | null = null;
  for (const area of areas) {
    const first = (baseline[area.id] ??= { t, blocks: { ...area.blocks } });
    since = since === null ? first.t : Math.min(since, first.t);
    for (const name of new Set([...Object.keys(area.blocks), ...Object.keys(first.blocks)])) {
      const d = (area.blocks[name] ?? 0) - (first.blocks[name] ?? 0);
      if (d) change.set(name, (change.get(name) ?? 0) + d);
    }
  }
  let net = 0;
  for (const n of change.values()) net += n;
  return {
    net,
    since,
    byBlock: [...change].map(([name, count]) => ({ name, count })).toSorted((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
  };
}
