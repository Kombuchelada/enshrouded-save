// Building blocks: voxel payloads copied from real saves (before and after
// placing one and two Rough Wood Blocks) decode to 0, 1 and 2 blocks, a
// uniform sub-block counts all 512, and terrain counts for nothing. Then
// blocksBuilt counts each altar area against how it was first seen, so ruins
// already there don't count, blocks taken down are taken off, and a new altar
// over a ruin adds nothing.

import { expect, test } from 'vitest';
import { blocksBuilt, readWorld, type Baseline, type Names } from '../src/index.ts';
import { BEFORE, CITYWALL, ONE_BLOCK, TWO_BLOCKS, WOOD, base, materialGuid, metadata, save } from './build.ts';

const NAMES: Names = {
  templates: {},
  villagers: {},
  materials: { [materialGuid(CITYWALL)]: ['Citywall Block', 'block'], [materialGuid(WOOD)]: ['Rough Wood Block', 'block'] },
};
const HOME = 'aa000000-0000-4000-8000-000000000001';
const RUIN = 'aa000000-0000-4000-8000-000000000002';

/** The altars of a save whose main altar's area holds `subBlocks`; with `ruin`, a second altar over a ruin. */
function altarsOf(subBlocks: (number | Buffer)[], ruin = false) {
  const data = save([
    ['world_metadata', metadata('My World 1', 1n)],
    ['base00', base(HOME, 7000, 2800, 80, subBlocks)],
    ...(ruin ? [['base01', base(RUIN, 9000, 2800, 80, [CITYWALL, CITYWALL])] as [string, Buffer]] : []),
  ]);
  return readWorld(data, { names: NAMES, blocks: true }).altars.map((a) => ({ id: a.id, blocks: a.blocks! }));
}

test('an altar area’s blocks are counted voxel by voxel, by name, terrain and air left out', () => {
  expect(altarsOf([BEFORE, CITYWALL])[0]!.blocks).toEqual({ 'Citywall Block': 512 });
  expect(altarsOf([ONE_BLOCK, CITYWALL])[0]!.blocks).toEqual({ 'Citywall Block': 512, 'Rough Wood Block': 1 });
  expect(altarsOf([TWO_BLOCKS, CITYWALL])[0]!.blocks).toEqual({ 'Citywall Block': 512, 'Rough Wood Block': 2 });
});

test('blocks built count each area against how it was first seen: placed added, taken down taken off, ruins left out', () => {
  const baseline: Baseline = {};
  expect(blocksBuilt(altarsOf([BEFORE, CITYWALL, CITYWALL]), baseline, 1_000)).toEqual({ net: 0, since: 1_000, byBlock: [] });
  expect(blocksBuilt(altarsOf([ONE_BLOCK, CITYWALL, CITYWALL]), baseline, 2_000)).toEqual({ net: 1, since: 1_000, byBlock: [{ name: 'Rough Wood Block', count: 1 }] });
  // Two blocks placed, a ruin wall's 512 taken down and 512 wood put in its place, and a new altar over a ruin.
  expect(blocksBuilt(altarsOf([TWO_BLOCKS, CITYWALL, WOOD], true), baseline, 3_000)).toEqual({
    net: 2,
    since: 1_000,
    byBlock: [
      { name: 'Rough Wood Block', count: 514 },
      { name: 'Citywall Block', count: -512 },
    ],
  });
  expect(JSON.parse(JSON.stringify(baseline))).toEqual(baseline);
});
