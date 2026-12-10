# Java 26.3 to 26.4 data delta

Research note, 2026-12-09. Question: what changed between Java Edition 26.3, the default release
until this note, and 26.4, which replaces it as the default, and what changed between 26.4 Release
Candidate 1, the preview this server tracked, and the release Mojang shipped. The delta from 26.3
to 26.4 was worked out against the previews, in [the Pre-Release 1 note](java-26.4-pre-1-delta.md)
and [the Release Candidate 1 note](java-26.4-rc-1-delta.md). This note records what the release
adds to them and what making it the default changed.

> **Update, 2026-12-10.** Later in the same change the Bedrock default moved to protocol 2259, the
> pair 26.4 keeps, and the mapping and item type tables the packages export moved to 26.4's. The
> statements below that the server's Bedrock content is 2225's, that the exported tables stay 26.3's
> and that 26.4's new blocks and items reach no client describe the state when this note was
> written. #4230 is done: a server loads the vanilla pack of the protocol its Java release pairs
> with, and the item and block tables still follow the default protocol (#4264).

## Which release this is

| Key              | 26.3        | 26.4 Release Candidate 1 | 26.4        |
| ---------------- | ----------- | ------------------------ | ----------- |
| Release id       | `26.3`      | `26.4-rc-1`              | `26.4`      |
| Data pack format | 121.0       | 129.0                    | 129.0       |
| Data version     | 5023        | 5134                     | 5136        |
| Java protocol    | 777         | 1073742176               | 778         |
| JDK              | 25          | 25                       | 25          |
| Server jar sha1  | `33680f5f…` | `5beed0a6…`              | `61082a6d…` |

Every row but the protocol comes from the `version.json` `datagen:java` writes beside each
datapack. The protocol is the jar's own `version.json`, which `dump:java-protocol` reads. 26.4 was
`latest.release` in Mojang's piston-meta version manifest on 2026-12-09, released 2026-12-08.
`java:track` decided `promote: 26.3 -> 26.4`, and `--apply` pinned the server jar (sha256
`1b710802…`, 64185881 bytes) and the client jar (sha1 `4c2bf9e2…`, sha256 `14299f65…`, 42626456
bytes) from the version's piston-meta package, measuring each on download. 26.3 stays pinned beside
it with `bedrockProtocol: 2225`. 26.4 carries the preview's pair, `bedrockProtocol: 2259`, until the
Bedrock default reaches 2259.

## How the delta was derived

```sh
pnpm --filter @jsprismarine/bedrock-data run java:track --apply
pnpm --filter @jsprismarine/bedrock-data run fetch:sources --java 26.4
pnpm --filter @jsprismarine/bedrock-data run datagen:java --java 26.4
pnpm --filter @jsprismarine/bedrock-data run java:diff 26.3 26.4 --out docs/research/java-26.4-delta.md
pnpm --filter @jsprismarine/bedrock-data run java:diff 26.4-rc-1 26.4 --out /tmp/rc-1.md
```

The appendix at the end is the first diff's output. Each entry in it is an entry the Pre-Release 1
note reads against real files, with the version row changed. The release candidate's jar, still
cached, was compared with the release's class by class and method by method, with the normalized
listings the transcription fingerprints hash.

## Release Candidate 1 to release

`java:diff 26.4-rc-1 26.4` reports no added, removed or renamed directory, registry, registry
entry, JSON key, block, item or entity type. The data generator reports are identical, including
`packets.json`, and the datapack differs only in the data version and the release name.

Two of the jar's classes differ: `DetectedVersion`, which names the release, and
`SharedConstants.getProtocolVersion`, which moves from the snapshot number 1073742176 to 778. No
other method changed its normalized listing, so every `@javaSource` member reviewed against the
release candidate holds for the release, and `java:sources --update --java 26.4` asked for no
review. No gate moves either. Every 26.4 gate compares the data pack format with 128 or the data
version with 5131 or 5134, and 26.4 is above each.

## Renamed and moved directories

None renamed or removed. The four new directories, `block_sound_set/`, `dispense_behavior/`,
`tags/block_sound_set/` and `tags/block/pathfinding/`, are the Pre-Release 1 note's, with the
registries that read them. The registry report renames `minecraft:rule_test` to
`minecraft:rule_test_type` and adds `minecraft:command_suggestion_type` and
`minecraft:dispense_behavior_type`.

## Grammar changes

None since Release Candidate 1. The grammar changes from 26.3 are in the Pre-Release 1 note, with
the gate each has: `upscale`, the material rule that places every solid block, `large_speleothem`
and the fluid state rename.

## New registry entries

The same as the Pre-Release 1 note's table. `domain_warp` stays unread (#3280), and the
`datapack.default` family now records it as a deferred row of the default, as `datapack.preview`
did for the preview.

## Blocks, items and entity types

The 25 blocks, 28 items and 2 entity types of the Pre-Release 1 note, with the same state counts.
Each has a counterpart of the same name in Bedrock protocol 2259, the pair 26.4 keeps. The server's
Bedrock content is still 2225's, so they reach no client until the Bedrock default moves (#4230).

## Java protocol

`dump:java-protocol --java 26.4` writes `packages/protocol/src/java/versions/26.4/`, and
`javaReleases.ts` now lists 26.4 as `NEWEST_JAVA_RELEASE` and 26.3 after it, with no preview. A
server whose content runs either release speaks both, newest first. The packet table and the
configuration capture match Release Candidate 1's, so the codecs the preview needed carry over
unchanged. [The Release Candidate 1 note](java-26.4-rc-1-delta.md#java-protocol) lists them.

The tags follow the default. The 26.4 login and command classes the copies named in prose now have
tags. `ClientboundKeyPacket`, `ClientboundApplyOptionsPacket`, `ServerboundOptionsAppliedPacket`,
`ClientboundSetupCompressionPacket` and `ClientboundAddEntityMotionPacket` take `@javaSource` on
their `STREAM_CODEC`, and so does `SerializableSuggestionTypes.STREAM_CODEC`. The key exchange in
`javaIdentity.ts` tags `SessionKeyExchange.createKeyPair`, `SessionKeyExchange.createSessionKeys`,
`SessionKeys.computeIntegrityDigest`, `SessionKeys.computeKeysAuthenticationDigest`,
`PublicPeerInfo.addToDigest` and `StreamCryptoUtils$IVGenerator.generatePair`. 26.3's
`ClientboundHelloPacket` and `ClientboundLoginCompressionPacket`, which a 26.3 client still logs in
with, are now the ones named in prose, since the default's jar lacks them.

`protocol.java-client` measures the newest release. Its `login` behavior now claims 26.4's `key`,
`apply_options`, `options_applied` and `setup_compression` in place of 26.3's `hello` and
`login_compression`. `configuration/clientbound/commands` and `play/clientbound/add_entity_motion`
are equivalents. The server sends the command tree in play, and pushes a player with
`Set Entity Velocity`, as it did on 26.3.

## Transcriptions

The promotion carried Release Candidate 1's reviewed fingerprints and moves to 26.4, so every
`java.transcriptions` row the preview held became a row of the default. Two were still deferred,
`ClientboundHelloPacket.STREAM_CODEC` and `ClientboundLoginCompressionPacket.STREAM_CODEC`, whose
classes 26.4 removed rather than moved. Both closed when their copies moved to prose, as the
previous section says. No other row was open.

A moved member keeps its 26.3 spelling while 26.3 is the default. With 26.4 the default, each
spelling has to resolve in 26.4's jar, so `java:sources --update` retagged these moves:

| 26.3 spelling | 26.4 spelling |
| --- | --- |
| `SculkSensorBlock.spawnAfterBreak`, `SculkShriekerBlock.spawnAfterBreak`, `SculkCatalystBlock.spawnAfterBreak` | `DropExperienceEntityBlock.spawnAfterBreak` |
| `AmethystClusterBlock.getStateForPlacement` | `AbstractCrystalClusterBlock.getStateForPlacement` |
| `BiomeManager.getBiome(Lnet/minecraft/core/BlockPos;)Lnet/minecraft/core/Holder;` | `BiomeManager.getBiome` |
| `BiomeResolver.getBiomesWithin` | `NoiseBiomeResolver.getBiomesWithin` |
| `ChunkGenerator.lambda$createStructures$0` | `StructureSet.tryGenerateStartInChunk` |

The other moves changed only their descriptor, so their spellings resolve in 26.4 and name the
moved member: `BlocksAttacks.resolveBlockedDamage`, `ClientboundCommandsPacket.readNode`,
`EnchantmentMenu.getEnchantmentList`, `Entity.checkFallDamage`, `InfestedBlock.spawnAfterBreak`,
`ItemCommands.applyModifier`, `LivingEntity.applyItemBlocking`, `LivingEntity.jumpInLiquid` and
`ExecuteCommand.countItems`. The golden now records each 26.3 member as a move for 26.3, which stays
pinned.

A `@javaSee` tag only has to resolve, so the golden records no move for one. Twelve no longer
resolved:

| 26.3 reference | 26.4 reference | What changed |
| --- | --- | --- |
| `RedStoneOreBlock.spawnAfterBreak` | `Blocks.REDSTONE_ORE` | Redstone ore is a `DropExperienceBlock` registered with `UniformInt.of(1, 5)`, the range 26.3's override dropped |
| `PointedDripstoneBlock.WATER_TRANSFER_PROBABILITY_PER_RANDOM_TICK`, `LAVA_TRANSFER_PROBABILITY_PER_RANDOM_TICK` | `Fluids.WATER`, `Fluids.LAVA` | The chances, 0.17578125 and 0.05859375, are each fluid's `dripstoneTransferProbability` |
| `Mth.clamp(DDD)D` | `WorldBorder.clampVec3ToBound(DDD)Lnet/minecraft/world/phys/Vec3;` | 26.4 calls `Math.clamp`, which the jar does not hold; the two agree for a border's bounds |
| `SuggestionProviders.ASK_SERVER` | `AskServer.TYPE` | `minecraft:ask_server` is an entry of `minecraft:command_suggestion_type` |
| `PoiTypes.bootstrap` | `PoiTypes.register` | The class initializer fills the registry |
| `GameType.BY_ID` | `GameType.byId` | It reads `ByteBufCodecs.enumCodec`, with the same zero-out-of-bounds strategy |
| `Painting.recreateFromPacket` | `HangingEntity.recreateFromPacket` | The facing moved to the superclass |
| `DyeColor.getTextureDiffuseColor` | `CommonColors.TEXTURE_TINT_COLORS` | The same 16 colors, with an alpha byte |
| `DyeColor.getFireworkColor` | `FireworkExplosion.defaultFireworkTint` | The same 16 colors, in `FireworkExplosion.DEFAULT_COLOR_TINTS` |
| `ChunkGenerator.getBaseHeight` | `ChunkGenerator.getFirstFreeHeight` | `getBaseHeight` is gone; `getFirstFreeHeight` scans `getBaseColumn` |
| `ArgumentTypeInfos.bootstrap` | `SerializableArgumentTypes.bootstrap` | The 26.3 table stays, named in prose; the 26.4 one takes the tag |

## What the flip changed

Three tables followed 26.3 until the default moved, and now follow 26.4:

- **Old chunks.** 26.4's `IOWorker.isOldChunk` calls a chunk old below data version 5122, where
  26.3's drew the line at 4997, so chunks a 26.3 world saved blend into 26.4 terrain.
  `generationVersion.ts` takes 5122 and 5136. The blending dumper builds against 26.4 now. Its 26.4
  vectors match 26.3's in every height, density, biome and carving answer, so only the two data
  versions moved.
- **Block sounds.** 26.4 moved a block's sounds from `SoundType` constants into the
  `block_sound_set` registry, so the property dumper found none, and a Java client heard no block
  placed, broken, stepped on or fallen on. `dump:java` now fills the table from the generated
  `block_sound_set` files, with the volume and pitch the codec defaults to 1. A 26.4 set leaves out
  an event that plays nothing, where 26.3 named `minecraft:intentionally_empty`, and the server
  sends nothing for it.
- **Served releases.** With no preview, a server speaks every pinned release: 26.4 and 26.3.
- **Item components.** 26.4 gives every item a `minecraft:dispense_behavior` component, which the
  item catalog now registers, and gives boats, rafts and minecarts a `minecraft:entity_data` naming
  their entity, which attached the spawn egg behavior to them until it learned to leave them to
  entity placement.
- **Generated goldens.** `java-structure-starts.json`, `java-structure-blocks.json` and
  `worldgen-corpus.json` are recaptured against 26.4. One stronghold of the seed starts three
  chunks north of 26.3's, and the server already places it there. 26.4 saves a chunk's status as
  `status` where 26.3 saved `Status`, which the structure block capture now reads.

The mapping and item type tables the two packages export stay 26.3's. 26.4's tables pair with
Bedrock protocol 2259, and the server's Bedrock content is still 2225's, whose palette and item
identities the exported tables map onto. They move to 26.4 with the Bedrock default. Until then
26.4's new blocks, items and entity types reach no Bedrock client, as on the preview (#4230), and
the suites that check the vanilla content against the mapping report them: the content build's
clean start, the Java identifier census, the recipe corpus, `integration.tags`, `mapping.blocks`,
`recipes.registry` and the behavior families whose preview rows the promotion carried over.

## Bring-up

The scheduled `java-track` job has opened no pull request for the promotion since 2026-12-07. Its
run 48409689458 failed on the first two problems below, which are fixed in the same change:

- `dump:java-protocol` ran the configuration capture before it rewrote `javaReleases.ts`, which
  still imported the preview's directory that `--apply` had moved to `26.4`. It now registers the
  releases first.
- `java:sources --update` turned the default's carried moves into names under their 26.3
  spellings, which 26.4's jar does not resolve. On a promotion it now retags each such tag with the
  moved member's spelling, merges two tags of one comment that become the same, and records the old
  member as a move of the release kept beside the new default.
- `bringup:java`'s command tree stage looked for the log line from before the server built one
  command tree per edition, so it failed on a server that had built both.

`pnpm run bringup:java --java 26.4` passes all nine stages: 11980 files byte-identical across two
generator runs, 1473 loot tables, 2107 recipes and 1195 worldgen definitions loaded strict with no
error, 14 corpus suites, the three dimensions' noise chunks, a server boot, 66 Java and 73 Bedrock
vanilla commands, and the transcriptions.

## Verified but not implemented

- `domain_warp` and the non-linear `upscale` modes: #3280.
- Worldgen, feature and item behavior vectors for 26.4, apart from blending: #3284. The other
  vector dumpers still build against 26.3 only, and their vectors stay 26.3's.
- 26.4 behavior in code the server does not copy: #4114. The release adds none. The frost slowdown
  in the air, the fall reset in `#minecraft:fall_damage_resetting` blocks and silent thorns stay
  open there.
- 26.4's new blocks, items and recipes on a server whose Bedrock content is 2225's: #4230. The
  frostbite and the ice caves: #4231. Map colors from per-release block tables: #4232. The rows the
  preview's parity run recorded for these moved into the default's families.
- Retiring 26.3: #4094.

## Sources

- Mojang's piston-meta version manifest,
  `https://piston-meta.mojang.com/mc/game/version_manifest_v2.json`, and the 26.4 version package
  it links, for the jars, hashes, sizes and JDK.
- The 26.3, 26.4 Release Candidate 1 and 26.4 server jars, read through `java:sources --list`, and
  their generated datapacks and reports.
- [Java Edition 26.4](https://minecraft.wiki/w/Java_Edition_26.4) on the Minecraft Wiki, which the
  Pre-Release 1 note checked the delta against.

## Appendix: `java:diff 26.3 26.4`

### version.json

| Key | 26.3 | 26.4 |
| --- | --- | --- |
| dataPackFormat | [121,0] | [129,0] |
| dataVersion | 5023 | 5136 |
| javaVersion | 25 | 25 |
| release | 26.3 | 26.4 |

### Directories under data/minecraft/

#### Added

- `block_sound_set`
- `dispense_behavior`
- `tags/block/pathfinding`
- `tags/block_sound_set`

#### Removed

None.

#### Renamed

None.

### Registries

#### Added

- `minecraft:command_suggestion_type`
- `minecraft:dispense_behavior_type`
- `minecraft:rule_test_type`

#### Removed

- `minecraft:rule_test`

### Registry entries

#### `minecraft:block`

- added `minecraft:brittle_ice`
- added `minecraft:calcite_pillar`
- added `minecraft:calcite_slab`
- added `minecraft:calcite_stairs`
- added `minecraft:calcite_wall`
- added `minecraft:chiseled_packed_ice`
- added `minecraft:chiseled_soulshale`
- added `minecraft:ice_crystal`
- added `minecraft:icicle`
- added `minecraft:packed_ice_brick_slab`
- added `minecraft:packed_ice_brick_stairs`
- added `minecraft:packed_ice_brick_wall`
- added `minecraft:packed_ice_bricks`
- added `minecraft:polished_calcite`
- added `minecraft:polished_calcite_brick_slab`
- added `minecraft:polished_calcite_brick_stairs`
- added `minecraft:polished_calcite_brick_wall`
- added `minecraft:polished_calcite_bricks`
- added `minecraft:polished_calcite_slab`
- added `minecraft:polished_calcite_stairs`
- added `minecraft:polished_calcite_wall`
- added `minecraft:snow_brick_slab`
- added `minecraft:snow_brick_stairs`
- added `minecraft:snow_brick_wall`
- added `minecraft:snow_bricks`

#### `minecraft:block_predicate_type`

- added `minecraft:below_heightmap`

#### `minecraft:chunk_status`

- added `minecraft:noise_biomes`

#### `minecraft:command_argument_type`

- added `minecraft:bool`
- added `minecraft:double`
- added `minecraft:float`
- added `minecraft:greedy_string`
- added `minecraft:integer`
- added `minecraft:long`
- added `minecraft:pattern`
- added `minecraft:quoted_string`
- added `minecraft:word`
- removed `brigadier:bool`
- removed `brigadier:double`
- removed `brigadier:float`
- removed `brigadier:integer`
- removed `brigadier:long`
- removed `brigadier:string`
- removed `minecraft:resource_key`
- removed `minecraft:resource_or_tag_key`

#### `minecraft:command_suggestion_type`

- added `minecraft:ask_server`
- added `minecraft:available_sounds`
- added `minecraft:literal`
- added `minecraft:post_effects`
- added `minecraft:summonable_entities`

#### `minecraft:context_key_set`

- added `minecraft:command_modifier`
- added `minecraft:command_predicate`
- removed `minecraft:command`

#### `minecraft:data_component_type`

- added `minecraft:dispense_behavior`

#### `minecraft:dispense_behavior_type`

- added `minecraft:brush_armadillo`
- added `minecraft:charge_respawn_anchor`
- added `minecraft:convert_to_mud`
- added `minecraft:drop_item`
- added `minecraft:empty_bucket`
- added `minecraft:equip`
- added `minecraft:equip_chest`
- added `minecraft:equip_sulfur_cube`
- added `minecraft:fill_bottle`
- added `minecraft:fill_bucket`
- added `minecraft:grow_plant`
- added `minecraft:ignite`
- added `minecraft:insert_into_container`
- added `minecraft:place_armor_stand`
- added `minecraft:place_block`
- added `minecraft:place_boat`
- added `minecraft:place_minecart`
- added `minecraft:shear`
- added `minecraft:shoot_projectile`
- added `minecraft:spawn_golem_from_carved_pumpkin`
- added `minecraft:spawn_mob`
- added `minecraft:spawn_tnt`
- added `minecraft:spawn_wither_from_wither_skeleton_skull`
- added `minecraft:transform_block`

#### `minecraft:entity_type`

- added `minecraft:frostbite`
- added `minecraft:ice_ball`

#### `minecraft:environment_attribute`

- added `minecraft:visual/has_sky_occluder`

#### `minecraft:fluid`

- removed `minecraft:flowing_lava`
- removed `minecraft:flowing_water`

#### `minecraft:item`

- added `minecraft:brittle_ice`
- added `minecraft:calcite_pillar`
- added `minecraft:calcite_slab`
- added `minecraft:calcite_stairs`
- added `minecraft:calcite_wall`
- added `minecraft:chiseled_packed_ice`
- added `minecraft:chiseled_soulshale`
- added `minecraft:frostbite_spawn_egg`
- added `minecraft:ice_ball`
- added `minecraft:ice_crystal`
- added `minecraft:icicle`
- added `minecraft:music_disc_flurry`
- added `minecraft:packed_ice_brick_slab`
- added `minecraft:packed_ice_brick_stairs`
- added `minecraft:packed_ice_brick_wall`
- added `minecraft:packed_ice_bricks`
- added `minecraft:polished_calcite`
- added `minecraft:polished_calcite_brick_slab`
- added `minecraft:polished_calcite_brick_stairs`
- added `minecraft:polished_calcite_brick_wall`
- added `minecraft:polished_calcite_bricks`
- added `minecraft:polished_calcite_slab`
- added `minecraft:polished_calcite_stairs`
- added `minecraft:polished_calcite_wall`
- added `minecraft:snow_brick_slab`
- added `minecraft:snow_brick_stairs`
- added `minecraft:snow_brick_wall`
- added `minecraft:snow_bricks`

#### `minecraft:menu`

- added `minecraft:jukebox`

#### `minecraft:mob_effect`

- added `minecraft:freezing`

#### `minecraft:particle_type`

- added `minecraft:freezing`
- removed `minecraft:item_snowball`

#### `minecraft:potion`

- added `minecraft:freezing`
- added `minecraft:long_freezing`

#### `minecraft:rule_test`

- removed `minecraft:all_of`
- removed `minecraft:always_true`
- removed `minecraft:any_of`
- removed `minecraft:block_match`
- removed `minecraft:blockstate_match`
- removed `minecraft:height_match`
- removed `minecraft:not`
- removed `minecraft:random_block_match`
- removed `minecraft:random_blockstate_match`
- removed `minecraft:tag_match`

#### `minecraft:rule_test_type`

- added `minecraft:all_of`
- added `minecraft:always_true`
- added `minecraft:any_of`
- added `minecraft:block_match`
- added `minecraft:blockstate_match`
- added `minecraft:height_match`
- added `minecraft:not`
- added `minecraft:random_block_match`
- added `minecraft:random_blockstate_match`
- added `minecraft:tag_match`

#### `minecraft:sound_event`

- added `minecraft:block.blue_ice.break`
- added `minecraft:block.blue_ice.fall`
- added `minecraft:block.blue_ice.hit`
- added `minecraft:block.blue_ice.place`
- added `minecraft:block.blue_ice.step`
- added `minecraft:block.brittle_ice.break`
- added `minecraft:block.brittle_ice.crack`
- added `minecraft:block.brittle_ice.fall`
- added `minecraft:block.brittle_ice.hit`
- added `minecraft:block.brittle_ice.place`
- added `minecraft:block.brittle_ice.step`
- added `minecraft:block.chiseled_soulshale.break`
- added `minecraft:block.chiseled_soulshale.fall`
- added `minecraft:block.chiseled_soulshale.hit`
- added `minecraft:block.chiseled_soulshale.place`
- added `minecraft:block.chiseled_soulshale.step`
- added `minecraft:block.frosted_ice.break`
- added `minecraft:block.frosted_ice.fall`
- added `minecraft:block.frosted_ice.hit`
- added `minecraft:block.frosted_ice.place`
- added `minecraft:block.frosted_ice.step`
- added `minecraft:block.ice.ambient`
- added `minecraft:block.ice.break`
- added `minecraft:block.ice.fall`
- added `minecraft:block.ice.hit`
- added `minecraft:block.ice.place`
- added `minecraft:block.ice.step`
- added `minecraft:block.ice_crystal.ambient`
- added `minecraft:block.ice_crystal.break`
- added `minecraft:block.ice_crystal.fall`
- added `minecraft:block.ice_crystal.hit`
- added `minecraft:block.ice_crystal.place`
- added `minecraft:block.ice_crystal.step`
- added `minecraft:block.icicle.break`
- added `minecraft:block.icicle.fall`
- added `minecraft:block.icicle.hit`
- added `minecraft:block.icicle.land`
- added `minecraft:block.icicle.place`
- added `minecraft:block.icicle.step`
- added `minecraft:block.packed_ice.break`
- added `minecraft:block.packed_ice.fall`
- added `minecraft:block.packed_ice.hit`
- added `minecraft:block.packed_ice.place`
- added `minecraft:block.packed_ice.step`
- added `minecraft:entity.chicken_picky.step`
- added `minecraft:entity.drowned.converted_to_zombie`
- added `minecraft:entity.frostbite.ambient`
- added `minecraft:entity.frostbite.converted_to_zombie`
- added `minecraft:entity.frostbite.death`
- added `minecraft:entity.frostbite.hurt`
- added `minecraft:entity.frostbite.step`
- added `minecraft:entity.frostbite.throw`
- added `minecraft:entity.ice_ball.break`
- added `minecraft:entity.ice_ball.throw`
- added `minecraft:entity.parrot.imitate.frostbite`
- added `minecraft:entity.zombie.converted_to_frostbite`
- added `minecraft:entity.zombie_nautilus.riding`
- added `minecraft:event.mob_effect.freezing`
- added `minecraft:music_disc.flurry`
- removed `minecraft:intentionally_empty`

#### `minecraft:worldgen/density_function_type`

- added `minecraft:domain_warp`
- added `minecraft:upscale`
- removed `minecraft:interpolated`

#### `minecraft:worldgen/feature_type`

- added `minecraft:crevasse`
- added `minecraft:large_speleothem`
- removed `minecraft:large_dripstone`

### JSON keys per registry directory

#### `advancement`

- added `criteria.has_calcite` (17 files)
- added `criteria.has_calcite.conditions` (17 files)
- added `criteria.has_calcite.trigger` (17 files)
- added `criteria.has_packed_ice_bricks` (7 files)
- added `criteria.has_packed_ice_bricks.conditions` (7 files)
- added `criteria.has_packed_ice_bricks.trigger` (7 files)
- added `criteria.has_polished_calcite` (11 files)
- added `criteria.has_polished_calcite.conditions` (11 files)
- added `criteria.has_polished_calcite.trigger` (11 files)
- added `criteria.has_polished_calcite_bricks` (6 files)
- added `criteria.has_polished_calcite_bricks.conditions` (6 files)
- added `criteria.has_polished_calcite_bricks.trigger` (6 files)
- added `criteria.has_snow_block` (1 files)
- added `criteria.has_snow_block.conditions` (1 files)
- added `criteria.has_snow_block.trigger` (1 files)
- added `criteria.has_snow_bricks` (3 files)
- added `criteria.has_snow_bricks.conditions` (3 files)
- added `criteria.has_snow_bricks.trigger` (3 files)
- added `criteria.kill_frostbite_with_ice_ball` (1 files)
- added `criteria.kill_frostbite_with_ice_ball.conditions` (1 files)
- added `criteria.kill_frostbite_with_ice_ball.trigger` (1 files)
- added `criteria.minecraft:frostbite` (2 files)
- added `criteria.minecraft:frostbite.conditions` (2 files)
- added `criteria.minecraft:frostbite.trigger` (2 files)
- added `criteria.minecraft:ice_caves` (1 files)
- added `criteria.minecraft:ice_caves.conditions` (1 files)
- added `criteria.minecraft:ice_caves.trigger` (1 files)

#### `block_sound_set`

- added `break_sound` (138 files)
- added `break_sound.sound_id` (1 files)
- added `fall_sound` (136 files)
- added `hit_sound` (133 files)
- added `pitch` (1 files)
- added `place_sound` (137 files)
- added `step_sound` (136 files)
- added `volume` (1 files)

#### `block_transformer`

- added `consume_on_use` (1 files)

#### `dimension_type`

- added `attributes.minecraft:visual/has_sky_occluder` (2 files)

#### `dispense_behavior`

- added `offset` (5 files)
- added `power` (5 files)
- added `scale` (5 files)
- added `sound` (3 files)
- added `sound.pitch` (3 files)
- added `sound.pitch.max` (1 files)
- added `sound.pitch.max_exclusive` (1 files)
- added `sound.pitch.min` (1 files)
- added `sound.pitch.min_inclusive` (1 files)
- added `sound.pitch.plateau` (1 files)
- added `sound.pitch.type` (2 files)
- added `sound.sound` (3 files)
- added `sound.volume` (3 files)
- added `transformer` (1 files)
- added `type` (27 files)
- added `uncertainty` (5 files)

#### `sulfur_cube_archetype`

- added `location_based_effects` (1 files)
- added `location_based_effects[].effect` (1 files)
- added `location_based_effects[].effect.block_state` (1 files)
- added `location_based_effects[].effect.height` (1 files)
- added `location_based_effects[].effect.offset` (1 files)
- added `location_based_effects[].effect.predicate` (1 files)
- added `location_based_effects[].effect.radius` (1 files)
- added `location_based_effects[].effect.trigger_game_event` (1 files)
- added `location_based_effects[].effect.type` (1 files)
- added `location_based_effects[].requirements` (1 files)
- added `location_based_effects[].requirements.terms` (1 files)
- added `location_based_effects[].requirements.type` (1 files)

#### `tags/block_sound_set`

- added `values` (1 files)

#### `worldgen/density_function`

- added `input.x` (2 files)
- added `input.x.cell_size` (2 files)
- added `input.x.mode` (2 files)
- added `input.y` (2 files)
- added `input.y.cell_size` (2 files)
- added `input.y.mode` (2 files)
- added `input.z` (2 files)
- added `input.z.cell_size` (2 files)
- added `input.z.mode` (2 files)
- added `when_out_of_range.left.x` (1 files)
- added `when_out_of_range.left.y` (1 files)
- added `when_out_of_range.left.z` (1 files)
- added `x` (3 files)
- added `x.cell_size` (3 files)
- added `x.mode` (3 files)
- added `y` (3 files)
- added `y.cell_size` (3 files)
- added `y.mode` (3 files)
- added `z` (3 files)
- added `z.cell_size` (3 files)
- added `z.mode` (3 files)
- removed `cell_size_xz` (3 files)
- removed `cell_size_y` (3 files)
- removed `input.cell_size_xz` (2 files)
- removed `input.cell_size_y` (2 files)
- removed `when_out_of_range.left.cell_size_xz` (1 files)
- removed `when_out_of_range.left.cell_size_y` (1 files)

#### `worldgen/feature`

- added `acceptable_barrier` (1 files)
- added `acceptable_barrier.tag` (1 files)
- added `acceptable_barrier.type` (1 files)
- added `carvable_blocks` (1 files)
- added `carvable_blocks.tag` (1 files)
- added `carvable_blocks.type` (1 files)
- added `carve_depth` (1 files)
- added `carve_depth.max_inclusive` (1 files)
- added `carve_depth.min_inclusive` (1 files)
- added `carve_depth.type` (1 files)
- added `column_surface_search_range` (1 files)
- added `cursor_surface_search_range` (1 files)
- added `features[].feature.discard_chance_on_air_exposure` (13 files)
- added `features[].feature.size` (13 files)
- added `features[].feature.targets` (13 files)
- added `fill_block` (1 files)
- added `fill_block.id` (1 files)
- added `fill_block.properties` (1 files)
- added `fill_block.properties.level` (1 files)
- added `fill_depth` (1 files)
- added `fill_depth.max_inclusive` (1 files)
- added `fill_depth.min_inclusive` (1 files)
- added `fill_depth.type` (1 files)
- added `max_length` (1 files)
- added `max_width` (1 files)
- added `min_footprint` (1 files)
- added `placement_options` (1 files)
- added `placement_options.allow_water_placement` (1 files)
- added `placement_options.base_block_transformer` (1 files)
- added `placement_options.placement_mode` (1 files)
- added `state.properties.level` (6 files)
- added `state.properties.source` (6 files)
- added `surface_block` (1 files)
- added `surface_block.id` (1 files)
- added `surface_block.properties` (1 files)
- added `surface_block.properties.age` (1 files)
- added `tapering` (1 files)
- added `to_place.properties.facing` (1 files)
- added `to_place.properties.layers` (1 files)
- added `to_place.properties.waterlogged` (1 files)
- added `turn_factor` (1 files)
- added `twistiness` (1 files)
- removed `state.properties.falling` (6 files)

#### `worldgen/noise_settings`

- removed `default_block` (7 files)

#### `worldgen/placed_feature`

- added `placement[].target_condition.blocks` (1 files)

### Blocks

#### New

- `minecraft:brittle_ice`: 4 states
- `minecraft:calcite_pillar`: 3 states
- `minecraft:calcite_slab`: 6 states
- `minecraft:calcite_stairs`: 80 states
- `minecraft:calcite_wall`: 324 states
- `minecraft:chiseled_packed_ice`: 1 states
- `minecraft:chiseled_soulshale`: 1 states
- `minecraft:ice_crystal`: 12 states
- `minecraft:icicle`: 40 states
- `minecraft:packed_ice_brick_slab`: 6 states
- `minecraft:packed_ice_brick_stairs`: 80 states
- `minecraft:packed_ice_brick_wall`: 324 states
- `minecraft:packed_ice_bricks`: 1 states
- `minecraft:polished_calcite`: 1 states
- `minecraft:polished_calcite_brick_slab`: 6 states
- `minecraft:polished_calcite_brick_stairs`: 80 states
- `minecraft:polished_calcite_brick_wall`: 324 states
- `minecraft:polished_calcite_bricks`: 1 states
- `minecraft:polished_calcite_slab`: 6 states
- `minecraft:polished_calcite_stairs`: 80 states
- `minecraft:polished_calcite_wall`: 324 states
- `minecraft:snow_brick_slab`: 6 states
- `minecraft:snow_brick_stairs`: 80 states
- `minecraft:snow_brick_wall`: 324 states
- `minecraft:snow_bricks`: 1 states

#### Removed

None.

#### State count changed

- `minecraft:jukebox`: 2 to 4

### Items

#### New

- `minecraft:brittle_ice`
- `minecraft:calcite_pillar`
- `minecraft:calcite_slab`
- `minecraft:calcite_stairs`
- `minecraft:calcite_wall`
- `minecraft:chiseled_packed_ice`
- `minecraft:chiseled_soulshale`
- `minecraft:frostbite_spawn_egg`
- `minecraft:ice_ball`
- `minecraft:ice_crystal`
- `minecraft:icicle`
- `minecraft:music_disc_flurry`
- `minecraft:packed_ice_brick_slab`
- `minecraft:packed_ice_brick_stairs`
- `minecraft:packed_ice_brick_wall`
- `minecraft:packed_ice_bricks`
- `minecraft:polished_calcite`
- `minecraft:polished_calcite_brick_slab`
- `minecraft:polished_calcite_brick_stairs`
- `minecraft:polished_calcite_brick_wall`
- `minecraft:polished_calcite_bricks`
- `minecraft:polished_calcite_slab`
- `minecraft:polished_calcite_stairs`
- `minecraft:polished_calcite_wall`
- `minecraft:snow_brick_slab`
- `minecraft:snow_brick_stairs`
- `minecraft:snow_brick_wall`
- `minecraft:snow_bricks`

#### Removed

None.

### Entity types

#### New

- `minecraft:frostbite`
- `minecraft:ice_ball`

#### Removed

None.
