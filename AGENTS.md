# AGENTS.md

enshrouded-save reads Enshrouded world saves (`world0.ksd`): a TypeScript library and a CLI
for Node 24+, with no runtime dependencies ([ADR 0002](docs/adr/0002-no-runtime-dependencies.md)).
[docs/FORMAT.md](docs/FORMAT.md) documents the format.

## Checks

Run these before every push. CI (`.github/workflows/ci.yml`) is the full list: when it gains a
job, run that too.

```sh
pnpm check                 # oxlint, tsc, vitest, tsc build
pnpm coverage              # tests with coverage of src/
pnpm pack --dry-run        # what the package ships
actionlint                 # the workflows
pnpm test:ui               # builds the site, then the world viewer in a browser
```

The source runs under Node's type stripping: erasable TypeScript only (no enums, namespaces or
parameter properties), and relative imports name the `.ts` file.

## Contracts

- **The exports and their types**, and **each CLI command's `--json` shape**, are the public
  API. Before 1.0 a change to them is a minor version and a CHANGELOG entry; never change one
  silently.
- **docs/FORMAT.md** is a contract with people writing their own readers. When the code learns
  something about the format, FORMAT.md changes in the same commit, including its table of what
  is understood and how well.
- **Blocks built is net change since first sighting**, keyed by altar guid
  ([0001](docs/adr/0001-blocks-built-is-net-change.md), [0004](docs/adr/0004-altars-keyed-by-guid.md)).
  Never present a single save's block count as what players built.
- **data/names.json** comes only from `scripts/build-names.py`. kfc-parser is run as a tool;
  none of its code goes into this repository ([0003](docs/adr/0003-names-from-the-client.md)).
- No runtime dependencies. The viewer's are dev dependencies, bundled into the site only.
- **A save dropped on the world viewer never leaves the browser.** The page's
  Content-Security-Policy enforces it; don't widen `connect-src`. The viewer (`viewer/`) bundles
  `src/` itself ([0005](docs/adr/0005-the-viewer-runs-the-library.md)), so format code goes in
  `src/`, never there.
- `site/kit/` is a copy of the shared Kombuchelada design kit, synced by `scripts/sync-kit.sh` in
  `kombuchelada.github.io`. Never edit it here; this site's own styles go in `site/site.css`.
- Saves are read, never written.

## Tests

- Tests build saves from bytes with `test/build.ts`, or use the real sub-block payloads kept
  there. Don't commit a real world save: they're large and they're someone's world.
- A new test protects a contract, goes red on a credible regression, and isn't covered already.
  Say which in the commit message.

## Commits and PRs

- Branch from `main`. Changes reach `main` through PRs, and the maintainer merges them.
- Commit subjects are imperative and about the product. The body says what changed and why.
  End with a `Co-Authored-By:` trailer for the agent.
- A PR body says what changed, how it was tested (with evidence, such as CLI output on a real
  save), and what wasn't checked. It ends with
  `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.
- Nothing private in the repository: no real players' names, server addresses or world saves.

## Releasing

A user-visible change adds a line under `## [Unreleased]` in `CHANGELOG.md`. To release, follow
[docs/RELEASING.md](docs/RELEASING.md). Pushing a `v*` tag publishes a release, so push one only
when the maintainer asks.
