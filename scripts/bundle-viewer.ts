// Bundles the world viewer (viewer/) for the browser: the library's own source, with
// stand-ins for the parts of Node it uses. build-site.ts calls this.
//
//   node:zlib      viewer/node/zlib.ts (fzstd and fflate)
//   Buffer         viewer/node/buffer.ts (the buffer package)
//   src/names.ts   reads data/names.json from disk, so here the table is bundled instead

import { join } from 'node:path';
import { build } from 'esbuild';

const root = join(import.meta.dirname, '..');

export async function bundleViewer(outfile: string, entry = 'viewer/main.ts'): Promise<void> {
  await build({
    entryPoints: [join(root, entry)],
    outfile,
    bundle: true,
    minify: true,
    format: 'esm',
    target: 'es2022',
    alias: { 'node:zlib': join(root, 'viewer/node/zlib.ts') },
    inject: [join(root, 'viewer/node/buffer.ts')],
    plugins: [
      {
        name: 'names',
        setup(b) {
          b.onLoad({ filter: /[\\/]src[\\/]names\.ts$/ }, () => ({
            contents: `import table from '../data/names.json'; export const names = table;`,
            resolveDir: join(root, 'src'),
            loader: 'ts',
          }));
        },
      },
    ],
    logLevel: 'warning',
  });
}
