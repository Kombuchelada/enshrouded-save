# enshrouded-save

Read Enshrouded world saves. `world0.ksd` is an undocumented binary format; this
package reads it into plain figures: the world's Flame Altars and their build
areas, the villagers you've rescued, every object players placed, and the
building blocks in each altar's area, voxel by voxel.

It's the first public reader of the format. [docs/FORMAT.md](docs/FORMAT.md)
documents the format for anyone writing their own.

```console
$ npx enshrouded-save world0.ksd
My World 1, 37 days 16 hours old
15 Flame Altars: 2 at 160 m, 2 at 120 m, 11 at 40 m
17 villagers rescued
1,736 objects placed, of 379 kinds
2,801,768 building blocks in altar areas, ruins included

Most placed
  210  Wide Carved Wooden Window Frame
   59  Stone Floor Drain
   53  Large Iron Window Frame
  …
```

Needs Node 24 or later, which has zstd built in. No other dependencies.

## The command line

```
enshrouded-save <save>                 the world at a glance
enshrouded-save altars <save>          each Flame Altar: size, position, blocks in its area
enshrouded-save placed <save>          every kind of object players placed, with counts
enshrouded-save built <older> <newer>  building blocks added and taken down between two saves
enshrouded-save sections <save>        the save's sections and their sizes
```

A save is a `world0.ksd`, or a backup `.zip` with one inside, as most
dedicated-server images make them. Add `--json` to any command for JSON.

### Blocks built

An altar's build area also holds whatever ruins the world generated there, and
the save doesn't say which blocks are whose. So `built` compares two saves:

```console
$ enshrouded-save built backups/2026-12-07_00-00-02-world0.zip savegame/world0.ksd
+5,956 building blocks between 2026-12-07_00-00-02-world0.zip and world0.ksd (added less taken down)

  +12,249  Half-Timbered Block
   +2,509  Granite Shingle Roof Block
   +1,886  Roughly Cut Stone Block
  …
  -10,142  Rough Wood Block
```

## The library

```sh
npm install enshrouded-save
```

```ts
import { readFile } from 'node:fs/promises';
import { readWorld } from 'enshrouded-save';

const world = readWorld(await readFile('world0.ksd'), { blocks: true });

world.altars;        // [{ id, section, size: 160, x: 3714, z: 1295, blocks: { 'Roughly Cut Stone Block': 196470, … } }, …]
world.villagers;     // ['Alchemist', 'Bard', 'Oswald Anders, blacksmith', …]
world.placed.items;  // [{ name: 'Wide Carved Wooden Window Frame', group: 'decoration', count: 210 }, …]
```

| Export | What it does |
|---|---|
| `readWorld(save, { blocks?, names? })` | The world's name, age, altars, villagers and placed objects. `blocks: true` also counts each altar area's building blocks (about 40 ms for a large world). |
| `blocksBuilt(areas, baseline, t)` | Blocks built since each altar area was first seen. The baseline is plain JSON: keep it between calls to count from the first save you saw. |
| `extractFromZip(zip, 'world0.ksd')` | A save out of a backup zip. |
| `decodeSubBlock(payload)` | One 8×8×8 voxel sub-block, counted by material id. |
| `readSections(save)` | The save's raw sections, for going further. |
| `names` | The bundled English names. |

Types are included.

## Names

The save stores only guids. `data/names.json` maps them to English: 1,714 kinds
of placeable object, 31 villager templates and 136 voxel materials. It was built
from the game client's data with `scripts/build-names.py`, using
[kfc-parser](https://github.com/Brabb3l/kfc-parser). The names are Keen Games'.

Items a game patch adds after the table was built aren't counted and show up as
unknown until it's rebuilt. If you find one, open an issue. Rebuilding needs the
game client installed.

## Not affiliated

Enshrouded is a trademark of Keen Games GmbH. This project is not made or
endorsed by Keen Games.

## License

MIT. See [LICENSE](LICENSE).
