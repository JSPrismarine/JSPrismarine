# @jsprismarine/block-behaviors

## 0.30.4

### Patch Changes

- [#4460](https://github.com/JSPrismarine/JSPrismarine/pull/4460) [`b7887c8`](https://github.com/JSPrismarine/JSPrismarine/commit/b7887c8d956390c7ef095a639e7771b6ba1add6b) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4475](https://github.com/JSPrismarine/JSPrismarine/pull/4475) [`4c1a46f`](https://github.com/JSPrismarine/JSPrismarine/commit/4c1a46f172b1f8123394fa91b5250f1e0abf4271) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4481](https://github.com/JSPrismarine/JSPrismarine/pull/4481) [`c788037`](https://github.com/JSPrismarine/JSPrismarine/commit/c788037fa3ced644eae4db4c60bc4307115839ac) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies
- Updated dependencies [[`aa57cdb`](https://github.com/JSPrismarine/JSPrismarine/commit/aa57cdb0733302a6c335189c800571492bd7fbb6), [`8e280ae`](https://github.com/JSPrismarine/JSPrismarine/commit/8e280aebf9d738d49deb422ef98f29cd4ea2f999), [`5b7817a`](https://github.com/JSPrismarine/JSPrismarine/commit/5b7817af99bbcdc24e86d51f3437db77f0547089), [`5626177`](https://github.com/JSPrismarine/JSPrismarine/commit/5626177fb86ce41f0f3c62b249e7a96bbe253971), [`b7887c8`](https://github.com/JSPrismarine/JSPrismarine/commit/b7887c8d956390c7ef095a639e7771b6ba1add6b), [`4c1a46f`](https://github.com/JSPrismarine/JSPrismarine/commit/4c1a46f172b1f8123394fa91b5250f1e0abf4271), [`c788037`](https://github.com/JSPrismarine/JSPrismarine/commit/c788037fa3ced644eae4db4c60bc4307115839ac), [`12dfb50`](https://github.com/JSPrismarine/JSPrismarine/commit/12dfb5060d33e04007e012d710c59c728dbcf44f), [`d40e84a`](https://github.com/JSPrismarine/JSPrismarine/commit/d40e84a01f90d4ef5d83c092e6e9d365c66dc578)]:
  - @jsprismarine/errors@0.30.4
  - @jsprismarine/blocks@0.30.4
  - @jsprismarine/content@0.30.4
  - @jsprismarine/items@0.30.4
  - @jsprismarine/mapping@0.30.4
  - @jsprismarine/math@0.30.4
  - @jsprismarine/packs@0.30.4

## 0.30.3

### Patch Changes

- [#4439](https://github.com/JSPrismarine/JSPrismarine/pull/4439) [`fcb3f9b`](https://github.com/JSPrismarine/JSPrismarine/commit/fcb3f9b83807c234db896ae21eb8e1f28c64c5c6) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4444](https://github.com/JSPrismarine/JSPrismarine/pull/4444) [`3551fdb`](https://github.com/JSPrismarine/JSPrismarine/commit/3551fdb1c4ca2723fc2579c9e6e6dbb2335c603f) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies
- Updated dependencies [[`0aa5698`](https://github.com/JSPrismarine/JSPrismarine/commit/0aa5698a02e5a7658d886e301cf847003198bade), [`fcb3f9b`](https://github.com/JSPrismarine/JSPrismarine/commit/fcb3f9b83807c234db896ae21eb8e1f28c64c5c6), [`3551fdb`](https://github.com/JSPrismarine/JSPrismarine/commit/3551fdb1c4ca2723fc2579c9e6e6dbb2335c603f), [`e3d7583`](https://github.com/JSPrismarine/JSPrismarine/commit/e3d7583addcf7721f2899446f0c75fdad71a9f47)]:
  - @jsprismarine/errors@0.30.3
  - @jsprismarine/blocks@0.30.3
  - @jsprismarine/content@0.30.3
  - @jsprismarine/items@0.30.3
  - @jsprismarine/mapping@0.30.3
  - @jsprismarine/math@0.30.3
  - @jsprismarine/packs@0.30.3

## 0.30.2

### Patch Changes

- [#4430](https://github.com/JSPrismarine/JSPrismarine/pull/4430) [`8750f75`](https://github.com/JSPrismarine/JSPrismarine/commit/8750f75cd9a1849f74173f24b475c9f8484659e7) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4426](https://github.com/JSPrismarine/JSPrismarine/pull/4426) [`5e9955d`](https://github.com/JSPrismarine/JSPrismarine/commit/5e9955d74c4aaf99344e92f62c6aff0a62c44800) Thanks [@enricoangelon](https://github.com/enricoangelon)! - A fluid tick reads the cells around it with a lookup per cell. The fluid rules ask a cell's block the same six questions, which its state alone answers, so the server works them out once per block state through the new optional `WorldActions.fluidCells`. The slope search keeps what it learned in arrays instead of building maps for each fluid tick, and stops following a path that can no longer beat the best side. Which sides a fluid flows to, and what it writes, is unchanged.

- [#4426](https://github.com/JSPrismarine/JSPrismarine/pull/4426) [`b0b8f3d`](https://github.com/JSPrismarine/JSPrismarine/commit/b0b8f3dda291e364fd075825a645bc8181de977a) Thanks [@enricoangelon](https://github.com/enricoangelon)! - `WorldActions` has a new optional `blockStateAt(x, y, z)`, which answers what `getBlock` does without the position. A leaf looking for its log, grass and mycelium, farmland looking for water, kelp and the growing vines read the blocks around them through it, and through `getBlock` on a host that leaves it out. A leaf first walks straight to the trunk the last leaf beside it found, and searches every way only when no log stands at the end of that one. The search keeps the leaves it reached in one buffer that every search uses, and a lawn works out what a block above it blocks once for each block state. `lightDampeningOf` takes a block without its position. `fluidOfBlockAt`, from `@jsprismarine/block-behaviors/rules/fluid`, is gone; `fluidAt` reads the fluid at a position. What decays, spreads and grows is unchanged.

- [#4425](https://github.com/JSPrismarine/JSPrismarine/pull/4425) [`a7490ff`](https://github.com/JSPrismarine/JSPrismarine/commit/a7490ff74a7b041670f1a2b89681684daf3b93ef) Thanks [@filiphsps](https://github.com/filiphsps)! - Sea lantern no longer requires a support block. Its name matches 'lantern', so the lantern family treated it like a hanging or standing lantern and refused to place it in thin air or popped it when the block below went. In vanilla Java sea lantern is a plain block that needs no support. The lantern family's placement and neighbor-change hooks now check the block's own states — only a block with a `hanging` state needs support above or below it — so any other block whose name happens to match 'lantern' but is not a lantern is fixed too.
- Updated dependencies [[`d697ebb`](https://github.com/JSPrismarine/JSPrismarine/commit/d697ebbede7467c1bf1368657ead5e473c428cf7), [`8750f75`](https://github.com/JSPrismarine/JSPrismarine/commit/8750f75cd9a1849f74173f24b475c9f8484659e7), [`d2916fb`](https://github.com/JSPrismarine/JSPrismarine/commit/d2916fbe75df6215a7b1e424231c1895000a4ce4), [`7cb528e`](https://github.com/JSPrismarine/JSPrismarine/commit/7cb528efa4c76dec0c3958d37a32cf310652e473), [`7dc5819`](https://github.com/JSPrismarine/JSPrismarine/commit/7dc581946ae559c0def5bcc090624b4ed2c2281a), [`00c9d64`](https://github.com/JSPrismarine/JSPrismarine/commit/00c9d6423c148fd17f386a55a83744fb6a365120), [`d22b5f8`](https://github.com/JSPrismarine/JSPrismarine/commit/d22b5f8eb1efd48687425b8e2670951da54a5c33), [`bce3d27`](https://github.com/JSPrismarine/JSPrismarine/commit/bce3d27557fc85b38df26f0432f076699ece308e), [`14fb771`](https://github.com/JSPrismarine/JSPrismarine/commit/14fb771ba314da4217e7e16cb632feab2322bc82), [`6230b6a`](https://github.com/JSPrismarine/JSPrismarine/commit/6230b6ad2d07d2dfca987fbee0d61dcb6ae7171a), [`97799d7`](https://github.com/JSPrismarine/JSPrismarine/commit/97799d7dc330d880b78763b616abd68a7b3275f0), [`cea2dbf`](https://github.com/JSPrismarine/JSPrismarine/commit/cea2dbf0270c0f6f7157b2db7d944c1ce7f3325b)]:
  - @jsprismarine/errors@0.30.2
  - @jsprismarine/blocks@0.30.2
  - @jsprismarine/content@0.30.2
  - @jsprismarine/items@0.30.2
  - @jsprismarine/mapping@0.30.2
  - @jsprismarine/math@0.30.2
  - @jsprismarine/packs@0.30.2

## 0.30.1

### Patch Changes

- Updated dependencies []:
  - @jsprismarine/blocks@0.30.1
  - @jsprismarine/content@0.30.1
  - @jsprismarine/errors@0.30.1
  - @jsprismarine/items@0.30.1
  - @jsprismarine/mapping@0.30.1
  - @jsprismarine/math@0.30.1
  - @jsprismarine/packs@0.30.1

## 0.30.0

### Patch Changes

- [#4404](https://github.com/JSPrismarine/JSPrismarine/pull/4404) [`d4f90c8`](https://github.com/JSPrismarine/JSPrismarine/commit/d4f90c8105d4c047ff4f8f288635e1543a11e0c1) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies
- Updated dependencies [[`d4f90c8`](https://github.com/JSPrismarine/JSPrismarine/commit/d4f90c8105d4c047ff4f8f288635e1543a11e0c1), [`9b99b2d`](https://github.com/JSPrismarine/JSPrismarine/commit/9b99b2d20eb101ce915d3a7946e24113ca96ba30), [`6678dd7`](https://github.com/JSPrismarine/JSPrismarine/commit/6678dd780052807929fa7f0e046b7a995193f1db)]:
  - @jsprismarine/blocks@0.30.0
  - @jsprismarine/content@0.30.0
  - @jsprismarine/errors@0.30.0
  - @jsprismarine/items@0.30.0
  - @jsprismarine/mapping@0.30.0
  - @jsprismarine/math@0.30.0
  - @jsprismarine/packs@0.30.0

## 0.29.2

### Patch Changes

- [#4361](https://github.com/JSPrismarine/JSPrismarine/pull/4361) [`2a3bd3b`](https://github.com/JSPrismarine/JSPrismarine/commit/2a3bd3b8d42d7fcb35e827dffd89a0e9d73b46fa) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4378](https://github.com/JSPrismarine/JSPrismarine/pull/4378) [`a272d3e`](https://github.com/JSPrismarine/JSPrismarine/commit/a272d3ed6a5cbd14efb007f2623f26d9dcf08751) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies
- Updated dependencies [[`2a3bd3b`](https://github.com/JSPrismarine/JSPrismarine/commit/2a3bd3b8d42d7fcb35e827dffd89a0e9d73b46fa), [`a272d3e`](https://github.com/JSPrismarine/JSPrismarine/commit/a272d3ed6a5cbd14efb007f2623f26d9dcf08751)]:
  - @jsprismarine/blocks@0.29.2
  - @jsprismarine/content@0.29.2
  - @jsprismarine/errors@0.29.2
  - @jsprismarine/items@0.29.2
  - @jsprismarine/mapping@0.29.2
  - @jsprismarine/math@0.29.2
  - @jsprismarine/packs@0.29.2

## 0.29.1

### Patch Changes

- Updated dependencies []:
  - @jsprismarine/blocks@0.29.1
  - @jsprismarine/content@0.29.1
  - @jsprismarine/errors@0.29.1
  - @jsprismarine/items@0.29.1
  - @jsprismarine/mapping@0.29.1
  - @jsprismarine/math@0.29.1
  - @jsprismarine/packs@0.29.1

## 0.29.0

### Patch Changes

- [#4303](https://github.com/JSPrismarine/JSPrismarine/pull/4303) [`20aa87d`](https://github.com/JSPrismarine/JSPrismarine/commit/20aa87d950023bb2432b773e836e8f0bb1a97a3a) Thanks [@filiphsps](https://github.com/filiphsps)! - 26.4's brittle ice cracks under the entities that stand on it, as Java's `BrittleIceBlock` does. Each crack raises its `age` by one and plays `block.brittle_ice.crack`, at most once every 24 ticks. After age 3 it breaks into air with no drop and cracks the brittle ice beside it. A player always cracks it. A living entity in `#minecraft:does_not_break_brittle_ice` never does, and any other entity cracks it only while `mobGriefing` is on. It still drops itself only to silk touch.
  
  A family hears an entity standing on its block through a new `onStandOn` handler, which takes the `onStepOn` events whose `standing` is set. `WorldActions` gains `hasEntityTag` and `hasScheduledTick`, and the family harness gains `standOn`.

- [#4147](https://github.com/JSPrismarine/JSPrismarine/pull/4147) [`6ebf92c`](https://github.com/JSPrismarine/JSPrismarine/commit/6ebf92cf47c0da90e01a1148a627a745ed2db886) Thanks [@filiphsps](https://github.com/filiphsps)! - Give every command source the dialect its text is written in. A player's commands take their client's edition, the console takes the new `console-command-dialect` setting (`java` by default), scripts take `bedrock`, a command block takes the edition of the client that set its command, which it saves, and each function's lines take its own edition's: `bedrock` for a behavior pack function, `java` for a datapack function, whoever called it. `CommandSource` gains `withDialect`, `PlayerCommandSender` gains `getCommandDialect`, `CommandBlockState` gains `dialect`, and `WorldActions.runCommand` takes the dialect to run in. The dialect picks the command tree a line runs against.

- [#4226](https://github.com/JSPrismarine/JSPrismarine/pull/4226) [`8981544`](https://github.com/JSPrismarine/JSPrismarine/commit/8981544a1c934d26a50971998ad827fb04620e1b) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4244](https://github.com/JSPrismarine/JSPrismarine/pull/4244) [`5c91d85`](https://github.com/JSPrismarine/JSPrismarine/commit/5c91d854e3f5f02af6838a04383ee93c03282983) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4336](https://github.com/JSPrismarine/JSPrismarine/pull/4336) [`07f9976`](https://github.com/JSPrismarine/JSPrismarine/commit/07f9976724ec64452e2a779db65863514000944a) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4159](https://github.com/JSPrismarine/JSPrismarine/pull/4159) [`c39516c`](https://github.com/JSPrismarine/JSPrismarine/commit/c39516cf41226fb8507440098e35dfd0e6a8d502) Thanks [@filiphsps](https://github.com/filiphsps)! - A comparator behind a powered detector rail reads the minecart on it, as Java's `DetectorRailBlock` does: a command block minecart's success count, or how full a chest or hopper minecart is. A plain minecart still reads 0. The rail tells its comparators to read again each time it checks for a minecart, so a minecart filling while it stands on the rail shows on the comparator within a second. `WorldActions` gains two optional members for this, `minecartContents` and `updateNeighborForOutputSignal`, and a world without them behaves as before.

- [#4152](https://github.com/JSPrismarine/JSPrismarine/pull/4152) [`e2c92ef`](https://github.com/JSPrismarine/JSPrismarine/commit/e2c92ef25fdd5c1945fb49bde53ba728412e6807) Thanks [@filiphsps](https://github.com/filiphsps)! - A grass or mycelium block's random tick reads the block above each block it checks once instead of twice, and reads no liquid layer under an opaque block. On a flat world's lawn a tick now makes 7 block reads and 1 liquid read where it made 10 and 3. Where grass lives, dies and spreads is unchanged.

- [`fa6c726`](https://github.com/JSPrismarine/JSPrismarine/commit/fa6c72690a030e9abc8dbb00746fdca413431f10) Thanks [@filiphsps](https://github.com/filiphsps)! - `behaviorFor` gives `minecraft:ice_crystal` the dripstone family that holds the amethyst clusters, so it pops off without the face it grows from and drops itself, gives `minecraft:packed_ice_bricks` and `minecraft:chiseled_packed_ice` the plain block family, and gives `minecraft:packed_ice`, `minecraft:blue_ice` and `minecraft:brittle_ice` the glass family, which drops the block only to silk touch. The ice family had claimed all six by name, which left water where they broke. The ice family no longer skips packed and blue ice on a random tick, since it holds only ice and frosted ice.

- [`e82540f`](https://github.com/JSPrismarine/JSPrismarine/commit/e82540f6f26a4a67a2a41b6a1a573897015211d4) Thanks [@filiphsps](https://github.com/filiphsps)! - A placed ice crystal faces the way Java 26.4 places it: `placementRuleOf('minecraft:ice_crystal')` answers the amethyst cluster's rule, which 26.4 moved up to the `AbstractCrystalClusterBlock` the two share.

- [#4300](https://github.com/JSPrismarine/JSPrismarine/pull/4300) [`2d40796`](https://github.com/JSPrismarine/JSPrismarine/commit/2d40796f0c2eb6a3412107df469f6eaf50027887) Thanks [@filiphsps](https://github.com/filiphsps)! - `dripstoneFamily` places an icicle as Java 26.4's `IcicleBlock.getStateForPlacement` does: it points and thickens as pointed dripstone, and one that starts its column is `attached_bit`. A fast trident breaks an icicle, and an unsupported one falls or pops as a stalactite or stalagmite.

- [#4315](https://github.com/JSPrismarine/JSPrismarine/pull/4315) [`142a4d9`](https://github.com/JSPrismarine/JSPrismarine/commit/142a4d9d85e65ec16d597180e924a9812089fc96) Thanks [@filiphsps](https://github.com/filiphsps)! - `dripstoneFamily` runs Java 26.4's `IcicleBlock.randomTick` for the icicle. An icicle hanging from packed ice grows down at pointed dripstone's chance until its column is past four blocks, grows no stalagmite and stops at an opposing tip instead of merging. A segment that does not start its column melts where block light is above 4, water evaporates, or a `#minecraft:melts_icicle_above` block is one or two below it: a stalagmite or a tip with something under it breaks with its drop, and any other segment falls with the segments hanging from it. `WorldActions` takes two optional members for it, `blockLight` and `waterEvaporates`, and `VoxelDimension` implements both.

- [`04086ba`](https://github.com/JSPrismarine/JSPrismarine/commit/04086ba46ff757aed887d71fb975c8165abdd052) Thanks [@filiphsps](https://github.com/filiphsps)! - Scaffolding sets the `bottom` state protocol 2259 added, as Java's `ScaffoldingBlock.isBottom` does: true for scaffolding above distance 0 that stands on anything but scaffolding. On a palette without the state, the family writes only `stability` and `stability_check`, as before.

- [#4329](https://github.com/JSPrismarine/JSPrismarine/pull/4329) [`ee558f6`](https://github.com/JSPrismarine/JSPrismarine/commit/ee558f6bc3d43d68fcd6e96f3a2b6aff1c4d57fe) Thanks [@filiphsps](https://github.com/filiphsps)! - A sculk sensor stays active for 30 ticks and a calibrated one for 10, as in Java, instead of 40 for both.

- [#4190](https://github.com/JSPrismarine/JSPrismarine/pull/4190) [`8fa3444`](https://github.com/JSPrismarine/JSPrismarine/commit/8fa3444dfe4e43e7955d82213a3498662f715fc8) Thanks [@filiphsps](https://github.com/filiphsps)! - A shulker box a player places now faces the face they clicked, as Java does, so one placed against a wall opens away from it instead of upward. The container family writes the facing into the block entity's `facing` byte, which the block entity record keeps as Bedrock's own tag, so it survives a save and a Bedrock client draws it. A Java client is sent the same facing as the block state's `facing`, in chunks and in block updates.

- [#4319](https://github.com/JSPrismarine/JSPrismarine/pull/4319) [`67f7227`](https://github.com/JSPrismarine/JSPrismarine/commit/67f722773bde830a5330cd3900182ae869c25bec) Thanks [@filiphsps](https://github.com/filiphsps)! - Redstone ore, magma and the sculk shrieker and sensor run what Java runs from `Block.stepOn` in `onStandOn`, so an entity standing on them sets them off, and walking into the block's space no longer does. Redstone ore lights and magma deals one point of `minecraft:hot_floor` to a living entity, each unless it is a sneaking player. `WorldActions` takes an optional `hurtEntity` for the blow, and the utility family exports `HOT_FLOOR` and `MAGMA_DAMAGE`.
- Updated dependencies [[`e264e60`](https://github.com/JSPrismarine/JSPrismarine/commit/e264e608eecb359ed1a4b5990aa72cdc5ab4d3a7), [`111234b`](https://github.com/JSPrismarine/JSPrismarine/commit/111234b4b12f1d8d1b991e95b04f69efaeb00953), [`4838996`](https://github.com/JSPrismarine/JSPrismarine/commit/483899631d88e6f632b8e4e07fa3951e7022a476), [`8f769bd`](https://github.com/JSPrismarine/JSPrismarine/commit/8f769bdefde93a5338b44553152b8f2138324bbe), [`3912f39`](https://github.com/JSPrismarine/JSPrismarine/commit/3912f399e55c4911e2f6d53a8cad47c8caeae608), [`4f0b914`](https://github.com/JSPrismarine/JSPrismarine/commit/4f0b914a50b7e88af728cb3931f6708b02e3f664), [`327f1db`](https://github.com/JSPrismarine/JSPrismarine/commit/327f1db7daa77aed4c1bdf0caf6fdbba3942fc44), [`1439759`](https://github.com/JSPrismarine/JSPrismarine/commit/1439759cd4bed675390d2b734607875a180e4795), [`91d34f4`](https://github.com/JSPrismarine/JSPrismarine/commit/91d34f42811ba4b76cf4dcb57676eefcca673491), [`20aa87d`](https://github.com/JSPrismarine/JSPrismarine/commit/20aa87d950023bb2432b773e836e8f0bb1a97a3a), [`febd73b`](https://github.com/JSPrismarine/JSPrismarine/commit/febd73b8d3305583da41c7305f8a45f4a939142d), [`8981544`](https://github.com/JSPrismarine/JSPrismarine/commit/8981544a1c934d26a50971998ad827fb04620e1b), [`5c91d85`](https://github.com/JSPrismarine/JSPrismarine/commit/5c91d854e3f5f02af6838a04383ee93c03282983), [`07f9976`](https://github.com/JSPrismarine/JSPrismarine/commit/07f9976724ec64452e2a779db65863514000944a), [`83b1083`](https://github.com/JSPrismarine/JSPrismarine/commit/83b108347d1e9ec424a1fb187be4422b723137e1), [`ac62541`](https://github.com/JSPrismarine/JSPrismarine/commit/ac6254155379d0ca7fd7f5f2b94d3fc7b9d10fd9), [`0cf249a`](https://github.com/JSPrismarine/JSPrismarine/commit/0cf249ade4ba38006e290d012ab9838e67bd12c6), [`fa6c726`](https://github.com/JSPrismarine/JSPrismarine/commit/fa6c72690a030e9abc8dbb00746fdca413431f10), [`1fedd5a`](https://github.com/JSPrismarine/JSPrismarine/commit/1fedd5a7175863a13db24896d849e06d1bbbcd1f), [`becb393`](https://github.com/JSPrismarine/JSPrismarine/commit/becb39334042887974d32de6d59e5e5d2e77104f), [`6b54271`](https://github.com/JSPrismarine/JSPrismarine/commit/6b54271357d6ee006ad0a40cc60504475d39ce10), [`7861081`](https://github.com/JSPrismarine/JSPrismarine/commit/78610819ce27d9298aba41521ee55c6db13df1ed), [`88704c0`](https://github.com/JSPrismarine/JSPrismarine/commit/88704c05f1120d909f209f8c9885b07030f4d6ab), [`6fc6daa`](https://github.com/JSPrismarine/JSPrismarine/commit/6fc6daa97dde3575de26f08ee98cdab9f06b7176), [`eac2cb6`](https://github.com/JSPrismarine/JSPrismarine/commit/eac2cb6416fc9cef76e5bef2b6216511981f9e05), [`26d9871`](https://github.com/JSPrismarine/JSPrismarine/commit/26d9871cf1085f43e148725391db9d97f3abcca1), [`20f6d53`](https://github.com/JSPrismarine/JSPrismarine/commit/20f6d5323e19f3a98a8f756ab13f566a7fe70991), [`d54e12a`](https://github.com/JSPrismarine/JSPrismarine/commit/d54e12a1713acb99aa0d5857365c03de4f483c53), [`a98d139`](https://github.com/JSPrismarine/JSPrismarine/commit/a98d1393c4878e7c6cb9d515314242bc60dd5c99), [`7a50a12`](https://github.com/JSPrismarine/JSPrismarine/commit/7a50a12190efb5b9e3a9fe7f2e13822755b7ee50), [`229e452`](https://github.com/JSPrismarine/JSPrismarine/commit/229e452fc66daf93069ca97078bf953dc3c3d637), [`6fc6daa`](https://github.com/JSPrismarine/JSPrismarine/commit/6fc6daa97dde3575de26f08ee98cdab9f06b7176), [`ea92b48`](https://github.com/JSPrismarine/JSPrismarine/commit/ea92b48c5e11d51eeb51ebdcddee705abeb7d3d9), [`f41f29b`](https://github.com/JSPrismarine/JSPrismarine/commit/f41f29bc33b2f9f06d7b8b08ad605d9e973cd6fa), [`74160e3`](https://github.com/JSPrismarine/JSPrismarine/commit/74160e3e3d9e3ba38b7930433abdea6d26303fee), [`083e733`](https://github.com/JSPrismarine/JSPrismarine/commit/083e73324616d95b458f20abc7d4504011723a48), [`e6d1c50`](https://github.com/JSPrismarine/JSPrismarine/commit/e6d1c504bbf9c7469f49cab2b9678a142f23e6cc), [`5481fc2`](https://github.com/JSPrismarine/JSPrismarine/commit/5481fc25e29b2358ee99509f178e683f49452384), [`4f0b914`](https://github.com/JSPrismarine/JSPrismarine/commit/4f0b914a50b7e88af728cb3931f6708b02e3f664), [`6c1fce8`](https://github.com/JSPrismarine/JSPrismarine/commit/6c1fce8f8c695394c6ee1f7f89e0e48e566a9604), [`df93504`](https://github.com/JSPrismarine/JSPrismarine/commit/df93504b01b52ad4e8b0e4f9e8832651b569cec3), [`bc974d1`](https://github.com/JSPrismarine/JSPrismarine/commit/bc974d1fccfcf9d577807b63735036cf0cd5b0a6), [`4f0b914`](https://github.com/JSPrismarine/JSPrismarine/commit/4f0b914a50b7e88af728cb3931f6708b02e3f664), [`865110f`](https://github.com/JSPrismarine/JSPrismarine/commit/865110f25603658fac6a2b7d0658ccf0ea6511a3)]:
  - @jsprismarine/errors@0.29.0
  - @jsprismarine/blocks@0.29.0
  - @jsprismarine/items@0.29.0
  - @jsprismarine/content@0.29.0
  - @jsprismarine/mapping@0.29.0
  - @jsprismarine/math@0.29.0
  - @jsprismarine/packs@0.29.0

## 0.28.0

### Minor Changes

- [#4042](https://github.com/JSPrismarine/JSPrismarine/pull/4042) [`b946626`](https://github.com/JSPrismarine/JSPrismarine/commit/b9466263932b90f0a202aa05682edd72f5a337df) Thanks [@filiphsps](https://github.com/filiphsps)! - Run repeaters, comparators, powered and activator rails, tripwire hooks and string as Java's classes do. Repeaters and comparators read their input from the side Java's `facing` names, where they read the opposite side before, and follow `DiodeBlock`'s delays, priorities and locking; a comparator in compare mode refreshes as Java's does. Powered and activator rails pass power eight rails along their line. Two hooks facing each other across string attach, anything standing in the string powers them, and cutting the string lets them go. A redstone torch reads only the signal its own block gives it, and a button tells the block it is on. Power now sets a hopper's `enabled` state to false, where it set it to true; hoppers still move no items, which issue [#4040](https://github.com/JSPrismarine/JSPrismarine/issues/4040) tracks.
  
  `comparatorInput` moved from the package root to `@jsprismarine/block-behaviors/rules/diode`, beside the rest of the diode rules, and returns 0 for a repeater.

### Patch Changes

- [`cc47d55`](https://github.com/JSPrismarine/JSPrismarine/commit/cc47d553ee33d12cbee38e471ee7b5198476005e) Thanks [@filiphsps](https://github.com/filiphsps)! - Break amethyst buds and clusters, and spore blossoms, where Java's survival rules break them. An amethyst bud or cluster needs a sturdy face on the block it grows from. A spore blossom needs a block above that holds the center of its underside.

- [`e793fb5`](https://github.com/JSPrismarine/JSPrismarine/commit/e793fb5ff214ecda2f85c154e180ba0f2f35f7d8) Thanks [@filiphsps](https://github.com/filiphsps)! - Read what a comparator gets from a block's state as Java's `getAnalogOutputSignal` gives it, through the new `rules/analog` module. A whole cake reads 14 and loses two for each bite. A cauldron reads its level from 1 to 3, a lava cauldron 3, and a respawn anchor 3, 7, 11 or 15 by its charges. A candle cake, an end portal frame with an eye and a lit copper bulb now give a reading. Before, cakes, cauldrons and anchors read Bedrock's own counts, and the last three read nothing.

- [`aa55c19`](https://github.com/JSPrismarine/JSPrismarine/commit/aa55c19ce91e9c7bfa1b9a57c731e88bede11a59) Thanks [@filiphsps](https://github.com/filiphsps)! - Press a wooden button with an arrow, as Java does: an arrow in the button's block, such as one stuck in the wall behind it, presses it, and the button stays down while the arrow stays. Stone and polished blackstone buttons take no arrows.

- [#4041](https://github.com/JSPrismarine/JSPrismarine/pull/4041) [`7837815`](https://github.com/JSPrismarine/JSPrismarine/commit/78378153a214895daa8dc39056373f20a9ea6c8a) Thanks [@filiphsps](https://github.com/filiphsps)! - Refuse bamboo placed into water and a chorus plant placed with nothing to hold it, as Java's item does. A placed chorus plant now connects to the chorus, chorus flowers and end stone around it.

- [#4083](https://github.com/JSPrismarine/JSPrismarine/pull/4083) [`2f33db7`](https://github.com/JSPrismarine/JSPrismarine/commit/2f33db7dca7457108ac45f95536488e461a9a78a) Thanks [@filiphsps](https://github.com/filiphsps)! - Export `beaconLevels` from `@jsprismarine/block-behaviors/rules/beacon`. It counts a beacon's pyramid from the host's `minecraft:beacon_base_blocks` tag, and from the blocks the vanilla tag lists when the host answers no tags.

- [`534c823`](https://github.com/JSPrismarine/JSPrismarine/commit/534c823c52b3c564a5b1a12d72469e33909844c7) Thanks [@filiphsps](https://github.com/filiphsps)! - Blow up a bed or a charged respawn anchor where it cannot work as Java does. A bed is used where the dimension type's `bed_works` is off, and an anchor where `respawn_anchor_works` is off. Both halves of the bed go without dropping, and the blast is power 5 and sets fire. Before, the bed family dropped the bed and primed a power 4 TNT by dimension name, and anchors did nothing. `explode` takes a new `fire` option, and `bedOtherHalfOf` finds a bed's other half.

- [#4026](https://github.com/JSPrismarine/JSPrismarine/pull/4026) [`f756a8b`](https://github.com/JSPrismarine/JSPrismarine/commit/f756a8bc7aacead36be0562d243b99878142e0ef) Thanks [@filiphsps](https://github.com/filiphsps)! - The bed family no longer marks a bed occupied when a player clicks it in the dark. The server decides who lies down and marks the bed itself.

- [`17f62b0`](https://github.com/JSPrismarine/JSPrismarine/commit/17f62b04fe0a23c0679aa71a54ac833aa94b59af) Thanks [@filiphsps](https://github.com/filiphsps)! - Keep a bed's two halves in step as Java's `BedBlock.updateShape` does. A half breaks when the block beside it is not its own other half, and it takes whether the bed is occupied from that half.

- [`63d4ae2`](https://github.com/JSPrismarine/JSPrismarine/commit/63d4ae27607c1fc9a77e8ee93183eafb737ec190) Thanks [@filiphsps](https://github.com/filiphsps)! - Give the experience Java gives for breaking a block: ores draw from their own range (coal 0 to 2, diamond and emerald 3 to 7, redstone 1 to 5), a sculk sensor and a shrieker give 5, and silk touch or a creative break gives none. Block break events carry a new `dropsExperience` flag the server sets for a survival break with the right tool.

- [#4042](https://github.com/JSPrismarine/JSPrismarine/pull/4042) [`5046e12`](https://github.com/JSPrismarine/JSPrismarine/commit/5046e12946c4f780ce498e685cd9ed799a27d98b) Thanks [@filiphsps](https://github.com/filiphsps)! - Add the `onRemove` block hook, Java's `affectNeighborsAfterRemoval`: a write that tells its neighbors and replaces a block with a different one raises it on the block that was there, after the new block is written and before its `onPlace`. Removing redstone dust now tells the dust at its corners, a step up or down, which goes dark and redraws, and a removed tripwire hook or piece of string lets the string go. The server also tells comparators when a block they read changes, as Java's `updateNeighbourForOutputSignal` does, so a comparator follows a cake or cauldron behind it.

- [`82252a3`](https://github.com/JSPrismarine/JSPrismarine/commit/82252a3f77ea91506f2052f13ecf1e8fa3925faa) Thanks [@filiphsps](https://github.com/filiphsps)! - Spawn what a block makes where Java does, rather than on the block's corner: primed TNT, a spawner's or a portal's mob and a hatchling on the middle of the block's floor, and a block's experience from its middle. The content entity access now spawns at the point it is given in every host.

- [`40bb39e`](https://github.com/JSPrismarine/JSPrismarine/commit/40bb39e61ab506129ec2fcfc41e86f2e0d10b041) Thanks [@filiphsps](https://github.com/filiphsps)! - Stack blocks the way Java's `canBeReplaced` does. Clicking the top of a bottom slab with the same slab now makes the double slab instead of a slab in the block above. A candle, sea pickle, turtle egg or flower bed takes one more of itself up to four, and snow takes a layer. The new `stacksOnto` and `stackedStateOf` in `rules/javaPlacement` decide this. The slab and candle families no longer stack in `onPlace`. Weathered copper double slabs no longer take a half. The server's placement decision moved to `@jsprismarine/prismarine/item/placementState`.

- [`068721f`](https://github.com/JSPrismarine/JSPrismarine/commit/068721f3e0d1cf1a8a2d2f56dc75e11e06de089d) Thanks [@filiphsps](https://github.com/filiphsps)! - Add an `onBoneMeal` block hook. The crop and sapling families implement it with Java's rules. A crop or stem grows two to five stages and a beetroot a third of that. Cocoa and a sweet berry bush grow one stage, and a cave vine grows berries. A sapling advances on 45% of uses. A grown block declines the bone meal. The sapling family now grows bamboo out of a bamboo sapling, as Java's `BambooSaplingBlock` does, instead of a tree of logs that do not exist. A sapling's random tick also rolls Java's one in seven.

- [`37f9256`](https://github.com/JSPrismarine/JSPrismarine/commit/37f92569c123eb4cce72fdf4b7784ff65a16af6b) Thanks [@filiphsps](https://github.com/filiphsps)! - Keep a chest shut under a block that conducts redstone, as Java's `ChestBlock` and `EnderChestBlock` do. A double chest stays shut when either half is covered. The new `chestOpeningBlocked` rule decides this, and the click is still taken.

- [`483e831`](https://github.com/JSPrismarine/JSPrismarine/commit/483e83120cd54c569ddc782fc3a7bd122980f10f) Thanks [@filiphsps](https://github.com/filiphsps)! - Update chorus plants as Java does: one that holds connects toward more chorus, a chorus flower or end stone below it, and one that lost its hold breaks a tick later, so a cut chorus tree falls apart branch by branch.

- [`0f2c186`](https://github.com/JSPrismarine/JSPrismarine/commit/0f2c186a19d9c08ec9ae99b551cb07dfde10bdb2) Thanks [@filiphsps](https://github.com/filiphsps)! - Connect glass panes and copper bars to their neighbors. Panes now take the pane family instead of glass, and copper bars take the bars' pane rule. A wall drops its post on a straight run whose sides are tall, as Java's `WallBlock.shouldRaisePost` does. A side under another wall is tall only where that wall has an arm. A fence gate placed beside power opens. Concrete powder placed into water, or where seagrass stands, hardens at once.

- [`afcfe36`](https://github.com/JSPrismarine/JSPrismarine/commit/afcfe36e4e0396fda4fbd9bf2f8559fde390e91c) Thanks [@filiphsps](https://github.com/filiphsps)! - Light a copper bulb placed where power already reaches it, as Java's `CopperBulbBlock.onPlace` does, and play the bulb's on and off sounds when power flips it.

- [`b7b311a`](https://github.com/JSPrismarine/JSPrismarine/commit/b7b311a2c1a3e9692b30fd5fe5ea1694be6a1ad5) Thanks [@filiphsps](https://github.com/filiphsps)! - Give copper chests the container family: they get their block entity when placed, pair with any copper chest and take the less oxidized stage of the pair, spill their contents when broken, and oxidize, wax and scrape together with their partner.

- [`528d877`](https://github.com/JSPrismarine/JSPrismarine/commit/528d87767a241a3a094061bc7d83034971069b90) Thanks [@filiphsps](https://github.com/filiphsps)! - Let coral die out of water as Java does: coral with no water in it or on any side gets 60 to 99 ticks after it is placed or any neighbor changes, and its tick spares it when it found water in the meantime.

- [`789ca10`](https://github.com/JSPrismarine/JSPrismarine/commit/789ca10470d301077f848df04bc8700fcd7b88d3) Thanks [@filiphsps](https://github.com/filiphsps)! - Take the other half of a bed or a tall plant away without a drop when a creative player breaks the bed's foot or the plant's top, as Java does, instead of letting the other half break and drop an item. Block break events carry a new `preventsDrops` flag for a creative breaker. Only sugar cane, cactus and bamboo still take the stalk above them along when broken.

- [`f74bccd`](https://github.com/JSPrismarine/JSPrismarine/commit/f74bccd2f2e99d18d74d93584774e2e66822dbd6) Thanks [@filiphsps](https://github.com/filiphsps)! - Break a crop that stands in light under 8, and a small mushroom that lost its light or ground, whichever neighbor changed, as Java's `VegetationBlock.updateShape` does. Before, only a change below checked them, and a crop never checked its light.

- [#3999](https://github.com/JSPrismarine/JSPrismarine/pull/3999) [`b195a6a`](https://github.com/JSPrismarine/JSPrismarine/commit/b195a6ad225881ee1f231276eeaea8c70ee82121) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency glob to v14.0.7

- [#4006](https://github.com/JSPrismarine/JSPrismarine/pull/4006) [`07bd99a`](https://github.com/JSPrismarine/JSPrismarine/commit/07bd99a858b4eeb5dfa12716ed86713f43c85122) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency glob to v15

- [#4069](https://github.com/JSPrismarine/JSPrismarine/pull/4069) [`bc4383c`](https://github.com/JSPrismarine/JSPrismarine/commit/bc4383c0c8ccf265fa6625f9a7c67182fdf600b2) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency vite to v8.4.1

- [#4129](https://github.com/JSPrismarine/JSPrismarine/pull/4129) [`ef8021d`](https://github.com/JSPrismarine/JSPrismarine/commit/ef8021d94a390626fec9d48bdd9086a39f9e49fa) Thanks [@filiphsps](https://github.com/filiphsps)! - Give a comparator behind a detector rail an analog reading of 0, as Java's `DetectorRailBlock.getAnalogOutputSignal` gives for a minecart that holds nothing, instead of the rail's full power. Reading a container or command block minecart's contents waits on issue [#4113](https://github.com/JSPrismarine/JSPrismarine/issues/4113).

- [`75bad6a`](https://github.com/JSPrismarine/JSPrismarine/commit/75bad6a5bea21dd7185771dec36763628abf5365) Thanks [@filiphsps](https://github.com/filiphsps)! - Break a door half whose other half is gone or is the wrong half, as Java's `DoorBlock.updateShape` does, and let the lower half stand only on a sturdy top. A bed no longer needs a block under it, since Java's bed has no support rule.

- [`3e7ab89`](https://github.com/JSPrismarine/JSPrismarine/commit/3e7ab89117c12d0c7e7074078f44739e58e42778) Thanks [@filiphsps](https://github.com/filiphsps)! - Pick a placed door's hinge as Java's `DoorBlock.getHinge` does, from the full blocks and doors beside it and then the click, and keep a placed fence gate's facing when it opens on placement.

- [`066541b`](https://github.com/JSPrismarine/JSPrismarine/commit/066541b493757e87350e55bc09558b1c300e2018) Thanks [@filiphsps](https://github.com/filiphsps)! - Let a dragon egg fall when nothing holds it up, two ticks after a neighbor changes, as Java's `DragonEggBlock`, a `FallingBlock`, does.

- [`a2cbff7`](https://github.com/JSPrismarine/JSPrismarine/commit/a2cbff78f651b1dc992cb159c52b2453584b5a3d) Thanks [@filiphsps](https://github.com/filiphsps)! - Let pointed dripstone drip as Java does: a stalactite under a water or lava source fills the cauldron below its tip when the drop lands, 50 ticks plus its fall after the random tick that dripped it, and one under mud dries the mud into clay. The new `./rules/dripstone` entry point exposes the drip.

- [`6321e33`](https://github.com/JSPrismarine/JSPrismarine/commit/6321e33e192dd76c2b6ad589abf9dd78dbbdc68f) Thanks [@filiphsps](https://github.com/filiphsps)! - Hatch eggs as Java does: frogspawn hatches two to five tadpoles on a scheduled tick 3600 to 12000 ticks after it is placed, a sniffer egg cracks on scheduled ticks, sooner on moss, and a turtle egg cracks only on sand, every tick in the hour before dawn and rarely otherwise, with a baby turtle for each egg.

- [`b8681e4`](https://github.com/JSPrismarine/JSPrismarine/commit/b8681e4290a79cf2c169096c9bd1fa4a9fe05c61) Thanks [@filiphsps](https://github.com/filiphsps)! - Add the `onExplosionHit` block hook, raised when a blast that triggers blocks reaches one, and answer it as Java does: a button presses, a lever flips, a door, trapdoor or fence gate swings unless it is iron or powered, a bell rings and a lit candle goes out.

- [`5554daa`](https://github.com/JSPrismarine/JSPrismarine/commit/5554daa9b3c16b347fa3ffccd379d72733532a49) Thanks [@filiphsps](https://github.com/filiphsps)! - Tie the mobs a player leads within 7 blocks of a fence to a knot on it when the player clicks the fence, whatever the hand holds, as Java's `FenceBlock.useWithoutItem` and `LeadItem.bindPlayerMobs` do, reusing a knot already there. A lead used on a fence with nothing to tie no longer leaves a knot behind.

- [`65161af`](https://github.com/JSPrismarine/JSPrismarine/commit/65161af0f2b1cbbded9e3ac987f837e142f7ef44) Thanks [@filiphsps](https://github.com/filiphsps)! - Hand the player the plant a flower pot gives back, as Java's `FlowerPotBlock.useWithoutItem` does, instead of dropping it on the ground. A block's `onPlayerInteract` result can now carry `givesItem`, which the server puts in the inventory, or on the ground when that is full.

- [#4070](https://github.com/JSPrismarine/JSPrismarine/pull/4070) [`294734a`](https://github.com/JSPrismarine/JSPrismarine/commit/294734a26cdf22a024e61494eca7ce851d303dac) Thanks [@filiphsps](https://github.com/filiphsps)! - A fluid tick skips its slope search when no side may take the fluid. Java's `getSpread` only fills a side the fluid may replace, and that reads the world alone, so a fluid whose every open side already holds its own kind of fluid spreads nowhere whatever the search finds. Most fluid ticks with players exploring are new chunks' settled water, which now reads its neighbors and stops.

- [#4031](https://github.com/JSPrismarine/JSPrismarine/pull/4031) [`60fad86`](https://github.com/JSPrismarine/JSPrismarine/commit/60fad86dd3be58db4ece7f8c79b706f0f0fc54f2) Thanks [@filiphsps](https://github.com/filiphsps)! - Kelp, cave vines and twisting and weeping vines whose plant beyond them is cut away become the head of the plant at an age drawn afresh below 25, as Java's `GrowingPlantBodyBlock` does, so a cut plant can grow again. A cave vine keeps its berries ([#3993](https://github.com/JSPrismarine/JSPrismarine/issues/3993)).
  
  `BlockNeighborChangedEvent` gains an optional `previous`, the neighbor before the change, and the block-behaviors harness's `neighborChanged` takes it. The server reports it for every write that notifies its neighbors: `ContentBlockAccess.notifyNeighbors` takes the block the change replaced, and `ServerBlockWorld` gains `notifyNeighbors`, which passes it on.
  
  Breaking: code outside this package that implements `ServerBlockWorld` has to add `notifyNeighbors`.

- [`a17a944`](https://github.com/JSPrismarine/JSPrismarine/commit/a17a944f402b0e18553b7d47315d112d8b86e49e) Thanks [@filiphsps](https://github.com/filiphsps)! - Break kelp and the cave, twisting and weeping vines a tick after their support goes, as Java does, so a severed plant falls a block a tick and one whose support comes back stays. Kelp no longer holds on magma.

- [`e4d8dd3`](https://github.com/JSPrismarine/JSPrismarine/commit/e4d8dd39a9c07af477e8fdd8946fd6c01fe70975) Thanks [@filiphsps](https://github.com/filiphsps)! - Update pale hanging moss as Java does: it is a tip unless more moss hangs below it, and moss that lost its hold breaks a tick after any neighbor changes.

- [#4122](https://github.com/JSPrismarine/JSPrismarine/pull/4122) [`36fdb35`](https://github.com/JSPrismarine/JSPrismarine/commit/36fdb3597917e4c98a7eff07785f9f842f4228e8) Thanks [@filiphsps](https://github.com/filiphsps)! - Give a hopper its block entity when it is placed, as Java's `HopperBlock` does, so a hopper never given a stack still picks up items.

- [`445ad99`](https://github.com/JSPrismarine/JSPrismarine/commit/445ad995340b7dbabe23c180f1a773453b177ec8) Thanks [@filiphsps](https://github.com/filiphsps)! - Place a huge mushroom block with its outside on every face but those against the same block, and turn a face inward when the same block arrives beside it, as Java's `HugeMushroomBlock` does.

- [`4c72ab2`](https://github.com/JSPrismarine/JSPrismarine/commit/4c72ab2b990c3b819c6560ce1a2c3902cb223ca9) Thanks [@filiphsps](https://github.com/filiphsps)! - Give huge mushroom blocks a family of their own, `jsprismarine:huge_mushroom`, so the plain blocks react to no neighbor again and the server sends them no neighbor updates.

- [`c993aa5`](https://github.com/JSPrismarine/JSPrismarine/commit/c993aa5e940a8cbdbd1fe51716144a26a5e8dbf2) Thanks [@filiphsps](https://github.com/filiphsps)! - Release a silverfish from an infested block broken without silk touch or caught in a blast, as Java does. The infested blocks get a `jsprismarine:infested` family of their own.

- [#4115](https://github.com/JSPrismarine/JSPrismarine/pull/4115) [`92f0800`](https://github.com/JSPrismarine/JSPrismarine/commit/92f0800f3d7969e197814af8451d5e91320b32a8) Thanks [@filiphsps](https://github.com/filiphsps)! - A server running the Java 26.4 preview runs two more of 26.4's changes. A small mushroom stays on any block whose top face holds a center, in any light, where 26.3 needed the override tag or darkness and solid ground. The ender dragon adds a tenth of its clamped climb to its vertical speed each tick, where 26.3 added a hundredth. A server on 26.3 is unchanged. `SINCE_MUSHROOM_CENTER_SUPPORT` and `SINCE_DRAGON_TENTH_CLIMB` name the data versions, and `VoxelDimension.runsJavaDataVersion` lets a test run a block behavior as either release.

- [`8b57cda`](https://github.com/JSPrismarine/JSPrismarine/commit/8b57cdae9d6948ce80fbcc512faa1c520e70e0c7) Thanks [@filiphsps](https://github.com/filiphsps)! - Copied Java code now runs as the Java release the server targets, not always as 26.3. Behavior gates compare the target's data version, which moves with every snapshot and pre-release, where grammar gates keep comparing the data pack format major.
  
  - `@jsprismarine/packs/javaDataTarget` exports `readsSince`, the one gate helper for both kinds.
  - `@jsprismarine/math/javaMth` holds Java's `Mth.sin` and `Mth.cos`: `TRUNCATING_MTH_TRIG` (26.3), `ROUNDING_MTH_TRIG` (26.4) and `mthTrig(dataVersion)`. World generation, the ender dragon's flight, block placement and explorer map previews read it, so a server running the 26.4 preview carves, flies, faces placed blocks and draws maps with 26.4's rounding lookup.
  - `GoalWorld` in `@jsprismarine/entity-goals` and `WorldActions` in `@jsprismarine/block-behaviors` gain an optional `javaDataVersion()`, which the server fills from the world's release.
  - The server's worldgen registries carry the release's `dataVersion`, and `Level.getJavaTarget()` returns the level's target.
  
  Breaking: `@jsprismarine/worldgen` no longer exports `MthTrig`, `TRUNCATING_MTH_TRIG`, `ROUNDING_MTH_TRIG`, `mthTrig`, `mthSin`, `mthCos` or `SINCE_ROUNDED_MTH_TRIG`; import them from `@jsprismarine/math/javaMth`. `parseCarver`'s third argument is the target's data version, not its format. `FeatureLoader` in `@jsprismarine/features` takes `dataVersion` in place of `format`. `generationPyramidFor` in `@jsprismarine/chunkgen` takes the target's data version, and `SINCE_NOISE_BIOMES_STATUS` is the data version 5130.

- [#4047](https://github.com/JSPrismarine/JSPrismarine/pull/4047) [`c64636f`](https://github.com/JSPrismarine/JSPrismarine/commit/c64636fa95e9a2762e32d5829bc5eedda89dab4a) Thanks [@filiphsps](https://github.com/filiphsps)! - Java Edition players hear doors, trapdoors and fence gates open and close, and buttons and pressure plates click. The server sent a Java client none of these sounds, so a Java player heard only the ones their own client plays. A Java client is now sent each one as its block's own Java sound, such as `block.wooden_door.open` for an oak door. It is not sent the sound of a door, trapdoor or fence gate its own player opened or closed, or of a button its player pressed, because its client plays those itself, as on a vanilla server.
  
  `WorldActions.playBlockSound` and the content adapter's `playBlockSound` take an optional `source`, the runtime id of the player whose click made the sound. The door, trapdoor, fence gate and button families pass it.

- [`2ca7695`](https://github.com/JSPrismarine/JSPrismarine/commit/2ca76950a5d964df746f76a9ca1fdee7b24570dd) Thanks [@filiphsps](https://github.com/filiphsps)! - Turn a placed jigsaw out of the clicked face, with its top toward the placer on a top or bottom face, as Java's `JigsawBlock` does.

- [`4923773`](https://github.com/JSPrismarine/JSPrismarine/commit/4923773f2e8682d7e1fc39af5d75e7da8c4ec378) Thanks [@filiphsps](https://github.com/filiphsps)! - Play music discs in a jukebox as Java does: a disc used on an empty jukebox goes in, one of the stack spent, and plays its song through Bedrock's record sound event; using the jukebox again or breaking it pops the disc out and stops the song. Adds the block world's `playRecord` and the effect sink's `playRecord`.

- [#4054](https://github.com/JSPrismarine/JSPrismarine/pull/4054) [`26a2e63`](https://github.com/JSPrismarine/JSPrismarine/commit/26a2e633bcc6344e3971a5e0b8f0c17ef493cdda) Thanks [@filiphsps](https://github.com/filiphsps)! - A kelp head that grows keeps a water source in Bedrock's liquid layer. The grown block used to have none, so clients drew an air pocket around the top of every kelp that had grown since generation ([#3891](https://github.com/JSPrismarine/JSPrismarine/issues/3891)).

- [`bb6864a`](https://github.com/JSPrismarine/JSPrismarine/commit/bb6864af0f2e16af293805f27e08f86337f51218) Thanks [@filiphsps](https://github.com/filiphsps)! - Let decaying leaves drop what their loot table gives, a sapling or propagule by chance, sticks and an oak's apple, rather than a sapling named after the leaves, and count flowering azalea leaves among the leaves that carry a log's reach. `SAPLING_DROP_CHANCE` is gone.

- [`dc45ac8`](https://github.com/JSPrismarine/JSPrismarine/commit/dc45ac8926f8cc79ce42efd890b9ae481eb9e6e4) Thanks [@filiphsps](https://github.com/filiphsps)! - Let lightning strip the weathering copper it strikes back to bare copper and scrape a stage off the copper round it, in three to five random walks, as Java's `LightningBolt.clearCopperOnLightningStrike` does.

- [`9dab689`](https://github.com/JSPrismarine/JSPrismarine/commit/9dab68982804727e5e467b148cd60dc6e788adb6) Thanks [@filiphsps](https://github.com/filiphsps)! - Give every lightning rod, at every stage of oxidation, the `jsprismarine:lightning_rod` family: redstone no longer powers a rod, a struck rod powers for 8 ticks, and an unwaxed one weathers and takes wax and an axe. Adds the `rules/lightning` entry point, whose `strikeLightning` does a bolt's work on the blocks: the fires it lights on normal and hard, soul fire over soul sand, and the rod it powers.

- [`3eae634`](https://github.com/JSPrismarine/JSPrismarine/commit/3eae634d6c3103b675a97b15ff268cccf0c8cee5) Thanks [@filiphsps](https://github.com/filiphsps)! - Give a placed pale moss carpet the sides Java's `MossyCarpetBlock` gives it: low against a block it can cover, tall under a carpet's side, and none over a carpet without one.

- [`343c75d`](https://github.com/JSPrismarine/JSPrismarine/commit/343c75dc0054a9ee5138384a0d8a22cf1f82e125) Thanks [@filiphsps](https://github.com/filiphsps)! - Place glow lichen, sculk veins and resin clumps on the first face nearest the look that has a block to cover, as Java's `MultifaceBlock` does, read their faces in Bedrock's direction order, and take off only the face that lost its support.

- [`27a77f1`](https://github.com/JSPrismarine/JSPrismarine/commit/27a77f17540c5a5529c8a8501ac91f69f589885b) Thanks [@filiphsps](https://github.com/filiphsps)! - Keep blocks standing where Java keeps them when a neighbor changes. Huge mushroom blocks, mangrove roots and chains no longer break when the block under them goes. They now take the plain block family instead of the plant and climbing families. A candle stays without a block under it, as Java's does. A candle cake still breaks. A flower pot no longer breaks when the block under it goes.

- [#4042](https://github.com/JSPrismarine/JSPrismarine/pull/4042) [`eb125ec`](https://github.com/JSPrismarine/JSPrismarine/commit/eb125ecc644c7b01d978e0efb82eb971bd2b4f11) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `WorldActions.notifyNeighbor`, which tells one block that its neighbor changed and no other, Java's `Level.neighborChanged`, with `ContentBlockAccess.notifyNeighbor` and `WorldSystems.neighborChanged` behind it on the server. A repeater or comparator now tells only the block in front of it and that block's neighbors, as Java's `DiodeBlock.updateNeighborsInFront` does, so an observer beside a comparator no longer pulses when the comparator's output changes and its state does not.

- [`8b24b7a`](https://github.com/JSPrismarine/JSPrismarine/commit/8b24b7a3211f8ab37d02d42ed94155ae23601988) Thanks [@filiphsps](https://github.com/filiphsps)! - Turn a dirt path or farmland to dirt as Java does: only a solid block landing on top gives it a tick to turn on, a change below leaves it alone, and farmland whose solid block went before its tick stays.

- [`543aaf1`](https://github.com/JSPrismarine/JSPrismarine/commit/543aaf1c8a369bdae74c8afa5a1febb9bf5f2ece) Thanks [@filiphsps](https://github.com/filiphsps)! - Read a piston head's facing the way its base does, with Bedrock's horizontal values reversed: a horizontal head now stays on its own piston and goes when that piston does, and an extended horizontal piston no longer moves when another piston pushes it. A head also needs a base of its own kind facing its way, as Java's `PistonHeadBlock.isFittingBase` asks.

- [`7f4cffe`](https://github.com/JSPrismarine/JSPrismarine/commit/7f4cffea30d49e8992522ae3b794f177e70418d4) Thanks [@filiphsps](https://github.com/filiphsps)! - Place more blocks in the state Java does. A rail lies along the axis the player faces, and a copper chest faces the player. A campfire placed into water is out. A redstone lamp placed beside power is lit. Farmland or a dirt path placed under a solid block becomes dirt.

- [`b3cfe3e`](https://github.com/JSPrismarine/JSPrismarine/commit/b3cfe3ecaf42867c622c362741f09b29adbc8956) Thanks [@filiphsps](https://github.com/filiphsps)! - Refuse a placement Java's item refuses. A new `survivesPlacement` block hook answers whether a block would stay where it goes. Every family with an `onPlace` or neighbor rule implements it by running those rules in a scratch world, and the server keeps the item in hand when the answer is no. So a door, torch, rail, wire or plant with nothing to hold it is no longer placed. A door is also refused under a block that does not give way, instead of overwriting it. Seagrass and kelp go down only in water. A sea pickle is placed dead out of water, and it and seagrass stand on stone as on sand. A torch picks floor or wall from the player's look, as Java's does. Bamboo and kelp blocks no longer break without soil under them, and the bamboo shelf acts as a shelf.

- [`d512615`](https://github.com/JSPrismarine/JSPrismarine/commit/d5126159854baaf39bbe07ce155700a173d519b1) Thanks [@filiphsps](https://github.com/filiphsps)! - Keep a cactus flower on any block whose top holds its center or that its override tag names, as Java does, instead of only on soil. A snow layer stays on a full top face, on a full stack of snow, or on a block its survive tag names. A sea pickle or seagrass no longer stands on another of itself.

- [#4067](https://github.com/JSPrismarine/JSPrismarine/pull/4067) [`b624c20`](https://github.com/JSPrismarine/JSPrismarine/commit/b624c2044df936fa45ef884abd16d1e072b25844) Thanks [@filiphsps](https://github.com/filiphsps)! - The weather works on the world, as Java's `ServerLevel.tickPrecipitation` does: each ticking chunk rolls a few times a tick, and at a column that comes up still water a cold biome allows freezes to ice, snow settles and grows to the `max_snow_accumulation_height` game rule while it snows, and a cauldron fills with water in the rain or powder snow in the snow. `@jsprismarine/block-behaviors` adds `rules/precipitation`, with the cauldron's rule and `snowLayerSurvives`.

- [`6357ccc`](https://github.com/JSPrismarine/JSPrismarine/commit/6357ccca90d94cfad984c27c8f7e7ccb40c03cdc) Thanks [@filiphsps](https://github.com/filiphsps)! - Add the `onProjectileHit` block hook and answer it as Java does: a burning projectile lights a candle and a campfire and primes TNT, a fast thrown trident breaks pointed dripstone and a sulfur spike, a projectile that may break blocks breaks a chorus flower, and a projectile rings a bell and amethyst and tips a big dripleaf over.

- [#4129](https://github.com/JSPrismarine/JSPrismarine/pull/4129) [`664438b`](https://github.com/JSPrismarine/JSPrismarine/commit/664438b894b868f1a6ff0ddc5b371cba043acc94) Thanks [@filiphsps](https://github.com/filiphsps)! - Join rails to their neighbors as Java's `RailState` does. A rail placed beside other rails turns to run into them and turns them to run into it: two rails at a right angle make a plain rail curve, and a rail one block higher makes it slope up. Powered, detector and activator rails join the same way but stay straight. A plain rail where three rails meet turns toward the south and the west while a redstone signal reaches it, and back toward the south and the east once none does, when a redstone component beside it changes. A slope breaks when the block holding its high side goes.
  
  A detector rail now checks that it can survive before it powers, tells the rails it joins when its power changes, and looks for a minecart already on it when placed. `WorldActions` has a new optional `isSignalSource`, which a host answers for the redstone components.

- [`9e7dda7`](https://github.com/JSPrismarine/JSPrismarine/commit/9e7dda7323896abc5c86bffcfaf34567da4a02e3) Thanks [@filiphsps](https://github.com/filiphsps)! - Break a crop a ravager walks through while `mobGriefing` holds, as Java does. The block world carries a new optional `mobGriefing` the server answers from the game rule.

- [`806644a`](https://github.com/JSPrismarine/JSPrismarine/commit/806644ad46093c14e57b037ed958df772ab5e608) Thanks [@filiphsps](https://github.com/filiphsps)! - Spill what a hopper, dispenser, dropper or crafter holds when it is broken, and pop a jukebox's record, as Java does.

- [#4042](https://github.com/JSPrismarine/JSPrismarine/pull/4042) [`90736ea`](https://github.com/JSPrismarine/JSPrismarine/commit/90736eac90f67ce7c923ddf0cf12ad01351431ec) Thanks [@filiphsps](https://github.com/filiphsps)! - Play redstone sounds as Java's block classes do. `WorldActions.playSound` takes a volume, a pitch and the player whose click made the sound, and a named sound carries that player as `madeBy` through to `ShownSound`, where the Java presenter leaves it out for that player, as it already did for block sounds. Levers, comparators, pistons, tripwire hooks and a torch burning out play Java's own sound events at Java's volume and pitch, where pistons and burnt-out torches made no sound on either edition and levers and comparators played a click a Java client heard as a menu button. A repeater makes no sound when used, a dispenser no longer clicks as it is powered but clicks four ticks later when it is empty, a note block plays its note the tick after, at its own pitch and only with air above it, and a fence gate opened from the side it faces turns to face away from the player.

- [`60a5236`](https://github.com/JSPrismarine/JSPrismarine/commit/60a523665a405f038116c06e90e2ea9967642226) Thanks [@filiphsps](https://github.com/filiphsps)! - Give scaffolding the distance Java's `ScaffoldingBlock.getDistance` gives it: the distance of scaffolding under it, 0 on a sturdy top face, or one more than the scaffolding beside it.

- [`3272fbc`](https://github.com/JSPrismarine/JSPrismarine/commit/3272fbc67318d88642e754cf719fd4bf66dedc02) Thanks [@filiphsps](https://github.com/filiphsps)! - Hold a shelf mushroom by the wall behind it rather than the ground, and break a big dripleaf standing on a block outside Java's `supports_big_dripleaf` tag, such as stone.

- [`8072a52`](https://github.com/JSPrismarine/JSPrismarine/commit/8072a525264894e0c23e18e634965eafca4f7a1f) Thanks [@filiphsps](https://github.com/filiphsps)! - Apply a dye, a glow ink sac, an ink sac and honeycomb to the face of a sign a player looks at, as Java's `SignApplicator`s do: a dye colors written text and is spent only on a change, a glow ink sac makes it glow and an ink sac takes the glow away, and a waxed sign takes nothing and plays its fail sound. Adds the `rules/sign` entry point, whose record keeps both faces and the wax.

- [#4101](https://github.com/JSPrismarine/JSPrismarine/pull/4101) [`fabd254`](https://github.com/JSPrismarine/JSPrismarine/commit/fabd2549c060a90fb75a72511ddec21c3a2d8d7e) Thanks [@filiphsps](https://github.com/filiphsps)! - Read Java's `Update Sign` as the `editSign` intent, and decode Bedrock's `BlockActorData` into it instead of handling it. The intent's faces are optional, and `editSignText` keeps the text of a face left out, since a Java client sends only the face it edited.

- [`79b8419`](https://github.com/JSPrismarine/JSPrismarine/commit/79b8419baf92f4b1f246a70eea93c8c09c160496) Thanks [@filiphsps](https://github.com/filiphsps)! - Pick berries, light ores and move dragon eggs as Java does. A cave vine with berries gives one glow berry and loses its berries; before, it gave sweet berries and kept them. A ripe sweet berry bush gives two or three berries, and one at its second stage gives one or two. A redstone ore lights when used or stepped on and goes dark on a random tick. A dragon egg moves to air nearby when used.

- [`0d9c597`](https://github.com/JSPrismarine/JSPrismarine/commit/0d9c597c4a51c359308c9b8e9218db7e77c153c5) Thanks [@filiphsps](https://github.com/filiphsps)! - Let a block behavior say how an entity it spawns starts, with the event it spawns with and the way it faces, through `spawnEntity` and the content entity access, and read the time of day with `dayTime`.

- [`7161ad0`](https://github.com/JSPrismarine/JSPrismarine/commit/7161ad0289307d561e4ea9e8e4cbc918e8c5840b) Thanks [@filiphsps](https://github.com/filiphsps)! - Grow pointed dripstone and sulfur spikes on a random tick as Java does: a stalactite hanging from a dripstone block under a water source, or from sulfur, lengthens its tip or grows a stalagmite on the floor below, and tips that meet merge.

- [`aabd50a`](https://github.com/JSPrismarine/JSPrismarine/commit/aabd50ac40485b6a01edd518a08134e28e4df458) Thanks [@filiphsps](https://github.com/filiphsps)! - Update pointed dripstone and sulfur spikes as Java's `updateShape` does: only a change on the side a segment grows from checks its support, and a stalagmite that lost it breaks a tick later instead of at once.

- [`25443af`](https://github.com/JSPrismarine/JSPrismarine/commit/25443af4cde92df0dca4fb3152b2b9ef2d8cce48) Thanks [@filiphsps](https://github.com/filiphsps)! - Break torches, wire, diodes and rails where Java's survival rules break them. A standing torch needs a block below that holds the center of its top face, and a wall torch a sturdy face behind it. Wire needs a sturdy top below or a hopper, and a repeater, comparator or rail a block that holds a rigid block. A sloped rail also needs that of the block on its high side. Before, each needed only a block below that a piston does not pop, so a torch stood on another torch.

- [`607729a`](https://github.com/JSPrismarine/JSPrismarine/commit/607729a0b14ee45ebee0a471bfa103305e92fd94) Thanks [@filiphsps](https://github.com/filiphsps)! - Break either half of tall seagrass when its other half goes, as Java's `DoublePlantBlock` does, instead of leaving the lower half standing as short seagrass.

- [`5b67696`](https://github.com/JSPrismarine/JSPrismarine/commit/5b67696f6a3f1cea0f453082e68b1da50f6c6e96) Thanks [@filiphsps](https://github.com/filiphsps)! - Leave TNT unlit when `tnt_explodes` is off, as Java's `TntBlock.prime` does, instead of lighting it and removing the primed TNT before it explodes. The block world carries a new optional `tntExplodes` the server answers from the rule.

- [`3644077`](https://github.com/JSPrismarine/JSPrismarine/commit/3644077e99595d53a6a47381a3c889e12013687a) Thanks [@filiphsps](https://github.com/filiphsps)! - Give the tripwire the redstone family under its Bedrock name, `trip_wire`, and connect it to the tripwire and hooks beside it when it is placed and when a neighbor changes, as Java's `TripWireBlock` does.

- [`e6f683f`](https://github.com/JSPrismarine/JSPrismarine/commit/e6f683f7d8f23f1ab5d4db45798d3e0b65f46e04) Thanks [@filiphsps](https://github.com/filiphsps)! - Hang a placed vine on the first side nearest the look that holds it, or that the vine above hangs on, as Java's `VineBlock` does.
- Updated dependencies [[`3ed14b2`](https://github.com/JSPrismarine/JSPrismarine/commit/3ed14b290c296fd1616df14f0f1a34cc613a13c7), [`63d4ae2`](https://github.com/JSPrismarine/JSPrismarine/commit/63d4ae27607c1fc9a77e8ee93183eafb737ec190), [`5cb97e9`](https://github.com/JSPrismarine/JSPrismarine/commit/5cb97e94daa518c076694e1ab589169f36de40a7), [`5046e12`](https://github.com/JSPrismarine/JSPrismarine/commit/5046e12946c4f780ce498e685cd9ed799a27d98b), [`31b7472`](https://github.com/JSPrismarine/JSPrismarine/commit/31b7472d6ce32640e9eb7006ecbdc5afa65e1dc3), [`068721f`](https://github.com/JSPrismarine/JSPrismarine/commit/068721f3e0d1cf1a8a2d2f56dc75e11e06de089d), [`1f9e1dc`](https://github.com/JSPrismarine/JSPrismarine/commit/1f9e1dc165fa0e077702fe1be7b1e20127d3edba), [`0f2c186`](https://github.com/JSPrismarine/JSPrismarine/commit/0f2c186a19d9c08ec9ae99b551cb07dfde10bdb2), [`b7b311a`](https://github.com/JSPrismarine/JSPrismarine/commit/b7b311a2c1a3e9692b30fd5fe5ea1694be6a1ad5), [`789ca10`](https://github.com/JSPrismarine/JSPrismarine/commit/789ca10470d301077f848df04bc8700fcd7b88d3), [`b195a6a`](https://github.com/JSPrismarine/JSPrismarine/commit/b195a6ad225881ee1f231276eeaea8c70ee82121), [`07bd99a`](https://github.com/JSPrismarine/JSPrismarine/commit/07bd99a858b4eeb5dfa12716ed86713f43c85122), [`bc4383c`](https://github.com/JSPrismarine/JSPrismarine/commit/bc4383c0c8ccf265fa6625f9a7c67182fdf600b2), [`6321e33`](https://github.com/JSPrismarine/JSPrismarine/commit/6321e33e192dd76c2b6ad589abf9dd78dbbdc68f), [`b8681e4`](https://github.com/JSPrismarine/JSPrismarine/commit/b8681e4290a79cf2c169096c9bd1fa4a9fe05c61), [`65161af`](https://github.com/JSPrismarine/JSPrismarine/commit/65161af0f2b1cbbded9e3ac987f837e142f7ef44), [`34e12d5`](https://github.com/JSPrismarine/JSPrismarine/commit/34e12d5c2666427a3cf59c9cdf810859299ab220), [`60fad86`](https://github.com/JSPrismarine/JSPrismarine/commit/60fad86dd3be58db4ece7f8c79b706f0f0fc54f2), [`4c72ab2`](https://github.com/JSPrismarine/JSPrismarine/commit/4c72ab2b990c3b819c6560ce1a2c3902cb223ca9), [`c993aa5`](https://github.com/JSPrismarine/JSPrismarine/commit/c993aa5e940a8cbdbd1fe51716144a26a5e8dbf2), [`9c630dd`](https://github.com/JSPrismarine/JSPrismarine/commit/9c630dd15d9d69d64553d61d44f6f3d8315c4413), [`8b57cda`](https://github.com/JSPrismarine/JSPrismarine/commit/8b57cdae9d6948ce80fbcc512faa1c520e70e0c7), [`7a8ae5a`](https://github.com/JSPrismarine/JSPrismarine/commit/7a8ae5ab4869aeb957a561ab5b698c334c249bde), [`9dab689`](https://github.com/JSPrismarine/JSPrismarine/commit/9dab68982804727e5e467b148cd60dc6e788adb6), [`124c13a`](https://github.com/JSPrismarine/JSPrismarine/commit/124c13a195bb98eeb8f94b88608111c2937a44a2), [`89ae12e`](https://github.com/JSPrismarine/JSPrismarine/commit/89ae12e4bc77970f3f6233731659db7bb1b94454), [`27a77f1`](https://github.com/JSPrismarine/JSPrismarine/commit/27a77f17540c5a5529c8a8501ac91f69f589885b), [`ce95c84`](https://github.com/JSPrismarine/JSPrismarine/commit/ce95c84e5d7ac22345deb7f9cc95246b5a3960cc), [`b3cfe3e`](https://github.com/JSPrismarine/JSPrismarine/commit/b3cfe3ecaf42867c622c362741f09b29adbc8956), [`6357ccc`](https://github.com/JSPrismarine/JSPrismarine/commit/6357ccca90d94cfad984c27c8f7e7ccb40c03cdc), [`8f1a755`](https://github.com/JSPrismarine/JSPrismarine/commit/8f1a7551bdbe56659f87dc26a06bcfc7e16e3d99), [`3644077`](https://github.com/JSPrismarine/JSPrismarine/commit/3644077e99595d53a6a47381a3c889e12013687a)]:
  - @jsprismarine/mapping@0.28.0
  - @jsprismarine/blocks@0.28.0
  - @jsprismarine/content@0.28.0
  - @jsprismarine/errors@0.28.0
  - @jsprismarine/items@0.28.0
  - @jsprismarine/math@0.28.0
  - @jsprismarine/packs@0.28.0

## 0.27.0

### Minor Changes

- [#3951](https://github.com/JSPrismarine/JSPrismarine/pull/3951) [`47af6b0`](https://github.com/JSPrismarine/JSPrismarine/commit/47af6b0756d09c45f4ab1e2f93ba500c195a2d35) Thanks [@filiphsps](https://github.com/filiphsps)! - Doors, trapdoors, fence gates, buttons and pressure plates play their sounds on Bedrock. The families played named sounds such as `open.door`, which Bedrock does not define, and a pressure plate played none. They now call the new `WorldActions.playBlockSound` with a `BlockSound` such as `door-open` or `pressure-plate-click-on`. The server sends each as the level sound event the pinned Bedrock Dedicated Servers send, with the block's runtime id, so the client plays the block's material, and the player who moved the block hears it too. A mob that opens a door plays the door's sound as well. `WorldActions` gains `playBlockSound`, so a world that implements it needs the method.
  
  The client decodes `LevelSoundEvent`, `PlaySound` and `LevelEvent`, and `ClientWorld.blockAt` reads `UpdateSubChunkBlocks` as well as `UpdateBlock`.

- [#3782](https://github.com/JSPrismarine/JSPrismarine/pull/3782) [`768df7e`](https://github.com/JSPrismarine/JSPrismarine/commit/768df7ef7b681b20c7d517f30d01cf62da463461) Thanks [@filiphsps](https://github.com/filiphsps)! - `portalCreationSite` now builds where Java's `PortalForcer.createPortal` builds. It visits columns in Java's spiral, so of two equally close sites it keeps the one Java keeps, and walks each column down from its `MOTION_BLOCKING` height. `PortalCreationBounds` takes an optional `border`: columns outside it are skipped, and a forced portal is clamped into it. In a dimension too short for a forced portal between y 70 and `maxY - 10`, `portalCreationSite` returns `undefined` instead of a site outside that range, and a trip into such a dimension fails as it does in Java. Callers that read `.at` must handle the `undefined`.
  
  The package also exports `spiralAround`, Java's `BlockPos.spiralAround`.
  
  A `rules/portalVectors` subpath replays the vectors `utils/oracle` records from Java's `createPortal` against the port, for the package's tests and the parity suite.

### Patch Changes

- [#3782](https://github.com/JSPrismarine/JSPrismarine/pull/3782) [`bb89012`](https://github.com/JSPrismarine/JSPrismarine/commit/bb89012a7ba4a3fb062e460adf8a7111055a65da) Thanks [@filiphsps](https://github.com/filiphsps)! - Placed and neighboring attached blocks follow each block's own Java survival rule, through the new optional `WorldActions.isFaceSturdy` and the existing `isSolid`. Signs and banners stand on or hang against a block Java calls solid; ladders, levers, buttons, tripwire hooks, coral fans and floor or wall bells need a sturdy face toward them; lanterns and ceiling bells and hanging signs need a sturdy center. So a sign stands on a sign, a ladder goes against the back of a ladder and a lantern hangs under a lantern, as in Java, and a coral wall fan no longer attaches to a coral fan. A grindstone survives anywhere, as Java's does, and a ceiling hanging sign no longer pops when a block beside it changes.

- [#3864](https://github.com/JSPrismarine/JSPrismarine/pull/3864) [`a4fff88`](https://github.com/JSPrismarine/JSPrismarine/commit/a4fff88a3f605996c49f11f13cf6499098aa85bb) Thanks [@filiphsps](https://github.com/filiphsps)! - Fill and empty buckets in the hand. Picking up water or lava with a bucket used to drop the filled bucket on the ground, and pouring a water or lava bucket out kept the full bucket. The liquid block family no longer answers a bucket or a glass bottle, so the item's own behavior takes the click, and the server now puts a behavior's replacement item in the hand and resends the inventory. The same write-back leaves the empty bucket in the hand after drinking milk. An empty bucket only picks up a source, never a flow.

- [#3864](https://github.com/JSPrismarine/JSPrismarine/pull/3864) [`9b87dd9`](https://github.com/JSPrismarine/JSPrismarine/commit/9b87dd967ec02d3a161a964947f5925577db49be) Thanks [@filiphsps](https://github.com/filiphsps)! - A cauldron swaps the bucket or bottle in the hand instead of dropping one on the ground. Pouring a water bucket into a cauldron used to drop an empty bucket and keep the full one, so every pour gave out a free bucket. An `onPlayerInteract` block hook can now answer `{ consumed: true, heldItemBecomes: '<identifier>' }`: the server turns one of the held item into that item, puts it in the hand when it was the last one, and otherwise adds it to the inventory, or drops it when the inventory is full. A creative player keeps the held item and gets the new one only when the inventory holds none. The cauldron family answers this way for buckets and bottles.

- [#3743](https://github.com/JSPrismarine/JSPrismarine/pull/3743) [`ddbf63c`](https://github.com/JSPrismarine/JSPrismarine/commit/ddbf63cd7d5c971e4ef224f11c72f5227acc5816) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#3758](https://github.com/JSPrismarine/JSPrismarine/pull/3758) [`f71822e`](https://github.com/JSPrismarine/JSPrismarine/commit/f71822e9a631edf44c55b8fbe70dfc9a728e78cc) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#3782](https://github.com/JSPrismarine/JSPrismarine/pull/3782) [`6b56822`](https://github.com/JSPrismarine/JSPrismarine/commit/6b56822dc0cc8c477b3847683fea73b23aabd0d7) Thanks [@filiphsps](https://github.com/filiphsps)! - Leave the fluid behind when the ender dragon breaks through a block, as Java's `EnderDragon.checkWalls` does through `Level.removeBlock`. A waterlogged block, kelp, seagrass or a bubble column becomes a water source, and a water or lava block stays as it is, so it no longer counts as broken. With `mobGriefing` off, a water block is a wall, as in Java.
  
  `GoalWorld.removeBlock` takes a block out the way `Level.removeBlock` does, and the goal world over the entity runtime answers it with the new `removedBlockOf` from `@jsprismarine/block-behaviors/rules/fluid`. `checkDragonWalls` runs Java's `checkWalls` over one box.

- [#3782](https://github.com/JSPrismarine/JSPrismarine/pull/3782) [`315b800`](https://github.com/JSPrismarine/JSPrismarine/commit/315b800d9c0135326c45da6fbfc23a8bcd9813a4) Thanks [@filiphsps](https://github.com/filiphsps)! - Spread water and lava as Java's `FlowingFluid.getSpread` does in the cases found by comparing the port with answers Java computed from the pinned server jar ([#3763](https://github.com/JSPrismarine/JSPrismarine/issues/3763)). Water now takes the place of flowing lava of amount 4, and of shallow lava with lava above it. The slope search no longer flows through a block that holds water, or falls into one, such as a top slab or seagrass. A source between two sources now forms over any block the host calls solid, through the new optional `WorldActions.isSolid`. A host without it keeps the full cube test.

- [#3854](https://github.com/JSPrismarine/JSPrismarine/pull/3854) [`601fb0c`](https://github.com/JSPrismarine/JSPrismarine/commit/601fb0c48b05b83dd9ee708c332a4d38fc8af2f2) Thanks [@filiphsps](https://github.com/filiphsps)! - A form's answer, a book and quill edit and a command block's or a command block minecart's edit are intents, run by `AnswerFormHandler`, `EditBookHandler`, `EditCommandBlockHandler` and `EditCommandMinecartHandler` under `input/handlers/`. Bedrock's `BookEdit` and `CommandBlockUpdate` packets decode into them, replacing their packet handlers, and a Java client's `Edit Book`, `Set Command Block` and `Set Command Minecart` decode into the same ones, which the protocol package now defines. `CommandBlockEdit`'s `customName`, `tickDelay` and `executeOnFirstTick` and `MinecartCommandEdit`'s `customName` are optional, and an edit that leaves one out keeps the block's or the cart's own, since a Java client's screen sends none of them.

- [#3795](https://github.com/JSPrismarine/JSPrismarine/pull/3795) [`1a3a8db`](https://github.com/JSPrismarine/JSPrismarine/commit/1a3a8db5e0d61ed5ad8db60d1de0ddc4d24a04e1) Thanks [@filiphsps](https://github.com/filiphsps)! - Add an optional `components` field to `ItemDrop` for the Java data components no other field holds, such as an armor trim or a dyed color, so a container's slots and a block's drops keep them.

- [#3782](https://github.com/JSPrismarine/JSPrismarine/pull/3782) [`4f18ec7`](https://github.com/JSPrismarine/JSPrismarine/commit/4f18ec7d4c31639e7d8322a966a38c58610dd5bf) Thanks [@filiphsps](https://github.com/filiphsps)! - Place blocks in the state Java's `getStateForPlacement` gives them where the port differed. A player looking exactly between two directions now gets the one Java picks, from Java's sine table. A ceiling hanging sign hangs from one chain under a block without a full underside or for a sneaking placer, and hangs under another hanging sign. A wall hanging sign hangs only from a sturdy face or another wall hanging sign on its axis. A flower bed or leaf litter placed into one of its own kind adds a segment. A big dripleaf continues the facing of the stem it grows on, a small dripleaf needs room for its top, a lantern tries the block it was placed against first, and a crafter, shelf, head or trapdoor placed where redstone power reaches it starts triggered, powered or open. Placed leaves take their distance from the logs beside them, and a standing head's Java rotation follows the placer's yaw. `placedJavaStateOf` returns the Java state a placement picks before it is mapped to Bedrock.

- [#3782](https://github.com/JSPrismarine/JSPrismarine/pull/3782) [`f8044d8`](https://github.com/JSPrismarine/JSPrismarine/commit/f8044d8f49844df5fe0577dbe95a6607c9d4eeb9) Thanks [@filiphsps](https://github.com/filiphsps)! - A new nether portal stands on any floor Java calls solid, read through `WorldActions.isSolid`: it builds on cobwebs and refuses a nether portal block as a floor, as Java's `PortalForcer` does. A host without the hook keeps the push reaction test.

- [#3966](https://github.com/JSPrismarine/JSPrismarine/pull/3966) [`32a0f1f`](https://github.com/JSPrismarine/JSPrismarine/commit/32a0f1fd552bc3934cd7911bc0c1499a718ca8e1) Thanks [@filiphsps](https://github.com/filiphsps)! - Pressure plates follow Java's rules. A stone or polished blackstone plate senses only living entities, so a dropped item or an arrow no longer presses it; wooden and weighted plates still sense every entity. A plate needs a block below whose top face is rigid or holds a post at its center, so placing one on another plate is refused instead of dropping it, and a plate on a fence or a wall stays. `WorldActions` gains an optional `isLivingEntity`, and `@jsprismarine/entities/javaStats` exports `isJavaLivingEntity`, which the server uses to answer it.

- [#3756](https://github.com/JSPrismarine/JSPrismarine/pull/3756) [`bb3b986`](https://github.com/JSPrismarine/JSPrismarine/commit/bb3b98692fcc1214fc7ba880cb338de89c0b242f) Thanks [@filiphsps](https://github.com/filiphsps)! - Fix redstone dust so it connects, fades and turns off the way it does in Java Edition. A wire now reads power from everything but other wires, so a run carries one level less per block and goes dark when its source goes; it used to hold every wire at full strength for good. Dust follows dust one block up or down a step, and it powers only what it points into: a lone dust powers all four sides, and a run powers the blocks off both of its ends. The server also writes the four `redstone_<side>` states, so the client draws each dust connected to its neighbors.
  
  `@jsprismarine/engine-systems` adds `blockSignalToWire`, `wireShapeOf` and `wireConnectingSide`, an optional `wiresSignal` argument on the signal readers, and the `HorizontalDirection`, `WireShape` and `WireSide` types. `@jsprismarine/block-behaviors` adds the optional `redstonePowerToWire` and `redstoneWireShape` world actions.

- [#3782](https://github.com/JSPrismarine/JSPrismarine/pull/3782) [`ba023dd`](https://github.com/JSPrismarine/JSPrismarine/commit/ba023dd0bd9d21ea3bfcd7df2fe46d0424a867aa) Thanks [@filiphsps](https://github.com/filiphsps)! - Place a trapdoor or a lantern into short grass or another block it replaces as Java does. A trapdoor faces away from the placer and takes the top half unless the grass was clicked on top, whichever face was clicked, and a lantern looks for support in the order the placer looks rather than trying the clicked block first. The test harness's `place` takes a `replacingClicked` option.
- Updated dependencies [[`44c0251`](https://github.com/JSPrismarine/JSPrismarine/commit/44c02515fa4810e75de3185001a8490aa7766ebd), [`c836dac`](https://github.com/JSPrismarine/JSPrismarine/commit/c836dac76a41e697fb7c8d1594224cdaf5cdbece), [`edb1160`](https://github.com/JSPrismarine/JSPrismarine/commit/edb116075c62fa251747acaf9d6db80bf1b448c4), [`3a7e94b`](https://github.com/JSPrismarine/JSPrismarine/commit/3a7e94b89acda05d76e99409711ea15afd122c0f), [`d4faaf4`](https://github.com/JSPrismarine/JSPrismarine/commit/d4faaf4250ea34c1f244a7a5047072c7dcff8b6b), [`70924dd`](https://github.com/JSPrismarine/JSPrismarine/commit/70924dd5d70e19c29277b43037fbd3fd977b7f8c), [`17718cc`](https://github.com/JSPrismarine/JSPrismarine/commit/17718cc881c0d491e01c5f35dae0e3b9bf21dc5e), [`47e3a38`](https://github.com/JSPrismarine/JSPrismarine/commit/47e3a389a2f9781fa30d21828bc465bd89e6cfce), [`9b87dd9`](https://github.com/JSPrismarine/JSPrismarine/commit/9b87dd967ec02d3a161a964947f5925577db49be), [`88fc786`](https://github.com/JSPrismarine/JSPrismarine/commit/88fc78645d05b732a620dbfcc6ee2a106950c093), [`ddbf63c`](https://github.com/JSPrismarine/JSPrismarine/commit/ddbf63cd7d5c971e4ef224f11c72f5227acc5816), [`f71822e`](https://github.com/JSPrismarine/JSPrismarine/commit/f71822e9a631edf44c55b8fbe70dfc9a728e78cc), [`ffb86ad`](https://github.com/JSPrismarine/JSPrismarine/commit/ffb86ad9e67431eeb9f1568ea66758a5cbffd050), [`78a7882`](https://github.com/JSPrismarine/JSPrismarine/commit/78a788299aea78261d12c200641934a48ee1e30b), [`cf7fe3c`](https://github.com/JSPrismarine/JSPrismarine/commit/cf7fe3c485a52482dcdbda6da2f822749b256f36), [`99742d8`](https://github.com/JSPrismarine/JSPrismarine/commit/99742d8031c804766ff0f5623039c02f55cbff91), [`457a5e9`](https://github.com/JSPrismarine/JSPrismarine/commit/457a5e91aff5581b80b01fc43d7adf7f5961ed24), [`7756f1c`](https://github.com/JSPrismarine/JSPrismarine/commit/7756f1c349bb40b381252a231d6fd4b6518ae997), [`ce0f038`](https://github.com/JSPrismarine/JSPrismarine/commit/ce0f038e31a3976859d62295b8f04786cdbb0eb3), [`6580502`](https://github.com/JSPrismarine/JSPrismarine/commit/6580502b8aa1bab3091d98d581fd3501d5049b36), [`832bd7b`](https://github.com/JSPrismarine/JSPrismarine/commit/832bd7b2e1237f1cc98622cdcb1c21a3a6d37503), [`68a0e1b`](https://github.com/JSPrismarine/JSPrismarine/commit/68a0e1b820981bab5d69830066d824ca937e1021), [`14aeb2c`](https://github.com/JSPrismarine/JSPrismarine/commit/14aeb2cf0b75913f02907de47112af392f517d53), [`c35144a`](https://github.com/JSPrismarine/JSPrismarine/commit/c35144acb33d5b1a6237c523595df8674e349a0f), [`a72e83e`](https://github.com/JSPrismarine/JSPrismarine/commit/a72e83e86b6a3d1a24fb422c7b835c4c50a84ac3), [`edb0aca`](https://github.com/JSPrismarine/JSPrismarine/commit/edb0aca4ea9cf705456e84948490819691f2da5a), [`9bb0384`](https://github.com/JSPrismarine/JSPrismarine/commit/9bb038416c87b34dfe469e2febe5d0ed8707afb8), [`0cd4ddb`](https://github.com/JSPrismarine/JSPrismarine/commit/0cd4ddb62d4a05f212368dbca7f217a8bb3a7f08), [`37722e2`](https://github.com/JSPrismarine/JSPrismarine/commit/37722e2d12c913328b9dfa9776e70b6300868d5e), [`3080c0f`](https://github.com/JSPrismarine/JSPrismarine/commit/3080c0f9e854591991500c408533b2cf27272ddd), [`dfe4b85`](https://github.com/JSPrismarine/JSPrismarine/commit/dfe4b85f7b9c075988d0231f4fb48e572e332ce1)]:
  - @jsprismarine/errors@0.27.0
  - @jsprismarine/mapping@0.27.0
  - @jsprismarine/blocks@0.27.0
  - @jsprismarine/content@0.27.0
  - @jsprismarine/items@0.27.0

## 0.26.0

### Patch Changes

- [#3687](https://github.com/JSPrismarine/JSPrismarine/pull/3687) [`b2406b9`](https://github.com/JSPrismarine/JSPrismarine/commit/b2406b966f2ffafa7ab2ec5511821b8296d80dd5) Thanks [@filiphsps](https://github.com/filiphsps)! - Break the last blocks that floated without support, as Java does. A sculk vein pops once no face it covers is held, a sulfur spike pops without the block it grows from, as pointed dripstone does, and a bell on a wall pops without that wall. A bubble column now follows the block below it: it drags down over magma, pushes up over soul sand, and turns back into water over anything else.

- [#3709](https://github.com/JSPrismarine/JSPrismarine/pull/3709) [`ec53015`](https://github.com/JSPrismarine/JSPrismarine/commit/ec53015a6a6466cc10c65f7ce3df31238b49ac7b) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#3727](https://github.com/JSPrismarine/JSPrismarine/pull/3727) [`7a60465`](https://github.com/JSPrismarine/JSPrismarine/commit/7a6046552526c1e3140db9d45cae9d62c60fb3c7) Thanks [@filiphsps](https://github.com/filiphsps)! - Place pointed dripstone and sulfur spikes the way Java does. A segment points away from where its placer looks, or the other way when only that side holds it, and the placement is refused with nothing above or below. Segments join into columns that read base, middle, frustum and tip, and two tips that meet merge. A stalactite that loses its ceiling, or the segment it hangs from, now falls with every segment below it and breaks into items where it lands, instead of dropping in place.

- [#3727](https://github.com/JSPrismarine/JSPrismarine/pull/3727) [`caf9c62`](https://github.com/JSPrismarine/JSPrismarine/commit/caf9c62fb12a14400caeecbc2e9b4a916aa30143) Thanks [@filiphsps](https://github.com/filiphsps)! - Say in a placement event whether the placer was sneaking, as Java's `isSecondaryUseActive` does. Pointed dripstone placed by a sneaking player keeps its tip rather than merging with the tip it meets.

- [#3695](https://github.com/JSPrismarine/JSPrismarine/pull/3695) [`6b879ba`](https://github.com/JSPrismarine/JSPrismarine/commit/6b879ba04da81bbc81e3d9652c70c8699d91130f) Thanks [@filiphsps](https://github.com/filiphsps)! - Explorer maps show their marker on a Bedrock client. `LevelView.newMapId` now receives the map to make (a `NewMap`: a position it covers, its zoom and its decorations), which `exploration_map` passes when it falls back to the level. `ItemDrop` gains `mapId`. The mapping gives each of the 16 Java structure locator maps its Bedrock aux value (`EXPLORER_MAP_DATA`), so a buried treasure map is a Treasure Map. `@jsprismarine/protocol` exports `ClientboundMapItemDataPacket`. The server saves each map a level makes (center, scale, dimension and markers, placed as Java's `MapItemSavedData` places them) under the LevelDB key `jsprismarine:maps`, and the structures explorer maps point at under `jsprismarine:structure_references`, both as NBT lists that a provider's `LevelRecords` carry as `maps` and `referencedStructures`; it carries the id on the stack as `map_uuid` in its NBT and its client user data, keeps two maps with different ids in separate slots, and answers `MapInfoRequest` with the map's markers and Java's biome preview. Cartographer trades offer the Bedrock filled map with its id. With `skip_existing_chunks`, a search also passes over the structure it starts in, as Java 26.3's `claimStructureAt` does.

- [#3727](https://github.com/JSPrismarine/JSPrismarine/pull/3727) [`f8b1cac`](https://github.com/JSPrismarine/JSPrismarine/commit/f8b1cac2f609137037c7af19a5326d12769b0168) Thanks [@filiphsps](https://github.com/filiphsps)! - Drop a stalactite as falling block entities, as Java does, rather than moving it a block at a time. Each segment falls in its own state and breaks into its item where it lands, and the tip hurts what it lands on by the column's length, at least 6, for each block fallen, up to 40. A falling block's spawn data can now give the state it lands in (`states`), break it into its item wherever it lands (`breaks_on_landing`) and set its own damage (`hurts`).

- [#3727](https://github.com/JSPrismarine/JSPrismarine/pull/3727) [`77e30b0`](https://github.com/JSPrismarine/JSPrismarine/commit/77e30b0972c989b4ab0b9745b11b982b41271c68) Thanks [@filiphsps](https://github.com/filiphsps)! - Place blocks in the state Java's `getStateForPlacement` gives them. A player's placement now turns ladders, buttons, levers, grindstones, bells, hoppers, dispensers, droppers, observers, barrels, command blocks, the crafter, end rods, lightning rods, amethyst buds, cocoa, tripwire hooks, beds, anvils, repeaters, comparators, carved pumpkins, glazed terracotta, looms, stonecutters, lecterns, beehives, chiseled bookshelves, vaults, shelves, dripleaves, flower beds and leaf litter the way Java does. Signs, banners, heads, coral fans and hanging signs go on a wall as their wall variant, standing signs and banners turn toward the placer, a standing head keeps its rotation in its block entity, placed leaves are persistent, and a placement Java refuses, such as a button with nothing to hold it or a bed with no room for its head, is refused. A bed now finds its other half the way it faces rather than always north or south.

- [#3727](https://github.com/JSPrismarine/JSPrismarine/pull/3727) [`e7b3e04`](https://github.com/JSPrismarine/JSPrismarine/commit/e7b3e0405d6c46c29a3a911f65b0fbbe806edab6) Thanks [@filiphsps](https://github.com/filiphsps)! - Hang a lantern placed by a player looking up at a block that can hold it, as Java does, and refuse a lantern with nothing above or below it.

- [#3727](https://github.com/JSPrismarine/JSPrismarine/pull/3727) [`064e465`](https://github.com/JSPrismarine/JSPrismarine/commit/064e4656517e009a6522ae3096d7970a37724ec9) Thanks [@filiphsps](https://github.com/filiphsps)! - Sneaking with any item in either hand now uses the item rather than the block, as Java does, so a sneaking player holding a stick no longer opens a chest. A placed chest joins a chest to its side only when both face the same way, and a sneaking placer joins only the chest whose side they clicked, turning to match it, or none.
- Updated dependencies [[`b2406b9`](https://github.com/JSPrismarine/JSPrismarine/commit/b2406b966f2ffafa7ab2ec5511821b8296d80dd5), [`ec53015`](https://github.com/JSPrismarine/JSPrismarine/commit/ec53015a6a6466cc10c65f7ce3df31238b49ac7b), [`caf9c62`](https://github.com/JSPrismarine/JSPrismarine/commit/caf9c62fb12a14400caeecbc2e9b4a916aa30143), [`6b879ba`](https://github.com/JSPrismarine/JSPrismarine/commit/6b879ba04da81bbc81e3d9652c70c8699d91130f), [`42d89cb`](https://github.com/JSPrismarine/JSPrismarine/commit/42d89cb12a2d727d59651fb0b3799e39bc9871bd), [`ea601a5`](https://github.com/JSPrismarine/JSPrismarine/commit/ea601a5497b38b1357c3c83d23e202921ef5b698)]:
  - @jsprismarine/blocks@0.26.0
  - @jsprismarine/content@0.26.0
  - @jsprismarine/errors@0.26.0
  - @jsprismarine/items@0.26.0
  - @jsprismarine/mapping@0.26.0

## 0.25.0

### Patch Changes

- [#3656](https://github.com/JSPrismarine/JSPrismarine/pull/3656) [`d8c99ac`](https://github.com/JSPrismarine/JSPrismarine/commit/d8c99ace8564fd624413a972103b4e057a4a916f) Thanks [@filiphsps](https://github.com/filiphsps)! - Command blocks keep the command a player sets and run it. An operator in creative mode opens a command block's screen, and the edit is stored in the block's `CommandBlock` block entity, under Bedrock's own tags. An impulse block runs on the rising edge of redstone power, a repeating block runs every tick while powered or always active, and the chain blocks in front of a block that ran follow it, with conditional blocks reading the success of the block behind them. Bedrock's tick delay and "execute on first tick" apply, and a comparator reads a block's success count. The `commandblocksenabled` game rule turns them off.
  
  A command block minecart keeps a command it is given and runs it, as the cart, every four ticks over a powered activator rail, as Java's does. Its screen does not show the stored command yet ([#3655](https://github.com/JSPrismarine/JSPrismarine/issues/3655)).
  
  `@jsprismarine/block-behaviors` adds the `jsprismarine:command_block` family and an optional `WorldActions.runCommand`. A `CommandSource` can carry a `name` that `/say` and `/me` speak as when it has no entity.
- Updated dependencies [[`dda9dbe`](https://github.com/JSPrismarine/JSPrismarine/commit/dda9dbe5ebfdcdc338e37bf24ae8fe561c9308bb), [`d8c99ac`](https://github.com/JSPrismarine/JSPrismarine/commit/d8c99ace8564fd624413a972103b4e057a4a916f), [`2132959`](https://github.com/JSPrismarine/JSPrismarine/commit/2132959244601c90055b091a4273a008eadf0f3d), [`d4adb53`](https://github.com/JSPrismarine/JSPrismarine/commit/d4adb5381a368d2076a0648ce2522c12cf72ab48), [`27c272f`](https://github.com/JSPrismarine/JSPrismarine/commit/27c272f90af03738b7fd9778e2bddea955fe9cb6), [`d1e9714`](https://github.com/JSPrismarine/JSPrismarine/commit/d1e97142dcfdab12f895719eca9bcbee78346c9a), [`47aad59`](https://github.com/JSPrismarine/JSPrismarine/commit/47aad598440fd81e5177c60ffeb49972ce697960), [`fc513cf`](https://github.com/JSPrismarine/JSPrismarine/commit/fc513cf74a16caf6f9da30f3323b094c519d1043), [`253f214`](https://github.com/JSPrismarine/JSPrismarine/commit/253f214c096cad79e6f53cd8a88a828b262af315), [`c053dfc`](https://github.com/JSPrismarine/JSPrismarine/commit/c053dfcdd32006386469c31b8448cdfa33b9333f), [`239659a`](https://github.com/JSPrismarine/JSPrismarine/commit/239659a6927aa7f2b713ad994fe92fab0f2cece9), [`fea2fcd`](https://github.com/JSPrismarine/JSPrismarine/commit/fea2fcd1d4424bf4c766ba996e9eb0ceb742310a), [`055b1ca`](https://github.com/JSPrismarine/JSPrismarine/commit/055b1ca984f47515b42af6109ea88a7ec7b4d451), [`f76f4f2`](https://github.com/JSPrismarine/JSPrismarine/commit/f76f4f25eb0449327fcc06b46797588a0b6879ff), [`c6fc056`](https://github.com/JSPrismarine/JSPrismarine/commit/c6fc056233588d453bcb33febae92189ecfc8b4b)]:
  - @jsprismarine/errors@0.25.0
  - @jsprismarine/blocks@0.25.0
  - @jsprismarine/content@0.25.0
  - @jsprismarine/items@0.25.0
  - @jsprismarine/mapping@0.25.0

## 0.24.0

### Patch Changes

- [`6913cc7`](https://github.com/JSPrismarine/JSPrismarine/commit/6913cc7485bcbd990b7966459cead818f57b5be3) Thanks [@filiphsps](https://github.com/filiphsps)! - Pop cocoa without the jungle log it faces, a tripwire hook without the wall behind it, a grindstone without the floor, ceiling or wall it is attached to, and a standing or hanging bell without its floor or ceiling, as their Java classes' `canSurvive` asks.

- [`f60848b`](https://github.com/JSPrismarine/JSPrismarine/commit/f60848bcfa396c2070d18a7f9324e08b92b909e5) Thanks [@filiphsps](https://github.com/filiphsps)! - Pop candles and candle cakes with nothing underneath, as Java's `CandleBlock` and `CandleCakeBlock` do, and give copper torches and copper lanterns the torch and lantern families, so they need the block they stand or hang on like any torch or lantern while the lantern family still weathers, waxes and scrapes them.

- [`3b6f795`](https://github.com/JSPrismarine/JSPrismarine/commit/3b6f795889b71faf6d2925eba249d4c27d2d045c) Thanks [@filiphsps](https://github.com/filiphsps)! - Roll a composter's chance from the `context_int_provider` Java's `minecraft:compostable` names, rather than a table of chances that had Java's names shifted: a medium item now lands 65 times in 100 rather than 50, and the 25 low-medium, medium-high and always-add-one items compost at all.

- [`eead130`](https://github.com/JSPrismarine/JSPrismarine/commit/eead130646ab1291d0879fc36bade86fa02e8912) Thanks [@filiphsps](https://github.com/filiphsps)! - Pop a coral plant or fan, dead or alive, with nothing solid below it, and a coral wall fan without the wall behind it, as Java's coral blocks need.

- [`ac2873c`](https://github.com/JSPrismarine/JSPrismarine/commit/ac2873c5186442ef50fe47ff12ced73da31aeb4e) Thanks [@filiphsps](https://github.com/filiphsps)! - Remove a piston head without its piston behind it, and pop pale hanging moss with neither more moss nor a block above it, as Java's `PistonHeadBlock` and `HangingMossBlock` do.

- [`9c4bd38`](https://github.com/JSPrismarine/JSPrismarine/commit/9c4bd38bc8532b277ae4eea0b75923ad81993c05) Thanks [@filiphsps](https://github.com/filiphsps)! - Pop a lily pad or frogspawn off anything but water (a lily pad also stays on ice), and a comparator without a block below it, as Java's `WaterlilyBlock`, `FrogspawnBlock` and `DiodeBlock` need. Bedrock's `waterlily` and `frog_spawn` now take the flora family.

- [`8872949`](https://github.com/JSPrismarine/JSPrismarine/commit/8872949a2f5e4e9293bdbc5c04c45796d12c26bc) Thanks [@filiphsps](https://github.com/filiphsps)! - Turn every pillar block to the axis of the face it is placed against, as Java's `RotatedPillarBlock` does, not only logs, wood, stems and hyphae: basalt, polished basalt, deepslate, bone blocks, hay bales, bamboo blocks, purpur and quartz pillars, chains, froglights and muddy mangrove roots now lie sideways when placed against a side.

- [`8a41ef4`](https://github.com/JSPrismarine/JSPrismarine/commit/8a41ef432e4274717875eb8bf010cff00ef435ea) Thanks [@filiphsps](https://github.com/filiphsps)! - Follow Java's piston on two rules: a retracted piston or sticky piston is pushed like any block, and a block that never breaks (an end portal frame, a light block, a command block) cannot be moved, which the vanilla overlay now marks immovable from its hardness rather than for bedrock alone.

- [#3562](https://github.com/JSPrismarine/JSPrismarine/pull/3562) [`c769189`](https://github.com/JSPrismarine/JSPrismarine/commit/c769189072d249ccc528900df092302793ba747a) Thanks [@filiphsps](https://github.com/filiphsps)! - Tell a block when an entity moves into it. The entity runtime runs `onStepOn` on each block a body's box moves into, as Java's `Entity.checkInsideBlocks` calls `entityInside`, so a pressure plate a player or a mob stands on now powers. A detector rail powers while a minecart is on it, rechecks every second and releases once it has gone, and strongly powers the block below it, as Java's `DetectorRailBlock` does. A sculk shrieker shrieks for a player alone and a sculk sensor ignores the warden, and lava leaves the stacks in it to burn at Java's pace.
- Updated dependencies [[`54ae4dd`](https://github.com/JSPrismarine/JSPrismarine/commit/54ae4dd998002a49935182a1c32a301a9c9a1c3a), [`f60848b`](https://github.com/JSPrismarine/JSPrismarine/commit/f60848bcfa396c2070d18a7f9324e08b92b909e5), [`1f3b347`](https://github.com/JSPrismarine/JSPrismarine/commit/1f3b347d94e934767993eb3506a412b01d334a0b), [`3c19f11`](https://github.com/JSPrismarine/JSPrismarine/commit/3c19f11b712b228563d7af7fc5f6df6995726fe3), [`6365a56`](https://github.com/JSPrismarine/JSPrismarine/commit/6365a5628a161352be1466954f0fba67ebb555b9), [`f4eb592`](https://github.com/JSPrismarine/JSPrismarine/commit/f4eb5921862accbb5e07749c38bd1c63495587a0), [`a19ba96`](https://github.com/JSPrismarine/JSPrismarine/commit/a19ba968ae53bd5c34c9515227a9d08ff7c69e33), [`a64ab41`](https://github.com/JSPrismarine/JSPrismarine/commit/a64ab41bf639ffb0144117810600a4abf306a850), [`f601458`](https://github.com/JSPrismarine/JSPrismarine/commit/f601458356766013707b4b0253ff534d73c8ce68), [`9c4bd38`](https://github.com/JSPrismarine/JSPrismarine/commit/9c4bd38bc8532b277ae4eea0b75923ad81993c05), [`05f03f7`](https://github.com/JSPrismarine/JSPrismarine/commit/05f03f78e186000a5e76cc34894a61a384ca5333), [`02d9cb6`](https://github.com/JSPrismarine/JSPrismarine/commit/02d9cb69d53cf22a406dd86e95f08b2bbc48eb5c), [`a29ff83`](https://github.com/JSPrismarine/JSPrismarine/commit/a29ff83b2e5fb9d3cedabc980c4001c5baba4bb5), [`2272a78`](https://github.com/JSPrismarine/JSPrismarine/commit/2272a78ffd0754e8efff802bc7040cb17c7bdf7a), [`8a41ef4`](https://github.com/JSPrismarine/JSPrismarine/commit/8a41ef432e4274717875eb8bf010cff00ef435ea), [`b30a127`](https://github.com/JSPrismarine/JSPrismarine/commit/b30a1272d2d0ebee7e6c73c69d6b2c87ba06e9fa), [`64126de`](https://github.com/JSPrismarine/JSPrismarine/commit/64126de681d7b3cfad3f415a3dfa3e5e50afa6ca), [`cce50d8`](https://github.com/JSPrismarine/JSPrismarine/commit/cce50d8d16917a3ad6843be08c35e15af5aab7c4), [`905abae`](https://github.com/JSPrismarine/JSPrismarine/commit/905abaebe028a49444dbfd35dbf794fad9b2dc22), [`e515b52`](https://github.com/JSPrismarine/JSPrismarine/commit/e515b52206a0e9ce6223c860ab6bcb0da6483643)]:
  - @jsprismarine/errors@0.24.0
  - @jsprismarine/blocks@0.24.0
  - @jsprismarine/items@0.24.0
  - @jsprismarine/mapping@0.24.0
  - @jsprismarine/content@0.24.0

## 0.23.2

### Patch Changes

- Updated dependencies [[`5f48cd1`](https://github.com/JSPrismarine/JSPrismarine/commit/5f48cd10e4ca5b53ef19ebd214b70b1de18acca9)]:
  - @jsprismarine/errors@0.23.2
  - @jsprismarine/blocks@0.23.2
  - @jsprismarine/content@0.23.2
  - @jsprismarine/mapping@0.23.2

## 0.23.1

### Patch Changes

- Updated dependencies [[`fd86ce8`](https://github.com/JSPrismarine/JSPrismarine/commit/fd86ce879e71bb55a64d0b7fd379a2016c8a3d9f), [`8876fae`](https://github.com/JSPrismarine/JSPrismarine/commit/8876faec0d0cbd4232446e5081338461e420450e)]:
  - @jsprismarine/blocks@0.23.1
  - @jsprismarine/errors@0.23.1
  - @jsprismarine/mapping@0.23.1
  - @jsprismarine/content@0.23.1

## 0.23.0

### Minor Changes

- [#3270](https://github.com/JSPrismarine/JSPrismarine/pull/3270) [`5d2fb0e`](https://github.com/JSPrismarine/JSPrismarine/commit/5d2fb0eb3730e59260a09e60c130e57e5fdb099c) Thanks [@filiphsps](https://github.com/filiphsps)! - Replace the `"./*"` pattern in each export map with an entry for each module another package or the docs import, as ADR 0010 asks. A deep import of any other module no longer resolves. Import it from the package root, or ask for the module to be exported.

### Patch Changes

- [#3218](https://github.com/JSPrismarine/JSPrismarine/pull/3218) [`e8b329d`](https://github.com/JSPrismarine/JSPrismarine/commit/e8b329d3470a38fe4af4a6bbcebba991e599178d) Thanks [@filiphsps](https://github.com/filiphsps)! - A family can implement `beforeOnPlayerPlace`.

- [`1d022c3`](https://github.com/JSPrismarine/JSPrismarine/commit/1d022c3a59a1d33b6498f96c0aa755d85b252a19) Thanks [@filiphsps](https://github.com/filiphsps)! - A block hook's `HookBlock` carries the name of the level the block is in, and `BlockWorld.at` takes it, so a block family that runs in a second level (a torch losing its support, a scheduled tick, a random tick, a redstone update) reads and writes that level instead of the default level's world of the same dimension.

- [#3461](https://github.com/JSPrismarine/JSPrismarine/pull/3461) [`b31164b`](https://github.com/JSPrismarine/JSPrismarine/commit/b31164b5d01deafb7c72e65b24cb8ab474513217) Thanks [@filiphsps](https://github.com/filiphsps)! - Keep what a stack may be placed on and may break, whether it is kept on death, its lock and its script dynamic properties when it sits in a block container, so a chest saves them to disk under Bedrock's own tags and a script reads back what it wrote to a `ContainerSlot`. `ItemDrop` gains the optional `canPlaceOn`, `canDestroy`, `keepOnDeath`, `lockMode` and `dynamicProperties` fields.

- [#3241](https://github.com/JSPrismarine/JSPrismarine/pull/3241) [`b41035b`](https://github.com/JSPrismarine/JSPrismarine/commit/b41035be9b61570008b3405aa169418b19081915) Thanks [@filiphsps](https://github.com/filiphsps)! - Errors carry a stable code and a link to their entry in the error reference at https://jsprismarine.dev/errors/, from their catalog in `@jsprismarine/errors`. Messages are unchanged.

- [#3466](https://github.com/JSPrismarine/JSPrismarine/pull/3466) [`14e71bb`](https://github.com/JSPrismarine/JSPrismarine/commit/14e71bb4606e91ca6a57c6f274678f933252d0af) Thanks [@filiphsps](https://github.com/filiphsps)! - Let a fluid pass between two blocks only where their collision shapes leave the face between them open, as Java's `FlowingFluid.canPassThroughWall` does, so a waterlogged bottom slab no longer lets its water out of its floor. `@jsprismarine/blocks/geometry` adds `mergedFaceOccludes` and `faceOccludesIn`, and `WorldActions` an optional `faceOccludes` hook.

- [#3406](https://github.com/JSPrismarine/JSPrismarine/pull/3406) [`7d4b465`](https://github.com/JSPrismarine/JSPrismarine/commit/7d4b465e4f7e24c9c3e2e18c32086c59557de8d6) Thanks [@filiphsps](https://github.com/filiphsps)! - A fluid's slope search asks the host about each block once and answers a branch it reaches again by another path from the first time. On flat ground a water source's spread made 513 host queries about its 126 cells, and now makes 121.

- [#3344](https://github.com/JSPrismarine/JSPrismarine/pull/3344) [`9098b91`](https://github.com/JSPrismarine/JSPrismarine/commit/9098b9181ac504440647cd44f6e73e0f2892985b) Thanks [@filiphsps](https://github.com/filiphsps)! - Spread grass and mycelium as Java's `SpreadingSnowyBlock` does: in light 9 or more above it, a block makes four attempts at a random block up to one across, three below or one above, and spreads onto dirt that could carry grass and has no water above it. It dies under an opaque block or a water source, a waterlogged block's water included, and lives under a single snow layer. It used to try only its six face neighbors, at 1/4 each in light 4.

- [#3344](https://github.com/JSPrismarine/JSPrismarine/pull/3344) [`addad53`](https://github.com/JSPrismarine/JSPrismarine/commit/addad53183d32419edee40fc2ffb74d708fe49b4) Thanks [@filiphsps](https://github.com/filiphsps)! - Grow a planted mangrove propagule into a mangrove tree on a random tick in the light, and age a hanging one every random tick whatever the light, as Java's `MangrovePropaguleBlock` does. A propagule used to count up its stage and never grow. A sapling or propagule whose trunk has anything but air in its way does not grow, so a block above it is never overwritten.

- [#3364](https://github.com/JSPrismarine/JSPrismarine/pull/3364) [`2e2b61b`](https://github.com/JSPrismarine/JSPrismarine/commit/2e2b61b272cac241dc765cc46c841828e1a89beb) Thanks [@filiphsps](https://github.com/filiphsps)! - Keep twisting and weeping vines in the climbing family, which grows them on a random tick, so a fall into them costs nothing again, as Java's `minecraft:climbable` tag has it. Moving them to the crop family to grow them had taken them out of the climbing family, and a fall into one hurt.

- [#3344](https://github.com/JSPrismarine/JSPrismarine/pull/3344) [`a7591d2`](https://github.com/JSPrismarine/JSPrismarine/commit/a7591d22bc0489db3499fc7dbe3a0c6d3537b354) Thanks [@filiphsps](https://github.com/filiphsps)! - Grow twisting vines up and weeping vines down on a random tick, as Java's `TwistingVinesBlock` and `WeepingVinesBlock` do: a head younger than 25 grows one block into air at 0.1 a tick, one year older. They used to stay the length they generated at. Both now belong to the `jsprismarine:crop` family with the cave vines, rather than `jsprismarine:climbing`, which keeps ladders, chains and scaffolding off the random ticks. A twisting vine pops without a block below it and a weeping vine without one above.

- [#3218](https://github.com/JSPrismarine/JSPrismarine/pull/3218) [`0792e2a`](https://github.com/JSPrismarine/JSPrismarine/commit/0792e2a7e6e5e98729b80df412262fd549ea3cb9) Thanks [@filiphsps](https://github.com/filiphsps)! - Behavior pack scripts hear most of the remaining `world.afterEvents` and `world.beforeEvents` of `@minecraft/server`: a player's block placement, game mode change, change of dimension, emote, button input, input mode, hotbar slot, inventory changes, cursor, crafting, mining, arm swing, item use stages, dropped and picked-up stacks, containers opened and closed, name tags and script messages; an entity's load and removal, melee hits, projectile hits, status effects, heals, health changes, taming and data-driven events; explosions and the blocks they clear, game rule changes, and pistons, levers, buttons and pressure plates. The before-events run as guards of their actions and can cancel them or change what they allow, such as an effect's duration, a blow's damage, a heal's amount, a game mode or the blocks a blast clears. Each subscriber's options pick the events it gets. Block custom components get `onStepOn`, `onEntityFallOn`, `onEntity`, `onRedstoneUpdate` and `onBlockStateChange`.
  
  The server raises a kernel event for each of these, which plugins can listen to as well: `playerPlaceBlock` and `playerBlockPlaced`, `playerGamemodeChanged`, `playerDimensionChanged`, `entityRemove` and `entityRemoved`, `entityEffectAdd` and `entityEffectAdded`, `entityHeal`, `entityHealed` and `entityHealthChanged`, `explosion` and `exploded`, and the rest that `docs/guide/extending.md` lists. `playerSetGamemode`'s mode is writable.
  
  For code that embeds these packages: `ScriptWorld` has an optional `guardGameEvents`, `ScriptWorldEvent` has a `game` variant, engine-systems' `ExplosionOptions` takes a `guard`, entities' `EntityEnvironment` takes `eventApplied`, block-behaviors' `WorldActions` takes `redstoneActivated`, and protocol exports `ScriptMessagePacket`.

- [#3472](https://github.com/JSPrismarine/JSPrismarine/pull/3472) [`fbf983a`](https://github.com/JSPrismarine/JSPrismarine/commit/fbf983a60e3de35f101b1cf231c375a54efa7032) Thanks [@filiphsps](https://github.com/filiphsps)! - Waterlog a block that a water source spreads into, as Java's `SimpleWaterloggedBlock.placeLiquid` does, under the default `fluid-replacement: java` rule, and send a waterlogged block's water to clients on the liquid layer. `WorldActions` gains optional `setLiquid` and `holdsWater` hooks.
- Updated dependencies [[`60edd7a`](https://github.com/JSPrismarine/JSPrismarine/commit/60edd7a1234650367fe5c2406ee402641be33ed9), [`bf419b8`](https://github.com/JSPrismarine/JSPrismarine/commit/bf419b82bfea52c095ca09b02c1c4ac955ac1d0a), [`1d022c3`](https://github.com/JSPrismarine/JSPrismarine/commit/1d022c3a59a1d33b6498f96c0aa755d85b252a19), [`9601250`](https://github.com/JSPrismarine/JSPrismarine/commit/9601250aea5e3639b3c1a7b5371eda1d1d3e0daf), [`e8b329d`](https://github.com/JSPrismarine/JSPrismarine/commit/e8b329d3470a38fe4af4a6bbcebba991e599178d), [`c8e1685`](https://github.com/JSPrismarine/JSPrismarine/commit/c8e1685ae8316255d39674af9d00ac8d778f674d), [`b41035b`](https://github.com/JSPrismarine/JSPrismarine/commit/b41035be9b61570008b3405aa169418b19081915), [`b41035b`](https://github.com/JSPrismarine/JSPrismarine/commit/b41035be9b61570008b3405aa169418b19081915), [`4bda824`](https://github.com/JSPrismarine/JSPrismarine/commit/4bda8241a8631da2d205133c85fd361871d6cf61), [`7e2e6f3`](https://github.com/JSPrismarine/JSPrismarine/commit/7e2e6f3cff1f20a11a3f59aac94c68a33fa71a35), [`3e71a8d`](https://github.com/JSPrismarine/JSPrismarine/commit/3e71a8dd75bd0a97e0f8587666f60f160844ff0b), [`586269e`](https://github.com/JSPrismarine/JSPrismarine/commit/586269e324cddfe57caf4206f387895cda6d479f), [`5d2fb0e`](https://github.com/JSPrismarine/JSPrismarine/commit/5d2fb0eb3730e59260a09e60c130e57e5fdb099c), [`14e71bb`](https://github.com/JSPrismarine/JSPrismarine/commit/14e71bb4606e91ca6a57c6f274678f933252d0af), [`936970c`](https://github.com/JSPrismarine/JSPrismarine/commit/936970c04f98b392e4b753f3c89224da3d03cb49), [`57caf26`](https://github.com/JSPrismarine/JSPrismarine/commit/57caf2632f92e5da55ce6eedc4eb0be3d66190d4), [`4b590cf`](https://github.com/JSPrismarine/JSPrismarine/commit/4b590cf6c529d17d8df20d8eab9b2157dc213a19), [`349a814`](https://github.com/JSPrismarine/JSPrismarine/commit/349a81448bfc8be2f901efe14527b8c9334f11eb), [`2dd8ff2`](https://github.com/JSPrismarine/JSPrismarine/commit/2dd8ff2fda5afab035cae34e1542c73443cfeb3b), [`2d461cb`](https://github.com/JSPrismarine/JSPrismarine/commit/2d461cbe0f493a6482b19ba298df277fb95cf4bb), [`4d92994`](https://github.com/JSPrismarine/JSPrismarine/commit/4d929943617a9cd77d55fb8b2cdd6343665152b4), [`c1f1339`](https://github.com/JSPrismarine/JSPrismarine/commit/c1f1339aea746b7a86016ba68739517049d8967e), [`56200a6`](https://github.com/JSPrismarine/JSPrismarine/commit/56200a61535d916f0c41a11d077752b194e4c08b), [`2e2b61b`](https://github.com/JSPrismarine/JSPrismarine/commit/2e2b61b272cac241dc765cc46c841828e1a89beb), [`a7591d2`](https://github.com/JSPrismarine/JSPrismarine/commit/a7591d22bc0489db3499fc7dbe3a0c6d3537b354), [`c500335`](https://github.com/JSPrismarine/JSPrismarine/commit/c5003358e3a7199593c6ddcdbe4bdf63f8c29fac), [`e090dd7`](https://github.com/JSPrismarine/JSPrismarine/commit/e090dd75379edbfc415d84925e48af29aaa4864e), [`6e758f9`](https://github.com/JSPrismarine/JSPrismarine/commit/6e758f9de80c357c12d992bf473f1bdac86fb274), [`93a1b61`](https://github.com/JSPrismarine/JSPrismarine/commit/93a1b610493f401c4ac62881f70b3dee8c882f33), [`e1c982e`](https://github.com/JSPrismarine/JSPrismarine/commit/e1c982eeed0dfd682b5680c45c69159e21fd9ec0), [`9579362`](https://github.com/JSPrismarine/JSPrismarine/commit/9579362b4070e246d6300d2f4e2dca2ab4715124), [`f18ef7c`](https://github.com/JSPrismarine/JSPrismarine/commit/f18ef7c595f58a267b5371baab96390d0282616d), [`cf88d2f`](https://github.com/JSPrismarine/JSPrismarine/commit/cf88d2f8c2184bd4e116db888d4528fa27f5338d), [`d6c69e4`](https://github.com/JSPrismarine/JSPrismarine/commit/d6c69e43051eb091f0b4a17c0f33799f5944caf3), [`0792e2a`](https://github.com/JSPrismarine/JSPrismarine/commit/0792e2a7e6e5e98729b80df412262fd549ea3cb9), [`1c3be54`](https://github.com/JSPrismarine/JSPrismarine/commit/1c3be5465a2865072ac0f16b4848ee0cd9b6b13a), [`db04d85`](https://github.com/JSPrismarine/JSPrismarine/commit/db04d8520c1d43b88196c14229f36f5c8e71f3c1)]:
  - @jsprismarine/errors@0.23.0
  - @jsprismarine/blocks@0.23.0
  - @jsprismarine/content@0.23.0
  - @jsprismarine/mapping@0.23.0

## 0.22.0

### Patch Changes

- [#3229](https://github.com/JSPrismarine/JSPrismarine/pull/3229) [`55b53b6`](https://github.com/JSPrismarine/JSPrismarine/commit/55b53b658df9d1b873378150cfc64b998571917c) Thanks [@filiphsps](https://github.com/filiphsps)! - A bell a player strikes or redstone powers now rings for the entities around it, as Java's `BellBlockEntity` does: every villager within 32 blocks remembers it heard the bell and runs to hide. Block worlds gain an optional `ringBell`, and the content entity access an optional `ringBell`, which the entity runtime answers.

- [#3084](https://github.com/JSPrismarine/JSPrismarine/pull/3084) [`e3d203b`](https://github.com/JSPrismarine/JSPrismarine/commit/e3d203bb7d9629039d52350284e8cb1b314537f6) Thanks [@filiphsps](https://github.com/filiphsps)! - Add the `fluid-replacement` setting, which picks the edition that decides what flowing water and lava destroy. `java`, the default, follows Java 26.3's `FlowingFluid.canHoldFluid`: a fluid washes away what `#minecraft:washed_away_by_fluids` lists and keeps out of every waterloggable block, so a big dripleaf or sugar cane stays standing. `bedrock` keeps the previous behavior, each block's Bedrock `liquidReactionOnTouch`. `@jsprismarine/block-behaviors` gains `WorldActions.liquidReactionOf`, through which a host answers by its rule.

- [#3084](https://github.com/JSPrismarine/JSPrismarine/pull/3084) [`2f037fe`](https://github.com/JSPrismarine/JSPrismarine/commit/2f037fe80b088db870ccccc7d16bf6c0e098fe71) Thanks [@filiphsps](https://github.com/filiphsps)! - Read each cell of a fluid's slope search once, as Java's `FlowingFluid.getSpread` does. The search revisited the same cells and read the world again each time: a water source spreading on flat ground made 1979 block reads for 126 cells, and now makes 136.

- [#3084](https://github.com/JSPrismarine/JSPrismarine/pull/3084) [`f157163`](https://github.com/JSPrismarine/JSPrismarine/commit/f157163a0251bafa6d91f786a21eb9168e9ef74a) Thanks [@filiphsps](https://github.com/filiphsps)! - Let a falling block move only into the space Java's `FallingBlock.isFree` allows: air, fire, a liquid or a replaceable block. Gravel used to fall into, and destroy, any block a piston would pop, such as the moss block under it, which stripped lush caves as their gravel settled.

- [#3084](https://github.com/JSPrismarine/JSPrismarine/pull/3084) [`536e660`](https://github.com/JSPrismarine/JSPrismarine/commit/536e66006c0e97fc3568ac13182cccf6590019a1) Thanks [@filiphsps](https://github.com/filiphsps)! - Grow cave vines and kelp from their heads, as Java's `GrowingPlantHeadBlock` does. A random tick used to advance the age of every segment in place, so a cave and its vines wrote block states thousands of times a minute without growing anything. Now only a head younger than 25 grows, one block down into air for cave vines (berries at 0.11) and up into water for kelp, at Java's 0.1 and 0.14.

- [`a2bfa09`](https://github.com/JSPrismarine/JSPrismarine/commit/a2bfa0936ca918e7f0b5300d8554b9edf74d596d) Thanks [@filiphsps](https://github.com/filiphsps)! - A brown or red mushroom now survives a neighbor update the way Java's `MushroomBlock.canSurvive` decides: on mycelium, podzol or nylium in any light, and on any other full, opaque block in light below 13. It used to need vegetation soil, so a cave mushroom on stone broke the first time a block next to it changed.

- [#3229](https://github.com/JSPrismarine/JSPrismarine/pull/3229) [`34738b0`](https://github.com/JSPrismarine/JSPrismarine/commit/34738b0cd119c2c6c0f53e2b93931c40b0361b09) Thanks [@filiphsps](https://github.com/filiphsps)! - Let an extending piston carry the entities standing where its head or a pushed block arrives one block along, as Java's `PistonMovingBlockEntity.moveCollidedEntities` does. A world gets this by implementing the new optional `WorldActions.moveEntity`; one that leaves it out keeps today's behavior.

- [#3084](https://github.com/JSPrismarine/JSPrismarine/pull/3084) [`e2493a5`](https://github.com/JSPrismarine/JSPrismarine/commit/e2493a5db24c6612cb694f91023caf52cdf29db5) Thanks [@filiphsps](https://github.com/filiphsps)! - Keep a stalagmite standing on the block below it. Pointed dripstone used to require support from above, so every stalagmite popped at the first neighbor update. Support now follows the tip, as Java's `PointedDripstoneBlock.canSurvive` does, and a pointed dripstone pointing the same way counts as support.

- [#3084](https://github.com/JSPrismarine/JSPrismarine/pull/3084) [`aa124a1`](https://github.com/JSPrismarine/JSPrismarine/commit/aa124a10aa2f144816b124cc86db6adc5dc3bcf7) Thanks [@filiphsps](https://github.com/filiphsps)! - Stop random ticks from restarting flowing water and lava. Java gives water no random tick and lava's only spreads fire, so settled flowing water no longer starts moving again minutes later and washes away the plants beside it.

- [#3084](https://github.com/JSPrismarine/JSPrismarine/pull/3084) [`bec14d2`](https://github.com/JSPrismarine/JSPrismarine/commit/bec14d2bf8f26ffe565f779e9bd421d901b85bae) Thanks [@filiphsps](https://github.com/filiphsps)! - Read a waterlogged block's water as the fluid at its position. `WorldActions` gains an optional `getLiquid`, which answers with the liquid in a position's second storage layer, and the fluid rules ask it wherever Java's `BlockState.getFluidState` would: a waterlogged neighbor counts as a water source for spreading and for two-source conversion, is a hole a stream can fall into, and turns lava beside it into obsidian or cobblestone. A world that keeps one layer only behaves exactly as before.
- Updated dependencies [[`51cd835`](https://github.com/JSPrismarine/JSPrismarine/commit/51cd8359d07faf342bb191fefd3d58303ddac488), [`b1b1871`](https://github.com/JSPrismarine/JSPrismarine/commit/b1b18714efe02837d35771b5198bd529a54b6403), [`546c624`](https://github.com/JSPrismarine/JSPrismarine/commit/546c624aaeeefec693909b9e3413819d3bb45f9f)]:
  - @jsprismarine/blocks@0.22.0
  - @jsprismarine/mapping@0.22.0
  - @jsprismarine/content@0.22.0

## 0.21.0

### Patch Changes

- [#3014](https://github.com/JSPrismarine/JSPrismarine/pull/3014) [`18040a2`](https://github.com/JSPrismarine/JSPrismarine/commit/18040a257c11f26e13c1edf5c48f11c4634bcbf2) Thanks [@coderabbitai](https://github.com/apps/coderabbitai)! - <!-- coderabbit-ai-generated:v1 -->
  
  
  Consume one empty container when filling a bucket or bottle from a liquid source.

- [#2948](https://github.com/JSPrismarine/JSPrismarine/pull/2948) [`ce4370c`](https://github.com/JSPrismarine/JSPrismarine/commit/ce4370ce748cd2a122d75d0c674e2e8660d33175) Thanks [@filiphsps](https://github.com/filiphsps)! - Fix the published type declarations for TypeScript consumers that resolve with `NodeNext` or `Node16`. Each relative import in the declaration files now names its `.js` module, so the package root exports its members instead of resolving to nothing.

- [#2973](https://github.com/JSPrismarine/JSPrismarine/pull/2973) [`5ca8ea8`](https://github.com/JSPrismarine/JSPrismarine/commit/5ca8ea810ac561c9c35ff1648cdf49ffa922379e) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency vite to v8.3.8

- [#2986](https://github.com/JSPrismarine/JSPrismarine/pull/2986) [`d82f8b2`](https://github.com/JSPrismarine/JSPrismarine/commit/d82f8b218de94e51ae474d78a44960c93dd33964) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency glob to v14.0.5

- [#3022](https://github.com/JSPrismarine/JSPrismarine/pull/3022) [`e069aee`](https://github.com/JSPrismarine/JSPrismarine/commit/e069aeec377e288603352901756e024f8bf7610c) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency glob to v14.0.6
- Updated dependencies [[`ce4370c`](https://github.com/JSPrismarine/JSPrismarine/commit/ce4370ce748cd2a122d75d0c674e2e8660d33175), [`5ca8ea8`](https://github.com/JSPrismarine/JSPrismarine/commit/5ca8ea810ac561c9c35ff1648cdf49ffa922379e), [`d82f8b2`](https://github.com/JSPrismarine/JSPrismarine/commit/d82f8b218de94e51ae474d78a44960c93dd33964), [`e069aee`](https://github.com/JSPrismarine/JSPrismarine/commit/e069aeec377e288603352901756e024f8bf7610c), [`aed0570`](https://github.com/JSPrismarine/JSPrismarine/commit/aed057021fc0c9169a6e3ec78c2b37b0b54d798a)]:
  - @jsprismarine/blocks@0.21.0
  - @jsprismarine/content@0.21.0
  - @jsprismarine/mapping@0.21.0

## 0.20.0

### Patch Changes

- Updated dependencies []:
  - @jsprismarine/blocks@0.20.0
  - @jsprismarine/mapping@0.20.0
  - @jsprismarine/content@0.20.0

## 0.19.2

### Patch Changes

- Updated dependencies []:
  - @jsprismarine/blocks@0.19.2
  - @jsprismarine/content@0.19.2
  - @jsprismarine/mapping@0.19.2

## 0.19.1

### Patch Changes

- Updated dependencies [[`5129bc5`](https://github.com/JSPrismarine/JSPrismarine/commit/5129bc5166f8a781bd3f928e24b687744cdbd8c9)]:
  - @jsprismarine/mapping@0.19.1
  - @jsprismarine/blocks@0.19.1
  - @jsprismarine/content@0.19.1

## 0.19.0

### Patch Changes

- [`47d5d19`](https://github.com/JSPrismarine/JSPrismarine/commit/47d5d19bdc211dda8ca06b979dc5645791b63801) Thanks [@filiphsps](https://github.com/filiphsps)! - Concrete powder now sets into concrete of its color when water touches it, as in Java. It never did: the powder fell like sand through the engine's gravity rule but ran the plain-block family, so a powder placed next to water, or falling into it, stayed powder. The new `jsprismarine:concrete_powder` family hardens it when water touches any side but below and when it falls into water.

- [`9f40318`](https://github.com/JSPrismarine/JSPrismarine/commit/9f40318455cc4a0fb90afc2600b307910cdf92bb) Thanks [@filiphsps](https://github.com/filiphsps)! - A redstone lamp now stays lit for four ticks after it loses power, as in Java. It went dark the moment power was removed, so a short pulse or a fast clock flickered it differently from vanilla.

- [`cfabd9c`](https://github.com/JSPrismarine/JSPrismarine/commit/cfabd9c98cb9a66896151e4d4b1040115a03dcc8) Thanks [@filiphsps](https://github.com/filiphsps)! - A polished blackstone button now releases 20 ticks after a press, as it does in Java. It released after 30 ticks, the wooden button's time, because only buttons named `stone_*` took the stone schedule.

- [`216bfda`](https://github.com/JSPrismarine/JSPrismarine/commit/216bfdaf418117b1b28054c58472d1369d9b0c76) Thanks [@filiphsps](https://github.com/filiphsps)! - Sponges now soak up water and composters follow Java's rules. A sponge placed or updated next to water removes water within six steps, up to 65 blocks, and becomes a wet sponge; it did nothing. A composter took any item and always added a layer; it now accepts only compostable items and adds a layer with the item's chance, with the first item into an empty composter always landing.
- Updated dependencies [[`9a914c5`](https://github.com/JSPrismarine/JSPrismarine/commit/9a914c5e493a7aac47bdf7d1e21fa9f53f3d0622), [`47d5d19`](https://github.com/JSPrismarine/JSPrismarine/commit/47d5d19bdc211dda8ca06b979dc5645791b63801)]:
  - @jsprismarine/blocks@0.19.0
  - @jsprismarine/mapping@0.19.0
  - @jsprismarine/content@0.19.0

## 0.18.0

### Patch Changes

- [#2890](https://github.com/JSPrismarine/JSPrismarine/pull/2890) [`2ed840e`](https://github.com/JSPrismarine/JSPrismarine/commit/2ed840e8fd0ec1651fbba1bdfb3e2ab728c8bfe1) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency glob to v13.0.7

- [#2893](https://github.com/JSPrismarine/JSPrismarine/pull/2893) [`2d468b0`](https://github.com/JSPrismarine/JSPrismarine/commit/2d468b068fa56b158a7fe43168368dbef0c49015) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency vite to v8.3.6

- [#2902](https://github.com/JSPrismarine/JSPrismarine/pull/2902) [`0a03bb6`](https://github.com/JSPrismarine/JSPrismarine/commit/0a03bb69b0c8b11d9432f8f306111b66d7ff3596) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency glob to v14

- [`cd2a60d`](https://github.com/JSPrismarine/JSPrismarine/commit/cd2a60d428ee7f983601dc0fdf2638bdec7e4fe5) Thanks [@filiphsps](https://github.com/filiphsps)! - Name the built files `index.js` and so on instead of `index.es.js`. Every `exports`, `main`, `module` and `bin` path in the packages points at the new names, so a consumer that imports through a package name needs no change; one that reaches into `dist/` by file name has to drop the `.es`.

- [`e5de5cc`](https://github.com/JSPrismarine/JSPrismarine/commit/e5de5ccd8629ea56fba8b4f495cc4c9403e3c4bc) Thanks [@filiphsps](https://github.com/filiphsps)! - Leaf decay checks are cheaper. The search for a log near a leaf no longer builds a string key and a position for every block it visits, and it remembers which blocks are logs and leaves. In a profile of a player sprinting through forest it was the largest single cost in the random tick, and a full search now takes about an eighth of the time.
- Updated dependencies [[`2ed840e`](https://github.com/JSPrismarine/JSPrismarine/commit/2ed840e8fd0ec1651fbba1bdfb3e2ab728c8bfe1), [`2d468b0`](https://github.com/JSPrismarine/JSPrismarine/commit/2d468b068fa56b158a7fe43168368dbef0c49015), [`0a03bb6`](https://github.com/JSPrismarine/JSPrismarine/commit/0a03bb69b0c8b11d9432f8f306111b66d7ff3596), [`cd2a60d`](https://github.com/JSPrismarine/JSPrismarine/commit/cd2a60d428ee7f983601dc0fdf2638bdec7e4fe5)]:
  - @jsprismarine/blocks@0.18.0
  - @jsprismarine/content@0.18.0
  - @jsprismarine/mapping@0.18.0

## 0.17.0

### Minor Changes

- [#2661](https://github.com/JSPrismarine/JSPrismarine/pull/2661) [`9061024`](https://github.com/JSPrismarine/JSPrismarine/commit/9061024a45c9e8b00be4963b61406d7474f2f82d) Thanks [@filiphsps](https://github.com/filiphsps)! - Remove CommonJS package outputs

### Patch Changes

- [#2865](https://github.com/JSPrismarine/JSPrismarine/pull/2865) [`2d58d62`](https://github.com/JSPrismarine/JSPrismarine/commit/2d58d62a921430d98f958321c0d2a741b723c362) Thanks [@filiphsps](https://github.com/filiphsps)! - Keep the crop when farmland dries all the way out. Java's `shouldMaintainFarmland` turns only bare farmland back to dirt; this server reverted a dry field on its next random tick with the wheat still standing in it, which popped the crop.

- [#2660](https://github.com/JSPrismarine/JSPrismarine/pull/2660) [`9891b80`](https://github.com/JSPrismarine/JSPrismarine/commit/9891b80b249f88d1bfbc9b347bcb31555a754698) Thanks [@filiphsps](https://github.com/filiphsps)! - Run furnace-style cooking and match stonecutter and smithing recipes against their station slots.

- [#2876](https://github.com/JSPrismarine/JSPrismarine/pull/2876) [`81500d0`](https://github.com/JSPrismarine/JSPrismarine/commit/81500d03121008375fee0af0bb321469bd28c2fd) Thanks [@filiphsps](https://github.com/filiphsps)! - Tell the neighbors of the block a lever hangs on when the lever is flipped. Flipping told only the lever's own neighbors, so a redstone lamp resting on the support block never saw the change.

- [#2865](https://github.com/JSPrismarine/JSPrismarine/pull/2865) [`06e6111`](https://github.com/JSPrismarine/JSPrismarine/commit/06e6111a1a4c4b9554aea36f14b1932c52714001) Thanks [@filiphsps](https://github.com/filiphsps)! - Keep a lit cooker at three slots. Lighting a furnace, blast furnace, or smoker swaps it for its own `lit_` block, and the slot table only knew the cold names, so a burning one fell back to a chest's 27. That put a 27-slot backing behind the three-slot furnace screen, which the client drew as empty: a furnace mid-smelt opened showing no input, no fuel, and no output.

- [#2795](https://github.com/JSPrismarine/JSPrismarine/pull/2795) [`e0531ce`](https://github.com/JSPrismarine/JSPrismarine/commit/e0531ce961986b4cf3a5fd970d47c59f1306900f) Thanks [@filiphsps](https://github.com/filiphsps)! - Improve block and tick hot paths without changing event, lighting, or physics order ([#2816](https://github.com/JSPrismarine/JSPrismarine/issues/2816))

- [#2865](https://github.com/JSPrismarine/JSPrismarine/pull/2865) [`569ad6e`](https://github.com/JSPrismarine/JSPrismarine/commit/569ad6e134e70eefe3e9aba65e048b3f63101462) Thanks [@filiphsps](https://github.com/filiphsps)! - Decide what keeps farmland from reverting with Java's `#minecraft:maintains_farmland`, and read the ground a crop stands and grows on through `#minecraft:supports_crops` and `#minecraft:grows_crops`. Farmland used to keep its field for anything carrying a `growth` state, which is neither what the tag holds nor what Java asks: a torchflower holds a field without growing and a sweet berry bush grows without holding one. `VoxelDimension.tag` seeds tag membership so a behavior test can state the rule it is testing instead of reaching the name fallback.

- [#2865](https://github.com/JSPrismarine/JSPrismarine/pull/2865) [`82b3c66`](https://github.com/JSPrismarine/JSPrismarine/commit/82b3c66de90f6b4a78940ce791b26de86a08051b) Thanks [@filiphsps](https://github.com/filiphsps)! - Answer `WorldActions.hasBlockTag` with undefined for a tag the loaded stack does not declare, which is not the same answer as `false`. A rule whose tag nobody loaded read every block as being outside it, so on a server booted without the Java vanilla datapack a tag-driven rule silently flipped: crops would have stopped growing and popped off their farmland. Each rule now falls back to its own names, the way it already did for a host that answers no tags at all.
- Updated dependencies [[`09d523c`](https://github.com/JSPrismarine/JSPrismarine/commit/09d523c5fbd04af60800bee5ad2b12f2a7619e02), [`9061024`](https://github.com/JSPrismarine/JSPrismarine/commit/9061024a45c9e8b00be4963b61406d7474f2f82d), [`3934d28`](https://github.com/JSPrismarine/JSPrismarine/commit/3934d281e96f022a0d57c95d8de99794ed6dd244)]:
  - @jsprismarine/blocks@0.17.0
  - @jsprismarine/content@0.17.0
  - @jsprismarine/mapping@0.17.0

## 0.16.0

### Minor Changes

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`f3fa1c6`](https://github.com/JSPrismarine/JSPrismarine/commit/f3fa1c6bf9096223ac9d2b0396bcc71cd04e244e) Thanks [@filiphsps](https://github.com/filiphsps)! - Carry the held item and the clicked face on the block hooks, and use them.
  
  `BlockPlaceEvent`, `BlockBreakEvent` and `BlockPlayerInteractEvent` gain `itemStack`, under Mojang's
  own field name, typed as a `HookItem`: an identifier plus a `get(name)` component reader.
  `@jsprismarine/items`'s `ItemStack` satisfies it structurally, so neither package imports the other.
  `BlockPlaceEvent` also gains `face` and `faceLocation`, the pair Mojang's `PlayerPlaceBlockBeforeEvent`
  carries, and `faceLocation` is now a `FaceLocation` rather than a `BlockPosition` because its
  components are fractions of a block.
  
  With those, `@jsprismarine/block-behaviors` replaces the workarounds it had listed as partial:
  honeycomb waxing and axe scraping across the six copper families, honeycomb sealing a sign, silk
  touch on glass and ice, shears on leaves, vines and lichens, buckets and bottles against liquids and
  the cauldron, flint and steel on candles, campfires and TNT, a pillar's axis from the clicked face,
  and a slab's half and a stair's flip from the click position. The test harness gains `heldItem`,
  `silkTouchTool`, and `face`, `faceLocation` and `itemStack` options on `place`, `breakBlock` and
  `interact`.
  
  Both bumps are `minor`. Adding required fields to the three event types is a breaking change, and
  per the versioning policy a breaking change below `1.0.0` is a `minor`. Anything that builds one of
  these events by hand, including a test double, has to add the new fields; `FamilyHarness.breakBlock`
  now takes an options object in place of its second positional argument.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`fd8d132`](https://github.com/JSPrismarine/JSPrismarine/commit/fd8d132d15fb3e3d98e2dc4b00ec2676ce16e6b1) Thanks [@filiphsps](https://github.com/filiphsps)! - Attach vanilla block behavior families only through the `jsprismarine:behavior` component. Direct
  block resolvers must load the vanilla overlay to receive vanilla block behavior.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`99ab5fc`](https://github.com/JSPrismarine/JSPrismarine/commit/99ab5fc9a3d5c7351877091d58e1a1c0da4c4ef2) Thanks [@filiphsps](https://github.com/filiphsps)! - Use Java infiniburn tags and resolved flammability components for fire.

### Patch Changes

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`760fe99`](https://github.com/JSPrismarine/JSPrismarine/commit/760fe99a8336fdaf1fdf38ef8b097da1dd199a1d) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `@jsprismarine/block-behaviors`, the vanilla block behavior families.
  
  Every component in `@jsprismarine/blocks` returns `{}`, so the palette resolves with no behavior
  until something fills the `BlockHooks` seam. This package fills it with 49 families covering all
  1477 palette blocks, written against a `WorldActions` interface that names everything a block does
  to the world and nothing a server class owns. `registerVanillaBlockBehaviors(registry, world)` wires
  them to a `BehaviorRegistry`, and a `VoxelWorld` test double plus a per-hook harness ship with it so
  a plugin can test its own family the same way.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`e17199e`](https://github.com/JSPrismarine/JSPrismarine/commit/e17199e28be25659495b398dc05d6a48baa2b593) Thanks [@filiphsps](https://github.com/filiphsps)! - Use the interaction rotation from PlayerAuthInput when orienting placed blocks.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`bd32c08`](https://github.com/JSPrismarine/JSPrismarine/commit/bd32c08eac967ec9e0068cd56cf1788053539a6b) Thanks [@filiphsps](https://github.com/filiphsps)! - Move slope-directed fluid flow, falling levels, and source conversion into the data-driven liquid family.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`c05aede`](https://github.com/JSPrismarine/JSPrismarine/commit/c05aede46fe83da30912ee8c20c99984fc313f9a) Thanks [@filiphsps](https://github.com/filiphsps)! - Stop an extinguished campfire fizzing at every neighbor change. The water check ran whatever state
  the campfire was in and played `random.fizz` after it, so a campfire already out under water hissed
  again each time anything beside it changed. It now returns when the campfire is already
  extinguished, which is the guard the candle rule next to it already had.

- [#2656](https://github.com/JSPrismarine/JSPrismarine/pull/2656) [`ca2b1d0`](https://github.com/JSPrismarine/JSPrismarine/commit/ca2b1d0607a3ee8dba90b78175870044266934b4) Thanks [@filiphsps](https://github.com/filiphsps)! - Face a placed chest or furnace toward its placer, matching Java's `ChestBlock` and `AbstractFurnaceBlock` placement rules; campfires keep lying along the placer's look direction.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`af7c3fb`](https://github.com/JSPrismarine/JSPrismarine/commit/af7c3fb379ae8a76c488bb5bb282ca482995acc8) Thanks [@filiphsps](https://github.com/filiphsps)! - Keep a stack's enchantments, durability, name, lore and contents in a block container. `ItemDrop`
  was `{ identifier, count }` and a container's slots are drops, so a player who put an enchanted,
  damaged or anvil-named pickaxe into a chest got a plain one back. The same drop is what a block
  break, a loot roll and a piston move carry, so the loss showed up wherever a stack passed through a
  block.
  
  `ItemDrop` now also carries `meta`, `damage`, `customName`, `lore`, `enchantments` and the
  `contents` of a container item, and every seam that produces or consumes one carries them with it.
  A container block entity writes them into Bedrock's own item compound through
  `inventory/itemNbt.ts`, which is now the one statement of that compound: the player codec writes
  its stacks through the same module, so a chest and a player's inventory keep the same things and a
  chest this server wrote is still a chest a vanilla tool reads. Enchantments go out twice for the
  reason the player codec already gave, Bedrock's numbers under `ench` and the Java ids beside them,
  because `ench` has no number for Sweeping Edge or for a datapack's enchantment.
  
  A rolled loot stack keeps what Java's table put on it. The three callers that roll a table, a block
  break, a mob death and `/loot`, read the id and the count and dropped the data components, so an
  enchanted book out of a chest table arrived unenchanted.
  
  A shulker box now survives being broken. It already refused to spill its contents, and kept them
  nowhere: the block entity died with the block. The box leaves on the ground carrying its slots,
  through the family's own drop and through the `copy_components` in Java's shulker box table alike,
  and putting it back down puts the items back in it.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`4ebf807`](https://github.com/JSPrismarine/JSPrismarine/commit/4ebf807cb8ce8e1cbf6b1d85d204f072a55f7b5a) Thanks [@filiphsps](https://github.com/filiphsps)! - Dispatch scheduled block and liquid ticks through resolved content hooks before engine fallbacks.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`5f40641`](https://github.com/JSPrismarine/JSPrismarine/commit/5f406411e3ccde1c42207e66949b5c93429ffccb) Thanks [@filiphsps](https://github.com/filiphsps)! - Fix piston orientation and redstone dust placement

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`9f58b70`](https://github.com/JSPrismarine/JSPrismarine/commit/9f58b7012e39f08ef869149252312f3617c5d057) Thanks [@filiphsps](https://github.com/filiphsps)! - Dispatch entity home-block events through block behavior hooks.

- [#2639](https://github.com/JSPrismarine/JSPrismarine/pull/2639) [`6f75f38`](https://github.com/JSPrismarine/JSPrismarine/commit/6f75f3808e7b5ddebcd16fa5a9f9dd33787f8043) Thanks [@filiphsps](https://github.com/filiphsps)! - Fix bamboo support checks so roots on valid blocks survive neighbor updates.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`3ce20e2`](https://github.com/JSPrismarine/JSPrismarine/commit/3ce20e248ddf68967062a79a0b5766bf8ac4fa8c) Thanks [@filiphsps](https://github.com/filiphsps)! - Run every destroyed block through one path.
  
  A blast, a stream of water, a piston, fire and a falling block each took blocks out with a rule
  of their own, and none of them raised the block's `onBreak`. A chest the TNT caught kept its
  contents, a double chest left its other half paired to air, and what fell was a hardcoded copy
  of the block rather than Java's loot table.
  
  `WorldAccess` gains `destroyBlock`, which the host answers by running the same path a player's
  break takes: the hook before the write, then the roll with whatever the caller knows, the blast
  radius for an explosion and nothing at all for a plank the fire burned. It also gains
  `moveBlock`, so a pushed block carries its block entity instead of being written twice and
  arriving empty. `WorldAccess.spawnItem` is gone with them.
  
  `World` now raises `onNeighborChanged` for every block write rather than only for the content
  adapter's own, so a torch whose support a command or a generator removed finally hears about it.

- [#2656](https://github.com/JSPrismarine/JSPrismarine/pull/2656) [`e578a2f`](https://github.com/JSPrismarine/JSPrismarine/commit/e578a2f231be55ebc222cd4c0579b6276304a515) Thanks [@filiphsps](https://github.com/filiphsps)! - Store a placed door's `minecraft:cardinal_direction` a quarter turn clockwise of the placer's look direction, which is how Bedrock spells Java's unopposed door `facing`; doors were a quarter turn off vanilla.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`d231208`](https://github.com/JSPrismarine/JSPrismarine/commit/d231208b7ed03ea5f62f14a2f72741881b57f128) Thanks [@filiphsps](https://github.com/filiphsps)! - Route observer pulses through block family hooks

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`d220519`](https://github.com/JSPrismarine/JSPrismarine/commit/d220519e2e460148a90cbde9d643033e27bf8f5e) Thanks [@filiphsps](https://github.com/filiphsps)! - Select block behavior from loaded component data

- [#2656](https://github.com/JSPrismarine/JSPrismarine/pull/2656) [`3baa83c`](https://github.com/JSPrismarine/JSPrismarine/commit/3baa83c92db539f0b095d32ec434fc41e2420a0b) Thanks [@filiphsps](https://github.com/filiphsps)! - Face a placed `end_portal_frame` opposite its placer, Java's `EndPortalFrameBlock.getStateForPlacement` rule. Every frame used to keep the default `south` facing, so twelve placed frames could never form the inward-facing ring and the end portal could not be created in creative.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`276ebd1`](https://github.com/JSPrismarine/JSPrismarine/commit/276ebd1a17e2876e128b41321145a816df6e8918) Thanks [@filiphsps](https://github.com/filiphsps)! - Move redstone placement updates and piston movement into data-driven block families

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`fb05654`](https://github.com/JSPrismarine/JSPrismarine/commit/fb05654bbe320a1aa3638813de8ef930ad4bff0e) Thanks [@filiphsps](https://github.com/filiphsps)! - Leave an emptied flower pot reading as empty.
  
  `flowerPotFamily.onPlayerInteract` set `update_bit` right after taking the plant out. On a flower
  pot `update_bit` is the contents flag and `false` is an empty pot, so the pot ended every
  interaction claiming to hold the plant the player had just removed.
  
  It was on the wire too. The write moved the runtime id, so the server sent a block-change packet
  carrying `minecraft:flower_pot[update_bit=1]`, a state the Java-to-Bedrock table never emits: all
  40 Java `potted_*` blocks and the empty `minecraft:flower_pot` collapse onto `update_bit=0`,
  because the plant travels in the block entity's `PlantBlock` rather than in the state. The write
  also took the pot's block entity with it, since writing a block clears the block entity at that
  position, so the `{ items: [undefined], capacity: 1 }` record the family had just written was
  gone again a line later.
  
  Emptying a pot now writes `update_bit: false`. Measured over the real content adapter and a real
  `World`: the state after emptying went from `update_bit=1` to `update_bit=0`, the block-change
  packets went from 1 to 0 because the write no longer moves the runtime id, and the pot keeps its
  block entity with one empty slot. A pot that arrived with the flag set, from a command or an
  imported world, is corrected rather than left lying.

- [#2656](https://github.com/JSPrismarine/JSPrismarine/pull/2656) [`832be6b`](https://github.com/JSPrismarine/JSPrismarine/commit/832be6b0f6dece7ba5b7b57c92b657cf33c3b7d2) Thanks [@filiphsps](https://github.com/filiphsps)! - Fill an end portal frame's eye only when the player holds an eye of ender; a bare hand or any other item leaves the frame empty. The eye of ender item behavior no longer carries its own unreachable frame-filling `onUseOn`.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`83b0493`](https://github.com/JSPrismarine/JSPrismarine/commit/83b049364b3c6137f74a7eb1a808a14e692eeeae) Thanks [@filiphsps](https://github.com/filiphsps)! - Fix side fire updates and piston arm replication

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`a4abb61`](https://github.com/JSPrismarine/JSPrismarine/commit/a4abb61b7a03101b4f22ebab35da281066530430) Thanks [@filiphsps](https://github.com/filiphsps)! - Add reusable access to state-specific `minecraft:light_dampening` data. Grass and mycelium now turn to dirt only beneath a dark cover that blocks more than two light levels.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`c8ed1c5`](https://github.com/JSPrismarine/JSPrismarine/commit/c8ed1c5b88953b3f5f1e3ccec99e8de623faeeb2) Thanks [@filiphsps](https://github.com/filiphsps)! - Route redstone torch ticks through block family hooks

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`a07c949`](https://github.com/JSPrismarine/JSPrismarine/commit/a07c94977978f0536b56a29630729bdb817cbba0) Thanks [@filiphsps](https://github.com/filiphsps)! - Decay leaves at Java's distance and stop a drop burst from taking the server down.
  
  `MAX_LEAF_DISTANCE` was 4, which is Bedrock's rule, and the trees it was applied to are built
  from Java's `worldgen/feature` data. `LeavesBlock` in the pinned 26.3 server jar has
  `DECAY_DISTANCE` 7 and decays a leaf whose `distance` state has reached it, so 6 is the last
  distance that survives; `updateDistance` takes one more than the smallest of the six neighbors',
  counting a block in `#minecraft:prevents_nearby_leaf_decay` as 0, and the fixed point of that is
  the breadth-first distance from the nearest log through leaves. `TreeFeature.updateLeaves` writes
  those distances out to 6 when the tree is generated. The radius-4 rule therefore condemned the
  outer rings of every canopy the generator placed: 59 of one chunk's 1173 leaves against the 4
  Java condemns, each one a break that rolls for a sapling. Java decides this on its own, and
  Bedrock has nowhere to disagree, because all seven of Java's `distance` values collapse onto the
  two Bedrock leaf states that differ only in `persistent_bit`.
  
  A position the decay search cannot read now counts as holding the leaf up, which is what
  `BlockPhysics` already assumes about ground it cannot read, so a canopy at the edge of the loaded
  world no longer decays for want of a chunk. `mushroom_stem` is no longer treated as a log, since
  Java leaves it out of `#minecraft:logs`.
  
  `World` now holds at most `ITEM_ENTITY_LIMIT` dropped stacks and turns the rest away with a
  warning once a second. Nothing capped this before: one tick is allowed 4096 block updates, every
  one of which can destroy a block and roll its loot table, and the reported failure was more than
  10,000 item entities falling, merging and broadcasting at once.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`710f60e`](https://github.com/JSPrismarine/JSPrismarine/commit/710f60e077c7c9a8471436669e123e6796b13c4d) Thanks [@filiphsps](https://github.com/filiphsps)! - Stop leaves from flipping `update_bit`, which never settled.
  
  `leavesFamily` set `update_bit` on a neighbor change and cleared it on the scheduled tick that
  followed. Nothing read it back: `hasNearbyLog` walks the canopy from scratch on every random
  tick, so the flag gated no decision. It was not free, and it was not a one-off either. The
  clearing write notified the six neighbors, every un-flagged leaf among them flagged itself and
  scheduled its own tick, and the canopy never reached a fixed point. Removing one log under a
  17-leaf canopy churned 32 block writes per tick indefinitely, 16019 over 500 ticks; breaking one
  corner off a 125-leaf slab churned 248 a tick, 124125 over the same span. Both now cost the one
  write that caused them. Each avoided write also carried a block-change packet to every player in
  range, a light update, seven scheduled physics positions and six more neighbor notifications, and
  leaves now fall out of the neighbor walk entirely because the family declares no reaction to it.
  
  Java has no equivalent state. It recomputes a leaf's `distance` when a neighbor changes, and all
  seven of those values collapse onto the two Bedrock leaf states that differ only in
  `persistent_bit`. `update_bit` is the Bedrock engine's own marker for the same check, and the
  Java-to-Bedrock block table never emits it set, so no client has ever been shown a leaf with it
  on. Decay is unchanged: 8519 leaves generated across 36 chunks at seed 1234 and none decays,
  before or after, while the same leaves with their logs stripped all 8519 decay.
  
  One side effect is a fix rather than a saving. `minecraft:oak_leaves` carries
  `randomTick: false` with a `persistent_bit=0,update_bit=0` override that turns it on, so a leaf
  holding the flag was skipped by the random-tick draw. Leaves that kept it, through a scheduled
  tick lost to a chunk unload, would never have decayed at all.

- [#2656](https://github.com/JSPrismarine/JSPrismarine/pull/2656) [`de6e39c`](https://github.com/JSPrismarine/JSPrismarine/commit/de6e39c1520b6fbaaa031eaebd6914fd4fcccfad) Thanks [@filiphsps](https://github.com/filiphsps)! - Face a placed lectern toward its placer, matching Java's `LecternBlock` placement rule; lecterns kept the palette default facing because no family wrote the state.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`507bd0a`](https://github.com/JSPrismarine/JSPrismarine/commit/507bd0a8a76a2b610e70788fa3e4c2bbd7a63710) Thanks [@filiphsps](https://github.com/filiphsps)! - Make lit TNT detonate. Flint and steel and a redstone signal both already cleared the TNT block and spawned a `minecraft:tnt` entity with a fuse, but the entity was an empty class that read no fuse and never went off, so the only live explosion in the server was a creeper's and a player could not blow anything up.
  
  The entity is now Java's `PrimedTnt`: 80 ticks, the hop its launch speed and gravity make, and a radius-4 blast through the existing ray cast, gated on the `tntexplodes` game rule. A blast that reaches another TNT block lights it with `getRandomShortFuse`'s 10 to 29 ticks and drops no item, which is Java's `TntBlock.wasExploded`, so a pile of TNT chains and ripples outward instead of going off at once. The blame is carried through the chain, so a kill three blasts down the line is still the first lighter's.

- [#2648](https://github.com/JSPrismarine/JSPrismarine/pull/2648) [`5053f00`](https://github.com/JSPrismarine/JSPrismarine/commit/5053f003598eab2d2d7cc59338e5ad9ab55d3232) Thanks [@filiphsps](https://github.com/filiphsps)! - Preserve supported foliage during neighbor updates

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`aecc83d`](https://github.com/JSPrismarine/JSPrismarine/commit/aecc83db4d7be989977510a5dae1e7ada44b689b) Thanks [@filiphsps](https://github.com/filiphsps)! - Fix Java-parity block placement, crafting variants, and player item drops

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`b3360c0`](https://github.com/JSPrismarine/JSPrismarine/commit/b3360c05087155a4aa71299a2042646fa91d6f14) Thanks [@filiphsps](https://github.com/filiphsps)! - Route repeater and comparator updates and scheduled transitions through their data-driven block behavior hooks.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`fd43ade`](https://github.com/JSPrismarine/JSPrismarine/commit/fd43ade59e80f19e3e7ef994ca80adb15e1f7907) Thanks [@filiphsps](https://github.com/filiphsps)! - Send the last two drops that bypassed it through the one destruction path.
  
  `EntityRuntime.breakBlock`, which is how a mob harvests, wrote air and then rolled the block's
  table with no tool, no position and no level view. It was the last of the four drop mechanisms
  that were consolidated: a chest a villager harvested over kept what it held, and every table
  condition that reads where the break happened refused. It now calls the host's `destroyBlock`
  first and writes air afterwards, and keeps the bare roll as the fallback for a host with no live
  world behind it.
  
  `rules/support.ts`'s `popBlock` dropped one of the block it popped, which is a guess: deepslate
  yields cobbled deepslate, a popped crop yields its seeds, and a block with no table yields
  nothing. On the player path `blockBreak.ts` reconciles that stand-in through `spilledContents`,
  but a piston's popped block, a block that lost its support and a block a falling anvil cleared
  out of the way all went straight to the ground with it.
  
  `WorldActions` gains an optional `destroyBlock`, which the server fills from the same path, so
  those three raise the block's `onBreak` and roll Java's table. The self-drop stays as the answer
  for a world with no tables behind it, which is the test voxel world. The seam runs
  `ContentBlockAccess.destroy`, `BlockStorageAccess.destroy` and `worldBlockStorage`, all optional
  for the same reason: only a storage over a live world can tell a family's own drops apart from
  the table's roll.

- [#2656](https://github.com/JSPrismarine/JSPrismarine/pull/2656) [`e60d525`](https://github.com/JSPrismarine/JSPrismarine/commit/e60d525e436fb4b7d1cf0748d0966d45eedc184e) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `rules/portal.ts`, the portal geometry rules: Java's `PortalShape` frame scan, the end portal frame ring match, the `PortalForcer` creation search and the portal and End platform writers. `portalFamily` lights a frame when fire appears inside it, collapses a portal when a frame block goes, fills a complete end portal ring with `end_portal`, and rolls the zombified piglin spawn on a portal's random tick. Travel between dimensions stays with the server.

- [#2656](https://github.com/JSPrismarine/JSPrismarine/pull/2656) [`6bac6b1`](https://github.com/JSPrismarine/JSPrismarine/commit/6bac6b173e5e283b4e6e3d106268319caa51ed40) Thanks [@filiphsps](https://github.com/filiphsps)! - Send `minecraft:end_gateway` to the `jsprismarine:portal` family instead of `jsprismarine:inert`, which used to claim it first, and drop `nether_portal` from `PORTAL_BLOCK_NAMES` because the Bedrock palette only has `minecraft:portal`. The family tallies in both READMEs now match `vanilla_overlay/report.json`.

- [#2656](https://github.com/JSPrismarine/JSPrismarine/pull/2656) [`ea17f32`](https://github.com/JSPrismarine/JSPrismarine/commit/ea17f32ad6d5550bc720c3d66a55bc8b4eccbb6c) Thanks [@filiphsps](https://github.com/filiphsps)! - Fix the review findings on portal travel and the dimension change.
  
  - `PlayerSession.changeWorld` refuses a second change while one is still pending on the
    client's loading screen, and refuses a world of a custom dimension type with an error until a
    real client is seen to accept a `ChangeDimension` with an id of 1000 or more.
    `World.touchPortals` and `DimensionTravel.touch` skip a player with a pending change.
  - A player without a spawn of their own is sent `SetSpawnPosition` naming the level's Overworld
    spawn in the Overworld, where `Player.getRespawnPoint` sends them, instead of the spawn of the
    world they stand in.
  - `PortalIndex.closest` bounds the search on x and z only, as Java's `PoiManager.getInSquare`
    does, and still picks by squared distance including y.
  - `DimensionTravel.touch` awaits `entityPortalEnter` listeners, so an asynchronous listener
    can cancel the contact. `touch` returns a promise.
  - A data-driven mob keeps its runtime record through a portal: the destination runtime restores
    the same entity, component groups included, and its body takes the portal cooldown.
  - `DimensionTravelRule.respawnBlock` is gone; `RespawnPoint` reads the Java attributes.
  - `@jsprismarine/block-behaviors` exports `alongPortalAxis`.

- [#2656](https://github.com/JSPrismarine/JSPrismarine/pull/2656) [`8e0355a`](https://github.com/JSPrismarine/JSPrismarine/commit/8e0355ae0f6f497f82ecaed6fa4fec714785ff46) Thanks [@filiphsps](https://github.com/filiphsps)! - Turn a placed decorated pot with its placer, matching Java's `DecoratedPotBlock` placement rule; pots kept the palette default `direction` because no family wrote the state.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`59f8ec6`](https://github.com/JSPrismarine/JSPrismarine/commit/59f8ec6fcd56487b167a9641cf74d60601d8af7e) Thanks [@filiphsps](https://github.com/filiphsps)! - Run fire spread, burnout, and scheduled ticks through data-driven block behavior hooks.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`5e89923`](https://github.com/JSPrismarine/JSPrismarine/commit/5e89923aca9bb066d82f54756dd39ba30e591a0a) Thanks [@filiphsps](https://github.com/filiphsps)! - Keep berry-bearing cave vines attached to their ceiling support and hanging vine columns during neighbor updates.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`1c80f7e`](https://github.com/JSPrismarine/JSPrismarine/commit/1c80f7e0e15c3da3223d21986640428d3fb3044f) Thanks [@filiphsps](https://github.com/filiphsps)! - Map Java repeater and comparator items to placeable Bedrock blocks, and use Java-facing piston directions for redstone behavior.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`4c72fc6`](https://github.com/JSPrismarine/JSPrismarine/commit/4c72fc6761f1059209742d493514d279b04ae85a) Thanks [@filiphsps](https://github.com/filiphsps)! - Stop `setStates` from writing a block whose states did not move.
  
  Every family rewrites its block through `setStates`, and the write is not free: it notifies the
  six neighbors. Five families recompute a derived state when a neighbor changes without first
  asking whether it moved, which is the wall, fence and pane connections, scaffolding's
  `stability` and the campfire's `extinguished`. Each rewrote its unchanged value and notified
  back, so two neighbors of the same family kept handing the notification to each other and a
  settled run never reached a fixed point. Only the chained-update cap of one million stopped it.
  The stairs corner, the fence gate's `in_wall_bit` and the redstone diodes already compared
  before writing; this moves that check into the one place every family goes through.
  
  Measured over the real content adapter and a real `World`. One notification on a settled
  four-block scaffolding run spent 9.5 seconds inside a single tick; it now costs nothing. Putting
  a support under a six-block run took 14.2 seconds and left the run wrong, because the cap fired
  before the recompute had walked past the third block and the last three kept `stability=7`,
  which is the value `climbingFamily.onTick` pops a scaffolding for. The same change now takes 1.2
  seconds, walks the whole run to 0, 1, 2, 3, 4, 5, and sends 7 block-change packets.
  
  The propagation the recompute depends on is unchanged, because a value that genuinely moves
  still writes and still notifies. A boolean compares equal to the 0 or 1 the wire carries, so a
  family computing `false` against a chunk holding `0` counts as settled.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`4ab02e5`](https://github.com/JSPrismarine/JSPrismarine/commit/4ab02e5cf76b88f09ba19106e971337c1da2d1b9) Thanks [@filiphsps](https://github.com/filiphsps)! - Pass sneak state to block interactions so copper doors and trapdoors can wax or scrape correctly.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`d0b36e7`](https://github.com/JSPrismarine/JSPrismarine/commit/d0b36e7d517f9f057cadbc261c6a77d3cb58329a) Thanks [@filiphsps](https://github.com/filiphsps)! - Route server fluid ticks through data-driven block families, expose liquid state reading from block behaviors, and remove fluid handling from `Engine`.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`a3db50e`](https://github.com/JSPrismarine/JSPrismarine/commit/a3db50eef709e1d2e3848d71383d6801d5f69773) Thanks [@filiphsps](https://github.com/filiphsps)! - Apply correct-tool rules to block loot and family drops.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`cc8b110`](https://github.com/JSPrismarine/JSPrismarine/commit/cc8b1109b9c174940cdd4549615a05affb459b9a) Thanks [@filiphsps](https://github.com/filiphsps)! - Play container open sounds once per open using block data

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`32ce6f2`](https://github.com/JSPrismarine/JSPrismarine/commit/32ce6f2f752e7e89c4445d1936e13a6e243a3a30) Thanks [@filiphsps](https://github.com/filiphsps)! - Preserve Java water states for kelp and water plants during fluid spread, and use Java's sturdy-face rule for kelp support.

- [#2645](https://github.com/JSPrismarine/JSPrismarine/pull/2645) [`fafc156`](https://github.com/JSPrismarine/JSPrismarine/commit/fafc15668419770e6bd847d39e2a9e0656427cb9) Thanks [@filiphsps](https://github.com/filiphsps)! - Reset stalk growth through each block's cataloged counter state.

- [#2656](https://github.com/JSPrismarine/JSPrismarine/pull/2656) [`68fe15f`](https://github.com/JSPrismarine/JSPrismarine/commit/68fe15f5e63d3b46c19bc333510c0e79a5a236ad) Thanks [@filiphsps](https://github.com/filiphsps)! - Give a placed trapdoor its facing and half, matching Java's `TrapDoorBlock` placement rule: a side click hangs it on the clicked face, a vertical click opposes the placer, and a click in the upper half of a face or on the underside of a block sets `upside_down_bit`. Trapdoors kept the palette default because no family wrote the states.

- [#2656](https://github.com/JSPrismarine/JSPrismarine/pull/2656) [`a645006`](https://github.com/JSPrismarine/JSPrismarine/commit/a645006caa290b45c728b7ad87435249091cbd56) Thanks [@filiphsps](https://github.com/filiphsps)! - Carry an `onUseOn` behavior's stack result back to the player's hand, so bone meal and other consumables used on a block are spent. An `onPlayerInteract` block hook can now answer with `{ consumed: true, consumesHeldItem: true }`, which the interaction dispatch charges to the hand outside creative; the portal family uses it to spend the eye of ender that fills an end portal frame.
- Updated dependencies [[`428fd29`](https://github.com/JSPrismarine/JSPrismarine/commit/428fd2953c93ea8472696575798735a4a36ec51b), [`232a1ce`](https://github.com/JSPrismarine/JSPrismarine/commit/232a1ce20b5ade2e33b703300fb671f0c3f62076), [`ea083fb`](https://github.com/JSPrismarine/JSPrismarine/commit/ea083fb8d67d0c285724b73bf94b41947afc4013), [`f33a57c`](https://github.com/JSPrismarine/JSPrismarine/commit/f33a57c3750488f1ed77a441ab26b7c1086eff68), [`cde1039`](https://github.com/JSPrismarine/JSPrismarine/commit/cde1039d276df8d3787b361e072fafdb32a6da9a), [`f3fa1c6`](https://github.com/JSPrismarine/JSPrismarine/commit/f3fa1c6bf9096223ac9d2b0396bcc71cd04e244e), [`57f252b`](https://github.com/JSPrismarine/JSPrismarine/commit/57f252b2781508290fac2e842cf37fb652467d66), [`f8a43ce`](https://github.com/JSPrismarine/JSPrismarine/commit/f8a43ce910da3d8e1c88091c8886a7c1d09ab0c0), [`d4afedd`](https://github.com/JSPrismarine/JSPrismarine/commit/d4afeddfc1a6016173261b800813e9f248208db8), [`89a02c8`](https://github.com/JSPrismarine/JSPrismarine/commit/89a02c81dd66293ab2b303851aad61c891535081), [`bfb9a31`](https://github.com/JSPrismarine/JSPrismarine/commit/bfb9a31a40c8173f1b811ee63b2308f357c47fd0), [`b6eccf4`](https://github.com/JSPrismarine/JSPrismarine/commit/b6eccf49493ed702c5c13eb831ad9fa54258a47d), [`e17199e`](https://github.com/JSPrismarine/JSPrismarine/commit/e17199e28be25659495b398dc05d6a48baa2b593), [`18f0d0c`](https://github.com/JSPrismarine/JSPrismarine/commit/18f0d0ca7bfb691c75d2d2453eb21b0126e4a4e3), [`d4a2a0b`](https://github.com/JSPrismarine/JSPrismarine/commit/d4a2a0b2787e171583e6db0aec1b750e8aeb1e95), [`9f58b70`](https://github.com/JSPrismarine/JSPrismarine/commit/9f58b7012e39f08ef869149252312f3617c5d057), [`440e164`](https://github.com/JSPrismarine/JSPrismarine/commit/440e164b88f43548c9c4fe8ae896387157f21701), [`d220519`](https://github.com/JSPrismarine/JSPrismarine/commit/d220519e2e460148a90cbde9d643033e27bf8f5e), [`e678a6a`](https://github.com/JSPrismarine/JSPrismarine/commit/e678a6a48dd00568f1186f37f2d460b1c898f059), [`a540a4c`](https://github.com/JSPrismarine/JSPrismarine/commit/a540a4cc5879f62d5d3b39d59100200af8e3d313), [`a4abb61`](https://github.com/JSPrismarine/JSPrismarine/commit/a4abb61b7a03101b4f22ebab35da281066530430), [`f370405`](https://github.com/JSPrismarine/JSPrismarine/commit/f37040563ed0cac590fe971ef3a448cb2e01a581), [`c1591b1`](https://github.com/JSPrismarine/JSPrismarine/commit/c1591b1e567a51dc80ecbbdfdbdc8e7c7f4f6c42), [`c9cafc8`](https://github.com/JSPrismarine/JSPrismarine/commit/c9cafc8529e05fe90ea2812920feb76cbcaf4a1b), [`8518afc`](https://github.com/JSPrismarine/JSPrismarine/commit/8518afc7b9ee684ebe4255ce26e7b56d612a145a), [`08de1ba`](https://github.com/JSPrismarine/JSPrismarine/commit/08de1bac21f3c5785a02649e4faa11d9a11f82b0), [`5e47439`](https://github.com/JSPrismarine/JSPrismarine/commit/5e474396321b54f696760962ceb9d24b85917640), [`fc10888`](https://github.com/JSPrismarine/JSPrismarine/commit/fc10888391866037519afbf8e057d4ecece48757), [`6bac6b1`](https://github.com/JSPrismarine/JSPrismarine/commit/6bac6b173e5e283b4e6e3d106268319caa51ed40), [`03d0f89`](https://github.com/JSPrismarine/JSPrismarine/commit/03d0f89125f6101873fbee9df425f33497b0cc7a), [`4ab02e5`](https://github.com/JSPrismarine/JSPrismarine/commit/4ab02e5cf76b88f09ba19106e971337c1da2d1b9), [`a3db50e`](https://github.com/JSPrismarine/JSPrismarine/commit/a3db50eef709e1d2e3848d71383d6801d5f69773), [`cc8b110`](https://github.com/JSPrismarine/JSPrismarine/commit/cc8b1109b9c174940cdd4549615a05affb459b9a), [`32ce6f2`](https://github.com/JSPrismarine/JSPrismarine/commit/32ce6f2f752e7e89c4445d1936e13a6e243a3a30), [`35e7df5`](https://github.com/JSPrismarine/JSPrismarine/commit/35e7df54b5bba03f65c9e3a972bac32b01ba4fe4), [`13792da`](https://github.com/JSPrismarine/JSPrismarine/commit/13792daea4f024f559c9392e93328694db22e164), [`9e53c61`](https://github.com/JSPrismarine/JSPrismarine/commit/9e53c61399266bf9e26dd87160c45ccd251a21f8), [`a645006`](https://github.com/JSPrismarine/JSPrismarine/commit/a645006caa290b45c728b7ad87435249091cbd56), [`bffe7a8`](https://github.com/JSPrismarine/JSPrismarine/commit/bffe7a89abe4151001fe7a8c323f5ce31ad55d1c)]:
  - @jsprismarine/mapping@0.16.0
  - @jsprismarine/blocks@0.16.0
  - @jsprismarine/content@0.16.0
