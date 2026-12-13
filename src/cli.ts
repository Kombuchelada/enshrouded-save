#!/usr/bin/env node
// enshrouded-save: read an Enshrouded world save from the command line.

import { readFileSync, statSync } from 'node:fs';
import { basename } from 'node:path';
import { parseArgs } from 'node:util';
import { readSections } from './sections.ts';
import { blocksBuilt, type Baseline } from './voxels.ts';
import { readWorld, type World } from './world.ts';
import { extractFromZip } from './zip.ts';

const HELP = `Read an Enshrouded world save (world0.ksd, or a backup zip holding one).

Usage
  enshrouded-save <save>                 the world at a glance
  enshrouded-save altars <save>          each Flame Altar: size, position, blocks in its area
  enshrouded-save placed <save>          every kind of object players placed, with counts
  enshrouded-save built <older> <newer>  building blocks added and taken down between two saves
  enshrouded-save sections <save>        the save's sections and their sizes

Options
  --json      print JSON instead of text
  --version   print the version
  --help      print this

A save's altar areas include ruins the world generated there, so block counts
in one save are not what players built; "built" compares two saves for that.`;

const number = (n: number) => n.toLocaleString('en-US');
const signed = (n: number) => (n > 0 ? `+${number(n)}` : number(n));

function fail(message: string): never {
  process.stderr.write(`enshrouded-save: ${message}\n`);
  process.exit(1);
}

/** The save in a file: a .ksd as it is, or world0.ksd out of a zip. */
function load(path: string): Buffer {
  let data: Buffer;
  try {
    data = readFileSync(path);
  } catch (error) {
    fail(`can't read ${path}: ${(error as NodeJS.ErrnoException).code ?? String(error)}`);
  }
  if (data.subarray(0, 2).toString('latin1') === 'PK') {
    const save = extractFromZip(data, 'world0.ksd');
    if (!save) fail(`${path} is a zip with no world0.ksd in it`);
    return save;
  }
  return data;
}

