// The viewer's example: a made-up world, saved twice, in the game's own format (test/build.ts),
// so the page reads it the way it reads a real one. No one's real world is in this repository.

import { base, entities, metadata, save } from '../test/build.ts';
import { names } from '../src/index.ts';

const HOUR_NS = 3_600_000_000_000n;
const AIR = 0;

const templateOf = (item: string) => Object.entries(names.templates).find(([, [name]]) => name === item)?.[0] ?? missing(item);
const villagerOf = (who: string) => Object.entries(names.villagers).find(([, name]) => name === who)?.[0] ?? missing(who);
const materialOf = (block: string) => Object.entries(names.materials).find(([, [name]]) => name === block)?.[0] ?? missing(block);
function missing(name: string): never {
  throw new Error(`the names table has no ${name}`);
}

/** A sub-block with `n` voxels of a material and air in the rest, as the game packs it (docs/FORMAT.md, "Mixed sub-blocks"). */
function part(id: number, n: number): Buffer {
  const bits: number[] = [];
  for (const length of [n, 512 - n]) {
    bits.push(1);
    for (const digit of length.toString(2).slice(1)) bits.push(1, Number(digit));
    bits.push(0);
  }
  const packed = Buffer.alloc(Math.ceil(bits.length / 8));
  bits.forEach((bit, i) => (packed[i >> 3]! |= bit << (i & 7)));
  return Buffer.concat([packed, Buffer.from([AIR, id]), Buffer.alloc(2)]);
}

const BLOCKS = ['Citywall Block', 'Rough Stone Block', 'Half-Timbered Block', 'Granite Shingle Roof Block', 'Refined Wood Block', 'Mixed Sandstone Block'];
const materials = Object.fromEntries(BLOCKS.map((name, i) => [128 + i, materialOf(name)]));
/** An area's sub-blocks holding so many of each block. */
const area = (counts: Record<string, number>) =>
  Object.entries(counts).flatMap(([name, n]) => {
    const id = 128 + BLOCKS.indexOf(name);
    return [...Array.from({ length: Math.floor(n / 512) }, () => id), ...(n % 512 ? [part(id, n % 512)] : [])];
  });

type Placed = [name: string, count: number];
type Site = { size: number; x: number; z: number; blocks: Record<string, number> };

function world(hours: bigint, sites: Site[], villagers: string[], placed: Placed[]): Buffer {
  const palette = [...villagers.map(villagerOf), ...placed.map(([name]) => templateOf(name))];
  const records = [...villagers.map((_, i) => ['world', i] as ['world', number]), ...placed.flatMap(([, n], i) => Array.from({ length: n }, () => ['placed', villagers.length + i] as ['placed', number]))];
  return save([
    ['world_metadata', metadata('Long Night', hours * HOUR_NS)],
    ...sites.map((site, i): [string, Buffer] => [
      `base${String(i).padStart(2, '0')}`,
      base(`e0000000-0000-4000-8000-${String(i).padStart(12, '0')}`, (site.x - site.size / 2) * 2, (site.z - site.size / 2) * 2, site.size * 2, area(site.blocks), materials),
    ]),
    ['entity_chunk00', entities(palette, records)],
  ]);
}

/** The example world now, and a backup from nine days before. */
export function exampleWorld(): { newer: Buffer; older: Buffer } {
  const ruins = { 'Citywall Block': 9_214, 'Rough Stone Block': 1_180 };
  const outposts: Site[] = [
    { size: 80, x: 8021, z: 1523, blocks: { 'Mixed Sandstone Block': 6_310 } },
    { size: 40, x: 4332, z: 6597, blocks: { 'Rough Stone Block': 420 } },
    { size: 40, x: 5120, z: 3010, blocks: {} },
    { size: 40, x: 6610, z: 2240, blocks: { 'Refined Wood Block': 233 } },
  ];
  return {
    older: world(
      812n,
      [{ size: 160, x: 3714, z: 1295, blocks: { ...ruins, 'Half-Timbered Block': 1_402, 'Refined Wood Block': 890 } }, ...outposts],
      ['Alchemist', 'Farmer', 'Hunter', 'Oswald Anders, blacksmith'],
      [['Wall Lantern', 18], ['Large Iron Window Frame', 11], ['Fine Stone Fence', 20]],
    ),
    newer: world(
      1031n,
      [
        { size: 160, x: 3714, z: 1295, blocks: { ...ruins, 'Citywall Block': 8_790, 'Half-Timbered Block': 5_874, 'Granite Shingle Roof Block': 2_204, 'Refined Wood Block': 412 } },
        ...outposts,
        { size: 40, x: 7010, z: 6120, blocks: { 'Citywall Block': 610 } },
        { size: 120, x: 6068, z: 4768, blocks: { 'Rough Stone Block': 7_715 } },
      ],
      ['Alchemist', 'Bard', 'Cade Hawthorn, carpenter', 'Farmer', 'Hunter', 'Oswald Anders, blacksmith'],
      [
        ['Wide Carved Wooden Window Frame', 64], ['Wall Lantern', 34], ['Large Iron Window Frame', 53], ['Fine Stone Fence', 42], ['Ancient Column', 28], ['Stone Floor Drain', 19],
        ['Silver Chest', 12], ['Camp Bed', 6], ['Crypt Chandelier', 5], ['Sugar Cane Seedling', 24], ['Blast Furnace', 1], ['Spinning Wheel', 1], ['Loom', 1], ['Kiln', 2], ['Dog Pillow', 3], ['Capybara', 2],
      ],
    ),
  };
}
