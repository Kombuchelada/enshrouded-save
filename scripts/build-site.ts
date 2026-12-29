// Assembles the project site (https://kombuchelada.github.io/enshrouded-save/) into a static
// directory: site/ as it is, the landing page's terminal filled in from assets/cli-session.txt,
// docs/FORMAT.md rendered into site/format.template.html as format/index.html, and the images
// it uses. The world viewer's code (viewer/) is bundled into viewer/viewer.js, with an example
// world beside it. The font comes with the Kombuchelada kit in site/kit/.
//
//   node scripts/build-site.ts [out-dir]   default: build/site, which is cleared first
//
// The Pages workflow runs this and deploys the result. To look at it locally:
//   python3 -m http.server --bind 127.0.0.1 8000 --directory build/site

import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { Marked, type Tokens } from 'marked';
import { bundleViewer } from './bundle-viewer.ts';
import { exampleWorld } from './example-world.ts';

const root = join(import.meta.dirname, '..');
const out = resolve(process.argv[2] ?? join(root, 'build/site'));
const REPO = 'https://github.com/Kombuchelada/enshrouded-save/blob/main/';

const escape = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
/** GitHub's heading anchors: lower case, punctuation dropped, spaces to hyphens. */
const slug = (text: string) =>
  text
    .toLowerCase()
    .replace(/<[^>]+>/g, '')
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .trim()
    .replace(/\s/g, '-');

rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, 'format'), { recursive: true });

// site/, but the template.
for (const name of readdirSync(join(root, 'site'))) {
  if (!name.endsWith('.template.html')) cpSync(join(root, 'site', name), join(out, name), { recursive: true });
}

// The landing page's terminal.
const session = readFileSync(join(root, 'assets/cli-session.txt'), 'utf8')
  .trimEnd()
  .split('\n')
  .map((line) => (line.startsWith('$ ') ? `<span class="prompt">$</span> ${escape(line.slice(2))}` : escape(line)))
  .join('\n');
const index = readFileSync(join(out, 'index.html'), 'utf8');
if (!index.includes('<!-- session -->')) throw new Error('site/index.html has no <!-- session --> to fill');
writeFileSync(join(out, 'index.html'), index.replace('<!-- session -->', session));

// The format page.
const headings: { depth: number; text: string; id: string }[] = [];
const marked = new Marked({
  renderer: {
    heading({ tokens, depth }: Tokens.Heading) {
      const html = this.parser.parseInline(tokens);
      const id = slug(html);
      if (depth === 2 || depth === 3) headings.push({ depth, text: html.replace(/<[^>]+>/g, ''), id });
      return `<h${depth} id="${id}">${html}</h${depth}>\n`;
    },
    link({ href, tokens }: Tokens.Link) {
      // Links to the repository's files go to GitHub; anchors and full URLs stay.
      const to = /^(#|https?:)/.test(href) ? href : REPO + href.replace(/^\.\.\//, '').replace(/^\.\//, 'docs/');
      return `<a href="${to}">${this.parser.parseInline(tokens)}</a>`;
    },
  },
});
// Each table sits in a box that scrolls sideways, so a wide one doesn't widen the page.
const content = (await marked.parse(readFileSync(join(root, 'docs/FORMAT.md'), 'utf8')))
  .replaceAll('<table>', '<div class="table-scroll"><table>')
  .replaceAll('</table>', '</table></div>');
const toc = `<ol>\n${headings.map((h) => `<li${h.depth === 3 ? ' class="sub"' : ''}><a href="#${h.id}">${h.text}</a></li>`).join('\n')}\n</ol>`;
const template = readFileSync(join(root, 'site/format.template.html'), 'utf8');
writeFileSync(join(out, 'format/index.html'), template.replace(/<!-- The format page:[\s\S]*?-->\n/, '').replace('<!-- toc -->', toc).replace('<!-- content -->', content));

// The world viewer.
await bundleViewer(join(out, 'viewer/viewer.js'));
const example = exampleWorld();
mkdirSync(join(out, 'viewer/example'));
writeFileSync(join(out, 'viewer/example/world0.ksd'), example.newer);
writeFileSync(join(out, 'viewer/example/world0-older.ksd'), example.older);

// Images.
mkdirSync(join(out, 'images'));
for (const image of ['icon.png', 'social-preview.png']) cpSync(join(root, 'docs/images', image), join(out, 'images', image));
cpSync(join(root, 'assets/icon.svg'), join(out, 'images/icon.svg'));

console.log(`Site written to ${out}`);
