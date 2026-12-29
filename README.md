<p align="center">
  <img src="docs/images/icon.png" width="112" height="112" alt="enshrouded-save icon: a voxel block">
</p>

<h1 align="center">enshrouded-save</h1>

<p align="center">
  <a href="https://github.com/Kombuchelada/enshrouded-save/actions/workflows/ci.yml"><img src="https://github.com/Kombuchelada/enshrouded-save/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI status"></a>
  <a href="https://github.com/Kombuchelada/enshrouded-save/releases/latest"><img src="https://img.shields.io/github/v/release/Kombuchelada/enshrouded-save" alt="Latest release"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/Kombuchelada/enshrouded-save" alt="License: MIT"></a>
  <img src="https://img.shields.io/badge/node-24%2B-blue" alt="Node 24 or later">
</p>

<p align="center">
  <b>Read Enshrouded world saves: Flame Altars, villagers, placed objects and building blocks.</b><br>
  A library and a command line tool for <code>world0.ksd</code>, with the format written down for anyone writing their own reader.
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/cli-dark.png">
    <img src="docs/images/cli-light.png" width="760" alt="A terminal running enshrouded-save on a world save: 15 Flame Altars, 17 villagers rescued, 1,736 objects placed, then the built command showing 5,956 building blocks added between a backup and the current save">
  </picture>
</p>

