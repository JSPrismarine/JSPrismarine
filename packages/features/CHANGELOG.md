# @jsprismarine/features

## 0.30.4

### Patch Changes

- [#4460](https://github.com/JSPrismarine/JSPrismarine/pull/4460) [`b7887c8`](https://github.com/JSPrismarine/JSPrismarine/commit/b7887c8d956390c7ef095a639e7771b6ba1add6b) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4475](https://github.com/JSPrismarine/JSPrismarine/pull/4475) [`4c1a46f`](https://github.com/JSPrismarine/JSPrismarine/commit/4c1a46f172b1f8123394fa91b5250f1e0abf4271) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4481](https://github.com/JSPrismarine/JSPrismarine/pull/4481) [`c788037`](https://github.com/JSPrismarine/JSPrismarine/commit/c788037fa3ced644eae4db4c60bc4307115839ac) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies
- Updated dependencies [[`aa57cdb`](https://github.com/JSPrismarine/JSPrismarine/commit/aa57cdb0733302a6c335189c800571492bd7fbb6), [`5b7817a`](https://github.com/JSPrismarine/JSPrismarine/commit/5b7817af99bbcdc24e86d51f3437db77f0547089), [`b7887c8`](https://github.com/JSPrismarine/JSPrismarine/commit/b7887c8d956390c7ef095a639e7771b6ba1add6b), [`4c1a46f`](https://github.com/JSPrismarine/JSPrismarine/commit/4c1a46f172b1f8123394fa91b5250f1e0abf4271), [`c788037`](https://github.com/JSPrismarine/JSPrismarine/commit/c788037fa3ced644eae4db4c60bc4307115839ac), [`12dfb50`](https://github.com/JSPrismarine/JSPrismarine/commit/12dfb5060d33e04007e012d710c59c728dbcf44f), [`d40e84a`](https://github.com/JSPrismarine/JSPrismarine/commit/d40e84a01f90d4ef5d83c092e6e9d365c66dc578)]:
  - @jsprismarine/errors@0.30.4
  - @jsprismarine/math@0.30.4
  - @jsprismarine/worldgen@0.30.4

## 0.30.3

### Patch Changes

- [#4439](https://github.com/JSPrismarine/JSPrismarine/pull/4439) [`fcb3f9b`](https://github.com/JSPrismarine/JSPrismarine/commit/fcb3f9b83807c234db896ae21eb8e1f28c64c5c6) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4444](https://github.com/JSPrismarine/JSPrismarine/pull/4444) [`3551fdb`](https://github.com/JSPrismarine/JSPrismarine/commit/3551fdb1c4ca2723fc2579c9e6e6dbb2335c603f) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies
- Updated dependencies [[`0aa5698`](https://github.com/JSPrismarine/JSPrismarine/commit/0aa5698a02e5a7658d886e301cf847003198bade), [`fcb3f9b`](https://github.com/JSPrismarine/JSPrismarine/commit/fcb3f9b83807c234db896ae21eb8e1f28c64c5c6), [`3551fdb`](https://github.com/JSPrismarine/JSPrismarine/commit/3551fdb1c4ca2723fc2579c9e6e6dbb2335c603f)]:
  - @jsprismarine/errors@0.30.3
  - @jsprismarine/math@0.30.3
  - @jsprismarine/worldgen@0.30.3

## 0.30.2

### Patch Changes

- [#4430](https://github.com/JSPrismarine/JSPrismarine/pull/4430) [`8750f75`](https://github.com/JSPrismarine/JSPrismarine/commit/8750f75cd9a1849f74173f24b475c9f8484659e7) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4426](https://github.com/JSPrismarine/JSPrismarine/pull/4426) [`58ad57c`](https://github.com/JSPrismarine/JSPrismarine/commit/58ad57c8220c6b7398aaeb06890c5eca6505b050) Thanks [@enricoangelon](https://github.com/enricoangelon)! - Some features no longer read blocks that decide nothing. A monster room reads the foot of its walls, its floor and its ceiling before it opens, a multiface growth looks at each side once however far it is told to search, and `freeze_top_layer` reads nothing in a world without `isColdEnoughToSnow`. Running a placement chain allocates less. The blocks placed and the random draws stay the same.

- [#4426](https://github.com/JSPrismarine/JSPrismarine/pull/4426) [`6c31aae`](https://github.com/JSPrismarine/JSPrismarine/commit/6c31aae4c35d2fc2ca0a60342267bff6948dbc05) Thanks [@enricoangelon](https://github.com/enricoangelon)! - A geode samples its noise a row of blocks at a time, in the native library where that is loaded, and keeps the noise for the next geode of the same world.

- [#4426](https://github.com/JSPrismarine/JSPrismarine/pull/4426) [`0765e49`](https://github.com/JSPrismarine/JSPrismarine/commit/0765e49d679b4a5c5a0558e573771b6ad382df4c) Thanks [@enricoangelon](https://github.com/enricoangelon)! - The ore feature works a vein's cells out in number arrays it keeps from one vein to the next, and reads and writes them by block number in a world that offers `FeatureWorld.bulk`, a new optional member that the server's decoration world provides. It tests each distinct block against its targets once instead of at every position, through the new optional `BlockReplacement.targetState`, and asks again only where the height decides, as it does for tuff. The draws it makes and the blocks it places stay the same.

- [#4426](https://github.com/JSPrismarine/JSPrismarine/pull/4426) [`70356b9`](https://github.com/JSPrismarine/JSPrismarine/commit/70356b9d03e24defe03c0d98a76ee9d85103420b) Thanks [@enricoangelon](https://github.com/enricoangelon)! - The ore feature keeps the cells a vein has tested in rows along z, and works out each sphere's distances along y and z once instead of at every row. It places the same blocks.

- [#4426](https://github.com/JSPrismarine/JSPrismarine/pull/4426) [`cea2dbf`](https://github.com/JSPrismarine/JSPrismarine/commit/cea2dbf0270c0f6f7157b2db7d944c1ce7f3325b) Thanks [@enricoangelon](https://github.com/enricoangelon)! - `XoroshiroRandomSource` holds its state and output as signed 32-bit integers, and `WorldgenRandom` draws from it directly, so a decoration draw runs in integer registers and a reseed allocates no source. Every draw keeps Java's value. `XoroshiroRandomSource` gains `setSeed`, which restarts a source from a seed, and `nextHigh`, which returns the high 32 bits of the next output. The features errors `UnsupportedRandomSource` and `RandomStateAlgorithmMismatch`, which nothing could reach, are removed.
- Updated dependencies [[`7dddbbf`](https://github.com/JSPrismarine/JSPrismarine/commit/7dddbbf0b2edb89c970c5bdfe666735b1ca01a9a), [`0251bc2`](https://github.com/JSPrismarine/JSPrismarine/commit/0251bc2892d94bd7c41c63bea692d268a968a1da), [`d697ebb`](https://github.com/JSPrismarine/JSPrismarine/commit/d697ebbede7467c1bf1368657ead5e473c428cf7), [`f9d38e0`](https://github.com/JSPrismarine/JSPrismarine/commit/f9d38e09c90edc540826c6ebce6475f46f22a899), [`3de8581`](https://github.com/JSPrismarine/JSPrismarine/commit/3de85814205a54e7f4554e629bec8d2cea31a726), [`39c59e5`](https://github.com/JSPrismarine/JSPrismarine/commit/39c59e5ba1e27c2dc20d68d1ec7180a397e23795), [`8750f75`](https://github.com/JSPrismarine/JSPrismarine/commit/8750f75cd9a1849f74173f24b475c9f8484659e7), [`d2916fb`](https://github.com/JSPrismarine/JSPrismarine/commit/d2916fbe75df6215a7b1e424231c1895000a4ce4), [`ab5b300`](https://github.com/JSPrismarine/JSPrismarine/commit/ab5b30092a4987005952ec2cff52d7833ae2fb9b), [`beb203d`](https://github.com/JSPrismarine/JSPrismarine/commit/beb203d3fbbf0b145f606252081f237d5f2f6da0), [`7cb528e`](https://github.com/JSPrismarine/JSPrismarine/commit/7cb528efa4c76dec0c3958d37a32cf310652e473), [`7dc5819`](https://github.com/JSPrismarine/JSPrismarine/commit/7dc581946ae559c0def5bcc090624b4ed2c2281a), [`00c9d64`](https://github.com/JSPrismarine/JSPrismarine/commit/00c9d6423c148fd17f386a55a83744fb6a365120), [`d22b5f8`](https://github.com/JSPrismarine/JSPrismarine/commit/d22b5f8eb1efd48687425b8e2670951da54a5c33), [`1b195f3`](https://github.com/JSPrismarine/JSPrismarine/commit/1b195f3458d614c832df79564916fd0f363eacf3), [`bce3d27`](https://github.com/JSPrismarine/JSPrismarine/commit/bce3d27557fc85b38df26f0432f076699ece308e), [`831ff54`](https://github.com/JSPrismarine/JSPrismarine/commit/831ff549a4710e46891ae7e4cf194515c3aea0f7), [`14fb771`](https://github.com/JSPrismarine/JSPrismarine/commit/14fb771ba314da4217e7e16cb632feab2322bc82), [`6230b6a`](https://github.com/JSPrismarine/JSPrismarine/commit/6230b6ad2d07d2dfca987fbee0d61dcb6ae7171a), [`97799d7`](https://github.com/JSPrismarine/JSPrismarine/commit/97799d7dc330d880b78763b616abd68a7b3275f0), [`cea2dbf`](https://github.com/JSPrismarine/JSPrismarine/commit/cea2dbf0270c0f6f7157b2db7d944c1ce7f3325b)]:
  - @jsprismarine/worldgen@0.30.2
  - @jsprismarine/errors@0.30.2
  - @jsprismarine/math@0.30.2

## 0.30.1

### Patch Changes

- Updated dependencies []:
  - @jsprismarine/errors@0.30.1
  - @jsprismarine/math@0.30.1
  - @jsprismarine/worldgen@0.30.1

## 0.30.0

### Patch Changes

- [#4404](https://github.com/JSPrismarine/JSPrismarine/pull/4404) [`d4f90c8`](https://github.com/JSPrismarine/JSPrismarine/commit/d4f90c8105d4c047ff4f8f288635e1543a11e0c1) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies
- Updated dependencies [[`d4f90c8`](https://github.com/JSPrismarine/JSPrismarine/commit/d4f90c8105d4c047ff4f8f288635e1543a11e0c1), [`a0b71fb`](https://github.com/JSPrismarine/JSPrismarine/commit/a0b71fb827852000e1318d8887227f7878803fc4), [`9b99b2d`](https://github.com/JSPrismarine/JSPrismarine/commit/9b99b2d20eb101ce915d3a7946e24113ca96ba30), [`6678dd7`](https://github.com/JSPrismarine/JSPrismarine/commit/6678dd780052807929fa7f0e046b7a995193f1db)]:
  - @jsprismarine/errors@0.30.0
  - @jsprismarine/math@0.30.0
  - @jsprismarine/worldgen@0.30.0

## 0.29.2

### Patch Changes

- [#4361](https://github.com/JSPrismarine/JSPrismarine/pull/4361) [`2a3bd3b`](https://github.com/JSPrismarine/JSPrismarine/commit/2a3bd3b8d42d7fcb35e827dffd89a0e9d73b46fa) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4378](https://github.com/JSPrismarine/JSPrismarine/pull/4378) [`a272d3e`](https://github.com/JSPrismarine/JSPrismarine/commit/a272d3ed6a5cbd14efb007f2623f26d9dcf08751) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies
- Updated dependencies [[`2a3bd3b`](https://github.com/JSPrismarine/JSPrismarine/commit/2a3bd3b8d42d7fcb35e827dffd89a0e9d73b46fa), [`a272d3e`](https://github.com/JSPrismarine/JSPrismarine/commit/a272d3ed6a5cbd14efb007f2623f26d9dcf08751)]:
  - @jsprismarine/errors@0.29.2
  - @jsprismarine/math@0.29.2
  - @jsprismarine/worldgen@0.29.2

## 0.29.1

### Patch Changes

- Updated dependencies []:
  - @jsprismarine/errors@0.29.1
  - @jsprismarine/math@0.29.1
  - @jsprismarine/worldgen@0.29.1

## 0.29.0

### Patch Changes

- [#4226](https://github.com/JSPrismarine/JSPrismarine/pull/4226) [`8981544`](https://github.com/JSPrismarine/JSPrismarine/commit/8981544a1c934d26a50971998ad827fb04620e1b) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4244](https://github.com/JSPrismarine/JSPrismarine/pull/4244) [`5c91d85`](https://github.com/JSPrismarine/JSPrismarine/commit/5c91d854e3f5f02af6838a04383ee93c03282983) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4336](https://github.com/JSPrismarine/JSPrismarine/pull/4336) [`07f9976`](https://github.com/JSPrismarine/JSPrismarine/commit/07f9976724ec64452e2a779db65863514000944a) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies
- Updated dependencies [[`e264e60`](https://github.com/JSPrismarine/JSPrismarine/commit/e264e608eecb359ed1a4b5990aa72cdc5ab4d3a7), [`111234b`](https://github.com/JSPrismarine/JSPrismarine/commit/111234b4b12f1d8d1b991e95b04f69efaeb00953), [`4838996`](https://github.com/JSPrismarine/JSPrismarine/commit/483899631d88e6f632b8e4e07fa3951e7022a476), [`8f769bd`](https://github.com/JSPrismarine/JSPrismarine/commit/8f769bdefde93a5338b44553152b8f2138324bbe), [`3912f39`](https://github.com/JSPrismarine/JSPrismarine/commit/3912f399e55c4911e2f6d53a8cad47c8caeae608), [`4f0b914`](https://github.com/JSPrismarine/JSPrismarine/commit/4f0b914a50b7e88af728cb3931f6708b02e3f664), [`327f1db`](https://github.com/JSPrismarine/JSPrismarine/commit/327f1db7daa77aed4c1bdf0caf6fdbba3942fc44), [`014b109`](https://github.com/JSPrismarine/JSPrismarine/commit/014b109a98a4fa967fd53ea73706c7250d370f57), [`8981544`](https://github.com/JSPrismarine/JSPrismarine/commit/8981544a1c934d26a50971998ad827fb04620e1b), [`5c91d85`](https://github.com/JSPrismarine/JSPrismarine/commit/5c91d854e3f5f02af6838a04383ee93c03282983), [`07f9976`](https://github.com/JSPrismarine/JSPrismarine/commit/07f9976724ec64452e2a779db65863514000944a), [`ac62541`](https://github.com/JSPrismarine/JSPrismarine/commit/ac6254155379d0ca7fd7f5f2b94d3fc7b9d10fd9), [`0cf249a`](https://github.com/JSPrismarine/JSPrismarine/commit/0cf249ade4ba38006e290d012ab9838e67bd12c6), [`bc9e64d`](https://github.com/JSPrismarine/JSPrismarine/commit/bc9e64dc65ce183da96a7d9b46a17748a36877c1), [`7861081`](https://github.com/JSPrismarine/JSPrismarine/commit/78610819ce27d9298aba41521ee55c6db13df1ed), [`88704c0`](https://github.com/JSPrismarine/JSPrismarine/commit/88704c05f1120d909f209f8c9885b07030f4d6ab), [`6fc6daa`](https://github.com/JSPrismarine/JSPrismarine/commit/6fc6daa97dde3575de26f08ee98cdab9f06b7176), [`eac2cb6`](https://github.com/JSPrismarine/JSPrismarine/commit/eac2cb6416fc9cef76e5bef2b6216511981f9e05), [`26d9871`](https://github.com/JSPrismarine/JSPrismarine/commit/26d9871cf1085f43e148725391db9d97f3abcca1), [`20f6d53`](https://github.com/JSPrismarine/JSPrismarine/commit/20f6d5323e19f3a98a8f756ab13f566a7fe70991), [`a98d139`](https://github.com/JSPrismarine/JSPrismarine/commit/a98d1393c4878e7c6cb9d515314242bc60dd5c99), [`0315f6e`](https://github.com/JSPrismarine/JSPrismarine/commit/0315f6e6e407e2140300cdbec06f961c549f6177), [`6fc6daa`](https://github.com/JSPrismarine/JSPrismarine/commit/6fc6daa97dde3575de26f08ee98cdab9f06b7176), [`74160e3`](https://github.com/JSPrismarine/JSPrismarine/commit/74160e3e3d9e3ba38b7930433abdea6d26303fee), [`083e733`](https://github.com/JSPrismarine/JSPrismarine/commit/083e73324616d95b458f20abc7d4504011723a48), [`e6d1c50`](https://github.com/JSPrismarine/JSPrismarine/commit/e6d1c504bbf9c7469f49cab2b9678a142f23e6cc), [`5481fc2`](https://github.com/JSPrismarine/JSPrismarine/commit/5481fc25e29b2358ee99509f178e683f49452384), [`4f0b914`](https://github.com/JSPrismarine/JSPrismarine/commit/4f0b914a50b7e88af728cb3931f6708b02e3f664), [`6c1fce8`](https://github.com/JSPrismarine/JSPrismarine/commit/6c1fce8f8c695394c6ee1f7f89e0e48e566a9604), [`df93504`](https://github.com/JSPrismarine/JSPrismarine/commit/df93504b01b52ad4e8b0e4f9e8832651b569cec3), [`11ee669`](https://github.com/JSPrismarine/JSPrismarine/commit/11ee669c62db6025cdab4d7019ab5eb404056a77), [`4f0b914`](https://github.com/JSPrismarine/JSPrismarine/commit/4f0b914a50b7e88af728cb3931f6708b02e3f664), [`865110f`](https://github.com/JSPrismarine/JSPrismarine/commit/865110f25603658fac6a2b7d0658ccf0ea6511a3)]:
  - @jsprismarine/errors@0.29.0
  - @jsprismarine/worldgen@0.29.0
  - @jsprismarine/math@0.29.0

## 0.28.0

### Minor Changes

- [`8b57cda`](https://github.com/JSPrismarine/JSPrismarine/commit/8b57cdae9d6948ce80fbcc512faa1c520e70e0c7) Thanks [@filiphsps](https://github.com/filiphsps)! - Copied Java code now runs as the Java release the server targets, not always as 26.3. Behavior gates compare the target's data version, which moves with every snapshot and pre-release, where grammar gates keep comparing the data pack format major.
  
  - `@jsprismarine/packs/javaDataTarget` exports `readsSince`, the one gate helper for both kinds.
  - `@jsprismarine/math/javaMth` holds Java's `Mth.sin` and `Mth.cos`: `TRUNCATING_MTH_TRIG` (26.3), `ROUNDING_MTH_TRIG` (26.4) and `mthTrig(dataVersion)`. World generation, the ender dragon's flight, block placement and explorer map previews read it, so a server running the 26.4 preview carves, flies, faces placed blocks and draws maps with 26.4's rounding lookup.
  - `GoalWorld` in `@jsprismarine/entity-goals` and `WorldActions` in `@jsprismarine/block-behaviors` gain an optional `javaDataVersion()`, which the server fills from the world's release.
  - The server's worldgen registries carry the release's `dataVersion`, and `Level.getJavaTarget()` returns the level's target.
  
  Breaking: `@jsprismarine/worldgen` no longer exports `MthTrig`, `TRUNCATING_MTH_TRIG`, `ROUNDING_MTH_TRIG`, `mthTrig`, `mthSin`, `mthCos` or `SINCE_ROUNDED_MTH_TRIG`; import them from `@jsprismarine/math/javaMth`. `parseCarver`'s third argument is the target's data version, not its format. `FeatureLoader` in `@jsprismarine/features` takes `dataVersion` in place of `format`. `generationPyramidFor` in `@jsprismarine/chunkgen` takes the target's data version, and `SINCE_NOISE_BIOMES_STATUS` is the data version 5130.

### Patch Changes

- [#3983](https://github.com/JSPrismarine/JSPrismarine/pull/3983) [`ac434fc`](https://github.com/JSPrismarine/JSPrismarine/commit/ac434fcbd454e8901ed82a3d1414c775b82d8b25) Thanks [@filiphsps](https://github.com/filiphsps)! - `betweenClosed` walks a box in Java's `BlockPos.betweenClosed` order, x fastest, then y, then z ([#3976](https://github.com/JSPrismarine/JSPrismarine/issues/3976)). It ran x outermost and z fastest, so a feature that draws from its random once per position, such as `block_pile`, picked different cells than Java for the same seed.

- [#4077](https://github.com/JSPrismarine/JSPrismarine/pull/4077) [`deae08a`](https://github.com/JSPrismarine/JSPrismarine/commit/deae08a317f073b98485922f73f606ac47f07528) Thanks [@filiphsps](https://github.com/filiphsps)! - Compare a block pile's spread threshold in `float`, as Java does, so a hay or pumpkin pile draws the same stream and lands the same blocks.

- [#3999](https://github.com/JSPrismarine/JSPrismarine/pull/3999) [`b195a6a`](https://github.com/JSPrismarine/JSPrismarine/commit/b195a6ad225881ee1f231276eeaea8c70ee82121) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency glob to v14.0.7

- [#4006](https://github.com/JSPrismarine/JSPrismarine/pull/4006) [`07bd99a`](https://github.com/JSPrismarine/JSPrismarine/commit/07bd99a858b4eeb5dfa12716ed86713f43c85122) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency glob to v15

- [#4069](https://github.com/JSPrismarine/JSPrismarine/pull/4069) [`bc4383c`](https://github.com/JSPrismarine/JSPrismarine/commit/bc4383c0c8ccf265fa6625f9a7c67182fdf600b2) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency vite to v8.4.1

- [#4077](https://github.com/JSPrismarine/JSPrismarine/pull/4077) [`e38880a`](https://github.com/JSPrismarine/JSPrismarine/commit/e38880aedc5c289e9d12abc321339925d703cfca) Thanks [@filiphsps](https://github.com/filiphsps)! - Place structures the way Java's generator does. Village streets and farms now match Java's for the same seed:
  - A village street drops onto the terrain as it was after carving, not onto the floor of a house or well another piece just built, and it may lay a path over a farm as Java's does.
  - A block a structure placed reads back as its Java state, so a later street sees a path rather than an unknown block.
  - Jigsaw feature elements run their placed feature, and a list element is one piece.
  - A chest or barrel draws its loot seed from the piece's random, which keeps the trees and piles after it in step.
  - A shipwreck draws its wood from its position.
  - Desert pyramids sink to the lowest ground under them, and jungle temples and swamp huts settle on the ground of the chunk they start in.
  - Nether fossils and ocean ruins turn about their own corner, and each igloo piece settles on its own column.
  - Desert pyramids and jungle temples are Java's pieces block for block, with the pyramid's cellar and its suspicious sand.
  - Ocean ruins draw their size, integrity and satellite ruins as Java's do, and hide suspicious sand and gravel.
  - A ruined portal places itself whole from the chunk holding its center, with Java's netherrack spread, drips, vines and leaves.
  - Stairs, fences, panes, walls and doors from a structure template settle against their neighbors, and a fence joins the back of a stair. A door half with no door beside it becomes air.
  - A template block placed in or beside still water takes the water in, as Java's `APPLY_WATERLOGGING` does, so a shipwreck's stairs and slabs are waterlogged. The trial chambers keep theirs dry.
  - A jigsaw list places every member from the same template position, stops at the first member that fails, gives its members its own projection, and takes its connectors from its first member.
  - A template placed without a known shape turns the blocks around it toward it first, so a fence beside a new wall joins it. An empty template places nothing and stops a list.
  - A pool element's own `override_liquid_settings` wins over its structure's, and a feature element may define its placed feature inline.
  - Disks, lakes and fallen trees mark the blocks resting on what they replace for the chunk's final settle, as Java's `markAboveForPostProcessing` does.
  
  `StructureBuildContext` takes a required `startRandom`, the stream the start chunk's decoration hands the structure, so code that builds a context has to supply one. `StructureTemplateStore.prepared` and `javaBlockOf` take an optional palette variant, and `StructureWriter` optional `seed`, `placeFeature`, `regionRandom`, `chunkBox`, `widened` and `isFaceSturdy` members. `StructureWriter.setBedrockBlock` takes an optional `waterlogged` flag, `StructureWriter.placeFeature` takes a feature written inline as well as an identifier, and `TemplatePiece.place` answers whether the template had anything to place. `StructureTemplateStore.template` takes an optional palette variant. `TemplatePieceOptions` takes optional `wholeFromCenterChunk` and `waterlogging`. `GenerationRegion` gains `holdsColumn`.
  
  `@jsprismarine/structures` exports `shuffled` and `worldPositionalRandom`, and a `./jigsaw` entry point exports `poolElementCorner`, `elementWaterlogs` and the `PlacedFeatureReference` and `LiquidSettings` types; `PoolElement.feature` may be an inline definition and `PoolElement.liquidSettings` is new. Its `block_age` processor turns the stairs it draws a facing for with the template, and `parseTemplatePool` gives a list's members the list's projection.
  
  `@jsprismarine/features`' `FeatureLoader.placedFeature` reads a placed feature named by identifier or written inline, and `markAboveForPostProcessing` is new.
- Updated dependencies [[`71b1aaf`](https://github.com/JSPrismarine/JSPrismarine/commit/71b1aaf14f4dc7536be254abc978ca0c987da809), [`9d4ea3b`](https://github.com/JSPrismarine/JSPrismarine/commit/9d4ea3b63cfdea2981bcb18d334ec1f92dccc5e4), [`b195a6a`](https://github.com/JSPrismarine/JSPrismarine/commit/b195a6ad225881ee1f231276eeaea8c70ee82121), [`07bd99a`](https://github.com/JSPrismarine/JSPrismarine/commit/07bd99a858b4eeb5dfa12716ed86713f43c85122), [`bc4383c`](https://github.com/JSPrismarine/JSPrismarine/commit/bc4383c0c8ccf265fa6625f9a7c67182fdf600b2), [`8b57cda`](https://github.com/JSPrismarine/JSPrismarine/commit/8b57cdae9d6948ce80fbcc512faa1c520e70e0c7), [`7a8ae5a`](https://github.com/JSPrismarine/JSPrismarine/commit/7a8ae5ab4869aeb957a561ab5b698c334c249bde), [`89ae12e`](https://github.com/JSPrismarine/JSPrismarine/commit/89ae12e4bc77970f3f6233731659db7bb1b94454)]:
  - @jsprismarine/worldgen@0.28.0
  - @jsprismarine/errors@0.28.0
  - @jsprismarine/math@0.28.0

## 0.27.0

### Patch Changes

- [#3743](https://github.com/JSPrismarine/JSPrismarine/pull/3743) [`ddbf63c`](https://github.com/JSPrismarine/JSPrismarine/commit/ddbf63cd7d5c971e4ef224f11c72f5227acc5816) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#3758](https://github.com/JSPrismarine/JSPrismarine/pull/3758) [`f71822e`](https://github.com/JSPrismarine/JSPrismarine/commit/f71822e9a631edf44c55b8fbe70dfc9a728e78cc) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies
- Updated dependencies [[`44c0251`](https://github.com/JSPrismarine/JSPrismarine/commit/44c02515fa4810e75de3185001a8490aa7766ebd), [`c836dac`](https://github.com/JSPrismarine/JSPrismarine/commit/c836dac76a41e697fb7c8d1594224cdaf5cdbece), [`edb1160`](https://github.com/JSPrismarine/JSPrismarine/commit/edb116075c62fa251747acaf9d6db80bf1b448c4), [`3a7e94b`](https://github.com/JSPrismarine/JSPrismarine/commit/3a7e94b89acda05d76e99409711ea15afd122c0f), [`88fc786`](https://github.com/JSPrismarine/JSPrismarine/commit/88fc78645d05b732a620dbfcc6ee2a106950c093), [`ddbf63c`](https://github.com/JSPrismarine/JSPrismarine/commit/ddbf63cd7d5c971e4ef224f11c72f5227acc5816), [`f71822e`](https://github.com/JSPrismarine/JSPrismarine/commit/f71822e9a631edf44c55b8fbe70dfc9a728e78cc), [`ffb86ad`](https://github.com/JSPrismarine/JSPrismarine/commit/ffb86ad9e67431eeb9f1568ea66758a5cbffd050), [`cf7fe3c`](https://github.com/JSPrismarine/JSPrismarine/commit/cf7fe3c485a52482dcdbda6da2f822749b256f36), [`7756f1c`](https://github.com/JSPrismarine/JSPrismarine/commit/7756f1c349bb40b381252a231d6fd4b6518ae997), [`ce0f038`](https://github.com/JSPrismarine/JSPrismarine/commit/ce0f038e31a3976859d62295b8f04786cdbb0eb3), [`6580502`](https://github.com/JSPrismarine/JSPrismarine/commit/6580502b8aa1bab3091d98d581fd3501d5049b36), [`832bd7b`](https://github.com/JSPrismarine/JSPrismarine/commit/832bd7b2e1237f1cc98622cdcb1c21a3a6d37503), [`68a0e1b`](https://github.com/JSPrismarine/JSPrismarine/commit/68a0e1b820981bab5d69830066d824ca937e1021), [`14aeb2c`](https://github.com/JSPrismarine/JSPrismarine/commit/14aeb2cf0b75913f02907de47112af392f517d53), [`c35144a`](https://github.com/JSPrismarine/JSPrismarine/commit/c35144acb33d5b1a6237c523595df8674e349a0f), [`edb0aca`](https://github.com/JSPrismarine/JSPrismarine/commit/edb0aca4ea9cf705456e84948490819691f2da5a), [`0cd4ddb`](https://github.com/JSPrismarine/JSPrismarine/commit/0cd4ddb62d4a05f212368dbca7f217a8bb3a7f08), [`37722e2`](https://github.com/JSPrismarine/JSPrismarine/commit/37722e2d12c913328b9dfa9776e70b6300868d5e), [`dfe4b85`](https://github.com/JSPrismarine/JSPrismarine/commit/dfe4b85f7b9c075988d0231f4fb48e572e332ce1)]:
  - @jsprismarine/errors@0.27.0
  - @jsprismarine/worldgen@0.27.0

## 0.26.0

### Patch Changes

- [#3709](https://github.com/JSPrismarine/JSPrismarine/pull/3709) [`ec53015`](https://github.com/JSPrismarine/JSPrismarine/commit/ec53015a6a6466cc10c65f7ce3df31238b49ac7b) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies
- Updated dependencies [[`ec53015`](https://github.com/JSPrismarine/JSPrismarine/commit/ec53015a6a6466cc10c65f7ce3df31238b49ac7b)]:
  - @jsprismarine/errors@0.26.0
  - @jsprismarine/worldgen@0.26.0

## 0.25.0

### Patch Changes

- [#3677](https://github.com/JSPrismarine/JSPrismarine/pull/3677) [`e6b93e5`](https://github.com/JSPrismarine/JSPrismarine/commit/e6b93e5b8b151ec2f59c58dbd461cd61ad926ca2) Thanks [@filiphsps](https://github.com/filiphsps)! - `@jsprismarine/features` reads Java 26.4's `crevasse` feature type, which cuts the ice caves' water-filled crevasses under `brittle_ice`.

- [#3677](https://github.com/JSPrismarine/JSPrismarine/pull/3677) [`9b11062`](https://github.com/JSPrismarine/JSPrismarine/commit/9b110623aaacb4ded0a07c91a5fdcfa412f5135f) Thanks [@filiphsps](https://github.com/filiphsps)! - `large_speleothem` and `large_dripstone` round their wind offset, cone height jitter and embedding test as Java's float arithmetic does, and place the base block's default state.

- [#3677](https://github.com/JSPrismarine/JSPrismarine/pull/3677) [`a2da448`](https://github.com/JSPrismarine/JSPrismarine/commit/a2da4482db218a07ae1c51371092fae5a340aabb) Thanks [@filiphsps](https://github.com/filiphsps)! - Carvers, ore veins, large speleothems and mega jungle trunks use Java 26.4's `Mth.sin` and `Mth.cos` when the target reads data pack format 128 or later. 26.4 rounds to the nearest table entry, mirrors negative angles and holds exact quarter turns. `parseCarver` and `FeatureLoader` take the target's format.
- Updated dependencies [[`dda9dbe`](https://github.com/JSPrismarine/JSPrismarine/commit/dda9dbe5ebfdcdc338e37bf24ae8fe561c9308bb), [`b7fdf4c`](https://github.com/JSPrismarine/JSPrismarine/commit/b7fdf4c9d2707ff639a90df488018ee9bb407570), [`2132959`](https://github.com/JSPrismarine/JSPrismarine/commit/2132959244601c90055b091a4273a008eadf0f3d), [`d4adb53`](https://github.com/JSPrismarine/JSPrismarine/commit/d4adb5381a368d2076a0648ce2522c12cf72ab48), [`27c272f`](https://github.com/JSPrismarine/JSPrismarine/commit/27c272f90af03738b7fd9778e2bddea955fe9cb6), [`d1e9714`](https://github.com/JSPrismarine/JSPrismarine/commit/d1e97142dcfdab12f895719eca9bcbee78346c9a), [`9c0815e`](https://github.com/JSPrismarine/JSPrismarine/commit/9c0815ead0b8f70dd89580a17db9ea4e87deb3cc), [`47aad59`](https://github.com/JSPrismarine/JSPrismarine/commit/47aad598440fd81e5177c60ffeb49972ce697960), [`fc513cf`](https://github.com/JSPrismarine/JSPrismarine/commit/fc513cf74a16caf6f9da30f3323b094c519d1043), [`253f214`](https://github.com/JSPrismarine/JSPrismarine/commit/253f214c096cad79e6f53cd8a88a828b262af315), [`c053dfc`](https://github.com/JSPrismarine/JSPrismarine/commit/c053dfcdd32006386469c31b8448cdfa33b9333f), [`2b53ead`](https://github.com/JSPrismarine/JSPrismarine/commit/2b53ead425d6986bc38cc39af895c95ab1dde5e3), [`239659a`](https://github.com/JSPrismarine/JSPrismarine/commit/239659a6927aa7f2b713ad994fe92fab0f2cece9), [`fea2fcd`](https://github.com/JSPrismarine/JSPrismarine/commit/fea2fcd1d4424bf4c766ba996e9eb0ceb742310a), [`f441ecd`](https://github.com/JSPrismarine/JSPrismarine/commit/f441ecd5e35fa647d4c13fa7313704e86744de08), [`055b1ca`](https://github.com/JSPrismarine/JSPrismarine/commit/055b1ca984f47515b42af6109ea88a7ec7b4d451), [`f76f4f2`](https://github.com/JSPrismarine/JSPrismarine/commit/f76f4f25eb0449327fcc06b46797588a0b6879ff), [`a2da448`](https://github.com/JSPrismarine/JSPrismarine/commit/a2da4482db218a07ae1c51371092fae5a340aabb), [`82c0037`](https://github.com/JSPrismarine/JSPrismarine/commit/82c00376c10419e5884d90229da3b1b52b6ce8aa), [`eb5049a`](https://github.com/JSPrismarine/JSPrismarine/commit/eb5049ad7d7fbb1ed4628cfe6f02a6445c24924a), [`c6fc056`](https://github.com/JSPrismarine/JSPrismarine/commit/c6fc056233588d453bcb33febae92189ecfc8b4b)]:
  - @jsprismarine/errors@0.25.0
  - @jsprismarine/worldgen@0.25.0

## 0.24.0

### Patch Changes

- [#3490](https://github.com/JSPrismarine/JSPrismarine/pull/3490) [`5531398`](https://github.com/JSPrismarine/JSPrismarine/commit/553139870ef0aa83c11b5c7f438ffbc54d7e21d3) Thanks [@filiphsps](https://github.com/filiphsps)! - Place ore veins without allocating per neighbor read. The air-exposure check read a candidate's six neighbors through six new positions; it now moves one position between them, as Java's `MutableBlockPos` does. The set of tested positions is a byte array over the same key, as Java's `BitSet` is, with a set kept for any key past the vein's bounding box. The blocks a vein places are the same.
- Updated dependencies [[`54ae4dd`](https://github.com/JSPrismarine/JSPrismarine/commit/54ae4dd998002a49935182a1c32a301a9c9a1c3a), [`1a87d6e`](https://github.com/JSPrismarine/JSPrismarine/commit/1a87d6e6bc6bb114236c9a80969299611ba1af9f), [`73d1ea5`](https://github.com/JSPrismarine/JSPrismarine/commit/73d1ea5b5bebc71db31306666cc8efc0b848a6c8), [`70c655c`](https://github.com/JSPrismarine/JSPrismarine/commit/70c655c4450ef922400774bc6e255580c2fe692f), [`1f3b347`](https://github.com/JSPrismarine/JSPrismarine/commit/1f3b347d94e934767993eb3506a412b01d334a0b), [`3c19f11`](https://github.com/JSPrismarine/JSPrismarine/commit/3c19f11b712b228563d7af7fc5f6df6995726fe3), [`71fc9ac`](https://github.com/JSPrismarine/JSPrismarine/commit/71fc9acfc27cdd41f3b0a121c27e89c27b11d8e9), [`f4eb592`](https://github.com/JSPrismarine/JSPrismarine/commit/f4eb5921862accbb5e07749c38bd1c63495587a0), [`a19ba96`](https://github.com/JSPrismarine/JSPrismarine/commit/a19ba968ae53bd5c34c9515227a9d08ff7c69e33), [`a64ab41`](https://github.com/JSPrismarine/JSPrismarine/commit/a64ab41bf639ffb0144117810600a4abf306a850), [`e4a23bb`](https://github.com/JSPrismarine/JSPrismarine/commit/e4a23bbf1cdf01b4dc2a3ee01dc80e5381994e08), [`f83a9c8`](https://github.com/JSPrismarine/JSPrismarine/commit/f83a9c899598425975b0a0fa3dfd7e4fd954bf67), [`05f03f7`](https://github.com/JSPrismarine/JSPrismarine/commit/05f03f78e186000a5e76cc34894a61a384ca5333), [`02d9cb6`](https://github.com/JSPrismarine/JSPrismarine/commit/02d9cb69d53cf22a406dd86e95f08b2bbc48eb5c), [`86b2aff`](https://github.com/JSPrismarine/JSPrismarine/commit/86b2aff84531609ad479b08192a466f15c67fded), [`a29ff83`](https://github.com/JSPrismarine/JSPrismarine/commit/a29ff83b2e5fb9d3cedabc980c4001c5baba4bb5), [`2272a78`](https://github.com/JSPrismarine/JSPrismarine/commit/2272a78ffd0754e8efff802bc7040cb17c7bdf7a), [`b30a127`](https://github.com/JSPrismarine/JSPrismarine/commit/b30a1272d2d0ebee7e6c73c69d6b2c87ba06e9fa), [`64126de`](https://github.com/JSPrismarine/JSPrismarine/commit/64126de681d7b3cfad3f415a3dfa3e5e50afa6ca), [`cce50d8`](https://github.com/JSPrismarine/JSPrismarine/commit/cce50d8d16917a3ad6843be08c35e15af5aab7c4), [`6669173`](https://github.com/JSPrismarine/JSPrismarine/commit/6669173427e73298401a4798e12dd97eb778c55c), [`17f0246`](https://github.com/JSPrismarine/JSPrismarine/commit/17f0246d0896162e873e860a944747f59d83ddb8), [`6d3deea`](https://github.com/JSPrismarine/JSPrismarine/commit/6d3deea533b6f94fff5a57a0a413b13f07f908de), [`7118401`](https://github.com/JSPrismarine/JSPrismarine/commit/711840109d7cf916e49708fc17a0851fb38116f0), [`a2f9b83`](https://github.com/JSPrismarine/JSPrismarine/commit/a2f9b83a6c40c47f4ab45355cd4fb10fe4ebd18b)]:
  - @jsprismarine/errors@0.24.0
  - @jsprismarine/worldgen@0.24.0

## 0.23.2

### Patch Changes

- Updated dependencies [[`5f48cd1`](https://github.com/JSPrismarine/JSPrismarine/commit/5f48cd10e4ca5b53ef19ebd214b70b1de18acca9)]:
  - @jsprismarine/errors@0.23.2
  - @jsprismarine/worldgen@0.23.2

## 0.23.1

### Patch Changes

- Updated dependencies [[`fd86ce8`](https://github.com/JSPrismarine/JSPrismarine/commit/fd86ce879e71bb55a64d0b7fd379a2016c8a3d9f), [`8876fae`](https://github.com/JSPrismarine/JSPrismarine/commit/8876faec0d0cbd4232446e5081338461e420450e), [`6afe243`](https://github.com/JSPrismarine/JSPrismarine/commit/6afe2434c34f74ce16494876b4722365b416388f)]:
  - @jsprismarine/errors@0.23.1
  - @jsprismarine/worldgen@0.23.1

## 0.23.0

### Minor Changes

- [#3241](https://github.com/JSPrismarine/JSPrismarine/pull/3241) [`b41035b`](https://github.com/JSPrismarine/JSPrismarine/commit/b41035be9b61570008b3405aa169418b19081915) Thanks [@filiphsps](https://github.com/filiphsps)! - Every error the packages throw is now defined in `@jsprismarine/errors`, with a stable code, a `docs` link to its entry in the new error reference at https://jsprismarine.dev/errors/, and the values its message was built from. Each error still extends the class it did, such as `TypeError` or `CorruptionError`, and keeps its message, with three exceptions: `getGametypeName` now names the game mode it refused, the NetherNet signaling server answers a bad join path with `Expected /v1/join/<networkId>`, since braces mark a value in a catalog message, and `SnbtSyntaxError` no longer carries an `offset`.
  
  The error classes a package used to export now come from its catalog in `@jsprismarine/errors`. Import `CorruptionError`, `DatabaseLockedError` and `UnsupportedVersionError` from `@jsprismarine/errors/leveldb`, `LoginRefused` from `@jsprismarine/errors/auth`, `ZipError`, `FilterParseError`, `JsonParseError` and `BrarchiveError` from `@jsprismarine/errors/packs`, and so on for `KernelError`, `ContentError`, `BlockError`, `StructureFormatError`, `SelectorSyntaxError`, `MolangSyntaxError`, `NumberProviderError`, `NativeLibraryError`, `NetherNetUnavailableError`, `UdpPortsError`, `JoinRefusedError`, `UsageError` and `ChunkReadOutOfWindowError`. `LoginRefused` keeps its `detail`, now read from its cause. `@jsprismarine/errors` drops its `Error` class, the `ErrorKind` enum and its six error classes; `getGametypeName` and `getGametypeId` throw `MinecraftErrors.GametypeInvalid`, and `PermissionManager.setOp` throws `PrismarineServerErrors.PlayerNotFound`. `NBTStreamReader.readLength` and `expectInput` take the error class to throw instead of a message, and `fail` in `@jsprismarine/features` takes the error to throw.

- [#3270](https://github.com/JSPrismarine/JSPrismarine/pull/3270) [`5d2fb0e`](https://github.com/JSPrismarine/JSPrismarine/commit/5d2fb0eb3730e59260a09e60c130e57e5fdb099c) Thanks [@filiphsps](https://github.com/filiphsps)! - Replace the `"./*"` pattern in each export map with an entry for each module another package or the docs import, as ADR 0010 asks. A deep import of any other module no longer resolves. Import it from the package root, or ask for the module to be exported.

### Patch Changes

- [#3288](https://github.com/JSPrismarine/JSPrismarine/pull/3288) [`1a1f7f2`](https://github.com/JSPrismarine/JSPrismarine/commit/1a1f7f2d9272a3b73dc61fe0d3d79feade306650) Thanks [@filiphsps](https://github.com/filiphsps)! - `@jsprismarine/features` reads two Java 26.4 types: the `large_speleothem` feature, which builds `large_dripstone`'s cones out of the `base_block` it names, and the `below_heightmap` block predicate. 26.4's `crevasse` feature type is not read yet.

- [#3288](https://github.com/JSPrismarine/JSPrismarine/pull/3288) [`9b75d40`](https://github.com/JSPrismarine/JSPrismarine/commit/9b75d4022d8e73fa450dd179e5ef686279e846b1) Thanks [@filiphsps](https://github.com/filiphsps)! - Add the `unhandledJavaTypes` module, the reviewed lists of Java registry types the package has no reader for. A test checks them against the pinned Java registry report.
- Updated dependencies [[`60edd7a`](https://github.com/JSPrismarine/JSPrismarine/commit/60edd7a1234650367fe5c2406ee402641be33ed9), [`bf419b8`](https://github.com/JSPrismarine/JSPrismarine/commit/bf419b82bfea52c095ca09b02c1c4ac955ac1d0a), [`c8e1685`](https://github.com/JSPrismarine/JSPrismarine/commit/c8e1685ae8316255d39674af9d00ac8d778f674d), [`bd06d38`](https://github.com/JSPrismarine/JSPrismarine/commit/bd06d385bf9cfa9de40703ef4a7ca218253a3f23), [`b41035b`](https://github.com/JSPrismarine/JSPrismarine/commit/b41035be9b61570008b3405aa169418b19081915), [`b41035b`](https://github.com/JSPrismarine/JSPrismarine/commit/b41035be9b61570008b3405aa169418b19081915), [`4bda824`](https://github.com/JSPrismarine/JSPrismarine/commit/4bda8241a8631da2d205133c85fd361871d6cf61), [`7e2e6f3`](https://github.com/JSPrismarine/JSPrismarine/commit/7e2e6f3cff1f20a11a3f59aac94c68a33fa71a35), [`3e71a8d`](https://github.com/JSPrismarine/JSPrismarine/commit/3e71a8dd75bd0a97e0f8587666f60f160844ff0b), [`586269e`](https://github.com/JSPrismarine/JSPrismarine/commit/586269e324cddfe57caf4206f387895cda6d479f), [`5d2fb0e`](https://github.com/JSPrismarine/JSPrismarine/commit/5d2fb0eb3730e59260a09e60c130e57e5fdb099c), [`936970c`](https://github.com/JSPrismarine/JSPrismarine/commit/936970c04f98b392e4b753f3c89224da3d03cb49), [`57caf26`](https://github.com/JSPrismarine/JSPrismarine/commit/57caf2632f92e5da55ce6eedc4eb0be3d66190d4), [`4b590cf`](https://github.com/JSPrismarine/JSPrismarine/commit/4b590cf6c529d17d8df20d8eab9b2157dc213a19), [`349a814`](https://github.com/JSPrismarine/JSPrismarine/commit/349a81448bfc8be2f901efe14527b8c9334f11eb), [`56200a6`](https://github.com/JSPrismarine/JSPrismarine/commit/56200a61535d916f0c41a11d077752b194e4c08b), [`f8843ce`](https://github.com/JSPrismarine/JSPrismarine/commit/f8843ce726b96032631a15efbc2dea76e743b68a), [`c500335`](https://github.com/JSPrismarine/JSPrismarine/commit/c5003358e3a7199593c6ddcdbe4bdf63f8c29fac), [`e090dd7`](https://github.com/JSPrismarine/JSPrismarine/commit/e090dd75379edbfc415d84925e48af29aaa4864e), [`6e758f9`](https://github.com/JSPrismarine/JSPrismarine/commit/6e758f9de80c357c12d992bf473f1bdac86fb274), [`93a1b61`](https://github.com/JSPrismarine/JSPrismarine/commit/93a1b610493f401c4ac62881f70b3dee8c882f33), [`e1c982e`](https://github.com/JSPrismarine/JSPrismarine/commit/e1c982eeed0dfd682b5680c45c69159e21fd9ec0), [`9579362`](https://github.com/JSPrismarine/JSPrismarine/commit/9579362b4070e246d6300d2f4e2dca2ab4715124), [`f18ef7c`](https://github.com/JSPrismarine/JSPrismarine/commit/f18ef7c595f58a267b5371baab96390d0282616d), [`cf88d2f`](https://github.com/JSPrismarine/JSPrismarine/commit/cf88d2f8c2184bd4e116db888d4528fa27f5338d), [`d6c69e4`](https://github.com/JSPrismarine/JSPrismarine/commit/d6c69e43051eb091f0b4a17c0f33799f5944caf3), [`0792e2a`](https://github.com/JSPrismarine/JSPrismarine/commit/0792e2a7e6e5e98729b80df412262fd549ea3cb9), [`9878bb1`](https://github.com/JSPrismarine/JSPrismarine/commit/9878bb1b6fa05000787138b077db166e2f17f47e), [`1c3be54`](https://github.com/JSPrismarine/JSPrismarine/commit/1c3be5465a2865072ac0f16b4848ee0cd9b6b13a), [`db04d85`](https://github.com/JSPrismarine/JSPrismarine/commit/db04d8520c1d43b88196c14229f36f5c8e71f3c1), [`823a321`](https://github.com/JSPrismarine/JSPrismarine/commit/823a32166248e10f8be45f45e9cf9f8ef17861de), [`8e72453`](https://github.com/JSPrismarine/JSPrismarine/commit/8e7245335a09057151d7e1af70398fa32d1a93c5), [`2682079`](https://github.com/JSPrismarine/JSPrismarine/commit/26820792b905fd8b0da34e3058c9e64ae4c14be4)]:
  - @jsprismarine/errors@0.23.0
  - @jsprismarine/worldgen@0.23.0

## 0.22.0

### Patch Changes

- [#3084](https://github.com/JSPrismarine/JSPrismarine/pull/3084) [`c705cbd`](https://github.com/JSPrismarine/JSPrismarine/commit/c705cbd1671f7298795c5b7543f89631cbe67003) Thanks [@filiphsps](https://github.com/filiphsps)! - Add an optional `FeatureWorld.scheduleFluidTick`, Java's `WorldGenLevel.scheduleTick` for a fluid. A spring asks for a tick at the fluid it opens, and a geode asks for one at each fluid beside its crack, as their Java features do, so a world that schedules the tick starts the stream instead of leaving the fluid standing.

- [#3084](https://github.com/JSPrismarine/JSPrismarine/pull/3084) [`4e53fa1`](https://github.com/JSPrismarine/JSPrismarine/commit/4e53fa191a5c5977ebbc340ada37af1c821ef6bf) Thanks [@filiphsps](https://github.com/filiphsps)! - Mark the positions Java 26.3 marks for post-processing when world generation places soul sand, a magma block or a small mushroom, and every face a multiface growth places. Soul sand and a magma block mark the block above them, so the water standing there gets its tick when the chunk loads. `FeatureWorld.setBlock` takes an optional `{ postProcess: false }`, which the ore feature passes because Java writes ore past the region, and `FeatureWorld.markForPostProcessing` is a new optional hook.
- Updated dependencies [[`729cc48`](https://github.com/JSPrismarine/JSPrismarine/commit/729cc4858e11042f4c80a99615996a5b02417c04), [`246333d`](https://github.com/JSPrismarine/JSPrismarine/commit/246333d2e667c3ba8c2b0e7e414d7963b8a32508), [`0076fcd`](https://github.com/JSPrismarine/JSPrismarine/commit/0076fcd84bfc65a9ff2d75f993528fa9236f1779), [`7282f36`](https://github.com/JSPrismarine/JSPrismarine/commit/7282f36c8b1342316f54e6985655e570ba991e9a)]:
  - @jsprismarine/worldgen@0.22.0

## 0.21.0

### Patch Changes

- [#2948](https://github.com/JSPrismarine/JSPrismarine/pull/2948) [`ce4370c`](https://github.com/JSPrismarine/JSPrismarine/commit/ce4370ce748cd2a122d75d0c674e2e8660d33175) Thanks [@filiphsps](https://github.com/filiphsps)! - Fix the published type declarations for TypeScript consumers that resolve with `NodeNext` or `Node16`. Each relative import in the declaration files now names its `.js` module, so the package root exports its members instead of resolving to nothing.

- [#2973](https://github.com/JSPrismarine/JSPrismarine/pull/2973) [`5ca8ea8`](https://github.com/JSPrismarine/JSPrismarine/commit/5ca8ea810ac561c9c35ff1648cdf49ffa922379e) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency vite to v8.3.8

- [#2986](https://github.com/JSPrismarine/JSPrismarine/pull/2986) [`d82f8b2`](https://github.com/JSPrismarine/JSPrismarine/commit/d82f8b218de94e51ae474d78a44960c93dd33964) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency glob to v14.0.5

- [#3022](https://github.com/JSPrismarine/JSPrismarine/pull/3022) [`e069aee`](https://github.com/JSPrismarine/JSPrismarine/commit/e069aeec377e288603352901756e024f8bf7610c) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency glob to v14.0.6
- Updated dependencies [[`ce4370c`](https://github.com/JSPrismarine/JSPrismarine/commit/ce4370ce748cd2a122d75d0c674e2e8660d33175), [`5ca8ea8`](https://github.com/JSPrismarine/JSPrismarine/commit/5ca8ea810ac561c9c35ff1648cdf49ffa922379e), [`d82f8b2`](https://github.com/JSPrismarine/JSPrismarine/commit/d82f8b218de94e51ae474d78a44960c93dd33964), [`e069aee`](https://github.com/JSPrismarine/JSPrismarine/commit/e069aeec377e288603352901756e024f8bf7610c)]:
  - @jsprismarine/worldgen@0.21.0

## 0.20.0

### Patch Changes

- Updated dependencies []:
  - @jsprismarine/worldgen@0.20.0

## 0.19.2

### Patch Changes

- Updated dependencies []:
  - @jsprismarine/worldgen@0.19.2

## 0.19.1

### Patch Changes

- Updated dependencies []:
  - @jsprismarine/worldgen@0.19.1

## 0.19.0

### Patch Changes

- [`e785c39`](https://github.com/JSPrismarine/JSPrismarine/commit/e785c393143af8f1812350c7de218f809d6e5c8e) Thanks [@filiphsps](https://github.com/filiphsps)! - Point the Discord link in each package README at the project's current invite.
- Updated dependencies [[`e785c39`](https://github.com/JSPrismarine/JSPrismarine/commit/e785c393143af8f1812350c7de218f809d6e5c8e)]:
  - @jsprismarine/worldgen@0.19.0

## 0.18.0

### Patch Changes

- [#2890](https://github.com/JSPrismarine/JSPrismarine/pull/2890) [`2ed840e`](https://github.com/JSPrismarine/JSPrismarine/commit/2ed840e8fd0ec1651fbba1bdfb3e2ab728c8bfe1) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency glob to v13.0.7

- [#2893](https://github.com/JSPrismarine/JSPrismarine/pull/2893) [`2d468b0`](https://github.com/JSPrismarine/JSPrismarine/commit/2d468b068fa56b158a7fe43168368dbef0c49015) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency vite to v8.3.6

- [#2902](https://github.com/JSPrismarine/JSPrismarine/pull/2902) [`0a03bb6`](https://github.com/JSPrismarine/JSPrismarine/commit/0a03bb69b0c8b11d9432f8f306111b66d7ff3596) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency glob to v14

- [`cd2a60d`](https://github.com/JSPrismarine/JSPrismarine/commit/cd2a60d428ee7f983601dc0fdf2638bdec7e4fe5) Thanks [@filiphsps](https://github.com/filiphsps)! - Name the built files `index.js` and so on instead of `index.es.js`. Every `exports`, `main`, `module` and `bin` path in the packages points at the new names, so a consumer that imports through a package name needs no change; one that reaches into `dist/` by file name has to drop the `.es`.
- Updated dependencies [[`2ed840e`](https://github.com/JSPrismarine/JSPrismarine/commit/2ed840e8fd0ec1651fbba1bdfb3e2ab728c8bfe1), [`2d468b0`](https://github.com/JSPrismarine/JSPrismarine/commit/2d468b068fa56b158a7fe43168368dbef0c49015), [`0a03bb6`](https://github.com/JSPrismarine/JSPrismarine/commit/0a03bb69b0c8b11d9432f8f306111b66d7ff3596), [`cd2a60d`](https://github.com/JSPrismarine/JSPrismarine/commit/cd2a60d428ee7f983601dc0fdf2638bdec7e4fe5), [`13dd1a1`](https://github.com/JSPrismarine/JSPrismarine/commit/13dd1a15e5e2c7db2ee5072db28a0b327a8a5e26), [`8d90227`](https://github.com/JSPrismarine/JSPrismarine/commit/8d90227f749c3b016bf066b770adc6ce15814c6d)]:
  - @jsprismarine/worldgen@0.18.0

## 0.17.0

### Minor Changes

- [#2661](https://github.com/JSPrismarine/JSPrismarine/pull/2661) [`9061024`](https://github.com/JSPrismarine/JSPrismarine/commit/9061024a45c9e8b00be4963b61406d7474f2f82d) Thanks [@filiphsps](https://github.com/filiphsps)! - Remove CommonJS package outputs

### Patch Changes

- [#2795](https://github.com/JSPrismarine/JSPrismarine/pull/2795) [`d049765`](https://github.com/JSPrismarine/JSPrismarine/commit/d04976541aee27f8e3fc198e703173e56740b515) Thanks [@filiphsps](https://github.com/filiphsps)! - Add serializable random states and a versioned replay initial-state manifest.

- [#2795](https://github.com/JSPrismarine/JSPrismarine/pull/2795) [`e5c9812`](https://github.com/JSPrismarine/JSPrismarine/commit/e5c98121aac113c02f7684752b26e228a86c57b8) Thanks [@filiphsps](https://github.com/filiphsps)! - Replace hot random BigInt math with exact number-lane operations.
- Updated dependencies [[`9bbe11b`](https://github.com/JSPrismarine/JSPrismarine/commit/9bbe11b9563745852c71506dc22c911fde0114fa), [`f1a2771`](https://github.com/JSPrismarine/JSPrismarine/commit/f1a2771104f57bbe927d330b4b162bc3673edc9d), [`ab7daa1`](https://github.com/JSPrismarine/JSPrismarine/commit/ab7daa106d8c35b07cf64e5c8166f361644b8360), [`52e899b`](https://github.com/JSPrismarine/JSPrismarine/commit/52e899b729f1b77452d638107628764771303093), [`318a038`](https://github.com/JSPrismarine/JSPrismarine/commit/318a0386c1322b77799192cd90d1c1c44a13b5b4), [`8bdc3d4`](https://github.com/JSPrismarine/JSPrismarine/commit/8bdc3d447250cfa6589155c5a7ebfdd6a9d3ab6e), [`4196b67`](https://github.com/JSPrismarine/JSPrismarine/commit/4196b676e0d0b35e1c81e85e48fa74176dbba17b), [`0a8ae9a`](https://github.com/JSPrismarine/JSPrismarine/commit/0a8ae9a0c378e3b5e59366d52cb52a898d647d9a), [`9406146`](https://github.com/JSPrismarine/JSPrismarine/commit/94061468716fef624e21ca3b76fb18938a979f7c), [`b1ebfe6`](https://github.com/JSPrismarine/JSPrismarine/commit/b1ebfe6071afaeaf5b6795ec215a75b92753b1fb), [`98dea94`](https://github.com/JSPrismarine/JSPrismarine/commit/98dea94c94ce084f2cbce6170d826a808a63384a), [`9061024`](https://github.com/JSPrismarine/JSPrismarine/commit/9061024a45c9e8b00be4963b61406d7474f2f82d), [`99a59f0`](https://github.com/JSPrismarine/JSPrismarine/commit/99a59f0604675678339b39b764a56267413b9687), [`05d61f9`](https://github.com/JSPrismarine/JSPrismarine/commit/05d61f9c6cb7000d1b81908ca94dc1af7bd8fec8), [`3000120`](https://github.com/JSPrismarine/JSPrismarine/commit/3000120a653848f2fc8596d7cdccb55d8f21f064), [`d049765`](https://github.com/JSPrismarine/JSPrismarine/commit/d04976541aee27f8e3fc198e703173e56740b515), [`e5c9812`](https://github.com/JSPrismarine/JSPrismarine/commit/e5c98121aac113c02f7684752b26e228a86c57b8), [`ffa08fb`](https://github.com/JSPrismarine/JSPrismarine/commit/ffa08fb0ebcaff9b5edbc68fcbc4cb2632fc8f18), [`c6b0b49`](https://github.com/JSPrismarine/JSPrismarine/commit/c6b0b49e4b59e03b9b7dd0366f280ff7832c77b2)]:
  - @jsprismarine/worldgen@0.17.0

## 0.16.0

### Minor Changes

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`2bc83d4`](https://github.com/JSPrismarine/JSPrismarine/commit/2bc83d4e6b2cca1e29a091753300862fa84006ab) Thanks [@filiphsps](https://github.com/filiphsps)! - Give a template a feature placed its block entities, and keep the processors a feature writes
  inline, so a desert well's suspicious sand holds the loot a brush turns up. Two misses on the
  same path. `placeJavaTemplate` wrote the template's blocks and never asked for the block entities
  saved on them, so every compound a feature-placed template carried was dropped. The feature
  parser kept a `processors` field only when it was a string, so a feature writing its rules where
  it stands had them thrown away. Java's processor list codec takes an identifier, a bare list or
  an object holding one, and `TemplateRequest.processors` now carries whichever arrived.
  
  The desert well is where both land. In a generated world at seed 1234, its four nearest wells, in
  chunks -691,-239, -687,-18, -649,-130 and -647,-38, each placed two suspicious sand and no block
  entity at all. Each now places the same two sand, carrying
  `loot_tables/archaeology/desert_well.json`.
  
  Java 26.3 places a template nine times across its 240 feature documents: two `minecraft:fossil`
  features that name their processor lists by identifier, and seven `minecraft:template` features
  nested inside the desert well and the sulfur spring, which is why neither shows up as a feature
  document of that type. Two of the seven carry processors, both written inline, and both are the
  desert well's archaeology rule. That rule and the three trail ruins processor lists are the only
  four `append_loot` in the game data.
  
  `append_loot` adds the loot table to the compound it is handed, and the template source keeps
  each decoded template for the life of the world, so a chain run over a template's own compounds
  would bake one placement's table into every later placement of it. The placement copies the
  compounds it hands to the chain, and indexes each copy under the Java block the original sat in,
  which is where a banner keeps its color.
  
  The desert pyramid still leaves its corridor suspicious sand out, for a different reason than the
  one recorded beside it. The seam carries a brushable block entity and `archaeology/desert_pyramid`
  is in the loot data. The positions are what is missing: they live in Java's `DesertPyramidPiece`
  rather than in data, and the pyramid's interior here is a reconstruction.

- [#2656](https://github.com/JSPrismarine/JSPrismarine/pull/2656) [`a8b30b9`](https://github.com/JSPrismarine/JSPrismarine/commit/a8b30b91030d5b8f9b4ab1c5f3f89acf9978424f) Thanks [@filiphsps](https://github.com/filiphsps)! - Derive the End's ten spike pillars from the world seed when the `end_spike` configuration lists none, as vanilla's `"spikes": []` asks. `FeatureWorld.spawnEntity` now takes an options object carrying the yaw and the crystal's beam target, base plate and invulnerability instead of a bare yaw, which is a breaking signature change for worlds that implement it; the generator's region adapter records the yaw as before.

### Patch Changes

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`9f5dcbe`](https://github.com/JSPrismarine/JSPrismarine/commit/9f5dcbeff3a03f2061efb3d6179def3ef176c62b) Thanks [@filiphsps](https://github.com/filiphsps)! - Decorate a chunk with the features that belong in it.
  
  `DataDrivenGenerator` ran every placed feature of every overworld biome in every chunk and let
  nothing filter them, which is why trees grew on ice spikes and a single chunk could hold seven
  species of log. Four fixes, each measured against Java Edition's 26.3 server jar:
  
  - The `minecraft:biome` placement modifier now gets the `featureBelongsToBiome` callback it has
    always asked for, so a position is rejected unless the biome there lists the feature being
    placed. This is Java's `BiomeFilter`.
  - A step's candidate features are the union of what the biomes of the surrounding 3 by 3 chunks
    list, not of every biome in the dimension. Java reads the same nine chunks' biome palettes in
    `ChunkGenerator.applyBiomeDecoration`.
  - Feature indices no longer start at the step's structure count. In the jar the structure counter
    and `globalIndexOfFeature` both restart at zero within a step and are allowed to overlap, so the
    offset was shifting every feature seed away from vanilla.
  - `sortFeaturesPerStep`, new in `@jsprismarine/features`, replaces the first-seen feature order
    with Java's `FeatureSorter`: a depth-first topological sort over every biome's ordering, giving
    one list per step that every biome agrees with. That index is the other half of the feature seed.
  
  Measured over four chunks each deep inside plains, desert, taiga and ice spikes at seed 1234:
  feature invocations per chunk fell from 171 everywhere to between 48 and 59, and decoration block
  writes from 8256 to 9610 per chunk down to 3461 to 5120. The ice spikes chunk went from 38 logs
  and 268 leaves to none, and the desert chunk from 274 logs and 1538 leaves to none. The taiga
  chunk keeps its spruce.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`485ac0b`](https://github.com/JSPrismarine/JSPrismarine/commit/485ac0b0b901a9495c733dc668ff53b4061e03c0) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `@jsprismarine/features`, Java Edition's decoration pass. It implements all 58 feature types
  Java 26.3 registers, the ten block state providers, the eight int, four float and six height
  providers, the sixteen block predicates, the ten rule tests, the ten trunk placers, twelve foliage
  placers, eleven tree decorators, one root placer and two feature sizes, and all eighteen placement
  modifiers. The placement pipeline reproduces Java's depth-first traversal, which decides the order
  of the random draws, and `decorateChunk` derives the per-chunk population seed and reseeds before
  each feature from its index and decoration step, so the same seed and chunk place the same blocks
  and a feature that draws extra numbers does not move the next one. Features write Java block
  states through one `FeatureWorld` interface, with a separate `BlockOracle` for the facts that do
  not depend on position and a `translatingWorld` adapter where a server attaches
  `@jsprismarine/mapping`; `TestFeatureWorld` is a typed in-memory double with computed heightmaps.
  The seeding, every provider and the shared biome-info noise are compared exactly against values
  dumped from the pinned 26.3 server jar, and a gated corpus test reads all 240 configured and 273
  placed features with zero errors, reporting 47 feature types used at the top level and 15
  placement modifiers. 26.3 removed `random_patch` in favor of `projected_random_patchy_square` and
  renamed the dripstone features to `speleothem` and `speleothem_cluster`, so a loader written
  against 1.21 data does not read this corpus.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`e648da4`](https://github.com/JSPrismarine/JSPrismarine/commit/e648da4bbd2bfa55fe80d603e7c8e9f0fea39dfc) Thanks [@filiphsps](https://github.com/filiphsps)! - Carry a structure template's saved block entity into the generated chunk, so the contents
  translation reaches a world. The translation covers 149 of the 1124 block entities Java 26.3's
  templates declare and nothing called it: the generation path read the type, the loot table and the
  spawner's mob off the saved compound and dropped the rest, so a generated decorated pot had no
  sherds and a generated vault had no key.
  
  `BlockEntityRequest` gains `saved` and `javaBlock`. `saved` is typed `unknown` because
  `@jsprismarine/features` models no NBT and depends on no library that does, and the server narrows
  it before reading it. `javaBlock` is the Java block the block entity sat in, which is the one thing
  the saved compound does not carry: Java keeps a banner's color in the block, Bedrock keeps it in
  the block entity and has a single banner block where Java has sixteen, so the color is
  unrecoverable once the translation drops the Java palette.
  
  The template store indexes the Java block of each saved compound as it reads a template, keyed on
  the compound itself. That works because the compounds travel by reference: `translateJavaTemplate`,
  `transformTemplate` and `applyProcessors` each carry `nbt` through untouched, and the one processor
  that writes to a block entity, a rule's `append_loot` modifier, adds to the compound it was handed
  rather than replacing it.
  
  In a generated world at seed 1234, across the 25 chunks around the trial chamber at chunk 3,-14,
  all 16 decorated pots carry their four sherds, all 13 vaults carry their reward table and their
  key, and the one dispenser carries its water bucket. The 13 trial spawners there still carry
  nothing. That is the listed loss: every trial spawner in the templates writes its configuration as
  a reference into Java's own registry, and nothing is wired to resolve one.
  
  A vault no longer gets a top-level `LootTable`. Reading one level down into `config` for it was how
  its reward reached a chunk before the contents translation existed. Bedrock's vault reads
  `config.loot_table`, which the translation now writes, and a vault is not a container, so
  `fillContainerLoot` never rolled the top-level copy either.
  
  One worldgen corpus digest moves, the block entities of `1234/3,-14/full`, which holds the single
  vault the 22 corpus chunks record. Blocks, biomes, heightmaps, counts, structures and entity spawns
  are unchanged, and so is the ocean ruin chest in `1234/-12,0/full`, which a data marker places with
  no saved compound behind it.
- Updated dependencies [[`b79c330`](https://github.com/JSPrismarine/JSPrismarine/commit/b79c33066896e4639b4c5a06b6739add55a3d361), [`3561178`](https://github.com/JSPrismarine/JSPrismarine/commit/3561178664c8a57459f841687f80e6c4be9c2661), [`5794f0b`](https://github.com/JSPrismarine/JSPrismarine/commit/5794f0bccdc0cc2123b46b71af342ece984e774a), [`ef7ed80`](https://github.com/JSPrismarine/JSPrismarine/commit/ef7ed800b96bf9fa0807cf745af1289b627c5770), [`62e14d2`](https://github.com/JSPrismarine/JSPrismarine/commit/62e14d2bf3c19d77897733a422885cdffdf13334), [`86444b4`](https://github.com/JSPrismarine/JSPrismarine/commit/86444b41bb7281acbd0e556ad9421fe913321af0), [`f060520`](https://github.com/JSPrismarine/JSPrismarine/commit/f060520321901b222197f2c65e75d5771c47cdfe), [`0f9d3c1`](https://github.com/JSPrismarine/JSPrismarine/commit/0f9d3c18e72967d0f4d1ba40221a1076bf24ac42), [`258e9d9`](https://github.com/JSPrismarine/JSPrismarine/commit/258e9d915c9d067a86f576ae64f07b992b7c4485), [`4cf5c25`](https://github.com/JSPrismarine/JSPrismarine/commit/4cf5c25c105f4d7dbea3d1d877d67cce48006234), [`7efae53`](https://github.com/JSPrismarine/JSPrismarine/commit/7efae5385415852da187f6b3ec1c010592b00d98), [`bd6780f`](https://github.com/JSPrismarine/JSPrismarine/commit/bd6780f89c73c69635adb9785a997f3103145fb1), [`2515674`](https://github.com/JSPrismarine/JSPrismarine/commit/2515674ce840cad4dd80739d4042228c5e6172c4), [`bd65536`](https://github.com/JSPrismarine/JSPrismarine/commit/bd65536e966bab81bbf9af147a0bf5440890cdae), [`c29803c`](https://github.com/JSPrismarine/JSPrismarine/commit/c29803c5f9f502263fa51fe8c29d41a846048019)]:
  - @jsprismarine/worldgen@0.16.0
