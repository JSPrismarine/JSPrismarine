# @jsprismarine/native-worldgen

## 0.30.4

### Patch Changes

- [#4460](https://github.com/JSPrismarine/JSPrismarine/pull/4460) [`b7887c8`](https://github.com/JSPrismarine/JSPrismarine/commit/b7887c8d956390c7ef095a639e7771b6ba1add6b) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4475](https://github.com/JSPrismarine/JSPrismarine/pull/4475) [`4c1a46f`](https://github.com/JSPrismarine/JSPrismarine/commit/4c1a46f172b1f8123394fa91b5250f1e0abf4271) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4481](https://github.com/JSPrismarine/JSPrismarine/pull/4481) [`c788037`](https://github.com/JSPrismarine/JSPrismarine/commit/c788037fa3ced644eae4db4c60bc4307115839ac) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies
- Updated dependencies [[`aa57cdb`](https://github.com/JSPrismarine/JSPrismarine/commit/aa57cdb0733302a6c335189c800571492bd7fbb6), [`5b7817a`](https://github.com/JSPrismarine/JSPrismarine/commit/5b7817af99bbcdc24e86d51f3437db77f0547089), [`b7887c8`](https://github.com/JSPrismarine/JSPrismarine/commit/b7887c8d956390c7ef095a639e7771b6ba1add6b), [`4c1a46f`](https://github.com/JSPrismarine/JSPrismarine/commit/4c1a46f172b1f8123394fa91b5250f1e0abf4271), [`c788037`](https://github.com/JSPrismarine/JSPrismarine/commit/c788037fa3ced644eae4db4c60bc4307115839ac), [`12dfb50`](https://github.com/JSPrismarine/JSPrismarine/commit/12dfb5060d33e04007e012d710c59c728dbcf44f), [`d40e84a`](https://github.com/JSPrismarine/JSPrismarine/commit/d40e84a01f90d4ef5d83c092e6e9d365c66dc578)]:
  - @jsprismarine/errors@0.30.4
  - @jsprismarine/native-library@0.30.4

## 0.30.3

### Patch Changes

- [#4439](https://github.com/JSPrismarine/JSPrismarine/pull/4439) [`fcb3f9b`](https://github.com/JSPrismarine/JSPrismarine/commit/fcb3f9b83807c234db896ae21eb8e1f28c64c5c6) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4444](https://github.com/JSPrismarine/JSPrismarine/pull/4444) [`3551fdb`](https://github.com/JSPrismarine/JSPrismarine/commit/3551fdb1c4ca2723fc2579c9e6e6dbb2335c603f) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies
- Updated dependencies [[`0aa5698`](https://github.com/JSPrismarine/JSPrismarine/commit/0aa5698a02e5a7658d886e301cf847003198bade), [`fcb3f9b`](https://github.com/JSPrismarine/JSPrismarine/commit/fcb3f9b83807c234db896ae21eb8e1f28c64c5c6), [`3551fdb`](https://github.com/JSPrismarine/JSPrismarine/commit/3551fdb1c4ca2723fc2579c9e6e6dbb2335c603f)]:
  - @jsprismarine/errors@0.30.3
  - @jsprismarine/native-library@0.30.3

## 0.30.2

### Patch Changes

- [#4430](https://github.com/JSPrismarine/JSPrismarine/pull/4430) [`8750f75`](https://github.com/JSPrismarine/JSPrismarine/commit/8750f75cd9a1849f74173f24b475c9f8484659e7) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4426](https://github.com/JSPrismarine/JSPrismarine/pull/4426) [`ab5b300`](https://github.com/JSPrismarine/JSPrismarine/commit/ab5b30092a4987005952ec2cff52d7833ae2fb9b) Thanks [@enricoangelon](https://github.com/enricoangelon)! - The native density programs sample fewer noise octaves for the same terrain. They bound what a `range_choice` or a `clamp` reads before sampling `old_blended_noise` for it, sample only one of that noise's two limits where its selector picks one alone, and keep a chunk's corner columns from evicting each other. Over 36 overworld terrain tiles that is 57,289 octaves a tile, where it was 96,469. Each octave takes fewer instructions too, since its eight corners go through vector arithmetic four at a time. Building the library from source now needs Clang or GCC 12 or later. The TypeScript `old_blended_noise` skips the limit it does not need as well.

- [#4426](https://github.com/JSPrismarine/JSPrismarine/pull/4426) [`00c9d64`](https://github.com/JSPrismarine/JSPrismarine/commit/00c9d6423c148fd17f386a55a83744fb6a365120) Thanks [@enricoangelon](https://github.com/enricoangelon)! - The native surface pass writes a chunk's blocks in the chunk's own storage and runs the material rule once for each span of blocks it answers alike, which is one run for every five blocks over a recorded play session. A chunk lends its storage through `SurfaceChunk.blocks`; one without it gets its surface from the TypeScript. `NativeSurface.chunk` and `NativeSurfaceLayout` changed with it, so the library's interface version is 4. `NativeWorldgenErrors.BufferTooSmall` refuses a chunk that lends fewer slots than it has blocks, and a `walkTunnel` call with only part of the sine table. Every block, block palette and fluid tick is unchanged.

- [#4426](https://github.com/JSPrismarine/JSPrismarine/pull/4426) [`d22b5f8`](https://github.com/JSPrismarine/JSPrismarine/commit/d22b5f8eb1efd48687425b8e2670951da54a5c33) Thanks [@enricoangelon](https://github.com/enricoangelon)! - The native library walks the tunnels of caves, through the new `NativeWorldgen.walkTunnel`. `MthTrig` shows the table its `sin` and `cos` read as `table`, and whether it does 26.4's lookup as `rounds`. The carved blocks are the same with and without the library.

- [#4426](https://github.com/JSPrismarine/JSPrismarine/pull/4426) [`14fb771`](https://github.com/JSPrismarine/JSPrismarine/commit/14fb771ba314da4217e7e16cb632feab2322bc82) Thanks [@enricoangelon](https://github.com/enricoangelon)! - The noise fill of a terrain tile runs in one call into the native library, and the terrain is the same. `NativeWorldgen.createTerrain` registers a dimension's final density, the inputs it interpolates and its noise aquifer. The new `ChunkSampler.fillTerrain` fills a chunk through it with the blocks, column tops and fluid ticks the cell walk gives. The library works out from a cell's corners what the density inside it can be, and fills the density in only where that leaves the cell undecided or the aquifer asks for it. Over 36 overworld tiles that is 73 cells a tile, where the walk filled 263, and 36,342 noise octaves, where it sampled 57,289. The generator still walks the cells in TypeScript where the library does not load, in the End and in chunks that blend with old ones.
  
  `createTerrain` replaces `NativeWorldgen.createAquifer`, and `NativeWorldgenErrors.TerrainNotCreated` and `BeardTooSmall` replace `AquiferNotCreated`. `ChunkSampler.forEachCellBlock` no longer takes a bulk visitor, and `CellFluids` and `ChunkSampler.nativeAquiferCellCount` are gone. The `cellProgram` hook of `DensityFunctionCompiler` returns an object with a `fill` method instead of a function. The library's interface version is 4.
- Updated dependencies [[`d697ebb`](https://github.com/JSPrismarine/JSPrismarine/commit/d697ebbede7467c1bf1368657ead5e473c428cf7), [`8750f75`](https://github.com/JSPrismarine/JSPrismarine/commit/8750f75cd9a1849f74173f24b475c9f8484659e7), [`d2916fb`](https://github.com/JSPrismarine/JSPrismarine/commit/d2916fbe75df6215a7b1e424231c1895000a4ce4), [`7cb528e`](https://github.com/JSPrismarine/JSPrismarine/commit/7cb528efa4c76dec0c3958d37a32cf310652e473), [`00c9d64`](https://github.com/JSPrismarine/JSPrismarine/commit/00c9d6423c148fd17f386a55a83744fb6a365120), [`bce3d27`](https://github.com/JSPrismarine/JSPrismarine/commit/bce3d27557fc85b38df26f0432f076699ece308e), [`14fb771`](https://github.com/JSPrismarine/JSPrismarine/commit/14fb771ba314da4217e7e16cb632feab2322bc82), [`6230b6a`](https://github.com/JSPrismarine/JSPrismarine/commit/6230b6ad2d07d2dfca987fbee0d61dcb6ae7171a), [`97799d7`](https://github.com/JSPrismarine/JSPrismarine/commit/97799d7dc330d880b78763b616abd68a7b3275f0), [`cea2dbf`](https://github.com/JSPrismarine/JSPrismarine/commit/cea2dbf0270c0f6f7157b2db7d944c1ce7f3325b)]:
  - @jsprismarine/errors@0.30.2
  - @jsprismarine/native-library@0.30.2

## 0.30.1

### Patch Changes

- Updated dependencies []:
  - @jsprismarine/errors@0.30.1
  - @jsprismarine/native-library@0.30.1

## 0.30.0

### Patch Changes

- [#4404](https://github.com/JSPrismarine/JSPrismarine/pull/4404) [`d4f90c8`](https://github.com/JSPrismarine/JSPrismarine/commit/d4f90c8105d4c047ff4f8f288635e1543a11e0c1) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies
- Updated dependencies [[`d4f90c8`](https://github.com/JSPrismarine/JSPrismarine/commit/d4f90c8105d4c047ff4f8f288635e1543a11e0c1), [`9b99b2d`](https://github.com/JSPrismarine/JSPrismarine/commit/9b99b2d20eb101ce915d3a7946e24113ca96ba30), [`6678dd7`](https://github.com/JSPrismarine/JSPrismarine/commit/6678dd780052807929fa7f0e046b7a995193f1db)]:
  - @jsprismarine/errors@0.30.0
  - @jsprismarine/native-library@0.30.0

## 0.29.2

### Patch Changes

- [#4361](https://github.com/JSPrismarine/JSPrismarine/pull/4361) [`2a3bd3b`](https://github.com/JSPrismarine/JSPrismarine/commit/2a3bd3b8d42d7fcb35e827dffd89a0e9d73b46fa) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4378](https://github.com/JSPrismarine/JSPrismarine/pull/4378) [`a272d3e`](https://github.com/JSPrismarine/JSPrismarine/commit/a272d3ed6a5cbd14efb007f2623f26d9dcf08751) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies
- Updated dependencies [[`2a3bd3b`](https://github.com/JSPrismarine/JSPrismarine/commit/2a3bd3b8d42d7fcb35e827dffd89a0e9d73b46fa), [`a272d3e`](https://github.com/JSPrismarine/JSPrismarine/commit/a272d3ed6a5cbd14efb007f2623f26d9dcf08751)]:
  - @jsprismarine/errors@0.29.2
  - @jsprismarine/native-library@0.29.2

## 0.29.1

### Patch Changes

- Updated dependencies []:
  - @jsprismarine/errors@0.29.1
  - @jsprismarine/native-library@0.29.1

## 0.29.0

### Patch Changes

- [#4299](https://github.com/JSPrismarine/JSPrismarine/pull/4299) [`014b109`](https://github.com/JSPrismarine/JSPrismarine/commit/014b109a98a4fa967fd53ea73706c7250d370f57) Thanks [@filiphsps](https://github.com/filiphsps)! - Pick Java 26.4's biomes where a climate target sits on the upper edge of a parameter range. 26.4 measures a target above a range from `max - 1`, so the maximum is exclusive, and the multi-noise lookup kept 26.3's arithmetic. `ClimateParameterList`, `SharedClimateParameterList` and `MultiNoiseBiomeSource.fromJson` take a `dataVersion` option, `parseBiomeSource` and `climateFitness` take the data version as their last argument, and the data-driven generator passes its target's. Without one they keep 26.3's arithmetic. `NativeWorldgen.createClimate` takes `exclusiveMaximum`.

- [#4226](https://github.com/JSPrismarine/JSPrismarine/pull/4226) [`8981544`](https://github.com/JSPrismarine/JSPrismarine/commit/8981544a1c934d26a50971998ad827fb04620e1b) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4244](https://github.com/JSPrismarine/JSPrismarine/pull/4244) [`5c91d85`](https://github.com/JSPrismarine/JSPrismarine/commit/5c91d854e3f5f02af6838a04383ee93c03282983) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4336](https://github.com/JSPrismarine/JSPrismarine/pull/4336) [`07f9976`](https://github.com/JSPrismarine/JSPrismarine/commit/07f9976724ec64452e2a779db65863514000944a) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4306](https://github.com/JSPrismarine/JSPrismarine/pull/4306) [`0315f6e`](https://github.com/JSPrismarine/JSPrismarine/commit/0315f6e6e407e2140300cdbec06f961c549f6177) Thanks [@filiphsps](https://github.com/filiphsps)! - Run Java 26.4's `upscale` arithmetic in the native library. The C cell fill and the per-block point program now weigh an `upscale` cell's samples as `(1 - a) * s0 + a * s1`, x before z, and step y as `v0 + step * y`, the same bits as the TypeScript. So 26.4's `final_density` cells, the router trees that reach an `upscale` node, and the overworld's surface pass with its copper and iron veins run natively again, as 26.3's do. A cell program record's third word and a point program `interpolated` record's fifth word select the arithmetic. The native library's interface version is 3, so an older build is refused and worldgen falls back to TypeScript until the matching build is installed.

- [#4299](https://github.com/JSPrismarine/JSPrismarine/pull/4299) [`11ee669`](https://github.com/JSPrismarine/JSPrismarine/commit/11ee669c62db6025cdab4d7019ab5eb404056a77) Thanks [@filiphsps](https://github.com/filiphsps)! - Stop counting the world's floor as an opening under a 26.4 `stone_depth` ceiling. 26.3's surface pass looked one block below the world, where it found air, so a `surface_type: ceiling` condition held near the floor. 26.4's terrain pass stops at the lowest block. The surface pass, in TypeScript and in the native library, follows 26.4 where the settings' `materialRulePlacesSolid` is set. `NativeWorldgen.createSurface` takes `floorIsOpening`, which defaults to 26.3's behavior. The native library's interface version is 2, so a build made before this change is refused and worldgen falls back to TypeScript until the matching build is installed.
- Updated dependencies [[`e264e60`](https://github.com/JSPrismarine/JSPrismarine/commit/e264e608eecb359ed1a4b5990aa72cdc5ab4d3a7), [`111234b`](https://github.com/JSPrismarine/JSPrismarine/commit/111234b4b12f1d8d1b991e95b04f69efaeb00953), [`4838996`](https://github.com/JSPrismarine/JSPrismarine/commit/483899631d88e6f632b8e4e07fa3951e7022a476), [`8f769bd`](https://github.com/JSPrismarine/JSPrismarine/commit/8f769bdefde93a5338b44553152b8f2138324bbe), [`3912f39`](https://github.com/JSPrismarine/JSPrismarine/commit/3912f399e55c4911e2f6d53a8cad47c8caeae608), [`4f0b914`](https://github.com/JSPrismarine/JSPrismarine/commit/4f0b914a50b7e88af728cb3931f6708b02e3f664), [`327f1db`](https://github.com/JSPrismarine/JSPrismarine/commit/327f1db7daa77aed4c1bdf0caf6fdbba3942fc44), [`8981544`](https://github.com/JSPrismarine/JSPrismarine/commit/8981544a1c934d26a50971998ad827fb04620e1b), [`5c91d85`](https://github.com/JSPrismarine/JSPrismarine/commit/5c91d854e3f5f02af6838a04383ee93c03282983), [`07f9976`](https://github.com/JSPrismarine/JSPrismarine/commit/07f9976724ec64452e2a779db65863514000944a), [`ac62541`](https://github.com/JSPrismarine/JSPrismarine/commit/ac6254155379d0ca7fd7f5f2b94d3fc7b9d10fd9), [`0cf249a`](https://github.com/JSPrismarine/JSPrismarine/commit/0cf249ade4ba38006e290d012ab9838e67bd12c6), [`88704c0`](https://github.com/JSPrismarine/JSPrismarine/commit/88704c05f1120d909f209f8c9885b07030f4d6ab), [`6fc6daa`](https://github.com/JSPrismarine/JSPrismarine/commit/6fc6daa97dde3575de26f08ee98cdab9f06b7176), [`eac2cb6`](https://github.com/JSPrismarine/JSPrismarine/commit/eac2cb6416fc9cef76e5bef2b6216511981f9e05), [`26d9871`](https://github.com/JSPrismarine/JSPrismarine/commit/26d9871cf1085f43e148725391db9d97f3abcca1), [`20f6d53`](https://github.com/JSPrismarine/JSPrismarine/commit/20f6d5323e19f3a98a8f756ab13f566a7fe70991), [`a98d139`](https://github.com/JSPrismarine/JSPrismarine/commit/a98d1393c4878e7c6cb9d515314242bc60dd5c99), [`6fc6daa`](https://github.com/JSPrismarine/JSPrismarine/commit/6fc6daa97dde3575de26f08ee98cdab9f06b7176), [`74160e3`](https://github.com/JSPrismarine/JSPrismarine/commit/74160e3e3d9e3ba38b7930433abdea6d26303fee), [`083e733`](https://github.com/JSPrismarine/JSPrismarine/commit/083e73324616d95b458f20abc7d4504011723a48), [`e6d1c50`](https://github.com/JSPrismarine/JSPrismarine/commit/e6d1c504bbf9c7469f49cab2b9678a142f23e6cc), [`5481fc2`](https://github.com/JSPrismarine/JSPrismarine/commit/5481fc25e29b2358ee99509f178e683f49452384), [`4f0b914`](https://github.com/JSPrismarine/JSPrismarine/commit/4f0b914a50b7e88af728cb3931f6708b02e3f664), [`6c1fce8`](https://github.com/JSPrismarine/JSPrismarine/commit/6c1fce8f8c695394c6ee1f7f89e0e48e566a9604), [`df93504`](https://github.com/JSPrismarine/JSPrismarine/commit/df93504b01b52ad4e8b0e4f9e8832651b569cec3), [`4f0b914`](https://github.com/JSPrismarine/JSPrismarine/commit/4f0b914a50b7e88af728cb3931f6708b02e3f664), [`865110f`](https://github.com/JSPrismarine/JSPrismarine/commit/865110f25603658fac6a2b7d0658ccf0ea6511a3)]:
  - @jsprismarine/errors@0.29.0
  - @jsprismarine/native-library@0.29.0

## 0.28.0

### Patch Changes

- [#3999](https://github.com/JSPrismarine/JSPrismarine/pull/3999) [`b195a6a`](https://github.com/JSPrismarine/JSPrismarine/commit/b195a6ad225881ee1f231276eeaea8c70ee82121) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency glob to v14.0.7

- [#4006](https://github.com/JSPrismarine/JSPrismarine/pull/4006) [`07bd99a`](https://github.com/JSPrismarine/JSPrismarine/commit/07bd99a858b4eeb5dfa12716ed86713f43c85122) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency glob to v15

- [#4069](https://github.com/JSPrismarine/JSPrismarine/pull/4069) [`bc4383c`](https://github.com/JSPrismarine/JSPrismarine/commit/bc4383c0c8ccf265fa6625f9a7c67182fdf600b2) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency vite to v8.4.1
- Updated dependencies [[`b195a6a`](https://github.com/JSPrismarine/JSPrismarine/commit/b195a6ad225881ee1f231276eeaea8c70ee82121), [`07bd99a`](https://github.com/JSPrismarine/JSPrismarine/commit/07bd99a858b4eeb5dfa12716ed86713f43c85122), [`bc4383c`](https://github.com/JSPrismarine/JSPrismarine/commit/bc4383c0c8ccf265fa6625f9a7c67182fdf600b2), [`7a8ae5a`](https://github.com/JSPrismarine/JSPrismarine/commit/7a8ae5ab4869aeb957a561ab5b698c334c249bde), [`6b3b94b`](https://github.com/JSPrismarine/JSPrismarine/commit/6b3b94b1f8891fad749d54b1c2ce32e22f65ae2f), [`89ae12e`](https://github.com/JSPrismarine/JSPrismarine/commit/89ae12e4bc77970f3f6233731659db7bb1b94454)]:
  - @jsprismarine/errors@0.28.0
  - @jsprismarine/native-library@0.28.0

## 0.27.0

### Patch Changes

- [#3743](https://github.com/JSPrismarine/JSPrismarine/pull/3743) [`ddbf63c`](https://github.com/JSPrismarine/JSPrismarine/commit/ddbf63cd7d5c971e4ef224f11c72f5227acc5816) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#3758](https://github.com/JSPrismarine/JSPrismarine/pull/3758) [`f71822e`](https://github.com/JSPrismarine/JSPrismarine/commit/f71822e9a631edf44c55b8fbe70dfc9a728e78cc) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#3861](https://github.com/JSPrismarine/JSPrismarine/pull/3861) [`9b8fd87`](https://github.com/JSPrismarine/JSPrismarine/commit/9b8fd8732c81e885da5af3cfcc877c61148255d3) Thanks [@filiphsps](https://github.com/filiphsps)! - In a checkout, the install script loads the installer from the package's TypeScript sources even when a build is present. Loading the build failed, because its `@jsprismarine/native-library` import resolved to that package's sources, which Node cannot load without tsx. The script reported the error, `pnpm install` still succeeded, and the native library stayed missing.
- Updated dependencies [[`44c0251`](https://github.com/JSPrismarine/JSPrismarine/commit/44c02515fa4810e75de3185001a8490aa7766ebd), [`c836dac`](https://github.com/JSPrismarine/JSPrismarine/commit/c836dac76a41e697fb7c8d1594224cdaf5cdbece), [`edb1160`](https://github.com/JSPrismarine/JSPrismarine/commit/edb116075c62fa251747acaf9d6db80bf1b448c4), [`3a7e94b`](https://github.com/JSPrismarine/JSPrismarine/commit/3a7e94b89acda05d76e99409711ea15afd122c0f), [`88fc786`](https://github.com/JSPrismarine/JSPrismarine/commit/88fc78645d05b732a620dbfcc6ee2a106950c093), [`ddbf63c`](https://github.com/JSPrismarine/JSPrismarine/commit/ddbf63cd7d5c971e4ef224f11c72f5227acc5816), [`f71822e`](https://github.com/JSPrismarine/JSPrismarine/commit/f71822e9a631edf44c55b8fbe70dfc9a728e78cc), [`ffb86ad`](https://github.com/JSPrismarine/JSPrismarine/commit/ffb86ad9e67431eeb9f1568ea66758a5cbffd050), [`cf7fe3c`](https://github.com/JSPrismarine/JSPrismarine/commit/cf7fe3c485a52482dcdbda6da2f822749b256f36), [`7756f1c`](https://github.com/JSPrismarine/JSPrismarine/commit/7756f1c349bb40b381252a231d6fd4b6518ae997), [`ce0f038`](https://github.com/JSPrismarine/JSPrismarine/commit/ce0f038e31a3976859d62295b8f04786cdbb0eb3), [`6580502`](https://github.com/JSPrismarine/JSPrismarine/commit/6580502b8aa1bab3091d98d581fd3501d5049b36), [`832bd7b`](https://github.com/JSPrismarine/JSPrismarine/commit/832bd7b2e1237f1cc98622cdcb1c21a3a6d37503), [`68a0e1b`](https://github.com/JSPrismarine/JSPrismarine/commit/68a0e1b820981bab5d69830066d824ca937e1021), [`14aeb2c`](https://github.com/JSPrismarine/JSPrismarine/commit/14aeb2cf0b75913f02907de47112af392f517d53), [`c35144a`](https://github.com/JSPrismarine/JSPrismarine/commit/c35144acb33d5b1a6237c523595df8674e349a0f), [`edb0aca`](https://github.com/JSPrismarine/JSPrismarine/commit/edb0aca4ea9cf705456e84948490819691f2da5a), [`0cd4ddb`](https://github.com/JSPrismarine/JSPrismarine/commit/0cd4ddb62d4a05f212368dbca7f217a8bb3a7f08), [`37722e2`](https://github.com/JSPrismarine/JSPrismarine/commit/37722e2d12c913328b9dfa9776e70b6300868d5e), [`dfe4b85`](https://github.com/JSPrismarine/JSPrismarine/commit/dfe4b85f7b9c075988d0231f4fb48e572e332ce1)]:
  - @jsprismarine/errors@0.27.0
  - @jsprismarine/native-library@0.27.0

## 0.26.0

### Patch Changes

- [#3709](https://github.com/JSPrismarine/JSPrismarine/pull/3709) [`ec53015`](https://github.com/JSPrismarine/JSPrismarine/commit/ec53015a6a6466cc10c65f7ce3df31238b49ac7b) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies
- Updated dependencies [[`ec53015`](https://github.com/JSPrismarine/JSPrismarine/commit/ec53015a6a6466cc10c65f7ce3df31238b49ac7b)]:
  - @jsprismarine/errors@0.26.0
  - @jsprismarine/native-library@0.26.0

## 0.25.0

### Patch Changes

- [#3617](https://github.com/JSPrismarine/JSPrismarine/pull/3617) [`239659a`](https://github.com/JSPrismarine/JSPrismarine/commit/239659a6927aa7f2b713ad994fe92fab0f2cece9) Thanks [@filiphsps](https://github.com/filiphsps)! - The terrain cell walk decides each filled cell's fluids in the native library: `NativeWorldgen.createAquifer` runs the noise aquifer's cell search, pressure and fluid picking over its density programs with the same answers as `NoiseBasedAquifer`. `RandomState` gains `nativeProgram` and `native`, `XoroshiroPositionalRandomFactory` gains `seedLanes`, `NativeDensityProgram` gains `nativeHandle`, `NoiseBasedAquifer.skipSamplingAboveY` is public, and `NativeWorldgenErrors` gains `AquiferNotCreated`. A cell whose context sets a structure or blending hook keeps the TypeScript aquifer.

- [#3613](https://github.com/JSPrismarine/JSPrismarine/pull/3613) [`fea2fcd`](https://github.com/JSPrismarine/JSPrismarine/commit/fea2fcd1d4424bf4c766ba996e9eb0ceb742310a) Thanks [@filiphsps](https://github.com/filiphsps)! - The terrain cell walk fills each interpolation cell's density in the native library: `NativeWorldgen.createCellProgram` runs a `CellProgram`'s records over the `interpolated` cells' corners with the same bits, in one call per cell. `CompileEnvironment` gains an optional `cellProgram`, `InterpolatedCell` gains `corners`, and a cell whose context sets a structure or blending hook stays on the TypeScript interpreter. `NativeWorldgenErrors` gains `CellProgramNotCreated` and `CellBufferTooSmall`.

- [#3620](https://github.com/JSPrismarine/JSPrismarine/pull/3620) [`f441ecd`](https://github.com/JSPrismarine/JSPrismarine/commit/f441ecd5e35fa647d4c13fa7313704e86744de08) Thanks [@filiphsps](https://github.com/filiphsps)! - Point programs run `interpolated` nodes: the native library samples one per block from the cell's corners as `sampleAt` does, so trees that reach one, such as the ore veins' density, richness and gap, run in C. `PointProgramHooks` gains `interpolated`, and a sample whose context has interpolation buffers on keeps its closure.

- [#3623](https://github.com/JSPrismarine/JSPrismarine/pull/3623) [`055b1ca`](https://github.com/JSPrismarine/JSPrismarine/commit/055b1ca984f47515b42af6109ea88a7ec7b4d451) Thanks [@filiphsps](https://github.com/filiphsps)! - The surface pass runs in the native library: `NativeWorldgen.createSurface` runs a material rule program over a chunk's columns with the same blocks as `MaterialRuleInterpreter`, including the jittered biome lookup and the ore veins, and hands back the blocks that reach a condition only the TypeScript answers. `BuildSurfaceOptions` gains `biomeZoomSeed` and `native`, `SurfacePass` gains `handedBack`, `LegacyPositionalRandomFactory` gains `seedLanes`, oreVein exports `isBarrenVeinCell`, and `NativeWorldgenErrors` gains `SurfaceNotCreated`.
- Updated dependencies [[`dda9dbe`](https://github.com/JSPrismarine/JSPrismarine/commit/dda9dbe5ebfdcdc338e37bf24ae8fe561c9308bb), [`2132959`](https://github.com/JSPrismarine/JSPrismarine/commit/2132959244601c90055b091a4273a008eadf0f3d), [`d4adb53`](https://github.com/JSPrismarine/JSPrismarine/commit/d4adb5381a368d2076a0648ce2522c12cf72ab48), [`27c272f`](https://github.com/JSPrismarine/JSPrismarine/commit/27c272f90af03738b7fd9778e2bddea955fe9cb6), [`d1e9714`](https://github.com/JSPrismarine/JSPrismarine/commit/d1e97142dcfdab12f895719eca9bcbee78346c9a), [`47aad59`](https://github.com/JSPrismarine/JSPrismarine/commit/47aad598440fd81e5177c60ffeb49972ce697960), [`fc513cf`](https://github.com/JSPrismarine/JSPrismarine/commit/fc513cf74a16caf6f9da30f3323b094c519d1043), [`253f214`](https://github.com/JSPrismarine/JSPrismarine/commit/253f214c096cad79e6f53cd8a88a828b262af315), [`c053dfc`](https://github.com/JSPrismarine/JSPrismarine/commit/c053dfcdd32006386469c31b8448cdfa33b9333f), [`239659a`](https://github.com/JSPrismarine/JSPrismarine/commit/239659a6927aa7f2b713ad994fe92fab0f2cece9), [`fea2fcd`](https://github.com/JSPrismarine/JSPrismarine/commit/fea2fcd1d4424bf4c766ba996e9eb0ceb742310a), [`055b1ca`](https://github.com/JSPrismarine/JSPrismarine/commit/055b1ca984f47515b42af6109ea88a7ec7b4d451), [`f76f4f2`](https://github.com/JSPrismarine/JSPrismarine/commit/f76f4f25eb0449327fcc06b46797588a0b6879ff), [`c6fc056`](https://github.com/JSPrismarine/JSPrismarine/commit/c6fc056233588d453bcb33febae92189ecfc8b4b)]:
  - @jsprismarine/errors@0.25.0
  - @jsprismarine/native-library@0.25.0

## 0.24.0

### Patch Changes

- [#3576](https://github.com/JSPrismarine/JSPrismarine/pull/3576) [`08d0da3`](https://github.com/JSPrismarine/JSPrismarine/commit/08d0da38d95e37d5759edb45bc8ec9013811fa9b) Thanks [@filiphsps](https://github.com/filiphsps)! - The Bun AOT and Node single executables embed `@jsprismarine/native-worldgen`'s library for their platform and write it to the cache on first start, as they do the networking and script host libraries, so a packaged server generates terrain with native noise. `@jsprismarine/native-worldgen/embed` gives a packager `libraryForPlatform` and `provideEmbeddedLibrary`.

- [#3591](https://github.com/JSPrismarine/JSPrismarine/pull/3591) [`e4a23bb`](https://github.com/JSPrismarine/JSPrismarine/commit/e4a23bbf1cdf01b4dc2a3ee01dc80e5381994e08) Thanks [@filiphsps](https://github.com/filiphsps)! - `NativeWorldgen.biomeJitter` derives the jitter Java's `BiomeManager` adds to a biome lattice point in C. `BiomeManager` uses it whenever the library loads, with the same bits, and takes `{ native: false }` to keep the TypeScript generator steps.

- [#3555](https://github.com/JSPrismarine/JSPrismarine/pull/3555) [`f83a9c8`](https://github.com/JSPrismarine/JSPrismarine/commit/f83a9c899598425975b0a0fa3dfd7e4fd954bf67) Thanks [@filiphsps](https://github.com/filiphsps)! - `old_blended_noise` samples its three smeared octave stacks in `@jsprismarine/native-worldgen` when the library loads, with the same bits. A layer takes `smearY`, `SmearedPerlinNoise`'s `fudgeYScale`, and `CompileEnvironment.stack` lets a density compiler mirror the octave stacks it builds. A chunk's terrain fill then runs no octave in TypeScript in any vanilla noise setting.

- [#3579](https://github.com/JSPrismarine/JSPrismarine/pull/3579) [`05f03f7`](https://github.com/JSPrismarine/JSPrismarine/commit/05f03f78e186000a5e76cc34894a61a384ca5333) Thanks [@filiphsps](https://github.com/filiphsps)! - The biome climate search runs in `@jsprismarine/native-worldgen`'s C library when it loads, with the same answers as the TypeScript search, exact ties and Java's prior-result seed included. `NativeWorldgen.createClimate` registers a flattened climate tree, and `ClimateParameterList` and `SharedClimateParameterList` take `{ native: false }` to keep the TypeScript search.

- [#3568](https://github.com/JSPrismarine/JSPrismarine/pull/3568) [`02d9cb6`](https://github.com/JSPrismarine/JSPrismarine/commit/02d9cb69d53cf22a406dd86e95f08b2bbc48eb5c) Thanks [@filiphsps](https://github.com/filiphsps)! - The trees under `final_density`'s `interpolated` nodes run in `@jsprismarine/native-worldgen`'s C library when it loads, with the same bits as their closures. `NativeWorldgen.createProgram` registers a density program and `eval` runs it one position at a time. `DensityFunctionCompiler.nativeSampler` and `RandomState.nativeSampler` give a tree's native evaluator. `NativeNoiseStack.nativeHandle` and `NativeStackNoise.native` expose a stack to a program, and `blendedNoiseMultipliers` gives `old_blended_noise`'s coordinate factors. An overworld chunk's terrain fill makes 1,079 noise calls from TypeScript, all of them the aquifer's, where it made 15,683.

- [#3532](https://github.com/JSPrismarine/JSPrismarine/pull/3532) [`2272a78`](https://github.com/JSPrismarine/JSPrismarine/commit/2272a78ffd0754e8efff802bc7040cb17c7bdf7a) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `@jsprismarine/native-worldgen`, which runs worldgen's octave noise stacks in C with the same bits as the TypeScript `NoiseStack.get3`. It loads through `node:ffi` under Node.js and `bun:ffi` under Bun, one position or one buffer of positions per call. Builds are published per platform like the other native packages.
  
  `@jsprismarine/native-library/ffi` opens a native library through either runtime's FFI from one table of C signatures. `@jsprismarine/errors` gains the `native-worldgen` catalog and `NativeLibraryErrors.FfiUnavailable`.
- Updated dependencies [[`54ae4dd`](https://github.com/JSPrismarine/JSPrismarine/commit/54ae4dd998002a49935182a1c32a301a9c9a1c3a), [`1f3b347`](https://github.com/JSPrismarine/JSPrismarine/commit/1f3b347d94e934767993eb3506a412b01d334a0b), [`3c19f11`](https://github.com/JSPrismarine/JSPrismarine/commit/3c19f11b712b228563d7af7fc5f6df6995726fe3), [`f4eb592`](https://github.com/JSPrismarine/JSPrismarine/commit/f4eb5921862accbb5e07749c38bd1c63495587a0), [`a19ba96`](https://github.com/JSPrismarine/JSPrismarine/commit/a19ba968ae53bd5c34c9515227a9d08ff7c69e33), [`a64ab41`](https://github.com/JSPrismarine/JSPrismarine/commit/a64ab41bf639ffb0144117810600a4abf306a850), [`05f03f7`](https://github.com/JSPrismarine/JSPrismarine/commit/05f03f78e186000a5e76cc34894a61a384ca5333), [`02d9cb6`](https://github.com/JSPrismarine/JSPrismarine/commit/02d9cb69d53cf22a406dd86e95f08b2bbc48eb5c), [`e1f36b8`](https://github.com/JSPrismarine/JSPrismarine/commit/e1f36b83616149c2e27f4276d423cdb6f43e3ed6), [`a29ff83`](https://github.com/JSPrismarine/JSPrismarine/commit/a29ff83b2e5fb9d3cedabc980c4001c5baba4bb5), [`2272a78`](https://github.com/JSPrismarine/JSPrismarine/commit/2272a78ffd0754e8efff802bc7040cb17c7bdf7a), [`b30a127`](https://github.com/JSPrismarine/JSPrismarine/commit/b30a1272d2d0ebee7e6c73c69d6b2c87ba06e9fa), [`64126de`](https://github.com/JSPrismarine/JSPrismarine/commit/64126de681d7b3cfad3f415a3dfa3e5e50afa6ca), [`cce50d8`](https://github.com/JSPrismarine/JSPrismarine/commit/cce50d8d16917a3ad6843be08c35e15af5aab7c4)]:
  - @jsprismarine/errors@0.24.0
  - @jsprismarine/native-library@0.24.0

## 0.24.0-unstable-20261121154445

### Patch Changes

- [#3576](https://github.com/JSPrismarine/JSPrismarine/pull/3576) [`08d0da3`](https://github.com/JSPrismarine/JSPrismarine/commit/08d0da38d95e37d5759edb45bc8ec9013811fa9b) Thanks [@filiphsps](https://github.com/filiphsps)! - The Bun AOT and Node single executables embed `@jsprismarine/native-worldgen`'s library for their platform and write it to the cache on first start, as they do the networking and script host libraries, so a packaged server generates terrain with native noise. `@jsprismarine/native-worldgen/embed` gives a packager `libraryForPlatform` and `provideEmbeddedLibrary`.

- [#3591](https://github.com/JSPrismarine/JSPrismarine/pull/3591) [`e4a23bb`](https://github.com/JSPrismarine/JSPrismarine/commit/e4a23bbf1cdf01b4dc2a3ee01dc80e5381994e08) Thanks [@filiphsps](https://github.com/filiphsps)! - `NativeWorldgen.biomeJitter` derives the jitter Java's `BiomeManager` adds to a biome lattice point in C. `BiomeManager` uses it whenever the library loads, with the same bits, and takes `{ native: false }` to keep the TypeScript generator steps.

- [#3555](https://github.com/JSPrismarine/JSPrismarine/pull/3555) [`f83a9c8`](https://github.com/JSPrismarine/JSPrismarine/commit/f83a9c899598425975b0a0fa3dfd7e4fd954bf67) Thanks [@filiphsps](https://github.com/filiphsps)! - `old_blended_noise` samples its three smeared octave stacks in `@jsprismarine/native-worldgen` when the library loads, with the same bits. A layer takes `smearY`, `SmearedPerlinNoise`'s `fudgeYScale`, and `CompileEnvironment.stack` lets a density compiler mirror the octave stacks it builds. A chunk's terrain fill then runs no octave in TypeScript in any vanilla noise setting.

- [#3579](https://github.com/JSPrismarine/JSPrismarine/pull/3579) [`05f03f7`](https://github.com/JSPrismarine/JSPrismarine/commit/05f03f78e186000a5e76cc34894a61a384ca5333) Thanks [@filiphsps](https://github.com/filiphsps)! - The biome climate search runs in `@jsprismarine/native-worldgen`'s C library when it loads, with the same answers as the TypeScript search, exact ties and Java's prior-result seed included. `NativeWorldgen.createClimate` registers a flattened climate tree, and `ClimateParameterList` and `SharedClimateParameterList` take `{ native: false }` to keep the TypeScript search.

- [#3568](https://github.com/JSPrismarine/JSPrismarine/pull/3568) [`02d9cb6`](https://github.com/JSPrismarine/JSPrismarine/commit/02d9cb69d53cf22a406dd86e95f08b2bbc48eb5c) Thanks [@filiphsps](https://github.com/filiphsps)! - The trees under `final_density`'s `interpolated` nodes run in `@jsprismarine/native-worldgen`'s C library when it loads, with the same bits as their closures. `NativeWorldgen.createProgram` registers a density program and `eval` runs it one position at a time. `DensityFunctionCompiler.nativeSampler` and `RandomState.nativeSampler` give a tree's native evaluator. `NativeNoiseStack.nativeHandle` and `NativeStackNoise.native` expose a stack to a program, and `blendedNoiseMultipliers` gives `old_blended_noise`'s coordinate factors. An overworld chunk's terrain fill makes 1,079 noise calls from TypeScript, all of them the aquifer's, where it made 15,683.

- [#3532](https://github.com/JSPrismarine/JSPrismarine/pull/3532) [`2272a78`](https://github.com/JSPrismarine/JSPrismarine/commit/2272a78ffd0754e8efff802bc7040cb17c7bdf7a) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `@jsprismarine/native-worldgen`, which runs worldgen's octave noise stacks in C with the same bits as the TypeScript `NoiseStack.get3`. It loads through `node:ffi` under Node.js and `bun:ffi` under Bun, one position or one buffer of positions per call. Builds are published per platform like the other native packages.
  
  `@jsprismarine/native-library/ffi` opens a native library through either runtime's FFI from one table of C signatures. `@jsprismarine/errors` gains the `native-worldgen` catalog and `NativeLibraryErrors.FfiUnavailable`.
- Updated dependencies [[`54ae4dd`](https://github.com/JSPrismarine/JSPrismarine/commit/54ae4dd998002a49935182a1c32a301a9c9a1c3a), [`1f3b347`](https://github.com/JSPrismarine/JSPrismarine/commit/1f3b347d94e934767993eb3506a412b01d334a0b), [`3c19f11`](https://github.com/JSPrismarine/JSPrismarine/commit/3c19f11b712b228563d7af7fc5f6df6995726fe3), [`f4eb592`](https://github.com/JSPrismarine/JSPrismarine/commit/f4eb5921862accbb5e07749c38bd1c63495587a0), [`a19ba96`](https://github.com/JSPrismarine/JSPrismarine/commit/a19ba968ae53bd5c34c9515227a9d08ff7c69e33), [`a64ab41`](https://github.com/JSPrismarine/JSPrismarine/commit/a64ab41bf639ffb0144117810600a4abf306a850), [`05f03f7`](https://github.com/JSPrismarine/JSPrismarine/commit/05f03f78e186000a5e76cc34894a61a384ca5333), [`02d9cb6`](https://github.com/JSPrismarine/JSPrismarine/commit/02d9cb69d53cf22a406dd86e95f08b2bbc48eb5c), [`e1f36b8`](https://github.com/JSPrismarine/JSPrismarine/commit/e1f36b83616149c2e27f4276d423cdb6f43e3ed6), [`a29ff83`](https://github.com/JSPrismarine/JSPrismarine/commit/a29ff83b2e5fb9d3cedabc980c4001c5baba4bb5), [`2272a78`](https://github.com/JSPrismarine/JSPrismarine/commit/2272a78ffd0754e8efff802bc7040cb17c7bdf7a), [`b30a127`](https://github.com/JSPrismarine/JSPrismarine/commit/b30a1272d2d0ebee7e6c73c69d6b2c87ba06e9fa), [`64126de`](https://github.com/JSPrismarine/JSPrismarine/commit/64126de681d7b3cfad3f415a3dfa3e5e50afa6ca), [`cce50d8`](https://github.com/JSPrismarine/JSPrismarine/commit/cce50d8d16917a3ad6843be08c35e15af5aab7c4)]:
  - @jsprismarine/errors@0.24.0-unstable-20261121154445
  - @jsprismarine/native-library@0.24.0-unstable-20261121154445