function world(path: string, blocks: boolean): World {
  try {
    return readWorld(load(path), { blocks });
  } catch (error) {
    fail(`${path}: ${error instanceof Error ? error.message : String(error)}`);
  }
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
const modified = (path: string) => statSync(path).mtimeMs;

function age(ms: number): string {
  const hours = Math.floor(ms / 3_600_000);
  const days = Math.floor(hours / 24);
  return days ? `${plural(days, 'day')} ${plural(hours % 24, 'hour')}` : plural(hours, 'hour');
}

/** "1 at 160 m, 2 at 120 m": how many altars of each size. */
function sizes(w: World): string {
  const bySize = new Map<number, number>();
  for (const a of w.altars) bySize.set(a.size, (bySize.get(a.size) ?? 0) + 1);
  return [...bySize].map(([size, n]) => `${n} at ${size} m`).join(', ');
}

/** Rows of [right-aligned number, text], indented. */
function table(rows: [string, string][]): string {
  const width = Math.max(0, ...rows.map(([n]) => n.length));
  return rows.map(([n, text]) => `  ${n.padStart(width)}  ${text}`).join('\n');
}

const sum = (blocks: Record<string, number> | undefined) => Object.values(blocks ?? {}).reduce((a, b) => a + b, 0);

function show(path: string, json: boolean) {
  const w = world(path, true);
  if (json) return console.log(JSON.stringify(w, null, 2));
  const blocks = w.altars.reduce((n, a) => n + sum(a.blocks), 0);
  const lines = [
    `${w.name ?? 'An unnamed world'}${w.ageMs === null ? '' : `, ${age(w.ageMs)} old`}`,
    `${w.altars.length} Flame Altar${w.altars.length === 1 ? '' : 's'}${w.altars.length ? `: ${sizes(w)}` : ''}`,
    `${w.villagers.length} villager${w.villagers.length === 1 ? '' : 's'} rescued`,
    `${number(w.placed.total)} objects placed, of ${number(w.placed.items.length)} kinds`,
    `${number(blocks)} building blocks in altar areas, ruins included`,
  ];
  if (w.placed.items.length) lines.push('', 'Most placed', table(w.placed.items.slice(0, 10).map((i) => [number(i.count), i.name])));
  if (w.villagers.length) lines.push('', 'Villagers', ...w.villagers.map((v) => `  ${v}`));
  console.log(lines.join('\n'));
}

function altars(path: string, json: boolean) {
  const w = world(path, true);
  if (json) return console.log(JSON.stringify(w.altars, null, 2));
  if (!w.altars.length) return console.log('No Flame Altars.');
  const rows = w.altars.map((a) => {
    const top = Object.entries(a.blocks ?? {})[0];
    return [a.section, `${a.size} m`, `${a.x}, ${a.z}`, number(sum(a.blocks)), top ? `mostly ${top[0]}` : ''];
  });
  const head = ['Section', 'Size', 'Centre (m)', 'Blocks', ''];
  const widths = head.map((h, i) => Math.max(h.length, ...rows.map((r) => r[i]!.length)));
  const line = (cells: string[]) => cells.map((c, i) => (i === 1 || i === 3 ? c.padStart(widths[i]!) : c.padEnd(widths[i]!))).join('  ').trimEnd();
  console.log([line(head), ...rows.map(line)].join('\n'));
  console.log('\nBlocks include ruins the world put in an area. "built" compares two saves for what players built.');
}

function placed(path: string, json: boolean) {
  const w = world(path, false);
  if (json) return console.log(JSON.stringify(w.placed, null, 2));
  if (!w.placed.items.length) return console.log('Nothing placed.');
  console.log(`${number(w.placed.total)} objects placed, of ${number(w.placed.items.length)} kinds\n`);
  console.log(table(w.placed.items.map((i) => [number(i.count), i.name])));
}

function built(older: string, newer: string, json: boolean) {
  const [before, after] = [world(older, true), world(newer, true)];
  const baseline: Baseline = {};
  blocksBuilt(before.altars.map((a) => ({ id: a.id, blocks: a.blocks ?? {} })), baseline, modified(older));
  const result = blocksBuilt(after.altars.map((a) => ({ id: a.id, blocks: a.blocks ?? {} })), baseline, modified(newer));
  const added = after.altars.filter((a) => !before.altars.some((b) => b.id === a.id)).length;
  const gone = before.altars.filter((b) => !after.altars.some((a) => a.id === b.id)).length;
  if (json) return console.log(JSON.stringify({ ...result, altarsAdded: added, altarsRemoved: gone }, null, 2));
  console.log(`${signed(result.net)} building blocks between ${basename(older)} and ${basename(newer)} (added less taken down)`);
  if (added || gone) console.log(`Altars placed since: ${added}, removed: ${gone}. A new altar's area counts from the newer save; a removed one's is left out.`);
  if (result.byBlock.length) console.log(`\n${table(result.byBlock.map((b) => [signed(b.count), b.name]))}`);
}

function sections(path: string, json: boolean) {
  let list: [string, { type: number; size: number }][];
  try {
    list = [...readSections(load(path))].map(([name, s]) => [name, { type: s.type, size: s.body.length }]);
  } catch (error) {
    fail(`${path}: ${error instanceof Error ? error.message : String(error)}`);
  }
  if (json) return console.log(JSON.stringify(Object.fromEntries(list), null, 2));
  console.log(table(list.map(([name, s]) => [number(s.size), `${name} (type ${s.type})`])));
}

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { json: { type: 'boolean' }, help: { type: 'boolean', short: 'h' }, version: { type: 'boolean', short: 'v' } },
});
const json = values.json ?? false;
const [command, ...rest] = positionals;

if (values.version) {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string };
  console.log(pkg.version);
} else if (values.help || !command) {
  console.log(HELP);
} else if (command === 'altars' || command === 'placed' || command === 'sections') {
  if (rest.length !== 1) fail(`${command} takes one save`);
  ({ altars, placed, sections })[command](rest[0]!, json);
} else if (command === 'built') {
  if (rest.length !== 2) fail('built takes two saves, the older first');
  built(rest[0]!, rest[1]!, json);
} else if (command === 'show') {
  if (rest.length !== 1) fail('show takes one save');
  show(rest[0]!, json);
} else if (rest.length === 0) {
  show(command, json);
} else {
  fail(`no command "${command}"; see --help`);
}
