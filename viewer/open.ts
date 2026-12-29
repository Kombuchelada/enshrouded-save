// A dropped file as a world, and two of them compared. Reading is the
// library's (src/); this adds what a page has to say when a file is not a world.

import { blocksBuilt, extractFromZip, isSave, readWorld, type Baseline, type Built, type World } from '../src/index.ts';

export type Save = { file: string; world: World };

/** A file that can't be shown, in words for the page. */
export class Unreadable extends Error {}
/** Two saves that aren't of one world. */
export class DifferentWorlds extends Unreadable {}

const includes = (bytes: Uint8Array, text: string) => Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).includes(text);

/** The world in a file: a world save, or a backup zip with a world0.ksd in it. */
export function readSave(file: string, bytes: Uint8Array): Save {
  let save: Uint8Array | null = bytes;
  try {
    if (bytes[0] === 0x50 && bytes[1] === 0x4b) save = extractFromZip(bytes, 'world0.ksd');
    if (!save) throw new Unreadable(`${file} has no world0.ksd in it.`);
    if (!isSave(save)) throw new Unreadable(`${file} isn’t an Enshrouded save. A world is a file named world0.ksd.`);
    // The directory of a save's sections isn't compressed, so a world names this one in plain text.
    if (!includes(save, 'world_metadata')) throw new Unreadable(`${file} is an Enshrouded file, but not a world: characters and settings have files of their own. A world is a file named world0.ksd.`);
    return { file, world: readWorld(save, { blocks: true }) };
  } catch (error) {
    if (error instanceof Unreadable) throw error;
    throw new Unreadable(`${file} couldn’t be read. If the game was saving at that moment, copy the file again or try a backup.`);
  }
}

export type Comparison = Built & {
  older: Save;
  /** The world's own time between the two saves, in ms. */
  spanMs: number;
  altarsAdded: number;
  altarsRemoved: number;
};

const age = (save: Save) => save.world.ageMs ?? 0;

/** The newest of several saves of one world, and what was built since the oldest. */
export function newestOf(saves: Save[]): { current: Save; comparison: Comparison | null } {
  const byAge = saves.toSorted((a, b) => age(a) - age(b));
  const [older, current] = [byAge[0]!, byAge.at(-1)!];
  if (older === current) return { current, comparison: null };
  const [before, after] = [older.world.altars, current.world.altars];
  const shared = after.filter((a) => before.some((b) => b.id === a.id)).length;
  if (before.length && after.length && !shared) throw new DifferentWorlds(`${older.file} and ${current.file} have no Flame Altar in common, so they look like different worlds.`);
  const baseline: Baseline = {};
  const areas = (save: Save) => save.world.altars.map((a) => ({ id: a.id, blocks: a.blocks ?? {} }));
  blocksBuilt(areas(older), baseline, 0);
  const built = blocksBuilt(areas(current), baseline, 1);
  return { current, comparison: { ...built, older, spanMs: age(current) - age(older), altarsAdded: after.length - shared, altarsRemoved: before.length - shared } };
}
