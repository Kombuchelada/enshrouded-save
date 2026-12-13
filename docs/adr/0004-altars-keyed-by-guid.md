# Altars are keyed by guid, not by section name

## Context

Each Flame Altar's data is a section named `base00`, `base01` and on. Comparing saves (for
"blocks built", or a chart over backups) needs to match an altar in one save with the same
altar in another. Across a week of backups, the section names were reassigned: when altars were
placed or removed, the rest were renumbered, so `base03` in one save was a different altar from
`base03` in the next.

## Decision

- **An altar's id is the guid at offset 0x0e of its section** (`altarIdOf` in
  `src/voxels.ts`), which stayed the same for the same altar in every save looked at.
- `readWorld` returns both: `id` for matching, `section` for finding the bytes.
- `blocksBuilt`'s baseline is keyed by that id.

## Alternatives rejected

- **The section name.** Renumbered, as above.
- **Position.** Stable while an altar stands, but an altar removed and placed again at the same
  spot is a new altar with a new area, and positions are rounded to voxels.

## Consequences

- An altar removed and re-placed counts as new, from its first sighting
  ([0001](0001-blocks-built-is-net-change.md)).
- The guid's meaning beyond identity isn't known; only its stability is relied on.
