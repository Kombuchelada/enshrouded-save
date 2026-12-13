// The CLI's `built`: two saves on disk, the second with a block placed and a
// ruin wall taken down, read through a backup zip for the older one.

import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, expect, test } from 'vitest';
import { BEFORE, CITYWALL, ONE_BLOCK, base, metadata, save, zip } from './build.ts';

const dir = mkdtempSync(join(tmpdir(), 'enshrouded-save-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const HOME = 'aa000000-0000-4000-8000-000000000001';
const world = (subBlocks: (number | Buffer)[]) => save([['world_metadata', metadata('Test', 1n)], ['base00', base(HOME, 7000, 2800, 80, subBlocks)]]);
const cli = (...args: string[]) => execFileSync(process.execPath, [join(import.meta.dirname, '../src/cli.ts'), ...args], { encoding: 'utf8' });

test('built compares an older save (here in a zip) with a newer one', () => {
  writeFileSync(join(dir, 'old.zip'), zip('savegame/world0.ksd', world([BEFORE, CITYWALL, CITYWALL]), 8));
  writeFileSync(join(dir, 'new.ksd'), world([ONE_BLOCK, CITYWALL]));
  const out = JSON.parse(cli('built', join(dir, 'old.zip'), join(dir, 'new.ksd'), '--json'));
  // The bundled names don't know the test's material guids, so blocks are named by id.
  expect(out).toMatchObject({ net: -511, byBlock: [{ name: 'Unknown block 143', count: 1 }, { name: 'Unknown block 130', count: -512 }], altarsAdded: 0, altarsRemoved: 0 });
});
