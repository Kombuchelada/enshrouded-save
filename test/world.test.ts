// readWorld over a save built in the game's layout (build.ts): the world's
// name and age, one altar per base section with its guid, area and centre,
// the villagers whichever way the save marks them, and the placed objects
// counted by the item that places them (only `00 20` records, only known
// templates). And a backup zip's world0.ksd, stored, deflated or in a folder.

import { expect, test } from 'vitest';
import { extractFromZip, readWorld, type Names } from '../src/index.ts';
import { base, entities, metadata, save, zip } from './build.ts';

const VILLAGER = '0b6f3a12-77c1-4d2e-9a10-5c3e2f1d0a01';
const WORLD_VILLAGER = '0b6f3a12-77c1-4d2e-9a10-5c3e2f1d0a02';
const LANTERN = '1c2d3e4f-5a6b-4c7d-8e9f-a0b1c2d3e401';
const CHEST = '1c2d3e4f-5a6b-4c7d-8e9f-a0b1c2d3e402';
const UNNAMED = '1c2d3e4f-5a6b-4c7d-8e9f-a0b1c2d3e403';
const HOME = 'aa000000-0000-4000-8000-000000000001';
const OUTPOST = 'aa000000-0000-4000-8000-000000000002';

const NAMES: Names = {
  templates: { [LANTERN]: ['Wall Lantern', 'light'], [CHEST]: ['Wooden Chest', 'storage'] },
  villagers: { [VILLAGER]: 'Oswald Anders, blacksmith', [WORLD_VILLAGER]: 'Bard' },
  materials: {},
};

const SAVE = save([
  ['world_metadata', metadata('My World 1', 33n * 86_400n * 1_000_000_000n)],
  ['base00', base(OUTPOST, 15921, 2925, 80)],
  ['base01', base(HOME, 7267, 2430, 320)],
  [
    'entity_chunk00',
    entities(
      [VILLAGER, WORLD_VILLAGER, LANTERN, CHEST, UNNAMED],
      [
        ['placed', 0],
        ['world', 1], // a villager the world placed and saved still counts as rescued
        ['placed', 2],
        ['placed', 2],
        ['placed', 2],
        ['placed', 3],
        ['world', 3], // a chest the world placed is not the players'
        ['placed', 4], // no item places it
        ['placed', 900], // past the palette: noise
      ],
    ),
  ],
]);

test('a save reads as its world: name, age, altars, villagers and placed objects', () => {
  expect(readWorld(SAVE, { names: NAMES })).toEqual({
    name: 'My World 1',
    ageMs: 33 * 86_400_000,
    altars: [
      { id: HOME, section: 'base01', size: 160, x: 3714, z: 1295 },
      { id: OUTPOST, section: 'base00', size: 40, x: 7981, z: 1483 },
    ],
    villagers: ['Bard', 'Oswald Anders, blacksmith'],
    placed: {
      total: 4,
      items: [
        { name: 'Wall Lantern', group: 'light', count: 3 },
        { name: 'Wooden Chest', group: 'storage', count: 1 },
      ],
      groups: { light: 3, storage: 1 },
    },
  });
});

test('bytes that are not a world save are refused', () => {
  expect(() => readWorld(Buffer.from('PK\x03\x04 not a save'))).toThrow(/not an Enshrouded world save/);
});

test('a backup zip gives back the save in it, deflated, stored or in a folder, and nothing for another name', () => {
  expect(extractFromZip(zip('world0.ksd', SAVE, 8), 'world0.ksd')?.equals(SAVE)).toBe(true);
  expect(extractFromZip(zip('world0.ksd', SAVE, 0), 'world0.ksd')?.equals(SAVE)).toBe(true);
  expect(extractFromZip(zip('savegame/world0.ksd', SAVE, 8), 'world0.ksd')?.equals(SAVE)).toBe(true);
  expect(extractFromZip(zip('other.ksd', SAVE, 8), 'world0.ksd')).toBeNull();
});
