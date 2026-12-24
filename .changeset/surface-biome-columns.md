---
'@jsprismarine/worldgen': patch
'@jsprismarine/prismarine': patch
'@jsprismarine/errors': patch
---

World generation keeps a chunk's biomes as columns of ids from the climate search to the chunk's payload, instead of looking up a biome's name for each of its 1,536 cells. `BuildSurfaceOptions` takes `biomeColumns` where it took `biomeCellAt`. `memoizeBiomeResolver`, `createBiomeCellMemo`, `BiomeManager.cellBiome` and the error `MissingCellBiome` are gone, since nothing uses them any more. The generated chunks are unchanged.
