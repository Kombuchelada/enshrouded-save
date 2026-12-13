# No runtime dependencies

## Context

A save is zstd-compressed blocks, and backups are zip files. Reading them needs zstd and
deflate. The package is meant to be dropped into small tools (a dashboard, a bot, a script)
without bringing a dependency tree along.

## Decision

- **Node 24 or later**, which has `zlib.zstdDecompressSync` built in, and `inflateRawSync` for
  zip entries (`src/sections.ts`, `src/zip.ts`). `engines` says so.
- **No `dependencies`** in `package.json`. The zip reader is the few dozen lines a backup zip
  needs: find the entry, inflate it.
- **TypeScript that Node runs as it is**: erasable syntax only, explicit `.ts` imports.
  `node src/cli.ts` works without a build, and `tsc` with `rewriteRelativeImportExtensions`
  builds `dist/` for the package.

## Alternatives rejected

- **A zstd package** (WebAssembly or native). Native builds break installs; WebAssembly adds
  weight and startup time for something Node now does.
- **A zip library.** The general case (encryption, zip64, streaming) isn't needed for a backup
  holding one file.
- **Supporting older Node.** Node 22 has no zstd, so it would need the dependency above.

## Consequences

- `npm install enshrouded-save` installs one package.
- Users on Node 22 or earlier can't use it; the `engines` field and the README say so.
- `extractFromZip` handles what backup zips use (stored and deflated entries), not every zip.