`world0.ksd` is the file an Enshrouded dedicated server keeps its world in. Keen Games doesn't
document it. This package reads it into plain figures: the world's Flame Altars and their build
areas, the villagers you've rescued, every object players placed, and the building blocks in
each altar's area, voxel by voxel. [docs/FORMAT.md](docs/FORMAT.md) documents the format, and
says how well each part is understood. More at
[kombuchelada.github.io/enshrouded-save](https://kombuchelada.github.io/enshrouded-save/).

It powers [Altarwatch](https://github.com/Kombuchelada/altarwatch), a status page for
Enshrouded servers.

**Just want to see your world?** Drop your save on the
[world viewer](https://kombuchelada.github.io/enshrouded-save/viewer/): your Flame Altars on a
map, your villagers, and what you've placed and built. There's nothing to install, and the save
never leaves your browser.

## What it reads

- **The world**: its name and how long it has run, by the game's clock.
- **Flame Altars**: each one's position, the size of its build area (40 to 160 m), and the
  building blocks in that area, by kind.
- **Villagers** rescued, by role, or by name where the game gives them one.
- **Placed objects**: every kind of furniture, station, light and decoration players placed,
  with counts.
- **Blocks built** between two saves: blocks added less blocks taken down, by kind.
- A **backup zip** holding a save, as most dedicated-server images make them.

It reads; it never writes a save.

## Install

Needs Node 24 or later, which has zstd built in. No other dependencies.

It isn't on npm yet. Until it is, each [release](https://github.com/Kombuchelada/enshrouded-save/releases) carries the package as a tarball, which npm and pnpm install from its address:

```sh
TGZ=https://github.com/Kombuchelada/enshrouded-save/releases/download/v0.1.0/enshrouded-save-0.1.0.tgz
npx --package "$TGZ" enshrouded-save world0.ksd   # run it without installing
npm install -g "$TGZ"                             # or install the command
npm install "$TGZ"                                # or use it as a library
```

## The command line

```
enshrouded-save <save>                 the world at a glance
enshrouded-save altars <save>          each Flame Altar: size, position, blocks in its area
enshrouded-save placed <save>          every kind of object players placed, with counts
enshrouded-save built <older> <newer>  building blocks added and taken down between two saves
enshrouded-save sections <save>        the save's sections and their sizes
```

A save is a `world0.ksd`, or a backup `.zip` with one inside. Add `--json` to any command for
JSON.

```console
$ enshrouded-save altars world0.ksd
Section   Size  Centre (m)     Blocks
base02   160 m  3714, 1295    365,204  mostly Roughly Cut Stone Block
base03   160 m  3738, 1431    300,005  mostly Roughly Cut Stone Block
base00   120 m  8021, 1523  1,241,051  mostly Desert City Wall
…
```

### Blocks built

An altar's build area also holds whatever ruins the world generated there, and the save doesn't
say which blocks are whose. So `built` compares two saves:

```console
$ enshrouded-save built backups/2026-12-07_00-00-02-world0.zip savegame/world0.ksd
+5,956 building blocks between 2026-12-07_00-00-02-world0.zip and world0.ksd (added less taken down)
Altars placed since: 4, removed: 3. A new altar's area counts from the newer save; a removed one's is left out.

  +12,249  Half-Timbered Block
   +2,509  Granite Shingle Roof Block
   +1,886  Roughly Cut Stone Block
  …
  -10,142  Rough Wood Block
```

## The library

```ts
import { readFile } from 'node:fs/promises';
import { readWorld } from 'enshrouded-save';

const world = readWorld(await readFile('world0.ksd'), { blocks: true });

world.altars;        // [{ id, section, size: 160, x: 3714, z: 1295, blocks: { 'Roughly Cut Stone Block': 196470, … } }, …]
world.villagers;     // ['Alchemist', 'Bard', 'Oswald Anders, blacksmith', …]
world.placed.items;  // [{ name: 'Wide Carved Wooden Window Frame', group: 'decoration', count: 210 }, …]
```

| Export | What it does |
| --- | --- |
| `readWorld(save, { blocks?, names? })` | The world's name, age, altars, villagers and placed objects. `blocks: true` also counts each altar area's building blocks (about 40 ms for a large world). |
| `blocksBuilt(areas, baseline, t)` | Blocks built since each altar area was first seen. The baseline is plain JSON: keep it between calls to count from the first save you saw. |
| `extractFromZip(zip, 'world0.ksd')` | A save out of a backup zip. |
| `decodeSubBlock(payload)` | One 8×8×8 voxel sub-block, counted by material id. |
| `readSections(save)` | The save's raw sections, for going further. |
| `names` | The bundled English names. |

Types are included. `enshrouded-save/names.json` is the names table on its own.

## The names table

The save stores only guids. `data/names.json` maps them to English: 1,714 kinds of placeable
object, 31 villager templates and 136 voxel materials. It was built from the game client's data
with `scripts/build-names.py`, using [kfc-parser](https://github.com/Brabb3l/kfc-parser) as a
tool ([ADR 0003](docs/adr/0003-names-from-the-client.md)). The names are Keen Games'.

Items a game patch adds after the table was built aren't counted and show up as unknown until
it's rebuilt. If you find one, [open an issue](../../issues/new?template=save-report.yml).
Rebuilding needs the game client installed.

## How it works

A save is a short header and a run of blocks, most of them zstd-compressed, with a directory of
named sections at the end. Each Flame Altar has a section holding its build area's bounds, a
table of the voxel materials used in it, and the area's voxels in 8×8×8 sub-blocks. A sub-block
is either one material throughout or a packed list of runs: a bit stream of flags and numbers
read forwards, and material bytes read backwards from its end. Placed objects and villagers are
records in an entity section, each naming its template by an index into a palette of guids.
[docs/FORMAT.md](docs/FORMAT.md) has the byte-level detail and how each part was worked out.

## FAQ

**Where is the save on a dedicated server?**
In the server's `savegame` folder, as `world0.ksd` (`saveDirectory` in
`enshrouded_server.json` can move it). In the mornedhels/enshrouded-server image that is
`server/savegame/` under the mounted folder, with zipped backups in `server/backups/`. In the
jsknnr/enshrouded-server image it is the savegame volume itself.

**Does it change my save?**
No. It only reads the file, so it's safe to point at a live server's save. If the server is
writing it at that moment, the read can fail; run it again.

**Why does "blocks built" compare two saves instead of counting?**
Because an altar's area also holds the ruins the world generated there, and the save marks no
difference between a ruined wall and one a player built. A single save can only say how many
blocks are in the area. Two saves say what changed, and ruins that were already there cancel
out ([ADR 0001](docs/adr/0001-blocks-built-is-net-change.md)).

**Which game version does it read?**
It was worked out and tested on dedicated-server saves from December 2026 (Steam build
27235125). A small world hosted from the game itself read fine too.

**What doesn't it read?**
Where placed objects stand, what's in chests, the terrain's shape beyond which material each
voxel is, and the sections no one has looked into yet. FORMAT.md's table lists each part and how
well it's understood.

## How it's built

enshrouded-save is built by directing AI coding agents. The format was reverse-engineered for a
server dashboard: agents read the bytes, and the maintainer ran the experiments in the game that
the agents couldn't, such as placing one block and saving. The maintainer chooses the problems,
makes the judgement calls, and publishes the releases.
[docs/HOW_IT_WAS_BUILT.md](docs/HOW_IT_WAS_BUILT.md) tells that story, and
[docs/adr](docs/adr/README.md) records the design decisions.

## Development

Node 24 and pnpm.

```sh
pnpm install
pnpm check                      # lint, types, tests, build
pnpm coverage                   # the tests with line coverage
node scripts/build-site.ts      # the project site and the world viewer, into build/site
pnpm test:ui                    # the viewer in a browser
node scripts/render-images.ts   # the icon, the social preview and the terminal images
```

The source is TypeScript that Node runs as it is (`node src/cli.ts world0.ksd` works), and `tsc`
builds `dist/` for the package. The tests build small saves byte by byte (`test/build.ts`),
including the real sub-block payloads from the experiments the decoder was worked out with.
`scripts/build-names.py` rebuilds the names table from a game client install; its header says
how.

### Releases

Pushing a `v<version>` tag runs the Release workflow: it checks the package and makes the GitHub
release, with notes from [CHANGELOG.md](CHANGELOG.md) and the package's tarball attached. Once
npm publishing is switched on, the same run publishes it to npm with provenance. See
[docs/RELEASING.md](docs/RELEASING.md).

## Not affiliated

Enshrouded is a trademark of Keen Games GmbH. This project is not made or endorsed by Keen
Games. The names in `data/names.json` come from the game's data and are Keen Games'.

## Support

- **Questions and ideas:** ask in [Discussions](https://github.com/Kombuchelada/kombuchelada.github.io/discussions), one forum for all my projects.
- **Bugs:** [open an issue](https://github.com/Kombuchelada/enshrouded-save/issues/new/choose).
- **No GitHub account:** [other ways to reach me](https://kombuchelada.github.io/#help).

If enshrouded-save is useful to you, you can [support my work on Ko-fi](https://ko-fi.com/captain_dan).

## License

MIT. See [LICENSE](LICENSE).
