---
'@jsprismarine/native-worldgen': patch
'@jsprismarine/worldgen': patch
'@jsprismarine/prismarine': patch
'@jsprismarine/errors': patch
---

The noise fill of a terrain tile runs in one call into the native library, and the terrain is the same. `NativeWorldgen.createTerrain` registers a dimension's final density, the inputs it interpolates and its noise aquifer. The new `ChunkSampler.fillTerrain` fills a chunk through it with the blocks, column tops and fluid ticks the cell walk gives. The library works out from a cell's corners what the density inside it can be, and fills the density in only where that leaves the cell undecided or the aquifer asks for it. Over 36 overworld tiles that is 73 cells a tile, where the walk filled 263, and 36,342 noise octaves, where it sampled 57,289. The generator still walks the cells in TypeScript where the library does not load, in the End and in chunks that blend with old ones.

`createTerrain` replaces `NativeWorldgen.createAquifer`, and `NativeWorldgenErrors.TerrainNotCreated` and `BeardTooSmall` replace `AquiferNotCreated`. `ChunkSampler.forEachCellBlock` no longer takes a bulk visitor, and `CellFluids` and `ChunkSampler.nativeAquiferCellCount` are gone. The `cellProgram` hook of `DensityFunctionCompiler` returns an object with a `fill` method instead of a function. The library's interface version is 4.
