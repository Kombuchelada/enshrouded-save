// The Flame Altars where they stand: each build area drawn to scale at its
// place in the world, north up, over a kilometre grid. The smallest are drawn
// a little larger than they are, so they can be seen; the caption says so.

import type { Altar } from '../src/index.ts';
import { count, h, s } from './dom.ts';

const KM = 1000;
/** Short of this share of the view's width, a square is drawn at this share instead. */
const MIN_SHARE = 0.016;

export type AltarMap = { element: HTMLElement; /** Mark one altar, from the table beside the map; null for none. */ mark(id: string | null): void };

export function altarMap(altars: Altar[], onMark: (id: string | null) => void): AltarMap {
  // The view: every area with a margin, at least 2 km across, between square and 16:10.
  const x0 = Math.min(...altars.map((a) => a.x - a.size / 2));
  const x1 = Math.max(...altars.map((a) => a.x + a.size / 2));
  const z0 = Math.min(...altars.map((a) => a.z - a.size / 2));
  const z1 = Math.max(...altars.map((a) => a.z + a.size / 2));
  let width = Math.max(x1 - x0, 2 * KM) * 1.16;
  let height = Math.max(z1 - z0, 2 * KM) * 1.16;
  if (width / height > 1.6) height = width / 1.6;
  if (width / height < 1) width = height;
  const left = (x0 + x1) / 2 - width / 2;
  const north = (z0 + z1) / 2 + height / 2;
  const least = width * MIN_SHARE;

  let grid = '';
  for (let k = Math.ceil(left / KM) * KM; k < left + width; k += KM) grid += `M${k - left} 0V${height}`;
  for (let k = Math.ceil((north - height) / KM) * KM; k < north; k += KM) grid += `M0 ${north - k}H${width}`;

  const tip = h('div', { class: 'map-tip', hidden: true });
  const marks = new Map<string, { square: SVGElement; altar: Altar; side: number }>();
  const mark = (id: string | null) => {
    for (const [key, m] of marks) m.square.classList.toggle('is-marked', key === id);
    const m = id === null ? undefined : marks.get(id);
    tip.hidden = !m;
    if (!m) return;
    tip.textContent = `${m.altar.size} m altar`;
    tip.style.left = `${Math.min(88, Math.max(12, ((m.altar.x - left) / width) * 100))}%`;
    tip.style.top = `${((north - m.altar.z - m.side / 2) / height) * 100}%`;
  };
  const report = (id: string | null) => () => {
    mark(id);
    onMark(id);
  };

  const squares = altars.map((altar) => {
    const side = Math.max(altar.size, least);
    const [x, y] = [altar.x - left - side / 2, north - altar.z - side / 2];
    const square = s('rect', { class: 'map-altar', x, y, width: side, height: side, rx: side * 0.08 });
    // A larger, unseen square takes the pointer and the keyboard.
    const hit = s('rect', {
      class: 'map-hit', x: x - least, y: y - least, width: side + 2 * least, height: side + 2 * least, tabindex: 0, role: 'img',
      'aria-label': `Flame Altar, ${altar.size} m across, at ${count(altar.x)} east, ${count(altar.z)} north`,
    });
    hit.addEventListener('pointerenter', report(altar.id));
    hit.addEventListener('pointerleave', report(null));
    hit.addEventListener('focus', report(altar.id));
    hit.addEventListener('blur', report(null));
    marks.set(altar.id, { square, altar, side });
    return s('g', {}, square, hit);
  });

  const ruler = h('span', { class: 'map-ruler-bar' });
  ruler.style.width = `${(KM / width) * 100}%`;
  const element = h(
    'figure',
    { class: 'map' },
    h('div', { class: 'map-plot' }, s('svg', { viewBox: `0 0 ${width} ${height}`, role: 'group', 'aria-label': 'Map of the Flame Altars, north up' }, s('path', { class: 'map-grid', d: grid, 'aria-hidden': 'true' }), ...squares), tip),
    h('div', { class: 'map-ruler', 'aria-hidden': 'true' }, ruler, '1 km'),
    h('figcaption', { class: 'k-caption' }, altars.some((a) => a.size < least) ? 'Build areas to scale, north up. The smallest are enlarged so you can see them.' : 'Build areas to scale, north up.'),
  );
  return { element, mark };
}
