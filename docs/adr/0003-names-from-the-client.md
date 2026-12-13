# The names table is generated from the game client, with kfc-parser as a tool only

## Context

The save names everything by guid: altar materials, placed objects' templates, villagers. The
English names aren't in the save, and the dedicated server ships no English at all. They live in
the game client's `.kfc` archives, which [kfc-parser](https://github.com/Brabb3l/kfc-parser)
(GPL-3.0) can unpack.

## Decision

- **Generate `data/names.json` ahead of time** with `scripts/build-names.py`, which runs
  kfc-parser on a client install and keeps only the guid-to-name maps the package needs:
  placeable templates, villager templates, and voxel materials.
- **kfc-parser is a tool, not a dependency.** The script runs its binaries; no kfc-parser code
  is copied into or shipped with the package, so the package stays MIT. What ships is the
  extracted names.
- **Ship the table in the package**, and as `enshrouded-save/names.json` on its own. Callers can
  pass their own table to `readWorld(save, { names })`.

## Alternatives rejected

- **Reading the client's archives at run time.** Most users of a save reader run a dedicated
  server and don't have the client installed, and it would make the package depend on
  kfc-parser.
- **Showing guids.** Correct, and useless to a reader.
- **Hand-maintained names.** There are over 1,700 placeable objects.

## Consequences

- Items a game patch adds show up as unknown until the table is rebuilt, which needs someone
  with the client installed. The README says so and asks for an issue.
- The names are Keen Games' text; the README credits them.
