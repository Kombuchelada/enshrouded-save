# Design decisions

Short records of the decisions that shape enshrouded-save: the context, what was decided, the
alternatives rejected, and the consequences.

| # | Decision |
| --- | --- |
| [0001](0001-blocks-built-is-net-change.md) | "Blocks built" is the net change since each altar area was first seen |
| [0002](0002-no-runtime-dependencies.md) | No runtime dependencies: Node 24's own zstd and zip inflate, TypeScript Node can run |
| [0003](0003-names-from-the-client.md) | The names table is generated from the game client, with kfc-parser as a tool only |
| [0004](0004-altars-keyed-by-guid.md) | Altars are keyed by guid, not by section name |
| [0005](0005-the-viewer-runs-the-library.md) | The world viewer bundles the library's own reader for the browser, and a save never leaves it |

These were written when the package was split out of the project it was first built in, from the
code and from the decisions as they were made there. That history is in a private repository,
so the records don't link commits.

To add one, take the next number and keep it short. A decision earns a record when it's hard
to undo, would surprise a reader of the code, and came from a real trade-off.
