// A world save read into plain figures: the world's name and age, its Flame
// Altars, the villagers rescued, what players placed, and (optionally) the
// building blocks in each altar's area. docs/FORMAT.md has the layout.

import { names as bundled, type Names, type PlacedGroup } from './names.ts';
import { readSections, guidAt } from './sections.ts';
import { areaBlocks } from './voxels.ts';

export type Altar = {
  /** The altar's guid: stable from save to save (the section names are not). */
  id: string;
  /** The section it was read from, `base00` and on. */
  section: string;
  /** Its build area's width, in metres. */
  size: number;
  /** The build area's centre on the map, in metres. */
  x: number;
  z: number;
  /**
   * Building blocks in the area by name, most first, when read with
   * `blocks: true`. This counts ruins the world placed there too: compare
   * saves with `blocksBuilt` for what players built.
   */
  blocks?: Record<string, number>;
};

export type PlacedItem = { name: string; group: PlacedGroup; count: number };

export type World = {
  name: string | null;
  /** How long the world has existed, by the game's clock, in ms. */
  ageMs: number | null;
  /** One per Flame Altar, widest first. */
  altars: Altar[];
  /** The villagers rescued, by name or role, A to Z. */
  villagers: string[];
  /** Objects players placed (furniture, lights, stations, plants…), not building blocks. */
  placed: {
    total: number;
    /** Each kind with its count, most first. */
    items: PlacedItem[];
    groups: Partial<Record<PlacedGroup, number>>;
  };
};

export type ReadOptions = {
  /** Names to use in place of the bundled ones. */
  names?: Names;
  /** Also count the building blocks in each altar's area (about 40 ms for a large world). */
  blocks?: boolean;
};

const BASE = /^base\d+$/;

/** A world save's figures. Throws when the bytes are not a world save. */
export function readWorld(save: Uint8Array, options: ReadOptions = {}): World {
  const names = options.names ?? bundled;
  const sections = readSections(save);

  const meta = sections.get('world_metadata')?.body;
  let name: string | null = null;
  let ageMs: number | null = null;
  if (meta && meta.length >= 0x4b) {
    const length = meta.readUInt32LE(0x47);
    if (length < 256 && meta.length >= 0x4b + length + 8) {
      name = meta.toString('utf8', 0x4b, 0x4b + length);
      ageMs = Number(meta.readBigUInt64LE(0x4b + length) / 1_000_000n);
    }
  }

  const altars: Altar[] = [];
  for (const [section, { body }] of sections) {
    if (!BASE.test(section) || body.length < 0x36) continue;
    // The build area in voxels (0.5 m): x0, y0, z0, x1, y1, z1.
    const x0 = body.readUInt32LE(0x1e);
    const z0 = body.readUInt32LE(0x26);
    const x1 = body.readUInt32LE(0x2a);
    const size = (x1 - x0) / 2;
    const altar: Altar = { id: guidAt(body, 0x0e), section, size, x: Math.round(x0 / 2 + size / 2), z: Math.round(z0 / 2 + size / 2) };
    if (options.blocks) altar.blocks = areaBlocks(body, names.materials).blocks;
    altars.push(altar);
  }

  // Entity records: a u16 palette of template guids, then records whose
  // template index follows the marker 00 20 (placed or spawned) or ff 1f
  // (placed by the world, with saved state).
  const villagers = new Set<string>();
  const counts = new Map<string, number>();
  const chunk = sections.get('entity_chunk00')?.body;
  if (chunk && chunk.length >= 2) {
    const n = chunk.readUInt16LE(0);
    const palette = Array.from({ length: n }, (_, i) => guidAt(chunk, 2 + 16 * i));
    for (let at = 2 + 16 * n; at + 4 <= chunk.length; at++) {
      const a = chunk[at]!;
      const b = chunk[at + 1]!;
      const placed = a === 0x00 && b === 0x20;
      if (!placed && !(a === 0xff && b === 0x1f)) continue;
      const guid = palette[chunk.readUInt16LE(at + 2)];
      if (!guid) continue;
      const villager = names.villagers[guid];
      if (villager) villagers.add(villager);
      if (placed && names.templates[guid]) counts.set(guid, (counts.get(guid) ?? 0) + 1);
    }
  }
  const byName = new Map<string, PlacedItem>();
  const groups: Partial<Record<PlacedGroup, number>> = {};
  let total = 0;
  for (const [guid, count] of counts) {
    const [label, group] = names.templates[guid]!;
    const item = byName.get(label) ?? { name: label, group, count: 0 };
    item.count += count;
    byName.set(label, item);
    groups[group] = (groups[group] ?? 0) + count;
    total += count;
  }

  return {
    name,
    ageMs,
    altars: altars.toSorted((a, b) => b.size - a.size || a.section.localeCompare(b.section)),
    villagers: [...villagers].toSorted(),
    placed: { total, items: [...byName.values()].toSorted((a, b) => b.count - a.count || a.name.localeCompare(b.name)), groups },
  };
}
