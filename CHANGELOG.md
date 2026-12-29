# Changelog

All notable changes to enshrouded-save are documented here. The format is based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and enshrouded-save uses
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

Each release's GitHub notes are taken from its section here, so add a section for the new
version before tagging it (see [docs/RELEASING.md](docs/RELEASING.md)).

## [Unreleased]

### Added

- The [world viewer](https://kombuchelada.github.io/enshrouded-save/viewer/): drop a save on a web page to see its Flame Altars on a map, its villagers, what's placed, and what was built since an older save. The save stays in your browser.

## [0.1.0] - 2026-12-13

### Added

- `readWorld`: a world save's name and age, its Flame Altars (guid, size, position), the villagers rescued, and every kind of object players placed, with counts. With `blocks: true`, the building blocks in each altar's area, by kind.
- `blocksBuilt`: building blocks added less taken down since each altar area was first seen, from a baseline the caller keeps.
- `decodeSubBlock`, `readSections` and `extractFromZip`, for reading further or reading a save out of a backup zip.
- The `enshrouded-save` command: the world at a glance, `altars`, `placed`, `built` between two saves, and `sections`, each with `--json`.
- An English names table for 1,714 placeable objects, 31 villager templates and 136 voxel materials, built from the game client by `scripts/build-names.py`.
- [docs/FORMAT.md](https://github.com/Kombuchelada/enshrouded-save/blob/main/docs/FORMAT.md), the save format as far as it's understood.

[Unreleased]: https://github.com/Kombuchelada/enshrouded-save/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/Kombuchelada/enshrouded-save/releases/tag/v0.1.0
