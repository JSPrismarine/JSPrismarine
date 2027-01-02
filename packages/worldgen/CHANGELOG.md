# @jsprismarine/worldgen

## 0.30.4

### Patch Changes

- [#4460](https://github.com/JSPrismarine/JSPrismarine/pull/4460) [`b7887c8`](https://github.com/JSPrismarine/JSPrismarine/commit/b7887c8d956390c7ef095a639e7771b6ba1add6b) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4475](https://github.com/JSPrismarine/JSPrismarine/pull/4475) [`4c1a46f`](https://github.com/JSPrismarine/JSPrismarine/commit/4c1a46f172b1f8123394fa91b5250f1e0abf4271) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4481](https://github.com/JSPrismarine/JSPrismarine/pull/4481) [`c788037`](https://github.com/JSPrismarine/JSPrismarine/commit/c788037fa3ced644eae4db4c60bc4307115839ac) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies
- Updated dependencies [[`aa57cdb`](https://github.com/JSPrismarine/JSPrismarine/commit/aa57cdb0733302a6c335189c800571492bd7fbb6), [`5b7817a`](https://github.com/JSPrismarine/JSPrismarine/commit/5b7817af99bbcdc24e86d51f3437db77f0547089), [`b7887c8`](https://github.com/JSPrismarine/JSPrismarine/commit/b7887c8d956390c7ef095a639e7771b6ba1add6b), [`4c1a46f`](https://github.com/JSPrismarine/JSPrismarine/commit/4c1a46f172b1f8123394fa91b5250f1e0abf4271), [`c788037`](https://github.com/JSPrismarine/JSPrismarine/commit/c788037fa3ced644eae4db4c60bc4307115839ac), [`12dfb50`](https://github.com/JSPrismarine/JSPrismarine/commit/12dfb5060d33e04007e012d710c59c728dbcf44f), [`d40e84a`](https://github.com/JSPrismarine/JSPrismarine/commit/d40e84a01f90d4ef5d83c092e6e9d365c66dc578)]:
  - @jsprismarine/errors@0.30.4
  - @jsprismarine/math@0.30.4
  - @jsprismarine/native-worldgen@0.30.4
  - @jsprismarine/packs@0.30.4

## 0.30.3

### Patch Changes

- [#4439](https://github.com/JSPrismarine/JSPrismarine/pull/4439) [`fcb3f9b`](https://github.com/JSPrismarine/JSPrismarine/commit/fcb3f9b83807c234db896ae21eb8e1f28c64c5c6) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4444](https://github.com/JSPrismarine/JSPrismarine/pull/4444) [`3551fdb`](https://github.com/JSPrismarine/JSPrismarine/commit/3551fdb1c4ca2723fc2579c9e6e6dbb2335c603f) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies
- Updated dependencies [[`0aa5698`](https://github.com/JSPrismarine/JSPrismarine/commit/0aa5698a02e5a7658d886e301cf847003198bade), [`fcb3f9b`](https://github.com/JSPrismarine/JSPrismarine/commit/fcb3f9b83807c234db896ae21eb8e1f28c64c5c6), [`3551fdb`](https://github.com/JSPrismarine/JSPrismarine/commit/3551fdb1c4ca2723fc2579c9e6e6dbb2335c603f)]:
  - @jsprismarine/errors@0.30.3
  - @jsprismarine/math@0.30.3
  - @jsprismarine/native-worldgen@0.30.3
  - @jsprismarine/packs@0.30.3

## 0.30.2

### Patch Changes

- [#4426](https://github.com/JSPrismarine/JSPrismarine/pull/4426) [`7dddbbf`](https://github.com/JSPrismarine/JSPrismarine/commit/7dddbbf0b2edb89c970c5bdfe666735b1ca01a9a) Thanks [@enricoangelon](https://github.com/enricoangelon)! - Terrain next to structures generates for less CPU and comes out the same. The beardifier adds each structure piece's and junction's contributions up over the whole chunk once, from a table for each kind of piece, where every block used to ask every piece near its column. `SampleContext.beardifierVolume` holds the result as the new `DensityVolume` and replaces `SampleContext.beardifierReaches`. The terrain walk adds the volume to the cells a structure reaches, runs the native aquifer there, and again skips the cells above and below every piece's reach that hold only air or water. Around a plains village, 34,224 of the 45,519 cells the walk filled called the beardifier for each block; now it fills 25,344, none with such a call.

- [#4426](https://github.com/JSPrismarine/JSPrismarine/pull/4426) [`0251bc2`](https://github.com/JSPrismarine/JSPrismarine/commit/0251bc2892d94bd7c41c63bea692d268a968a1da) Thanks [@enricoangelon](https://github.com/enricoangelon)! - A biome source resolves a whole column of cells at once. `ClimateParameterIndex` gains `findColumn`, which searches a climate table once for each depth range its boxes name instead of once for each cell, `ClimateSampler` gains `columns`, and `BiomeSource` gains an optional `columnResolver`. `BiomeColumns`, from `@jsprismarine/worldgen/biome/BiomeColumns`, keeps the resolved columns as biome ids. Every cell keeps its biome.

- [#4426](https://github.com/JSPrismarine/JSPrismarine/pull/4426) [`f9d38e0`](https://github.com/JSPrismarine/JSPrismarine/commit/f9d38e09c90edc540826c6ebce6475f46f22a899) Thanks [@enricoangelon](https://github.com/enricoangelon)! - The carvers of a world record all their plans in one buffer, which the plans are then copied from, instead of a new one for each plan. The carved blocks are the same.

- [#4426](https://github.com/JSPrismarine/JSPrismarine/pull/4426) [`3de8581`](https://github.com/JSPrismarine/JSPrismarine/commit/3de85814205a54e7f4554e629bec8d2cea31a726) Thanks [@enricoangelon](https://github.com/enricoangelon)! - A carver's walk is recorded as one list of ellipsoids and replayed without recursion, and a chunk that none of a walk's ellipsoids reach skips the walk. The memory `createCarverStarts` returns holds the plans of the same 4,096 source chunks as their starts, where it held 1,024, so two source chunks 32 apart no longer take each other's place. `CarvePlan` is a class now, public through `@jsprismarine/worldgen/carver/CarvePlan`, and the unused `SkipChecker` type is gone. The carved blocks are the same.

- [#4426](https://github.com/JSPrismarine/JSPrismarine/pull/4426) [`39c59e5`](https://github.com/JSPrismarine/JSPrismarine/commit/39c59e5ba1e27c2dc20d68d1ec7180a397e23795) Thanks [@enricoangelon](https://github.com/enricoangelon)! - `carveChunk` and `createCarverStarts` draw the two numbers that scale a carver's seed once for each carver of a world, where they drew them again for every source chunk. Every carver starts where it did.

- [#4430](https://github.com/JSPrismarine/JSPrismarine/pull/4430) [`8750f75`](https://github.com/JSPrismarine/JSPrismarine/commit/8750f75cd9a1849f74173f24b475c9f8484659e7) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4426](https://github.com/JSPrismarine/JSPrismarine/pull/4426) [`ab5b300`](https://github.com/JSPrismarine/JSPrismarine/commit/ab5b30092a4987005952ec2cff52d7833ae2fb9b) Thanks [@enricoangelon](https://github.com/enricoangelon)! - The native density programs sample fewer noise octaves for the same terrain. They bound what a `range_choice` or a `clamp` reads before sampling `old_blended_noise` for it, sample only one of that noise's two limits where its selector picks one alone, and keep a chunk's corner columns from evicting each other. Over 36 overworld terrain tiles that is 57,289 octaves a tile, where it was 96,469. Each octave takes fewer instructions too, since its eight corners go through vector arithmetic four at a time. Building the library from source now needs Clang or GCC 12 or later. The TypeScript `old_blended_noise` skips the limit it does not need as well.

- [#4426](https://github.com/JSPrismarine/JSPrismarine/pull/4426) [`beb203d`](https://github.com/JSPrismarine/JSPrismarine/commit/beb203d3fbbf0b145f606252081f237d5f2f6da0) Thanks [@enricoangelon](https://github.com/enricoangelon)! - `LegacyRandomSource` advances its 48-bit state in 32-bit integers instead of doubles. Its streams and saved states are unchanged.

- [#4426](https://github.com/JSPrismarine/JSPrismarine/pull/4426) [`00c9d64`](https://github.com/JSPrismarine/JSPrismarine/commit/00c9d6423c148fd17f386a55a83744fb6a365120) Thanks [@enricoangelon](https://github.com/enricoangelon)! - The native surface pass writes a chunk's blocks in the chunk's own storage and runs the material rule once for each span of blocks it answers alike, which is one run for every five blocks over a recorded play session. A chunk lends its storage through `SurfaceChunk.blocks`; one without it gets its surface from the TypeScript. `NativeSurface.chunk` and `NativeSurfaceLayout` changed with it, so the library's interface version is 4. `NativeWorldgenErrors.BufferTooSmall` refuses a chunk that lends fewer slots than it has blocks, and a `walkTunnel` call with only part of the sine table. Every block, block palette and fluid tick is unchanged.

- [#4426](https://github.com/JSPrismarine/JSPrismarine/pull/4426) [`d22b5f8`](https://github.com/JSPrismarine/JSPrismarine/commit/d22b5f8eb1efd48687425b8e2670951da54a5c33) Thanks [@enricoangelon](https://github.com/enricoangelon)! - The native library walks the tunnels of caves, through the new `NativeWorldgen.walkTunnel`. `MthTrig` shows the table its `sin` and `cos` read as `table`, and whether it does 26.4's lookup as `rounds`. The carved blocks are the same with and without the library.

- [#4426](https://github.com/JSPrismarine/JSPrismarine/pull/4426) [`1b195f3`](https://github.com/JSPrismarine/JSPrismarine/commit/1b195f3458d614c832df79564916fd0f363eacf3) Thanks [@enricoangelon](https://github.com/enricoangelon)! - Add `canBeColdEnoughToSnow`, which says from a biome's climate alone whether any position in it below a dimension's ceiling could be cold enough for snow and ice.

- [#4426](https://github.com/JSPrismarine/JSPrismarine/pull/4426) [`bce3d27`](https://github.com/JSPrismarine/JSPrismarine/commit/bce3d27557fc85b38df26f0432f076699ece308e) Thanks [@enricoangelon](https://github.com/enricoangelon)! - World generation keeps a chunk's biomes as columns of ids from the climate search to the chunk's payload, instead of looking up a biome's name for each of its 1,536 cells. `BuildSurfaceOptions` takes `biomeColumns` where it took `biomeCellAt`. `memoizeBiomeResolver`, `createBiomeCellMemo`, `BiomeManager.cellBiome` and the error `MissingCellBiome` are gone, since nothing uses them any more. The generated chunks are unchanged.

- [#4426](https://github.com/JSPrismarine/JSPrismarine/pull/4426) [`831ff54`](https://github.com/JSPrismarine/JSPrismarine/commit/831ff549a4710e46891ae7e4cf194515c3aea0f7) Thanks [@enricoangelon](https://github.com/enricoangelon)! - The native surface pass binds the material rule for TypeScript only when a block needs it, and rules ore veins out only in the cells below a chunk's highest block. The placed blocks are the same.

- [#4426](https://github.com/JSPrismarine/JSPrismarine/pull/4426) [`14fb771`](https://github.com/JSPrismarine/JSPrismarine/commit/14fb771ba314da4217e7e16cb632feab2322bc82) Thanks [@enricoangelon](https://github.com/enricoangelon)! - The noise fill of a terrain tile runs in one call into the native library, and the terrain is the same. `NativeWorldgen.createTerrain` registers a dimension's final density, the inputs it interpolates and its noise aquifer. The new `ChunkSampler.fillTerrain` fills a chunk through it with the blocks, column tops and fluid ticks the cell walk gives. The library works out from a cell's corners what the density inside it can be, and fills the density in only where that leaves the cell undecided or the aquifer asks for it. Over 36 overworld tiles that is 73 cells a tile, where the walk filled 263, and 36,342 noise octaves, where it sampled 57,289. The generator still walks the cells in TypeScript where the library does not load, in the End and in chunks that blend with old ones.
  
  `createTerrain` replaces `NativeWorldgen.createAquifer`, and `NativeWorldgenErrors.TerrainNotCreated` and `BeardTooSmall` replace `AquiferNotCreated`. `ChunkSampler.forEachCellBlock` no longer takes a bulk visitor, and `CellFluids` and `ChunkSampler.nativeAquiferCellCount` are gone. The `cellProgram` hook of `DensityFunctionCompiler` returns an object with a `fill` method instead of a function. The library's interface version is 4.

- [#4426](https://github.com/JSPrismarine/JSPrismarine/pull/4426) [`cea2dbf`](https://github.com/JSPrismarine/JSPrismarine/commit/cea2dbf0270c0f6f7157b2db7d944c1ce7f3325b) Thanks [@enricoangelon](https://github.com/enricoangelon)! - `XoroshiroRandomSource` holds its state and output as signed 32-bit integers, and `WorldgenRandom` draws from it directly, so a decoration draw runs in integer registers and a reseed allocates no source. Every draw keeps Java's value. `XoroshiroRandomSource` gains `setSeed`, which restarts a source from a seed, and `nextHigh`, which returns the high 32 bits of the next output. The features errors `UnsupportedRandomSource` and `RandomStateAlgorithmMismatch`, which nothing could reach, are removed.
- Updated dependencies [[`d697ebb`](https://github.com/JSPrismarine/JSPrismarine/commit/d697ebbede7467c1bf1368657ead5e473c428cf7), [`8750f75`](https://github.com/JSPrismarine/JSPrismarine/commit/8750f75cd9a1849f74173f24b475c9f8484659e7), [`d2916fb`](https://github.com/JSPrismarine/JSPrismarine/commit/d2916fbe75df6215a7b1e424231c1895000a4ce4), [`ab5b300`](https://github.com/JSPrismarine/JSPrismarine/commit/ab5b30092a4987005952ec2cff52d7833ae2fb9b), [`7cb528e`](https://github.com/JSPrismarine/JSPrismarine/commit/7cb528efa4c76dec0c3958d37a32cf310652e473), [`7dc5819`](https://github.com/JSPrismarine/JSPrismarine/commit/7dc581946ae559c0def5bcc090624b4ed2c2281a), [`00c9d64`](https://github.com/JSPrismarine/JSPrismarine/commit/00c9d6423c148fd17f386a55a83744fb6a365120), [`d22b5f8`](https://github.com/JSPrismarine/JSPrismarine/commit/d22b5f8eb1efd48687425b8e2670951da54a5c33), [`bce3d27`](https://github.com/JSPrismarine/JSPrismarine/commit/bce3d27557fc85b38df26f0432f076699ece308e), [`14fb771`](https://github.com/JSPrismarine/JSPrismarine/commit/14fb771ba314da4217e7e16cb632feab2322bc82), [`6230b6a`](https://github.com/JSPrismarine/JSPrismarine/commit/6230b6ad2d07d2dfca987fbee0d61dcb6ae7171a), [`97799d7`](https://github.com/JSPrismarine/JSPrismarine/commit/97799d7dc330d880b78763b616abd68a7b3275f0), [`cea2dbf`](https://github.com/JSPrismarine/JSPrismarine/commit/cea2dbf0270c0f6f7157b2db7d944c1ce7f3325b)]:
  - @jsprismarine/errors@0.30.2
  - @jsprismarine/math@0.30.2
  - @jsprismarine/native-worldgen@0.30.2
  - @jsprismarine/packs@0.30.2

## 0.30.1

### Patch Changes

- Updated dependencies []:
  - @jsprismarine/errors@0.30.1
  - @jsprismarine/math@0.30.1
  - @jsprismarine/native-worldgen@0.30.1
  - @jsprismarine/packs@0.30.1

## 0.30.0

### Patch Changes

- [#4404](https://github.com/JSPrismarine/JSPrismarine/pull/4404) [`d4f90c8`](https://github.com/JSPrismarine/JSPrismarine/commit/d4f90c8105d4c047ff4f8f288635e1543a11e0c1) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4414](https://github.com/JSPrismarine/JSPrismarine/pull/4414) [`a0b71fb`](https://github.com/JSPrismarine/JSPrismarine/commit/a0b71fb827852000e1318d8887227f7878803fc4) Thanks [@filiphsps](https://github.com/filiphsps)! - Keep the native cell fill when a structure beardifier is installed, and add the beard after the fill. Cells a structure reaches used to leave the C path and run the TypeScript interpreter for every block.
- Updated dependencies [[`d4f90c8`](https://github.com/JSPrismarine/JSPrismarine/commit/d4f90c8105d4c047ff4f8f288635e1543a11e0c1), [`9b99b2d`](https://github.com/JSPrismarine/JSPrismarine/commit/9b99b2d20eb101ce915d3a7946e24113ca96ba30), [`6678dd7`](https://github.com/JSPrismarine/JSPrismarine/commit/6678dd780052807929fa7f0e046b7a995193f1db)]:
  - @jsprismarine/errors@0.30.0
  - @jsprismarine/math@0.30.0
  - @jsprismarine/native-worldgen@0.30.0
  - @jsprismarine/packs@0.30.0

## 0.29.2

### Patch Changes

- [#4361](https://github.com/JSPrismarine/JSPrismarine/pull/4361) [`2a3bd3b`](https://github.com/JSPrismarine/JSPrismarine/commit/2a3bd3b8d42d7fcb35e827dffd89a0e9d73b46fa) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4378](https://github.com/JSPrismarine/JSPrismarine/pull/4378) [`a272d3e`](https://github.com/JSPrismarine/JSPrismarine/commit/a272d3ed6a5cbd14efb007f2623f26d9dcf08751) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies
- Updated dependencies [[`2a3bd3b`](https://github.com/JSPrismarine/JSPrismarine/commit/2a3bd3b8d42d7fcb35e827dffd89a0e9d73b46fa), [`a272d3e`](https://github.com/JSPrismarine/JSPrismarine/commit/a272d3ed6a5cbd14efb007f2623f26d9dcf08751)]:
  - @jsprismarine/errors@0.29.2
  - @jsprismarine/math@0.29.2
  - @jsprismarine/native-worldgen@0.29.2
  - @jsprismarine/packs@0.29.2

## 0.29.1

### Patch Changes

- Updated dependencies []:
  - @jsprismarine/errors@0.29.1
  - @jsprismarine/math@0.29.1
  - @jsprismarine/native-worldgen@0.29.1
  - @jsprismarine/packs@0.29.1

## 0.29.0

### Patch Changes

- [#4299](https://github.com/JSPrismarine/JSPrismarine/pull/4299) [`014b109`](https://github.com/JSPrismarine/JSPrismarine/commit/014b109a98a4fa967fd53ea73706c7250d370f57) Thanks [@filiphsps](https://github.com/filiphsps)! - Pick Java 26.4's biomes where a climate target sits on the upper edge of a parameter range. 26.4 measures a target above a range from `max - 1`, so the maximum is exclusive, and the multi-noise lookup kept 26.3's arithmetic. `ClimateParameterList`, `SharedClimateParameterList` and `MultiNoiseBiomeSource.fromJson` take a `dataVersion` option, `parseBiomeSource` and `climateFitness` take the data version as their last argument, and the data-driven generator passes its target's. Without one they keep 26.3's arithmetic. `NativeWorldgen.createClimate` takes `exclusiveMaximum`.

- [#4226](https://github.com/JSPrismarine/JSPrismarine/pull/4226) [`8981544`](https://github.com/JSPrismarine/JSPrismarine/commit/8981544a1c934d26a50971998ad827fb04620e1b) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4244](https://github.com/JSPrismarine/JSPrismarine/pull/4244) [`5c91d85`](https://github.com/JSPrismarine/JSPrismarine/commit/5c91d854e3f5f02af6838a04383ee93c03282983) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4336](https://github.com/JSPrismarine/JSPrismarine/pull/4336) [`07f9976`](https://github.com/JSPrismarine/JSPrismarine/commit/07f9976724ec64452e2a779db65863514000944a) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [`bc9e64d`](https://github.com/JSPrismarine/JSPrismarine/commit/bc9e64dc65ce183da96a7d9b46a17748a36877c1) Thanks [@filiphsps](https://github.com/filiphsps)! - The vanilla 26.4 `upscale` density function samples with 26.4's arithmetic, `(1 - a) * s0 + a * s1` per axis, in its per-block value and its cell fill, where it used 26.3's lerp and came out one unit in the last place off at some blocks. 26.3's `interpolated` keeps the lerp. The native library does not have the new arithmetic yet, so a 26.4 tree that reaches the node runs in TypeScript. `@jsprismarine/bedrock-data/sources` exports `javaReleaseUnderTest` and `JAVA_RELEASE_ENV`, the Java release a test run plays. A piston placed at a look exactly between two directions faces the way Java's `Direction.orderedByNearest` picks on 26.4.

- [`7861081`](https://github.com/JSPrismarine/JSPrismarine/commit/78610819ce27d9298aba41521ee55c6db13df1ed) Thanks [@filiphsps](https://github.com/filiphsps)! - Java 26.4 is now the default release, in place of 26.3, which stays pinned. A server with no `content-java-version` runs 26.4, and no Java preview is pinned. A server speaks Java 26.4 and 26.3 clients, newest first. `GENERATION_DATA_VERSION` is 5136 and `OLD_GENERATION_BELOW_DATA_VERSION` 5122, 26.4's, so chunks a 26.3 world saved blend into new terrain. The item component catalog registers 26.4's `minecraft:dispense_behavior`. A server loads the vanilla Bedrock behavior pack of the protocol its Java release pairs with, so one whose `content-java-version` is 26.3 runs 1.26.60's pack, protocol 2225, rather than the default's.

- [#4306](https://github.com/JSPrismarine/JSPrismarine/pull/4306) [`0315f6e`](https://github.com/JSPrismarine/JSPrismarine/commit/0315f6e6e407e2140300cdbec06f961c549f6177) Thanks [@filiphsps](https://github.com/filiphsps)! - Run Java 26.4's `upscale` arithmetic in the native library. The C cell fill and the per-block point program now weigh an `upscale` cell's samples as `(1 - a) * s0 + a * s1`, x before z, and step y as `v0 + step * y`, the same bits as the TypeScript. So 26.4's `final_density` cells, the router trees that reach an `upscale` node, and the overworld's surface pass with its copper and iron veins run natively again, as 26.3's do. A cell program record's third word and a point program `interpolated` record's fifth word select the arithmetic. The native library's interface version is 3, so an older build is refused and worldgen falls back to TypeScript until the matching build is installed.

- [#4299](https://github.com/JSPrismarine/JSPrismarine/pull/4299) [`11ee669`](https://github.com/JSPrismarine/JSPrismarine/commit/11ee669c62db6025cdab4d7019ab5eb404056a77) Thanks [@filiphsps](https://github.com/filiphsps)! - Stop counting the world's floor as an opening under a 26.4 `stone_depth` ceiling. 26.3's surface pass looked one block below the world, where it found air, so a `surface_type: ceiling` condition held near the floor. 26.4's terrain pass stops at the lowest block. The surface pass, in TypeScript and in the native library, follows 26.4 where the settings' `materialRulePlacesSolid` is set. `NativeWorldgen.createSurface` takes `floorIsOpening`, which defaults to 26.3's behavior. The native library's interface version is 2, so a build made before this change is refused and worldgen falls back to TypeScript until the matching build is installed.

- [#4277](https://github.com/JSPrismarine/JSPrismarine/pull/4277) [`865110f`](https://github.com/JSPrismarine/JSPrismarine/commit/865110f25603658fac6a2b7d0658ccf0ea6511a3) Thanks [@filiphsps](https://github.com/filiphsps)! - `@jsprismarine/worldgen` reads and samples 26.4's `domain_warp` density function and every `upscale` mode, `nearest_neighbor`, `interpolate_linear`, `interpolate_cosine`, `interpolate_cubic` and `b_spline_cubic`, with a separate `cell_size` per axis, at data pack format 128 and later. Each block's value has the bits Java's `sampleValue` returns. The vanilla shape, linear on every axis with equal x and z cells, still becomes an `interpolated` node. `@jsprismarine/errors` replaces `UnsupportedUpscaleMode`, `UnevenUpscaleCells` and `NonPositiveUpscaleCell` with `UpscaleCellSizeOutOfRange`, for a `cell_size` outside 1 to 64, and adds `DomainWarpWithoutOffset`, for a `domain_warp` whose three offsets are all zero.
- Updated dependencies [[`e264e60`](https://github.com/JSPrismarine/JSPrismarine/commit/e264e608eecb359ed1a4b5990aa72cdc5ab4d3a7), [`111234b`](https://github.com/JSPrismarine/JSPrismarine/commit/111234b4b12f1d8d1b991e95b04f69efaeb00953), [`4838996`](https://github.com/JSPrismarine/JSPrismarine/commit/483899631d88e6f632b8e4e07fa3951e7022a476), [`8f769bd`](https://github.com/JSPrismarine/JSPrismarine/commit/8f769bdefde93a5338b44553152b8f2138324bbe), [`3912f39`](https://github.com/JSPrismarine/JSPrismarine/commit/3912f399e55c4911e2f6d53a8cad47c8caeae608), [`4f0b914`](https://github.com/JSPrismarine/JSPrismarine/commit/4f0b914a50b7e88af728cb3931f6708b02e3f664), [`327f1db`](https://github.com/JSPrismarine/JSPrismarine/commit/327f1db7daa77aed4c1bdf0caf6fdbba3942fc44), [`014b109`](https://github.com/JSPrismarine/JSPrismarine/commit/014b109a98a4fa967fd53ea73706c7250d370f57), [`8981544`](https://github.com/JSPrismarine/JSPrismarine/commit/8981544a1c934d26a50971998ad827fb04620e1b), [`5c91d85`](https://github.com/JSPrismarine/JSPrismarine/commit/5c91d854e3f5f02af6838a04383ee93c03282983), [`07f9976`](https://github.com/JSPrismarine/JSPrismarine/commit/07f9976724ec64452e2a779db65863514000944a), [`ac62541`](https://github.com/JSPrismarine/JSPrismarine/commit/ac6254155379d0ca7fd7f5f2b94d3fc7b9d10fd9), [`0cf249a`](https://github.com/JSPrismarine/JSPrismarine/commit/0cf249ade4ba38006e290d012ab9838e67bd12c6), [`7861081`](https://github.com/JSPrismarine/JSPrismarine/commit/78610819ce27d9298aba41521ee55c6db13df1ed), [`88704c0`](https://github.com/JSPrismarine/JSPrismarine/commit/88704c05f1120d909f209f8c9885b07030f4d6ab), [`6fc6daa`](https://github.com/JSPrismarine/JSPrismarine/commit/6fc6daa97dde3575de26f08ee98cdab9f06b7176), [`eac2cb6`](https://github.com/JSPrismarine/JSPrismarine/commit/eac2cb6416fc9cef76e5bef2b6216511981f9e05), [`26d9871`](https://github.com/JSPrismarine/JSPrismarine/commit/26d9871cf1085f43e148725391db9d97f3abcca1), [`20f6d53`](https://github.com/JSPrismarine/JSPrismarine/commit/20f6d5323e19f3a98a8f756ab13f566a7fe70991), [`a98d139`](https://github.com/JSPrismarine/JSPrismarine/commit/a98d1393c4878e7c6cb9d515314242bc60dd5c99), [`0315f6e`](https://github.com/JSPrismarine/JSPrismarine/commit/0315f6e6e407e2140300cdbec06f961c549f6177), [`6fc6daa`](https://github.com/JSPrismarine/JSPrismarine/commit/6fc6daa97dde3575de26f08ee98cdab9f06b7176), [`74160e3`](https://github.com/JSPrismarine/JSPrismarine/commit/74160e3e3d9e3ba38b7930433abdea6d26303fee), [`083e733`](https://github.com/JSPrismarine/JSPrismarine/commit/083e73324616d95b458f20abc7d4504011723a48), [`e6d1c50`](https://github.com/JSPrismarine/JSPrismarine/commit/e6d1c504bbf9c7469f49cab2b9678a142f23e6cc), [`5481fc2`](https://github.com/JSPrismarine/JSPrismarine/commit/5481fc25e29b2358ee99509f178e683f49452384), [`4f0b914`](https://github.com/JSPrismarine/JSPrismarine/commit/4f0b914a50b7e88af728cb3931f6708b02e3f664), [`6c1fce8`](https://github.com/JSPrismarine/JSPrismarine/commit/6c1fce8f8c695394c6ee1f7f89e0e48e566a9604), [`df93504`](https://github.com/JSPrismarine/JSPrismarine/commit/df93504b01b52ad4e8b0e4f9e8832651b569cec3), [`11ee669`](https://github.com/JSPrismarine/JSPrismarine/commit/11ee669c62db6025cdab4d7019ab5eb404056a77), [`4f0b914`](https://github.com/JSPrismarine/JSPrismarine/commit/4f0b914a50b7e88af728cb3931f6708b02e3f664), [`865110f`](https://github.com/JSPrismarine/JSPrismarine/commit/865110f25603658fac6a2b7d0658ccf0ea6511a3)]:
  - @jsprismarine/errors@0.29.0
  - @jsprismarine/native-worldgen@0.29.0
  - @jsprismarine/math@0.29.0
  - @jsprismarine/packs@0.29.0

## 0.28.0

### Minor Changes

- [`8b57cda`](https://github.com/JSPrismarine/JSPrismarine/commit/8b57cdae9d6948ce80fbcc512faa1c520e70e0c7) Thanks [@filiphsps](https://github.com/filiphsps)! - Copied Java code now runs as the Java release the server targets, not always as 26.3. Behavior gates compare the target's data version, which moves with every snapshot and pre-release, where grammar gates keep comparing the data pack format major.
  
  - `@jsprismarine/packs/javaDataTarget` exports `readsSince`, the one gate helper for both kinds.
  - `@jsprismarine/math/javaMth` holds Java's `Mth.sin` and `Mth.cos`: `TRUNCATING_MTH_TRIG` (26.3), `ROUNDING_MTH_TRIG` (26.4) and `mthTrig(dataVersion)`. World generation, the ender dragon's flight, block placement and explorer map previews read it, so a server running the 26.4 preview carves, flies, faces placed blocks and draws maps with 26.4's rounding lookup.
  - `GoalWorld` in `@jsprismarine/entity-goals` and `WorldActions` in `@jsprismarine/block-behaviors` gain an optional `javaDataVersion()`, which the server fills from the world's release.
  - The server's worldgen registries carry the release's `dataVersion`, and `Level.getJavaTarget()` returns the level's target.
  
  Breaking: `@jsprismarine/worldgen` no longer exports `MthTrig`, `TRUNCATING_MTH_TRIG`, `ROUNDING_MTH_TRIG`, `mthTrig`, `mthSin`, `mthCos` or `SINCE_ROUNDED_MTH_TRIG`; import them from `@jsprismarine/math/javaMth`. `parseCarver`'s third argument is the target's data version, not its format. `FeatureLoader` in `@jsprismarine/features` takes `dataVersion` in place of `format`. `generationPyramidFor` in `@jsprismarine/chunkgen` takes the target's data version, and `SINCE_NOISE_BIOMES_STATUS` is the data version 5130.

### Patch Changes

- [#4130](https://github.com/JSPrismarine/JSPrismarine/pull/4130) [`71b1aaf`](https://github.com/JSPrismarine/JSPrismarine/commit/71b1aaf14f4dc7536be254abc978ca0c987da809) Thanks [@filiphsps](https://github.com/filiphsps)! - Terrain near a structure generates for less CPU and comes out the same. A chunk that a structure's terrain adaptation reaches used to sample every cell through the TypeScript beardifier path, with no native fill and no skipping of cells proven to be air. Now only the cells within some piece's reach do: the rest get exactly 0 from the beardifier, so they are walked as if the chunk had none. `SampleContext.beardifierReaches` tells the walk which columns a beardifier can reach. The beardifier's inverse square root also no longer allocates a BigInt on every sample.

- [#4125](https://github.com/JSPrismarine/JSPrismarine/pull/4125) [`9d4ea3b`](https://github.com/JSPrismarine/JSPrismarine/commit/9d4ea3b63cfdea2981bcb18d334ec1f92dccc5e4) Thanks [@filiphsps](https://github.com/filiphsps)! - `/debug generation` prints the generation tasks the default world ran since the server started, by status, and how many of them ran without the native worldgen library, as one line of JSON. The server benchmark reads it to check that terrain generation ran in C. `@jsprismarine/worldgen/noise/nativeNoise` is now exported, so a pipeline can ask whether the library loaded.

- [#3999](https://github.com/JSPrismarine/JSPrismarine/pull/3999) [`b195a6a`](https://github.com/JSPrismarine/JSPrismarine/commit/b195a6ad225881ee1f231276eeaea8c70ee82121) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency glob to v14.0.7

- [#4006](https://github.com/JSPrismarine/JSPrismarine/pull/4006) [`07bd99a`](https://github.com/JSPrismarine/JSPrismarine/commit/07bd99a858b4eeb5dfa12716ed86713f43c85122) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency glob to v15

- [#4069](https://github.com/JSPrismarine/JSPrismarine/pull/4069) [`bc4383c`](https://github.com/JSPrismarine/JSPrismarine/commit/bc4383c0c8ccf265fa6625f9a7c67182fdf600b2) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency vite to v8.4.1
- Updated dependencies [[`b195a6a`](https://github.com/JSPrismarine/JSPrismarine/commit/b195a6ad225881ee1f231276eeaea8c70ee82121), [`07bd99a`](https://github.com/JSPrismarine/JSPrismarine/commit/07bd99a858b4eeb5dfa12716ed86713f43c85122), [`bc4383c`](https://github.com/JSPrismarine/JSPrismarine/commit/bc4383c0c8ccf265fa6625f9a7c67182fdf600b2), [`34e12d5`](https://github.com/JSPrismarine/JSPrismarine/commit/34e12d5c2666427a3cf59c9cdf810859299ab220), [`8b57cda`](https://github.com/JSPrismarine/JSPrismarine/commit/8b57cdae9d6948ce80fbcc512faa1c520e70e0c7), [`7a8ae5a`](https://github.com/JSPrismarine/JSPrismarine/commit/7a8ae5ab4869aeb957a561ab5b698c334c249bde), [`89ae12e`](https://github.com/JSPrismarine/JSPrismarine/commit/89ae12e4bc77970f3f6233731659db7bb1b94454)]:
  - @jsprismarine/errors@0.28.0
  - @jsprismarine/math@0.28.0
  - @jsprismarine/native-worldgen@0.28.0
  - @jsprismarine/packs@0.28.0

## 0.27.0

### Patch Changes

- [#3743](https://github.com/JSPrismarine/JSPrismarine/pull/3743) [`ddbf63c`](https://github.com/JSPrismarine/JSPrismarine/commit/ddbf63cd7d5c971e4ef224f11c72f5227acc5816) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#3758](https://github.com/JSPrismarine/JSPrismarine/pull/3758) [`f71822e`](https://github.com/JSPrismarine/JSPrismarine/commit/f71822e9a631edf44c55b8fbe70dfc9a728e78cc) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies
- Updated dependencies [[`44c0251`](https://github.com/JSPrismarine/JSPrismarine/commit/44c02515fa4810e75de3185001a8490aa7766ebd), [`c836dac`](https://github.com/JSPrismarine/JSPrismarine/commit/c836dac76a41e697fb7c8d1594224cdaf5cdbece), [`edb1160`](https://github.com/JSPrismarine/JSPrismarine/commit/edb116075c62fa251747acaf9d6db80bf1b448c4), [`3a7e94b`](https://github.com/JSPrismarine/JSPrismarine/commit/3a7e94b89acda05d76e99409711ea15afd122c0f), [`88fc786`](https://github.com/JSPrismarine/JSPrismarine/commit/88fc78645d05b732a620dbfcc6ee2a106950c093), [`ddbf63c`](https://github.com/JSPrismarine/JSPrismarine/commit/ddbf63cd7d5c971e4ef224f11c72f5227acc5816), [`f71822e`](https://github.com/JSPrismarine/JSPrismarine/commit/f71822e9a631edf44c55b8fbe70dfc9a728e78cc), [`ffb86ad`](https://github.com/JSPrismarine/JSPrismarine/commit/ffb86ad9e67431eeb9f1568ea66758a5cbffd050), [`cf7fe3c`](https://github.com/JSPrismarine/JSPrismarine/commit/cf7fe3c485a52482dcdbda6da2f822749b256f36), [`7756f1c`](https://github.com/JSPrismarine/JSPrismarine/commit/7756f1c349bb40b381252a231d6fd4b6518ae997), [`ce0f038`](https://github.com/JSPrismarine/JSPrismarine/commit/ce0f038e31a3976859d62295b8f04786cdbb0eb3), [`6580502`](https://github.com/JSPrismarine/JSPrismarine/commit/6580502b8aa1bab3091d98d581fd3501d5049b36), [`832bd7b`](https://github.com/JSPrismarine/JSPrismarine/commit/832bd7b2e1237f1cc98622cdcb1c21a3a6d37503), [`68a0e1b`](https://github.com/JSPrismarine/JSPrismarine/commit/68a0e1b820981bab5d69830066d824ca937e1021), [`14aeb2c`](https://github.com/JSPrismarine/JSPrismarine/commit/14aeb2cf0b75913f02907de47112af392f517d53), [`c35144a`](https://github.com/JSPrismarine/JSPrismarine/commit/c35144acb33d5b1a6237c523595df8674e349a0f), [`edb0aca`](https://github.com/JSPrismarine/JSPrismarine/commit/edb0aca4ea9cf705456e84948490819691f2da5a), [`0cd4ddb`](https://github.com/JSPrismarine/JSPrismarine/commit/0cd4ddb62d4a05f212368dbca7f217a8bb3a7f08), [`9b8fd87`](https://github.com/JSPrismarine/JSPrismarine/commit/9b8fd8732c81e885da5af3cfcc877c61148255d3), [`37722e2`](https://github.com/JSPrismarine/JSPrismarine/commit/37722e2d12c913328b9dfa9776e70b6300868d5e), [`dfe4b85`](https://github.com/JSPrismarine/JSPrismarine/commit/dfe4b85f7b9c075988d0231f4fb48e572e332ce1)]:
  - @jsprismarine/errors@0.27.0
  - @jsprismarine/native-worldgen@0.27.0

## 0.26.0

### Patch Changes

- [#3709](https://github.com/JSPrismarine/JSPrismarine/pull/3709) [`ec53015`](https://github.com/JSPrismarine/JSPrismarine/commit/ec53015a6a6466cc10c65f7ce3df31238b49ac7b) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies
- Updated dependencies [[`ec53015`](https://github.com/JSPrismarine/JSPrismarine/commit/ec53015a6a6466cc10c65f7ce3df31238b49ac7b)]:
  - @jsprismarine/errors@0.26.0
  - @jsprismarine/native-worldgen@0.26.0

## 0.25.0

### Patch Changes

- [#3627](https://github.com/JSPrismarine/JSPrismarine/pull/3627) [`b7fdf4c`](https://github.com/JSPrismarine/JSPrismarine/commit/b7fdf4c9d2707ff639a90df488018ee9bb407570) Thanks [@filiphsps](https://github.com/filiphsps)! - Carving reuses a source chunk's cave and canyon walks across the chunks around it while they stay cached: `CarverStarts` gains an optional `plansAt`, which records each started carver's ellipsoids as a `CarvePlan` and keeps it within a 16 MiB budget, and `CarvePlan.replay` carves one chunk from it, ending a tunnel where it can no longer reach the chunk. A `CarverStarts` with only `at` still works. The carved blocks are the same.

- [#3614](https://github.com/JSPrismarine/JSPrismarine/pull/3614) [`9c0815e`](https://github.com/JSPrismarine/JSPrismarine/commit/9c0815ead0b8f70dd89580a17db9ea4e87deb3cc) Thanks [@filiphsps](https://github.com/filiphsps)! - The surface pass folds a biome condition over a block's eight candidate cells with an index loop that stops at the first disagreement, instead of `for...of` over all eight.

- [#3677](https://github.com/JSPrismarine/JSPrismarine/pull/3677) [`2b53ead`](https://github.com/JSPrismarine/JSPrismarine/commit/2b53ead425d6986bc38cc39af895c95ab1dde5e3) Thanks [@filiphsps](https://github.com/filiphsps)! - From data pack format 128 on, the surface pass leaves air where the material rule places no block, as Java 26.4 does, instead of leaving the stone placeholder.

- [#3617](https://github.com/JSPrismarine/JSPrismarine/pull/3617) [`239659a`](https://github.com/JSPrismarine/JSPrismarine/commit/239659a6927aa7f2b713ad994fe92fab0f2cece9) Thanks [@filiphsps](https://github.com/filiphsps)! - The terrain cell walk decides each filled cell's fluids in the native library: `NativeWorldgen.createAquifer` runs the noise aquifer's cell search, pressure and fluid picking over its density programs with the same answers as `NoiseBasedAquifer`. `RandomState` gains `nativeProgram` and `native`, `XoroshiroPositionalRandomFactory` gains `seedLanes`, `NativeDensityProgram` gains `nativeHandle`, `NoiseBasedAquifer.skipSamplingAboveY` is public, and `NativeWorldgenErrors` gains `AquiferNotCreated`. A cell whose context sets a structure or blending hook keeps the TypeScript aquifer.

- [#3613](https://github.com/JSPrismarine/JSPrismarine/pull/3613) [`fea2fcd`](https://github.com/JSPrismarine/JSPrismarine/commit/fea2fcd1d4424bf4c766ba996e9eb0ceb742310a) Thanks [@filiphsps](https://github.com/filiphsps)! - The terrain cell walk fills each interpolation cell's density in the native library: `NativeWorldgen.createCellProgram` runs a `CellProgram`'s records over the `interpolated` cells' corners with the same bits, in one call per cell. `CompileEnvironment` gains an optional `cellProgram`, `InterpolatedCell` gains `corners`, and a cell whose context sets a structure or blending hook stays on the TypeScript interpreter. `NativeWorldgenErrors` gains `CellProgramNotCreated` and `CellBufferTooSmall`.

- [#3620](https://github.com/JSPrismarine/JSPrismarine/pull/3620) [`f441ecd`](https://github.com/JSPrismarine/JSPrismarine/commit/f441ecd5e35fa647d4c13fa7313704e86744de08) Thanks [@filiphsps](https://github.com/filiphsps)! - Point programs run `interpolated` nodes: the native library samples one per block from the cell's corners as `sampleAt` does, so trees that reach one, such as the ore veins' density, richness and gap, run in C. `PointProgramHooks` gains `interpolated`, and a sample whose context has interpolation buffers on keeps its closure.

- [#3623](https://github.com/JSPrismarine/JSPrismarine/pull/3623) [`055b1ca`](https://github.com/JSPrismarine/JSPrismarine/commit/055b1ca984f47515b42af6109ea88a7ec7b4d451) Thanks [@filiphsps](https://github.com/filiphsps)! - The surface pass runs in the native library: `NativeWorldgen.createSurface` runs a material rule program over a chunk's columns with the same blocks as `MaterialRuleInterpreter`, including the jittered biome lookup and the ore veins, and hands back the blocks that reach a condition only the TypeScript answers. `BuildSurfaceOptions` gains `biomeZoomSeed` and `native`, `SurfacePass` gains `handedBack`, `LegacyPositionalRandomFactory` gains `seedLanes`, oreVein exports `isBarrenVeinCell`, and `NativeWorldgenErrors` gains `SurfaceNotCreated`.

- [#3677](https://github.com/JSPrismarine/JSPrismarine/pull/3677) [`a2da448`](https://github.com/JSPrismarine/JSPrismarine/commit/a2da4482db218a07ae1c51371092fae5a340aabb) Thanks [@filiphsps](https://github.com/filiphsps)! - Carvers, ore veins, large speleothems and mega jungle trunks use Java 26.4's `Mth.sin` and `Mth.cos` when the target reads data pack format 128 or later. 26.4 rounds to the nearest table entry, mirrors negative angles and holds exact quarter turns. `parseCarver` and `FeatureLoader` take the target's format.

- [#3619](https://github.com/JSPrismarine/JSPrismarine/pull/3619) [`82c0037`](https://github.com/JSPrismarine/JSPrismarine/commit/82c00376c10419e5884d90229da3b1b52b6ce8aa) Thanks [@filiphsps](https://github.com/filiphsps)! - The terrain pass writes whole cells: `ChunkSampler.forEachCellBlock` takes an optional bulk visitor that receives a cell's blocks as codes (`CellFluids`) wherever the native aquifer decided the cell or the walk proved it holds only the global fluid, and the generator's region writes such a cell in one loop. The blocks, column tops and fluid ticks are the same.

- [#3612](https://github.com/JSPrismarine/JSPrismarine/pull/3612) [`eb5049a`](https://github.com/JSPrismarine/JSPrismarine/commit/eb5049ad7d7fbb1ed4628cfe6f02a6445c24924a) Thanks [@filiphsps](https://github.com/filiphsps)! - Two hot loops over typed arrays, the interpolation cell maximum that lets terrain skip empty cells and the air count of a new block storage, use indices instead of `for...of`, which JavaScriptCore runs through its iterator under Bun.
- Updated dependencies [[`dda9dbe`](https://github.com/JSPrismarine/JSPrismarine/commit/dda9dbe5ebfdcdc338e37bf24ae8fe561c9308bb), [`2132959`](https://github.com/JSPrismarine/JSPrismarine/commit/2132959244601c90055b091a4273a008eadf0f3d), [`d4adb53`](https://github.com/JSPrismarine/JSPrismarine/commit/d4adb5381a368d2076a0648ce2522c12cf72ab48), [`27c272f`](https://github.com/JSPrismarine/JSPrismarine/commit/27c272f90af03738b7fd9778e2bddea955fe9cb6), [`d1e9714`](https://github.com/JSPrismarine/JSPrismarine/commit/d1e97142dcfdab12f895719eca9bcbee78346c9a), [`47aad59`](https://github.com/JSPrismarine/JSPrismarine/commit/47aad598440fd81e5177c60ffeb49972ce697960), [`fc513cf`](https://github.com/JSPrismarine/JSPrismarine/commit/fc513cf74a16caf6f9da30f3323b094c519d1043), [`253f214`](https://github.com/JSPrismarine/JSPrismarine/commit/253f214c096cad79e6f53cd8a88a828b262af315), [`c053dfc`](https://github.com/JSPrismarine/JSPrismarine/commit/c053dfcdd32006386469c31b8448cdfa33b9333f), [`239659a`](https://github.com/JSPrismarine/JSPrismarine/commit/239659a6927aa7f2b713ad994fe92fab0f2cece9), [`fea2fcd`](https://github.com/JSPrismarine/JSPrismarine/commit/fea2fcd1d4424bf4c766ba996e9eb0ceb742310a), [`f441ecd`](https://github.com/JSPrismarine/JSPrismarine/commit/f441ecd5e35fa647d4c13fa7313704e86744de08), [`055b1ca`](https://github.com/JSPrismarine/JSPrismarine/commit/055b1ca984f47515b42af6109ea88a7ec7b4d451), [`f76f4f2`](https://github.com/JSPrismarine/JSPrismarine/commit/f76f4f25eb0449327fcc06b46797588a0b6879ff), [`c6fc056`](https://github.com/JSPrismarine/JSPrismarine/commit/c6fc056233588d453bcb33febae92189ecfc8b4b)]:
  - @jsprismarine/errors@0.25.0
  - @jsprismarine/native-worldgen@0.25.0

## 0.24.0

### Patch Changes

- [#3577](https://github.com/JSPrismarine/JSPrismarine/pull/3577) [`1a87d6e`](https://github.com/JSPrismarine/JSPrismarine/commit/1a87d6e6bc6bb114236c9a80969299611ba1af9f) Thanks [@filiphsps](https://github.com/filiphsps)! - The noise aquifer looks up the twelve aquifer cells around a block's anchor once per anchor instead of once per block. Over 16 overworld chunks the lookups drop from 1,506,120 to 196,548, with the same blocks.

- [#3611](https://github.com/JSPrismarine/JSPrismarine/pull/3611) [`73d1ea5`](https://github.com/JSPrismarine/JSPrismarine/commit/73d1ea5b5bebc71db31306666cc8efc0b848a6c8) Thanks [@filiphsps](https://github.com/filiphsps)! - `createCarverStarts` remembers which carvers start in each source chunk, and `carveChunk` takes it as `starts`, so a chunk's carvers are decided once instead of by every chunk within eight of it. The generator keeps one per seeded dimension. The caves are the same.

- [#3581](https://github.com/JSPrismarine/JSPrismarine/pull/3581) [`70c655c`](https://github.com/JSPrismarine/JSPrismarine/commit/70c655c4450ef922400774bc6e255580c2fe692f) Thanks [@filiphsps](https://github.com/filiphsps)! - A density tree's native program now keeps running while the context sets a structure or blending hook the tree never reaches. Vanilla adds the structure beard and the blending hooks outside the trees under `final_density`'s `interpolated` nodes, so chunks near structures no longer run those trees on their closures. Over the generation corpus, density closures sample noise 0 times where they sampled it 392,670 times.

- [#3565](https://github.com/JSPrismarine/JSPrismarine/pull/3565) [`71fc9ac`](https://github.com/JSPrismarine/JSPrismarine/commit/71fc9acfc27cdd41f3b0a121c27e89c27b11d8e9) Thanks [@filiphsps](https://github.com/filiphsps)! - `CellProgram` is now a flat program: one record per distinct node in `nodes`, the constants in `constants` and every node's buffer in `buffers`, run by one interpreter instead of a closure per node. Its values are unchanged, bit for bit. The records are the form a native interpreter will read.

- [#3591](https://github.com/JSPrismarine/JSPrismarine/pull/3591) [`e4a23bb`](https://github.com/JSPrismarine/JSPrismarine/commit/e4a23bbf1cdf01b4dc2a3ee01dc80e5381994e08) Thanks [@filiphsps](https://github.com/filiphsps)! - `NativeWorldgen.biomeJitter` derives the jitter Java's `BiomeManager` adds to a biome lattice point in C. `BiomeManager` uses it whenever the library loads, with the same bits, and takes `{ native: false }` to keep the TypeScript generator steps.

- [#3555](https://github.com/JSPrismarine/JSPrismarine/pull/3555) [`f83a9c8`](https://github.com/JSPrismarine/JSPrismarine/commit/f83a9c899598425975b0a0fa3dfd7e4fd954bf67) Thanks [@filiphsps](https://github.com/filiphsps)! - `old_blended_noise` samples its three smeared octave stacks in `@jsprismarine/native-worldgen` when the library loads, with the same bits. A layer takes `smearY`, `SmearedPerlinNoise`'s `fudgeYScale`, and `CompileEnvironment.stack` lets a density compiler mirror the octave stacks it builds. A chunk's terrain fill then runs no octave in TypeScript in any vanilla noise setting.

- [#3579](https://github.com/JSPrismarine/JSPrismarine/pull/3579) [`05f03f7`](https://github.com/JSPrismarine/JSPrismarine/commit/05f03f78e186000a5e76cc34894a61a384ca5333) Thanks [@filiphsps](https://github.com/filiphsps)! - The biome climate search runs in `@jsprismarine/native-worldgen`'s C library when it loads, with the same answers as the TypeScript search, exact ties and Java's prior-result seed included. `NativeWorldgen.createClimate` registers a flattened climate tree, and `ClimateParameterList` and `SharedClimateParameterList` take `{ native: false }` to keep the TypeScript search.

- [#3568](https://github.com/JSPrismarine/JSPrismarine/pull/3568) [`02d9cb6`](https://github.com/JSPrismarine/JSPrismarine/commit/02d9cb69d53cf22a406dd86e95f08b2bbc48eb5c) Thanks [@filiphsps](https://github.com/filiphsps)! - The trees under `final_density`'s `interpolated` nodes run in `@jsprismarine/native-worldgen`'s C library when it loads, with the same bits as their closures. `NativeWorldgen.createProgram` registers a density program and `eval` runs it one position at a time. `DensityFunctionCompiler.nativeSampler` and `RandomState.nativeSampler` give a tree's native evaluator. `NativeNoiseStack.nativeHandle` and `NativeStackNoise.native` expose a stack to a program, and `blendedNoiseMultipliers` gives `old_blended_noise`'s coordinate factors. An overworld chunk's terrain fill makes 1,079 noise calls from TypeScript, all of them the aquifer's, where it made 15,683.

- [#3571](https://github.com/JSPrismarine/JSPrismarine/pull/3571) [`86b2aff`](https://github.com/JSPrismarine/JSPrismarine/commit/86b2aff84531609ad479b08192a466f15c67fded) Thanks [@filiphsps](https://github.com/filiphsps)! - The aquifer, the surface pass's preliminary surface and ore veins, and the biome climate sampler read their density trees through the new `RandomState.densitySampler`, which runs a tree in the native library when it loads and no structure or blending hook is set, with the same bits as its closures. An overworld chunk's terrain fill now makes no noise call from TypeScript.

- [#3594](https://github.com/JSPrismarine/JSPrismarine/pull/3594) [`6669173`](https://github.com/JSPrismarine/JSPrismarine/commit/6669173427e73298401a4798e12dd97eb778c55c) Thanks [@filiphsps](https://github.com/filiphsps)! - The surface pass answers a `biome` condition from the eight cells a block's jittered biome lookup chooses among whenever they agree, and looks the block's biome up only where they differ. `BuildSurfaceOptions` gains an optional `biomeCellAt`, and `BiomeManager` gains `parentCell` and `cellBiome`. An overworld chunk makes about 550 biome lookups in its surface pass instead of about 11,400, and places the same blocks.

- [#3597](https://github.com/JSPrismarine/JSPrismarine/pull/3597) [`17f0246`](https://github.com/JSPrismarine/JSPrismarine/commit/17f0246d0896162e873e860a944747f59d83ddb8) Thanks [@filiphsps](https://github.com/filiphsps)! - The surface pass reads each column once before it walks it, through a new optional `SurfaceChunk.readColumn`, instead of calling `getBlock` about twice per block. `BlockArraySurfaceChunk` and the generator's regions implement it; a chunk without it is still read one block at a time. The blocks it places are the same.

- [#3589](https://github.com/JSPrismarine/JSPrismarine/pull/3589) [`6d3deea`](https://github.com/JSPrismarine/JSPrismarine/commit/6d3deea533b6f94fff5a57a0a413b13f07f908de) Thanks [@filiphsps](https://github.com/filiphsps)! - The surface pass runs the material rule tree as one flat array of ops instead of a chain of closures, and compiles it once per tree rather than once per chunk. The blocks it places are the same.

- [#3543](https://github.com/JSPrismarine/JSPrismarine/pull/3543) [`7118401`](https://github.com/JSPrismarine/JSPrismarine/commit/711840109d7cf916e49708fc17a0851fb38116f0) Thanks [@filiphsps](https://github.com/filiphsps)! - `RandomState` samples every `worldgen/noise` stack in `@jsprismarine/native-worldgen`'s C kernel when its library loads on the thread, with the same bits as the TypeScript. A chunk's terrain fill then runs none of those stacks' Perlin octaves in TypeScript; blended noise's smeared octaves still do. `RandomStateOptions.nativeNoise: false` keeps noise in TypeScript, and so does a machine without a build. `GradientNoise.permutationTable()` returns a copy of a noise's permutation table.

- [#3606](https://github.com/JSPrismarine/JSPrismarine/pull/3606) [`a2f9b83`](https://github.com/JSPrismarine/JSPrismarine/commit/a2f9b83a6c40c47f4ab45355cd4fb10fe4ebd18b) Thanks [@filiphsps](https://github.com/filiphsps)! - `XoroshiroRandomSource.fromLanes`, which every positional random draw goes through, no longer runs the constructor's BigInt seed checks before it writes its lanes. The draws are the same.
- Updated dependencies [[`54ae4dd`](https://github.com/JSPrismarine/JSPrismarine/commit/54ae4dd998002a49935182a1c32a301a9c9a1c3a), [`08d0da3`](https://github.com/JSPrismarine/JSPrismarine/commit/08d0da38d95e37d5759edb45bc8ec9013811fa9b), [`1f3b347`](https://github.com/JSPrismarine/JSPrismarine/commit/1f3b347d94e934767993eb3506a412b01d334a0b), [`3c19f11`](https://github.com/JSPrismarine/JSPrismarine/commit/3c19f11b712b228563d7af7fc5f6df6995726fe3), [`f4eb592`](https://github.com/JSPrismarine/JSPrismarine/commit/f4eb5921862accbb5e07749c38bd1c63495587a0), [`a19ba96`](https://github.com/JSPrismarine/JSPrismarine/commit/a19ba968ae53bd5c34c9515227a9d08ff7c69e33), [`a64ab41`](https://github.com/JSPrismarine/JSPrismarine/commit/a64ab41bf639ffb0144117810600a4abf306a850), [`e4a23bb`](https://github.com/JSPrismarine/JSPrismarine/commit/e4a23bbf1cdf01b4dc2a3ee01dc80e5381994e08), [`f83a9c8`](https://github.com/JSPrismarine/JSPrismarine/commit/f83a9c899598425975b0a0fa3dfd7e4fd954bf67), [`05f03f7`](https://github.com/JSPrismarine/JSPrismarine/commit/05f03f78e186000a5e76cc34894a61a384ca5333), [`02d9cb6`](https://github.com/JSPrismarine/JSPrismarine/commit/02d9cb69d53cf22a406dd86e95f08b2bbc48eb5c), [`a29ff83`](https://github.com/JSPrismarine/JSPrismarine/commit/a29ff83b2e5fb9d3cedabc980c4001c5baba4bb5), [`2272a78`](https://github.com/JSPrismarine/JSPrismarine/commit/2272a78ffd0754e8efff802bc7040cb17c7bdf7a), [`b30a127`](https://github.com/JSPrismarine/JSPrismarine/commit/b30a1272d2d0ebee7e6c73c69d6b2c87ba06e9fa), [`64126de`](https://github.com/JSPrismarine/JSPrismarine/commit/64126de681d7b3cfad3f415a3dfa3e5e50afa6ca), [`cce50d8`](https://github.com/JSPrismarine/JSPrismarine/commit/cce50d8d16917a3ad6843be08c35e15af5aab7c4)]:
  - @jsprismarine/errors@0.24.0
  - @jsprismarine/native-worldgen@0.24.0

## 0.23.2

### Patch Changes

- Updated dependencies [[`5f48cd1`](https://github.com/JSPrismarine/JSPrismarine/commit/5f48cd10e4ca5b53ef19ebd214b70b1de18acca9)]:
  - @jsprismarine/errors@0.23.2

## 0.23.1

### Patch Changes

- [#3481](https://github.com/JSPrismarine/JSPrismarine/pull/3481) [`fd86ce8`](https://github.com/JSPrismarine/JSPrismarine/commit/fd86ce879e71bb55a64d0b7fd379a2016c8a3d9f) Thanks [@filiphsps](https://github.com/filiphsps)! - Export the types the public API already uses, so a consumer can name what a function takes or returns. Each package's entry point now exports the interfaces, type aliases and classes its exported signatures reference, and `@jsprismarine/prismarine` and `@jsprismarine/script-host` publish the modules that define them.
  
  `@jsprismarine/protocol` exports five wire types under new names, because the packet API already uses the plain names for other types: `ActorLinkFields`, `AbilityLayerFields`, `SerializedAbilitiesDataFields`, `GameRuleFields` and `UUIDValue`.

- [#3477](https://github.com/JSPrismarine/JSPrismarine/pull/3477) [`6afe243`](https://github.com/JSPrismarine/JSPrismarine/commit/6afe2434c34f74ce16494876b4722365b416388f) Thanks [@filiphsps](https://github.com/filiphsps)! - Evaluate `final_density` a whole interpolation cell at a time in the terrain walk. `ChunkSampler.forEachCellBlock` now fills each cell's densities through a `CellProgram`, which runs the density tree one node at a time over the cell's blocks instead of one chain of closures per block, the way Java 26.3's `sampleVolume` evaluates it. The values are the closures' bit for bit; a node the program has no loop for runs its closure per position. Under every vanilla noise settings `final_density` runs no closure per block, where it ran about thirteen before. `RandomState.cellProgram` and `DensityFunctionCompiler.cellProgram` build one.
- Updated dependencies [[`fd86ce8`](https://github.com/JSPrismarine/JSPrismarine/commit/fd86ce879e71bb55a64d0b7fd379a2016c8a3d9f), [`8876fae`](https://github.com/JSPrismarine/JSPrismarine/commit/8876faec0d0cbd4232446e5081338461e420450e)]:
  - @jsprismarine/errors@0.23.1

## 0.23.0

### Minor Changes

- [#3270](https://github.com/JSPrismarine/JSPrismarine/pull/3270) [`5d2fb0e`](https://github.com/JSPrismarine/JSPrismarine/commit/5d2fb0eb3730e59260a09e60c130e57e5fdb099c) Thanks [@filiphsps](https://github.com/filiphsps)! - Replace the `"./*"` pattern in each export map with an entry for each module another package or the docs import, as ADR 0010 asks. A deep import of any other module no longer resolves. Import it from the package root, or ask for the module to be exported.

- [#3470](https://github.com/JSPrismarine/JSPrismarine/pull/3470) [`823a321`](https://github.com/JSPrismarine/JSPrismarine/commit/823a32166248e10f8be45f45e9cf9f8ef17861de) Thanks [@filiphsps](https://github.com/filiphsps)! - Remove the opt-in volume density evaluator: `ChunkSampler`'s `useVolumeDensity` option, `RandomState.volumeSampler`, `DensityFunctionCompiler.compileVolume`, and the `DensityVolume` and `DensityVolumeEvaluator` types. It was off by default and slower than the scalar evaluator on the measured overworld graph. Sample density with `RandomState.sampler` and walk chunks with `ChunkSampler` as before.

### Patch Changes

- [`bd06d38`](https://github.com/JSPrismarine/JSPrismarine/commit/bd06d385bf9cfa9de40703ef4a7ca218253a3f23) Thanks [@filiphsps](https://github.com/filiphsps)! - Fix Nether and End chunks failing to load with the persistent terrain cache on. `parseNoiseGeneratorSettings` now leaves `aquifers` out of the settings when the document names none, instead of setting it to `undefined`, which the cache key's hash refused.

- [#3241](https://github.com/JSPrismarine/JSPrismarine/pull/3241) [`b41035b`](https://github.com/JSPrismarine/JSPrismarine/commit/b41035be9b61570008b3405aa169418b19081915) Thanks [@filiphsps](https://github.com/filiphsps)! - Errors carry a stable code and a link to their entry in the error reference at https://jsprismarine.dev/errors/, from their catalog in `@jsprismarine/errors`. Messages are unchanged.

- [#3452](https://github.com/JSPrismarine/JSPrismarine/pull/3452) [`f8843ce`](https://github.com/JSPrismarine/JSPrismarine/commit/f8843ce726b96032631a15efbc2dea76e743b68a) Thanks [@filiphsps](https://github.com/filiphsps)! - Rule out ore veins a whole interpolation cell at a time. `RandomState.boundSampler` bounds a density function's samples over a box of blocks, and `compileOreVeinRule` takes that bound to skip the cells where the vein density cannot be positive, instead of sampling it at every stone block. The surface pass passes it, so a chunk samples the vein density at about a tenth of its blocks and places the same ore.

- [#3404](https://github.com/JSPrismarine/JSPrismarine/pull/3404) [`9878bb1`](https://github.com/JSPrismarine/JSPrismarine/commit/9878bb1b6fa05000787138b077db166e2f17f47e) Thanks [@filiphsps](https://github.com/filiphsps)! - Answer the surface pass's biome conditions from a chunk's own biome cells for the blocks whose jittered biome lookup reads no other cell. `BuildSurfaceOptions` gains an optional `localBiomes` box. An Overworld chunk now makes about 11,000 per-block biome lookups in its surface pass instead of about 25,000, with no extra climate searches.

- [#3288](https://github.com/JSPrismarine/JSPrismarine/pull/3288) [`db04d85`](https://github.com/JSPrismarine/JSPrismarine/commit/db04d8520c1d43b88196c14229f36f5c8e71f3c1) Thanks [@filiphsps](https://github.com/filiphsps)! - `@jsprismarine/worldgen` reads Java 26.4's world generation grammar when given its data pack format. `WorldgenDataSource`, `parseDensityFunction` and `parseNoiseGeneratorSettings` take an optional `format`, the target's data pack format major. From format 128 on, the `upscale` density function replaces `interpolated`, and `noise_settings` has no `default_block`, because the vanilla material rules place every solid block. A custom material rule that leaves a solid position unplaced gets stone there, where Java leaves air. Without a format they read 26.3's grammar as before. `@jsprismarine/errors` adds `UnsupportedUpscaleMode` and `UnevenUpscaleCells` for the `upscale` shapes that are not implemented, and `NonPositiveUpscaleCell` for an `upscale` axis whose `cell_size` is zero or less.

- [#3288](https://github.com/JSPrismarine/JSPrismarine/pull/3288) [`8e72453`](https://github.com/JSPrismarine/JSPrismarine/commit/8e7245335a09057151d7e1af70398fa32d1a93c5) Thanks [@filiphsps](https://github.com/filiphsps)! - Add the `unhandledJavaTypes` module, the reviewed lists of Java registry types the package has no reader for. A test checks them against the pinned Java registry report.

- [#3474](https://github.com/JSPrismarine/JSPrismarine/pull/3474) [`2682079`](https://github.com/JSPrismarine/JSPrismarine/commit/26820792b905fd8b0da34e3058c9e64ae4c14be4) Thanks [@filiphsps](https://github.com/filiphsps)! - Fill interpolation cells in the order Java builds terrain in. Java 26.3's `doFill` samples `final_density` through `sampleVolume`, whose `interpolated` nodes lerp the four z edges, then x, then step y as a running sum, and its per-block `sampleValue` interpolates x, then y, then z. The two differ in the last bits of a float, and the terrain fill followed the per-block order. The cell walk now uses the volume order and matches Java's `sampleVolume` bit for bit in every section of the 14 captured chunks, while a sample taken one block at a time keeps the per-block order. One block of the committed generation corpus changes from air to stone, at -2392, 38, -4815 for seed 1234, where Java's density is 9.3e-10 and the per-block path's was -3.7e-9.
- Updated dependencies [[`60edd7a`](https://github.com/JSPrismarine/JSPrismarine/commit/60edd7a1234650367fe5c2406ee402641be33ed9), [`bf419b8`](https://github.com/JSPrismarine/JSPrismarine/commit/bf419b82bfea52c095ca09b02c1c4ac955ac1d0a), [`c8e1685`](https://github.com/JSPrismarine/JSPrismarine/commit/c8e1685ae8316255d39674af9d00ac8d778f674d), [`b41035b`](https://github.com/JSPrismarine/JSPrismarine/commit/b41035be9b61570008b3405aa169418b19081915), [`4bda824`](https://github.com/JSPrismarine/JSPrismarine/commit/4bda8241a8631da2d205133c85fd361871d6cf61), [`7e2e6f3`](https://github.com/JSPrismarine/JSPrismarine/commit/7e2e6f3cff1f20a11a3f59aac94c68a33fa71a35), [`3e71a8d`](https://github.com/JSPrismarine/JSPrismarine/commit/3e71a8dd75bd0a97e0f8587666f60f160844ff0b), [`586269e`](https://github.com/JSPrismarine/JSPrismarine/commit/586269e324cddfe57caf4206f387895cda6d479f), [`5d2fb0e`](https://github.com/JSPrismarine/JSPrismarine/commit/5d2fb0eb3730e59260a09e60c130e57e5fdb099c), [`936970c`](https://github.com/JSPrismarine/JSPrismarine/commit/936970c04f98b392e4b753f3c89224da3d03cb49), [`57caf26`](https://github.com/JSPrismarine/JSPrismarine/commit/57caf2632f92e5da55ce6eedc4eb0be3d66190d4), [`4b590cf`](https://github.com/JSPrismarine/JSPrismarine/commit/4b590cf6c529d17d8df20d8eab9b2157dc213a19), [`349a814`](https://github.com/JSPrismarine/JSPrismarine/commit/349a81448bfc8be2f901efe14527b8c9334f11eb), [`56200a6`](https://github.com/JSPrismarine/JSPrismarine/commit/56200a61535d916f0c41a11d077752b194e4c08b), [`c500335`](https://github.com/JSPrismarine/JSPrismarine/commit/c5003358e3a7199593c6ddcdbe4bdf63f8c29fac), [`e090dd7`](https://github.com/JSPrismarine/JSPrismarine/commit/e090dd75379edbfc415d84925e48af29aaa4864e), [`6e758f9`](https://github.com/JSPrismarine/JSPrismarine/commit/6e758f9de80c357c12d992bf473f1bdac86fb274), [`93a1b61`](https://github.com/JSPrismarine/JSPrismarine/commit/93a1b610493f401c4ac62881f70b3dee8c882f33), [`e1c982e`](https://github.com/JSPrismarine/JSPrismarine/commit/e1c982eeed0dfd682b5680c45c69159e21fd9ec0), [`9579362`](https://github.com/JSPrismarine/JSPrismarine/commit/9579362b4070e246d6300d2f4e2dca2ab4715124), [`f18ef7c`](https://github.com/JSPrismarine/JSPrismarine/commit/f18ef7c595f58a267b5371baab96390d0282616d), [`cf88d2f`](https://github.com/JSPrismarine/JSPrismarine/commit/cf88d2f8c2184bd4e116db888d4528fa27f5338d), [`d6c69e4`](https://github.com/JSPrismarine/JSPrismarine/commit/d6c69e43051eb091f0b4a17c0f33799f5944caf3), [`0792e2a`](https://github.com/JSPrismarine/JSPrismarine/commit/0792e2a7e6e5e98729b80df412262fd549ea3cb9), [`1c3be54`](https://github.com/JSPrismarine/JSPrismarine/commit/1c3be5465a2865072ac0f16b4848ee0cd9b6b13a), [`db04d85`](https://github.com/JSPrismarine/JSPrismarine/commit/db04d8520c1d43b88196c14229f36f5c8e71f3c1)]:
  - @jsprismarine/errors@0.23.0

## 0.22.0

### Patch Changes

- [`729cc48`](https://github.com/JSPrismarine/JSPrismarine/commit/729cc4858e11042f4c80a99615996a5b02417c04) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `forEachBorderTick` to `blending/Blender`, the positions Java's `Blender.generateBorderTicks` checks in an old chunk for leaves and fluids to mark for post-processing.

- [#3084](https://github.com/JSPrismarine/JSPrismarine/pull/3084) [`246333d`](https://github.com/JSPrismarine/JSPrismarine/commit/246333d2e667c3ba8c2b0e7e414d7963b8a32508) Thanks [@filiphsps](https://github.com/filiphsps)! - Carry each terrain tile's sampled biome cells with the tile, so a feature worker, the server thread and a terrain cache hit read them instead of searching the climate tree again. With two workers, a 25-chunk block now runs about 40% fewer climate searches, and the generated chunks are byte-identical. `@jsprismarine/worldgen` adds `createBiomeCellMemo`, a biome memo that can be told answers computed on another thread.

- [#3083](https://github.com/JSPrismarine/JSPrismarine/pull/3083) [`0076fcd`](https://github.com/JSPrismarine/JSPrismarine/commit/0076fcd84bfc65a9ff2d75f993528fa9236f1779) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `blending/belowZeroRetrogen.ts`, Java's rules for giving a pre-1.18 overworld chunk its floor under y = 0: which chunks are upgraded, which columns stay open, and which biomes the new floor keeps.

- [#3083](https://github.com/JSPrismarine/JSPrismarine/pull/3083) [`7282f36`](https://github.com/JSPrismarine/JSPrismarine/commit/7282f36c8b1342316f54e6985655e570ba991e9a) Thanks [@filiphsps](https://github.com/filiphsps)! - Add Java's world blender: `blending/Blender.ts` and `blending/BlendingData.ts` bend a new chunk's heights, densities and biomes toward the old chunks next to it, and filter its carvers, matching Java 26.3 exactly against the new `vectors/blending.json`. `blending/generationVersion.ts` exports the data versions that decide which chunks are old, and `NormalNoise.parity` ports Java's `NormalNoise.createParity`.

## 0.21.0

### Patch Changes

- [#2948](https://github.com/JSPrismarine/JSPrismarine/pull/2948) [`ce4370c`](https://github.com/JSPrismarine/JSPrismarine/commit/ce4370ce748cd2a122d75d0c674e2e8660d33175) Thanks [@filiphsps](https://github.com/filiphsps)! - Fix the published type declarations for TypeScript consumers that resolve with `NodeNext` or `Node16`. Each relative import in the declaration files now names its `.js` module, so the package root exports its members instead of resolving to nothing.

- [#2973](https://github.com/JSPrismarine/JSPrismarine/pull/2973) [`5ca8ea8`](https://github.com/JSPrismarine/JSPrismarine/commit/5ca8ea810ac561c9c35ff1648cdf49ffa922379e) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency vite to v8.3.8

- [#2986](https://github.com/JSPrismarine/JSPrismarine/pull/2986) [`d82f8b2`](https://github.com/JSPrismarine/JSPrismarine/commit/d82f8b218de94e51ae474d78a44960c93dd33964) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency glob to v14.0.5

- [#3022](https://github.com/JSPrismarine/JSPrismarine/pull/3022) [`e069aee`](https://github.com/JSPrismarine/JSPrismarine/commit/e069aeec377e288603352901756e024f8bf7610c) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency glob to v14.0.6

## 0.20.0

No changes in this release.

## 0.19.2

No changes in this release.

## 0.19.1

No changes in this release.

## 0.19.0

### Patch Changes

- [`e785c39`](https://github.com/JSPrismarine/JSPrismarine/commit/e785c393143af8f1812350c7de218f809d6e5c8e) Thanks [@filiphsps](https://github.com/filiphsps)! - Point the Discord link in each package README at the project's current invite.

## 0.18.0

### Patch Changes

- [#2890](https://github.com/JSPrismarine/JSPrismarine/pull/2890) [`2ed840e`](https://github.com/JSPrismarine/JSPrismarine/commit/2ed840e8fd0ec1651fbba1bdfb3e2ab728c8bfe1) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency glob to v13.0.7

- [#2893](https://github.com/JSPrismarine/JSPrismarine/pull/2893) [`2d468b0`](https://github.com/JSPrismarine/JSPrismarine/commit/2d468b068fa56b158a7fe43168368dbef0c49015) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency vite to v8.3.6

- [#2902](https://github.com/JSPrismarine/JSPrismarine/pull/2902) [`0a03bb6`](https://github.com/JSPrismarine/JSPrismarine/commit/0a03bb69b0c8b11d9432f8f306111b66d7ff3596) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency glob to v14

- [`cd2a60d`](https://github.com/JSPrismarine/JSPrismarine/commit/cd2a60d428ee7f983601dc0fdf2638bdec7e4fe5) Thanks [@filiphsps](https://github.com/filiphsps)! - Name the built files `index.js` and so on instead of `index.es.js`. Every `exports`, `main`, `module` and `bin` path in the packages points at the new names, so a consumer that imports through a package name needs no change; one that reaches into `dist/` by file name has to drop the `.es`.

- [`13dd1a1`](https://github.com/JSPrismarine/JSPrismarine/commit/13dd1a15e5e2c7db2ee5072db28a0b327a8a5e26) Thanks [@filiphsps](https://github.com/filiphsps)! - Speed up the 64-bit multiply behind biome jitter and positional seeds by replacing its floating point remainder with integer arithmetic. Its output is unchanged.

- [`8d90227`](https://github.com/JSPrismarine/JSPrismarine/commit/8d90227f749c3b016bf066b770adc6ce15814c6d) Thanks [@filiphsps](https://github.com/filiphsps)! - Remember more biome cells per resolver, so a worker that finishes several decorated chunks resolves about 15% fewer cells twice. Generated terrain is unchanged.

## 0.17.0

### Minor Changes

- [#2661](https://github.com/JSPrismarine/JSPrismarine/pull/2661) [`9061024`](https://github.com/JSPrismarine/JSPrismarine/commit/9061024a45c9e8b00be4963b61406d7474f2f82d) Thanks [@filiphsps](https://github.com/filiphsps)! - Remove CommonJS package outputs

### Patch Changes

- [#2795](https://github.com/JSPrismarine/JSPrismarine/pull/2795) [`9bbe11b`](https://github.com/JSPrismarine/JSPrismarine/commit/9bbe11b9563745852c71506dc22c911fde0114fa) Thanks [@filiphsps](https://github.com/filiphsps)! - Share immutable climate search tables across generation workers, retain local parsing as a fallback, and add worker heap snapshot diagnostics.

- [#2795](https://github.com/JSPrismarine/JSPrismarine/pull/2795) [`f1a2771`](https://github.com/JSPrismarine/JSPrismarine/commit/f1a2771104f57bbe927d330b4b162bc3673edc9d) Thanks [@filiphsps](https://github.com/filiphsps)! - Add an opt-in typed-array evaluator for final-density interpolation cells.

- [#2795](https://github.com/JSPrismarine/JSPrismarine/pull/2795) [`ab7daa1`](https://github.com/JSPrismarine/JSPrismarine/commit/ab7daa106d8c35b07cf64e5c8166f361644b8360) Thanks [@filiphsps](https://github.com/filiphsps)! - Fix generated density evaluators to preserve exact slice coordinates.

- [#2795](https://github.com/JSPrismarine/JSPrismarine/pull/2795) [`52e899b`](https://github.com/JSPrismarine/JSPrismarine/commit/52e899b729f1b77452d638107628764771303093) Thanks [@filiphsps](https://github.com/filiphsps)! - Select a source chunk's carvers from the noise biome at Java's quart coordinates instead of the jittered block biome. A data pack whose neighboring biomes list different carvers now digs the carvers Java digs, and each carved chunk skips 289 fuzzy biome lookups.

- [#2795](https://github.com/JSPrismarine/JSPrismarine/pull/2795) [`318a038`](https://github.com/JSPrismarine/JSPrismarine/commit/318a0386c1322b77799192cd90d1c1c44a13b5b4) Thanks [@filiphsps](https://github.com/filiphsps)! - Break exact climate ties by search tree order instead of by the previous lookup. A biome at a fixed seed and position no longer changes with the lookups that ran before it. The answer is the one Java gives a thread with no earlier lookup.

- [#2795](https://github.com/JSPrismarine/JSPrismarine/pull/2795) [`8bdc3d4`](https://github.com/JSPrismarine/JSPrismarine/commit/8bdc3d447250cfa6589155c5a7ebfdd6a9d3ab6e) Thanks [@filiphsps](https://github.com/filiphsps)! - Cache y-independent climate columns and remove target allocation from biome searches.

- [#2795](https://github.com/JSPrismarine/JSPrismarine/pull/2795) [`4196b67`](https://github.com/JSPrismarine/JSPrismarine/commit/4196b676e0d0b35e1c81e85e48fa74176dbba17b) Thanks [@filiphsps](https://github.com/filiphsps)! - Reuse biome-cell corner jitter values across block queries.

- [#2795](https://github.com/JSPrismarine/JSPrismarine/pull/2795) [`0a8ae9a`](https://github.com/JSPrismarine/JSPrismarine/commit/0a8ae9a0c378e3b5e59366d52cb52a898d647d9a) Thanks [@filiphsps](https://github.com/filiphsps)! - Pool and reset terrain sample contexts between generation tasks.

- [#2795](https://github.com/JSPrismarine/JSPrismarine/pull/2795) [`9406146`](https://github.com/JSPrismarine/JSPrismarine/commit/94061468716fef624e21ca3b76fb18938a979f7c) Thanks [@filiphsps](https://github.com/filiphsps)! - Skip proven global-fluid interpolation cells during terrain fill.

- [#2795](https://github.com/JSPrismarine/JSPrismarine/pull/2795) [`b1ebfe6`](https://github.com/JSPrismarine/JSPrismarine/commit/b1ebfe6071afaeaf5b6795ec215a75b92753b1fb) Thanks [@filiphsps](https://github.com/filiphsps)! - Precompute interpolated density cell values in reusable buffers during chunk generation.

- [#2795](https://github.com/JSPrismarine/JSPrismarine/pull/2795) [`98dea94`](https://github.com/JSPrismarine/JSPrismarine/commit/98dea94c94ce084f2cbce6170d826a808a63384a) Thanks [@filiphsps](https://github.com/filiphsps)! - Precompute climate centers once per tree node during search-tree construction.

- [#2795](https://github.com/JSPrismarine/JSPrismarine/pull/2795) [`99a59f0`](https://github.com/JSPrismarine/JSPrismarine/commit/99a59f0604675678339b39b764a56267413b9687) Thanks [@filiphsps](https://github.com/filiphsps)! - Share climate search indexes across generation workers

- [#2795](https://github.com/JSPrismarine/JSPrismarine/pull/2795) [`05d61f9`](https://github.com/JSPrismarine/JSPrismarine/commit/05d61f9c6cb7000d1b81908ca94dc1af7bd8fec8) Thanks [@filiphsps](https://github.com/filiphsps)! - Add an opt-in density function code generation prototype to `RandomState`.

- [#2795](https://github.com/JSPrismarine/JSPrismarine/pull/2795) [`3000120`](https://github.com/JSPrismarine/JSPrismarine/commit/3000120a653848f2fc8596d7cdccb55d8f21f064) Thanks [@filiphsps](https://github.com/filiphsps)! - Size a chunk's interpolation cells from the `interpolated` nodes reachable from final density. Once the surface pass compiled `chunk_surface_level` on the same random state, later chunks walked 6144 cells instead of 768. `RandomState.interpolationCellSizeOf` returns the cell of one tree, and `RandomState.interpolationCellSize` is deprecated.

- [#2795](https://github.com/JSPrismarine/JSPrismarine/pull/2795) [`d049765`](https://github.com/JSPrismarine/JSPrismarine/commit/d04976541aee27f8e3fc198e703173e56740b515) Thanks [@filiphsps](https://github.com/filiphsps)! - Add serializable random states and a versioned replay initial-state manifest.

- [#2795](https://github.com/JSPrismarine/JSPrismarine/pull/2795) [`e5c9812`](https://github.com/JSPrismarine/JSPrismarine/commit/e5c98121aac113c02f7684752b26e228a86c57b8) Thanks [@filiphsps](https://github.com/filiphsps)! - Replace hot random BigInt math with exact number-lane operations.

- [#2795](https://github.com/JSPrismarine/JSPrismarine/pull/2795) [`ffa08fb`](https://github.com/JSPrismarine/JSPrismarine/commit/ffa08fb0ebcaff9b5edbc68fcbc4cb2632fc8f18) Thanks [@filiphsps](https://github.com/filiphsps)! - Store climate search nodes in flat typed arrays

- [#2795](https://github.com/JSPrismarine/JSPrismarine/pull/2795) [`c6b0b49`](https://github.com/JSPrismarine/JSPrismarine/commit/c6b0b49e4b59e03b9b7dd0366f280ff7832c77b2) Thanks [@filiphsps](https://github.com/filiphsps)! - Use Java's climate spawn-target search and resolve the spawn position inside its selected chunk.

## 0.16.0

### Minor Changes

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`7efae53`](https://github.com/JSPrismarine/JSPrismarine/commit/7efae5385415852da187f6b3ec1c010592b00d98) Thanks [@filiphsps](https://github.com/filiphsps)! - Make the terrain fill cheaper without moving a block. `ChunkSampler` gains `cellCount` and
  `forEachCellBlock`, which walk a chunk one interpolation cell at a time instead of column by
  column, and `DataDrivenGenerator` fills through them: a column walk left an interpolation cell
  every eight blocks and made the density stack refetch its eight corners 57177 times per chunk
  where the lattice holds 768 cells. An `interpolated` node now keeps its cell state in flat typed
  arrays, takes its lattice index from a shift and its interpolation weight from a table, and its
  corner cache is sized to the 8 by 8 by 64 window a chunk's lattice actually occupies rather than
  four times that.
  
  `SampleContext.interpolationCorners` is now the flat buffer rather than a lookup method, and
  `beginInterpolationCell` is replaced by `interpolationCell`. Both are seams for the compiled
  density closures; nothing outside the density stack called them.
  
  Separately, the structure beardifier indexes its pieces by the columns they reach. It is the
  right operand of the top-level add in the overworld's `final_density`, so it runs on all 98304
  samples of a chunk and used to scan every nearby piece on each one.
  
  Every step is bit-identical, which the six golden chunks, the Java terrain vectors and a new
  block-for-block comparison between the two walks assert.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`bd6780f`](https://github.com/JSPrismarine/JSPrismarine/commit/bd6780f89c73c69635adb9785a997f3103145fb1) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `@jsprismarine/worldgen`: Java Edition 26.3's terrain stack. It implements
  `XoroshiroRandomSource`, `LegacyRandomSource` and both positional factories; Perlin, smeared
  Perlin, simplex, normal and old blended noise over the 26.3 noise parameter schema; all 44 density
  function operator types, compiled once per tree into closures rather than interpreted per sample;
  the eight-slot noise router and the six aquifer functions parsed from `worldgen/noise_settings`;
  the noise-based aquifer with its fluid picker; the `minecraft:ore_vein` material rule; and a
  chunk-shaped sampler that produces Java block state identifiers for a column or a whole chunk.
  
  Expected values in the test suite come from Mojang's own classes through
  `utils/oracle/DumpWorldgenVectors.java` rather than from a second implementation of the same
  formulas. All 55 vanilla density functions, 64 noises and 7 noise settings parse with no errors,
  and every noise router slot, every aquifer function and nine whole overworld columns match Java
  exactly.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`bd65536`](https://github.com/JSPrismarine/JSPrismarine/commit/bd65536e966bab81bbf9af147a0bf5440890cdae) Thanks [@filiphsps](https://github.com/filiphsps)! - Generate overworld chunks at a usable rate.
  
  Preloading 25 chunks of the data-driven overworld took the better part of three minutes, which
  put the default `preload-radius: 10` at roughly fifty. A profile put the time in four places,
  none of them the density function graph the plan expected.
  
  The surface pass asks for the biome of every block it walks, and every ask ran a full
  multi-noise lookup: six density functions, every noise octave under them, then a nearest-box
  search over 7594 climate boxes. A chunk holds 1536 biome cells and 98304 blocks.
  `memoizeBiomeResolver` wraps a `BiomeResolver` so a cell is resolved once, which is what Java
  gets for free by reading the chunk's biome array, and the generator now shares one memoized
  resolver across the surface pass, the structure level and the biome column.
  
  An interpolated density function reads the eight corners of its cell, and a chunk's 16 by 384
  by 16 blocks sit on 1225 of them. `CornerCache` hashed the corner position into 4096 slots, and
  at that load factor collisions evicted corners the walk was still using, so a chunk evaluated
  its 1225 corners 6139 times. Corners lie on a lattice, so the slot is now the cell index masked
  per axis and the count is exactly 1225. `CornerCache.getOrCompute` takes the cell indices
  alongside the position, which is the breaking part of this release.
  
  `BiomeManager` derived the eight jitter offsets around a block from a string-keyed map, nine
  `long` multiplications per lattice point; they now live in a direct-mapped cache on the same
  lattice. And the block oracle handed its cached Bedrock facts back as a fresh record on every
  one of the millions of calls a decoration pass makes, where two flags in a number will do.
  
  Generating 25 chunks at seed 1234 fell from 22.2 to about 8 seconds of CPU, and the terrain is
  unchanged: every generated chunk hashes identically, over the 5 by 5 region at seed 1234 and a
  3 by 3 region at seed 5678.
  
  The terrain fill also handed the event loop back every four columns, 64 times a chunk. A round
  trip through the event loop is a trip through the host's scheduler, so on a busy host a preload
  spent most of its wall clock waiting rather than generating. It now yields on a 4 millisecond
  budget, which is the property the yield was there for.

### Patch Changes

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`b79c330`](https://github.com/JSPrismarine/JSPrismarine/commit/b79c33066896e4639b4c5a06b6739add55a3d361) Thanks [@filiphsps](https://github.com/filiphsps)! - Run the material rule again under a cave mouth that took a grass block, so a carved opening is
  left with grass rather than bare dirt.
  
  Two reports, one cause. Dirt sat exposed to the sky where a cave had broken the surface, and
  short grass grew on that dirt. The grass is legal: Java's `#minecraft:dirt` is inside
  `#minecraft:substrate_overworld`, which is inside `#minecraft:supports_vegetation`, and
  `patch_grass_plain` adds no ground predicate. The dirt is what should not have been there.
  
  Java remembers, per carved column, whether the carve has taken a grass block or mycelium out of
  it. Once it has, every plain `minecraft:dirt` the carve then uncovers goes back through the
  material rule, through `MaterialSystem.topMaterial`. This server had no such entry point, so the
  carve wrote its opening and stopped.
  
  `SurfaceSystem.buildSurface` now returns the context and the compiled rule it built as a
  `SurfacePass`, whose `topMaterial` evaluates that rule at one position with both stone depth
  counters pinned to one and the water line one block up. One context serves the whole chunk where
  Java builds a fresh one per call, which computes the same answers: every cached value in the
  context is keyed by the update counters that `updateXZ` and `updateY` bump.
  
  Two neighboring carver deviations go with it. The mask the generator allocated spanned the whole
  dimension, so a carver could open the bottom block and the top seven that Java's `CarvingMask`
  protects; `CarvingMask.forChunk` already had those bounds and nothing called it. The apply loop
  also skipped a cell that already held a fluid, where Java skips only `#minecraft:uncarvable` and
  lets the aquifer decide what replaces the water it removed.
  
  This moves generated worlds. One chunk of the parity corpus changed, `987654321/333,-17`: three
  dirt blocks under a cave mouth became grass blocks, and twenty-eight blocks at y -63 that the old
  mask let a carver flood with lava stayed deepslate.

- [#2656](https://github.com/JSPrismarine/JSPrismarine/pull/2656) [`3561178`](https://github.com/JSPrismarine/JSPrismarine/commit/3561178664c8a57459f841687f80e6c4be9c2661) Thanks [@filiphsps](https://github.com/filiphsps)! - `parseClimateParameterPoint` accepts a climate axis written as a `[min, max]` list, the shape Mojang's data generator writes into `reports/biome_parameters`, beside the number and `{ min, max }` forms it already read.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`5794f0b`](https://github.com/JSPrismarine/JSPrismarine/commit/5794f0bccdc0cc2123b46b71af342ece984e774a) Thanks [@filiphsps](https://github.com/filiphsps)! - Skip repeated float narrowing for Perlin lattice offsets.

- [#2656](https://github.com/JSPrismarine/JSPrismarine/pull/2656) [`ef7ed80`](https://github.com/JSPrismarine/JSPrismarine/commit/ef7ed800b96bf9fa0807cf745af1289b627c5770) Thanks [@filiphsps](https://github.com/filiphsps)! - A `minecraft:flat` level stem may name a `worldgen/flat_level_generator_preset` id in place of
  its settings object, as Java's `world_gen_settings` allows. `parseGeneratorDefinition` keeps the
  id as a `FlatPresetGeneratorDefinition`, the `minecraft:flat` factory resolves it through the pack
  stack's preset registry and reads the document's `settings`, and the save writes the stem back
  as the id. `isFlatGenerator` narrows to a stem that carries its layers, so the `level.dat` flat
  layers and the announced biome are written only when the layers are in the stem.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`62e14d2`](https://github.com/JSPrismarine/JSPrismarine/commit/62e14d2bf3c19d77897733a422885cdffdf13334) Thanks [@filiphsps](https://github.com/filiphsps)! - Inline Perlin gradient dot products

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`86444b4`](https://github.com/JSPrismarine/JSPrismarine/commit/86444b41bb7281acbd0e556ad9421fe913321af0) Thanks [@filiphsps](https://github.com/filiphsps)! - Inline climate range distance arithmetic in the biome search hot path.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`f060520`](https://github.com/JSPrismarine/JSPrismarine/commit/f060520321901b222197f2c65e75d5771c47cdfe) Thanks [@filiphsps](https://github.com/filiphsps)! - Speed up climate biome lookup

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`0f9d3c1`](https://github.com/JSPrismarine/JSPrismarine/commit/0f9d3c18e72967d0f4d1ba40221a1076bf24ac42) Thanks [@filiphsps](https://github.com/filiphsps)! - Cache horizontal density interpolation stages

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`258e9d9`](https://github.com/JSPrismarine/JSPrismarine/commit/258e9d915c9d067a86f576ae64f07b992b7c4485) Thanks [@filiphsps](https://github.com/filiphsps)! - Stop a structure's height query at the block it found, with aquifers still on.
  
  `StructureLevel.baseHeight` sampled a whole 384-block column and then scanned it downward for the
  topmost block the heightmap accepts, which paid for every block under the one it returned. Java's
  `NoiseBasedChunkGenerator.iterateNoiseColumn` walks down from the dimension ceiling and returns at
  the first match, so `ChunkSampler.columnTop` does that and `baseHeight` uses it. Heights are
  remembered per column and heightmap, and a column already sampled for `baseBlock` answers without
  sampling anything again.
  
  No generated world moves. The aquifer part is the reason to say so: it is widely assumed that Java
  samples this column with aquifers off, because it used to. 26.3's `iterateNoiseColumn` builds its
  `NoiseChunk` from the dimension's own fluid picker and the settings' `aquifers` block, so an
  underground lake is part of the surface a structure settles onto. Over 11,520 columns and 253
  structure starts across three seeds, turning aquifers off would have moved 28 columns by up to 20
  blocks and dropped a cold ocean ruin 28 blocks through the sea floor.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`4cf5c25`](https://github.com/JSPrismarine/JSPrismarine/commit/4cf5c25c105f4d7dbea3d1d877d67cce48006234) Thanks [@filiphsps](https://github.com/filiphsps)! - Reuse y-interpolation results within a density cell

- [#2656](https://github.com/JSPrismarine/JSPrismarine/pull/2656) [`2515674`](https://github.com/JSPrismarine/JSPrismarine/commit/2515674ce840cad4dd80739d4042228c5e6172c4) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `parseDimensionType`, `parseLevelStem`, `parseWorldPreset`, `parseFlatGeneratorSettings` and `parseBiomeSource`, which read Java's `dimension_type`, level stem, `world_preset` and flat generator documents and build a `BiomeSource` from a stem's `biome_source`.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`c29803c`](https://github.com/JSPrismarine/JSPrismarine/commit/c29803c5f9f502263fa51fe8c29d41a846048019) Thanks [@filiphsps](https://github.com/filiphsps)! - Add the three stages that sit on top of the terrain core: the surface pass, the biome sources and
  the carvers.
  
  `SurfaceSystem` walks a chunk column by column, keeps the stone depth counters above and below
  each solid block, derives the randomized surface depth from a positional random, and applies a
  material rule tree. All five `material_rule` types and all eleven `material_condition` types 26.3
  registers are implemented, including the four no other TypeScript implementation has: `bandlands`,
  `hole`, `steep` and `ore_vein`. The ore vein rule reuses `compileOreVeinRule`, which 1.21 drove
  from three noise router slots and 26.3 moved into the rule tree. Eroded badlands pillars and
  frozen ocean icebergs run here too, as they do in Java.
  
  `MultiNoiseBiomeSource` carries the seven-axis climate parameter model and Java's search tree over
  it, with `ClimateParameterList.findBruteForce` as the independent check. `FixedBiomeSource`,
  `CheckerboardBiomeSource` and `TheEndBiomeSource` cover the other three layouts. `BiomeManager` is
  the per-block getter the surface pass needs: it picks between the eight surrounding biome cells
  with Java's seeded jitter, so a biome-conditioned rule resolves per column rather than per chunk.
  
  `carveChunk` runs the `cave` and `canyon` carvers over the 289 source chunks that can reach one
  chunk, seeded per source chunk from the world seed, and records the result in a `CarvingMask`.
  
  Every expected value comes from Mojang's own classes through
  `utils/oracle/DumpSurfaceVectors.java`. Whole columns of the overworld, the nether and the end
  match Java block for block after the surface pass; one synthetic rule per condition type matches
  over the same chunk; the biome lookup matches over the full 7594-point overworld parameter list and
  the 5-point nether one; and both carvers open exactly the blocks Java opens in five chunks. Carver
  paths cannot match Bedrock Edition for the same seed, because Bedrock's generator is undocumented,
  so the Bedrock-facing tests check determinism and distribution instead and say so in their names.
