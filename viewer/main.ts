// The world viewer: a save dropped on the page, read in the browser and shown.
// Nothing is sent anywhere: the page's Content-Security-Policy allows no
// connection but to this site and its visit counter.

import type { Altar, PlacedItem } from '../src/index.ts';
import { byId, count, duration, h, plural, signed } from './dom.ts';
import { altarMap } from './map.ts';
import { DifferentWorlds, newestOf, readSave, Unreadable, type Comparison, type Save } from './open.ts';

const ROWS = 12;
const page = byId('viewer');
const status = byId('status');
const picker = byId<HTMLInputElement>('file');
let saves: Save[] = [];
/** What files do to the world shown: take its place, join it as another save, or join it if they can (a drop). */
type Mode = 'replace' | 'add' | 'either';
let picking: Mode = 'replace';

const say = (text: string, problem = false) => {
  status.textContent = text;
  status.classList.toggle('is-problem', problem);
  status.hidden = !text;
};

function pick(mode: Mode) {
  picking = mode;
  picker.click();
}

async function open(files: { name: string; bytes: () => Promise<ArrayBuffer> }[], mode: Mode) {
  if (!files.length) return;
  say('Reading…');
  // Let the page draw that before the reading holds it.
  await new Promise((done) => setTimeout(done, 30));
  try {
    const read: Save[] = [];
    for (const file of files) read.push(readSave(file.name, new Uint8Array(await file.bytes())));
    let next = mode === 'replace' ? read : [...saves, ...read];
    let result: ReturnType<typeof newestOf>;
    try {
      result = newestOf(next);
    } catch (error) {
      if (mode !== 'either' || !(error instanceof DifferentWorlds)) throw error;
      result = newestOf((next = read));
    }
    saves = next;
    show(result.current, result.comparison);
    say('');
  } catch (error) {
    say(error instanceof Unreadable ? error.message : 'That file couldn’t be read.', true);
  }
}
const openFiles = (list: Iterable<File>, mode: Mode) => open([...list].map((f) => ({ name: f.name, bytes: () => f.arrayBuffer() })), mode);

const example = (name: string, path: string) => ({ name, bytes: async () => (await fetch(path)).arrayBuffer() });
const openExample = () => open([example('the example save', 'example/world0.ksd'), example('its older backup', 'example/world0-older.ksd')], 'replace');

const section = (id: string, title: string, ...children: (Node | string)[]) => h('section', { class: 'k-sec', 'aria-labelledby': id }, h('h2', { id }, title), ...children);
const cell = (value: string, label: string) => h('li', {}, h('b', {}, value), h('span', {}, label));

/** The most common block in an altar's area, which is often a ruin's: a hint at which base this is. */
const mostly = (altar: Altar) => Object.keys(altar.blocks ?? {})[0] ?? 'No building blocks';

function altarSection(altars: Altar[]): HTMLElement {
  if (!altars.length) return section('altars', 'Flame Altars', h('p', {}, 'None yet. Each one placed in the world shows here, where it stands.'));
  const rows = new Map<string, HTMLElement>();
  const map = altarMap(altars, (id) => {
    for (const [key, row] of rows) row.classList.toggle('is-marked', key === id);
  });
  const body = h('tbody');
  for (const altar of altars) {
    const row = h('tr', {}, h('td', { class: 'num' }, `${altar.size} m`), h('td', { class: 'num' }, count(altar.x)), h('td', { class: 'num' }, count(altar.z)), h('td', {}, mostly(altar)));
    row.addEventListener('pointerenter', () => map.mark(altar.id));
    row.addEventListener('pointerleave', () => map.mark(null));
    rows.set(altar.id, row);
    body.append(row);
  }
  const head = h('thead', {}, h('tr', {}, h('th', { class: 'num' }, 'Size'), h('th', { class: 'num' }, 'East'), h('th', { class: 'num' }, 'North'), h('th', {}, 'Most common block')));
  return section(
    'altars',
    'Flame Altars',
    h('div', { class: 'altars' }, map.element, h('div', {}, h('div', { class: 'table-scroll' }, h('table', {}, head, body)), h('p', { class: 'k-caption' }, 'Positions are in metres. The most common block counts the ruins in an altar’s area as well as what you built.'))),
  );
}

/** Rows of names and numbers with a bar for each, the longest list cut short until asked for. */
function ranked(rows: { name: string; note?: string; value: number }[], format: (n: number) => string): HTMLElement {
  const most = Math.max(...rows.map((r) => Math.abs(r.value)), 1);
  const list = h('ol', { class: 'ranked' });
  const draw = (all: boolean) =>
    list.replaceChildren(
      ...(all ? rows : rows.slice(0, ROWS)).map((r) => {
        const bar = h('i', { class: r.value < 0 ? 'bar is-less' : 'bar', 'aria-hidden': 'true' });
        bar.style.width = `${(Math.abs(r.value) / most) * 100}%`;
        return h('li', {}, h('span', { class: 'ranked-name' }, r.name, ...(r.note ? [h('small', {}, r.note)] : [])), h('span', { class: 'ranked-value' }, format(r.value)), h('span', { class: 'ranked-track' }, bar));
      }),
    );
  draw(false);
  const box = h('div', {}, list);
  if (rows.length > ROWS) {
    const more = h('button', { class: 'k-btn', type: 'button' }, `Show all ${count(rows.length)}`);
    more.addEventListener('click', () => {
      draw(true);
      more.remove();
    });
    box.append(more);
  }
  return box;
}

