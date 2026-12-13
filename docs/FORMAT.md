# The Enshrouded world save

This documents `world0.ksd`, the file an Enshrouded dedicated server (or a
host's game) keeps its world in. Keen Games doesn't publish the format; everything
here was worked out from real saves, backups taken minutes apart, and a few
controlled experiments in a live world. `src/` implements it.

What is understood, and how well:

| Part | State |
|---|---|
| The container and its directory of sections | Understood |
| World name and age (`world_metadata`) | Understood |
| Flame Altars: guid, build area, material table (`baseNN`) | Understood |
| The voxels in an altar's area: which material each one is | Understood, checked on every sub-block of a large world |
| The voxels' shape (density) | Mostly: 98.9 % of sub-blocks parse exactly |
| Placed objects and villagers (`entity_chunk00`) | Template of each record understood; the rest of a record is not |
| A sub-block's 2-byte check value | Not solved; nothing needs it |
| `world_knowledge`, `logic`, `weather`, `snapping`, `custom_strings`, `chunk_persistent_data` | Not looked into |

Numbers are little-endian. A voxel is 0.5 m on a side. Guids are 16 bytes with
the first three fields little-endian (Windows' `GUID` layout; Python's
`uuid.UUID(bytes_le=…)`), and are written here the way kfc-parser prints them.

## The container

```
"SV2C"  u32 total size  world guid (16)  …           file header
"S2BH"  u32 2  u16 type  u16 version  body           a block, repeated
…
"S2BH"  …  type 13: the directory                    the last block
```

A block's `type & 0x100` means its body is zstd-compressed: the zstd frame
(magic `28 b5 2f fd`) starts within the block's first 40 bytes.

### The directory

The last block. It holds a table of 20-byte rows, one per section, and after
them the sections' names run together with no separators:

```
u32 name length   u32 offset in the file   u32 size   u32 hash   u32 (unknown)
```

The first row is always `world_metadata` (name length 14, offset 48), which is
the easiest way to find the table. Each row's name is the next `name length`
bytes of the names. A save from a world with 15 altars has these sections:

```
world_metadata  base00 … base14  entity_chunk00  snapping  miscellaneous
world_knowledge  custom_strings  weather  logic  chunk_persistent_data
```

## world_metadata

| Offset | What |
|---|---|
| `0x47` | u32 length of the world's name |
| `0x4b` | the name, UTF-8 |
| after the name | u64 the world's age in nanoseconds (it advances with wall time while the server runs) |

## Flame Altars (`base00` … `baseNN`)

One section per Flame Altar. The numbers in the names are **not stable**: the
game renumbers them between saves (an altar was `base14` in one save and
`base13` a few hours later), so key altars by their guid.

| Offset | What |
|---|---|
| `0x0e` | the altar's guid |
| `0x1e` | the build area in voxels: u32 x0, y0, z0, x1, y1, z1. Width = (x1 − x0) / 2 m: 40, 120, 160… |
| `0x36` | u32 that changes as the area is edited; not a block count, meaning unknown |
| `0x4b` | the material table: 255 guids. Material id *v* (1…255) is entry *v* − 1; id 0 is air |
| `0x103b` | chunk records, to the end of the area's data |

A material guid names a voxel material: terrain (dirt, stone, sand…) or a
building block (Rough Wood Block, Citywall Block…). Ids from 128 up are all
building blocks; ids below are all terrain. The ids match across altars.

**The section stores the whole area, not only what players built.** Ruins the
world generated inside the area are there too: one altar in a test world sits
on 1.1 million voxels of a desert city wall. See [What players
built](#what-players-built).

### Chunk records

From `0x103b`, records follow one another until one doesn't fit or its header
is not a chunk's:

```
u16 x  u16 y  u16 z  u16 6         a 32×32×32-voxel chunk; x, y, z are multiples of 32
64 sub-blocks                      each 8×8×8 voxels
```

A sub-block is either:

- **one byte below `0xc0`**: all 512 voxels are that material id, or
- **`0xc0 | (length >> 8)`, `length & 0xff`, then `length` bytes**: a mixed sub-block.

### Mixed sub-blocks

```
[ bit section ][ density bytes ][ material bytes ][ check: 2 bytes ]
  read forward   read forward     read BACKWARD
```

- The **bit section** starts at byte 0. Bits are taken lowest first within each
  byte: bit *i* is `(p[i >> 3] >> (i & 7)) & 1`. It holds the material runs and
  then the density runs back to back, padded with zeros to a whole byte.
- The **material bytes** are taken from the end, starting just before the check
  and moving towards the front, one each time a material run asks for one.
- The **density bytes** are what lies between.
- The **check** is two bytes derived from the rest. It is no CRC-16 (any
  polynomial, init or final XOR), CRC-32, Adler, FNV, or slice of MD5 or SHA-1.
  Reading the voxels doesn't need it.

**Numbers** are written like Elias gamma codes with the bits interleaved:

```
num():        v = 1; while bit() == 1: v = 2v + bit(); return v
```

A **run** is a flag bit `F` followed by a number `v`.

**Materials.** Read runs until their lengths add up to exactly 512. Keep two
materials, `current` and `previous`, both 0 (air) to start. For each run:

- `F = 1`: `previous = current`, and `current` = the next material byte;
- `F = 0`: swap `current` and `previous`;

then the run's `v` voxels are `current`. Voxels go x fastest, then y (up),
then the third axis: voxel `x + 8y + 64s`. That is all it takes to count an
area's blocks by material; `decodeSubBlock` in `src/voxels.ts` is 30 lines.

**Density** (shape) follows in the same bit stream. It shapes voxels (slopes,
half blocks) but never changes a voxel's material, so a shaped voxel still
counts as one voxel of its material. Each voxel's class is *block* (material
128 or more) or *terrain* (below 128, air included). Read runs until 512; the
class at the run's first voxel decides:

| Class | F | Bytes taken | v |
|---|---|---|---|
| block | 1 | 1, one density value for the run | `num()` |
| terrain | 1 | v, one per voxel | `num(min(3, voxels left before the class changes))` |
| either | 0 | none: back to the previous density | `num()` |

`num(limit)` stops asking for bits as soon as the number can't grow past the
limit: before each continuation bit, if `2v > limit` it returns `v`; before
each data bit, if `2v + 1 > limit` the bit is not stored and is 0. After a
terrain run with `F = 1` that ended below its limit, the next run's `F` is not
stored and is 0.

This consumes 98.9 % of the sub-blocks in a 15-altar world exactly. The rest
are all terrain mixed with air, which probably follows a rule of its own.
What a density byte means, and the density state at the start, are open.

### How it was worked out

The material runs came from a controlled experiment. With the server saving
every 30 seconds, a player placed one Rough Wood Block on the ground at a
base, then a second on top of it. In the saves before and after, exactly one
sub-block changed each time. The first block grew its payload from 155 to 157
bytes: one material byte (`8f`) was inserted near the end, 2 bits into the bit
section, and the 69 bytes between didn't change. The second block added 6
bits and nothing else. Reading the material bytes backwards, and the bit
section as alternating flag-and-number runs, made every sub-block in the world
sum to 512 voxels, and the three experiment saves read 0, 1 and 2 Rough Wood
voxels. The three payloads are in `test/build.ts`.

## Entities (`entity_chunk00`)

zstd. A palette, then records:

```
u16 n   n × template guid   records…
```

A record's template is the u16 palette index that follows its marker:

- `00 20`: spawned or placed (players' furniture, stations, lights, villagers);
- `ff 1f`: placed by the world and saved with state (a ruin's chest, a rescued villager).

The rest of a record (position, components, a container's items) is not
decoded. Scanning every byte for a marker finds records with almost no noise:
a marker followed by an index past the palette turns up about 0.003 times per
index, against about 4 for real templates. As a check, each of a world's 17
villager templates occurs exactly once.

A placed object's name comes from the item whose `placedEntity` is the
record's template (see [Names](#names)).

## What players built

An altar's area holds the ruins the world put there along with what players
built, and the save doesn't mark which is which. So a single save can't say
how many blocks players placed. Two saves can: compare each area (by altar
guid) with how it was first seen. Blocks added count up, blocks taken down
count down, and ruins that were already there cancel out. `blocksBuilt` does
this; the CLI's `built` command runs it on two saves.

Over a week of 6-hourly backups of a busy world, every altar area but the one
being built in stayed byte-for-byte the same, so the difference is what
players did. A new altar's area counts from when it is first seen; a removed
altar's area drops out.

A true lifetime count would need the world as generated, to subtract ruins
from a single save. That lives in the game's `VoxelWorldResource` tiles, which
are not decoded.

## Names

The save names everything by guid. The English names live in the game
client's data (the dedicated server ships no English), in `.kfc` archives that
[kfc-parser](https://github.com/Brabb3l/kfc-parser) unpacks:

- `ItemInfo` resources: an item's `placedEntity` is the template it places; its
  `voxelData.placeVoxelMaterial` is the voxel material it places.
- `LocaTagCollectionResource` (`En_Us`): the strings. A string's id is the
  FNV-1a 32-bit hash of the 16 bytes of its guid.
- Villager templates are named `NPC_Workshop_<role>…`; where the game has a
  name for a villager, the string table has it.

`scripts/build-names.py` builds `data/names.json` from a client install.
