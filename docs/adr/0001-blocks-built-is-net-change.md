# "Blocks built" is the net change since each altar area was first seen

## Context

The figure people want is how many blocks they've built. The save has every voxel in each
Flame Altar's build area, by material, so counting building-block voxels there is easy. But an
altar's area also holds whatever the world generated there: an altar placed in a ruin starts
with tens of thousands of ruin blocks in its area. The save has no mark that tells a generated
block from a placed one. In one 15-altar world, the areas held 2.8 million building-block
voxels, ruins and players' work together.

## Decision

- **Count change, not totals.** `blocksBuilt(areas, baseline, t)` compares each altar area
  with how it was when first seen. Blocks added count up, blocks taken down count down, and
  ruins that were already there cancel out (`src/voxels.ts`).
- **The baseline is the caller's.** It is plain JSON, by altar guid: when each area was first
  seen and its blocks then. An area missing from it is added as it is now. A long-running
  caller keeps it between calls; the CLI's `built` builds one from the older save.
- **A new altar counts from its first sighting; a removed altar drops out.**
- The CLI's single-save output says "ruins included" wherever it shows a total.

## Alternatives rejected

- **Counting all building blocks in the areas.** It credits players with every ruined wall,
  and a new altar placed on a ruin would look like a day's work.
- **Subtracting the world as generated.** That would give a true lifetime count from one save,
  but the generated world lives in the game's `VoxelWorldResource` tiles, which aren't decoded.
- **Guessing ruins by material** (ruin-only block kinds). Players can take ruin blocks and
  place them, and ruins use player materials too.

## Consequences

- The figure depends on when counting started. Tools built on it say "since <date>".
- Removing an altar removes its area's history from the figure; re-placing it starts again.
- Over a week of 6-hourly backups of a busy world, every area but the one being built in stayed
  byte-for-byte the same, so the change is what players did, not noise.
