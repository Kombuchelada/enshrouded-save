// The world viewer in a real browser, where the library runs over stand-ins
// for Node's zlib and Buffer (scripts/bundle-viewer.ts): saves dropped on the
// page read as the library reads them, two of them say what was built, and no
// request leaves the page while it does. And a file that is no world is
// refused in words, leaving the world on the page.

import { expect, test, type Page } from '@playwright/test';
import { names } from '../../src/index.ts';
import { BEFORE, CITYWALL, ONE_BLOCK, base, entities, metadata, save, zip } from '../build.ts';

const HOME = 'aa000000-0000-4000-8000-000000000001';
const OUTPOST = 'aa000000-0000-4000-8000-000000000002';
const HOUR = 3_600_000_000_000n;
const guidOf = (table: Record<string, unknown>, wanted: string) => Object.entries(table).find(([, name]) => String(name).split(',')[0] === wanted)![0];
const PALETTE = [guidOf(names.villagers, 'Bard'), guidOf(names.templates, 'Wall Lantern')];

const older = save([['world_metadata', metadata('Long Night', 24n * HOUR)], ['base00', base(HOME, 7267, 2430, 320, [BEFORE, CITYWALL, CITYWALL])]]);
const newer = save([
  ['world_metadata', metadata('Long Night', 75n * HOUR)],
  ['base00', base(OUTPOST, 15921, 2925, 80)],
  ['base01', base(HOME, 7267, 2430, 320, [ONE_BLOCK, CITYWALL])],
  ['entity_chunk00', entities(PALETTE, [['world', 0], ['placed', 1], ['placed', 1]])],
]);

async function drop(page: Page, ...files: [string, Buffer][]) {
  const data = await page.evaluateHandle((list) => {
    const transfer = new DataTransfer();
    for (const [name, bytes] of list) transfer.items.add(new File([new Uint8Array(bytes)], name));
    return transfer;
  }, files.map(([name, bytes]): [string, number[]] => [name, [...bytes]]));
  await page.dispatchEvent('body', 'drop', { dataTransfer: data });
}

test.beforeEach(async ({ page }) => {
  await page.route(/cloudflareinsights/, (route) => route.abort());
  await page.goto('/viewer/');
});

test('two saves dropped together, one in a backup zip, show the newer world and what was built, sending nothing', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url()));
  await drop(page, ['world0.ksd', newer], ['backup.zip', zip('savegame/world0.ksd', older, 8)]);

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Long Night');
  await expect(page.getByText('Running for 3 days 3 hours, read from world0.ksd.')).toBeVisible();
  await expect(page.getByRole('img', { name: 'Flame Altar, 160 m across, at 3,714 east, 1,295 north' })).toBeVisible();
  await expect(page.getByRole('img', { name: /^Flame Altar, / })).toHaveCount(2);
  await expect(page.getByRole('region', { name: 'Villagers' })).toContainText('Bard');
  await expect(page.getByRole('region', { name: 'Objects placed' }).getByRole('listitem')).toHaveText(/Wall Lantern.*2/);
  // One block placed and a ruin's 512 taken down, as the command line's `built` counts it.
  await expect(page.getByRole('region', { name: 'Blocks built' })).toContainText('−511 blocks in 2 days 3 hours of the world’s time, since backup.zip');
  expect(requests).toEqual([]);
});

test('a file that is no world is refused in words, and the world on the page stays', async ({ page }) => {
  await drop(page, ['world0.ksd', newer]);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Long Night');

  await drop(page, ['character0.ksd', save([['character', Buffer.from('S2BH')]])]);
  await expect(page.getByRole('status')).toContainText('character0.ksd is an Enshrouded file, but not a world');
  await drop(page, ['notes.txt', Buffer.from('not a save')]);
  await expect(page.getByRole('status')).toContainText('notes.txt isn’t an Enshrouded save');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Long Night');
});