function builtSection(comparison: Comparison | null): HTMLElement {
  if (!comparison) {
    const add = h('button', { class: 'k-btn', type: 'button' }, 'Add an older save');
    add.addEventListener('click', () => pick('add'));
    return section('built', 'Blocks built', h('p', {}, 'One save can’t say what you built, because an altar’s area also holds the ruins that were there before you. Add an older save or backup of this world to see the blocks you’ve added since.'), add);
  }
  const { net, byBlock, spanMs, older, altarsAdded, altarsRemoved } = comparison;
  const altars = [altarsAdded ? `${plural(altarsAdded, 'altar')} placed since: ${altarsAdded === 1 ? 'its area counts' : 'their areas count'} from the newer save.` : '', altarsRemoved ? `${plural(altarsRemoved, 'altar')} removed since, not counted.` : ''].filter(Boolean).join(' ');
  return section(
    'built',
    'Blocks built',
    h('p', {}, h('strong', {}, `${signed(net)} blocks`), ` in ${duration(spanMs)} of the world’s time, since ${older.file}: added, less taken down, inside your altars’ areas. ${altars}`),
    ...(byBlock.length ? [ranked(byBlock.map((b) => ({ name: b.name, value: b.count })), signed)] : []),
  );
}

function placedSection(items: PlacedItem[], total: number): HTMLElement {
  if (!total) return section('placed', 'Objects placed', h('p', {}, 'None yet: furniture, lights, crafting stations and decorations show here.'));
  const results = h('div');
  const search = h('input', { type: 'search', id: 'search', autocomplete: 'off', placeholder: 'Lantern, chest, window…' });
  const draw = () => {
    const wanted = search.value.trim().toLowerCase();
    const found = wanted ? items.filter((i) => i.name.toLowerCase().includes(wanted) || i.group.includes(wanted)) : items;
    results.replaceChildren(found.length ? ranked(found.map((i) => ({ name: i.name, note: i.group, value: i.count })), count) : h('p', {}, `Nothing placed matches “${search.value.trim()}”.`));
  };
  search.addEventListener('input', draw);
  draw();
  return section('placed', 'Objects placed', h('p', {}, `${count(total)} objects of ${plural(items.length, 'kind')}, not counting building blocks.`), h('p', { class: 'search' }, h('label', { for: 'search' }, 'Find an object'), search), results);
}

function show({ world, file }: Save, comparison: Comparison | null) {
  const another = h('button', { class: 'k-btn', type: 'button' }, 'Open another world');
  another.addEventListener('click', () => pick('replace'));
  const title = h('h1', { class: 'k-h1', tabindex: -1 }, world.name || 'An unnamed world');
  page.replaceChildren(
    h('div', { class: 'world-head' }, h('div', {}, title, h('p', { class: 'k-lede' }, world.ageMs === null ? `Read from ${file}.` : `Running for ${duration(world.ageMs)}, read from ${file}.`)), another),
    h(
      'ul',
      { class: 'k-cells tallies' },
      cell(count(world.altars.length), world.altars.length === 1 ? 'Flame Altar' : 'Flame Altars'),
      cell(count(world.villagers.length), world.villagers.length === 1 ? 'villager rescued' : 'villagers rescued'),
      cell(count(world.placed.total), 'objects placed'),
      comparison ? cell(signed(comparison.net), 'blocks built between the saves') : cell('—', 'blocks built: add an older save'),
    ),
    altarSection(world.altars),
    builtSection(comparison),
    placedSection(world.placed.items, world.placed.total),
    section('villagers', 'Villagers', world.villagers.length ? h('ul', { class: 'villagers' }, ...world.villagers.map((v) => h('li', {}, v[0]!.toUpperCase() + v.slice(1)))) : h('p', {}, 'None rescued yet.')),
  );
  document.body.classList.add('has-world');
  title.focus({ preventScroll: true });
  window.scrollTo({ top: 0 });
}

byId('choose').addEventListener('click', () => pick('replace'));
byId('example').addEventListener('click', () => void openExample());
picker.addEventListener('change', () => {
  void openFiles(picker.files ?? [], picking);
  picker.value = '';
});

// The whole page takes a drop.
let over = 0;
const dragging = (on: boolean) => document.body.classList.toggle('is-dragging', on);
window.addEventListener('dragenter', (event) => {
  event.preventDefault();
  dragging(++over > 0);
});
window.addEventListener('dragleave', () => dragging(--over > 0));
window.addEventListener('dragover', (event) => event.preventDefault());
window.addEventListener('drop', (event) => {
  event.preventDefault();
  over = 0;
  dragging(false);
  void openFiles(event.dataTransfer?.files ?? [], 'either');
});
