# @jsprismarine/parity

## 0.30.4

### Patch Changes

- [#4475](https://github.com/JSPrismarine/JSPrismarine/pull/4475) [`4c1a46f`](https://github.com/JSPrismarine/JSPrismarine/commit/4c1a46f172b1f8123394fa91b5250f1e0abf4271) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies
- Updated dependencies [[`b7887c8`](https://github.com/JSPrismarine/JSPrismarine/commit/b7887c8d956390c7ef095a639e7771b6ba1add6b), [`4c1a46f`](https://github.com/JSPrismarine/JSPrismarine/commit/4c1a46f172b1f8123394fa91b5250f1e0abf4271), [`c788037`](https://github.com/JSPrismarine/JSPrismarine/commit/c788037fa3ced644eae4db4c60bc4307115839ac)]:
  - @jsprismarine/management-protocol@0.30.4

## 0.30.3

### Patch Changes

- [#4453](https://github.com/JSPrismarine/JSPrismarine/pull/4453) [`3648ce7`](https://github.com/JSPrismarine/JSPrismarine/commit/3648ce7356f83179e03d074d161189629e9bd95c) Thanks [@filiphsps](https://github.com/filiphsps)! - Maps mark banners when used on them. A filled map used on a placed banner adds a marker of the banner's base color and optional name at the banner's position, and using the map on the same banner again removes the mark, matching Java's `MapItem.useOn` and `MapItemSavedData.toggleBanner`. The toggle runs server-side in the item use-on-block flow and the mark is saved on the map, so clients see it. The `map-marks-banners` parity rows now pass, closing https://github.com/JSPrismarine/JSPrismarine/issues/4014.

- [#4442](https://github.com/JSPrismarine/JSPrismarine/pull/4442) [`8d435be`](https://github.com/JSPrismarine/JSPrismarine/commit/8d435be0c9a74d16d589138034941aaac0a7e7cb) Thanks [@filiphsps](https://github.com/filiphsps)! - Spears now fight as spears rather than plain melee weapons. A player's attack with a piercing weapon stabs along their look: it reaches as far as the weapon's `minecraft:attack_range` says, jabs every entity the stab crosses, deals the weapon's `minecraft:damage_type` once charged past its `minecraft:minimum_attack_charge`, and scales damage with the `minecraft:kinetic_weapon` charge. The `spear-reaches-jabs-and-charges` parity rows now pass, closing https://github.com/JSPrismarine/JSPrismarine/issues/4015.
- Updated dependencies [[`fcb3f9b`](https://github.com/JSPrismarine/JSPrismarine/commit/fcb3f9b83807c234db896ae21eb8e1f28c64c5c6), [`3551fdb`](https://github.com/JSPrismarine/JSPrismarine/commit/3551fdb1c4ca2723fc2579c9e6e6dbb2335c603f)]:
  - @jsprismarine/management-protocol@0.30.3

## 0.30.2

### Patch Changes

- Updated dependencies [[`8750f75`](https://github.com/JSPrismarine/JSPrismarine/commit/8750f75cd9a1849f74173f24b475c9f8484659e7)]:
  - @jsprismarine/management-protocol@0.30.2

## 0.30.1

### Patch Changes

- Updated dependencies []:
  - @jsprismarine/management-protocol@0.30.1

## 0.30.0

### Patch Changes

- [#4404](https://github.com/JSPrismarine/JSPrismarine/pull/4404) [`d4f90c8`](https://github.com/JSPrismarine/JSPrismarine/commit/d4f90c8105d4c047ff4f8f288635e1543a11e0c1) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4412](https://github.com/JSPrismarine/JSPrismarine/pull/4412) [`6678dd7`](https://github.com/JSPrismarine/JSPrismarine/commit/6678dd780052807929fa7f0e046b7a995193f1db) Thanks [@filiphsps](https://github.com/filiphsps)! - Carry Java text components through the console log so the terminal UI can click commands, links and copy targets.
- Updated dependencies [[`d4f90c8`](https://github.com/JSPrismarine/JSPrismarine/commit/d4f90c8105d4c047ff4f8f288635e1543a11e0c1)]:
  - @jsprismarine/management-protocol@0.30.0

## 0.29.2

### Patch Changes

- [#4361](https://github.com/JSPrismarine/JSPrismarine/pull/4361) [`2a3bd3b`](https://github.com/JSPrismarine/JSPrismarine/commit/2a3bd3b8d42d7fcb35e827dffd89a0e9d73b46fa) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies
- Updated dependencies [[`2a3bd3b`](https://github.com/JSPrismarine/JSPrismarine/commit/2a3bd3b8d42d7fcb35e827dffd89a0e9d73b46fa), [`a272d3e`](https://github.com/JSPrismarine/JSPrismarine/commit/a272d3ed6a5cbd14efb007f2623f26d9dcf08751)]:
  - @jsprismarine/management-protocol@0.29.2

## 0.29.1

### Patch Changes

- Updated dependencies []:
  - @jsprismarine/management-protocol@0.29.1

## 0.29.0

### Patch Changes

- [#4244](https://github.com/JSPrismarine/JSPrismarine/pull/4244) [`5c91d85`](https://github.com/JSPrismarine/JSPrismarine/commit/5c91d854e3f5f02af6838a04383ee93c03282983) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4263](https://github.com/JSPrismarine/JSPrismarine/pull/4263) [`002b951`](https://github.com/JSPrismarine/JSPrismarine/commit/002b95154fe0868fbeda9ca1c30b6c8e5e7a0fa8) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4336](https://github.com/JSPrismarine/JSPrismarine/pull/4336) [`07f9976`](https://github.com/JSPrismarine/JSPrismarine/commit/07f9976724ec64452e2a779db65863514000944a) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies
- Updated dependencies [[`8981544`](https://github.com/JSPrismarine/JSPrismarine/commit/8981544a1c934d26a50971998ad827fb04620e1b), [`5c91d85`](https://github.com/JSPrismarine/JSPrismarine/commit/5c91d854e3f5f02af6838a04383ee93c03282983), [`002b951`](https://github.com/JSPrismarine/JSPrismarine/commit/002b95154fe0868fbeda9ca1c30b6c8e5e7a0fa8), [`07f9976`](https://github.com/JSPrismarine/JSPrismarine/commit/07f9976724ec64452e2a779db65863514000944a), [`7861081`](https://github.com/JSPrismarine/JSPrismarine/commit/78610819ce27d9298aba41521ee55c6db13df1ed), [`20f6d53`](https://github.com/JSPrismarine/JSPrismarine/commit/20f6d5323e19f3a98a8f756ab13f566a7fe70991)]:
  - @jsprismarine/management-protocol@0.29.0

## 0.28.0

### Patch Changes

- [#4069](https://github.com/JSPrismarine/JSPrismarine/pull/4069) [`bc4383c`](https://github.com/JSPrismarine/JSPrismarine/commit/bc4383c0c8ccf265fa6625f9a7c67182fdf600b2) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency vite to v8.4.1
- Updated dependencies [[`b195a6a`](https://github.com/JSPrismarine/JSPrismarine/commit/b195a6ad225881ee1f231276eeaea8c70ee82121), [`07bd99a`](https://github.com/JSPrismarine/JSPrismarine/commit/07bd99a858b4eeb5dfa12716ed86713f43c85122), [`bc4383c`](https://github.com/JSPrismarine/JSPrismarine/commit/bc4383c0c8ccf265fa6625f9a7c67182fdf600b2)]:
  - @jsprismarine/management-protocol@0.28.0

## 0.27.0

### Patch Changes

- [#3743](https://github.com/JSPrismarine/JSPrismarine/pull/3743) [`ddbf63c`](https://github.com/JSPrismarine/JSPrismarine/commit/ddbf63cd7d5c971e4ef224f11c72f5227acc5816) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#3758](https://github.com/JSPrismarine/JSPrismarine/pull/3758) [`f71822e`](https://github.com/JSPrismarine/JSPrismarine/commit/f71822e9a631edf44c55b8fbe70dfc9a728e78cc) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#3948](https://github.com/JSPrismarine/JSPrismarine/pull/3948) [`6fc691d`](https://github.com/JSPrismarine/JSPrismarine/commit/6fc691de52da82663cad381c2a28fe692675c74d) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies
- Updated dependencies [[`6fc691d`](https://github.com/JSPrismarine/JSPrismarine/commit/6fc691de52da82663cad381c2a28fe692675c74d), [`edb0aca`](https://github.com/JSPrismarine/JSPrismarine/commit/edb0aca4ea9cf705456e84948490819691f2da5a)]:
  - @jsprismarine/management-protocol@0.27.0

## 0.26.0

### Patch Changes

- [#3709](https://github.com/JSPrismarine/JSPrismarine/pull/3709) [`ec53015`](https://github.com/JSPrismarine/JSPrismarine/commit/ec53015a6a6466cc10c65f7ce3df31238b49ac7b) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

## 0.25.0

No changes in this release.

## 0.24.0

No changes in this release.

## 0.23.2

No changes in this release.

## 0.23.1

No changes in this release.

## 0.23.0

No changes in this release.

## 0.22.0

No changes in this release.

## 0.21.0

### Patch Changes

- [#2973](https://github.com/JSPrismarine/JSPrismarine/pull/2973) [`5ca8ea8`](https://github.com/JSPrismarine/JSPrismarine/commit/5ca8ea810ac561c9c35ff1648cdf49ffa922379e) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency vite to v8.3.8

## 0.20.0

No changes in this release.

## 0.19.2

No changes in this release.

## 0.19.1

No changes in this release.

## 0.19.0

No changes in this release.

## 0.18.0

### Patch Changes

- [#2893](https://github.com/JSPrismarine/JSPrismarine/pull/2893) [`2d468b0`](https://github.com/JSPrismarine/JSPrismarine/commit/2d468b068fa56b158a7fe43168368dbef0c49015) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency vite to v8.3.6

## 0.17.0

No changes in this release.

## 0.16.0

### Minor Changes

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`01cfa14`](https://github.com/JSPrismarine/JSPrismarine/commit/01cfa14ed39c4875e71524eb7e6dda18a6f8deb0) Thanks [@filiphsps](https://github.com/filiphsps)! - Record what the chunk generator produces today, so the rewrite can prove it changed nothing.
  
  `goldens/worldgen-corpus.json` is a recording of this server's own chunk output: 22 chunks at three
  seeds, four of them kept block by block and the rest reduced to seven digests each, one of those per
  sixteen block section so a divergence is located in y. Every chunk carries a census of how many
  blocks of each state it holds, and a dense 48 by 48 chunk scan per seed records 20 structure starts
  across 9 structure types with their origins, boxes and piece counts. The file carries its own
  provenance: the commit, the date, the pinned Java data version, and any uncommitted file under the
  packages that decide what a chunk holds. `loadGenerationCorpus` refuses a golden captured against a
  different Java version rather than comparing against a stale recording.
  
  Four rows read it. `worldgen.corpus` regenerates every chunk and diffs it, naming the chunk, the
  sixteen block band of y and, for the chunks kept whole, the first differing block by coordinate with
  both state names. `worldgen.features` stops reporting `not measured` and compares the block census
  of the decorated chunks. `worldgen.structures` compares the placements. `worldgen.determinism` asks
  whether a chunk is a function of its seed and coordinates alone.
  
  It is not, and that is the finding. Generating a chunk after its four neighbors gives different
  blocks from generating it first, and a chunk already handed back changes when a neighbor is
  generated afterwards, because the generator keeps neighbor terrain and cross-border feature output
  in a per-seed cache and replays it. Both are allow-listed as defects: the chunk status ladder cannot
  preserve them across worker threads. It is also why each corpus chunk is generated by a generator
  that has produced nothing else, which is the one protocol a rewrite can reproduce.
  
  These rows measure change rather than parity with Java. `worldgen.terrain` is still the row that
  compares against Java Edition, and a comparison against Mojang's own feature distribution still
  waits on the Bedrock reference world. `pnpm --filter @jsprismarine/parity run capture:corpus`
  rewrites the golden when a generation change is deliberate.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`3cf1140`](https://github.com/JSPrismarine/JSPrismarine/commit/3cf114028ad0ce779ca157ed6352b5d431e91f00) Thanks [@filiphsps](https://github.com/filiphsps)! - Measure the phase exit criteria the plan names, and report honestly when nothing stands behind a row.
  
  Seventeen new dashboard rows join the five that existed. `mapping.blocks`, `mapping.items`, `mapping.entities` and `mapping.registries` run Chunker's totality property per domain against independent references and carry the mapping package's reviewed losses as allow-list rows, derived from its own loss list. `blocks.properties` compares all 15952 Bedrock block states against the Java 26.3 jar dump, ten property fields each. `items.components` checks Java's 1658 items and 122 component types against the Bedrock item capture. `recipes.registry` and `loot.tables` parse Java's 2042 recipe files and 1447 loot tables and compile the recipes through the mapping. `entities.stats` compares mob health against Java's attribute dump and `entities.addactor` checks a packet row per advertised actor type. `worldgen.biomes` replays Java's own biome lookups and `worldgen.terrain` generates the nine Java columns the oracle dumped. `commands.tree` checks the published command tree against Mojang's Bedrock command metadata. `conformance.classification` and `conformance.exclusions` are the two honesty tests plan section 8 requires.
  
  A row is now green only when its comparison had reference data to stand on. `src/references.ts` declares where each body of reference data comes from, and a family whose sources this checkout lacks registers one skipped test naming what is missing, which the dashboard renders as `not measured`. `worldgen.features` reports that permanently: no reference world and no sampled ore and feature distribution exist. Allow-list entries gain a `kind`, so a defect the suite found cannot pass for an accepted gap, and the dashboard counts the two in separate columns.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`b2d1ddc`](https://github.com/JSPrismarine/JSPrismarine/commit/b2d1ddc0adeb49184594dc2f7a1e8826924003c5) Thanks [@filiphsps](https://github.com/filiphsps)! - Consume the entity stat decision, measure the loot distribution, and wire the feature row to a source that will exist.
  
  `entities.stats` compared health alone and carried the armor stand and the wither as defects. It now spawns each mob the way the server spawns one, with the Java stat table in the environment, and compares all nine stats both editions publish: 438 rows over the 93 types the Java dump holds, reached through `javaEntityTypeToBedrock`. Each surviving disagreement goes through `statRuling` from `@jsprismarine/entities`, so the dashboard row carries the decision's own verdict and reason rather than a second copy of it. 103 are stats Bedrock decides and 15 are the reviewed exceptions, which become accepted gaps; a `java` ruling becomes a defect. The two old defects close, and two new ones appear: `javaAttributeBases` looks an entity up in the Java dump by the identifier it spawned under, so the evoker and the villager, which keep Bedrock's legacy identifiers, never find their Java row and still run the pack's follow range.
  
  `loot.distribution` is a new row, the half of phase 2's loot exit that did not exist. It rolls every table whose draws its own file determines, counts the stacks by item identifier and runs Pearson's chi-squared test against the probabilities the declared weights and roll counts imply: 54 tables with a real choice to make, 175 counting the ones that draw a single item a declared number of times, over 400000 draws from a fixed world seed. The row measures the roller against Mojang's numbers, not against rolls sampled from a running Java server, and `declaredDistribution` refuses any table whose distribution its weights alone do not fix. Both limits are stated on the row and in the README. `chiSquared.ts` carries the test and its tail function, checked against published critical values.
  
  `worldgen.features` required a separately captured feature distribution on top of the reference world, and nothing was ever going to produce one: the distribution is the reference world's own `blockCounts`. The row would have stayed not-measured after the golden landed, so it now stands on that single source, with `loadReferenceWorld` checking the golden's format version and a type-only import of the capture job's own `ReferenceWorld` failing the build if the file the job writes stops being the file the rows read. The row still reports not measured, because no run has committed a golden.
  
  `blocks.properties` goes green: the property table generator now keeps the retracted piston's light dampening, so both defect entries report stale and leave the list.

### Patch Changes

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`2955838`](https://github.com/JSPrismarine/JSPrismarine/commit/2955838a6992751dfccd8c523196744fa7abe47e) Thanks [@filiphsps](https://github.com/filiphsps)! - Close the entity stat defects, measure two more mapped registries, and add a row for the registries nothing publishes a pairing for.
  
  `entities.stats` carried the evoker and the villager as defects, because `javaAttributeBases` looked an entity up in the Java dump by the identifier it spawned under and the five legacy-named types found no row. `@jsprismarine/entities` now resolves that through `javaEntityTypeToBedrock`, so both follow ranges come from Java and the two entries leave the allow list. 118 disagreements survive, 103 on a stat Bedrock decides and 15 reviewed exceptions, with nothing left for the decision to give to Java. The exception count comes off `JAVA_STAT_EXCEPTIONS` and the Java-ruling check prints the entity, the stat and both numbers, so a Mojang retune that opens a new one says what moved.
  
  `mapping.registries` walked four registries against a corpus guard that expected two. It now counts per registry, 67 biomes, 43 enchantments, 40 mob effects and 46 potions, and fails on the missing key when a fifth registry joins `MAPPED_REGISTRIES` rather than letting it ride along unmeasured.
  
  `mapping.untranslated` is a new row over the three registries `UNTRANSLATED_REGISTRIES` declares. A banner pattern reaches a client as a two-letter code in block entity NBT, a goat horn as an item data value and a painting as a resource pack texture name, and no pinned source publishes the pairing, so the mapping names no entry of them. Each registry is one accepted gap whose reason, reference and carrier come from the mapping package itself. The row holds the two properties that keep the gap from widening: every census identifier of these registries resolves as a loss and none as a Bedrock name, and the census holds exactly the pinned 43, 8 and 51 entries, so a Java version that adds a banner pattern fails the row.
  
  The dashboard script runs under plain node, which resolves neither a bare sibling import nor a bare JSON import, and the allow list started reaching into `@jsprismarine/mapping` through the entity stat decision. It now registers a resolve hook for both and loads the allow list after, rather than dying before it prints a table.
