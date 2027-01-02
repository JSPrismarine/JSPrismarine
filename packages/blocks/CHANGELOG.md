# @jsprismarine/blocks

## 0.30.4

### Patch Changes

- [#4503](https://github.com/JSPrismarine/JSPrismarine/pull/4503) [`8e280ae`](https://github.com/JSPrismarine/JSPrismarine/commit/8e280aebf9d738d49deb422ef98f29cd4ea2f999) Thanks [@coderabbitai](https://github.com/apps/coderabbitai)! - <!-- coderabbit-ai-generated:v1 -->
  
  
  Reject oversized numeric block state ranges and cap the number of block states resolved in one content load.

- [#4460](https://github.com/JSPrismarine/JSPrismarine/pull/4460) [`b7887c8`](https://github.com/JSPrismarine/JSPrismarine/commit/b7887c8d956390c7ef095a639e7771b6ba1add6b) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4475](https://github.com/JSPrismarine/JSPrismarine/pull/4475) [`4c1a46f`](https://github.com/JSPrismarine/JSPrismarine/commit/4c1a46f172b1f8123394fa91b5250f1e0abf4271) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4481](https://github.com/JSPrismarine/JSPrismarine/pull/4481) [`c788037`](https://github.com/JSPrismarine/JSPrismarine/commit/c788037fa3ced644eae4db4c60bc4307115839ac) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies
- Updated dependencies [[`aa57cdb`](https://github.com/JSPrismarine/JSPrismarine/commit/aa57cdb0733302a6c335189c800571492bd7fbb6), [`5b7817a`](https://github.com/JSPrismarine/JSPrismarine/commit/5b7817af99bbcdc24e86d51f3437db77f0547089), [`5626177`](https://github.com/JSPrismarine/JSPrismarine/commit/5626177fb86ce41f0f3c62b249e7a96bbe253971), [`b7887c8`](https://github.com/JSPrismarine/JSPrismarine/commit/b7887c8d956390c7ef095a639e7771b6ba1add6b), [`4c1a46f`](https://github.com/JSPrismarine/JSPrismarine/commit/4c1a46f172b1f8123394fa91b5250f1e0abf4271), [`c788037`](https://github.com/JSPrismarine/JSPrismarine/commit/c788037fa3ced644eae4db4c60bc4307115839ac), [`12dfb50`](https://github.com/JSPrismarine/JSPrismarine/commit/12dfb5060d33e04007e012d710c59c728dbcf44f), [`d40e84a`](https://github.com/JSPrismarine/JSPrismarine/commit/d40e84a01f90d4ef5d83c092e6e9d365c66dc578)]:
  - @jsprismarine/errors@0.30.4
  - @jsprismarine/content@0.30.4
  - @jsprismarine/mapping@0.30.4
  - @jsprismarine/minecraft@0.30.4
  - @jsprismarine/molang@0.30.4
  - @jsprismarine/packs@0.30.4

## 0.30.3

### Patch Changes

- [#4439](https://github.com/JSPrismarine/JSPrismarine/pull/4439) [`fcb3f9b`](https://github.com/JSPrismarine/JSPrismarine/commit/fcb3f9b83807c234db896ae21eb8e1f28c64c5c6) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4444](https://github.com/JSPrismarine/JSPrismarine/pull/4444) [`3551fdb`](https://github.com/JSPrismarine/JSPrismarine/commit/3551fdb1c4ca2723fc2579c9e6e6dbb2335c603f) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4452](https://github.com/JSPrismarine/JSPrismarine/pull/4452) [`e3d7583`](https://github.com/JSPrismarine/JSPrismarine/commit/e3d7583addcf7721f2899446f0c75fdad71a9f47) Thanks [@filiphsps](https://github.com/filiphsps)! - Fix scriptc ahead-of-time compilation errors in `@jsprismarine/blocks`, `@jsprismarine/entities`, `@jsprismarine/items`, `@jsprismarine/prismarine`, `@jsprismarine/protocol`, and `@jsprismarine/script-host`. Replace `Object.entries` over typed records with `Object.keys` iteration, narrow `ComponentStates.holds` to a boolean return, return non-generic `JavaPacketHandler` from handler factories, type `JavaConnection.transport` as the `TransportConnection` interface, and extend `ScriptApiError` from `JSPrismarineError` instead of `Error`. The experimental `package:scriptc` CI build now uses `--optimization dev` and a persistent build cache so it completes on a hosted runner.
- Updated dependencies [[`0aa5698`](https://github.com/JSPrismarine/JSPrismarine/commit/0aa5698a02e5a7658d886e301cf847003198bade), [`fcb3f9b`](https://github.com/JSPrismarine/JSPrismarine/commit/fcb3f9b83807c234db896ae21eb8e1f28c64c5c6), [`3551fdb`](https://github.com/JSPrismarine/JSPrismarine/commit/3551fdb1c4ca2723fc2579c9e6e6dbb2335c603f), [`25bcd2f`](https://github.com/JSPrismarine/JSPrismarine/commit/25bcd2f670ae7668caa7911ff4b019a26f3069f0)]:
  - @jsprismarine/errors@0.30.3
  - @jsprismarine/content@0.30.3
  - @jsprismarine/mapping@0.30.3
  - @jsprismarine/minecraft@0.30.3
  - @jsprismarine/molang@0.30.3
  - @jsprismarine/packs@0.30.3

## 0.30.2

### Patch Changes

- [#4430](https://github.com/JSPrismarine/JSPrismarine/pull/4430) [`8750f75`](https://github.com/JSPrismarine/JSPrismarine/commit/8750f75cd9a1849f74173f24b475c9f8484659e7) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies
- Updated dependencies [[`d697ebb`](https://github.com/JSPrismarine/JSPrismarine/commit/d697ebbede7467c1bf1368657ead5e473c428cf7), [`8750f75`](https://github.com/JSPrismarine/JSPrismarine/commit/8750f75cd9a1849f74173f24b475c9f8484659e7), [`d2916fb`](https://github.com/JSPrismarine/JSPrismarine/commit/d2916fbe75df6215a7b1e424231c1895000a4ce4), [`7cb528e`](https://github.com/JSPrismarine/JSPrismarine/commit/7cb528efa4c76dec0c3958d37a32cf310652e473), [`00c9d64`](https://github.com/JSPrismarine/JSPrismarine/commit/00c9d6423c148fd17f386a55a83744fb6a365120), [`bce3d27`](https://github.com/JSPrismarine/JSPrismarine/commit/bce3d27557fc85b38df26f0432f076699ece308e), [`14fb771`](https://github.com/JSPrismarine/JSPrismarine/commit/14fb771ba314da4217e7e16cb632feab2322bc82), [`6230b6a`](https://github.com/JSPrismarine/JSPrismarine/commit/6230b6ad2d07d2dfca987fbee0d61dcb6ae7171a), [`97799d7`](https://github.com/JSPrismarine/JSPrismarine/commit/97799d7dc330d880b78763b616abd68a7b3275f0), [`cea2dbf`](https://github.com/JSPrismarine/JSPrismarine/commit/cea2dbf0270c0f6f7157b2db7d944c1ce7f3325b)]:
  - @jsprismarine/errors@0.30.2
  - @jsprismarine/content@0.30.2
  - @jsprismarine/mapping@0.30.2
  - @jsprismarine/minecraft@0.30.2
  - @jsprismarine/molang@0.30.2
  - @jsprismarine/packs@0.30.2

## 0.30.1

### Patch Changes

- Updated dependencies []:
  - @jsprismarine/content@0.30.1
  - @jsprismarine/errors@0.30.1
  - @jsprismarine/mapping@0.30.1
  - @jsprismarine/minecraft@0.30.1
  - @jsprismarine/molang@0.30.1
  - @jsprismarine/packs@0.30.1

## 0.30.0

### Patch Changes

- [#4404](https://github.com/JSPrismarine/JSPrismarine/pull/4404) [`d4f90c8`](https://github.com/JSPrismarine/JSPrismarine/commit/d4f90c8105d4c047ff4f8f288635e1543a11e0c1) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies
- Updated dependencies [[`d4f90c8`](https://github.com/JSPrismarine/JSPrismarine/commit/d4f90c8105d4c047ff4f8f288635e1543a11e0c1), [`9b99b2d`](https://github.com/JSPrismarine/JSPrismarine/commit/9b99b2d20eb101ce915d3a7946e24113ca96ba30), [`6678dd7`](https://github.com/JSPrismarine/JSPrismarine/commit/6678dd780052807929fa7f0e046b7a995193f1db)]:
  - @jsprismarine/content@0.30.0
  - @jsprismarine/errors@0.30.0
  - @jsprismarine/mapping@0.30.0
  - @jsprismarine/minecraft@0.30.0
  - @jsprismarine/molang@0.30.0
  - @jsprismarine/packs@0.30.0

## 0.29.2

### Patch Changes

- [#4361](https://github.com/JSPrismarine/JSPrismarine/pull/4361) [`2a3bd3b`](https://github.com/JSPrismarine/JSPrismarine/commit/2a3bd3b8d42d7fcb35e827dffd89a0e9d73b46fa) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4378](https://github.com/JSPrismarine/JSPrismarine/pull/4378) [`a272d3e`](https://github.com/JSPrismarine/JSPrismarine/commit/a272d3ed6a5cbd14efb007f2623f26d9dcf08751) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies
- Updated dependencies [[`2a3bd3b`](https://github.com/JSPrismarine/JSPrismarine/commit/2a3bd3b8d42d7fcb35e827dffd89a0e9d73b46fa), [`a272d3e`](https://github.com/JSPrismarine/JSPrismarine/commit/a272d3ed6a5cbd14efb007f2623f26d9dcf08751)]:
  - @jsprismarine/content@0.29.2
  - @jsprismarine/errors@0.29.2
  - @jsprismarine/mapping@0.29.2
  - @jsprismarine/minecraft@0.29.2
  - @jsprismarine/molang@0.29.2
  - @jsprismarine/packs@0.29.2

## 0.29.1

### Patch Changes

- Updated dependencies []:
  - @jsprismarine/content@0.29.1
  - @jsprismarine/errors@0.29.1
  - @jsprismarine/mapping@0.29.1
  - @jsprismarine/minecraft@0.29.1
  - @jsprismarine/molang@0.29.1
  - @jsprismarine/packs@0.29.1

## 0.29.0

### Patch Changes

- [`1439759`](https://github.com/JSPrismarine/JSPrismarine/commit/1439759cd4bed675390d2b734607875a180e4795) Thanks [@filiphsps](https://github.com/filiphsps)! - The overlay pack and the generated tables cover the 1.26.70 palette. The 28 blocks 1.26.70 adds take their behavior from Java 26.4, and `minecraft:ice_crystal` and `minecraft:icicle` do too, so they are no longer reviewed Bedrock-only exceptions; `minecraft:disc_press`, which 1.26.70 drops, leaves the pack. `BLOCKS_WITHOUT_CAPTURED_GEOMETRY` lists the 28, which the shape table has no rows for ([#3106](https://github.com/JSPrismarine/JSPrismarine/issues/3106)), so each is a full cube.

- [`91d34f4`](https://github.com/JSPrismarine/JSPrismarine/commit/91d34f42811ba4b76cf4dcb57676eefcca673491) Thanks [@filiphsps](https://github.com/filiphsps)! - `minecraft:destructible_by_mining` accepts `base_time_to_destroy`, the name 1.26.70's vanilla blocks give the mining time, beside `seconds_to_destroy`. A pack block written either way loads with its hardness.

- [#4303](https://github.com/JSPrismarine/JSPrismarine/pull/4303) [`20aa87d`](https://github.com/JSPrismarine/JSPrismarine/commit/20aa87d950023bb2432b773e836e8f0bb1a97a3a) Thanks [@filiphsps](https://github.com/filiphsps)! - `behaviorFor` gives `minecraft:brittle_ice` its own `jsprismarine:brittle_ice` family in place of the glass family, and the overlay pack names it. `BlockStepOnEvent` gains `standing`, which is true when an entity stands on top of the block, as Java's `Block.stepOn` hears it, and absent when its box moved into the block.

- [#4226](https://github.com/JSPrismarine/JSPrismarine/pull/4226) [`8981544`](https://github.com/JSPrismarine/JSPrismarine/commit/8981544a1c934d26a50971998ad827fb04620e1b) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4244](https://github.com/JSPrismarine/JSPrismarine/pull/4244) [`5c91d85`](https://github.com/JSPrismarine/JSPrismarine/commit/5c91d854e3f5f02af6838a04383ee93c03282983) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4336](https://github.com/JSPrismarine/JSPrismarine/pull/4336) [`07f9976`](https://github.com/JSPrismarine/JSPrismarine/commit/07f9976724ec64452e2a779db65863514000944a) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [`fa6c726`](https://github.com/JSPrismarine/JSPrismarine/commit/fa6c72690a030e9abc8dbb00746fdca413431f10) Thanks [@filiphsps](https://github.com/filiphsps)! - `behaviorFor` gives `minecraft:ice_crystal` the dripstone family that holds the amethyst clusters, so it pops off without the face it grows from and drops itself, gives `minecraft:packed_ice_bricks` and `minecraft:chiseled_packed_ice` the plain block family, and gives `minecraft:packed_ice`, `minecraft:blue_ice` and `minecraft:brittle_ice` the glass family, which drops the block only to silk touch. The ice family had claimed all six by name, which left water where they broke. The ice family no longer skips packed and blue ice on a random tick, since it holds only ice and frosted ice.

- [#4300](https://github.com/JSPrismarine/JSPrismarine/pull/4300) [`1fedd5a`](https://github.com/JSPrismarine/JSPrismarine/commit/1fedd5a7175863a13db24896d849e06d1bbbcd1f) Thanks [@filiphsps](https://github.com/filiphsps)! - `behaviorFor('minecraft:icicle')` answers `jsprismarine:dripstone` rather than `jsprismarine:ice`, since Java 26.4's `IcicleBlock` is a `SpeleothemBlock` like pointed dripstone. A placed icicle now points, joins a column, falls and breaks as Java's does, and no longer melts as an ice block.

- [#4314](https://github.com/JSPrismarine/JSPrismarine/pull/4314) [`becb393`](https://github.com/JSPrismarine/JSPrismarine/commit/becb39334042887974d32de6d59e5e5d2e77104f) Thanks [@filiphsps](https://github.com/filiphsps)! - The vanilla overlay's `icicle.block.json` names `jsprismarine:dripstone` as its behavior, matching `behaviorFor('minecraft:icicle')`. It still named `jsprismarine:plain_block`, so a server reading the shipped pack ran no speleothem behavior for the icicle.

- [#4184](https://github.com/JSPrismarine/JSPrismarine/pull/4184) [`229e452`](https://github.com/JSPrismarine/JSPrismarine/commit/229e452fc66daf93069ca97078bf953dc3c3d637) Thanks [@filiphsps](https://github.com/filiphsps)! - `collisionShapeOf` now reads a `minecraft:collision_box` with its x axis mirrored, as Bedrock draws it, so a pack block's step lies on the half of the cell the client shows. A box with `origin: [0, 8, -8]` and `size: [8, 8, 8]` spans x 0 to 0.5, not 0.5 to 1. `cornersOfBox` and `boxOfCorners`, new exports, hold that conversion, and the protocol's block properties and the vanilla overlay generator use them too. The vanilla overlay's asymmetric collision boxes, such as stairs, are regenerated with the same mirrored x origin, so the shapes `collisionShapeOf` returns for vanilla blocks do not change.

- [#4301](https://github.com/JSPrismarine/JSPrismarine/pull/4301) [`ea92b48`](https://github.com/JSPrismarine/JSPrismarine/commit/ea92b48c5e11d51eeb51ebdcddee705abeb7d3d9) Thanks [@filiphsps](https://github.com/filiphsps)! - The slabs, stairs and walls 1.26.70 adds, and 1.26.60's `minecraft:ice_crystal` and `minecraft:icicle`, no longer collide as full cubes ([#4269](https://github.com/JSPrismarine/JSPrismarine/issues/4269)). A block the shape table has no row for now takes the row of the captured blocks of its kind, those with its behavior family, its state schema and the same Java state, when they all share one shape. `minecraft:ice_crystal` takes `minecraft:amethyst_cluster`'s shape and `minecraft:icicle` takes `minecraft:pointed_dripstone`'s, which Java gives them too. `bedrockGeometrySourceOf` names the block a shape came from, and `bedrockCollisionTopOf` takes the state's values as a third argument.

- [#4319](https://github.com/JSPrismarine/JSPrismarine/pull/4319) [`bc974d1`](https://github.com/JSPrismarine/JSPrismarine/commit/bc974d1fccfcf9d577807b63735036cf0cd5b0a6) Thanks [@filiphsps](https://github.com/filiphsps)! - `HookActor` takes an optional `sneaking`, Java's `Entity.isSteppingCarefully`, which an `onStepOn` event for an entity standing on a block carries for a sneaking player.
- Updated dependencies [[`e264e60`](https://github.com/JSPrismarine/JSPrismarine/commit/e264e608eecb359ed1a4b5990aa72cdc5ab4d3a7), [`111234b`](https://github.com/JSPrismarine/JSPrismarine/commit/111234b4b12f1d8d1b991e95b04f69efaeb00953), [`4838996`](https://github.com/JSPrismarine/JSPrismarine/commit/483899631d88e6f632b8e4e07fa3951e7022a476), [`8f769bd`](https://github.com/JSPrismarine/JSPrismarine/commit/8f769bdefde93a5338b44553152b8f2138324bbe), [`3912f39`](https://github.com/JSPrismarine/JSPrismarine/commit/3912f399e55c4911e2f6d53a8cad47c8caeae608), [`4f0b914`](https://github.com/JSPrismarine/JSPrismarine/commit/4f0b914a50b7e88af728cb3931f6708b02e3f664), [`327f1db`](https://github.com/JSPrismarine/JSPrismarine/commit/327f1db7daa77aed4c1bdf0caf6fdbba3942fc44), [`8981544`](https://github.com/JSPrismarine/JSPrismarine/commit/8981544a1c934d26a50971998ad827fb04620e1b), [`5c91d85`](https://github.com/JSPrismarine/JSPrismarine/commit/5c91d854e3f5f02af6838a04383ee93c03282983), [`07f9976`](https://github.com/JSPrismarine/JSPrismarine/commit/07f9976724ec64452e2a779db65863514000944a), [`ac62541`](https://github.com/JSPrismarine/JSPrismarine/commit/ac6254155379d0ca7fd7f5f2b94d3fc7b9d10fd9), [`0cf249a`](https://github.com/JSPrismarine/JSPrismarine/commit/0cf249ade4ba38006e290d012ab9838e67bd12c6), [`6b54271`](https://github.com/JSPrismarine/JSPrismarine/commit/6b54271357d6ee006ad0a40cc60504475d39ce10), [`7861081`](https://github.com/JSPrismarine/JSPrismarine/commit/78610819ce27d9298aba41521ee55c6db13df1ed), [`88704c0`](https://github.com/JSPrismarine/JSPrismarine/commit/88704c05f1120d909f209f8c9885b07030f4d6ab), [`6fc6daa`](https://github.com/JSPrismarine/JSPrismarine/commit/6fc6daa97dde3575de26f08ee98cdab9f06b7176), [`eac2cb6`](https://github.com/JSPrismarine/JSPrismarine/commit/eac2cb6416fc9cef76e5bef2b6216511981f9e05), [`26d9871`](https://github.com/JSPrismarine/JSPrismarine/commit/26d9871cf1085f43e148725391db9d97f3abcca1), [`20f6d53`](https://github.com/JSPrismarine/JSPrismarine/commit/20f6d5323e19f3a98a8f756ab13f566a7fe70991), [`d54e12a`](https://github.com/JSPrismarine/JSPrismarine/commit/d54e12a1713acb99aa0d5857365c03de4f483c53), [`a98d139`](https://github.com/JSPrismarine/JSPrismarine/commit/a98d1393c4878e7c6cb9d515314242bc60dd5c99), [`7a50a12`](https://github.com/JSPrismarine/JSPrismarine/commit/7a50a12190efb5b9e3a9fe7f2e13822755b7ee50), [`265e278`](https://github.com/JSPrismarine/JSPrismarine/commit/265e278f67766eb924de47bed86809fd96cbe019), [`6fc6daa`](https://github.com/JSPrismarine/JSPrismarine/commit/6fc6daa97dde3575de26f08ee98cdab9f06b7176), [`f41f29b`](https://github.com/JSPrismarine/JSPrismarine/commit/f41f29bc33b2f9f06d7b8b08ad605d9e973cd6fa), [`88a30d9`](https://github.com/JSPrismarine/JSPrismarine/commit/88a30d9c5f7e4e73b685ca16ae6982faf328495e), [`74160e3`](https://github.com/JSPrismarine/JSPrismarine/commit/74160e3e3d9e3ba38b7930433abdea6d26303fee), [`083e733`](https://github.com/JSPrismarine/JSPrismarine/commit/083e73324616d95b458f20abc7d4504011723a48), [`e6d1c50`](https://github.com/JSPrismarine/JSPrismarine/commit/e6d1c504bbf9c7469f49cab2b9678a142f23e6cc), [`5481fc2`](https://github.com/JSPrismarine/JSPrismarine/commit/5481fc25e29b2358ee99509f178e683f49452384), [`4f0b914`](https://github.com/JSPrismarine/JSPrismarine/commit/4f0b914a50b7e88af728cb3931f6708b02e3f664), [`6c1fce8`](https://github.com/JSPrismarine/JSPrismarine/commit/6c1fce8f8c695394c6ee1f7f89e0e48e566a9604), [`df93504`](https://github.com/JSPrismarine/JSPrismarine/commit/df93504b01b52ad4e8b0e4f9e8832651b569cec3), [`4f0b914`](https://github.com/JSPrismarine/JSPrismarine/commit/4f0b914a50b7e88af728cb3931f6708b02e3f664), [`865110f`](https://github.com/JSPrismarine/JSPrismarine/commit/865110f25603658fac6a2b7d0658ccf0ea6511a3)]:
  - @jsprismarine/errors@0.29.0
  - @jsprismarine/content@0.29.0
  - @jsprismarine/mapping@0.29.0
  - @jsprismarine/minecraft@0.29.0
  - @jsprismarine/molang@0.29.0
  - @jsprismarine/packs@0.29.0

## 0.28.0

### Patch Changes

- [`63d4ae2`](https://github.com/JSPrismarine/JSPrismarine/commit/63d4ae27607c1fc9a77e8ee93183eafb737ec190) Thanks [@filiphsps](https://github.com/filiphsps)! - Give the experience Java gives for breaking a block: ores draw from their own range (coal 0 to 2, diamond and emerald 3 to 7, redstone 1 to 5), a sculk sensor and a shrieker give 5, and silk touch or a creative break gives none. Block break events carry a new `dropsExperience` flag the server sets for a survival break with the right tool.

- [`5cb97e9`](https://github.com/JSPrismarine/JSPrismarine/commit/5cb97e94daa518c076694e1ab589169f36de40a7) Thanks [@filiphsps](https://github.com/filiphsps)! - Carry Java's movement properties for each block state. The mapping's property table and the block table now hold the speed factor, jump factor, bounce restitution and fall distance reduction. The overlay writes them into `jsprismarine:block_properties` as `speed_factor`, `jump_factor`, `bounce_restitution` and `fall_distance_reduction`, only where a block differs from the default.

- [#4042](https://github.com/JSPrismarine/JSPrismarine/pull/4042) [`5046e12`](https://github.com/JSPrismarine/JSPrismarine/commit/5046e12946c4f780ce498e685cd9ed799a27d98b) Thanks [@filiphsps](https://github.com/filiphsps)! - Add the `onRemove` block hook, Java's `affectNeighborsAfterRemoval`: a write that tells its neighbors and replaces a block with a different one raises it on the block that was there, after the new block is written and before its `onPlace`. Removing redstone dust now tells the dust at its corners, a step up or down, which goes dark and redraws, and a removed tripwire hook or piece of string lets the string go. The server also tells comparators when a block they read changes, as Java's `updateNeighbourForOutputSignal` does, so a comparator follows a cake or cauldron behind it.

- [`068721f`](https://github.com/JSPrismarine/JSPrismarine/commit/068721f3e0d1cf1a8a2d2f56dc75e11e06de089d) Thanks [@filiphsps](https://github.com/filiphsps)! - Add an `onBoneMeal` block hook. The crop and sapling families implement it with Java's rules. A crop or stem grows two to five stages and a beetroot a third of that. Cocoa and a sweet berry bush grow one stage, and a cave vine grows berries. A sapling advances on 45% of uses. A grown block declines the bone meal. The sapling family now grows bamboo out of a bamboo sapling, as Java's `BambooSaplingBlock` does, instead of a tree of logs that do not exist. A sapling's random tick also rolls Java's one in seven.

- [`0f2c186`](https://github.com/JSPrismarine/JSPrismarine/commit/0f2c186a19d9c08ec9ae99b551cb07dfde10bdb2) Thanks [@filiphsps](https://github.com/filiphsps)! - Connect glass panes and copper bars to their neighbors. Panes now take the pane family instead of glass, and copper bars take the bars' pane rule. A wall drops its post on a straight run whose sides are tall, as Java's `WallBlock.shouldRaisePost` does. A side under another wall is tall only where that wall has an arm. A fence gate placed beside power opens. Concrete powder placed into water, or where seagrass stands, hardens at once.

- [`b7b311a`](https://github.com/JSPrismarine/JSPrismarine/commit/b7b311a2c1a3e9692b30fd5fe5ea1694be6a1ad5) Thanks [@filiphsps](https://github.com/filiphsps)! - Give copper chests the container family: they get their block entity when placed, pair with any copper chest and take the less oxidized stage of the pair, spill their contents when broken, and oxidize, wax and scrape together with their partner.

- [`789ca10`](https://github.com/JSPrismarine/JSPrismarine/commit/789ca10470d301077f848df04bc8700fcd7b88d3) Thanks [@filiphsps](https://github.com/filiphsps)! - Take the other half of a bed or a tall plant away without a drop when a creative player breaks the bed's foot or the plant's top, as Java does, instead of letting the other half break and drop an item. Block break events carry a new `preventsDrops` flag for a creative breaker. Only sugar cane, cactus and bamboo still take the stalk above them along when broken.

- [#3999](https://github.com/JSPrismarine/JSPrismarine/pull/3999) [`b195a6a`](https://github.com/JSPrismarine/JSPrismarine/commit/b195a6ad225881ee1f231276eeaea8c70ee82121) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency glob to v14.0.7

- [#4006](https://github.com/JSPrismarine/JSPrismarine/pull/4006) [`07bd99a`](https://github.com/JSPrismarine/JSPrismarine/commit/07bd99a858b4eeb5dfa12716ed86713f43c85122) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency glob to v15

- [#4069](https://github.com/JSPrismarine/JSPrismarine/pull/4069) [`bc4383c`](https://github.com/JSPrismarine/JSPrismarine/commit/bc4383c0c8ccf265fa6625f9a7c67182fdf600b2) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency vite to v8.4.1

- [`6321e33`](https://github.com/JSPrismarine/JSPrismarine/commit/6321e33e192dd76c2b6ad589abf9dd78dbbdc68f) Thanks [@filiphsps](https://github.com/filiphsps)! - Hatch eggs as Java does: frogspawn hatches two to five tadpoles on a scheduled tick 3600 to 12000 ticks after it is placed, a sniffer egg cracks on scheduled ticks, sooner on moss, and a turtle egg cracks only on sand, every tick in the hour before dawn and rarely otherwise, with a baby turtle for each egg.

- [`b8681e4`](https://github.com/JSPrismarine/JSPrismarine/commit/b8681e4290a79cf2c169096c9bd1fa4a9fe05c61) Thanks [@filiphsps](https://github.com/filiphsps)! - Add the `onExplosionHit` block hook, raised when a blast that triggers blocks reaches one, and answer it as Java does: a button presses, a lever flips, a door, trapdoor or fence gate swings unless it is iron or powered, a bell rings and a lit candle goes out.

- [`65161af`](https://github.com/JSPrismarine/JSPrismarine/commit/65161af0f2b1cbbded9e3ac987f837e142f7ef44) Thanks [@filiphsps](https://github.com/filiphsps)! - Hand the player the plant a flower pot gives back, as Java's `FlowerPotBlock.useWithoutItem` does, instead of dropping it on the ground. A block's `onPlayerInteract` result can now carry `givesItem`, which the server puts in the inventory, or on the ground when that is full.

- [#4031](https://github.com/JSPrismarine/JSPrismarine/pull/4031) [`60fad86`](https://github.com/JSPrismarine/JSPrismarine/commit/60fad86dd3be58db4ece7f8c79b706f0f0fc54f2) Thanks [@filiphsps](https://github.com/filiphsps)! - Kelp, cave vines and twisting and weeping vines whose plant beyond them is cut away become the head of the plant at an age drawn afresh below 25, as Java's `GrowingPlantBodyBlock` does, so a cut plant can grow again. A cave vine keeps its berries ([#3993](https://github.com/JSPrismarine/JSPrismarine/issues/3993)).
  
  `BlockNeighborChangedEvent` gains an optional `previous`, the neighbor before the change, and the block-behaviors harness's `neighborChanged` takes it. The server reports it for every write that notifies its neighbors: `ContentBlockAccess.notifyNeighbors` takes the block the change replaced, and `ServerBlockWorld` gains `notifyNeighbors`, which passes it on.
  
  Breaking: code outside this package that implements `ServerBlockWorld` has to add `notifyNeighbors`.

- [`4c72ab2`](https://github.com/JSPrismarine/JSPrismarine/commit/4c72ab2b990c3b819c6560ce1a2c3902cb223ca9) Thanks [@filiphsps](https://github.com/filiphsps)! - Give huge mushroom blocks a family of their own, `jsprismarine:huge_mushroom`, so the plain blocks react to no neighbor again and the server sends them no neighbor updates.

- [`c993aa5`](https://github.com/JSPrismarine/JSPrismarine/commit/c993aa5e940a8cbdbd1fe51716144a26a5e8dbf2) Thanks [@filiphsps](https://github.com/filiphsps)! - Release a silverfish from an infested block broken without silk touch or caught in a blast, as Java does. The infested blocks get a `jsprismarine:infested` family of their own.

- [`9dab689`](https://github.com/JSPrismarine/JSPrismarine/commit/9dab68982804727e5e467b148cd60dc6e788adb6) Thanks [@filiphsps](https://github.com/filiphsps)! - Give every lightning rod, at every stage of oxidation, the `jsprismarine:lightning_rod` family: redstone no longer powers a rod, a struck rod powers for 8 ticks, and an unwaxed one weathers and takes wax and an axe. Adds the `rules/lightning` entry point, whose `strikeLightning` does a bolt's work on the blocks: the fires it lights on normal and hard, soul fire over soul sand, and the rod it powers.

- [`27a77f1`](https://github.com/JSPrismarine/JSPrismarine/commit/27a77f17540c5a5529c8a8501ac91f69f589885b) Thanks [@filiphsps](https://github.com/filiphsps)! - Keep blocks standing where Java keeps them when a neighbor changes. Huge mushroom blocks, mangrove roots and chains no longer break when the block under them goes. They now take the plain block family instead of the plant and climbing families. A candle stays without a block under it, as Java's does. A candle cake still breaks. A flower pot no longer breaks when the block under it goes.

- [`b3cfe3e`](https://github.com/JSPrismarine/JSPrismarine/commit/b3cfe3ecaf42867c622c362741f09b29adbc8956) Thanks [@filiphsps](https://github.com/filiphsps)! - Refuse a placement Java's item refuses. A new `survivesPlacement` block hook answers whether a block would stay where it goes. Every family with an `onPlace` or neighbor rule implements it by running those rules in a scratch world, and the server keeps the item in hand when the answer is no. So a door, torch, rail, wire or plant with nothing to hold it is no longer placed. A door is also refused under a block that does not give way, instead of overwriting it. Seagrass and kelp go down only in water. A sea pickle is placed dead out of water, and it and seagrass stand on stone as on sand. A torch picks floor or wall from the player's look, as Java's does. Bamboo and kelp blocks no longer break without soil under them, and the bamboo shelf acts as a shelf.

- [`6357ccc`](https://github.com/JSPrismarine/JSPrismarine/commit/6357ccca90d94cfad984c27c8f7e7ccb40c03cdc) Thanks [@filiphsps](https://github.com/filiphsps)! - Add the `onProjectileHit` block hook and answer it as Java does: a burning projectile lights a candle and a campfire and primes TNT, a fast thrown trident breaks pointed dripstone and a sulfur spike, a projectile that may break blocks breaks a chorus flower, and a projectile rings a bell and amethyst and tips a big dripleaf over.

- [`3644077`](https://github.com/JSPrismarine/JSPrismarine/commit/3644077e99595d53a6a47381a3c889e12013687a) Thanks [@filiphsps](https://github.com/filiphsps)! - Give the tripwire the redstone family under its Bedrock name, `trip_wire`, and connect it to the tripwire and hooks beside it when it is placed and when a neighbor changes, as Java's `TripWireBlock` does.
- Updated dependencies [[`3ed14b2`](https://github.com/JSPrismarine/JSPrismarine/commit/3ed14b290c296fd1616df14f0f1a34cc613a13c7), [`5cb97e9`](https://github.com/JSPrismarine/JSPrismarine/commit/5cb97e94daa518c076694e1ab589169f36de40a7), [`31b7472`](https://github.com/JSPrismarine/JSPrismarine/commit/31b7472d6ce32640e9eb7006ecbdc5afa65e1dc3), [`1f9e1dc`](https://github.com/JSPrismarine/JSPrismarine/commit/1f9e1dc165fa0e077702fe1be7b1e20127d3edba), [`b195a6a`](https://github.com/JSPrismarine/JSPrismarine/commit/b195a6ad225881ee1f231276eeaea8c70ee82121), [`07bd99a`](https://github.com/JSPrismarine/JSPrismarine/commit/07bd99a858b4eeb5dfa12716ed86713f43c85122), [`bc4383c`](https://github.com/JSPrismarine/JSPrismarine/commit/bc4383c0c8ccf265fa6625f9a7c67182fdf600b2), [`34e12d5`](https://github.com/JSPrismarine/JSPrismarine/commit/34e12d5c2666427a3cf59c9cdf810859299ab220), [`8b57cda`](https://github.com/JSPrismarine/JSPrismarine/commit/8b57cdae9d6948ce80fbcc512faa1c520e70e0c7), [`7a8ae5a`](https://github.com/JSPrismarine/JSPrismarine/commit/7a8ae5ab4869aeb957a561ab5b698c334c249bde), [`124c13a`](https://github.com/JSPrismarine/JSPrismarine/commit/124c13a195bb98eeb8f94b88608111c2937a44a2), [`89ae12e`](https://github.com/JSPrismarine/JSPrismarine/commit/89ae12e4bc77970f3f6233731659db7bb1b94454), [`8f1a755`](https://github.com/JSPrismarine/JSPrismarine/commit/8f1a7551bdbe56659f87dc26a06bcfc7e16e3d99)]:
  - @jsprismarine/mapping@0.28.0
  - @jsprismarine/minecraft@0.28.0
  - @jsprismarine/content@0.28.0
  - @jsprismarine/errors@0.28.0
  - @jsprismarine/molang@0.28.0
  - @jsprismarine/packs@0.28.0

## 0.27.0

### Minor Changes

- [#3811](https://github.com/JSPrismarine/JSPrismarine/pull/3811) [`3080c0f`](https://github.com/JSPrismarine/JSPrismarine/commit/3080c0f9e854591991500c408533b2cf27272ddd) Thanks [@filiphsps](https://github.com/filiphsps)! - Molang is versioned the way the engine versions it. `MOLANG_VERSIONS` lists every number of the engine's `MolangVersion` enum with the engine version that introduced it. `molangVersionFor` reduces a pack's `min_engine_version` to one of those numbers, and `Molang.compile` takes the number as `version` and caches by it. A loaded `Definition` carries its pack's `min_engine_version`. A parsed block document records the Molang version of its pack as `molangVersion`, and its permutation conditions compile under that version.
  
  `buildBlockProperties` now writes a pack block's definition as a Bedrock Dedicated Server 1.26.60.6 sends it:
  
  - Each block declares its pack's Molang version rather than 13. `MOLANG_VERSION` is gone.
  - `bone_visibility` values are strings.
  - `ignoreGeometryForIsSolid`, the third `packed_bools` bit and the full block's `full_block_v1` form follow the file's `format_version`.
  - A disabled selection box keeps the full block's box.
  - A boolean `ambient_occlusion` travels as 1 or 0.
  - A block with no client-side component has no `components` compound.
  
  A `BlockComponentTranslation` now takes the file's `format_version` as a second argument.

### Patch Changes

- [#3782](https://github.com/JSPrismarine/JSPrismarine/pull/3782) [`70924dd`](https://github.com/JSPrismarine/JSPrismarine/commit/70924dd5d70e19c29277b43037fbd3fd977b7f8c) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `replacingClicked` to `BlockPlaceEvent` and `BlockPlacementContext`: whether the new block replaced the one clicked, such as short grass, rather than going against its face. It is optional, so a host that does not set it keeps working and has every placement read as a click against the face.

- [#3889](https://github.com/JSPrismarine/JSPrismarine/pull/3889) [`47e3a38`](https://github.com/JSPrismarine/JSPrismarine/commit/47e3a389a2f9781fa30d21828bc465bd89e6cfce) Thanks [@filiphsps](https://github.com/filiphsps)! - Read a block's traits from format version 1.20.20 on, where they left experimental, rather than from 1.26.20, and fold each `tag:<name>` component into the block's `minecraft:tags`. The Sift's 1.21.80 portal and 1.21.100 slabs lost their trait states, so `BlockPermutation.resolve` refused the portal's `minecraft:cardinal_direction` and the client could not draw them, and its `tag:` components gave its blocks no tags. Closes [#3879](https://github.com/JSPrismarine/JSPrismarine/issues/3879).

- [#3864](https://github.com/JSPrismarine/JSPrismarine/pull/3864) [`9b87dd9`](https://github.com/JSPrismarine/JSPrismarine/commit/9b87dd967ec02d3a161a964947f5925577db49be) Thanks [@filiphsps](https://github.com/filiphsps)! - A cauldron swaps the bucket or bottle in the hand instead of dropping one on the ground. Pouring a water bucket into a cauldron used to drop an empty bucket and keep the full one, so every pour gave out a free bucket. An `onPlayerInteract` block hook can now answer `{ consumed: true, heldItemBecomes: '<identifier>' }`: the server turns one of the held item into that item, puts it in the hand when it was the last one, and otherwise adds it to the inventory, or drops it when the inventory is full. A creative player keeps the held item and gets the new one only when the inventory holds none. The cauldron family answers this way for buckets and bottles.

- [#3743](https://github.com/JSPrismarine/JSPrismarine/pull/3743) [`ddbf63c`](https://github.com/JSPrismarine/JSPrismarine/commit/ddbf63cd7d5c971e4ef224f11c72f5227acc5816) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#3758](https://github.com/JSPrismarine/JSPrismarine/pull/3758) [`f71822e`](https://github.com/JSPrismarine/JSPrismarine/commit/f71822e9a631edf44c55b8fbe70dfc9a728e78cc) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#3852](https://github.com/JSPrismarine/JSPrismarine/pull/3852) [`9bb0384`](https://github.com/JSPrismarine/JSPrismarine/commit/9bb038416c87b34dfe469e2febe5d0ed8707afb8) Thanks [@filiphsps](https://github.com/filiphsps)! - A material instance's `ambient_occlusion` may be the older boolean form, which reads as 1 or 0. A pack that wrote `false`, as Bedrock Dynamic Lights does, used to fail `minecraft:material_instances` on all its blocks with a content error.
- Updated dependencies [[`2625130`](https://github.com/JSPrismarine/JSPrismarine/commit/2625130f47f326564e73a8864cc541edf3cea504), [`44c0251`](https://github.com/JSPrismarine/JSPrismarine/commit/44c02515fa4810e75de3185001a8490aa7766ebd), [`c836dac`](https://github.com/JSPrismarine/JSPrismarine/commit/c836dac76a41e697fb7c8d1594224cdaf5cdbece), [`edb1160`](https://github.com/JSPrismarine/JSPrismarine/commit/edb116075c62fa251747acaf9d6db80bf1b448c4), [`3a7e94b`](https://github.com/JSPrismarine/JSPrismarine/commit/3a7e94b89acda05d76e99409711ea15afd122c0f), [`d4faaf4`](https://github.com/JSPrismarine/JSPrismarine/commit/d4faaf4250ea34c1f244a7a5047072c7dcff8b6b), [`17718cc`](https://github.com/JSPrismarine/JSPrismarine/commit/17718cc881c0d491e01c5f35dae0e3b9bf21dc5e), [`88fc786`](https://github.com/JSPrismarine/JSPrismarine/commit/88fc78645d05b732a620dbfcc6ee2a106950c093), [`9684f81`](https://github.com/JSPrismarine/JSPrismarine/commit/9684f8141a8cfe1a17f21d48afa34521379a75b9), [`ddbf63c`](https://github.com/JSPrismarine/JSPrismarine/commit/ddbf63cd7d5c971e4ef224f11c72f5227acc5816), [`f71822e`](https://github.com/JSPrismarine/JSPrismarine/commit/f71822e9a631edf44c55b8fbe70dfc9a728e78cc), [`ffb86ad`](https://github.com/JSPrismarine/JSPrismarine/commit/ffb86ad9e67431eeb9f1568ea66758a5cbffd050), [`78a7882`](https://github.com/JSPrismarine/JSPrismarine/commit/78a788299aea78261d12c200641934a48ee1e30b), [`cf7fe3c`](https://github.com/JSPrismarine/JSPrismarine/commit/cf7fe3c485a52482dcdbda6da2f822749b256f36), [`7756f1c`](https://github.com/JSPrismarine/JSPrismarine/commit/7756f1c349bb40b381252a231d6fd4b6518ae997), [`ce0f038`](https://github.com/JSPrismarine/JSPrismarine/commit/ce0f038e31a3976859d62295b8f04786cdbb0eb3), [`6580502`](https://github.com/JSPrismarine/JSPrismarine/commit/6580502b8aa1bab3091d98d581fd3501d5049b36), [`832bd7b`](https://github.com/JSPrismarine/JSPrismarine/commit/832bd7b2e1237f1cc98622cdcb1c21a3a6d37503), [`68a0e1b`](https://github.com/JSPrismarine/JSPrismarine/commit/68a0e1b820981bab5d69830066d824ca937e1021), [`14aeb2c`](https://github.com/JSPrismarine/JSPrismarine/commit/14aeb2cf0b75913f02907de47112af392f517d53), [`c35144a`](https://github.com/JSPrismarine/JSPrismarine/commit/c35144acb33d5b1a6237c523595df8674e349a0f), [`a72e83e`](https://github.com/JSPrismarine/JSPrismarine/commit/a72e83e86b6a3d1a24fb422c7b835c4c50a84ac3), [`edb0aca`](https://github.com/JSPrismarine/JSPrismarine/commit/edb0aca4ea9cf705456e84948490819691f2da5a), [`9d84682`](https://github.com/JSPrismarine/JSPrismarine/commit/9d846821f5c62f6591f45c77fec261801a5d9021), [`c4aa27d`](https://github.com/JSPrismarine/JSPrismarine/commit/c4aa27d8e035b66c02ef5e2997a6c81141646cfe), [`0cd4ddb`](https://github.com/JSPrismarine/JSPrismarine/commit/0cd4ddb62d4a05f212368dbca7f217a8bb3a7f08), [`fd07315`](https://github.com/JSPrismarine/JSPrismarine/commit/fd07315101923766c69a1f1fd2981de9afb9cf99), [`5d3699e`](https://github.com/JSPrismarine/JSPrismarine/commit/5d3699e81d3d68ee727a3c932379cd6b6ab526ef), [`2b5358c`](https://github.com/JSPrismarine/JSPrismarine/commit/2b5358c9b6be965d48af4670f786edc8c90861c0), [`37722e2`](https://github.com/JSPrismarine/JSPrismarine/commit/37722e2d12c913328b9dfa9776e70b6300868d5e), [`3080c0f`](https://github.com/JSPrismarine/JSPrismarine/commit/3080c0f9e854591991500c408533b2cf27272ddd), [`dfe4b85`](https://github.com/JSPrismarine/JSPrismarine/commit/dfe4b85f7b9c075988d0231f4fb48e572e332ce1)]:
  - @jsprismarine/packs@0.27.0
  - @jsprismarine/errors@0.27.0
  - @jsprismarine/mapping@0.27.0
  - @jsprismarine/content@0.27.0
  - @jsprismarine/minecraft@0.27.0
  - @jsprismarine/molang@0.27.0

## 0.26.0

### Minor Changes

- [`ea601a5`](https://github.com/JSPrismarine/JSPrismarine/commit/ea601a5497b38b1357c3c83d23e202921ef5b698) Thanks [@filiphsps](https://github.com/filiphsps)! - `bedrockBlockPropertiesOf` answers `mapColor`, the block state's Java `MapColor` by its constant's name in lower case, such as `grass`, `water` or `none`, and `waterloggedMapColor` for the barrier and the light blocks, whose waterlogged states Java gives `water`. Both are the block's own color, before a map draws a waterlogged block without a sturdy top as its water. `BedrockBlockProperties` requires `mapColor`, so code that builds one needs it: a `BlockPropertySource` passed to `generateVanillaOverlay` in `@jsprismarine/blocks` has to return it from `propertiesOf`. `BEDROCK_ONLY_FALLBACK` gives `none`.

### Patch Changes

- [#3687](https://github.com/JSPrismarine/JSPrismarine/pull/3687) [`b2406b9`](https://github.com/JSPrismarine/JSPrismarine/commit/b2406b966f2ffafa7ab2ec5511821b8296d80dd5) Thanks [@filiphsps](https://github.com/filiphsps)! - Break the last blocks that floated without support, as Java does. A sculk vein pops once no face it covers is held, a sulfur spike pops without the block it grows from, as pointed dripstone does, and a bell on a wall pops without that wall. A bubble column now follows the block below it: it drags down over magma, pushes up over soul sand, and turns back into water over anything else.

- [#3709](https://github.com/JSPrismarine/JSPrismarine/pull/3709) [`ec53015`](https://github.com/JSPrismarine/JSPrismarine/commit/ec53015a6a6466cc10c65f7ce3df31238b49ac7b) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#3727](https://github.com/JSPrismarine/JSPrismarine/pull/3727) [`caf9c62`](https://github.com/JSPrismarine/JSPrismarine/commit/caf9c62fb12a14400caeecbc2e9b4a916aa30143) Thanks [@filiphsps](https://github.com/filiphsps)! - Say in a placement event whether the placer was sneaking, as Java's `isSecondaryUseActive` does. Pointed dripstone placed by a sneaking player keeps its tip rather than merging with the tip it meets.
- Updated dependencies [[`ec53015`](https://github.com/JSPrismarine/JSPrismarine/commit/ec53015a6a6466cc10c65f7ce3df31238b49ac7b), [`6b879ba`](https://github.com/JSPrismarine/JSPrismarine/commit/6b879ba04da81bbc81e3d9652c70c8699d91130f), [`42d89cb`](https://github.com/JSPrismarine/JSPrismarine/commit/42d89cb12a2d727d59651fb0b3799e39bc9871bd), [`ea601a5`](https://github.com/JSPrismarine/JSPrismarine/commit/ea601a5497b38b1357c3c83d23e202921ef5b698), [`6d89071`](https://github.com/JSPrismarine/JSPrismarine/commit/6d89071895723672f4ecc0bbf86e3bbf3d06cb3a)]:
  - @jsprismarine/content@0.26.0
  - @jsprismarine/errors@0.26.0
  - @jsprismarine/mapping@0.26.0
  - @jsprismarine/minecraft@0.26.0
  - @jsprismarine/molang@0.26.0
  - @jsprismarine/packs@0.26.0

## 0.25.0

### Patch Changes

- [#3656](https://github.com/JSPrismarine/JSPrismarine/pull/3656) [`d8c99ac`](https://github.com/JSPrismarine/JSPrismarine/commit/d8c99ace8564fd624413a972103b4e057a4a916f) Thanks [@filiphsps](https://github.com/filiphsps)! - Command blocks keep the command a player sets and run it. An operator in creative mode opens a command block's screen, and the edit is stored in the block's `CommandBlock` block entity, under Bedrock's own tags. An impulse block runs on the rising edge of redstone power, a repeating block runs every tick while powered or always active, and the chain blocks in front of a block that ran follow it, with conditional blocks reading the success of the block behind them. Bedrock's tick delay and "execute on first tick" apply, and a comparator reads a block's success count. The `commandblocksenabled` game rule turns them off.
  
  A command block minecart keeps a command it is given and runs it, as the cart, every four ticks over a powered activator rail, as Java's does. Its screen does not show the stored command yet ([#3655](https://github.com/JSPrismarine/JSPrismarine/issues/3655)).
  
  `@jsprismarine/block-behaviors` adds the `jsprismarine:command_block` family and an optional `WorldActions.runCommand`. A `CommandSource` can carry a `name` that `/say` and `/me` speak as when it has no entity.
- Updated dependencies [[`dda9dbe`](https://github.com/JSPrismarine/JSPrismarine/commit/dda9dbe5ebfdcdc338e37bf24ae8fe561c9308bb), [`2132959`](https://github.com/JSPrismarine/JSPrismarine/commit/2132959244601c90055b091a4273a008eadf0f3d), [`d4adb53`](https://github.com/JSPrismarine/JSPrismarine/commit/d4adb5381a368d2076a0648ce2522c12cf72ab48), [`56f9c4c`](https://github.com/JSPrismarine/JSPrismarine/commit/56f9c4c28271d8a4ed3a1e223132a91f3625829a), [`dcc1390`](https://github.com/JSPrismarine/JSPrismarine/commit/dcc1390bbec407e17107daffdf3280af232df2d9), [`27c272f`](https://github.com/JSPrismarine/JSPrismarine/commit/27c272f90af03738b7fd9778e2bddea955fe9cb6), [`d1e9714`](https://github.com/JSPrismarine/JSPrismarine/commit/d1e97142dcfdab12f895719eca9bcbee78346c9a), [`47aad59`](https://github.com/JSPrismarine/JSPrismarine/commit/47aad598440fd81e5177c60ffeb49972ce697960), [`fc513cf`](https://github.com/JSPrismarine/JSPrismarine/commit/fc513cf74a16caf6f9da30f3323b094c519d1043), [`253f214`](https://github.com/JSPrismarine/JSPrismarine/commit/253f214c096cad79e6f53cd8a88a828b262af315), [`c053dfc`](https://github.com/JSPrismarine/JSPrismarine/commit/c053dfcdd32006386469c31b8448cdfa33b9333f), [`239659a`](https://github.com/JSPrismarine/JSPrismarine/commit/239659a6927aa7f2b713ad994fe92fab0f2cece9), [`fea2fcd`](https://github.com/JSPrismarine/JSPrismarine/commit/fea2fcd1d4424bf4c766ba996e9eb0ceb742310a), [`055b1ca`](https://github.com/JSPrismarine/JSPrismarine/commit/055b1ca984f47515b42af6109ea88a7ec7b4d451), [`f76f4f2`](https://github.com/JSPrismarine/JSPrismarine/commit/f76f4f25eb0449327fcc06b46797588a0b6879ff), [`c6fc056`](https://github.com/JSPrismarine/JSPrismarine/commit/c6fc056233588d453bcb33febae92189ecfc8b4b)]:
  - @jsprismarine/errors@0.25.0
  - @jsprismarine/packs@0.25.0
  - @jsprismarine/content@0.25.0
  - @jsprismarine/mapping@0.25.0
  - @jsprismarine/minecraft@0.25.0
  - @jsprismarine/molang@0.25.0

## 0.24.0

### Patch Changes

- [`f60848b`](https://github.com/JSPrismarine/JSPrismarine/commit/f60848bcfa396c2070d18a7f9324e08b92b909e5) Thanks [@filiphsps](https://github.com/filiphsps)! - Pop candles and candle cakes with nothing underneath, as Java's `CandleBlock` and `CandleCakeBlock` do, and give copper torches and copper lanterns the torch and lantern families, so they need the block they stand or hang on like any torch or lantern while the lantern family still weathers, waxes and scrapes them.

- [#3554](https://github.com/JSPrismarine/JSPrismarine/pull/3554) [`f601458`](https://github.com/JSPrismarine/JSPrismarine/commit/f601458356766013707b4b0253ff534d73c8ce68) Thanks [@filiphsps](https://github.com/filiphsps)! - Dampen light by each block state as Java does. The vanilla overlay wrote per-state light emission but one light dampening per block, so a full snow layer let light through, and a live sea pickle and a resin clump or sculk vein with no faces did not dampen it at all. Those states now carry their own `minecraft:light_dampening` permutation.

- [`9c4bd38`](https://github.com/JSPrismarine/JSPrismarine/commit/9c4bd38bc8532b277ae4eea0b75923ad81993c05) Thanks [@filiphsps](https://github.com/filiphsps)! - Pop a lily pad or frogspawn off anything but water (a lily pad also stays on ice), and a comparator without a block below it, as Java's `WaterlilyBlock`, `FrogspawnBlock` and `DiodeBlock` need. Bedrock's `waterlily` and `frog_spawn` now take the flora family.

- [`8a41ef4`](https://github.com/JSPrismarine/JSPrismarine/commit/8a41ef432e4274717875eb8bf010cff00ef435ea) Thanks [@filiphsps](https://github.com/filiphsps)! - Follow Java's piston on two rules: a retracted piston or sticky piston is pushed like any block, and a block that never breaks (an end portal frame, a light block, a command block) cannot be moved, which the vanilla overlay now marks immovable from its hardness rather than for bedrock alone.

- [`e515b52`](https://github.com/JSPrismarine/JSPrismarine/commit/e515b52206a0e9ce6223c860ab6bcb0da6483643) Thanks [@filiphsps](https://github.com/filiphsps)! - Light each block state at its own Java level. `@jsprismarine/mapping` exports `bedrockBlockStateOverridesOf`, the per-state overrides of a block's Java properties, and the vanilla overlay writes each override that changes light as a permutation, so a lit candle, an unlit campfire, a charged respawn anchor or a lit copper bulb emits what it does in Java rather than its block's one level.
- Updated dependencies [[`54ae4dd`](https://github.com/JSPrismarine/JSPrismarine/commit/54ae4dd998002a49935182a1c32a301a9c9a1c3a), [`1f3b347`](https://github.com/JSPrismarine/JSPrismarine/commit/1f3b347d94e934767993eb3506a412b01d334a0b), [`3c19f11`](https://github.com/JSPrismarine/JSPrismarine/commit/3c19f11b712b228563d7af7fc5f6df6995726fe3), [`f4eb592`](https://github.com/JSPrismarine/JSPrismarine/commit/f4eb5921862accbb5e07749c38bd1c63495587a0), [`a19ba96`](https://github.com/JSPrismarine/JSPrismarine/commit/a19ba968ae53bd5c34c9515227a9d08ff7c69e33), [`a64ab41`](https://github.com/JSPrismarine/JSPrismarine/commit/a64ab41bf639ffb0144117810600a4abf306a850), [`05f03f7`](https://github.com/JSPrismarine/JSPrismarine/commit/05f03f78e186000a5e76cc34894a61a384ca5333), [`02d9cb6`](https://github.com/JSPrismarine/JSPrismarine/commit/02d9cb69d53cf22a406dd86e95f08b2bbc48eb5c), [`a29ff83`](https://github.com/JSPrismarine/JSPrismarine/commit/a29ff83b2e5fb9d3cedabc980c4001c5baba4bb5), [`2272a78`](https://github.com/JSPrismarine/JSPrismarine/commit/2272a78ffd0754e8efff802bc7040cb17c7bdf7a), [`b30a127`](https://github.com/JSPrismarine/JSPrismarine/commit/b30a1272d2d0ebee7e6c73c69d6b2c87ba06e9fa), [`64126de`](https://github.com/JSPrismarine/JSPrismarine/commit/64126de681d7b3cfad3f415a3dfa3e5e50afa6ca), [`cce50d8`](https://github.com/JSPrismarine/JSPrismarine/commit/cce50d8d16917a3ad6843be08c35e15af5aab7c4), [`e515b52`](https://github.com/JSPrismarine/JSPrismarine/commit/e515b52206a0e9ce6223c860ab6bcb0da6483643)]:
  - @jsprismarine/errors@0.24.0
  - @jsprismarine/mapping@0.24.0
  - @jsprismarine/content@0.24.0
  - @jsprismarine/minecraft@0.24.0
  - @jsprismarine/molang@0.24.0
  - @jsprismarine/packs@0.24.0

## 0.23.2

### Patch Changes

- Updated dependencies [[`5f48cd1`](https://github.com/JSPrismarine/JSPrismarine/commit/5f48cd10e4ca5b53ef19ebd214b70b1de18acca9)]:
  - @jsprismarine/errors@0.23.2
  - @jsprismarine/content@0.23.2
  - @jsprismarine/mapping@0.23.2
  - @jsprismarine/minecraft@0.23.2
  - @jsprismarine/molang@0.23.2
  - @jsprismarine/packs@0.23.2

## 0.23.1

### Patch Changes

- [#3481](https://github.com/JSPrismarine/JSPrismarine/pull/3481) [`fd86ce8`](https://github.com/JSPrismarine/JSPrismarine/commit/fd86ce879e71bb55a64d0b7fd379a2016c8a3d9f) Thanks [@filiphsps](https://github.com/filiphsps)! - Export the types the public API already uses, so a consumer can name what a function takes or returns. Each package's entry point now exports the interfaces, type aliases and classes its exported signatures reference, and `@jsprismarine/prismarine` and `@jsprismarine/script-host` publish the modules that define them.
  
  `@jsprismarine/protocol` exports five wire types under new names, because the packet API already uses the plain names for other types: `ActorLinkFields`, `AbilityLayerFields`, `SerializedAbilitiesDataFields`, `GameRuleFields` and `UUIDValue`.
- Updated dependencies [[`fd86ce8`](https://github.com/JSPrismarine/JSPrismarine/commit/fd86ce879e71bb55a64d0b7fd379a2016c8a3d9f), [`8876fae`](https://github.com/JSPrismarine/JSPrismarine/commit/8876faec0d0cbd4232446e5081338461e420450e)]:
  - @jsprismarine/errors@0.23.1
  - @jsprismarine/mapping@0.23.1
  - @jsprismarine/minecraft@0.23.1
  - @jsprismarine/packs@0.23.1
  - @jsprismarine/content@0.23.1
  - @jsprismarine/molang@0.23.1

## 0.23.0

### Minor Changes

- [#3241](https://github.com/JSPrismarine/JSPrismarine/pull/3241) [`b41035b`](https://github.com/JSPrismarine/JSPrismarine/commit/b41035be9b61570008b3405aa169418b19081915) Thanks [@filiphsps](https://github.com/filiphsps)! - Every error the packages throw is now defined in `@jsprismarine/errors`, with a stable code, a `docs` link to its entry in the new error reference at https://jsprismarine.dev/errors/, and the values its message was built from. Each error still extends the class it did, such as `TypeError` or `CorruptionError`, and keeps its message, with three exceptions: `getGametypeName` now names the game mode it refused, the NetherNet signaling server answers a bad join path with `Expected /v1/join/<networkId>`, since braces mark a value in a catalog message, and `SnbtSyntaxError` no longer carries an `offset`.
  
  The error classes a package used to export now come from its catalog in `@jsprismarine/errors`. Import `CorruptionError`, `DatabaseLockedError` and `UnsupportedVersionError` from `@jsprismarine/errors/leveldb`, `LoginRefused` from `@jsprismarine/errors/auth`, `ZipError`, `FilterParseError`, `JsonParseError` and `BrarchiveError` from `@jsprismarine/errors/packs`, and so on for `KernelError`, `ContentError`, `BlockError`, `StructureFormatError`, `SelectorSyntaxError`, `MolangSyntaxError`, `NumberProviderError`, `NativeLibraryError`, `NetherNetUnavailableError`, `UdpPortsError`, `JoinRefusedError`, `UsageError` and `ChunkReadOutOfWindowError`. `LoginRefused` keeps its `detail`, now read from its cause. `@jsprismarine/errors` drops its `Error` class, the `ErrorKind` enum and its six error classes; `getGametypeName` and `getGametypeId` throw `MinecraftErrors.GametypeInvalid`, and `PermissionManager.setOp` throws `PrismarineServerErrors.PlayerNotFound`. `NBTStreamReader.readLength` and `expectInput` take the error class to throw instead of a message, and `fail` in `@jsprismarine/features` takes the error to throw.

- [#3270](https://github.com/JSPrismarine/JSPrismarine/pull/3270) [`5d2fb0e`](https://github.com/JSPrismarine/JSPrismarine/commit/5d2fb0eb3730e59260a09e60c130e57e5fdb099c) Thanks [@filiphsps](https://github.com/filiphsps)! - Replace the `"./*"` pattern in each export map with an entry for each module another package or the docs import, as ADR 0010 asks. A deep import of any other module no longer resolves. Import it from the package root, or ask for the module to be exported.

### Patch Changes

- [`1d022c3`](https://github.com/JSPrismarine/JSPrismarine/commit/1d022c3a59a1d33b6498f96c0aa755d85b252a19) Thanks [@filiphsps](https://github.com/filiphsps)! - A block hook's `HookBlock` carries the name of the level the block is in, and `BlockWorld.at` takes it, so a block family that runs in a second level (a torch losing its support, a scheduled tick, a random tick, a redstone update) reads and writes that level instead of the default level's world of the same dimension.

- [#3259](https://github.com/JSPrismarine/JSPrismarine/pull/3259) [`9601250`](https://github.com/JSPrismarine/JSPrismarine/commit/9601250aea5e3639b3c1a7b5371eda1d1d3e0daf) Thanks [@filiphsps](https://github.com/filiphsps)! - Declare the three blocks 1.26.60 added, `minecraft:disc_press`, `minecraft:ice_crystal` and `minecraft:icicle`, in the vanilla overlay with their display names and liquid reactions. The shape table has no row for them, so `BLOCKS_WITHOUT_CAPTURED_GEOMETRY` lists them and the overlay declares each a full cube.

- [#3218](https://github.com/JSPrismarine/JSPrismarine/pull/3218) [`e8b329d`](https://github.com/JSPrismarine/JSPrismarine/commit/e8b329d3470a38fe4af4a6bbcebba991e599178d) Thanks [@filiphsps](https://github.com/filiphsps)! - `BlockHooks` has `beforeOnPlayerPlace`, which runs before a player places a block and refuses the placement when a handler returns true, and `HookActor` carries the entity's runtime id as `entityId` when the host knows it.

- [#3466](https://github.com/JSPrismarine/JSPrismarine/pull/3466) [`14e71bb`](https://github.com/JSPrismarine/JSPrismarine/commit/14e71bb4606e91ca6a57c6f274678f933252d0af) Thanks [@filiphsps](https://github.com/filiphsps)! - Let a fluid pass between two blocks only where their collision shapes leave the face between them open, as Java's `FlowingFluid.canPassThroughWall` does, so a waterlogged bottom slab no longer lets its water out of its floor. `@jsprismarine/blocks/geometry` adds `mergedFaceOccludes` and `faceOccludesIn`, and `WorldActions` an optional `faceOccludes` hook.

- [#3364](https://github.com/JSPrismarine/JSPrismarine/pull/3364) [`2e2b61b`](https://github.com/JSPrismarine/JSPrismarine/commit/2e2b61b272cac241dc765cc46c841828e1a89beb) Thanks [@filiphsps](https://github.com/filiphsps)! - Keep twisting and weeping vines in the climbing family, which grows them on a random tick, so a fall into them costs nothing again, as Java's `minecraft:climbable` tag has it. Moving them to the crop family to grow them had taken them out of the climbing family, and a fall into one hurt.

- [#3344](https://github.com/JSPrismarine/JSPrismarine/pull/3344) [`a7591d2`](https://github.com/JSPrismarine/JSPrismarine/commit/a7591d22bc0489db3499fc7dbe3a0c6d3537b354) Thanks [@filiphsps](https://github.com/filiphsps)! - Grow twisting vines up and weeping vines down on a random tick, as Java's `TwistingVinesBlock` and `WeepingVinesBlock` do: a head younger than 25 grows one block into air at 0.1 a tick, one year older. They used to stay the length they generated at. Both now belong to the `jsprismarine:crop` family with the cave vines, rather than `jsprismarine:climbing`, which keeps ladders, chains and scaffolding off the random ticks. A twisting vine pops without a block below it and a weeping vine without one above.
- Updated dependencies [[`60edd7a`](https://github.com/JSPrismarine/JSPrismarine/commit/60edd7a1234650367fe5c2406ee402641be33ed9), [`bf419b8`](https://github.com/JSPrismarine/JSPrismarine/commit/bf419b82bfea52c095ca09b02c1c4ac955ac1d0a), [`c8e1685`](https://github.com/JSPrismarine/JSPrismarine/commit/c8e1685ae8316255d39674af9d00ac8d778f674d), [`af89e9c`](https://github.com/JSPrismarine/JSPrismarine/commit/af89e9cadd3cfd2f6652e79ada341e12ac5f66c8), [`b41035b`](https://github.com/JSPrismarine/JSPrismarine/commit/b41035be9b61570008b3405aa169418b19081915), [`b41035b`](https://github.com/JSPrismarine/JSPrismarine/commit/b41035be9b61570008b3405aa169418b19081915), [`4bda824`](https://github.com/JSPrismarine/JSPrismarine/commit/4bda8241a8631da2d205133c85fd361871d6cf61), [`7e2e6f3`](https://github.com/JSPrismarine/JSPrismarine/commit/7e2e6f3cff1f20a11a3f59aac94c68a33fa71a35), [`3e71a8d`](https://github.com/JSPrismarine/JSPrismarine/commit/3e71a8dd75bd0a97e0f8587666f60f160844ff0b), [`586269e`](https://github.com/JSPrismarine/JSPrismarine/commit/586269e324cddfe57caf4206f387895cda6d479f), [`5d2fb0e`](https://github.com/JSPrismarine/JSPrismarine/commit/5d2fb0eb3730e59260a09e60c130e57e5fdb099c), [`936970c`](https://github.com/JSPrismarine/JSPrismarine/commit/936970c04f98b392e4b753f3c89224da3d03cb49), [`57caf26`](https://github.com/JSPrismarine/JSPrismarine/commit/57caf2632f92e5da55ce6eedc4eb0be3d66190d4), [`4b590cf`](https://github.com/JSPrismarine/JSPrismarine/commit/4b590cf6c529d17d8df20d8eab9b2157dc213a19), [`349a814`](https://github.com/JSPrismarine/JSPrismarine/commit/349a81448bfc8be2f901efe14527b8c9334f11eb), [`2dd8ff2`](https://github.com/JSPrismarine/JSPrismarine/commit/2dd8ff2fda5afab035cae34e1542c73443cfeb3b), [`2d461cb`](https://github.com/JSPrismarine/JSPrismarine/commit/2d461cbe0f493a6482b19ba298df277fb95cf4bb), [`4d92994`](https://github.com/JSPrismarine/JSPrismarine/commit/4d929943617a9cd77d55fb8b2cdd6343665152b4), [`c1f1339`](https://github.com/JSPrismarine/JSPrismarine/commit/c1f1339aea746b7a86016ba68739517049d8967e), [`b29c5de`](https://github.com/JSPrismarine/JSPrismarine/commit/b29c5deca0848f515161b10344af46b7a2d8b430), [`56200a6`](https://github.com/JSPrismarine/JSPrismarine/commit/56200a61535d916f0c41a11d077752b194e4c08b), [`c500335`](https://github.com/JSPrismarine/JSPrismarine/commit/c5003358e3a7199593c6ddcdbe4bdf63f8c29fac), [`c500335`](https://github.com/JSPrismarine/JSPrismarine/commit/c5003358e3a7199593c6ddcdbe4bdf63f8c29fac), [`c500335`](https://github.com/JSPrismarine/JSPrismarine/commit/c5003358e3a7199593c6ddcdbe4bdf63f8c29fac), [`104bb4d`](https://github.com/JSPrismarine/JSPrismarine/commit/104bb4d4a3dbf7654c19294b4a1d66724d591ad3), [`6787fdd`](https://github.com/JSPrismarine/JSPrismarine/commit/6787fdd6ff50c80110f4951a0cea51214611eea0), [`e090dd7`](https://github.com/JSPrismarine/JSPrismarine/commit/e090dd75379edbfc415d84925e48af29aaa4864e), [`6e758f9`](https://github.com/JSPrismarine/JSPrismarine/commit/6e758f9de80c357c12d992bf473f1bdac86fb274), [`93a1b61`](https://github.com/JSPrismarine/JSPrismarine/commit/93a1b610493f401c4ac62881f70b3dee8c882f33), [`e1c982e`](https://github.com/JSPrismarine/JSPrismarine/commit/e1c982eeed0dfd682b5680c45c69159e21fd9ec0), [`9579362`](https://github.com/JSPrismarine/JSPrismarine/commit/9579362b4070e246d6300d2f4e2dca2ab4715124), [`f18ef7c`](https://github.com/JSPrismarine/JSPrismarine/commit/f18ef7c595f58a267b5371baab96390d0282616d), [`cf88d2f`](https://github.com/JSPrismarine/JSPrismarine/commit/cf88d2f8c2184bd4e116db888d4528fa27f5338d), [`d6c69e4`](https://github.com/JSPrismarine/JSPrismarine/commit/d6c69e43051eb091f0b4a17c0f33799f5944caf3), [`0792e2a`](https://github.com/JSPrismarine/JSPrismarine/commit/0792e2a7e6e5e98729b80df412262fd549ea3cb9), [`1c3be54`](https://github.com/JSPrismarine/JSPrismarine/commit/1c3be5465a2865072ac0f16b4848ee0cd9b6b13a), [`db04d85`](https://github.com/JSPrismarine/JSPrismarine/commit/db04d8520c1d43b88196c14229f36f5c8e71f3c1)]:
  - @jsprismarine/errors@0.23.0
  - @jsprismarine/packs@0.23.0
  - @jsprismarine/content@0.23.0
  - @jsprismarine/minecraft@0.23.0
  - @jsprismarine/molang@0.23.0
  - @jsprismarine/mapping@0.23.0

## 0.22.0

### Patch Changes

- [#3110](https://github.com/JSPrismarine/JSPrismarine/pull/3110) [`51cd835`](https://github.com/JSPrismarine/JSPrismarine/commit/51cd8359d07faf342bb191fefd3d58303ddac488) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `collisionShapeOf`, which reads a resolved block state's `minecraft:collision_box` as boxes normalized to the block's cell, and `isFullCubeShape`, which tells whether such a shape fills the cell.

- [`b1b1871`](https://github.com/JSPrismarine/JSPrismarine/commit/b1b18714efe02837d35771b5198bd529a54b6403) Thanks [@filiphsps](https://github.com/filiphsps)! - Generate each block's liquid reaction from the pinned Bedrock Dedicated Server's Script API instead of reading it from the checked-in geometry table. `bedrockLiquidReactionOf` and `isWashedAway` now read `src/tables/blockLiquidReactions.json`, which `pnpm --filter @jsprismarine/blocks run generate:liquid-reactions` writes from the `dump:bedrock` capture, so a block added by a newer capture gets its reaction. The answers are the same for every block type of 1.26.51. `blockGeometry.json` no longer has a `liquid` field.
- Updated dependencies [[`546c624`](https://github.com/JSPrismarine/JSPrismarine/commit/546c624aaeeefec693909b9e3413819d3bb45f9f), [`6c08cc8`](https://github.com/JSPrismarine/JSPrismarine/commit/6c08cc82964458a0913751e0761cdd274eaf7349), [`bf5aca9`](https://github.com/JSPrismarine/JSPrismarine/commit/bf5aca98eed1198b84057e8369d45f0651be2b51)]:
  - @jsprismarine/mapping@0.22.0
  - @jsprismarine/packs@0.22.0
  - @jsprismarine/minecraft@0.22.0
  - @jsprismarine/content@0.22.0
  - @jsprismarine/molang@0.22.0

## 0.21.0

### Patch Changes

- [#2948](https://github.com/JSPrismarine/JSPrismarine/pull/2948) [`ce4370c`](https://github.com/JSPrismarine/JSPrismarine/commit/ce4370ce748cd2a122d75d0c674e2e8660d33175) Thanks [@filiphsps](https://github.com/filiphsps)! - Fix the published type declarations for TypeScript consumers that resolve with `NodeNext` or `Node16`. Each relative import in the declaration files now names its `.js` module, so the package root exports its members instead of resolving to nothing.

- [#2973](https://github.com/JSPrismarine/JSPrismarine/pull/2973) [`5ca8ea8`](https://github.com/JSPrismarine/JSPrismarine/commit/5ca8ea810ac561c9c35ff1648cdf49ffa922379e) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency vite to v8.3.8

- [#2986](https://github.com/JSPrismarine/JSPrismarine/pull/2986) [`d82f8b2`](https://github.com/JSPrismarine/JSPrismarine/commit/d82f8b218de94e51ae474d78a44960c93dd33964) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency glob to v14.0.5

- [#3022](https://github.com/JSPrismarine/JSPrismarine/pull/3022) [`e069aee`](https://github.com/JSPrismarine/JSPrismarine/commit/e069aeec377e288603352901756e024f8bf7610c) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency glob to v14.0.6

- [#3015](https://github.com/JSPrismarine/JSPrismarine/pull/3015) [`aed0570`](https://github.com/JSPrismarine/JSPrismarine/commit/aed057021fc0c9169a6e3ec78c2b37b0b54d798a) Thanks [@coderabbitai](https://github.com/apps/coderabbitai)! - <!-- coderabbit-ai-generated:v1 -->
  
  
  Prevent pistons from pushing or pulling bedrock by marking its generated movement components immovable.
- Updated dependencies [[`ce4370c`](https://github.com/JSPrismarine/JSPrismarine/commit/ce4370ce748cd2a122d75d0c674e2e8660d33175), [`7977682`](https://github.com/JSPrismarine/JSPrismarine/commit/797768230c41b0fb03c06b30230f4ba8dd9d2d9b), [`5ca8ea8`](https://github.com/JSPrismarine/JSPrismarine/commit/5ca8ea810ac561c9c35ff1648cdf49ffa922379e), [`d82f8b2`](https://github.com/JSPrismarine/JSPrismarine/commit/d82f8b218de94e51ae474d78a44960c93dd33964), [`e069aee`](https://github.com/JSPrismarine/JSPrismarine/commit/e069aeec377e288603352901756e024f8bf7610c), [`1c6e390`](https://github.com/JSPrismarine/JSPrismarine/commit/1c6e39015c4dcc454d188dc4423d6fd8930ec21b)]:
  - @jsprismarine/content@0.21.0
  - @jsprismarine/mapping@0.21.0
  - @jsprismarine/minecraft@0.21.0
  - @jsprismarine/molang@0.21.0
  - @jsprismarine/packs@0.21.0

## 0.20.0

### Patch Changes

- Updated dependencies [[`4871ae6`](https://github.com/JSPrismarine/JSPrismarine/commit/4871ae64bf290095e3af06a7d7e13206d2989d16)]:
  - @jsprismarine/minecraft@0.20.0
  - @jsprismarine/mapping@0.20.0
  - @jsprismarine/content@0.20.0
  - @jsprismarine/molang@0.20.0
  - @jsprismarine/packs@0.20.0

## 0.19.2

### Patch Changes

- Updated dependencies []:
  - @jsprismarine/content@0.19.2
  - @jsprismarine/mapping@0.19.2
  - @jsprismarine/minecraft@0.19.2
  - @jsprismarine/molang@0.19.2
  - @jsprismarine/packs@0.19.2

## 0.19.1

### Patch Changes

- Updated dependencies [[`5129bc5`](https://github.com/JSPrismarine/JSPrismarine/commit/5129bc5166f8a781bd3f928e24b687744cdbd8c9)]:
  - @jsprismarine/mapping@0.19.1
  - @jsprismarine/content@0.19.1
  - @jsprismarine/minecraft@0.19.1
  - @jsprismarine/molang@0.19.1
  - @jsprismarine/packs@0.19.1

## 0.19.0

### Patch Changes

- [`9a914c5`](https://github.com/JSPrismarine/JSPrismarine/commit/9a914c5e493a7aac47bdf7d1e21fa9f53f3d0622) Thanks [@filiphsps](https://github.com/filiphsps)! - Cactus and sugar cane now grow, and torch flowers and lily of the valley behave as plants. The family table sent `minecraft:cactus` and `minecraft:reeds` to families with no growth rule, matched `torchflower` and `torchflower_crop` to the torch family because their names contain "torch", and left `minecraft:lily_of_the_valley` in the plain-block family with no ground support check.

- [`47d5d19`](https://github.com/JSPrismarine/JSPrismarine/commit/47d5d19bdc211dda8ca06b979dc5645791b63801) Thanks [@filiphsps](https://github.com/filiphsps)! - Concrete powder now sets into concrete of its color when water touches it, as in Java. It never did: the powder fell like sand through the engine's gravity rule but ran the plain-block family, so a powder placed next to water, or falling into it, stayed powder. The new `jsprismarine:concrete_powder` family hardens it when water touches any side but below and when it falls into water.
- Updated dependencies [[`e785c39`](https://github.com/JSPrismarine/JSPrismarine/commit/e785c393143af8f1812350c7de218f809d6e5c8e)]:
  - @jsprismarine/molang@0.19.0
  - @jsprismarine/minecraft@0.19.0
  - @jsprismarine/mapping@0.19.0
  - @jsprismarine/content@0.19.0
  - @jsprismarine/packs@0.19.0

## 0.18.0

### Patch Changes

- [#2890](https://github.com/JSPrismarine/JSPrismarine/pull/2890) [`2ed840e`](https://github.com/JSPrismarine/JSPrismarine/commit/2ed840e8fd0ec1651fbba1bdfb3e2ab728c8bfe1) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency glob to v13.0.7

- [#2893](https://github.com/JSPrismarine/JSPrismarine/pull/2893) [`2d468b0`](https://github.com/JSPrismarine/JSPrismarine/commit/2d468b068fa56b158a7fe43168368dbef0c49015) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency vite to v8.3.6

- [#2902](https://github.com/JSPrismarine/JSPrismarine/pull/2902) [`0a03bb6`](https://github.com/JSPrismarine/JSPrismarine/commit/0a03bb69b0c8b11d9432f8f306111b66d7ff3596) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency glob to v14

- [`cd2a60d`](https://github.com/JSPrismarine/JSPrismarine/commit/cd2a60d428ee7f983601dc0fdf2638bdec7e4fe5) Thanks [@filiphsps](https://github.com/filiphsps)! - Name the built files `index.js` and so on instead of `index.es.js`. Every `exports`, `main`, `module` and `bin` path in the packages points at the new names, so a consumer that imports through a package name needs no change; one that reaches into `dist/` by file name has to drop the `.es`.
- Updated dependencies [[`2ed840e`](https://github.com/JSPrismarine/JSPrismarine/commit/2ed840e8fd0ec1651fbba1bdfb3e2ab728c8bfe1), [`2d468b0`](https://github.com/JSPrismarine/JSPrismarine/commit/2d468b068fa56b158a7fe43168368dbef0c49015), [`0a03bb6`](https://github.com/JSPrismarine/JSPrismarine/commit/0a03bb69b0c8b11d9432f8f306111b66d7ff3596), [`cd2a60d`](https://github.com/JSPrismarine/JSPrismarine/commit/cd2a60d428ee7f983601dc0fdf2638bdec7e4fe5), [`7418be1`](https://github.com/JSPrismarine/JSPrismarine/commit/7418be10dd694d6bb5f284896ea80cab1efdb551)]:
  - @jsprismarine/content@0.18.0
  - @jsprismarine/mapping@0.18.0
  - @jsprismarine/minecraft@0.18.0
  - @jsprismarine/molang@0.18.0
  - @jsprismarine/packs@0.18.0

## 0.17.0

### Minor Changes

- [#2661](https://github.com/JSPrismarine/JSPrismarine/pull/2661) [`9061024`](https://github.com/JSPrismarine/JSPrismarine/commit/9061024a45c9e8b00be4963b61406d7474f2f82d) Thanks [@filiphsps](https://github.com/filiphsps)! - Remove CommonJS package outputs

### Patch Changes

- [#2795](https://github.com/JSPrismarine/JSPrismarine/pull/2795) [`09d523c`](https://github.com/JSPrismarine/JSPrismarine/commit/09d523c5fbd04af60800bee5ad2b12f2a7619e02) Thanks [@filiphsps](https://github.com/filiphsps)! - Load large startup tables from JSON assets.

- [#2795](https://github.com/JSPrismarine/JSPrismarine/pull/2795) [`3934d28`](https://github.com/JSPrismarine/JSPrismarine/commit/3934d281e96f022a0d57c95d8de99794ed6dd244) Thanks [@filiphsps](https://github.com/filiphsps)! - Reduce allocations while resolving blocks and content types.
- Updated dependencies [[`183e92c`](https://github.com/JSPrismarine/JSPrismarine/commit/183e92c7f577bc34608555a13aaa88fd64f61530), [`5d424a0`](https://github.com/JSPrismarine/JSPrismarine/commit/5d424a05c2c9721f9d6a9863949f95d290cc13a5), [`8cc701d`](https://github.com/JSPrismarine/JSPrismarine/commit/8cc701d6dc05532abf27c10d87d0a3b6dbd25b73), [`09d523c`](https://github.com/JSPrismarine/JSPrismarine/commit/09d523c5fbd04af60800bee5ad2b12f2a7619e02), [`678e192`](https://github.com/JSPrismarine/JSPrismarine/commit/678e192e09582001760956a2f215619776fffa8e), [`9061024`](https://github.com/JSPrismarine/JSPrismarine/commit/9061024a45c9e8b00be4963b61406d7474f2f82d), [`7aabb3a`](https://github.com/JSPrismarine/JSPrismarine/commit/7aabb3a82903eae555ca83bddcb409bb0a4f693c), [`3934d28`](https://github.com/JSPrismarine/JSPrismarine/commit/3934d281e96f022a0d57c95d8de99794ed6dd244)]:
  - @jsprismarine/minecraft@0.17.0
  - @jsprismarine/molang@0.17.0
  - @jsprismarine/packs@0.17.0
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

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`440e164`](https://github.com/JSPrismarine/JSPrismarine/commit/440e164b88f43548c9c4fe8ae896387157f21701) Thanks [@filiphsps](https://github.com/filiphsps)! - Expose merged Java datapack tag memberships on resolved block and item types.

### Patch Changes

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`ea083fb`](https://github.com/JSPrismarine/JSPrismarine/commit/ea083fb8d67d0c285724b73bf94b41947afc4013) Thanks [@filiphsps](https://github.com/filiphsps)! - Write captured fixed partial collision shapes into the vanilla block overlay.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`f33a57c`](https://github.com/JSPrismarine/JSPrismarine/commit/f33a57c3750488f1ed77a441ab26b7c1086eff68) Thanks [@filiphsps](https://github.com/filiphsps)! - Include captured Bedrock display names in generated block definitions.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`57f252b`](https://github.com/JSPrismarine/JSPrismarine/commit/57f252b2781508290fac2e842cf37fb652467d66) Thanks [@filiphsps](https://github.com/filiphsps)! - Stop the overlay generator from shaping the package's source.
  
  `src/overlay.ts` imported `./families.ts` with the extension so that
  `utils/generate-overlay.ts` could load it under plain `node`. The cost landed on consumers: every
  package that resolves `@jsprismarine/blocks` to its source had to set `allowImportingTsExtensions`
  and `rewriteRelativeImportExtensions` to typecheck, which `@jsprismarine/block-behaviors` and
  `@jsprismarine/engine-systems` both did.
  
  The generator is now `utils/generate-overlay.mjs`, plain JavaScript over the built `dist/`, and
  `generate:overlay` builds the package first. `src/overlay.ts` writes an ordinary extensionless
  import, and both flags are gone from this package's tsconfig. The generated overlay is unchanged
  byte for byte; no public API moved, so this is a `patch`.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`d4afedd`](https://github.com/JSPrismarine/JSPrismarine/commit/d4afeddfc1a6016173261b800813e9f248208db8) Thanks [@filiphsps](https://github.com/filiphsps)! - Emit captured state-varying collision boxes as vanilla overlay permutations.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`89a02c8`](https://github.com/JSPrismarine/JSPrismarine/commit/89a02c81dd66293ab2b303851aad61c891535081) Thanks [@filiphsps](https://github.com/filiphsps)! - Publish the per-state block geometry column no property table had. `bedrockCollisionTopOf` answers
  how high a body standing in a block's cell is held up, and `bedrockLiquidReactionOf` what a liquid
  reaching the block does to it, for all 1477 palette blocks over 22091 states.
  
  The source is a Bedrock Dedicated Server's own block table, captured in the resources submodule and
  flattened by `utils/generate-geometry.mjs` into a committed table keyed by block identifier, with
  3014 per-state overrides keyed by runtime id. Java's shapes would have been the wrong ones: a cactus
  is 0.9375 tall in Java and a full block in Bedrock, and the client decides where a player may stand.
  
  This is the column the overlay generator says it does not have, and the one physics and pathfinding
  outside the content runtime were filling with hand-written name lists.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`bfb9a31`](https://github.com/JSPrismarine/JSPrismarine/commit/bfb9a31a40c8173f1b811ee63b2308f357c47fd0) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `@jsprismarine/blocks`, the Bedrock block definition grammar and component runtime over
  `@jsprismarine/content`. `parseBlockDefinition` reads `format_version`, `minecraft:block.description`
  with its identifier, menu category, states, traits and the undocumented `internal_vanilla_data`, the
  component list and the permutations, dispatching on `format_version` to the newest of three known
  schemas at or below the file's version. `createBlockComponentRegistry` holds 56 `ComponentFactory`
  entries: the 49 names in Mojang's 1.26.20 `Components.json` with the parameter defaults those
  schemas declare, the four property components renamed at 1.19.40, `minecraft:custom_components`, and
  two this project adds for the facts Bedrock's grammar cannot hold. `BlockHooks` declares the ten
  hook names Mojang's `BlockCustomComponent` uses, so the behavior families attach through
  `BehaviorRegistry` and a future script host fits the same shape. `resolveBlocks` evaluates each
  permutation's Molang condition per state and applies its components over the base list with the
  later entry winning, groups states that match the same permutations onto one resolved type, and
  hands back a `BlockType` per identifier and a `BlockState` per palette state over a dense runtime
  id. `flattenBlockStates` precomputes solidity, light emission, light filter, blast resistance,
  hardness, friction and random ticking into typed arrays indexed by that id. The package ships the
  generated `jsprismarine_vanilla` overlay pack, a real Bedrock behavior pack declaring all 1477
  palette blocks from the Java-sourced property table, with the 182 Bedrock-only blocks on a reviewed
  exception list rather than a silent default.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`b6eccf4`](https://github.com/JSPrismarine/JSPrismarine/commit/b6eccf49493ed702c5c13eb831ad9fa54258a47d) Thanks [@filiphsps](https://github.com/filiphsps)! - Route block power changes through data-driven redstone hooks.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`e17199e`](https://github.com/JSPrismarine/JSPrismarine/commit/e17199e28be25659495b398dc05d6a48baa2b593) Thanks [@filiphsps](https://github.com/filiphsps)! - Use the interaction rotation from PlayerAuthInput when orienting placed blocks.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`18f0d0c`](https://github.com/JSPrismarine/JSPrismarine/commit/18f0d0ca7bfb691c75d2d2453eb21b0126e4a4e3) Thanks [@filiphsps](https://github.com/filiphsps)! - Derive non-colliding vanilla block components from the captured Bedrock geometry table.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`9f58b70`](https://github.com/JSPrismarine/JSPrismarine/commit/9f58b7012e39f08ef869149252312f3617c5d057) Thanks [@filiphsps](https://github.com/filiphsps)! - Dispatch entity home-block events through block behavior hooks.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`e678a6a`](https://github.com/JSPrismarine/JSPrismarine/commit/e678a6a48dd00568f1186f37f2d460b1c898f059) Thanks [@filiphsps](https://github.com/filiphsps)! - Preserve vanilla block tags in generated overlay

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`a540a4c`](https://github.com/JSPrismarine/JSPrismarine/commit/a540a4cc5879f62d5d3b39d59100200af8e3d313) Thanks [@filiphsps](https://github.com/filiphsps)! - Expose Bedrock block tags on resolved states

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`a4abb61`](https://github.com/JSPrismarine/JSPrismarine/commit/a4abb61b7a03101b4f22ebab35da281066530430) Thanks [@filiphsps](https://github.com/filiphsps)! - Add reusable access to state-specific `minecraft:light_dampening` data. Grass and mycelium now turn to dirt only beneath a dark cover that blocks more than two light levels.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`5e47439`](https://github.com/JSPrismarine/JSPrismarine/commit/5e474396321b54f696760962ceb9d24b85917640) Thanks [@filiphsps](https://github.com/filiphsps)! - Resolve redstone conductor overrides from `minecraft:redstone_conductivity` block components.

- [#2656](https://github.com/JSPrismarine/JSPrismarine/pull/2656) [`fc10888`](https://github.com/JSPrismarine/JSPrismarine/commit/fc10888391866037519afbf8e057d4ecece48757) Thanks [@filiphsps](https://github.com/filiphsps)! - Export `PORTAL_BLOCK_NAMES`, the portal blocks, frames and fires the `jsprismarine:portal` family rule matches on, grouped by role, so `@jsprismarine/block-behaviors` reads the same list instead of naming the blocks again.

- [#2656](https://github.com/JSPrismarine/JSPrismarine/pull/2656) [`6bac6b1`](https://github.com/JSPrismarine/JSPrismarine/commit/6bac6b173e5e283b4e6e3d106268319caa51ed40) Thanks [@filiphsps](https://github.com/filiphsps)! - Send `minecraft:end_gateway` to the `jsprismarine:portal` family instead of `jsprismarine:inert`, which used to claim it first, and drop `nether_portal` from `PORTAL_BLOCK_NAMES` because the Bedrock palette only has `minecraft:portal`. The family tallies in both READMEs now match `vanilla_overlay/report.json`.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`4ab02e5`](https://github.com/JSPrismarine/JSPrismarine/commit/4ab02e5cf76b88f09ba19106e971337c1da2d1b9) Thanks [@filiphsps](https://github.com/filiphsps)! - Pass sneak state to block interactions so copper doors and trapdoors can wax or scrape correctly.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`a3db50e`](https://github.com/JSPrismarine/JSPrismarine/commit/a3db50eef709e1d2e3848d71383d6801d5f69773) Thanks [@filiphsps](https://github.com/filiphsps)! - Apply correct-tool rules to block loot and family drops.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`cc8b110`](https://github.com/JSPrismarine/JSPrismarine/commit/cc8b1109b9c174940cdd4549615a05affb459b9a) Thanks [@filiphsps](https://github.com/filiphsps)! - Play container open sounds once per open using block data

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`35e7df5`](https://github.com/JSPrismarine/JSPrismarine/commit/35e7df54b5bba03f65c9e3a972bac32b01ba4fe4) Thanks [@filiphsps](https://github.com/filiphsps)! - Mark vanilla water and lava as non-solid collision volumes

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`13792da`](https://github.com/JSPrismarine/JSPrismarine/commit/13792daea4f024f559c9392e93328694db22e164) Thanks [@filiphsps](https://github.com/filiphsps)! - Resolve the built-in `corner_and_cardinal_direction`, `sixteen_way_rotation`, and `multi_block_part` trait states.

- [#2656](https://github.com/JSPrismarine/JSPrismarine/pull/2656) [`a645006`](https://github.com/JSPrismarine/JSPrismarine/commit/a645006caa290b45c728b7ad87435249091cbd56) Thanks [@filiphsps](https://github.com/filiphsps)! - Carry an `onUseOn` behavior's stack result back to the player's hand, so bone meal and other consumables used on a block are spent. An `onPlayerInteract` block hook can now answer with `{ consumed: true, consumesHeldItem: true }`, which the interaction dispatch charges to the hand outside creative; the portal family uses it to spend the eye of ender that fills an end portal frame.
- Updated dependencies [[`f5ea701`](https://github.com/JSPrismarine/JSPrismarine/commit/f5ea701bd7297d63eb524be1d4b76c07cf204569), [`428fd29`](https://github.com/JSPrismarine/JSPrismarine/commit/428fd2953c93ea8472696575798735a4a36ec51b), [`91a7a0b`](https://github.com/JSPrismarine/JSPrismarine/commit/91a7a0bfac2eac8c81961d5263e54b53dc0c3fc5), [`232a1ce`](https://github.com/JSPrismarine/JSPrismarine/commit/232a1ce20b5ade2e33b703300fb671f0c3f62076), [`cde1039`](https://github.com/JSPrismarine/JSPrismarine/commit/cde1039d276df8d3787b361e072fafdb32a6da9a), [`f8a43ce`](https://github.com/JSPrismarine/JSPrismarine/commit/f8a43ce910da3d8e1c88091c8886a7c1d09ab0c0), [`e96d1b7`](https://github.com/JSPrismarine/JSPrismarine/commit/e96d1b76f18207192a9e815e6a2a558a8c4005ff), [`9dffb9a`](https://github.com/JSPrismarine/JSPrismarine/commit/9dffb9aa993febd34d79d0bd40afb4334bcd09fa), [`d4a2a0b`](https://github.com/JSPrismarine/JSPrismarine/commit/d4a2a0b2787e171583e6db0aec1b750e8aeb1e95), [`d66cf52`](https://github.com/JSPrismarine/JSPrismarine/commit/d66cf527b79391e194f85137e1e5b573993c7947), [`d220519`](https://github.com/JSPrismarine/JSPrismarine/commit/d220519e2e460148a90cbde9d643033e27bf8f5e), [`28b5c00`](https://github.com/JSPrismarine/JSPrismarine/commit/28b5c00af0d5377e7030e82d409b6def544619ba), [`f370405`](https://github.com/JSPrismarine/JSPrismarine/commit/f37040563ed0cac590fe971ef3a448cb2e01a581), [`c1591b1`](https://github.com/JSPrismarine/JSPrismarine/commit/c1591b1e567a51dc80ecbbdfdbdc8e7c7f4f6c42), [`c9cafc8`](https://github.com/JSPrismarine/JSPrismarine/commit/c9cafc8529e05fe90ea2812920feb76cbcaf4a1b), [`8518afc`](https://github.com/JSPrismarine/JSPrismarine/commit/8518afc7b9ee684ebe4255ce26e7b56d612a145a), [`4355293`](https://github.com/JSPrismarine/JSPrismarine/commit/4355293f75d669659511516448b9c600900c351b), [`db4b039`](https://github.com/JSPrismarine/JSPrismarine/commit/db4b039894d90ab3a7ee6fc700728adadfc678f5), [`08de1ba`](https://github.com/JSPrismarine/JSPrismarine/commit/08de1bac21f3c5785a02649e4faa11d9a11f82b0), [`0626058`](https://github.com/JSPrismarine/JSPrismarine/commit/06260585d51d8ce0668b7cf854663bb1aea9aee9), [`2fcd89f`](https://github.com/JSPrismarine/JSPrismarine/commit/2fcd89f8ff551915692aedca68cd556735432590), [`91fcf8b`](https://github.com/JSPrismarine/JSPrismarine/commit/91fcf8b9a7c4334c8fab86bc4fae2b94356351d5), [`015a810`](https://github.com/JSPrismarine/JSPrismarine/commit/015a8102014c24f224797dec0b1919d3a045e1c3), [`29aa940`](https://github.com/JSPrismarine/JSPrismarine/commit/29aa940e8ddc1db5bf37b213179adad8e3eb21a5), [`78694d1`](https://github.com/JSPrismarine/JSPrismarine/commit/78694d1577b8bc994963b5eb53d712858ee363df), [`908645b`](https://github.com/JSPrismarine/JSPrismarine/commit/908645b1f8ea87a6e511dbe25675f39760b41627), [`9d93172`](https://github.com/JSPrismarine/JSPrismarine/commit/9d931725e8d48fab773c2fe9f659b2f3e1d26325), [`03d0f89`](https://github.com/JSPrismarine/JSPrismarine/commit/03d0f89125f6101873fbee9df425f33497b0cc7a), [`f0584a3`](https://github.com/JSPrismarine/JSPrismarine/commit/f0584a381c6bab5c61e5aa2cd3782218bc8d74e7), [`32ce6f2`](https://github.com/JSPrismarine/JSPrismarine/commit/32ce6f2f752e7e89c4445d1936e13a6e243a3a30), [`9e53c61`](https://github.com/JSPrismarine/JSPrismarine/commit/9e53c61399266bf9e26dd87160c45ccd251a21f8), [`8b1bf1b`](https://github.com/JSPrismarine/JSPrismarine/commit/8b1bf1b337e7cb9e1d8f61d8df8b42e2b2badcb6), [`bffe7a8`](https://github.com/JSPrismarine/JSPrismarine/commit/bffe7a89abe4151001fe7a8c323f5ce31ad55d1c), [`23450ee`](https://github.com/JSPrismarine/JSPrismarine/commit/23450ee6e61092c05e2cebeca492c95b28e8da0d), [`bed113d`](https://github.com/JSPrismarine/JSPrismarine/commit/bed113d91a2de02b80d5688c3f43eadf802271c4)]:
  - @jsprismarine/minecraft@0.16.0
  - @jsprismarine/mapping@0.16.0
  - @jsprismarine/packs@0.16.0
  - @jsprismarine/content@0.16.0
  - @jsprismarine/molang@0.16.0
