# @jsprismarine/chunkgen

## 0.30.4

### Patch Changes

- [#4460](https://github.com/JSPrismarine/JSPrismarine/pull/4460) [`b7887c8`](https://github.com/JSPrismarine/JSPrismarine/commit/b7887c8d956390c7ef095a639e7771b6ba1add6b) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4475](https://github.com/JSPrismarine/JSPrismarine/pull/4475) [`4c1a46f`](https://github.com/JSPrismarine/JSPrismarine/commit/4c1a46f172b1f8123394fa91b5250f1e0abf4271) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4481](https://github.com/JSPrismarine/JSPrismarine/pull/4481) [`c788037`](https://github.com/JSPrismarine/JSPrismarine/commit/c788037fa3ced644eae4db4c60bc4307115839ac) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies
- Updated dependencies [[`aa57cdb`](https://github.com/JSPrismarine/JSPrismarine/commit/aa57cdb0733302a6c335189c800571492bd7fbb6), [`5b7817a`](https://github.com/JSPrismarine/JSPrismarine/commit/5b7817af99bbcdc24e86d51f3437db77f0547089), [`b7887c8`](https://github.com/JSPrismarine/JSPrismarine/commit/b7887c8d956390c7ef095a639e7771b6ba1add6b), [`4c1a46f`](https://github.com/JSPrismarine/JSPrismarine/commit/4c1a46f172b1f8123394fa91b5250f1e0abf4271), [`c788037`](https://github.com/JSPrismarine/JSPrismarine/commit/c788037fa3ced644eae4db4c60bc4307115839ac), [`12dfb50`](https://github.com/JSPrismarine/JSPrismarine/commit/12dfb5060d33e04007e012d710c59c728dbcf44f), [`d40e84a`](https://github.com/JSPrismarine/JSPrismarine/commit/d40e84a01f90d4ef5d83c092e6e9d365c66dc578)]:
  - @jsprismarine/errors@0.30.4
  - @jsprismarine/packs@0.30.4

## 0.30.3

### Patch Changes

- [#4439](https://github.com/JSPrismarine/JSPrismarine/pull/4439) [`fcb3f9b`](https://github.com/JSPrismarine/JSPrismarine/commit/fcb3f9b83807c234db896ae21eb8e1f28c64c5c6) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4444](https://github.com/JSPrismarine/JSPrismarine/pull/4444) [`3551fdb`](https://github.com/JSPrismarine/JSPrismarine/commit/3551fdb1c4ca2723fc2579c9e6e6dbb2335c603f) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies
- Updated dependencies [[`0aa5698`](https://github.com/JSPrismarine/JSPrismarine/commit/0aa5698a02e5a7658d886e301cf847003198bade), [`fcb3f9b`](https://github.com/JSPrismarine/JSPrismarine/commit/fcb3f9b83807c234db896ae21eb8e1f28c64c5c6), [`3551fdb`](https://github.com/JSPrismarine/JSPrismarine/commit/3551fdb1c4ca2723fc2579c9e6e6dbb2335c603f)]:
  - @jsprismarine/errors@0.30.3
  - @jsprismarine/packs@0.30.3

## 0.30.2

### Patch Changes

- [#4430](https://github.com/JSPrismarine/JSPrismarine/pull/4430) [`8750f75`](https://github.com/JSPrismarine/JSPrismarine/commit/8750f75cd9a1849f74173f24b475c9f8484659e7) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4426](https://github.com/JSPrismarine/JSPrismarine/pull/4426) [`e5ab77a`](https://github.com/JSPrismarine/JSPrismarine/commit/e5ab77a4b0b77a48b19f510f4685d76d1d6f128d) Thanks [@enricoangelon](https://github.com/enricoangelon)! - `GenerationScheduler` passes over a status that has no body, and a run holds only the chunks its bodies cover. A `full` run with bodies for `terrain`, `features` and `full` holds 25 chunks instead of 529 and starts no promise for the statuses in between. A chunk ends at the status it was asked for, as before, and `ChunkHolder.applyStep` takes the rung that has to come first as an optional third argument.

- [#4426](https://github.com/JSPrismarine/JSPrismarine/pull/4426) [`4842c31`](https://github.com/JSPrismarine/JSPrismarine/commit/4842c318c63f32331d4a82c32ed0ba1ebf3c421c) Thanks [@enricoangelon](https://github.com/enricoangelon)! - A `GenerationPool` keeps the result of a task that asks for it with `keepResult` and answers with the fields the task lists. A later task names the result in `keptInput`, and the pool puts it into that task's input, building it again when it no longer holds it. `forget` lets go of results, so a `GenerationTransport` of your own needs that method. `KeepResult` names the fields to answer with in `answer`, where `without` named the fields the generation host left out of what it kept, and `keptResultValue` is gone. `ChunkHolderMap` takes a second callback for the chunks whose last holder went.

- [#4426](https://github.com/JSPrismarine/JSPrismarine/pull/4426) [`97799d7`](https://github.com/JSPrismarine/JSPrismarine/commit/97799d7dc330d880b78763b616abd68a7b3275f0) Thanks [@enricoangelon](https://github.com/enricoangelon)! - A generation worker keeps the parts of a task's input that were wrapped with `reusableInput`, as the generation host already did. The pool sends each worker a terrain tile once and names it by key in later tasks, and it gives a task to the free worker that already keeps the most of its parts. A body gets the same object for every task that names a part, so it must not write to one. A `SharedArrayBuffer` at the top level of a payload stays shared between the threads of the pool and is copied on its way to or from the host process.
  
  A pool whose `worker` is a file runs over piscina and sends every value with every task, as before.
- Updated dependencies [[`d697ebb`](https://github.com/JSPrismarine/JSPrismarine/commit/d697ebbede7467c1bf1368657ead5e473c428cf7), [`8750f75`](https://github.com/JSPrismarine/JSPrismarine/commit/8750f75cd9a1849f74173f24b475c9f8484659e7), [`d2916fb`](https://github.com/JSPrismarine/JSPrismarine/commit/d2916fbe75df6215a7b1e424231c1895000a4ce4), [`7cb528e`](https://github.com/JSPrismarine/JSPrismarine/commit/7cb528efa4c76dec0c3958d37a32cf310652e473), [`00c9d64`](https://github.com/JSPrismarine/JSPrismarine/commit/00c9d6423c148fd17f386a55a83744fb6a365120), [`bce3d27`](https://github.com/JSPrismarine/JSPrismarine/commit/bce3d27557fc85b38df26f0432f076699ece308e), [`14fb771`](https://github.com/JSPrismarine/JSPrismarine/commit/14fb771ba314da4217e7e16cb632feab2322bc82), [`6230b6a`](https://github.com/JSPrismarine/JSPrismarine/commit/6230b6ad2d07d2dfca987fbee0d61dcb6ae7171a), [`97799d7`](https://github.com/JSPrismarine/JSPrismarine/commit/97799d7dc330d880b78763b616abd68a7b3275f0), [`cea2dbf`](https://github.com/JSPrismarine/JSPrismarine/commit/cea2dbf0270c0f6f7157b2db7d944c1ce7f3325b)]:
  - @jsprismarine/errors@0.30.2
  - @jsprismarine/packs@0.30.2

## 0.30.1

### Patch Changes

- Updated dependencies []:
  - @jsprismarine/errors@0.30.1
  - @jsprismarine/packs@0.30.1

## 0.30.0

### Patch Changes

- [#4404](https://github.com/JSPrismarine/JSPrismarine/pull/4404) [`d4f90c8`](https://github.com/JSPrismarine/JSPrismarine/commit/d4f90c8105d4c047ff4f8f288635e1543a11e0c1) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies
- Updated dependencies [[`d4f90c8`](https://github.com/JSPrismarine/JSPrismarine/commit/d4f90c8105d4c047ff4f8f288635e1543a11e0c1), [`9b99b2d`](https://github.com/JSPrismarine/JSPrismarine/commit/9b99b2d20eb101ce915d3a7946e24113ca96ba30), [`6678dd7`](https://github.com/JSPrismarine/JSPrismarine/commit/6678dd780052807929fa7f0e046b7a995193f1db)]:
  - @jsprismarine/errors@0.30.0
  - @jsprismarine/packs@0.30.0

## 0.29.2

### Patch Changes

- [#4361](https://github.com/JSPrismarine/JSPrismarine/pull/4361) [`2a3bd3b`](https://github.com/JSPrismarine/JSPrismarine/commit/2a3bd3b8d42d7fcb35e827dffd89a0e9d73b46fa) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4378](https://github.com/JSPrismarine/JSPrismarine/pull/4378) [`a272d3e`](https://github.com/JSPrismarine/JSPrismarine/commit/a272d3ed6a5cbd14efb007f2623f26d9dcf08751) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies
- Updated dependencies [[`2a3bd3b`](https://github.com/JSPrismarine/JSPrismarine/commit/2a3bd3b8d42d7fcb35e827dffd89a0e9d73b46fa), [`a272d3e`](https://github.com/JSPrismarine/JSPrismarine/commit/a272d3ed6a5cbd14efb007f2623f26d9dcf08751)]:
  - @jsprismarine/errors@0.29.2
  - @jsprismarine/packs@0.29.2

## 0.29.1

### Patch Changes

- Updated dependencies []:
  - @jsprismarine/errors@0.29.1
  - @jsprismarine/packs@0.29.1

## 0.29.0

### Patch Changes

- [#4226](https://github.com/JSPrismarine/JSPrismarine/pull/4226) [`8981544`](https://github.com/JSPrismarine/JSPrismarine/commit/8981544a1c934d26a50971998ad827fb04620e1b) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4244](https://github.com/JSPrismarine/JSPrismarine/pull/4244) [`5c91d85`](https://github.com/JSPrismarine/JSPrismarine/commit/5c91d854e3f5f02af6838a04383ee93c03282983) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4336](https://github.com/JSPrismarine/JSPrismarine/pull/4336) [`07f9976`](https://github.com/JSPrismarine/JSPrismarine/commit/07f9976724ec64452e2a779db65863514000944a) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies
- Updated dependencies [[`e264e60`](https://github.com/JSPrismarine/JSPrismarine/commit/e264e608eecb359ed1a4b5990aa72cdc5ab4d3a7), [`111234b`](https://github.com/JSPrismarine/JSPrismarine/commit/111234b4b12f1d8d1b991e95b04f69efaeb00953), [`4838996`](https://github.com/JSPrismarine/JSPrismarine/commit/483899631d88e6f632b8e4e07fa3951e7022a476), [`8f769bd`](https://github.com/JSPrismarine/JSPrismarine/commit/8f769bdefde93a5338b44553152b8f2138324bbe), [`3912f39`](https://github.com/JSPrismarine/JSPrismarine/commit/3912f399e55c4911e2f6d53a8cad47c8caeae608), [`4f0b914`](https://github.com/JSPrismarine/JSPrismarine/commit/4f0b914a50b7e88af728cb3931f6708b02e3f664), [`327f1db`](https://github.com/JSPrismarine/JSPrismarine/commit/327f1db7daa77aed4c1bdf0caf6fdbba3942fc44), [`8981544`](https://github.com/JSPrismarine/JSPrismarine/commit/8981544a1c934d26a50971998ad827fb04620e1b), [`5c91d85`](https://github.com/JSPrismarine/JSPrismarine/commit/5c91d854e3f5f02af6838a04383ee93c03282983), [`07f9976`](https://github.com/JSPrismarine/JSPrismarine/commit/07f9976724ec64452e2a779db65863514000944a), [`ac62541`](https://github.com/JSPrismarine/JSPrismarine/commit/ac6254155379d0ca7fd7f5f2b94d3fc7b9d10fd9), [`0cf249a`](https://github.com/JSPrismarine/JSPrismarine/commit/0cf249ade4ba38006e290d012ab9838e67bd12c6), [`7861081`](https://github.com/JSPrismarine/JSPrismarine/commit/78610819ce27d9298aba41521ee55c6db13df1ed), [`88704c0`](https://github.com/JSPrismarine/JSPrismarine/commit/88704c05f1120d909f209f8c9885b07030f4d6ab), [`6fc6daa`](https://github.com/JSPrismarine/JSPrismarine/commit/6fc6daa97dde3575de26f08ee98cdab9f06b7176), [`eac2cb6`](https://github.com/JSPrismarine/JSPrismarine/commit/eac2cb6416fc9cef76e5bef2b6216511981f9e05), [`26d9871`](https://github.com/JSPrismarine/JSPrismarine/commit/26d9871cf1085f43e148725391db9d97f3abcca1), [`20f6d53`](https://github.com/JSPrismarine/JSPrismarine/commit/20f6d5323e19f3a98a8f756ab13f566a7fe70991), [`a98d139`](https://github.com/JSPrismarine/JSPrismarine/commit/a98d1393c4878e7c6cb9d515314242bc60dd5c99), [`6fc6daa`](https://github.com/JSPrismarine/JSPrismarine/commit/6fc6daa97dde3575de26f08ee98cdab9f06b7176), [`74160e3`](https://github.com/JSPrismarine/JSPrismarine/commit/74160e3e3d9e3ba38b7930433abdea6d26303fee), [`083e733`](https://github.com/JSPrismarine/JSPrismarine/commit/083e73324616d95b458f20abc7d4504011723a48), [`e6d1c50`](https://github.com/JSPrismarine/JSPrismarine/commit/e6d1c504bbf9c7469f49cab2b9678a142f23e6cc), [`5481fc2`](https://github.com/JSPrismarine/JSPrismarine/commit/5481fc25e29b2358ee99509f178e683f49452384), [`4f0b914`](https://github.com/JSPrismarine/JSPrismarine/commit/4f0b914a50b7e88af728cb3931f6708b02e3f664), [`6c1fce8`](https://github.com/JSPrismarine/JSPrismarine/commit/6c1fce8f8c695394c6ee1f7f89e0e48e566a9604), [`df93504`](https://github.com/JSPrismarine/JSPrismarine/commit/df93504b01b52ad4e8b0e4f9e8832651b569cec3), [`4f0b914`](https://github.com/JSPrismarine/JSPrismarine/commit/4f0b914a50b7e88af728cb3931f6708b02e3f664), [`865110f`](https://github.com/JSPrismarine/JSPrismarine/commit/865110f25603658fac6a2b7d0658ccf0ea6511a3)]:
  - @jsprismarine/errors@0.29.0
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

- [#3999](https://github.com/JSPrismarine/JSPrismarine/pull/3999) [`b195a6a`](https://github.com/JSPrismarine/JSPrismarine/commit/b195a6ad225881ee1f231276eeaea8c70ee82121) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency glob to v14.0.7

- [#4006](https://github.com/JSPrismarine/JSPrismarine/pull/4006) [`07bd99a`](https://github.com/JSPrismarine/JSPrismarine/commit/07bd99a858b4eeb5dfa12716ed86713f43c85122) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency glob to v15

- [#4069](https://github.com/JSPrismarine/JSPrismarine/pull/4069) [`bc4383c`](https://github.com/JSPrismarine/JSPrismarine/commit/bc4383c0c8ccf265fa6625f9a7c67182fdf600b2) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency vite to v8.4.1

- [#4125](https://github.com/JSPrismarine/JSPrismarine/pull/4125) [`fd74e26`](https://github.com/JSPrismarine/JSPrismarine/commit/fd74e26830bc2295e0a6d6f763948d66fcdb5c98) Thanks [@filiphsps](https://github.com/filiphsps)! - A generation pool's stats now count, for each status, the tasks whose worker ran without its pipeline's native kernel. A pipeline says whether its kernel loaded through the new optional `WorkerPipeline.nativeKernel`, and each worker reports it with the task's wall and CPU time.

- [#4062](https://github.com/JSPrismarine/JSPrismarine/pull/4062) [`6060f49`](https://github.com/JSPrismarine/JSPrismarine/commit/6060f49b074a21a31beaafbbe91272d012f0957c) Thanks [@filiphsps](https://github.com/filiphsps)! - With a generation host, a feature task now sends each laid-out structure start that has pieces once and names it by key after that, as it already did for terrain tiles. A village or mineshaft used to go to the host again with every chunk it reached. In a session with eight players exploring, the server's main thread walked 81% fewer values per feature task before handing it to the host. `HostedGenerationPool.reusableSentFor(field)` reports how many of one input field's reusable parts went to the host by value and how many by key alone.
- Updated dependencies [[`b195a6a`](https://github.com/JSPrismarine/JSPrismarine/commit/b195a6ad225881ee1f231276eeaea8c70ee82121), [`07bd99a`](https://github.com/JSPrismarine/JSPrismarine/commit/07bd99a858b4eeb5dfa12716ed86713f43c85122), [`bc4383c`](https://github.com/JSPrismarine/JSPrismarine/commit/bc4383c0c8ccf265fa6625f9a7c67182fdf600b2), [`34e12d5`](https://github.com/JSPrismarine/JSPrismarine/commit/34e12d5c2666427a3cf59c9cdf810859299ab220), [`8b57cda`](https://github.com/JSPrismarine/JSPrismarine/commit/8b57cdae9d6948ce80fbcc512faa1c520e70e0c7), [`7a8ae5a`](https://github.com/JSPrismarine/JSPrismarine/commit/7a8ae5ab4869aeb957a561ab5b698c334c249bde), [`89ae12e`](https://github.com/JSPrismarine/JSPrismarine/commit/89ae12e4bc77970f3f6233731659db7bb1b94454)]:
  - @jsprismarine/errors@0.28.0
  - @jsprismarine/packs@0.28.0

## 0.27.0

### Patch Changes

- [#3743](https://github.com/JSPrismarine/JSPrismarine/pull/3743) [`ddbf63c`](https://github.com/JSPrismarine/JSPrismarine/commit/ddbf63cd7d5c971e4ef224f11c72f5227acc5816) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#3758](https://github.com/JSPrismarine/JSPrismarine/pull/3758) [`f71822e`](https://github.com/JSPrismarine/JSPrismarine/commit/f71822e9a631edf44c55b8fbe70dfc9a728e78cc) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies
- Updated dependencies [[`44c0251`](https://github.com/JSPrismarine/JSPrismarine/commit/44c02515fa4810e75de3185001a8490aa7766ebd), [`c836dac`](https://github.com/JSPrismarine/JSPrismarine/commit/c836dac76a41e697fb7c8d1594224cdaf5cdbece), [`edb1160`](https://github.com/JSPrismarine/JSPrismarine/commit/edb116075c62fa251747acaf9d6db80bf1b448c4), [`3a7e94b`](https://github.com/JSPrismarine/JSPrismarine/commit/3a7e94b89acda05d76e99409711ea15afd122c0f), [`88fc786`](https://github.com/JSPrismarine/JSPrismarine/commit/88fc78645d05b732a620dbfcc6ee2a106950c093), [`ddbf63c`](https://github.com/JSPrismarine/JSPrismarine/commit/ddbf63cd7d5c971e4ef224f11c72f5227acc5816), [`f71822e`](https://github.com/JSPrismarine/JSPrismarine/commit/f71822e9a631edf44c55b8fbe70dfc9a728e78cc), [`ffb86ad`](https://github.com/JSPrismarine/JSPrismarine/commit/ffb86ad9e67431eeb9f1568ea66758a5cbffd050), [`cf7fe3c`](https://github.com/JSPrismarine/JSPrismarine/commit/cf7fe3c485a52482dcdbda6da2f822749b256f36), [`7756f1c`](https://github.com/JSPrismarine/JSPrismarine/commit/7756f1c349bb40b381252a231d6fd4b6518ae997), [`ce0f038`](https://github.com/JSPrismarine/JSPrismarine/commit/ce0f038e31a3976859d62295b8f04786cdbb0eb3), [`6580502`](https://github.com/JSPrismarine/JSPrismarine/commit/6580502b8aa1bab3091d98d581fd3501d5049b36), [`832bd7b`](https://github.com/JSPrismarine/JSPrismarine/commit/832bd7b2e1237f1cc98622cdcb1c21a3a6d37503), [`68a0e1b`](https://github.com/JSPrismarine/JSPrismarine/commit/68a0e1b820981bab5d69830066d824ca937e1021), [`14aeb2c`](https://github.com/JSPrismarine/JSPrismarine/commit/14aeb2cf0b75913f02907de47112af392f517d53), [`c35144a`](https://github.com/JSPrismarine/JSPrismarine/commit/c35144acb33d5b1a6237c523595df8674e349a0f), [`edb0aca`](https://github.com/JSPrismarine/JSPrismarine/commit/edb0aca4ea9cf705456e84948490819691f2da5a), [`0cd4ddb`](https://github.com/JSPrismarine/JSPrismarine/commit/0cd4ddb62d4a05f212368dbca7f217a8bb3a7f08), [`37722e2`](https://github.com/JSPrismarine/JSPrismarine/commit/37722e2d12c913328b9dfa9776e70b6300868d5e), [`dfe4b85`](https://github.com/JSPrismarine/JSPrismarine/commit/dfe4b85f7b9c075988d0231f4fb48e572e332ce1)]:
  - @jsprismarine/errors@0.27.0

## 0.26.0

### Patch Changes

- [#3709](https://github.com/JSPrismarine/JSPrismarine/pull/3709) [`ec53015`](https://github.com/JSPrismarine/JSPrismarine/commit/ec53015a6a6466cc10c65f7ce3df31238b49ac7b) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies
- Updated dependencies [[`ec53015`](https://github.com/JSPrismarine/JSPrismarine/commit/ec53015a6a6466cc10c65f7ce3df31238b49ac7b)]:
  - @jsprismarine/errors@0.26.0

## 0.25.0

### Patch Changes

- [#3677](https://github.com/JSPrismarine/JSPrismarine/pull/3677) [`0999e0f`](https://github.com/JSPrismarine/JSPrismarine/commit/0999e0fa0698f8e77fa9b4ed9dab6c671374c3b7) Thanks [@filiphsps](https://github.com/filiphsps)! - The chunk status ladder has Java 26.4's `noise_biomes` rung, and `generationPyramidFor` picks 26.4's generation pyramid for a target at data pack format 128 or later. A 26.3 target climbs `noise_biomes` as a pass-through.
- Updated dependencies [[`dda9dbe`](https://github.com/JSPrismarine/JSPrismarine/commit/dda9dbe5ebfdcdc338e37bf24ae8fe561c9308bb), [`2132959`](https://github.com/JSPrismarine/JSPrismarine/commit/2132959244601c90055b091a4273a008eadf0f3d), [`d4adb53`](https://github.com/JSPrismarine/JSPrismarine/commit/d4adb5381a368d2076a0648ce2522c12cf72ab48), [`27c272f`](https://github.com/JSPrismarine/JSPrismarine/commit/27c272f90af03738b7fd9778e2bddea955fe9cb6), [`d1e9714`](https://github.com/JSPrismarine/JSPrismarine/commit/d1e97142dcfdab12f895719eca9bcbee78346c9a), [`47aad59`](https://github.com/JSPrismarine/JSPrismarine/commit/47aad598440fd81e5177c60ffeb49972ce697960), [`fc513cf`](https://github.com/JSPrismarine/JSPrismarine/commit/fc513cf74a16caf6f9da30f3323b094c519d1043), [`253f214`](https://github.com/JSPrismarine/JSPrismarine/commit/253f214c096cad79e6f53cd8a88a828b262af315), [`c053dfc`](https://github.com/JSPrismarine/JSPrismarine/commit/c053dfcdd32006386469c31b8448cdfa33b9333f), [`239659a`](https://github.com/JSPrismarine/JSPrismarine/commit/239659a6927aa7f2b713ad994fe92fab0f2cece9), [`fea2fcd`](https://github.com/JSPrismarine/JSPrismarine/commit/fea2fcd1d4424bf4c766ba996e9eb0ceb742310a), [`055b1ca`](https://github.com/JSPrismarine/JSPrismarine/commit/055b1ca984f47515b42af6109ea88a7ec7b4d451), [`f76f4f2`](https://github.com/JSPrismarine/JSPrismarine/commit/f76f4f25eb0449327fcc06b46797588a0b6879ff), [`c6fc056`](https://github.com/JSPrismarine/JSPrismarine/commit/c6fc056233588d453bcb33febae92189ecfc8b4b)]:
  - @jsprismarine/errors@0.25.0

## 0.24.0

### Patch Changes

- Updated dependencies [[`54ae4dd`](https://github.com/JSPrismarine/JSPrismarine/commit/54ae4dd998002a49935182a1c32a301a9c9a1c3a), [`1f3b347`](https://github.com/JSPrismarine/JSPrismarine/commit/1f3b347d94e934767993eb3506a412b01d334a0b), [`3c19f11`](https://github.com/JSPrismarine/JSPrismarine/commit/3c19f11b712b228563d7af7fc5f6df6995726fe3), [`f4eb592`](https://github.com/JSPrismarine/JSPrismarine/commit/f4eb5921862accbb5e07749c38bd1c63495587a0), [`a19ba96`](https://github.com/JSPrismarine/JSPrismarine/commit/a19ba968ae53bd5c34c9515227a9d08ff7c69e33), [`a64ab41`](https://github.com/JSPrismarine/JSPrismarine/commit/a64ab41bf639ffb0144117810600a4abf306a850), [`05f03f7`](https://github.com/JSPrismarine/JSPrismarine/commit/05f03f78e186000a5e76cc34894a61a384ca5333), [`02d9cb6`](https://github.com/JSPrismarine/JSPrismarine/commit/02d9cb69d53cf22a406dd86e95f08b2bbc48eb5c), [`a29ff83`](https://github.com/JSPrismarine/JSPrismarine/commit/a29ff83b2e5fb9d3cedabc980c4001c5baba4bb5), [`2272a78`](https://github.com/JSPrismarine/JSPrismarine/commit/2272a78ffd0754e8efff802bc7040cb17c7bdf7a), [`b30a127`](https://github.com/JSPrismarine/JSPrismarine/commit/b30a1272d2d0ebee7e6c73c69d6b2c87ba06e9fa), [`64126de`](https://github.com/JSPrismarine/JSPrismarine/commit/64126de681d7b3cfad3f415a3dfa3e5e50afa6ca), [`cce50d8`](https://github.com/JSPrismarine/JSPrismarine/commit/cce50d8d16917a3ad6843be08c35e15af5aab7c4)]:
  - @jsprismarine/errors@0.24.0

## 0.23.2

### Patch Changes

- Updated dependencies [[`5f48cd1`](https://github.com/JSPrismarine/JSPrismarine/commit/5f48cd10e4ca5b53ef19ebd214b70b1de18acca9)]:
  - @jsprismarine/errors@0.23.2

## 0.23.1

### Patch Changes

- [#3481](https://github.com/JSPrismarine/JSPrismarine/pull/3481) [`fd86ce8`](https://github.com/JSPrismarine/JSPrismarine/commit/fd86ce879e71bb55a64d0b7fd379a2016c8a3d9f) Thanks [@filiphsps](https://github.com/filiphsps)! - Export the types the public API already uses, so a consumer can name what a function takes or returns. Each package's entry point now exports the interfaces, type aliases and classes its exported signatures reference, and `@jsprismarine/prismarine` and `@jsprismarine/script-host` publish the modules that define them.
  
  `@jsprismarine/protocol` exports five wire types under new names, because the packet API already uses the plain names for other types: `ActorLinkFields`, `AbilityLayerFields`, `SerializedAbilitiesDataFields`, `GameRuleFields` and `UUIDValue`.
- Updated dependencies [[`fd86ce8`](https://github.com/JSPrismarine/JSPrismarine/commit/fd86ce879e71bb55a64d0b7fd379a2016c8a3d9f), [`8876fae`](https://github.com/JSPrismarine/JSPrismarine/commit/8876faec0d0cbd4232446e5081338461e420450e)]:
  - @jsprismarine/errors@0.23.1

## 0.23.0

### Minor Changes

- [#3241](https://github.com/JSPrismarine/JSPrismarine/pull/3241) [`b41035b`](https://github.com/JSPrismarine/JSPrismarine/commit/b41035be9b61570008b3405aa169418b19081915) Thanks [@filiphsps](https://github.com/filiphsps)! - Every error the packages throw is now defined in `@jsprismarine/errors`, with a stable code, a `docs` link to its entry in the new error reference at https://jsprismarine.dev/errors/, and the values its message was built from. Each error still extends the class it did, such as `TypeError` or `CorruptionError`, and keeps its message, with three exceptions: `getGametypeName` now names the game mode it refused, the NetherNet signaling server answers a bad join path with `Expected /v1/join/<networkId>`, since braces mark a value in a catalog message, and `SnbtSyntaxError` no longer carries an `offset`.
  
  The error classes a package used to export now come from its catalog in `@jsprismarine/errors`. Import `CorruptionError`, `DatabaseLockedError` and `UnsupportedVersionError` from `@jsprismarine/errors/leveldb`, `LoginRefused` from `@jsprismarine/errors/auth`, `ZipError`, `FilterParseError`, `JsonParseError` and `BrarchiveError` from `@jsprismarine/errors/packs`, and so on for `KernelError`, `ContentError`, `BlockError`, `StructureFormatError`, `SelectorSyntaxError`, `MolangSyntaxError`, `NumberProviderError`, `NativeLibraryError`, `NetherNetUnavailableError`, `UdpPortsError`, `JoinRefusedError`, `UsageError` and `ChunkReadOutOfWindowError`. `LoginRefused` keeps its `detail`, now read from its cause. `@jsprismarine/errors` drops its `Error` class, the `ErrorKind` enum and its six error classes; `getGametypeName` and `getGametypeId` throw `MinecraftErrors.GametypeInvalid`, and `PermissionManager.setOp` throws `PrismarineServerErrors.PlayerNotFound`. `NBTStreamReader.readLength` and `expectInput` take the error class to throw instead of a message, and `fail` in `@jsprismarine/features` takes the error to throw.

- [#3270](https://github.com/JSPrismarine/JSPrismarine/pull/3270) [`5d2fb0e`](https://github.com/JSPrismarine/JSPrismarine/commit/5d2fb0eb3730e59260a09e60c130e57e5fdb099c) Thanks [@filiphsps](https://github.com/filiphsps)! - Replace the `"./*"` pattern in each export map with an entry for each module another package or the docs import, as ADR 0010 asks. A deep import of any other module no longer resolves. Import it from the package root, or ask for the module to be exported.

### Patch Changes

- [#3288](https://github.com/JSPrismarine/JSPrismarine/pull/3288) [`36b84ee`](https://github.com/JSPrismarine/JSPrismarine/commit/36b84ee0a926f14a1df12ee866bda64421264ed7) Thanks [@filiphsps](https://github.com/filiphsps)! - Add the `unhandledJavaTypes` module, the reviewed list of Java chunk statuses the package has no handler for. A test checks it against the pinned Java registry report.

- [#3387](https://github.com/JSPrismarine/JSPrismarine/pull/3387) [`69efad4`](https://github.com/JSPrismarine/JSPrismarine/commit/69efad400e52bd069de67d7f29ced8cd98a2c0e8) Thanks [@filiphsps](https://github.com/filiphsps)! - A generation host keeps each terrain tile it builds, so the server no longer sends the tile back to the host for the feature and merge tasks that read it. A task asks for this with `keepResult`, and `HostedGenerationPool.reusableValuesSent` counts the reusable values that still went with their value.
- Updated dependencies [[`60edd7a`](https://github.com/JSPrismarine/JSPrismarine/commit/60edd7a1234650367fe5c2406ee402641be33ed9), [`bf419b8`](https://github.com/JSPrismarine/JSPrismarine/commit/bf419b82bfea52c095ca09b02c1c4ac955ac1d0a), [`c8e1685`](https://github.com/JSPrismarine/JSPrismarine/commit/c8e1685ae8316255d39674af9d00ac8d778f674d), [`b41035b`](https://github.com/JSPrismarine/JSPrismarine/commit/b41035be9b61570008b3405aa169418b19081915), [`4bda824`](https://github.com/JSPrismarine/JSPrismarine/commit/4bda8241a8631da2d205133c85fd361871d6cf61), [`7e2e6f3`](https://github.com/JSPrismarine/JSPrismarine/commit/7e2e6f3cff1f20a11a3f59aac94c68a33fa71a35), [`3e71a8d`](https://github.com/JSPrismarine/JSPrismarine/commit/3e71a8dd75bd0a97e0f8587666f60f160844ff0b), [`586269e`](https://github.com/JSPrismarine/JSPrismarine/commit/586269e324cddfe57caf4206f387895cda6d479f), [`5d2fb0e`](https://github.com/JSPrismarine/JSPrismarine/commit/5d2fb0eb3730e59260a09e60c130e57e5fdb099c), [`936970c`](https://github.com/JSPrismarine/JSPrismarine/commit/936970c04f98b392e4b753f3c89224da3d03cb49), [`57caf26`](https://github.com/JSPrismarine/JSPrismarine/commit/57caf2632f92e5da55ce6eedc4eb0be3d66190d4), [`4b590cf`](https://github.com/JSPrismarine/JSPrismarine/commit/4b590cf6c529d17d8df20d8eab9b2157dc213a19), [`349a814`](https://github.com/JSPrismarine/JSPrismarine/commit/349a81448bfc8be2f901efe14527b8c9334f11eb), [`56200a6`](https://github.com/JSPrismarine/JSPrismarine/commit/56200a61535d916f0c41a11d077752b194e4c08b), [`c500335`](https://github.com/JSPrismarine/JSPrismarine/commit/c5003358e3a7199593c6ddcdbe4bdf63f8c29fac), [`e090dd7`](https://github.com/JSPrismarine/JSPrismarine/commit/e090dd75379edbfc415d84925e48af29aaa4864e), [`6e758f9`](https://github.com/JSPrismarine/JSPrismarine/commit/6e758f9de80c357c12d992bf473f1bdac86fb274), [`93a1b61`](https://github.com/JSPrismarine/JSPrismarine/commit/93a1b610493f401c4ac62881f70b3dee8c882f33), [`e1c982e`](https://github.com/JSPrismarine/JSPrismarine/commit/e1c982eeed0dfd682b5680c45c69159e21fd9ec0), [`9579362`](https://github.com/JSPrismarine/JSPrismarine/commit/9579362b4070e246d6300d2f4e2dca2ab4715124), [`f18ef7c`](https://github.com/JSPrismarine/JSPrismarine/commit/f18ef7c595f58a267b5371baab96390d0282616d), [`cf88d2f`](https://github.com/JSPrismarine/JSPrismarine/commit/cf88d2f8c2184bd4e116db888d4528fa27f5338d), [`d6c69e4`](https://github.com/JSPrismarine/JSPrismarine/commit/d6c69e43051eb091f0b4a17c0f33799f5944caf3), [`0792e2a`](https://github.com/JSPrismarine/JSPrismarine/commit/0792e2a7e6e5e98729b80df412262fd549ea3cb9), [`1c3be54`](https://github.com/JSPrismarine/JSPrismarine/commit/1c3be5465a2865072ac0f16b4848ee0cd9b6b13a), [`db04d85`](https://github.com/JSPrismarine/JSPrismarine/commit/db04d8520c1d43b88196c14229f36f5c8e71f3c1)]:
  - @jsprismarine/errors@0.23.0

## 0.22.0

### Patch Changes

- [#3084](https://github.com/JSPrismarine/JSPrismarine/pull/3084) [`0a2ea6c`](https://github.com/JSPrismarine/JSPrismarine/commit/0a2ea6cff0b5de9247af4a99e83a64b4db8b970e) Thanks [@filiphsps](https://github.com/filiphsps)! - Cut background generation only for stalls that more generation would make worse. `ConcurrencyGovernor` counts a stall once rather than once per tick the ticker runs to catch up, and with the new optional `utilization` signal and `busyUtilization` option (0.8 by default) it ignores a late tick while the server thread has mostly been waiting. The server passes the event loop's utilization over the last one to two seconds. The control group throttle signal is unchanged.

- [#3084](https://github.com/JSPrismarine/JSPrismarine/pull/3084) [`56ba011`](https://github.com/JSPrismarine/JSPrismarine/commit/56ba011300f7eab7aa5a0b3c93ba4692d2a10ac4) Thanks [@filiphsps](https://github.com/filiphsps)! - Keep a generation worker clear of background work only while a player is waiting on a chunk. The governor used to reserve one worker permanently, so a server with two workers generated a moving player's surroundings on one of them. A generation pool now holds background work to one worker fewer than it has whenever an `immediate` task is running or waiting, and the governor may give the background every worker otherwise.

- [#3109](https://github.com/JSPrismarine/JSPrismarine/pull/3109) [`b870aca`](https://github.com/JSPrismarine/JSPrismarine/commit/b870aca119ffc24f785455ac6a33093ed19e6d8d) Thanks [@filiphsps](https://github.com/filiphsps)! - Send each terrain tile to the generation host once. A feature task carried the nine terrain tiles around its chunk, about 1.8 MB, and its neighbors carried six of the same nine, all serialized on the server thread. `@jsprismarine/chunkgen/reusableInput` marks a part of a task's input the host keeps under a key; a later task names the key, and a host that no longer holds it is sent the value again. Feature tasks now post about 270 KB each.

- [#3109](https://github.com/JSPrismarine/JSPrismarine/pull/3109) [`bb50807`](https://github.com/JSPrismarine/JSPrismarine/commit/bb50807fc6ebcbf4e462d281cb846a2a05d285ef) Thanks [@filiphsps](https://github.com/filiphsps)! - Skip the holders that already reached a status when a request walks its layers. A request for a chunk in a retained neighborhood built a status body and a promise for each of the hundreds of holders in each layer's square, though almost all of them were finished; a repeat terrain request now asks none of them to run.

## 0.21.0

### Patch Changes

- [#2988](https://github.com/JSPrismarine/JSPrismarine/pull/2988) [`ca5bee1`](https://github.com/JSPrismarine/JSPrismarine/commit/ca5bee16db1d450873451396b1a0bc5d0b3bead7) Thanks [@filiphsps](https://github.com/filiphsps)! - The Bun-compiled executable now runs chunk generation in a separate generation host process at a lowered operating system priority, as a server run from source does. It starts itself again with the hidden `--role generation-host`. A Bun-compiled build of your own opts in by defining `JSP_EMBEDDED_GENERATION_HOST` and handing that role to `@jsprismarine/chunkgen/generationHost`. Node single executables still generate in the server process.

- [#2948](https://github.com/JSPrismarine/JSPrismarine/pull/2948) [`ce4370c`](https://github.com/JSPrismarine/JSPrismarine/commit/ce4370ce748cd2a122d75d0c674e2e8660d33175) Thanks [@filiphsps](https://github.com/filiphsps)! - Fix the published type declarations for TypeScript consumers that resolve with `NodeNext` or `Node16`. Each relative import in the declaration files now names its `.js` module, so the package root exports its members instead of resolving to nothing.

- [#2973](https://github.com/JSPrismarine/JSPrismarine/pull/2973) [`5ca8ea8`](https://github.com/JSPrismarine/JSPrismarine/commit/5ca8ea810ac561c9c35ff1648cdf49ffa922379e) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency vite to v8.3.8

- [#2986](https://github.com/JSPrismarine/JSPrismarine/pull/2986) [`d82f8b2`](https://github.com/JSPrismarine/JSPrismarine/commit/d82f8b218de94e51ae474d78a44960c93dd33964) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency glob to v14.0.5

- [#3022](https://github.com/JSPrismarine/JSPrismarine/pull/3022) [`e069aee`](https://github.com/JSPrismarine/JSPrismarine/commit/e069aeec377e288603352901756e024f8bf7610c) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency glob to v14.0.6

## 0.20.0

### Minor Changes

- [#2945](https://github.com/JSPrismarine/JSPrismarine/pull/2945) [`67d6870`](https://github.com/JSPrismarine/JSPrismarine/commit/67d6870a21b09ec1406ee78fe936be39dd0ccb52) Thanks [@filiphsps](https://github.com/filiphsps)! - Remove `ProtoChunk`, `ProtoChunkDetachedError`, `HEIGHTMAPS` and the `ProtoChunk*` payload types from `@jsprismarine/chunkgen`. Nothing ran on them: the server's generator climbs the ladder with its own `GenerationChunk`. `ChunkHolder`, `ChunkHolderMap`, `GenerationScheduler`, `StepRegion`, `StepTask`, `StepTasks`, `NeighborReader` and `ChunkStepBody` now take the chunk type as a required parameter. `ChunkStatusRegressionError` moves beside `StagedChunk`, and the prismarine generator raises it in place of its own `GenerationChunkRegressionError`.

## 0.19.2

No changes in this release.

## 0.19.1

No changes in this release.

## 0.19.0

### Patch Changes

- [`a8cc6ff`](https://github.com/JSPrismarine/JSPrismarine/commit/a8cc6ff8eb12c9cdfd71507a88ded2197ea12b0f) Thanks [@filiphsps](https://github.com/filiphsps)! - The Bun-compiled executables no longer exit on start. The generation pool, the RakNet socket and LevelDB's table builder each start a worker the compile did not embed: the pool handed its worker to piscina, whose own `dist/worker.js` was a path on the build machine, and the other two looked for their worker beside a bundled module that is not there. The executable now embeds all three, the generation pool runs a compiled binary's worker through its own runner as the Node single executable does, and the release and nightly builds start each executable and stop it again before publishing it.

- [`d7dbd12`](https://github.com/JSPrismarine/JSPrismarine/commit/d7dbd12776b9fe6d486284668566619e95dfded1) Thanks [@filiphsps](https://github.com/filiphsps)! - Chunk generation can run in a separate process. `chunkgen` gains `GenerationTransport`, the surface both pools share, `HostedGenerationPool`, which forks a generation host at a lowered operating system priority and replaces it if it dies, and `createGenerationTransport`, which falls back to threads in the server process when no host can start. The new `chunk-host` option in `config.json` takes `process` or `in-process`. It defaults to `in-process`, so nothing changes until it is set. Generated chunks are byte-identical either way.

- [`6eeb2c7`](https://github.com/JSPrismarine/JSPrismarine/commit/6eeb2c7f76fd1b8968366b0a0a97639fbe98ec56) Thanks [@filiphsps](https://github.com/filiphsps)! - A chunk a player is waiting on no longer queues behind background generation. The generator's admission queue serves requests by urgency, admits `immediate` ones past its depth, and moves a waiting request up when it becomes more urgent. A chunk's neighbor terrain and feature tasks now take the band of the most urgent chunk that reads them, where they used to default to `soon`. The generation governor leaves one worker free of background work. The unused pool `pause` and `resume` are removed: holding tasks that hold admission slots stalled the tick.

- [`6f02c5d`](https://github.com/JSPrismarine/JSPrismarine/commit/6f02c5d4b909b134b15c9d3444a952dabcd60e56) Thanks [@filiphsps](https://github.com/filiphsps)! - The generation pool now records, for each status and priority band, how long tasks wait in its backlog, how long they take to come back, and the wall and thread CPU time each worker spent on them. It can also hold its backlog back and release it. The server's tick loop records each tick's lateness, duration and phase times, and the chunk completion queue books the main-thread time of chunk registration, lighting, fluids and entity setup under their own labels. Nothing about generated output changes.

## 0.18.0

### Patch Changes

- [#2890](https://github.com/JSPrismarine/JSPrismarine/pull/2890) [`2ed840e`](https://github.com/JSPrismarine/JSPrismarine/commit/2ed840e8fd0ec1651fbba1bdfb3e2ab728c8bfe1) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency glob to v13.0.7

- [#2893](https://github.com/JSPrismarine/JSPrismarine/pull/2893) [`2d468b0`](https://github.com/JSPrismarine/JSPrismarine/commit/2d468b068fa56b158a7fe43168368dbef0c49015) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency vite to v8.3.6

- [#2902](https://github.com/JSPrismarine/JSPrismarine/pull/2902) [`0a03bb6`](https://github.com/JSPrismarine/JSPrismarine/commit/0a03bb69b0c8b11d9432f8f306111b66d7ff3596) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency glob to v14

- [`cd2a60d`](https://github.com/JSPrismarine/JSPrismarine/commit/cd2a60d428ee7f983601dc0fdf2638bdec7e4fe5) Thanks [@filiphsps](https://github.com/filiphsps)! - Name the built files `index.js` and so on instead of `index.es.js`. Every `exports`, `main`, `module` and `bin` path in the packages points at the new names, so a consumer that imports through a package name needs no change; one that reaches into `dist/` by file name has to drop the `.es`.

## 0.17.0

### Minor Changes

- [#2661](https://github.com/JSPrismarine/JSPrismarine/pull/2661) [`9061024`](https://github.com/JSPrismarine/JSPrismarine/commit/9061024a45c9e8b00be4963b61406d7474f2f82d) Thanks [@filiphsps](https://github.com/filiphsps)! - Remove CommonJS package outputs

### Patch Changes

- [#2795](https://github.com/JSPrismarine/JSPrismarine/pull/2795) [`9bbe11b`](https://github.com/JSPrismarine/JSPrismarine/commit/9bbe11b9563745852c71506dc22c911fde0114fa) Thanks [@filiphsps](https://github.com/filiphsps)! - Share immutable climate search tables across generation workers, retain local parsing as a fallback, and add worker heap snapshot diagnostics.

- [#2795](https://github.com/JSPrismarine/JSPrismarine/pull/2795) [`14a0a37`](https://github.com/JSPrismarine/JSPrismarine/commit/14a0a37cb3956ff4af5aa10b6e922cc71849e958) Thanks [@filiphsps](https://github.com/filiphsps)! - Keep generation workers available inside Node single executable applications.

- [#2795](https://github.com/JSPrismarine/JSPrismarine/pull/2795) [`99a59f0`](https://github.com/JSPrismarine/JSPrismarine/commit/99a59f0604675678339b39b764a56267413b9687) Thanks [@filiphsps](https://github.com/filiphsps)! - Share climate search indexes across generation workers

- [#2795](https://github.com/JSPrismarine/JSPrismarine/pull/2795) [`1e9805c`](https://github.com/JSPrismarine/JSPrismarine/commit/1e9805c6948004808d9883d78a6172de369d8515) Thanks [@filiphsps](https://github.com/filiphsps)! - Start chunk generation workers on first use, keep them warm, and configure their count.

- [#2795](https://github.com/JSPrismarine/JSPrismarine/pull/2795) [`d566325`](https://github.com/JSPrismarine/JSPrismarine/commit/d56632555578d79999515e5259010d30aa3c614e) Thanks [@filiphsps](https://github.com/filiphsps)! - Share immutable structure-start layouts between whole-chunk workers.

- [#2795](https://github.com/JSPrismarine/JSPrismarine/pull/2795) [`43b168e`](https://github.com/JSPrismarine/JSPrismarine/commit/43b168e1cd986986e7258922b52a22be3792de58) Thanks [@filiphsps](https://github.com/filiphsps)! - Add an opt-in bounded shared-memory terrain tile store for worker generation, with atomic publication and recovery after worker exits.

## 0.16.0

### Minor Changes

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`99d3b92`](https://github.com/JSPrismarine/JSPrismarine/commit/99d3b92dbd5aaf8df7af54d3a7fee60f7b4da33c) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `GenerationPool`, a pool of worker threads that runs chunk status bodies.
  
  The pool knows a chunk position and a status name and nothing else about world generation, so
  this package still does not depend on the server. A caller names a pipeline module; each worker
  imports it once, hands it the pool's setup value, and keeps what it builds for the life of the
  worker. That is what makes a worker worth starting, because a seed's noise tables cost 55 to
  134 ms and the 7594-entry climate biome source 145 to 345 ms.
  
  A body hands back a payload and the `ArrayBuffer`s inside it, and the pool transfers them rather
  than copying: 18 microseconds for a 192 KiB column against 76 cloned and 1370 as a `number[]`.
  
  `Math.random` is shadowed inside the worker and throws rather than answering. It is seeded
  independently per V8 isolate, so a main thread and six workers produce seven different sequences
  and a decorator that reached for it would give a different world depending on which worker ran
  the chunk. Everything random in Java's world generation is positional and derived from the seed,
  so there is nothing legitimate to break.
  
  Only a status that writes radius 0 belongs here. `terrain` is one, which is why Java sends it to
  a thread pool and keeps `features`, which writes radius 1, on a single executor.
  
  The tests run real worker threads rather than a double, because the properties worth holding are
  properties of the boundary: the pipeline is built once per worker and not once per task, a body
  that throws rejects its task instead of leaving it outstanding, a closed pool says which chunk it
  refused, and the answers are the same at one, two, four and six workers with the requests in a
  different order each time.
  
  `@jsprismarine/chunkgen` now depends on piscina.

- [#2656](https://github.com/JSPrismarine/JSPrismarine/pull/2656) [`8ea92d7`](https://github.com/JSPrismarine/JSPrismarine/commit/8ea92d76a3d9a95ef2898a07242538556eca5f71) Thanks [@filiphsps](https://github.com/filiphsps)! - `GenerationTask` gains a required `dimension`, the Bedrock id of the dimension the chunk is in,
  and `ShardedGenerationPool` mixes it into the shard hash. A pool shared between dimensions no
  longer sends chunk (0, 0) of the Overworld and the Nether to the same worker. The Overworld's term
  in the hash is zero, so every Overworld region stays on the worker it had, and a test pins that
  mapping. The worker pipeline may ignore the field; `@jsprismarine/prismarine` fills it from the
  generator's dimension definition.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`809b151`](https://github.com/JSPrismarine/JSPrismarine/commit/809b15120f5dac495a25bb6974bc5e1c9f4912d3) Thanks [@filiphsps](https://github.com/filiphsps)! - Keep a tree whole where it crosses a chunk border.
  
  The generator decorated a three by three window and kept only the middle chunk, so whatever a
  neighbor's feature pass wrote across the border was thrown away. A chunk generated on its own never
  received it. Measured at seed 987654321, chunk -96,48: an oak whose trunk stands in the last column
  of -97,48 had air where its crown should be, from y 126 to y 130.
  
  The decoration pass is the `features` status of the ladder now, and the promotion to a Bedrock chunk
  is `full`. A chunk's blocks are its terrain tile, then its own feature writes, then the eight
  inbound patches in `FEATURE_PATCH_ORDER`, which is `(dx, dz)` ascending with `dx` fastest. The
  terrain tile is written once and read by up to nine feature passes; nothing writes into it again,
  and nothing is replayed into a chunk already handed out.
  
  That is what makes a chunk a function of the seed and its position. The caches it replaces made it a
  function of what else the generator had produced: cross-border output was replayed into terrain
  built later and into chunks already returned, so the same chunk differed depending on what was asked
  for around it and changed under a player who already had it.
  
  The border moves once, for every world. Measured over the generation corpus, between 1.4% and 1.9%
  of a decorated chunk's positions gain a block, concentrated at the chunk edge and thinning inward:
  ore and stone blobs, gravel and dirt patches, amethyst geodes and tree crowns that start in the
  chunk next door. Terrain, biomes, structure placement and the structure beards are untouched.
  
  Two consequences for anyone running the server. Asking for one chunk on its own costs more, because
  it cannot be finished until its eight neighbors have decorated: twenty-five terrain tiles and nine
  feature passes where the old shape drove nine and one. Filling a region pays once per tile instead.
  And `@jsprismarine/chunkgen`'s holder, holder map and scheduler now take the chunk type as a
  parameter, defaulting to `ProtoChunk`, so a server can climb the ladder with a chunk buffer of its
  own.

### Patch Changes

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`182066c`](https://github.com/JSPrismarine/JSPrismarine/commit/182066cbdd69eb2fcbe6456efc3c4c31462db59e) Thanks [@filiphsps](https://github.com/filiphsps)! - Run the chunk generation pool inside the Bun-compiled executables.
  
  A compiled binary refused the worker pool outright, so every published executable generated
  terrain on the server thread. Bun does run workers in a compiled binary when their entry
  modules are passed as extra compile entrypoints, so the build now embeds the generation worker
  and both pipeline modules beside the server and tells the pool where they landed through
  `JSP_EMBEDDED_*` defines, the same mechanism as the build metadata. The pool refuses only a
  binary compiled without them, which is what Node's single executable still is. Bun names an
  embedded entrypoint by its path relative to the entrypoints' common directory, which is
  observed behavior rather than documented, so the build verifies the names it compiled in and
  fails loudly if a Bun release changes the scheme.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`2ea0264`](https://github.com/JSPrismarine/JSPrismarine/commit/2ea0264cadb5621e9b4e5f8eff140df570366a76) Thanks [@filiphsps](https://github.com/filiphsps)! - Give the Bun-compiled executables the Bedrock and Java data they run on.
  
  The release and nightly workflows compile the published executables with `bun build --compile`,
  not with Node's single-executable packager, and those binaries did not start at all: `node:sea`
  is imported at the top of `GenerationPool`, Bun implements no such module, and resolving it
  throws `No such built-in module` before anything runs. The runtime checks that ask whether this
  process is a compiled binary now answer for Bun as well, without naming a module Bun cannot
  resolve, and the data a packaged binary unpacks on first run travels inside the Bun executables
  too — through module source, which is what `bun build --compile` carries, since Bun has no asset
  table to read back. Both packagers now collect that payload through one builder, so what the two
  kinds of executable ship cannot drift apart.
  
  Two name lookups that a bundler breaks are fixed with it. A packet's wire id and its codec
  override were both resolved from `constructor.name`, and a bundler renames a class whose name
  collides with another in the same chunk: the compiled binary ended up with a `DeathInfoPacket2`
  and refused to register it. Both now resolve through the packet barrel's export keys, which are
  property names that survive bundling. The override lookup silently missing would have sent a
  2225 session the 2193 layout of every packet whose layout changed.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`efe67c0`](https://github.com/JSPrismarine/JSPrismarine/commit/efe67c07af9bf5f951666e0fdaea628aecb3d728) Thanks [@filiphsps](https://github.com/filiphsps)! - Generate whole chunks in worker threads, and serve the chunks somebody is waiting on first.
  
  Measured over a contiguous 24 by 24 block of overworld chunks on an Apple M1 Pro, eight cores:
  one thread builds a chunk in 427.8 ms, six workers running only `terrain` in 237.4, and six
  workers running the whole ladder in 124.7. The middle row is where this server was. `terrain` is
  71 of the 239 ms a chunk costs and it was the only status that left the server thread, so the
  decoration pass, the structure layout and the merge stayed serial and no worker count could take
  the pool past 1.33 times.
  
  A worker now climbs the whole ladder and hands back the merged region; only the Bedrock
  translation stays on the server thread, because it reads this server's mapping tables. That is
  safe because this server's decoration pass is already pure - Java writes a feature through into
  its neighbors, which is why Java keeps `features` on one executor, while here it runs over a
  private view and returns patches. A chunk is therefore a function of the seed and its position,
  and `test/chunkParity.ts` builds chunks both ways and compares the serialized result exactly.
  
  `ShardedGenerationPool` gives each worker a region of the world to own, so the neighbors a chunk
  reads are ones its worker has already built rather than ones it has to build again. A region
  whose owner falls far behind has its overflow taken by an idle worker.
  
  Chunk requests now carry how badly the chunk is wanted. A chunk a player is standing next to is
  `immediate`, one inside half their view distance is `soon`, and the rim beyond it is `idle`; the
  start region preload is `idle` throughout. The pool drains its backlog in that order instead of
  in arrival order, so a player walking into fresh terrain no longer waits behind a preload rim
  that was asked for first. A request that becomes more urgent while it waits is moved up.
  
  A chunk several callers want at once is generated once. `World.loadChunk` read the provider on
  every call, so overlapping requests for one position each built the chunk and each caller got a
  different `Chunk` object; the last to finish won the map, and a block written through one was
  invisible through another.
  
  `/locate structure` answers. A structure's position is a function of the seed and the placement
  grid, so `Generator.locate` finds the nearest one by laying candidates out against the bare noise
  terrain, nearest first, without generating anything.
  
  `World.loadChunk`'s third parameter was an unused `_ignoreWarn` flag and is now the request
  options. A caller passing `true` should pass `{ urgency: 'idle' }` or nothing.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`84c654b`](https://github.com/JSPrismarine/JSPrismarine/commit/84c654beb9c4fc383c167485a558cbd76824e6aa) Thanks [@filiphsps](https://github.com/filiphsps)! - Add the holder, the holder map and the scheduler, which is the shape a chunk is generated in.
  
  `ChunkHolder` keeps one promise per status for one chunk. The first caller to ask for a status
  creates the promise and runs the body; every later caller awaits that same promise, so a
  (chunk, status) body runs exactly once however many requests overlap. That is Java's
  `GenerationChunkHolder.acquireStatusBump` without the compare-and-exchange, which only exists there
  because several pool threads reach `applyStep` at once. A run waits for the parent status's promise
  before its body starts, so two statuses of one chunk are never in flight together, and a request
  that skips a rung raises `ChunkStepOutOfOrderError` where Java raises `IllegalStateException`.
  
  `ChunkHolderMap` retains holders by reference count. A run acquires every chunk inside its radius
  before it runs a step and releases them all when it finishes, so nothing it depends on can be
  dropped while it is in flight. This replaces the generator's 128-entry LRU, which `preload-radius:
  5` at 121 chunks sat right at the edge of.
  
  `GenerationScheduler` walks the ladder from `empty` upward, applying each step to the square the
  accumulated dependency table sizes: 9, 9, 1, 1, 0 for a `terrain` target and 11, 11, 3, 3, 2, 1, 1,
  0, 0, 0 for a `full` one. Status bodies are injected through `StepTasks`, because they need the
  noise, the biome source and the feature registries, and a status with no body passes its chunk
  through. Every body reads its neighbors through `StepRegion`, which refuses an input the step table
  did not declare.
  
  Counted rather than asserted in prose: nine chunks asked for at once at a `full` target run 1538
  bodies with none run twice, building terrain 49 times where `DataDrivenGenerator.generateChunk`
  builds a 3 by 3 tile per chunk and so builds 81. Sixteen chunks come out identical row major,
  reversed, shuffled, one at a time and all sixteen at once. Nothing in the server imports this yet.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`459b7db`](https://github.com/JSPrismarine/JSPrismarine/commit/459b7dbc50083483e4341062bfc6d20a69fd2795) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `@jsprismarine/chunkgen`, the chunk generation ladder Java Edition 26.3 uses. It holds the ten
  statuses (`empty` through `full`, with `noise`, `surface` and `carvers` already merged into
  `terrain`) as a chain whose `isOrAfter` is an integer comparison, and the step table from
  `ChunkPyramid.GENERATION_PYRAMID`, transcribed call by call out of the pinned server jar. Each step
  declares the status every neighbor at each Chebyshev distance is guaranteed to have reached and how
  far it may write blocks: `terrain` writes radius 0, `features` radius 1, and the other eight keep
  the default of -1, which excludes even their own chunk. `ChunkStep.requireReadable` enforces the
  read window the way `WorldGenRegion.getChunk` does, by throwing rather than returning a chunk at
  the wrong status, so an undeclared input is a crash on the first chunk instead of a difference on
  the thousandth. The accumulated dependencies are the transitive closure a scheduler sizes its
  layers from: one chunk reaching `full` needs radius 11 at `structure_starts`, 3 at `biomes`, 2 at
  `terrain` and 1 at `features`. Tests reproduce both dependency tables cell by cell against the
  research note, and `SAFETY_MARGIN_CHUNKS` lands on Java's 90 only when the accumulated list for
  `full` is exactly 12 long. Nothing imports the package yet; the holder, the scheduler and the
  worker pool land in later slices.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`7045f2f`](https://github.com/JSPrismarine/JSPrismarine/commit/7045f2f8fc58cf9296e2a5b52d31f0d54ec83c8f) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `ProtoChunk`, the chunk state every status below `full` works on. Storage is a block palette
  with a `Uint16Array` of indices in `GenerationRegion`'s order, the four heightmaps as one
  `Int32Array`, a biome palette with an index array of 4 by 4 by 4 cells, and the block entity and
  entity spawn requests. `transfer()` returns a payload plus the three `ArrayBuffer`s to pass as a
  transfer list, and `adopt()` rebuilds a chunk over buffers that arrived without copying one.
  Measured round trip for a 192 KiB overworld column: 18 microseconds moved, 76 copied, 1370 as a
  plain `number[]`, which is why nothing in the payload is a class instance, a `Map` or a per-block
  object. A chunk refuses to be read after `transfer()` rather than reading the zeros a detached
  buffer holds, and `advanceTo` refuses a status at or below the one the chunk already has, because
  each (chunk, status) body runs exactly once. Heightmaps are stored rather than computed: the
  `MOTION_BLOCKING` predicate needs block facts this package does not hold. Nothing imports it yet.

- [#2656](https://github.com/JSPrismarine/JSPrismarine/pull/2656) [`7ad1f37`](https://github.com/JSPrismarine/JSPrismarine/commit/7ad1f3794974f484897322173db4385e9dbd8fd2) Thanks [@filiphsps](https://github.com/filiphsps)! - Start generation workers with `tsx` when the pipeline module is TypeScript source and the host carries no ES module loader for them to inherit. A server booted under vitest built its pool from a dev checkout's `.ts` pipeline, and every worker rejected its first task with `ERR_MODULE_NOT_FOUND` at the first extensionless import.

- [#2656](https://github.com/JSPrismarine/JSPrismarine/pull/2656) [`52eadb2`](https://github.com/JSPrismarine/JSPrismarine/commit/52eadb2560ba6b12082ffff1a0aaf8d6adfb68f8) Thanks [@filiphsps](https://github.com/filiphsps)! - `ProtoEntitySpawn` carries an end crystal's spawn options: the beam target, the base plate flag
  and invulnerability. The fields are optional and additive, and they survive `transfer` and
  `adopt` like the rest of the spawn, so a generated End pillar's crystal keeps its configuration
  across the worker boundary.
