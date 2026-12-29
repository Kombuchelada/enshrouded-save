# The world viewer runs the library's own reader in the browser

## Context

The [world viewer](https://kombuchelada.github.io/enshrouded-save/viewer/) shows a save to people
who won't install Node. The library uses Node's zlib (zstd and deflate) and `Buffer`, which
browsers don't have, and it has no runtime dependencies ([0002](0002-no-runtime-dependencies.md)).

## Decision

- `scripts/bundle-viewer.ts` bundles `src/` itself for the browser, with stand-ins for the parts
  of Node it uses: fzstd and fflate for zlib, and the `buffer` package. All are dev dependencies;
  the published package has none of them.
- The save is read on the visitor's computer. The page's Content-Security-Policy lets it connect
  only to its own site and the visit counter, so the promise that a save is never uploaded
  doesn't rest on the code alone.
- The example world is made up, and written in the game's format by the tests' own builder, so it
  goes through the same reader.

## Alternatives rejected

- **A second reader for the browser.** Two readers of an undocumented format would drift apart.
- **Reading saves on a server.** It would cost money to run, and ask people to upload their world.
- **Taking `Buffer` and zlib out of the library.** Cleaner for browsers, but it changes the
  public types (`Section.body` is a `Buffer`) for one page's sake.

## Consequences

- A format fix in `src/` reaches the viewer when the site is next deployed, without a release.
- New uses of Node in `src/` need a stand-in, or the bundle fails to build.
