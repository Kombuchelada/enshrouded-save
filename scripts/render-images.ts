// Renders the README's and the site's images with headless Chromium (Playwright):
//
//   docs/images/icon.png             assets/icon.svg at 256×256
//   docs/images/social-preview.png   assets/social-preview.html at 1280×640: the site's
//                                    og:image and the repo's social preview
//   docs/images/cli-dark.png         assets/cli-session.txt as a terminal, dark and light
//   docs/images/cli-light.png
//
//   node scripts/render-images.ts
//
// The CLI session is real output from a real save, with the world's name changed.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, type Page } from '@playwright/test';

const root = join(import.meta.dirname, '..');
const assets = join(root, 'assets');
const out = join(root, 'docs/images');
const session = readFileSync(join(assets, 'cli-session.txt'), 'utf8').trimEnd().split('\n');

const escape = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
/** The session as HTML lines, the prompts marked. */
const terminal = (lines: string[]) =>
  lines.map((line) => (line.startsWith('$ ') ? `<span class="prompt">$</span> ${escape(line.slice(2))}` : escape(line))).join('\n');

async function size(page: Page, path: string, width: number, height: number) {
  const { readFile } = await import('node:fs/promises');
  const png = await readFile(path);
  const [w, h] = [png.readUInt32BE(16), png.readUInt32BE(20)];
  if (w !== width || h !== height) throw new Error(`${path} is ${w}×${h}, not ${width}×${height}`);
  await page.close();
  console.log(`Wrote ${path} (${Math.round(png.length / 1024)} KB)`);
}

const browser = await chromium.launch();
try {
  // The icon.
  let page = await browser.newPage({ viewport: { width: 256, height: 256 } });
  await page.goto(`file://${join(assets, 'icon.svg')}`);
  await page.screenshot({ path: join(out, 'icon.png'), omitBackground: true });
  await size(page, join(out, 'icon.png'), 256, 256);

  // The social preview: the first command's first lines.
  page = await browser.newPage({ viewport: { width: 1280, height: 640 } });
  await page.goto(`file://${join(assets, 'social-preview.html')}`);
  const first = session.slice(0, session.findIndex((line, i) => i > 0 && line.startsWith('$ ')));
  await page.$eval('#term', (el, html) => (el.innerHTML = html), terminal(first.slice(0, 11)));
  await page.evaluate('document.fonts.ready');
  await page.screenshot({ path: join(out, 'social-preview.png') });
  await size(page, join(out, 'social-preview.png'), 1280, 640);

  // The README's terminal, in both themes.
  const themes = {
    dark: { bg: '#262838', panel: '#1f2130', line: '#43476a', text: '#c9cce0', prompt: '#f6bd5c' },
    light: { bg: '#eceef6', panel: '#f8f9fc', line: '#c3c7da', text: '#262838', prompt: '#8a5a00' },
  };
  for (const [name, t] of Object.entries(themes)) {
    page = await browser.newPage({ viewport: { width: 960, height: 100 }, deviceScaleFactor: 2 });
    await page.setContent(`<!DOCTYPE html><style>
      body { margin: 0; padding: 20px; background: ${t.bg}; width: 960px; box-sizing: border-box; }
      pre { margin: 0; padding: 22px 24px; background: ${t.panel}; border: 1px solid ${t.line}; border-radius: 10px;
            color: ${t.text}; font: 14px/1.6 'DejaVu Sans Mono', Menlo, monospace; overflow: hidden; }
      .prompt { color: ${t.prompt}; font-weight: 700; }
      </style><pre>${terminal(session)}</pre>`);
    const path = join(out, `cli-${name}.png`);
    await page.locator('body').screenshot({ path });
    await page.close();
    console.log(`Wrote ${path}`);
  }
} finally {
  await browser.close();
}
