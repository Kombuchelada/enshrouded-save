// English names for what a save holds. The save names everything by guid;
// the names come from the game client's data (data/names.json, built by
// scripts/build-names.py). Items added by a game patch after the table was
// built read as unknown until it is rebuilt.

import { readFileSync } from 'node:fs';

/** What a placed object is, roughly, by its template's name. */
export type PlacedGroup = 'crafting' | 'storage' | 'bed' | 'light' | 'plant' | 'animal' | 'decoration';

export type Names = {
  /** Entity template guid → the English name of the item that places it, and its group. */
  templates: Record<string, [string, PlacedGroup]>;
  /** Entity template guid → the villager's name and role, or just the role. */
  villagers: Record<string, string>;
  /** Voxel material guid → the English name of the block (or terrain), and which it is. */
  materials: Record<string, [string, 'block' | 'terrain']>;
};

/** The names bundled with this package. */
export const names: Names = JSON.parse(readFileSync(new URL('../data/names.json', import.meta.url), 'utf8')) as Names;
