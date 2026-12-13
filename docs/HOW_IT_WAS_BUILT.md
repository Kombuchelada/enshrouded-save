# How enshrouded-save was built

enshrouded-save was built by directing AI coding agents ([Claude Code](https://claude.com/claude-code)).
The maintainer chose the problem, ran the experiments in the game, made the judgement calls, and
decides what ships. Agents read the bytes, wrote the decoder, the tests and the docs. Commits
carry a `Co-Authored-By: Claude` trailer, because that's how the work gets done.

[Netbar](https://github.com/Kombuchelada/netbar/blob/main/docs/HOW_IT_WAS_BUILT.md) and
[Glowbar](https://github.com/Kombuchelada/glowbar/blob/main/docs/HOW_IT_WAS_BUILT.md) describe
the same way of working, spec by spec, with their issues and PRs linked. This project's early
history is different: the format was worked out inside the maintainer's private home-server
repository, for a dashboard about their own Enshrouded server, and only later split out into
this package and [Altarwatch](https://github.com/Kombuchelada/altarwatch). That history can't
be linked, so this page tells it.

## The question

The maintainer's dashboard already showed who was on the server and how it was running. The
request was to find out what else the world save could say, such as how many blocks players had
placed and how many Flame Altars they'd built, and, if the file wasn't easily readable, to
reverse-engineer it.

## Reading the container

Nothing about `world0.ksd` was published. Agents worked from the bytes of real saves and of the
server's backups, taken six hours apart:

- The file starts `SV2C` and is a run of blocks that each start `S2BH`. A flag in a block's type
  marks it zstd-compressed, and Node 24 can decompress zstd on its own
  ([ADR 0002](adr/0002-no-runtime-dependencies.md)).
- The last block is a directory of named sections, 20 bytes a row. `world_metadata` holds the
  world's name and age; one `baseNN` section per Flame Altar holds its guid, its build area's
  bounding box, and a table of voxel materials.
- `entity_chunk00` holds a palette of template guids and records that point into it. A two-byte
  marker splits records placed by players from those the world placed.

Each finding went into [FORMAT.md](FORMAT.md) as it was made, with how sure it is.

## Naming things

The save names everything by guid, and the dedicated server ships no English. The names live in
the game client's archives. The maintainer installed what
[kfc-parser](https://github.com/Brabb3l/kfc-parser) needed to unpack them, and an agent found
how a string's id is derived (the FNV-1a hash of its guid's bytes) and wrote
`scripts/build-names.py`. kfc-parser stays a tool outside the package
([ADR 0003](adr/0003-names-from-the-client.md)). The script was later checked by rebuilding
`data/names.json` from scratch and comparing: identical, byte for byte.

## Cracking the voxels

Altars, villagers and placed objects went onto the dashboard first. The voxels in each altar's
area took longer: a sub-block of 512 voxels was either a single byte (one material
throughout) or a payload of a few hundred bytes that didn't parse as anything obvious.

The maintainer asked what would help, and the agent asked for a controlled experiment: change
one voxel in the world and save, so the difference between two saves is one known block. The
game set the terms. The maintainer was at the altar limit, so a fresh altar with an empty area
wasn't possible, and blocks can't be placed in mid-air. So the maintainer placed one Rough Wood
Block on the ground at their main base, waited for a save, then placed a second on top of it.

Diffing the saves found exactly one changed sub-block each time. The first block grew its
payload from 155 to 157 bytes: one material byte, `8f`, appeared near the end, two bits were
added near the start, and everything between was unchanged. The second block added six bits
and nothing else. Those three payloads are in `test/build.ts` as `BEFORE`, `ONE_BLOCK` and
`TWO_BLOCKS`, and the tests check they read as 0, 1 and 2 Rough Wood voxels.

The maintainer had the main agent ship what was already understood while a delegated sub-agent
worked on the decoder in the background. It found the encoding: a bit stream read forwards,
material bytes read backwards from the end, and runs of voxels whose lengths are numbers coded
bit by bit. The check that settled it: every mixed sub-block in a 15-altar world decodes to
runs that add up to exactly 512 voxels. FORMAT.md has the details and what's still open (the
density bits of some terrain sub-blocks, and a two-byte check value nothing needs).

## A judgement call: what "blocks built" means

With the voxels read, the first count was 2.8 million building blocks in altar areas, far more
than anyone had built. An altar's area also holds the ruins the world generated there, and the
save doesn't mark which blocks are whose. The maintainer chose to count change instead: blocks
added less blocks taken down since each altar area was first seen
([ADR 0001](adr/0001-blocks-built-is-net-change.md)). Matching areas across saves surfaced one
more surprise, that section names are renumbered between saves, so altars are matched by guid
([ADR 0004](adr/0004-altars-keyed-by-guid.md)).

## Splitting it out

With the dashboard working, the maintainer asked how to package it for other server owners. The
answer was two projects: this package, so anyone can read saves from their own tools, and
Altarwatch, a container that shows the dashboard. The maintainer chose the names, to ship the
names table, and the split. Agents moved the reader into this repository with its tests, wrote
the CLI, and checked it on a live save before anything was published: 15 altars, 17 villagers,
1,736 placed objects, and +5,956 blocks built between the oldest backup and the live save.
Altarwatch, counting from the same backup, showed the same figure.

## What the maintainer owns

- **Choosing the problem**: what's worth knowing about a world, and that it should be a package
  other people can use.
- **The experiments**: placing blocks in a live world on cue, within what the game allows.
- **Judgement**: net change rather than totals, shipping the names, the two-project split, and
  what's private and stays out of a public repository.
- **Publishing**: the npm package and the releases.
- **The rules**: [AGENTS.md](../AGENTS.md), and the [design records](adr/README.md) that keep
  agents from undoing a deliberate choice.

## From here

New work on this repository follows the Netbar and Glowbar loop: a spec as an issue, an agent's
PR with evidence from a real save, review, and the maintainer's merge.
