# Java 26.3 to 26.4 Release Candidate 1 data delta

Research note, 2026-12-05. Question: what changed between 26.4 Pre-Release 1, the preview this
server tracked, and 26.4 Release Candidate 1, which replaced it as the preview, and which of those
changes the loaders, the copied Java code and the Java protocol have to follow. The delta from
26.3 to 26.4 as a whole is in [the Pre-Release 1 note](java-26.4-pre-1-delta.md); every section of
it holds for Release Candidate 1 except where this note says otherwise.

## Which release this is

| Key              | 26.3        | 26.4 Pre-Release 1 | 26.4 Release Candidate 1 |
| ---------------- | ----------- | ------------------ | ------------------------ |
| Release id       | `26.3`      | `26.4-pre-1`       | `26.4-rc-1`              |
| Data pack format | 121.0       | 128.1              | 129.0                    |
| Data version     | 5023        | 5131               | 5134                     |
| JDK              | 25          | 25                 | 25                       |
| Server jar sha1  | `33680f5f…` | `7ade6b7b…`        | `5beed0a6…`              |

Every column comes from the `version.json` `datagen:java` writes beside each datapack. Release
Candidate 1 was `latest.snapshot` in Mojang's piston-meta version manifest on 2026-12-05, released
2026-12-03. Pre-Release 2 and 3 came out in between and were never pinned: the scheduled
`java-track` job first ran on 2026-12-04, when Release Candidate 1 was already out, and failed
before it opened a pull request (see [Bring-up](#bring-up)). The URL and sha1 come from the
version's piston-meta package; the sha256 (`3cff3849…`) and the size (64186483 bytes) were measured
on download.

## Pre-Release 1 to Release Candidate 1

`java:diff 26.4-pre-1 26.4-rc-1` reports no added, removed or renamed directory, registry,
registry entry, JSON key, block, item or entity type. The format major moved from 128 to 129
without a grammar change, so no loader needs a new gate: every format gate for 26.4 compares at
or above 128. A file-by-file comparison of the two datapacks finds these changes:

| What | Change | Effect here |
| ---- | ------ | ----------- |
| `pack.mcmeta`, `version.json` | format 128.1 to 129.0, data version 5131 to 5134 | none |
| `datapacks/{minecart_improvements,redstone_experiments,trade_rebalance}/pack.mcmeta` | `min_format` and `max_format` became 129 | loads as before |
| `sulfur_cube_archetype/cold.json` | `push_sound` is `entity.sulfur_cube.fast_sliding.push`, was `.hit` | read from the data |
| `tags/block/wall_side_shape_override.json` | new tag holding `honey_block` | see below |

The generator reports are identical apart from the version, and no structure template changed.

`WallBlock.updateShape` reads the outline shape, not the collision shape, of a block above in
`#minecraft:wall_side_shape_override`, so a wall under a honey block goes tall where 26.3 leaves
it short. The server's wall rule asks whether the block above is solid rather than testing its
shape, so it already answers tall under honey in both releases; the 26.3 answer is the one that
differs from Java, and is tracked in [#4166](https://github.com/JSPrismarine/JSPrismarine/issues/4166).

### Changed transcriptions

The tracker carries the preview's reviewed fingerprints to the version that replaces it, so
`java:sources --update` asked for a review only of what Release Candidate 1 changed since
Pre-Release 1, and of six members tagged on master after Pre-Release 1 was reviewed.

| Member | Change | Verdict |
| ------ | ------ | ------- |
| `SpeleothemBlock.isSpeleothemWithDirection`, and the seven members that inline it | also checks that the block is a `SpeleothemBlock` before reading its tip direction | restamped: the copy already asks whether the block has a thickness, so a tagged block without the state is skipped either way |
| `AbstractFurnaceBlockEntity.getRecipesToAwardAndPopExperience` | skips a recipe that is not a cooking recipe where Pre-Release 1 cast it | restamped: the copy already skips a recipe with no experience |
| `AbstractHurtingProjectile.tick` | kills a fireball, wither skull or wind charge more than 30 blocks above the world's top before it moves | restamped: the copy holds the flight's numbers and order, which did not change. The kill is new behavior in code the server does not copy, added to #4114 |
| `Blocks.SNOW` | `isViewBlocking` names a shared predicate where it held a lambda | restamped: the copy reads only the identifier |
| `BlockTags.DOORS` | `BlockTags.<clinit>` gained other tags | restamped: `DOORS` is unchanged |
| `BlockItem.place`, `Entity.playStepSound`, `LivingEntity.playBlockFallSound` | the block's sounds come from its `BlockSoundSet`, and a missing sound plays nothing | restamped: volume and pitch are unchanged |
| `FlowingFluid.getHeight` | `FluidState.is` in place of `Fluid.isSame` | restamped: 26.4 has no flowing fluid entries, so the two agree, as the Pre-Release 1 review found |
| `BoatItem.use` | reads the boat's entity type from the stack's entity data | restamped: every vanilla boat item names its own type there |
| `AbstractBoat.getDismountLocationForPassenger` | `new ArrayList` in place of `Lists.newArrayList` | restamped |
| `CombatTracker.recordDamage` | `FallLocation` is renamed `FellFromLocation` | restamped: the copy records the same fall location |
| `AbstractHorse.tick` | drops the `sprintCounter` count | restamped: the copy counts only the stand, which did not change |
| `Camel.tick` | plays the dash-ready sound as the camel's own sound, not the level's at its block | restamped: the copy counts the dash and its cooldown, which did not change |

The Java protocol members are in [Java protocol](#java-protocol).


## Java protocol

`dump:java-protocol --java 26.4-rc-1` writes the preview's directory under
`packages/protocol/src/java/versions/`, and `javaReleases.ts` exports it as
`JAVA_PREVIEW_RELEASE`. Release Candidate 1 is protocol 1073742176. Against 26.3 its packet table
adds and removes these packets, and its `java.transcriptions` rows name these codecs:

| Change | Handled |
| --- | --- |
| Login: clientbound `hello` and serverbound `key`, the RSA exchange, replaced by clientbound `key` and a new serverbound `key` | `Key (login)` is a new definition. `Encryption Response` keeps its id and gates its fields: the shared secret and token until 26.4, the client's X25519 key and a 32-byte HMAC from 26.4. `deriveJavaSessionKeys` in `java/javaIdentity.ts` copies `SessionKeyExchange`, `SessionKeys`, `PublicPeerInfo` and `StreamCryptoUtils`, and its test matches what the rc-1 jar's classes compute for fixed keys. Each direction has its own AES/CFB8 key and IV. |
| Login: `apply_options` and `options_applied` added | New definitions. The server sends `Apply Options` with encryption once Mojang's session server vouched for the player, and turns encryption on when the client answers. The session server is asked about a base32hex digest of both keys rather than 26.3's server hash. |
| Login: `login_compression` replaced by `setup_compression` | `Setup Compression` is a new definition. It only names the threshold: `Login Success` gains a flags byte, and both sides compress from the client's uncompressed `Login Acknowledged` on. |
| `ClientboundLoginFinishedPacket.STREAM_CODEC` | The flags byte, gated. Restamped. |
| `ClientIntentionPacket.STREAM_CODEC` | The address may hold 1024 characters rather than 255, a versioned field. The server reads a handshake before it knows the release, so it reads every address with the newest release's bound. Restamped. |
| `ClientboundTransferPacket.STREAM_CODEC` | A map of string properties, gated. The server sends none. Restamped. |
| `Consumable.STREAM_CODEC`, `Equippable.STREAM_CODEC` | Their sounds became optional. The component codecs write the presence flag from 26.4 and the default sound before it. Restamped. |
| `ServerboundChangeDifficultyPacket.STREAM_CODEC`, `ServerboundChangeGameModePacket.STREAM_CODEC`, `ServerboundCustomPayloadPacket.STREAM_CODEC` | Refactors that leave the wire as it was. Restamped. |
| Configuration: clientbound `commands` added; `ClientboundCommandsPacket.STREAM_CODEC` and `readNode` changed | 26.4 names an argument by its id in `minecraft:command_argument_type`, followed by that type's fields, and a suggestion provider by its id in the new `minecraft:command_suggestion_type`. Its argument types moved Brigadier's into the `minecraft` namespace, split the string parser into `word`, `quoted_string` and `greedy_string`, and gave positions an `auto_center` flag and loot and provider arguments a `minecraft:context_key_set` entry. The node codec writes both layouts, gated, and `javaCommandArgumentAt` turns the graph's 26.3 parsers into 26.4's. `minecraft:pattern`, which no vanilla command uses, is refused. `Commands (configuration)` is defined for the client package: vanilla sends the tree only in play, from `Commands.sendCommands`, and so does the server. Restamped. |
| `ClientboundExplodePacket.STREAM_CODEC` | The player's push left the packet, and the particle and the sound became optional; `playSound` went with the sound. Gated: 26.4 writes neither the push nor `playSound`, and leaves out a null particle or sound, which 26.3 writes as a small explosion's, unplayed. The server sends the sound as its own, so it sends none here. Restamped. |
| `ParticleTypes.STREAM_CODEC` | The registry gained `freezing` and lost `item_snowball`, which the preview's tables carry. `current_down` and `bubble_column_up` gained options, which the particle codec refuses on 26.4 as it does every other type with options; the server sends neither. Restamped. |
| `ClientboundAddTransientBlockPacket.write`, `ByteBufCodecs.TRUSTED_COMPOUND_TAG`, `ByteBufCodecs.OPTIONAL_COMPOUND_TAG`, `PlayerChunkSender.onChunkBatchReceivedByClient` | Refactors that leave the wire as it was: a named block state codec, new key codecs in the same class initializer, and `Math.clamp`. Restamped. |
| Play: `add_entity_motion` added | `Add Entity Velocity` is a new definition: an entity id and a low-precision impulse. 26.4's `ServerExplosion.hurtEntities` sends it to the player an explosion pushes, the push 26.3 sent in `Explosion`. The server pushes a player with `Set Entity Velocity` on both releases, explosions included, so it sends none. |
| `ClientboundHelloPacket.STREAM_CODEC`, `ClientboundLoginCompressionPacket.STREAM_CODEC` | Gone from 26.4, replaced by the new definitions above rather than moved, so their rows stay deferred until 26.3 retires. |

The static registries moved as well: 26.4 adds blocks, items, entity types, sounds, a mob effect,
a menu, a data component type and a command argument type, most of them in the middle of their
registries, and a biome. A connection on the preview is encoded with the preview's tables, which
the server's translations, chunk sections, entity data, recipe book, advancement icons and
statistics read too. A scoreboard criterion's statistics and the console's English come from the
release the server's content runs. The dump also writes `minecraft:command_suggestion_type`, new
in 26.4 and empty for 26.3, and `minecraft:context_key_set`, which the 26.4 command tree names
entries of.

`capture:java-configuration` logs in the 26.4 way, so the dump now finishes. The preview's
`ClientboundKeyPacket`, `ClientboundApplyOptionsPacket`, `ServerboundOptionsAppliedPacket` and
`ClientboundSetupCompressionPacket` have no `@javaSource` tag, nor do `ClientboundAddEntityMotionPacket`
and 26.4's argument and suggestion type classes: the tags resolve in the default release's jar,
which lacks them.

## Bring-up

The re-pin is what `java-track` would have made. Its first scheduled run, on 2026-12-04, decided
`repin: 26.4-pre-1 -> 26.4-rc-1` and stopped in `java:regenerate`: `generate:item-types` imports
the built mapping package, and the job's fresh checkout had no build. Running the job's steps
here found these problems, fixed in the same change:

- `java:regenerate` builds the mapping package before the item generator.
- `java:track --apply` dropped the retired preview's fingerprints and left its `moves` under the
  old id, so every member Pre-Release 1 had been read for was asked for again, and the 15 moved
  members failed to resolve. It now carries both to the new id, and `java:sources --update` reads
  a release's recorded moves as well as the ones `--moved` names.
- `dump:java-protocol` stopped at the configuration capture, which talked to Release Candidate
  1's server with 26.3's login packets: 26.4 has no `login_compression` packet. The capture now
  logs in the 26.4 way ([Java protocol](#java-protocol)), and `java:regenerate --java 26.4-rc-1`
  runs to the end and leaves the tree unchanged.
- `java:sources --update` exits non-zero whenever a member changed, which a new version always
  has, so the job stopped before it opened a pull request. It now goes on, since those members
  are the review the pull request asks for, and a generator that fails is listed in the pull
  request instead of ending the run.

## Verified but not implemented

- `crevasse` feature type: #3279. The 26.4 `large_speleothem` reuses the 26.3 `large_dripstone`
  transcription with its base block as a parameter, and has not been re-read against 26.4
  bytecode.
- `domain_warp` and the four non-linear `upscale` modes: #3280.
- `noise_biomes` chunk status: #3281.
- A 26.4 material rule that leaves a solid block unplaced leaves air in Java and stone here: #3282.
- The 2259 block palette, and so the preview pair's mapping and item type tables: #3283. Done
  2026-11-20.
- Worldgen, feature and item behavior vectors for the preview: #3284. The worldgen oracle does not
  compile against 26.4 (`RandomState.create`, the `NoiseChunk` constructor and
  `NoiseGeneratorSettings.defaultBlock` changed).
- `dispense_behavior` and `block_sound_set` element registries: #3286.

Status, 2026-11-24: `crevasse` (#3279), `noise_biomes` (#3281), the material rule that places
nothing (#3282) and the two element registries (#3286) are read. Reading the 26.4 bytecode for them
found one more change: `Mth.sin` and `Mth.cos` round the scaled angle to the nearest table entry
where 26.3 truncated, mirror a negative angle, and hold exactly 0, 1, 0 and -1 at the quarter
turns. Carvers and the features that call them use the 26.4 lookup from format 128 on
(`SINCE_ROUNDED_MTH_TRIG`).

The Java goldens dumper compiles against 26.4 after two fixes. It reads the `MinecraftServer` and
`ServerLevel` constructors with `javap`, and it reads a block's sound by reflection, because
26.4 replaced `SoundType` with the `block_sound_set` registry. A 26.4 golden's `soundType` is the
set's id, such as `minecraft:stone`, or `none` for water, lava and the bubble column.

## Transcriptions to re-read

Written by `pnpm run bringup:java --java 26.4-rc-1`, which fingerprints every member a
`@javaSource` tag names in the 26.3 and 26.4-rc-1 jars.

| Tagged members | Changed | Gone or moved | Unchanged |
| -------------- | ------- | ------------- | --------- |
| 1453 | 179 | 18 | 1256 |

Read each change against the code that tags it, fix the copy where Java changed, and
restamp with `java:sources --update --java 26.4-rc-1 --reviewed <spelling>`. The
`java.transcriptions` parity family reports the unread ones as deferred until 26.4-rc-1 is the
default.

### Changed

#### `AbstractArrow.tick`

Tagged at `packages/prismarine/src/entity/data/projectileFlight.ts:21`.

```diff
    invokevirtual net/minecraft/world/entity/projectile/arrow/AbstractArrow.setDeltaMovement (Lnet/minecraft/world/phys/Vec3;)V
    return
- inlined net/minecraft/world/entity/projectile/arrow/AbstractArrow.addBubbleParticles(Lnet/minecraft/world/phys/Vec3;)V
-   aload_0
-   invokevirtual net/minecraft/world/entity/projectile/arrow/AbstractArrow.getDeltaMovement ()Lnet/minecraft/world/phys/Vec3;
-   astore_2
-   iconst_0
-   istore_3
-   iload_3
-   iconst_4
-   if_icmpge L43
-   ldc float 0.25
-   fstore 4
-   aload_0
-   invokevirtual net/minecraft/world/entity/projectile/arrow/AbstractArrow.level ()Lnet/minecraft/world/level/Level;
-   getstatic net/minecraft/core/particles/ParticleTypes.BUBBLE Lnet/minecraft/core/particles/SimpleParticleType;
-   aload_1
-   getfield net/minecraft/world/phys/Vec3.x D
-   aload_2
-   getfield net/minecraft/world/phys/Vec3.x D
-   ldc2_w double 0.25
-   dmul
-   dsub
-   aload_1
-   getfield net/minecraft/world/phys/Vec3.y D
-   aload_2
-   getfield net/minecraft/world/phys/Vec3.y D
-   ldc2_w double 0.25
-   dmul
-   dsub
-   aload_1
-   getfield net/minecraft/world/phys/Vec3.z D
-   aload_2
-   getfield net/minecraft/world/phys/Vec3.z D
-   ldc2_w double 0.25
-   dmul
-   dsub
-   aload_2
-   getfield net/minecraft/world/phys/Vec3.x D
-   aload_2
-   getfield net/minecraft/world/phys/Vec3.y D
-   aload_2
-   getfield net/minecraft/world/phys/Vec3.z D
-   invokevirtual net/minecraft/world/level/Level.addParticle (Lnet/minecraft/core/particles/ParticleOptions;DDDDDD)V
-   iinc 3 1
-   goto L5
-   return
  inlined net/minecraft/world/entity/projectile/arrow/AbstractArrow.stepMoveAndHit(Lnet/minecraft/world/phys/BlockHitResult;)V
    aload_0
```

#### `AbstractBoat.getDismountLocationForPassenger`

Tagged at `packages/prismarine/src/entity/data/dismount.ts:77`.

```diff
    aload 8
    invokevirtual net/minecraft/world/level/Level.isWaterAt (Lnet/minecraft/core/BlockPos;)Z
-   ifne L118
-   invokestatic com/google/common/collect/Lists.newArrayList ()Ljava/util/ArrayList;
+   ifne L120
+   new java/util/ArrayList
+   dup
+   invokespecial java/util/ArrayList.<init> ()V
    astore 9
    aload_0
…
    dload 10
    invokestatic net/minecraft/world/entity/vehicle/DismountHelper.isBlockFloorValid (D)Z
-   ifeq L62
+   ifeq L64
    aload 9
    new net/minecraft/world/phys/Vec3
…
    dload 12
    invokestatic net/minecraft/world/entity/vehicle/DismountHelper.isBlockFloorValid (D)Z
-   ifeq L83
+   ifeq L85
    aload 9
    new net/minecraft/world/phys/Vec3
…
    aload 14
    invokeinterface java/util/Iterator.hasNext ()Z
-   ifeq L118
+   ifeq L120
    aload 14
    invokeinterface java/util/Iterator.next ()Ljava/lang/Object;
…
    aload 16
    invokeinterface java/util/Iterator.hasNext ()Z
-   ifeq L117
+   ifeq L119
    aload 16
    invokeinterface java/util/Iterator.next ()Ljava/lang/Object;
…
    aload 15
    invokestatic net/minecraft/world/entity/vehicle/DismountHelper.canDismountTo (Lnet/minecraft/world/level/CollisionGetter;Lnet/minecraft/world/phys/Vec3;Lnet/minecraft/world/entity/LivingEntity;Lnet/minecraft/world/entity/Pose;)Z
-   ifeq L116
+   ifeq L118
    aload_1
    aload 15
…
    aload 17
    areturn
-   goto L97
-   goto L87
+   goto L99
+   goto L89
    aload_0
    aload_1
```

#### `AbstractFurnaceBlockEntity.getRecipesToAwardAndPopExperience`

Tagged at `packages/prismarine/src/world/cooking.ts:166`.

```diff
  method net/minecraft/world/level/block/entity/AbstractFurnaceBlockEntity.getRecipesToAwardAndPopExperience(Lnet/minecraft/server/level/ServerLevel;Lnet/minecraft/world/phys/Vec3;)Ljava/util/List;
-   invokestatic com/google/common/collect/Lists.newArrayList ()Ljava/util/ArrayList;
+   new java/util/ArrayList
+   dup
+   invokespecial java/util/ArrayList.<init> ()V
    astore_3
    aload_0
…
    aload 4
    invokeinterface java/util/Iterator.hasNext ()Z
-   ifeq L27
+   ifeq L29
    aload 4
    invokeinterface java/util/Iterator.next ()Ljava/lang/Object;
…
    invokedynamic accept (Ljava/util/List;Lnet/minecraft/server/level/ServerLevel;Lnet/minecraft/world/phys/Vec3;Lit/unimi/dsi/fastutil/objects/Reference2IntMap$Entry;)Ljava/util/function/Consumer; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;)V, handle invokeStatic net/minecraft/world/level/block/entity/AbstractFurnaceBlockEntity.lambda#0(Ljava/util/List;Lnet/minecraft/server/level/ServerLevel;Lnet/minecraft/world/phys/Vec3;Lit/unimi/dsi/fastutil/objects/Reference2IntMap$Entry;Lnet/minecraft/world/item/crafting/RecipeHolder;)V, methodType (Lnet/minecraft/world/item/crafting/RecipeHolder;)V]
    invokevirtual java/util/Optional.ifPresent (Ljava/util/function/Consumer;)V
-   goto L7
+   goto L9
    aload_3
    areturn
…
    invokeinterface java/util/List.add (Ljava/lang/Object;)Z
    pop
+   aload 4
+   invokevirtual net/minecraft/world/item/crafting/RecipeHolder.value ()Lnet/minecraft/world/item/crafting/Recipe;
+   astore 6
+   aload 6
+   instanceof net/minecraft/world/item/crafting/AbstractCookingRecipe
+   ifeq L20
+   aload 6
+   checkcast net/minecraft/world/item/crafting/AbstractCookingRecipe
+   astore 5
    aload_1
    aload_2
    aload_3
    invokeinterface it/unimi/dsi/fastutil/objects/Reference2IntMap$Entry.getIntValue ()I
-   aload 4
-   invokevirtual net/minecraft/world/item/crafting/RecipeHolder.value ()Lnet/minecraft/world/item/crafting/Recipe;
-   checkcast net/minecraft/world/item/crafting/AbstractCookingRecipe
+   aload 5
    invokevirtual net/minecraft/world/item/crafting/AbstractCookingRecipe.experience ()F
    invokestatic net/minecraft/world/level/block/entity/AbstractFurnaceBlockEntity.createExperience (Lnet/minecraft/server/level/ServerLevel;Lnet/minecraft/world/phys/Vec3;IF)V
```

#### `AbstractHorse.handleEating`

Tagged at `packages/prismarine/src/entity/javaBabyFood.ts:24`.

```diff
    invokevirtual net/minecraft/world/entity/animal/equine/AbstractHorse.setInLove (Lnet/minecraft/world/entity/player/Player;)V
    aload_0
-   invokevirtual net/minecraft/world/entity/animal/equine/AbstractHorse.getHealth ()F
-   aload_0
-   invokevirtual net/minecraft/world/entity/animal/equine/AbstractHorse.getMaxHealth ()F
-   fcmpg
-   ifge L148
+   invokevirtual net/minecraft/world/entity/animal/equine/AbstractHorse.canHealNaturally ()Z
+   ifeq L145
    fload 4
    fconst_0
    fcmpl
-   ifle L148
+   ifle L145
    aload_0
    fload 4
-   invokevirtual net/minecraft/world/entity/animal/equine/AbstractHorse.heal (F)V
+   invokevirtual net/minecraft/world/entity/animal/equine/AbstractHorse.healNaturally (F)V
    iconst_1
    istore_3
    aload_0
    invokevirtual net/minecraft/world/entity/animal/equine/AbstractHorse.isBaby ()Z
-   ifeq L182
+   ifeq L179
    iload 5
-   ifle L182
+   ifle L179
    aload_0
    invokevirtual net/minecraft/world/entity/animal/equine/AbstractHorse.isAgeLocked ()Z
-   ifne L182
+   ifne L179
    aload_0
    invokevirtual net/minecraft/world/entity/animal/equine/AbstractHorse.level ()Lnet/minecraft/world/level/Level;
…
    invokevirtual net/minecraft/world/entity/animal/equine/AbstractHorse.level ()Lnet/minecraft/world/level/Level;
    invokevirtual net/minecraft/world/level/Level.isClientSide ()Z
-   ifne L182
+   ifne L179
    aload_0
    iload 5
…
    istore_3
    iload 6
-   ifle L204
+   ifle L201
    iload_3
-   ifne L189
+   ifne L186
    aload_0
    invokevirtual net/minecraft/world/entity/animal/equine/AbstractHorse.isTamed ()Z
-   ifne L204
+   ifne L201
    aload_0
    invokevirtual net/minecraft/world/entity/animal/equine/AbstractHorse.getTemper ()I
    aload_0
    invokevirtual net/minecraft/world/entity/animal/equine/AbstractHorse.getMaxTemper ()I
-   if_icmpge L204
+   if_icmpge L201
    aload_0
    invokevirtual net/minecraft/world/entity/animal/equine/AbstractHorse.level ()Lnet/minecraft/world/level/Level;
```

12 more lines. `java:sources --list 'AbstractHorse.handleEating'` prints the listing under each `--java`.

#### `AbstractHurtingProjectile.tick`

Tagged at `packages/prismarine/src/entity/data/projectileFlight.ts:46`.

```diff
    invokevirtual net/minecraft/world/entity/projectile/hurtingprojectile/AbstractHurtingProjectile.level ()Lnet/minecraft/world/level/Level;
    invokevirtual net/minecraft/world/level/Level.isClientSide ()Z
-   ifne L23
+   ifne L27
    aload_1
    ifnull L14
…
    return
    aload_0
+   invokevirtual net/minecraft/world/entity/projectile/hurtingprojectile/AbstractHurtingProjectile.killIfTooHigh ()Z
+   ifeq L27
+   return
    aload_0
+   aload_0
    invokedynamic test (Lnet/minecraft/world/entity/projectile/hurtingprojectile/AbstractHurtingProjectile;)Ljava/util/function/Predicate; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;)Z, handle invokeVirtual net/minecraft/world/entity/projectile/hurtingprojectile/AbstractHurtingProjectile.canHitEntity(Lnet/minecraft/world/entity/Entity;)Z, methodType (Lnet/minecraft/world/entity/Entity;)Z]
    aload_0
…
    invokevirtual net/minecraft/world/phys/HitResult.getType ()Lnet/minecraft/world/phys/HitResult$Type;
    getstatic net/minecraft/world/phys/HitResult$Type.MISS Lnet/minecraft/world/phys/HitResult$Type;
-   if_acmpeq L38
+   if_acmpeq L42
    aload_2
    invokevirtual net/minecraft/world/phys/HitResult.getLocation ()Lnet/minecraft/world/phys/Vec3;
    astore_3
-   goto L44
+   goto L48
    aload_0
    invokevirtual net/minecraft/world/entity/projectile/hurtingprojectile/AbstractHurtingProjectile.position ()Lnet/minecraft/world/phys/Vec3;
…
    aload_0
    invokevirtual net/minecraft/world/entity/projectile/hurtingprojectile/AbstractHurtingProjectile.shouldBurn ()Z
-   ifeq L60
+   ifeq L64
    aload_0
    fconst_1
…
    invokevirtual net/minecraft/world/phys/HitResult.getType ()Lnet/minecraft/world/phys/HitResult$Type;
    getstatic net/minecraft/world/phys/HitResult$Type.MISS Lnet/minecraft/world/phys/HitResult$Type;
-   if_acmpeq L71
+   if_acmpeq L75
    aload_0
    invokevirtual net/minecraft/world/entity/projectile/hurtingprojectile/AbstractHurtingProjectile.isAlive ()Z
-   ifeq L71
+   ifeq L75
    aload_0
    aload_2
…
    aload_0
    invokevirtual net/minecraft/world/entity/projectile/hurtingprojectile/AbstractHurtingProjectile.isInWater ()Z
-   ifeq L53
-   iconst_0
-   istore 4
-   iload 4
-   iconst_4
-   if_icmpge L49
-   ldc float 0.25
-   fstore 5
+   ifeq L16
    aload_0
-   invokevirtual net/minecraft/world/entity/projectile/hurtingprojectile/AbstractHurtingProjectile.level ()Lnet/minecraft/world/level/Level;
```

59 more lines. `java:sources --list 'AbstractHurtingProjectile.tick'` prints the listing under each `--java`.

#### `AmethystBlock.onProjectileHit`

Tagged at `packages/block-behaviors/src/families/ground.ts:459`.

```diff
  method net/minecraft/world/level/block/AmethystBlock.onProjectileHit(Lnet/minecraft/world/level/Level;Lnet/minecraft/world/level/block/state/BlockState;Lnet/minecraft/world/phys/BlockHitResult;Lnet/minecraft/world/entity/projectile/Projectile;)V
    aload_1
-   invokevirtual net/minecraft/world/level/Level.isClientSide ()Z
-   ifne L20
+   aload_2
    aload_3
-   invokevirtual net/minecraft/world/phys/BlockHitResult.getBlockPos ()Lnet/minecraft/core/BlockPos;
-   astore 5
-   aload_1
-   aconst_null
-   aload 5
-   getstatic net/minecraft/sounds/SoundEvents.AMETHYST_BLOCK_CHIME Lnet/minecraft/sounds/SoundEvent;
-   getstatic net/minecraft/sounds/SoundSource.BLOCKS Lnet/minecraft/sounds/SoundSource;
-   fconst_1
-   ldc float 0.5
-   aload_1
-   invokevirtual net/minecraft/world/level/Level.getRandom ()Lnet/minecraft/util/RandomSource;
-   invokeinterface net/minecraft/util/RandomSource.nextFloat ()F
-   ldc float 1.2000000476837158
-   fmul
-   fadd
-   invokevirtual net/minecraft/world/level/Level.playSound (Lnet/minecraft/world/entity/Entity;Lnet/minecraft/core/BlockPos;Lnet/minecraft/sounds/SoundEvent;Lnet/minecraft/sounds/SoundSource;FF)V
+   invokestatic net/minecraft/world/level/block/AmethystSoundUtils.onProjectileHit (Lnet/minecraft/world/level/Level;Lnet/minecraft/world/level/block/state/BlockState;Lnet/minecraft/world/phys/BlockHitResult;)V
    return
```

#### `BaseCoralPlantTypeBlock.getStateForPlacement`

Tagged at `packages/block-behaviors/src/rules/javaPlacement.ts:804`.

```diff
  method net/minecraft/world/level/block/BaseCoralPlantTypeBlock.getStateForPlacement(Lnet/minecraft/world/item/context/BlockPlaceContext;)Lnet/minecraft/world/level/block/state/BlockState;
    aload_1
-   invokevirtual net/minecraft/world/item/context/BlockPlaceContext.getLevel ()Lnet/minecraft/world/level/Level;
-   aload_1
-   invokevirtual net/minecraft/world/item/context/BlockPlaceContext.getClickedPos ()Lnet/minecraft/core/BlockPos;
-   invokevirtual net/minecraft/world/level/Level.getFluidState (Lnet/minecraft/core/BlockPos;)Lnet/minecraft/world/level/material/FluidState;
+   invokevirtual net/minecraft/world/item/context/BlockPlaceContext.getClickedFluidState ()Lnet/minecraft/world/level/material/FluidState;
    astore_2
    aload_0
…
    getstatic net/minecraft/tags/FluidTags.WATER Lnet/minecraft/tags/TagKey;
    invokevirtual net/minecraft/world/level/material/FluidState.is (Lnet/minecraft/tags/TagKey;)Z
-   ifeq L18
+   ifeq L15
    aload_2
    invokevirtual net/minecraft/world/level/material/FluidState.isFull ()Z
-   ifeq L18
+   ifeq L15
    iconst_1
-   goto L19
+   goto L16
    iconst_0
    invokestatic java/lang/Boolean.valueOf (Z)Ljava/lang/Boolean;
```

#### `BaseRailBlock.getStateForPlacement`

Tagged at `packages/block-behaviors/src/rules/javaPlacement.ts:197`.

```diff
  method net/minecraft/world/level/block/BaseRailBlock.getStateForPlacement(Lnet/minecraft/world/item/context/BlockPlaceContext;)Lnet/minecraft/world/level/block/state/BlockState;
    aload_1
-   invokevirtual net/minecraft/world/item/context/BlockPlaceContext.getLevel ()Lnet/minecraft/world/level/Level;
-   aload_1
-   invokevirtual net/minecraft/world/item/context/BlockPlaceContext.getClickedPos ()Lnet/minecraft/core/BlockPos;
-   invokevirtual net/minecraft/world/level/Level.getFluidState (Lnet/minecraft/core/BlockPos;)Lnet/minecraft/world/level/material/FluidState;
+   invokevirtual net/minecraft/world/item/context/BlockPlaceContext.getClickedFluidState ()Lnet/minecraft/world/level/material/FluidState;
    astore_2
    aload_2
    getstatic net/minecraft/world/level/material/Fluids.WATER Lnet/minecraft/world/level/material/FlowingFluid;
-   invokevirtual net/minecraft/world/level/material/FluidState.is (Ljava/lang/Object;)Z
+   invokevirtual net/minecraft/world/level/material/FluidState.isSourceOfType (Lnet/minecraft/world/level/material/Fluid;)Z
    istore_3
    aload_0
…
    aload 5
    getstatic net/minecraft/core/Direction.EAST Lnet/minecraft/core/Direction;
-   if_acmpeq L22
+   if_acmpeq L19
    aload 5
    getstatic net/minecraft/core/Direction.WEST Lnet/minecraft/core/Direction;
-   if_acmpne L24
+   if_acmpne L21
    iconst_1
-   goto L25
+   goto L22
    iconst_0
    istore 6
…
    invokevirtual net/minecraft/world/level/block/BaseRailBlock.getShapeProperty ()Lnet/minecraft/world/level/block/state/properties/Property;
    iload 6
-   ifeq L33
+   ifeq L30
    getstatic net/minecraft/world/level/block/state/properties/RailShape.EAST_WEST Lnet/minecraft/world/level/block/state/properties/RailShape;
-   goto L34
+   goto L31
    getstatic net/minecraft/world/level/block/state/properties/RailShape.NORTH_SOUTH Lnet/minecraft/world/level/block/state/properties/RailShape;
    invokevirtual net/minecraft/world/level/block/state/BlockState.setValue (Lnet/minecraft/world/level/block/state/properties/Property;Ljava/lang/Comparable;)Ljava/lang/Object;
```

#### `BigDripleafBlock.getStateForPlacement`

Tagged at `packages/block-behaviors/src/rules/javaPlacement.ts:662`.

```diff
    astore_2
    aload_1
-   invokevirtual net/minecraft/world/item/context/BlockPlaceContext.getLevel ()Lnet/minecraft/world/level/Level;
-   aload_1
-   invokevirtual net/minecraft/world/item/context/BlockPlaceContext.getClickedPos ()Lnet/minecraft/core/BlockPos;
-   invokevirtual net/minecraft/world/level/Level.getFluidState (Lnet/minecraft/core/BlockPos;)Lnet/minecraft/world/level/material/FluidState;
+   invokevirtual net/minecraft/world/item/context/BlockPlaceContext.getClickedFluidState ()Lnet/minecraft/world/level/material/FluidState;
    astore_3
    aload_2
    getstatic net/minecraft/world/level/block/Blocks.BIG_DRIPLEAF Lnet/minecraft/world/level/block/Block;
    invokevirtual net/minecraft/world/level/block/state/BlockState.is (Ljava/lang/Object;)Z
-   ifne L21
+   ifne L18
    aload_2
    getstatic net/minecraft/world/level/block/Blocks.BIG_DRIPLEAF_STEM Lnet/minecraft/world/level/block/Block;
    invokevirtual net/minecraft/world/level/block/state/BlockState.is (Ljava/lang/Object;)Z
-   ifeq L23
+   ifeq L20
    iconst_1
-   goto L24
+   goto L21
    iconst_0
    istore 4
…
    getstatic net/minecraft/world/level/block/BigDripleafBlock.FACING Lnet/minecraft/world/level/block/state/properties/EnumProperty;
    iload 4
-   ifeq L42
+   ifeq L39
    aload_2
    getstatic net/minecraft/world/level/block/BigDripleafBlock.FACING Lnet/minecraft/world/level/block/state/properties/EnumProperty;
    invokevirtual net/minecraft/world/level/block/state/BlockState.getValue (Lnet/minecraft/world/level/block/state/properties/Property;)Ljava/lang/Comparable;
    checkcast net/minecraft/core/Direction
-   goto L45
+   goto L42
    aload_1
    invokevirtual net/minecraft/world/item/context/BlockPlaceContext.getHorizontalDirection ()Lnet/minecraft/core/Direction;
```

#### `Biome.shouldFreeze(Lnet/minecraft/world/level/LevelReader;Lnet/minecraft/core/BlockPos;Z)Z`

Tagged at `packages/prismarine/src/world/precipitation.ts:148`.

```diff
    aload 5
    getstatic net/minecraft/world/level/material/Fluids.WATER Lnet/minecraft/world/level/material/FlowingFluid;
-   invokevirtual net/minecraft/world/level/material/FluidState.is (Ljava/lang/Object;)Z
+   invokevirtual net/minecraft/world/level/material/FluidState.isSourceOfType (Lnet/minecraft/world/level/material/Fluid;)Z
    ifeq L67
    aload 4
```

#### `BiomeSource.findBiomeHorizontal(IIIIILjava/util/function/Predicate;Lnet/minecraft/util/RandomSource;ZLnet/minecraft/world/level/levelgen/RandomState;)Lcom/mojang/datafixers/util/Pair;`

Tagged at `packages/prismarine/src/world/generators/datadriven/javaStructurePlacement.ts:336`.

```diff
    aload_0
    aload 9
-   invokevirtual net/minecraft/world/level/biome/BiomeSource.createCachingResolver (Lnet/minecraft/world/level/levelgen/RandomState;)Lnet/minecraft/world/level/biome/BiomeResolver;
+   invokevirtual net/minecraft/world/level/biome/BiomeSource.createCachingResolver (Lnet/minecraft/world/level/levelgen/RandomState;)Lnet/minecraft/world/level/biome/NoiseBiomeResolver;
    astore 14
    aconst_null
…
    iload 13
    iload 23
-   invokeinterface net/minecraft/world/level/biome/BiomeResolver.getNoiseBiome (III)Lnet/minecraft/core/Holder;
+   invokeinterface net/minecraft/world/level/biome/NoiseBiomeResolver.getNoiseBiome (III)Lnet/minecraft/core/Holder;
    astore 24
    aload 6
```

#### `BiomeTags.WATER_ON_MAP_OUTLINES`

Tagged at `packages/prismarine/src/world/World.ts:240`.

```diff
    invokestatic net/minecraft/tags/BiomeTags.create (Ljava/lang/String;)Lnet/minecraft/tags/TagKey;
    putstatic net/minecraft/tags/BiomeTags.IS_SAVANNA Lnet/minecraft/tags/TagKey;
+   ldc string "is_cave"
+   invokestatic net/minecraft/tags/BiomeTags.create (Ljava/lang/String;)Lnet/minecraft/tags/TagKey;
+   putstatic net/minecraft/tags/BiomeTags.IS_CAVE Lnet/minecraft/tags/TagKey;
    ldc string "is_overworld"
    invokestatic net/minecraft/tags/BiomeTags.create (Ljava/lang/String;)Lnet/minecraft/tags/TagKey;
…
    invokestatic net/minecraft/tags/BiomeTags.create (Ljava/lang/String;)Lnet/minecraft/tags/TagKey;
    putstatic net/minecraft/tags/BiomeTags.PRODUCES_CORALS_FROM_BONEMEAL Lnet/minecraft/tags/TagKey;
+   ldc string "generated_in_below_zero_retrogen"
+   invokestatic net/minecraft/tags/BiomeTags.create (Ljava/lang/String;)Lnet/minecraft/tags/TagKey;
+   putstatic net/minecraft/tags/BiomeTags.GENERATED_IN_BELOW_ZERO_RETROGEN Lnet/minecraft/tags/TagKey;
    ldc string "without_zombie_sieges"
    invokestatic net/minecraft/tags/BiomeTags.create (Ljava/lang/String;)Lnet/minecraft/tags/TagKey;
…
    invokestatic net/minecraft/tags/BiomeTags.create (Ljava/lang/String;)Lnet/minecraft/tags/TagKey;
    putstatic net/minecraft/tags/BiomeTags.SPAWNS_CORAL_VARIANT_ZOMBIE_NAUTILUS Lnet/minecraft/tags/TagKey;
+   ldc string "spawns_cold_variants_underground"
+   invokestatic net/minecraft/tags/BiomeTags.create (Ljava/lang/String;)Lnet/minecraft/tags/TagKey;
+   putstatic net/minecraft/tags/BiomeTags.SPAWNS_COLD_VARIANTS_UNDERGROUND Lnet/minecraft/tags/TagKey;
    return
  inlined net/minecraft/tags/BiomeTags.create(Ljava/lang/String;)Lnet/minecraft/tags/TagKey;
```

#### `BlockItem.place`

Tagged at `packages/prismarine/src/editions/java/javaSounds.ts:82`.

```diff
    invokevirtual net/minecraft/advancements/triggers/ItemUsedOnLocationTrigger.trigger (Lnet/minecraft/server/level/ServerPlayer;Lnet/minecraft/core/BlockPos;Lnet/minecraft/world/item/ItemInstance;)V
    aload 8
-   invokevirtual net/minecraft/world/level/block/state/BlockState.getSoundType ()Lnet/minecraft/world/level/block/SoundType;
+   aload 5
+   invokevirtual net/minecraft/world/level/block/state/BlockState.getSounds (Lnet/minecraft/world/level/LevelReader;)Lnet/minecraft/world/level/block/sounds/BlockSoundSet;
    astore 9
+   aload_0
+   aload 9
+   invokevirtual net/minecraft/world/item/BlockItem.getPlaceSound (Lnet/minecraft/world/level/block/sounds/BlockSoundSet;)Lnet/minecraft/core/Holder;
+   astore 10
+   aload 10
+   ifnull L119
    aload 5
    aload 6
    aload 4
-   aload_0
-   aload 8
-   invokevirtual net/minecraft/world/item/BlockItem.getPlaceSound (Lnet/minecraft/world/level/block/state/BlockState;)Lnet/minecraft/sounds/SoundEvent;
+   aload 10
    getstatic net/minecraft/sounds/SoundSource.BLOCKS Lnet/minecraft/sounds/SoundSource;
    aload 9
-   invokevirtual net/minecraft/world/level/block/SoundType.getVolume ()F
+   invokevirtual net/minecraft/world/level/block/sounds/BlockSoundSet.volume ()F
    fconst_1
    fadd
…
    fdiv
    aload 9
-   invokevirtual net/minecraft/world/level/block/SoundType.getPitch ()F
+   invokevirtual net/minecraft/world/level/block/sounds/BlockSoundSet.pitch ()F
    ldc float 0.800000011920929
    fmul
-   invokevirtual net/minecraft/world/level/Level.playSound (Lnet/minecraft/world/entity/Entity;Lnet/minecraft/core/BlockPos;Lnet/minecraft/sounds/SoundEvent;Lnet/minecraft/sounds/SoundSource;FF)V
+   invokevirtual net/minecraft/world/level/Level.playSound (Lnet/minecraft/world/entity/Entity;Lnet/minecraft/core/BlockPos;Lnet/minecraft/core/Holder;Lnet/minecraft/sounds/SoundSource;FF)V
    aload 5
    getstatic net/minecraft/world/level/gameevent/GameEvent.BLOCK_PLACE Lnet/minecraft/core/Holder$Reference;
```

#### `BlockPos.rotate`

Tagged at `packages/prismarine/src/world/generators/datadriven/javaStructureEndCity.ts:63`, `packages/prismarine/src/world/generators/datadriven/javaStructureMansion.ts:1165`.

```diff
  method net/minecraft/core/BlockPos.rotate(Lnet/minecraft/world/level/block/Rotation;)Lnet/minecraft/core/BlockPos;
-   getstatic net/minecraft/core/BlockPos$8.$SwitchMap$net$minecraft$world$level$block$Rotation [I
+   getstatic net/minecraft/core/BlockPos$9.$SwitchMap$net$minecraft$world$level$block$Rotation [I
    aload_1
    invokevirtual net/minecraft/world/level/block/Rotation.ordinal ()I
```

#### `BlockPos.spiralAround`

Tagged at `packages/block-behaviors/src/geometry.ts:101`.

```diff
    areturn
  inlined net/minecraft/core/BlockPos.lambda#0(Lnet/minecraft/core/Direction;Lnet/minecraft/core/Direction;Lnet/minecraft/core/BlockPos;I)Ljava/util/Iterator;
-   new net/minecraft/core/BlockPos$6
+   new net/minecraft/core/BlockPos$7
    dup
    aload_0
…
    aload_2
    iload_3
-   invokespecial net/minecraft/core/BlockPos$6.<init> (Lnet/minecraft/core/Direction;Lnet/minecraft/core/Direction;Lnet/minecraft/core/BlockPos;I)V
+   invokespecial net/minecraft/core/BlockPos$7.<init> (Lnet/minecraft/core/Direction;Lnet/minecraft/core/Direction;Lnet/minecraft/core/BlockPos;I)V
    areturn
```

#### `Blocks.SNOW`

Tagged at `packages/prismarine/src/entity/data/EntityRuntime.ts:10512`.

```diff
    invokedynamic test ()Lnet/minecraft/world/level/block/state/BlockBehaviour$StateArgumentPredicate; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Lnet/minecraft/world/level/block/state/BlockState;Lnet/minecraft/world/level/BlockGetter;Lnet/minecraft/core/BlockPos;Ljava/lang/Object;)Z, handle invokeStatic net/minecraft/world/level/block/Blocks.lambda#2(Lnet/minecraft/world/level/block/state/BlockState;Lnet/minecraft/world/level/BlockGetter;Lnet/minecraft/core/BlockPos;Lnet/minecraft/world/phys/AABB;)Z, methodType (Lnet/minecraft/world/level/block/state/BlockState;Lnet/minecraft/world/level/BlockGetter;Lnet/minecraft/core/BlockPos;Lnet/minecraft/world/phys/AABB;)Z]
    putstatic net/minecraft/world/level/block/Blocks.NEAR_PLANE_INTERSECTS_OUTLINE Lnet/minecraft/world/level/block/state/BlockBehaviour$StateArgumentPredicate;
+   invokedynamic test ()Lnet/minecraft/world/level/block/state/BlockBehaviour$StateArgumentPredicate; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Lnet/minecraft/world/level/block/state/BlockState;Lnet/minecraft/world/level/BlockGetter;Lnet/minecraft/core/BlockPos;Ljava/lang/Object;)Z, handle invokeStatic net/minecraft/world/level/block/Blocks.lambda#3(Lnet/minecraft/world/level/block/state/BlockState;Lnet/minecraft/world/level/BlockGetter;Lnet/minecraft/core/BlockPos;Lnet/minecraft/world/phys/AABB;)Z, methodType (Lnet/minecraft/world/level/block/state/BlockState;Lnet/minecraft/world/level/BlockGetter;Lnet/minecraft/core/BlockPos;Lnet/minecraft/world/phys/AABB;)Z]
+   putstatic net/minecraft/world/level/block/Blocks.NEAR_PLANE_INTERSECTS_BOUNDS Lnet/minecraft/world/level/block/state/BlockBehaviour$StateArgumentPredicate;
    getstatic net/minecraft/references/BlockItemIds.AIR Lnet/minecraft/references/BlockItemId;
    invokedynamic apply ()Ljava/util/function/Function; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;)Ljava/lang/Object;, handle newInvokeSpecial net/minecraft/world/level/block/AirBlock.<init>(Lnet/minecraft/world/level/block/state/BlockBehaviour$Properties;)V, methodType (Lnet/minecraft/world/level/block/state/BlockBehaviour$Properties;)Lnet/minecraft/world/level/block/Block;]
…
    ldc float 0.6000000238418579
    invokevirtual net/minecraft/world/level/block/state/BlockBehaviour$Properties.strength (F)Lnet/minecraft/world/level/block/state/BlockBehaviour$Properties;
-   getstatic net/minecraft/world/level/block/SoundType.GRASS Lnet/minecraft/world/level/block/SoundType;
-   invokevirtual net/minecraft/world/level/block/state/BlockBehaviour$Properties.sound (Lnet/minecraft/world/level/block/SoundType;)Lnet/minecraft/world/level/block/state/BlockBehaviour$Properties;
+   getstatic net/minecraft/world/level/block/sounds/BlockSoundSets.GRASS Lnet/minecraft/resources/ResourceKey;
+   invokevirtual net/minecraft/world/level/block/state/BlockBehaviour$Properties.sound (Lnet/minecraft/resources/ResourceKey;)Lnet/minecraft/world/level/block/state/BlockBehaviour$Properties;
    invokestatic net/minecraft/world/level/block/Blocks.register (Lnet/minecraft/references/BlockItemId;Ljava/util/function/Function;Lnet/minecraft/world/level/block/state/BlockBehaviour$Properties;)Lnet/minecraft/world/level/block/Block;
    putstatic net/minecraft/world/level/block/Blocks.GRASS_BLOCK Lnet/minecraft/world/level/block/Block;
…
    ldc float 0.5
    invokevirtual net/minecraft/world/level/block/state/BlockBehaviour$Properties.strength (F)Lnet/minecraft/world/level/block/state/BlockBehaviour$Properties;
-   getstatic net/minecraft/world/level/block/SoundType.GRAVEL Lnet/minecraft/world/level/block/SoundType;
-   invokevirtual net/minecraft/world/level/block/state/BlockBehaviour$Properties.sound (Lnet/minecraft/world/level/block/SoundType;)Lnet/minecraft/world/level/block/state/BlockBehaviour$Properties;
+   getstatic net/minecraft/world/level/block/sounds/BlockSoundSets.GRAVEL Lnet/minecraft/resources/ResourceKey;
+   invokevirtual net/minecraft/world/level/block/state/BlockBehaviour$Properties.sound (Lnet/minecraft/resources/ResourceKey;)Lnet/minecraft/world/level/block/state/BlockBehaviour$Properties;
    invokestatic net/minecraft/world/level/block/Blocks.register (Lnet/minecraft/references/BlockItemId;Lnet/minecraft/world/level/block/state/BlockBehaviour$Properties;)Lnet/minecraft/world/level/block/Block;
    putstatic net/minecraft/world/level/block/Blocks.DIRT Lnet/minecraft/world/level/block/Block;
…
    ldc float 0.5
    invokevirtual net/minecraft/world/level/block/state/BlockBehaviour$Properties.strength (F)Lnet/minecraft/world/level/block/state/BlockBehaviour$Properties;
-   getstatic net/minecraft/world/level/block/SoundType.GRAVEL Lnet/minecraft/world/level/block/SoundType;
-   invokevirtual net/minecraft/world/level/block/state/BlockBehaviour$Properties.sound (Lnet/minecraft/world/level/block/SoundType;)Lnet/minecraft/world/level/block/state/BlockBehaviour$Properties;
+   getstatic net/minecraft/world/level/block/sounds/BlockSoundSets.GRAVEL Lnet/minecraft/resources/ResourceKey;
+   invokevirtual net/minecraft/world/level/block/state/BlockBehaviour$Properties.sound (Lnet/minecraft/resources/ResourceKey;)Lnet/minecraft/world/level/block/state/BlockBehaviour$Properties;
    invokestatic net/minecraft/world/level/block/Blocks.register (Lnet/minecraft/references/BlockItemId;Lnet/minecraft/world/level/block/state/BlockBehaviour$Properties;)Lnet/minecraft/world/level/block/Block;
    putstatic net/minecraft/world/level/block/Blocks.COARSE_DIRT Lnet/minecraft/world/level/block/Block;
…
    ldc float 0.5
    invokevirtual net/minecraft/world/level/block/state/BlockBehaviour$Properties.strength (F)Lnet/minecraft/world/level/block/state/BlockBehaviour$Properties;
-   getstatic net/minecraft/world/level/block/SoundType.GRAVEL Lnet/minecraft/world/level/block/SoundType;
-   invokevirtual net/minecraft/world/level/block/state/BlockBehaviour$Properties.sound (Lnet/minecraft/world/level/block/SoundType;)Lnet/minecraft/world/level/block/state/BlockBehaviour$Properties;
+   getstatic net/minecraft/world/level/block/sounds/BlockSoundSets.GRAVEL Lnet/minecraft/resources/ResourceKey;
+   invokevirtual net/minecraft/world/level/block/state/BlockBehaviour$Properties.sound (Lnet/minecraft/resources/ResourceKey;)Lnet/minecraft/world/level/block/state/BlockBehaviour$Properties;
    invokestatic net/minecraft/world/level/block/Blocks.register (Lnet/minecraft/references/BlockItemId;Ljava/util/function/Function;Lnet/minecraft/world/level/block/state/BlockBehaviour$Properties;)Lnet/minecraft/world/level/block/Block;
    putstatic net/minecraft/world/level/block/Blocks.PODZOL Lnet/minecraft/world/level/block/Block;
…
    ldc float 3
    invokevirtual net/minecraft/world/level/block/state/BlockBehaviour$Properties.strength (FF)Lnet/minecraft/world/level/block/state/BlockBehaviour$Properties;
-   getstatic net/minecraft/world/level/block/SoundType.WOOD Lnet/minecraft/world/level/block/SoundType;
-   invokevirtual net/minecraft/world/level/block/state/BlockBehaviour$Properties.sound (Lnet/minecraft/world/level/block/SoundType;)Lnet/minecraft/world/level/block/state/BlockBehaviour$Properties;
+   getstatic net/minecraft/world/level/block/sounds/BlockSoundSets.WOOD Lnet/minecraft/resources/ResourceKey;
+   invokevirtual net/minecraft/world/level/block/state/BlockBehaviour$Properties.sound (Lnet/minecraft/resources/ResourceKey;)Lnet/minecraft/world/level/block/state/BlockBehaviour$Properties;
    invokevirtual net/minecraft/world/level/block/state/BlockBehaviour$Properties.ignitedByLava ()Lnet/minecraft/world/level/block/state/BlockBehaviour$Properties;
    invokestatic net/minecraft/world/level/block/Blocks.register (Lnet/minecraft/references/BlockItemId;Lnet/minecraft/world/level/block/state/BlockBehaviour$Properties;)Lnet/minecraft/world/level/block/Block;
…
    ldc float 3
    invokevirtual net/minecraft/world/level/block/state/BlockBehaviour$Properties.strength (FF)Lnet/minecraft/world/level/block/state/BlockBehaviour$Properties;
-   getstatic net/minecraft/world/level/block/SoundType.WOOD Lnet/minecraft/world/level/block/SoundType;
-   invokevirtual net/minecraft/world/level/block/state/BlockBehaviour$Properties.sound (Lnet/minecraft/world/level/block/SoundType;)Lnet/minecraft/world/level/block/state/BlockBehaviour$Properties;
+   getstatic net/minecraft/world/level/block/sounds/BlockSoundSets.WOOD Lnet/minecraft/resources/ResourceKey;
+   invokevirtual net/minecraft/world/level/block/state/BlockBehaviour$Properties.sound (Lnet/minecraft/resources/ResourceKey;)Lnet/minecraft/world/level/block/state/BlockBehaviour$Properties;
    invokevirtual net/minecraft/world/level/block/state/BlockBehaviour$Properties.ignitedByLava ()Lnet/minecraft/world/level/block/state/BlockBehaviour$Properties;
    invokestatic net/minecraft/world/level/block/Blocks.register (Lnet/minecraft/references/BlockItemId;Lnet/minecraft/world/level/block/state/BlockBehaviour$Properties;)Lnet/minecraft/world/level/block/Block;
```

8449 more lines. `java:sources --list 'Blocks.SNOW'` prints the listing under each `--java`.

#### `BlockTags.DOORS`

Tagged at `packages/prismarine/src/entity/data/poi.ts:85`.

```diff
    invokevirtual net/minecraft/tags/BlockItemTagId.block ()Lnet/minecraft/tags/TagKey;
    putstatic net/minecraft/tags/BlockTags.COPPER_CHESTS Lnet/minecraft/tags/TagKey;
+   getstatic net/minecraft/tags/BlockItemTags.JUKEBOX_CONTAINERS Lnet/minecraft/tags/BlockItemTagId;
+   invokevirtual net/minecraft/tags/BlockItemTagId.block ()Lnet/minecraft/tags/TagKey;
+   putstatic net/minecraft/tags/BlockTags.JUKEBOX_CONTAINERS Lnet/minecraft/tags/TagKey;
    getstatic net/minecraft/tags/BlockItemTags.LIGHTNING_RODS Lnet/minecraft/tags/BlockItemTagId;
    invokevirtual net/minecraft/tags/BlockItemTagId.block ()Lnet/minecraft/tags/TagKey;
…
    invokestatic net/minecraft/tags/BlockTags.create (Ljava/lang/String;)Lnet/minecraft/tags/TagKey;
    putstatic net/minecraft/tags/BlockTags.ICE Lnet/minecraft/tags/TagKey;
+   ldc string "face_occluding_ice_blocks"
+   invokestatic net/minecraft/tags/BlockTags.create (Ljava/lang/String;)Lnet/minecraft/tags/TagKey;
+   putstatic net/minecraft/tags/BlockTags.FACE_OCCLUDING_ICE_BLOCKS Lnet/minecraft/tags/TagKey;
    ldc string "valid_spawn"
    invokestatic net/minecraft/tags/BlockTags.create (Ljava/lang/String;)Lnet/minecraft/tags/TagKey;
…
    invokestatic net/minecraft/tags/BlockTags.create (Ljava/lang/String;)Lnet/minecraft/tags/TagKey;
    putstatic net/minecraft/tags/BlockTags.WALL_POST_OVERRIDE Lnet/minecraft/tags/TagKey;
+   ldc string "wall_side_shape_override"
+   invokestatic net/minecraft/tags/BlockTags.create (Ljava/lang/String;)Lnet/minecraft/tags/TagKey;
+   putstatic net/minecraft/tags/BlockTags.WALL_SIDE_SHAPE_OVERRIDE Lnet/minecraft/tags/TagKey;
    ldc string "climbable"
    invokestatic net/minecraft/tags/BlockTags.create (Ljava/lang/String;)Lnet/minecraft/tags/TagKey;
…
    invokestatic net/minecraft/tags/BlockTags.create (Ljava/lang/String;)Lnet/minecraft/tags/TagKey;
    putstatic net/minecraft/tags/BlockTags.DEEPSLATE_ORE_REPLACEABLES Lnet/minecraft/tags/TagKey;
+   ldc string "ice_cave_ore_replaceables"
+   invokestatic net/minecraft/tags/BlockTags.create (Ljava/lang/String;)Lnet/minecraft/tags/TagKey;
+   putstatic net/minecraft/tags/BlockTags.ICE_CAVE_ORE_REPLACEABLES Lnet/minecraft/tags/TagKey;
+   ldc string "ice_crevasse_replaceables"
+   invokestatic net/minecraft/tags/BlockTags.create (Ljava/lang/String;)Lnet/minecraft/tags/TagKey;
+   putstatic net/minecraft/tags/BlockTags.ICE_CREVASSE_REPLACEABLES Lnet/minecraft/tags/TagKey;
    ldc string "base_stone_nether"
    invokestatic net/minecraft/tags/BlockTags.create (Ljava/lang/String;)Lnet/minecraft/tags/TagKey;
…
    invokestatic net/minecraft/tags/BlockTags.create (Ljava/lang/String;)Lnet/minecraft/tags/TagKey;
    putstatic net/minecraft/tags/BlockTags.ICE_SPIKE_REPLACEABLE Lnet/minecraft/tags/TagKey;
+   ldc string "large_icicle_replaceable"
+   invokestatic net/minecraft/tags/BlockTags.create (Ljava/lang/String;)Lnet/minecraft/tags/TagKey;
+   putstatic net/minecraft/tags/BlockTags.LARGE_ICICLE_REPLACEABLE Lnet/minecraft/tags/TagKey;
    ldc string "forest_rock_can_place_on"
    invokestatic net/minecraft/tags/BlockTags.create (Ljava/lang/String;)Lnet/minecraft/tags/TagKey;
…
    invokestatic net/minecraft/tags/BlockTags.create (Ljava/lang/String;)Lnet/minecraft/tags/TagKey;
    putstatic net/minecraft/tags/BlockTags.TRIGGERS_AMBIENT_DRIED_GHAST_BLOCK_SOUNDS Lnet/minecraft/tags/TagKey;
+   ldc string "triggers_ambient_ice_block_sounds"
+   invokestatic net/minecraft/tags/BlockTags.create (Ljava/lang/String;)Lnet/minecraft/tags/TagKey;
+   putstatic net/minecraft/tags/BlockTags.TRIGGERS_AMBIENT_ICE_BLOCK_SOUNDS Lnet/minecraft/tags/TagKey;
+   ldc string "triggers_ambient_ice_crystal_sounds"
+   invokestatic net/minecraft/tags/BlockTags.create (Ljava/lang/String;)Lnet/minecraft/tags/TagKey;
+   putstatic net/minecraft/tags/BlockTags.TRIGGERS_AMBIENT_ICE_CRYSTAL_SOUNDS Lnet/minecraft/tags/TagKey;
    ldc string "required_for_poplar_leaf_ambience"
    invokestatic net/minecraft/tags/BlockTags.create (Ljava/lang/String;)Lnet/minecraft/tags/TagKey;
…
    invokestatic net/minecraft/tags/BlockTags.create (Ljava/lang/String;)Lnet/minecraft/tags/TagKey;
    putstatic net/minecraft/tags/BlockTags.ICE_MELTS_WHEN_DESTROYED_ABOVE Lnet/minecraft/tags/TagKey;
+   ldc string "melts_icicle_above"
+   invokestatic net/minecraft/tags/BlockTags.create (Ljava/lang/String;)Lnet/minecraft/tags/TagKey;
+   putstatic net/minecraft/tags/BlockTags.MELTS_ICICLE_ABOVE Lnet/minecraft/tags/TagKey;
    ldc string "causes_suffocation"
```

36 more lines. `java:sources --list 'BlockTags.DOORS'` prints the listing under each `--java`.

#### `BoatItem.use`

Tagged at `packages/item-behaviors/src/behaviors/placement.ts:179`.

```diff
    areturn
  inlined net/minecraft/world/item/BoatItem.getBoat(Lnet/minecraft/world/level/Level;Lnet/minecraft/world/phys/HitResult;Lnet/minecraft/world/item/ItemStack;Lnet/minecraft/world/entity/player/Player;)Lnet/minecraft/world/entity/vehicle/boat/AbstractBoat;
-   aload_0
-   getfield net/minecraft/world/item/BoatItem.entityType Lnet/minecraft/world/entity/EntityType;
+   aload_3
+   invokestatic net/minecraft/world/item/component/TypedEntityData.getType (Lnet/minecraft/world/item/ItemStack;)Lnet/minecraft/world/entity/EntityType;
+   astore 5
+   aload 5
+   ifnonnull L7
+   aconst_null
+   areturn
+   aload 5
    aload_1
    getstatic net/minecraft/world/entity/EntitySpawnReason.SPAWN_ITEM_USE Lnet/minecraft/world/entity/EntitySpawnReason;
    invokevirtual net/minecraft/world/entity/EntityType.create (Lnet/minecraft/world/level/Level;Lnet/minecraft/world/entity/EntitySpawnReason;)Lnet/minecraft/world/entity/Entity;
+   astore 7
+   aload 7
+   instanceof net/minecraft/world/entity/vehicle/boat/AbstractBoat
+   ifeq L43
+   aload 7
    checkcast net/minecraft/world/entity/vehicle/boat/AbstractBoat
-   astore 5
-   aload 5
-   ifnull L32
+   astore 6
    aload_2
    invokevirtual net/minecraft/world/phys/HitResult.getLocation ()Lnet/minecraft/world/phys/Vec3;
-   astore 6
-   aload 5
+   astore 7
    aload 6
+   aload 7
    getfield net/minecraft/world/phys/Vec3.x D
-   aload 6
+   aload 7
    getfield net/minecraft/world/phys/Vec3.y D
-   aload 6
+   aload 7
    getfield net/minecraft/world/phys/Vec3.z D
    invokevirtual net/minecraft/world/entity/vehicle/boat/AbstractBoat.setInitialPos (DDD)V
    aload_1
    instanceof net/minecraft/server/level/ServerLevel
-   ifeq L32
+   ifeq L41
    aload_1
    checkcast net/minecraft/server/level/ServerLevel
-   astore 7
-   aload 7
+   astore 8
+   aload 8
    aload_3
    aload 4
    invokestatic net/minecraft/world/entity/EntityType.createDefaultStackConfig (Lnet/minecraft/world/level/Level;Lnet/minecraft/world/item/ItemStack;Lnet/minecraft/world/entity/LivingEntity;)Lnet/minecraft/world/entity/PostSpawnProcessor;
-   aload 5
+   aload 6
    invokeinterface net/minecraft/world/entity/PostSpawnProcessor.apply (Lnet/minecraft/world/entity/Entity;)V
-   aload 5
+   aload 6
    areturn
+   aconst_null
```

1 more lines. `java:sources --list 'BoatItem.use'` prints the listing under each `--java`.

#### `BodyRotationControl.clientTick`

Tagged at `packages/entity-goals/src/goals/dragonPhases.ts:438`.

```diff
    fconst_0
    fconst_1
-   invokestatic net/minecraft/util/Mth.clamp (FFF)F
+   invokestatic java/lang/Math.clamp (FFF)F
    fstore_2
    aload_0
```

#### `BubbleColumnBlock.getFluidState`

Tagged at `packages/prismarine/src/entity/data/EntityRuntime.ts:10389`.

```diff
  method net/minecraft/world/level/block/BubbleColumnBlock.getFluidState(Lnet/minecraft/world/level/block/state/BlockState;)Lnet/minecraft/world/level/material/FluidState;
    getstatic net/minecraft/world/level/material/Fluids.WATER Lnet/minecraft/world/level/material/FlowingFluid;
-   iconst_0
-   invokevirtual net/minecraft/world/level/material/FlowingFluid.getSource (Z)Lnet/minecraft/world/level/material/FluidState;
+   invokevirtual net/minecraft/world/level/material/FlowingFluid.getSource ()Lnet/minecraft/world/level/material/FluidState;
    areturn
```

#### `BubbleColumnBlock.updateColumn(Lnet/minecraft/world/level/block/Block;Lnet/minecraft/world/level/LevelAccessor;Lnet/minecraft/core/BlockPos;Lnet/minecraft/world/level/block/state/BlockState;Lnet/minecraft/world/level/block/state/BlockState;)V`

Tagged at `packages/block-behaviors/src/families/world.ts:54`.

```diff
    ireturn
    aload_1
-   invokevirtual net/minecraft/world/level/block/state/BlockState.getFluidState ()Lnet/minecraft/world/level/material/FluidState;
-   astore_2
-   aload_2
-   getstatic net/minecraft/tags/FluidTags.BUBBLE_COLUMN_CAN_OCCUPY Lnet/minecraft/tags/TagKey;
-   invokevirtual net/minecraft/world/level/material/FluidState.is (Lnet/minecraft/tags/TagKey;)Z
-   ifeq L26
-   aload_1
    invokevirtual net/minecraft/world/level/block/state/BlockState.getBlock ()Lnet/minecraft/world/level/block/Block;
    instanceof net/minecraft/world/level/block/LiquidBlock
-   ifeq L26
-   aload_2
-   invokevirtual net/minecraft/world/level/material/FluidState.isSource ()Z
-   ifeq L26
-   aload_2
-   invokevirtual net/minecraft/world/level/material/FluidState.getAmount ()I
-   bipush 8
-   if_icmplt L26
+   ifeq L15
+   aload_1
+   invokestatic net/minecraft/world/level/block/LiquidBlock.shouldBubbleColumnOccupy (Lnet/minecraft/world/level/block/state/BlockState;)Z
+   ifeq L15
    iconst_1
-   goto L27
+   goto L16
    iconst_0
    ireturn
```

#### `BundleItem.overrideOtherStackedOnMe`

Tagged at `packages/prismarine/src/inventory/bundleClicks.ts:82`.

```diff
    aload_0
    getstatic net/minecraft/sounds/SoundEvents.BUNDLE_INSERT_FAIL Lnet/minecraft/sounds/SoundEvent;
-   fconst_1
-   fconst_1
-   invokevirtual net/minecraft/world/entity/Entity.playSound (Lnet/minecraft/sounds/SoundEvent;FF)V
+   invokevirtual net/minecraft/world/entity/Entity.playSound (Lnet/minecraft/sounds/SoundEvent;)V
    return
  inlined net/minecraft/world/item/BundleItem.broadcastChangesOnContainerMenu(Lnet/minecraft/world/entity/player/Player;)V
```

#### `BundleItem.overrideStackedOnOther`

Tagged at `packages/prismarine/src/inventory/bundleClicks.ts:40`.

```diff
    aload_0
    getstatic net/minecraft/sounds/SoundEvents.BUNDLE_INSERT_FAIL Lnet/minecraft/sounds/SoundEvent;
-   fconst_1
-   fconst_1
-   invokevirtual net/minecraft/world/entity/Entity.playSound (Lnet/minecraft/sounds/SoundEvent;FF)V
+   invokevirtual net/minecraft/world/entity/Entity.playSound (Lnet/minecraft/sounds/SoundEvent;)V
    return
  inlined net/minecraft/world/item/BundleItem.broadcastChangesOnContainerMenu(Lnet/minecraft/world/entity/player/Player;)V
```

#### `BundleItem.playInsertFailSound`

Tagged at `packages/prismarine/src/inventory/bundleClicks.ts:17`.

```diff
    aload_0
    getstatic net/minecraft/sounds/SoundEvents.BUNDLE_INSERT_FAIL Lnet/minecraft/sounds/SoundEvent;
-   fconst_1
-   fconst_1
-   invokevirtual net/minecraft/world/entity/Entity.playSound (Lnet/minecraft/sounds/SoundEvent;FF)V
+   invokevirtual net/minecraft/world/entity/Entity.playSound (Lnet/minecraft/sounds/SoundEvent;)V
    return
```

#### `ByteBufCodecs.holderSet`

Tagged at `packages/protocol/src/java/packet/itemBehavior.ts:24`.

```diff
  method net/minecraft/network/codec/ByteBufCodecs.holderSet(Lnet/minecraft/resources/ResourceKey;)Lnet/minecraft/network/codec/StreamCodec;
-   new net/minecraft/network/codec/ByteBufCodecs$34
+   new net/minecraft/network/codec/ByteBufCodecs$36
    dup
    aload_0
-   invokespecial net/minecraft/network/codec/ByteBufCodecs$34.<init> (Lnet/minecraft/resources/ResourceKey;)V
+   invokespecial net/minecraft/network/codec/ByteBufCodecs$36.<init> (Lnet/minecraft/resources/ResourceKey;)V
    areturn
```

#### `CeilingHangingSignBlock.getStateForPlacement`

Tagged at `packages/block-behaviors/src/rules/javaPlacement.ts:415`.

```diff
    aload_3
    getstatic net/minecraft/world/level/material/Fluids.WATER Lnet/minecraft/world/level/material/FlowingFluid;
-   invokevirtual net/minecraft/world/level/material/FluidState.is (Ljava/lang/Object;)Z
+   invokevirtual net/minecraft/world/level/material/FluidState.isSourceOfType (Lnet/minecraft/world/level/material/Fluid;)Z
    invokestatic java/lang/Boolean.valueOf (Z)Ljava/lang/Boolean;
    invokevirtual net/minecraft/world/level/block/state/BlockState.setValue (Lnet/minecraft/world/level/block/state/properties/Property;Ljava/lang/Comparable;)Ljava/lang/Object;
```

#### `CelebrateVillagersSurvivedRaid.tick`

Tagged at `packages/prismarine/src/entity/data/EntityRuntime.ts:7905`.

```diff
    sipush 200
    invokeinterface net/minecraft/util/RandomSource.nextInt (I)I
-   ifne L50
+   ifne L49
    aload_1
    aload_2
…
    invokevirtual net/minecraft/world/entity/npc/villager/Villager.blockPosition ()Lnet/minecraft/core/BlockPos;
    invokestatic net/minecraft/world/entity/ai/behavior/MoveToSkySeeingSpot.hasNoBlocksAbove (Lnet/minecraft/server/level/ServerLevel;Lnet/minecraft/world/entity/LivingEntity;Lnet/minecraft/core/BlockPos;)Z
-   ifeq L50
+   ifeq L49
    invokestatic net/minecraft/world/item/DyeColor.values ()[Lnet/minecraft/world/item/DyeColor;
    aload 5
…
    invokeinterface net/minecraft/util/RandomSource.nextInt (I)I
    istore 7
-   aload_0
    aload 6
    iload 7
-   invokevirtual net/minecraft/world/entity/ai/behavior/CelebrateVillagersSurvivedRaid.getFirework (Lnet/minecraft/world/item/DyeColor;I)Lnet/minecraft/world/item/ItemStack;
+   invokestatic net/minecraft/world/entity/ai/behavior/CelebrateVillagersSurvivedRaid.getFirework (Lnet/minecraft/world/item/DyeColor;I)Lnet/minecraft/world/item/ItemStack;
    astore 8
    new net/minecraft/world/entity/projectile/FireworkRocketEntity
…
    getstatic net/minecraft/world/item/Items.FIREWORK_ROCKET Lnet/minecraft/world/item/Item;
    invokespecial net/minecraft/world/item/ItemStack.<init> (Lnet/minecraft/world/level/ItemLike;)V
-   astore_3
-   aload_3
+   astore_2
+   aload_2
    getstatic net/minecraft/core/component/DataComponents.FIREWORKS Lnet/minecraft/core/component/DataComponentType;
    new net/minecraft/world/item/component/Fireworks
    dup
-   iload_2
+   iload_1
    i2b
    new net/minecraft/world/item/component/FireworkExplosion
    dup
    getstatic net/minecraft/world/item/component/FireworkExplosion$Shape.BURST Lnet/minecraft/world/item/component/FireworkExplosion$Shape;
-   aload_1
-   invokevirtual net/minecraft/world/item/DyeColor.getFireworkColor ()I
+   aload_0
+   invokestatic net/minecraft/world/item/component/FireworkExplosion.defaultFireworkTint (Lnet/minecraft/world/item/DyeColor;)I
    invokestatic it/unimi/dsi/fastutil/ints/IntList.of (I)Lit/unimi/dsi/fastutil/ints/IntList;
    invokestatic it/unimi/dsi/fastutil/ints/IntList.of ()Lit/unimi/dsi/fastutil/ints/IntList;
…
    invokevirtual net/minecraft/world/item/ItemStack.set (Lnet/minecraft/core/component/DataComponentType;Ljava/lang/Object;)Ljava/lang/Object;
    pop
-   aload_3
+   aload_2
    areturn
```

#### `ChestBlock.getStateForPlacement`

Tagged at `packages/block-behaviors/src/families/containers.ts:175`.

```diff
    astore_3
    aload_1
-   invokevirtual net/minecraft/world/item/context/BlockPlaceContext.getLevel ()Lnet/minecraft/world/level/Level;
-   aload_1
-   invokevirtual net/minecraft/world/item/context/BlockPlaceContext.getClickedPos ()Lnet/minecraft/core/BlockPos;
-   invokevirtual net/minecraft/world/level/Level.getFluidState (Lnet/minecraft/core/BlockPos;)Lnet/minecraft/world/level/material/FluidState;
+   invokevirtual net/minecraft/world/item/context/BlockPlaceContext.getClickedFluidState ()Lnet/minecraft/world/level/material/FluidState;
    astore 4
    aload_1
…
    invokevirtual net/minecraft/core/Direction.getAxis ()Lnet/minecraft/core/Direction$Axis;
    invokevirtual net/minecraft/core/Direction$Axis.isHorizontal ()Z
-   ifeq L51
+   ifeq L48
    iload 5
-   ifeq L51
+   ifeq L48
    aload_0
    aload_1
…
    astore 7
    aload 7
-   ifnull L51
+   ifnull L48
    aload 7
    invokevirtual net/minecraft/core/Direction.getAxis ()Lnet/minecraft/core/Direction$Axis;
    aload 6
    invokevirtual net/minecraft/core/Direction.getAxis ()Lnet/minecraft/core/Direction$Axis;
-   if_acmpeq L51
+   if_acmpeq L48
    aload 7
    astore_3
…
    aload 6
    invokevirtual net/minecraft/core/Direction.getOpposite ()Lnet/minecraft/core/Direction;
-   if_acmpne L49
+   if_acmpne L46
    getstatic net/minecraft/world/level/block/state/properties/ChestType.RIGHT Lnet/minecraft/world/level/block/state/properties/ChestType;
-   goto L50
+   goto L47
    getstatic net/minecraft/world/level/block/state/properties/ChestType.LEFT Lnet/minecraft/world/level/block/state/properties/ChestType;
    astore_2
    aload_2
    getstatic net/minecraft/world/level/block/state/properties/ChestType.SINGLE Lnet/minecraft/world/level/block/state/properties/ChestType;
-   if_acmpne L64
+   if_acmpne L61
    iload 5
-   ifne L64
+   ifne L61
    aload_0
    aload_1
…
    aload 4
    getstatic net/minecraft/world/level/material/Fluids.WATER Lnet/minecraft/world/level/material/FlowingFluid;
-   invokevirtual net/minecraft/world/level/material/FluidState.is (Ljava/lang/Object;)Z
+   invokevirtual net/minecraft/world/level/material/FluidState.isSourceOfType (Lnet/minecraft/world/level/material/Fluid;)Z
    invokestatic java/lang/Boolean.valueOf (Z)Ljava/lang/Boolean;
    invokevirtual net/minecraft/world/level/block/state/BlockState.setValue (Lnet/minecraft/world/level/block/state/properties/Property;Ljava/lang/Comparable;)Ljava/lang/Object;
```

#### `ChunkGenerator.findNearestMapStructure`

Tagged at `packages/prismarine/src/world/generators/datadriven/javaStructureStarts.ts:428`.

```diff
    aload 6
    invokeinterface java/util/Iterator.hasNext ()Z
-   ifeq L68
+   ifeq L65
    aload 6
    invokeinterface java/util/Iterator.next ()Ljava/lang/Object;
…
    astore 10
    aload 10
-   ifnull L67
-   aload 10
-   invokevirtual net/minecraft/world/level/levelgen/structure/StructureStart.isValid ()Z
-   ifeq L67
+   ifnull L64
    iload_3
-   ifeq L60
+   ifeq L57
    aload_2
    aload 10
    invokestatic net/minecraft/world/level/chunk/ChunkGenerator.tryAddReference (Lnet/minecraft/world/level/StructureManager;Lnet/minecraft/world/level/levelgen/structure/StructureStart;)Z
-   ifeq L67
+   ifeq L64
    aload 4
    aload 10
```

#### `ChunkGenerator.getFirstOccupiedHeight`

Tagged at `packages/prismarine/src/world/generators/datadriven/javaStructureWorld.ts:288`.

```diff
    aload 4
    aload 5
-   invokevirtual net/minecraft/world/level/chunk/ChunkGenerator.getBaseHeight (IILnet/minecraft/world/level/levelgen/Heightmap$Types;Lnet/minecraft/world/level/LevelHeightAccessor;Lnet/minecraft/world/level/levelgen/RandomState;)I
+   invokevirtual net/minecraft/world/level/chunk/ChunkGenerator.getFirstFreeHeight (IILnet/minecraft/world/level/levelgen/Heightmap$Types;Lnet/minecraft/world/level/LevelHeightAccessor;Lnet/minecraft/world/level/levelgen/RandomState;)I
    iconst_1
    isub
```

#### `ChunkGenerator.getNearestGeneratedStructure(Ljava/util/Set;Lnet/minecraft/world/level/LevelReader;Lnet/minecraft/world/level/StructureManager;IIIZJLnet/minecraft/world/level/levelgen/structure/placement/RandomSpreadStructurePlacement;)Lcom/mojang/datafixers/util/Pair;`

Tagged at `packages/prismarine/src/world/generators/datadriven/javaStructureStarts.ts:496`.

```diff
    aload 6
    invokeinterface java/util/Iterator.hasNext ()Z
-   ifeq L68
+   ifeq L65
    aload 6
    invokeinterface java/util/Iterator.next ()Ljava/lang/Object;
…
    astore 10
    aload 10
-   ifnull L67
-   aload 10
-   invokevirtual net/minecraft/world/level/levelgen/structure/StructureStart.isValid ()Z
-   ifeq L67
+   ifnull L64
    iload_3
-   ifeq L60
+   ifeq L57
    aload_2
    aload 10
    invokestatic net/minecraft/world/level/chunk/ChunkGenerator.tryAddReference (Lnet/minecraft/world/level/StructureManager;Lnet/minecraft/world/level/levelgen/structure/StructureStart;)Z
-   ifeq L67
+   ifeq L64
    aload 4
    aload 10
```

#### `ChunkMap.getPlayerViewDistance`

Tagged at `packages/prismarine/src/editions/java/javaClientInformation.ts:20`.

```diff
    aload_1
    invokevirtual net/minecraft/server/level/ServerPlayer.requestedViewDistance ()I
+   i2l
    iconst_2
    aload_0
    getfield net/minecraft/server/level/ChunkMap.serverViewDistance I
-   invokestatic net/minecraft/util/Mth.clamp (III)I
+   invokestatic java/lang/Math.clamp (JII)I
    ireturn
```

#### `ClientboundBlockUpdatePacket.STREAM_CODEC`

Tagged at `packages/protocol/src/java/packet/play.ts:683`.

```diff
    getstatic net/minecraft/core/BlockPos.STREAM_CODEC Lnet/minecraft/network/codec/StreamCodec;
    invokedynamic apply ()Ljava/util/function/Function; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;)Ljava/lang/Object;, handle invokeVirtual net/minecraft/network/protocol/game/ClientboundBlockUpdatePacket.getPos()Lnet/minecraft/core/BlockPos;, methodType (Lnet/minecraft/network/protocol/game/ClientboundBlockUpdatePacket;)Lnet/minecraft/core/BlockPos;]
-   getstatic net/minecraft/world/level/block/Block.BLOCK_STATE_REGISTRY Lnet/minecraft/core/IdMapper;
-   invokestatic net/minecraft/network/codec/ByteBufCodecs.idMapper (Lnet/minecraft/core/IdMap;)Lnet/minecraft/network/codec/StreamCodec;
+   getstatic net/minecraft/world/level/block/Block.BLOCK_STATE_REGISTRY_STREAM_CODEC Lnet/minecraft/network/codec/StreamCodec;
    invokedynamic apply ()Ljava/util/function/Function; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;)Ljava/lang/Object;, handle invokeVirtual net/minecraft/network/protocol/game/ClientboundBlockUpdatePacket.getBlockState()Lnet/minecraft/world/level/block/state/BlockState;, methodType (Lnet/minecraft/network/protocol/game/ClientboundBlockUpdatePacket;)Lnet/minecraft/world/level/block/state/BlockState;]
    invokedynamic apply ()Ljava/util/function/BiFunction; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;Ljava/lang/Object;)Ljava/lang/Object;, handle newInvokeSpecial net/minecraft/network/protocol/game/ClientboundBlockUpdatePacket.<init>(Lnet/minecraft/core/BlockPos;Lnet/minecraft/world/level/block/state/BlockState;)V, methodType (Lnet/minecraft/core/BlockPos;Lnet/minecraft/world/level/block/state/BlockState;)Lnet/minecraft/network/protocol/game/ClientboundBlockUpdatePacket;]
```

#### `ClientboundChangeDifficultyPacket.STREAM_CODEC`

Tagged at `packages/protocol/src/java/packet/play.ts:2103`.

```diff
  field net/minecraft/network/protocol/game/ClientboundChangeDifficultyPacket.STREAM_CODEC Lnet/minecraft/network/codec/StreamCodec;
  inlined net/minecraft/network/protocol/game/ClientboundChangeDifficultyPacket.<clinit>()V
-   getstatic net/minecraft/world/Difficulty.STREAM_CODEC Lnet/minecraft/network/codec/StreamCodec;
+   getstatic net/minecraft/world/Difficulty.STREAM_CODEC Lnet/minecraft/network/codec/EnumStreamCodec;
    invokedynamic apply ()Ljava/util/function/Function; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;)Ljava/lang/Object;, handle invokeVirtual net/minecraft/network/protocol/game/ClientboundChangeDifficultyPacket.difficulty()Lnet/minecraft/world/Difficulty;, methodType (Lnet/minecraft/network/protocol/game/ClientboundChangeDifficultyPacket;)Lnet/minecraft/world/Difficulty;]
    getstatic net/minecraft/network/codec/ByteBufCodecs.BOOL Lnet/minecraft/network/codec/StreamCodec;
```

#### `ClientboundCommandsPacket.STREAM_CODEC`

Tagged at `packages/protocol/src/java/packet/play.ts:2196`.

```diff
  field net/minecraft/network/protocol/game/ClientboundCommandsPacket.STREAM_CODEC Lnet/minecraft/network/codec/StreamCodec;
  inlined net/minecraft/network/protocol/game/ClientboundCommandsPacket.<clinit>()V
-   invokedynamic encode ()Lnet/minecraft/network/codec/StreamEncoder; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;Ljava/lang/Object;)V, handle invokeStatic net/minecraft/network/protocol/game/ClientboundCommandsPacket.lambda#0(Lnet/minecraft/network/FriendlyByteBuf;Lnet/minecraft/network/protocol/game/ClientboundCommandsPacket$Entry;)V, methodType (Lnet/minecraft/network/FriendlyByteBuf;Lnet/minecraft/network/protocol/game/ClientboundCommandsPacket$Entry;)V]
-   invokedynamic decode ()Lnet/minecraft/network/codec/StreamDecoder; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;)Ljava/lang/Object;, handle invokeStatic net/minecraft/network/protocol/game/ClientboundCommandsPacket.readNode(Lnet/minecraft/network/FriendlyByteBuf;)Lnet/minecraft/network/protocol/game/ClientboundCommandsPacket$Entry;, methodType (Lnet/minecraft/network/FriendlyByteBuf;)Lnet/minecraft/network/protocol/game/ClientboundCommandsPacket$Entry;]
+   invokedynamic encode ()Lnet/minecraft/network/codec/StreamEncoder; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;Ljava/lang/Object;)V, handle invokeStatic net/minecraft/network/protocol/game/ClientboundCommandsPacket.lambda#0(Lnet/minecraft/network/RegistryFriendlyByteBuf;Lnet/minecraft/network/protocol/game/ClientboundCommandsPacket$Entry;)V, methodType (Lnet/minecraft/network/RegistryFriendlyByteBuf;Lnet/minecraft/network/protocol/game/ClientboundCommandsPacket$Entry;)V]
+   invokedynamic decode ()Lnet/minecraft/network/codec/StreamDecoder; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;)Ljava/lang/Object;, handle invokeStatic net/minecraft/network/protocol/game/ClientboundCommandsPacket.readNode(Lnet/minecraft/network/RegistryFriendlyByteBuf;)Lnet/minecraft/network/protocol/game/ClientboundCommandsPacket$Entry;, methodType (Lnet/minecraft/network/RegistryFriendlyByteBuf;)Lnet/minecraft/network/protocol/game/ClientboundCommandsPacket$Entry;]
    invokestatic net/minecraft/network/codec/StreamCodec.of (Lnet/minecraft/network/codec/StreamEncoder;Lnet/minecraft/network/codec/StreamDecoder;)Lnet/minecraft/network/codec/StreamCodec;
    putstatic net/minecraft/network/protocol/game/ClientboundCommandsPacket.ENTRY_STREAM_CODEC Lnet/minecraft/network/codec/StreamCodec;
…
    invokedynamic apply ()Ljava/util/function/BiFunction; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;Ljava/lang/Object;)Ljava/lang/Object;, handle newInvokeSpecial net/minecraft/network/protocol/game/ClientboundCommandsPacket.<init>(Ljava/util/List;I)V, methodType (Ljava/util/List;Ljava/lang/Integer;)Lnet/minecraft/network/protocol/game/ClientboundCommandsPacket;]
    invokestatic net/minecraft/network/codec/StreamCodec.composite (Lnet/minecraft/network/codec/StreamCodec;Ljava/util/function/Function;Lnet/minecraft/network/codec/StreamCodec;Ljava/util/function/Function;Ljava/util/function/BiFunction;)Lnet/minecraft/network/codec/StreamCodec;
+   putstatic net/minecraft/network/protocol/game/ClientboundCommandsPacket.RAW_STREAM_CODEC Lnet/minecraft/network/codec/StreamCodec;
+   getstatic net/minecraft/network/protocol/game/ClientboundCommandsPacket.RAW_STREAM_CODEC Lnet/minecraft/network/codec/StreamCodec;
+   invokedynamic apply ()Ljava/util/function/Function; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;)Ljava/lang/Object;, handle invokeStatic net/minecraft/network/protocol/game/ClientboundCommandsPacket.lambda#3(Lio/netty/buffer/ByteBuf;)Lnet/minecraft/network/RegistryFriendlyByteBuf;, methodType (Lio/netty/buffer/ByteBuf;)Lnet/minecraft/network/RegistryFriendlyByteBuf;]
+   invokeinterface net/minecraft/network/codec/StreamCodec.mapStream (Ljava/util/function/Function;)Lnet/minecraft/network/codec/StreamCodec;
    putstatic net/minecraft/network/protocol/game/ClientboundCommandsPacket.STREAM_CODEC Lnet/minecraft/network/codec/StreamCodec;
    return
- inlined net/minecraft/network/protocol/game/ClientboundCommandsPacket.lambda#0(Lnet/minecraft/network/FriendlyByteBuf;Lnet/minecraft/network/protocol/game/ClientboundCommandsPacket$Entry;)V
+ inlined net/minecraft/network/protocol/game/ClientboundCommandsPacket.lambda#0(Lnet/minecraft/network/RegistryFriendlyByteBuf;Lnet/minecraft/network/protocol/game/ClientboundCommandsPacket$Entry;)V
    aload_1
    aload_0
-   invokevirtual net/minecraft/network/protocol/game/ClientboundCommandsPacket$Entry.write (Lnet/minecraft/network/FriendlyByteBuf;)V
+   invokevirtual net/minecraft/network/protocol/game/ClientboundCommandsPacket$Entry.write (Lnet/minecraft/network/RegistryFriendlyByteBuf;)V
    return
- inlined net/minecraft/network/protocol/game/ClientboundCommandsPacket.readNode(Lnet/minecraft/network/FriendlyByteBuf;)Lnet/minecraft/network/protocol/game/ClientboundCommandsPacket$Entry;
+ inlined net/minecraft/network/protocol/game/ClientboundCommandsPacket.readNode(Lnet/minecraft/network/RegistryFriendlyByteBuf;)Lnet/minecraft/network/protocol/game/ClientboundCommandsPacket$Entry;
    aload_0
-   invokevirtual net/minecraft/network/FriendlyByteBuf.readByte ()B
+   invokevirtual net/minecraft/network/RegistryFriendlyByteBuf.readByte ()B
    istore_1
    aload_0
-   invokevirtual net/minecraft/network/FriendlyByteBuf.readVarIntArray ()[I
+   invokevirtual net/minecraft/network/RegistryFriendlyByteBuf.readVarIntArray ()[I
    astore_2
    iload_1
…
    ifeq L13
    aload_0
-   invokevirtual net/minecraft/network/FriendlyByteBuf.readVarInt ()I
+   invokevirtual net/minecraft/network/RegistryFriendlyByteBuf.readVarInt ()I
    goto L14
    iconst_0
…
    aload_0
    iload_1
-   invokestatic net/minecraft/network/protocol/game/ClientboundCommandsPacket.read (Lnet/minecraft/network/FriendlyByteBuf;B)Lnet/minecraft/network/protocol/game/ClientboundCommandsPacket$NodeStub;
+   invokestatic net/minecraft/network/protocol/game/ClientboundCommandsPacket.read (Lnet/minecraft/network/RegistryFriendlyByteBuf;B)Lnet/minecraft/network/protocol/game/ClientboundCommandsPacket$NodeStub;
    astore 4
    new net/minecraft/network/protocol/game/ClientboundCommandsPacket$Entry
…
    invokestatic net/minecraft/network/protocol/game/ClientboundCommandsPacket.validateEntries (Ljava/util/List;)V
    return
- inlined net/minecraft/network/protocol/game/ClientboundCommandsPacket.read(Lnet/minecraft/network/FriendlyByteBuf;B)Lnet/minecraft/network/protocol/game/ClientboundCommandsPacket$NodeStub;
+ inlined net/minecraft/network/protocol/game/ClientboundCommandsPacket.lambda#3(Lio/netty/buffer/ByteBuf;)Lnet/minecraft/network/RegistryFriendlyByteBuf;
+   new net/minecraft/network/RegistryFriendlyByteBuf
+   dup
+   aload_0
+   invokevirtual io/netty/buffer/ByteBuf.unwrap ()Lio/netty/buffer/ByteBuf;
+   getstatic net/minecraft/core/registries/BuiltInRegistries.REGISTRY Lnet/minecraft/core/Registry;
+   invokestatic net/minecraft/core/RegistryAccess.fromRegistryOfRegistries (Lnet/minecraft/core/Registry;)Lnet/minecraft/core/RegistryAccess$Frozen;
```

83 more lines. `java:sources --list 'ClientboundCommandsPacket.STREAM_CODEC'` prints the listing under each `--java`.

#### `ClientboundCustomPayloadPacket.CONFIG_STREAM_CODEC`

Tagged at `packages/protocol/src/java/packet/configuration.ts:99`.

```diff
  inlined net/minecraft/network/protocol/common/ClientboundCustomPayloadPacket.<clinit>()V
    invokedynamic create ()Lnet/minecraft/network/protocol/common/custom/CustomPacketPayload$FallbackProvider; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Lnet/minecraft/resources/Identifier;)Lnet/minecraft/network/codec/StreamCodec;, handle invokeStatic net/minecraft/network/protocol/common/ClientboundCustomPayloadPacket.lambda#0(Lnet/minecraft/resources/Identifier;)Lnet/minecraft/network/codec/StreamCodec;, methodType (Lnet/minecraft/resources/Identifier;)Lnet/minecraft/network/codec/StreamCodec;]
-   iconst_1
-   anewarray net/minecraft/network/protocol/common/custom/CustomPacketPayload$TypeAndCodec
-   dup
-   iconst_0
-   new net/minecraft/network/protocol/common/custom/CustomPacketPayload$TypeAndCodec
+   new java/util/ArrayList
    dup
-   getstatic net/minecraft/network/protocol/common/custom/BrandPayload.TYPE Lnet/minecraft/network/protocol/common/custom/CustomPacketPayload$Type;
-   getstatic net/minecraft/network/protocol/common/custom/BrandPayload.STREAM_CODEC Lnet/minecraft/network/codec/StreamCodec;
-   invokespecial net/minecraft/network/protocol/common/custom/CustomPacketPayload$TypeAndCodec.<init> (Lnet/minecraft/network/protocol/common/custom/CustomPacketPayload$Type;Lnet/minecraft/network/codec/StreamCodec;)V
-   aastore
-   invokestatic com/google/common/collect/Lists.newArrayList ([Ljava/lang/Object;)Ljava/util/ArrayList;
+   invokespecial java/util/ArrayList.<init> ()V
    invokedynamic accept ()Ljava/util/function/Consumer; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;)V, handle invokeStatic net/minecraft/network/protocol/common/ClientboundCustomPayloadPacket.lambda#1(Ljava/util/ArrayList;)V, methodType (Ljava/util/ArrayList;)V]
    invokestatic net/minecraft/util/Util.make (Ljava/lang/Object;Ljava/util/function/Consumer;)Ljava/lang/Object;
…
    areturn
  inlined net/minecraft/network/protocol/common/ClientboundCustomPayloadPacket.lambda#1(Ljava/util/ArrayList;)V
+   aload_0
+   new net/minecraft/network/protocol/common/custom/CustomPacketPayload$TypeAndCodec
+   dup
+   getstatic net/minecraft/network/protocol/common/custom/BrandPayload.TYPE Lnet/minecraft/network/protocol/common/custom/CustomPacketPayload$Type;
+   getstatic net/minecraft/network/protocol/common/custom/BrandPayload.STREAM_CODEC Lnet/minecraft/network/codec/StreamCodec;
+   invokespecial net/minecraft/network/protocol/common/custom/CustomPacketPayload$TypeAndCodec.<init> (Lnet/minecraft/network/protocol/common/custom/CustomPacketPayload$Type;Lnet/minecraft/network/codec/StreamCodec;)V
+   invokevirtual java/util/ArrayList.add (Ljava/lang/Object;)Z
+   pop
    return
  inlined net/minecraft/network/protocol/common/ClientboundCustomPayloadPacket.lambda#2(Lnet/minecraft/resources/Identifier;)Lnet/minecraft/network/codec/StreamCodec;
```

#### `ClientboundLoginFinishedPacket.STREAM_CODEC`

Tagged at `packages/protocol/src/java/packet/login.ts:66`.

```diff
    getstatic net/minecraft/core/UUIDUtil.STREAM_CODEC Lnet/minecraft/network/codec/StreamCodec;
    invokedynamic apply ()Ljava/util/function/Function; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;)Ljava/lang/Object;, handle invokeVirtual net/minecraft/network/protocol/login/ClientboundLoginFinishedPacket.sessionId()Ljava/util/UUID;, methodType (Lnet/minecraft/network/protocol/login/ClientboundLoginFinishedPacket;)Ljava/util/UUID;]
-   invokedynamic apply ()Ljava/util/function/BiFunction; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;Ljava/lang/Object;)Ljava/lang/Object;, handle newInvokeSpecial net/minecraft/network/protocol/login/ClientboundLoginFinishedPacket.<init>(Lcom/mojang/authlib/GameProfile;Ljava/util/UUID;)V, methodType (Lcom/mojang/authlib/GameProfile;Ljava/util/UUID;)Lnet/minecraft/network/protocol/login/ClientboundLoginFinishedPacket;]
-   invokestatic net/minecraft/network/codec/StreamCodec.composite (Lnet/minecraft/network/codec/StreamCodec;Ljava/util/function/Function;Lnet/minecraft/network/codec/StreamCodec;Ljava/util/function/Function;Ljava/util/function/BiFunction;)Lnet/minecraft/network/codec/StreamCodec;
+   getstatic net/minecraft/network/protocol/login/ConnectionOptionsPacket.FLAG_FIELD_STREAM_CODEC Lnet/minecraft/network/codec/StreamCodec;
+   invokedynamic apply ()Ljava/util/function/Function; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;)Ljava/lang/Object;, handle invokeVirtual net/minecraft/network/protocol/login/ClientboundLoginFinishedPacket.options()B, methodType (Lnet/minecraft/network/protocol/login/ClientboundLoginFinishedPacket;)Ljava/lang/Byte;]
+   invokedynamic apply ()Lcom/mojang/datafixers/util/Function3; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;Ljava/lang/Object;Ljava/lang/Object;)Ljava/lang/Object;, handle newInvokeSpecial net/minecraft/network/protocol/login/ClientboundLoginFinishedPacket.<init>(Lcom/mojang/authlib/GameProfile;Ljava/util/UUID;B)V, methodType (Lcom/mojang/authlib/GameProfile;Ljava/util/UUID;Ljava/lang/Byte;)Lnet/minecraft/network/protocol/login/ClientboundLoginFinishedPacket;]
+   invokestatic net/minecraft/network/codec/StreamCodec.composite (Lnet/minecraft/network/codec/StreamCodec;Ljava/util/function/Function;Lnet/minecraft/network/codec/StreamCodec;Ljava/util/function/Function;Lnet/minecraft/network/codec/StreamCodec;Ljava/util/function/Function;Lcom/mojang/datafixers/util/Function3;)Lnet/minecraft/network/codec/StreamCodec;
    putstatic net/minecraft/network/protocol/login/ClientboundLoginFinishedPacket.STREAM_CODEC Lnet/minecraft/network/codec/StreamCodec;
    return
```

#### `ClientboundLoginPacket.STREAM_CODEC`

Tagged at `packages/protocol/src/java/packet/play.ts:70`.

```diff
    getstatic net/minecraft/core/registries/Registries.DIMENSION Lnet/minecraft/resources/ResourceKey;
    invokestatic net/minecraft/resources/ResourceKey.streamCodec (Lnet/minecraft/resources/ResourceKey;)Lnet/minecraft/network/codec/StreamCodec;
-   invokedynamic apply ()Ljava/util/function/IntFunction; java/lang/invoke/LambdaMetafactory.metafactory [methodType (I)Ljava/lang/Object;, handle invokeStatic com/google/common/collect/Sets.newHashSetWithExpectedSize(I)Ljava/util/HashSet;, methodType (I)Ljava/util/Set;]
+   invokedynamic apply ()Ljava/util/function/IntFunction; java/lang/invoke/LambdaMetafactory.metafactory [methodType (I)Ljava/lang/Object;, handle newInvokeSpecial java/util/HashSet.<init>(I)V, methodType (I)Ljava/util/Set;]
    invokestatic net/minecraft/network/codec/ByteBufCodecs.collection (Ljava/util/function/IntFunction;)Lnet/minecraft/network/codec/StreamCodec$CodecOperation;
    invokeinterface net/minecraft/network/codec/StreamCodec.apply (Lnet/minecraft/network/codec/StreamCodec$CodecOperation;)Lnet/minecraft/network/codec/StreamCodec;
```

#### `ClientboundSetEquipmentPacket.STREAM_CODEC`

Tagged at `packages/protocol/src/java/packet/play.ts:1543`.

```diff
    putfield net/minecraft/network/protocol/game/ClientboundSetEquipmentPacket.entity I
    aload_0
-   invokestatic com/google/common/collect/Lists.newArrayList ()Ljava/util/ArrayList;
+   new java/util/ArrayList
+   dup
+   invokespecial java/util/ArrayList.<init> ()V
    putfield net/minecraft/network/protocol/game/ClientboundSetEquipmentPacket.slots Ljava/util/List;
    aload_1
…
    bipush -128
    iand
-   ifne L36
-   goto L37
-   goto L9
+   ifne L38
+   goto L39
+   goto L11
    return
```

#### `ClientboundTakeItemEntityPacket.STREAM_CODEC`

Tagged at `packages/protocol/src/java/packet/play.ts:1702`.

```diff
  field net/minecraft/network/protocol/game/ClientboundTakeItemEntityPacket.STREAM_CODEC Lnet/minecraft/network/codec/StreamCodec;
  inlined net/minecraft/network/protocol/game/ClientboundTakeItemEntityPacket.<clinit>()V
-   invokedynamic encode ()Lnet/minecraft/network/codec/StreamMemberEncoder; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;Ljava/lang/Object;)V, handle invokeVirtual net/minecraft/network/protocol/game/ClientboundTakeItemEntityPacket.write(Lnet/minecraft/network/FriendlyByteBuf;)V, methodType (Lnet/minecraft/network/protocol/game/ClientboundTakeItemEntityPacket;Lnet/minecraft/network/FriendlyByteBuf;)V]
-   invokedynamic decode ()Lnet/minecraft/network/codec/StreamDecoder; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;)Ljava/lang/Object;, handle newInvokeSpecial net/minecraft/network/protocol/game/ClientboundTakeItemEntityPacket.<init>(Lnet/minecraft/network/FriendlyByteBuf;)V, methodType (Lnet/minecraft/network/FriendlyByteBuf;)Lnet/minecraft/network/protocol/game/ClientboundTakeItemEntityPacket;]
-   invokestatic net/minecraft/network/protocol/Packet.codec (Lnet/minecraft/network/codec/StreamMemberEncoder;Lnet/minecraft/network/codec/StreamDecoder;)Lnet/minecraft/network/codec/StreamCodec;
+   getstatic net/minecraft/network/codec/ByteBufCodecs.VAR_INT Lnet/minecraft/network/codec/StreamCodec;
+   invokedynamic apply ()Ljava/util/function/Function; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;)Ljava/lang/Object;, handle invokeVirtual net/minecraft/network/protocol/game/ClientboundTakeItemEntityPacket.itemId()I, methodType (Lnet/minecraft/network/protocol/game/ClientboundTakeItemEntityPacket;)Ljava/lang/Integer;]
+   getstatic net/minecraft/network/codec/ByteBufCodecs.VAR_INT Lnet/minecraft/network/codec/StreamCodec;
+   invokedynamic apply ()Ljava/util/function/Function; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;)Ljava/lang/Object;, handle invokeVirtual net/minecraft/network/protocol/game/ClientboundTakeItemEntityPacket.playerId()I, methodType (Lnet/minecraft/network/protocol/game/ClientboundTakeItemEntityPacket;)Ljava/lang/Integer;]
+   getstatic net/minecraft/network/codec/ByteBufCodecs.VAR_INT Lnet/minecraft/network/codec/StreamCodec;
+   invokedynamic apply ()Ljava/util/function/Function; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;)Ljava/lang/Object;, handle invokeVirtual net/minecraft/network/protocol/game/ClientboundTakeItemEntityPacket.amount()I, methodType (Lnet/minecraft/network/protocol/game/ClientboundTakeItemEntityPacket;)Ljava/lang/Integer;]
+   invokedynamic apply ()Lcom/mojang/datafixers/util/Function3; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;Ljava/lang/Object;Ljava/lang/Object;)Ljava/lang/Object;, handle newInvokeSpecial net/minecraft/network/protocol/game/ClientboundTakeItemEntityPacket.<init>(III)V, methodType (Ljava/lang/Integer;Ljava/lang/Integer;Ljava/lang/Integer;)Lnet/minecraft/network/protocol/game/ClientboundTakeItemEntityPacket;]
+   invokestatic net/minecraft/network/codec/StreamCodec.composite (Lnet/minecraft/network/codec/StreamCodec;Ljava/util/function/Function;Lnet/minecraft/network/codec/StreamCodec;Ljava/util/function/Function;Lnet/minecraft/network/codec/StreamCodec;Ljava/util/function/Function;Lcom/mojang/datafixers/util/Function3;)Lnet/minecraft/network/codec/StreamCodec;
    putstatic net/minecraft/network/protocol/game/ClientboundTakeItemEntityPacket.STREAM_CODEC Lnet/minecraft/network/codec/StreamCodec;
    return
- inlined net/minecraft/network/protocol/game/ClientboundTakeItemEntityPacket.write(Lnet/minecraft/network/FriendlyByteBuf;)V
-   aload_1
-   aload_0
-   getfield net/minecraft/network/protocol/game/ClientboundTakeItemEntityPacket.itemId I
-   invokevirtual net/minecraft/network/FriendlyByteBuf.writeVarInt (I)Lnet/minecraft/network/FriendlyByteBuf;
-   pop
-   aload_1
-   aload_0
-   getfield net/minecraft/network/protocol/game/ClientboundTakeItemEntityPacket.playerId I
-   invokevirtual net/minecraft/network/FriendlyByteBuf.writeVarInt (I)Lnet/minecraft/network/FriendlyByteBuf;
-   pop
-   aload_1
-   aload_0
-   getfield net/minecraft/network/protocol/game/ClientboundTakeItemEntityPacket.amount I
-   invokevirtual net/minecraft/network/FriendlyByteBuf.writeVarInt (I)Lnet/minecraft/network/FriendlyByteBuf;
-   pop
-   return
- inlined net/minecraft/network/protocol/game/ClientboundTakeItemEntityPacket.<init>(Lnet/minecraft/network/FriendlyByteBuf;)V
-   aload_0
-   invokespecial java/lang/Object.<init> ()V
-   aload_0
-   aload_1
-   invokevirtual net/minecraft/network/FriendlyByteBuf.readVarInt ()I
-   putfield net/minecraft/network/protocol/game/ClientboundTakeItemEntityPacket.itemId I
-   aload_0
-   aload_1
-   invokevirtual net/minecraft/network/FriendlyByteBuf.readVarInt ()I
-   putfield net/minecraft/network/protocol/game/ClientboundTakeItemEntityPacket.playerId I
-   aload_0
-   aload_1
-   invokevirtual net/minecraft/network/FriendlyByteBuf.readVarInt ()I
-   putfield net/minecraft/network/protocol/game/ClientboundTakeItemEntityPacket.amount I
-   return
```

#### `ClientboundTransferPacket.STREAM_CODEC`

Tagged at `packages/protocol/src/java/packet/play.ts:243`.

```diff
  field net/minecraft/network/protocol/common/ClientboundTransferPacket.STREAM_CODEC Lnet/minecraft/network/codec/StreamCodec;
  inlined net/minecraft/network/protocol/common/ClientboundTransferPacket.<clinit>()V
-   invokedynamic encode ()Lnet/minecraft/network/codec/StreamMemberEncoder; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;Ljava/lang/Object;)V, handle invokeVirtual net/minecraft/network/protocol/common/ClientboundTransferPacket.write(Lnet/minecraft/network/FriendlyByteBuf;)V, methodType (Lnet/minecraft/network/protocol/common/ClientboundTransferPacket;Lnet/minecraft/network/FriendlyByteBuf;)V]
-   invokedynamic decode ()Lnet/minecraft/network/codec/StreamDecoder; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;)Ljava/lang/Object;, handle newInvokeSpecial net/minecraft/network/protocol/common/ClientboundTransferPacket.<init>(Lnet/minecraft/network/FriendlyByteBuf;)V, methodType (Lnet/minecraft/network/FriendlyByteBuf;)Lnet/minecraft/network/protocol/common/ClientboundTransferPacket;]
-   invokestatic net/minecraft/network/protocol/Packet.codec (Lnet/minecraft/network/codec/StreamMemberEncoder;Lnet/minecraft/network/codec/StreamDecoder;)Lnet/minecraft/network/codec/StreamCodec;
+   getstatic net/minecraft/network/codec/ByteBufCodecs.STRING_UTF8 Lnet/minecraft/network/codec/StreamCodec;
+   invokedynamic apply ()Ljava/util/function/Function; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;)Ljava/lang/Object;, handle invokeVirtual net/minecraft/network/protocol/common/ClientboundTransferPacket.host()Ljava/lang/String;, methodType (Lnet/minecraft/network/protocol/common/ClientboundTransferPacket;)Ljava/lang/String;]
+   getstatic net/minecraft/network/codec/ByteBufCodecs.VAR_INT Lnet/minecraft/network/codec/StreamCodec;
+   invokedynamic apply ()Ljava/util/function/Function; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;)Ljava/lang/Object;, handle invokeVirtual net/minecraft/network/protocol/common/ClientboundTransferPacket.port()I, methodType (Lnet/minecraft/network/protocol/common/ClientboundTransferPacket;)Ljava/lang/Integer;]
+   invokedynamic apply ()Ljava/util/function/IntFunction; java/lang/invoke/LambdaMetafactory.metafactory [methodType (I)Ljava/lang/Object;, handle newInvokeSpecial java/util/HashMap.<init>(I)V, methodType (I)Ljava/util/Map;]
+   getstatic net/minecraft/network/codec/ByteBufCodecs.STRING_UTF8 Lnet/minecraft/network/codec/StreamCodec;
+   getstatic net/minecraft/network/codec/ByteBufCodecs.STRING_UTF8 Lnet/minecraft/network/codec/StreamCodec;
+   invokestatic net/minecraft/network/codec/ByteBufCodecs.map (Ljava/util/function/IntFunction;Lnet/minecraft/network/codec/StreamCodec;Lnet/minecraft/network/codec/StreamCodec;)Lnet/minecraft/network/codec/StreamCodec;
+   invokedynamic apply ()Ljava/util/function/Function; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;)Ljava/lang/Object;, handle invokeVirtual net/minecraft/network/protocol/common/ClientboundTransferPacket.properties()Ljava/util/Map;, methodType (Lnet/minecraft/network/protocol/common/ClientboundTransferPacket;)Ljava/util/Map;]
+   invokedynamic apply ()Lcom/mojang/datafixers/util/Function3; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;Ljava/lang/Object;Ljava/lang/Object;)Ljava/lang/Object;, handle newInvokeSpecial net/minecraft/network/protocol/common/ClientboundTransferPacket.<init>(Ljava/lang/String;ILjava/util/Map;)V, methodType (Ljava/lang/String;Ljava/lang/Integer;Ljava/util/Map;)Lnet/minecraft/network/protocol/common/ClientboundTransferPacket;]
+   invokestatic net/minecraft/network/codec/StreamCodec.composite (Lnet/minecraft/network/codec/StreamCodec;Ljava/util/function/Function;Lnet/minecraft/network/codec/StreamCodec;Ljava/util/function/Function;Lnet/minecraft/network/codec/StreamCodec;Ljava/util/function/Function;Lcom/mojang/datafixers/util/Function3;)Lnet/minecraft/network/codec/StreamCodec;
    putstatic net/minecraft/network/protocol/common/ClientboundTransferPacket.STREAM_CODEC Lnet/minecraft/network/codec/StreamCodec;
    return
- inlined net/minecraft/network/protocol/common/ClientboundTransferPacket.write(Lnet/minecraft/network/FriendlyByteBuf;)V
-   aload_1
-   aload_0
-   getfield net/minecraft/network/protocol/common/ClientboundTransferPacket.host Ljava/lang/String;
-   invokevirtual net/minecraft/network/FriendlyByteBuf.writeUtf (Ljava/lang/String;)Lnet/minecraft/network/FriendlyByteBuf;
-   pop
-   aload_1
-   aload_0
-   getfield net/minecraft/network/protocol/common/ClientboundTransferPacket.port I
-   invokevirtual net/minecraft/network/FriendlyByteBuf.writeVarInt (I)Lnet/minecraft/network/FriendlyByteBuf;
-   pop
-   return
- inlined net/minecraft/network/protocol/common/ClientboundTransferPacket.<init>(Lnet/minecraft/network/FriendlyByteBuf;)V
-   aload_0
-   aload_1
-   invokevirtual net/minecraft/network/FriendlyByteBuf.readUtf ()Ljava/lang/String;
-   aload_1
-   invokevirtual net/minecraft/network/FriendlyByteBuf.readVarInt ()I
-   invokespecial net/minecraft/network/protocol/common/ClientboundTransferPacket.<init> (Ljava/lang/String;I)V
-   return
```

#### `ClientboundUpdateAdvancementsPacket.STREAM_CODEC`

Tagged at `packages/protocol/src/java/packet/play.ts:2350`.

```diff
    invokedynamic apply ()Ljava/util/function/Function; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;)Ljava/lang/Object;, handle invokeVirtual net/minecraft/network/protocol/game/ClientboundUpdateAdvancementsPacket.added()Ljava/util/List;, methodType (Lnet/minecraft/network/protocol/game/ClientboundUpdateAdvancementsPacket;)Ljava/util/List;]
    getstatic net/minecraft/resources/Identifier.STREAM_CODEC Lnet/minecraft/network/codec/StreamCodec;
-   invokedynamic apply ()Ljava/util/function/IntFunction; java/lang/invoke/LambdaMetafactory.metafactory [methodType (I)Ljava/lang/Object;, handle invokeStatic com/google/common/collect/Sets.newLinkedHashSetWithExpectedSize(I)Ljava/util/LinkedHashSet;, methodType (I)Ljava/util/Set;]
+   invokedynamic apply ()Ljava/util/function/IntFunction; java/lang/invoke/LambdaMetafactory.metafactory [methodType (I)Ljava/lang/Object;, handle newInvokeSpecial java/util/LinkedHashSet.<init>(I)V, methodType (I)Ljava/util/Set;]
    invokestatic net/minecraft/network/codec/ByteBufCodecs.collection (Ljava/util/function/IntFunction;)Lnet/minecraft/network/codec/StreamCodec$CodecOperation;
    invokeinterface net/minecraft/network/codec/StreamCodec.apply (Lnet/minecraft/network/codec/StreamCodec$CodecOperation;)Lnet/minecraft/network/codec/StreamCodec;
```

#### `ClientIntentionPacket.STREAM_CODEC`

Tagged at `packages/protocol/src/java/packet/handshake.ts:22`.

```diff
  field net/minecraft/network/protocol/handshake/ClientIntentionPacket.STREAM_CODEC Lnet/minecraft/network/codec/StreamCodec;
  inlined net/minecraft/network/protocol/handshake/ClientIntentionPacket.<clinit>()V
-   invokedynamic encode ()Lnet/minecraft/network/codec/StreamMemberEncoder; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;Ljava/lang/Object;)V, handle invokeVirtual net/minecraft/network/protocol/handshake/ClientIntentionPacket.write(Lnet/minecraft/network/FriendlyByteBuf;)V, methodType (Lnet/minecraft/network/protocol/handshake/ClientIntentionPacket;Lnet/minecraft/network/FriendlyByteBuf;)V]
-   invokedynamic decode ()Lnet/minecraft/network/codec/StreamDecoder; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;)Ljava/lang/Object;, handle newInvokeSpecial net/minecraft/network/protocol/handshake/ClientIntentionPacket.<init>(Lnet/minecraft/network/FriendlyByteBuf;)V, methodType (Lnet/minecraft/network/FriendlyByteBuf;)Lnet/minecraft/network/protocol/handshake/ClientIntentionPacket;]
-   invokestatic net/minecraft/network/protocol/Packet.codec (Lnet/minecraft/network/codec/StreamMemberEncoder;Lnet/minecraft/network/codec/StreamDecoder;)Lnet/minecraft/network/codec/StreamCodec;
+   getstatic net/minecraft/network/codec/ByteBufCodecs.VAR_INT Lnet/minecraft/network/codec/StreamCodec;
+   invokedynamic apply ()Ljava/util/function/Function; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;)Ljava/lang/Object;, handle invokeVirtual net/minecraft/network/protocol/handshake/ClientIntentionPacket.protocolVersion()I, methodType (Lnet/minecraft/network/protocol/handshake/ClientIntentionPacket;)Ljava/lang/Integer;]
+   sipush 1024
+   invokestatic net/minecraft/network/codec/ByteBufCodecs.stringUtf8 (I)Lnet/minecraft/network/codec/StreamCodec;
+   invokedynamic apply ()Ljava/util/function/Function; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;)Ljava/lang/Object;, handle invokeVirtual net/minecraft/network/protocol/handshake/ClientIntentionPacket.hostName()Ljava/lang/String;, methodType (Lnet/minecraft/network/protocol/handshake/ClientIntentionPacket;)Ljava/lang/String;]
+   getstatic net/minecraft/network/codec/ByteBufCodecs.UNSIGNED_SHORT Lnet/minecraft/network/codec/StreamCodec;
+   invokedynamic apply ()Ljava/util/function/Function; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;)Ljava/lang/Object;, handle invokeVirtual net/minecraft/network/protocol/handshake/ClientIntentionPacket.port()I, methodType (Lnet/minecraft/network/protocol/handshake/ClientIntentionPacket;)Ljava/lang/Integer;]
+   getstatic net/minecraft/network/protocol/handshake/ClientIntent.STREAM_CODEC Lnet/minecraft/network/codec/StreamCodec;
+   invokedynamic apply ()Ljava/util/function/Function; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;)Ljava/lang/Object;, handle invokeVirtual net/minecraft/network/protocol/handshake/ClientIntentionPacket.intention()Lnet/minecraft/network/protocol/handshake/ClientIntent;, methodType (Lnet/minecraft/network/protocol/handshake/ClientIntentionPacket;)Lnet/minecraft/network/protocol/handshake/ClientIntent;]
+   invokedynamic apply ()Lcom/mojang/datafixers/util/Function4; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;Ljava/lang/Object;Ljava/lang/Object;Ljava/lang/Object;)Ljava/lang/Object;, handle newInvokeSpecial net/minecraft/network/protocol/handshake/ClientIntentionPacket.<init>(ILjava/lang/String;ILnet/minecraft/network/protocol/handshake/ClientIntent;)V, methodType (Ljava/lang/Integer;Ljava/lang/String;Ljava/lang/Integer;Lnet/minecraft/network/protocol/handshake/ClientIntent;)Lnet/minecraft/network/protocol/handshake/ClientIntentionPacket;]
+   invokestatic net/minecraft/network/codec/StreamCodec.composite (Lnet/minecraft/network/codec/StreamCodec;Ljava/util/function/Function;Lnet/minecraft/network/codec/StreamCodec;Ljava/util/function/Function;Lnet/minecraft/network/codec/StreamCodec;Ljava/util/function/Function;Lnet/minecraft/network/codec/StreamCodec;Ljava/util/function/Function;Lcom/mojang/datafixers/util/Function4;)Lnet/minecraft/network/codec/StreamCodec;
    putstatic net/minecraft/network/protocol/handshake/ClientIntentionPacket.STREAM_CODEC Lnet/minecraft/network/codec/StreamCodec;
    return
- inlined net/minecraft/network/protocol/handshake/ClientIntentionPacket.write(Lnet/minecraft/network/FriendlyByteBuf;)V
-   aload_1
-   aload_0
-   getfield net/minecraft/network/protocol/handshake/ClientIntentionPacket.protocolVersion I
-   invokevirtual net/minecraft/network/FriendlyByteBuf.writeVarInt (I)Lnet/minecraft/network/FriendlyByteBuf;
-   pop
-   aload_1
-   aload_0
-   getfield net/minecraft/network/protocol/handshake/ClientIntentionPacket.hostName Ljava/lang/String;
-   invokevirtual net/minecraft/network/FriendlyByteBuf.writeUtf (Ljava/lang/String;)Lnet/minecraft/network/FriendlyByteBuf;
-   pop
-   aload_1
-   aload_0
-   getfield net/minecraft/network/protocol/handshake/ClientIntentionPacket.port I
-   invokevirtual net/minecraft/network/FriendlyByteBuf.writeShort (I)Lnet/minecraft/network/FriendlyByteBuf;
-   pop
-   aload_1
-   aload_0
-   getfield net/minecraft/network/protocol/handshake/ClientIntentionPacket.intention Lnet/minecraft/network/protocol/handshake/ClientIntent;
-   invokevirtual net/minecraft/network/protocol/handshake/ClientIntent.id ()I
-   invokevirtual net/minecraft/network/FriendlyByteBuf.writeVarInt (I)Lnet/minecraft/network/FriendlyByteBuf;
-   pop
-   return
- inlined net/minecraft/network/protocol/handshake/ClientIntentionPacket.<init>(Lnet/minecraft/network/FriendlyByteBuf;)V
-   aload_0
-   aload_1
-   invokevirtual net/minecraft/network/FriendlyByteBuf.readVarInt ()I
-   aload_1
-   sipush 255
-   invokevirtual net/minecraft/network/FriendlyByteBuf.readUtf (I)Ljava/lang/String;
-   aload_1
-   invokevirtual net/minecraft/network/FriendlyByteBuf.readUnsignedShort ()I
-   aload_1
-   invokevirtual net/minecraft/network/FriendlyByteBuf.readVarInt ()I
-   invokestatic net/minecraft/network/protocol/handshake/ClientIntent.byId (I)Lnet/minecraft/network/protocol/handshake/ClientIntent;
-   invokespecial net/minecraft/network/protocol/handshake/ClientIntentionPacket.<init> (ILjava/lang/String;ILnet/minecraft/network/protocol/handshake/ClientIntent;)V
-   return
```

#### `CombatRules.getDamageAfterMagicAbsorb`

Tagged at `packages/prismarine/src/entity/Damage.ts:47`.

```diff
    fconst_0
    ldc float 20
-   invokestatic net/minecraft/util/Mth.clamp (FFF)F
+   invokestatic java/lang/Math.clamp (FFF)F
    fstore_2
    fload_0
```

#### `Consumable.STREAM_CODEC`

Tagged at `packages/protocol/src/java/packet/itemBehavior.ts:275`.

```diff
    invokedynamic apply ()Ljava/util/function/Function; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;)Ljava/lang/Object;, handle invokeVirtual net/minecraft/world/item/component/Consumable.animation()Lnet/minecraft/world/item/ItemUseAnimation;, methodType (Lnet/minecraft/world/item/component/Consumable;)Lnet/minecraft/world/item/ItemUseAnimation;]
    getstatic net/minecraft/sounds/SoundEvent.STREAM_CODEC Lnet/minecraft/network/codec/StreamCodec;
-   invokedynamic apply ()Ljava/util/function/Function; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;)Ljava/lang/Object;, handle invokeVirtual net/minecraft/world/item/component/Consumable.sound()Lnet/minecraft/core/Holder;, methodType (Lnet/minecraft/world/item/component/Consumable;)Lnet/minecraft/core/Holder;]
+   invokedynamic apply ()Lnet/minecraft/network/codec/StreamCodec$CodecOperation; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Lnet/minecraft/network/codec/StreamCodec;)Lnet/minecraft/network/codec/StreamCodec;, handle invokeStatic net/minecraft/network/codec/ByteBufCodecs.optional(Lnet/minecraft/network/codec/StreamCodec;)Lnet/minecraft/network/codec/StreamCodec;, methodType (Lnet/minecraft/network/codec/StreamCodec;)Lnet/minecraft/network/codec/StreamCodec;]
+   invokeinterface net/minecraft/network/codec/StreamCodec.apply (Lnet/minecraft/network/codec/StreamCodec$CodecOperation;)Lnet/minecraft/network/codec/StreamCodec;
+   invokedynamic apply ()Ljava/util/function/Function; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;)Ljava/lang/Object;, handle invokeVirtual net/minecraft/world/item/component/Consumable.sound()Ljava/util/Optional;, methodType (Lnet/minecraft/world/item/component/Consumable;)Ljava/util/Optional;]
    getstatic net/minecraft/network/codec/ByteBufCodecs.BOOL Lnet/minecraft/network/codec/StreamCodec;
    invokedynamic apply ()Ljava/util/function/Function; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;)Ljava/lang/Object;, handle invokeVirtual net/minecraft/world/item/component/Consumable.hasConsumeParticles()Z, methodType (Lnet/minecraft/world/item/component/Consumable;)Ljava/lang/Boolean;]
…
    invokeinterface net/minecraft/network/codec/StreamCodec.apply (Lnet/minecraft/network/codec/StreamCodec$CodecOperation;)Lnet/minecraft/network/codec/StreamCodec;
    invokedynamic apply ()Ljava/util/function/Function; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;)Ljava/lang/Object;, handle invokeVirtual net/minecraft/world/item/component/Consumable.onConsumeEffects()Ljava/util/List;, methodType (Lnet/minecraft/world/item/component/Consumable;)Ljava/util/List;]
-   invokedynamic apply ()Lcom/mojang/datafixers/util/Function5; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;Ljava/lang/Object;Ljava/lang/Object;Ljava/lang/Object;Ljava/lang/Object;)Ljava/lang/Object;, handle newInvokeSpecial net/minecraft/world/item/component/Consumable.<init>(FLnet/minecraft/world/item/ItemUseAnimation;Lnet/minecraft/core/Holder;ZLjava/util/List;)V, methodType (Ljava/lang/Float;Lnet/minecraft/world/item/ItemUseAnimation;Lnet/minecraft/core/Holder;Ljava/lang/Boolean;Ljava/util/List;)Lnet/minecraft/world/item/component/Consumable;]
+   invokedynamic apply ()Lcom/mojang/datafixers/util/Function5; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;Ljava/lang/Object;Ljava/lang/Object;Ljava/lang/Object;Ljava/lang/Object;)Ljava/lang/Object;, handle newInvokeSpecial net/minecraft/world/item/component/Consumable.<init>(FLnet/minecraft/world/item/ItemUseAnimation;Ljava/util/Optional;ZLjava/util/List;)V, methodType (Ljava/lang/Float;Lnet/minecraft/world/item/ItemUseAnimation;Ljava/util/Optional;Ljava/lang/Boolean;Ljava/util/List;)Lnet/minecraft/world/item/component/Consumable;]
    invokestatic net/minecraft/network/codec/StreamCodec.composite (Lnet/minecraft/network/codec/StreamCodec;Ljava/util/function/Function;Lnet/minecraft/network/codec/StreamCodec;Ljava/util/function/Function;Lnet/minecraft/network/codec/StreamCodec;Ljava/util/function/Function;Lnet/minecraft/network/codec/StreamCodec;Ljava/util/function/Function;Lnet/minecraft/network/codec/StreamCodec;Ljava/util/function/Function;Lcom/mojang/datafixers/util/Function5;)Lnet/minecraft/network/codec/StreamCodec;
    putstatic net/minecraft/world/item/component/Consumable.STREAM_CODEC Lnet/minecraft/network/codec/StreamCodec;
…
    getstatic net/minecraft/sounds/SoundEvent.CODEC Lcom/mojang/serialization/Codec;
    ldc string "sound"
-   getstatic net/minecraft/sounds/SoundEvents.GENERIC_EAT Lnet/minecraft/core/Holder$Reference;
-   invokeinterface com/mojang/serialization/Codec.optionalFieldOf (Ljava/lang/String;Ljava/lang/Object;)Lcom/mojang/serialization/MapCodec;
-   invokedynamic apply ()Ljava/util/function/Function; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;)Ljava/lang/Object;, handle invokeVirtual net/minecraft/world/item/component/Consumable.sound()Lnet/minecraft/core/Holder;, methodType (Lnet/minecraft/world/item/component/Consumable;)Lnet/minecraft/core/Holder;]
+   invokeinterface com/mojang/serialization/Codec.optionalFieldOf (Ljava/lang/String;)Lcom/mojang/serialization/MapCodec;
+   invokedynamic apply ()Ljava/util/function/Function; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;)Ljava/lang/Object;, handle invokeVirtual net/minecraft/world/item/component/Consumable.sound()Ljava/util/Optional;, methodType (Lnet/minecraft/world/item/component/Consumable;)Ljava/util/Optional;]
    invokevirtual com/mojang/serialization/MapCodec.forGetter (Ljava/util/function/Function;)Lcom/mojang/serialization/codecs/RecordCodecBuilder;
    getstatic com/mojang/serialization/Codec.BOOL Lcom/mojang/serialization/codecs/PrimitiveCodec;
…
    invokevirtual com/mojang/serialization/codecs/RecordCodecBuilder$Instance.group (Lcom/mojang/datafixers/kinds/App;Lcom/mojang/datafixers/kinds/App;Lcom/mojang/datafixers/kinds/App;Lcom/mojang/datafixers/kinds/App;Lcom/mojang/datafixers/kinds/App;)Lcom/mojang/datafixers/Products$P5;
    aload_0
-   invokedynamic apply ()Lcom/mojang/datafixers/util/Function5; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;Ljava/lang/Object;Ljava/lang/Object;Ljava/lang/Object;Ljava/lang/Object;)Ljava/lang/Object;, handle newInvokeSpecial net/minecraft/world/item/component/Consumable.<init>(FLnet/minecraft/world/item/ItemUseAnimation;Lnet/minecraft/core/Holder;ZLjava/util/List;)V, methodType (Ljava/lang/Float;Lnet/minecraft/world/item/ItemUseAnimation;Lnet/minecraft/core/Holder;Ljava/lang/Boolean;Ljava/util/List;)Lnet/minecraft/world/item/component/Consumable;]
+   invokedynamic apply ()Lcom/mojang/datafixers/util/Function5; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;Ljava/lang/Object;Ljava/lang/Object;Ljava/lang/Object;Ljava/lang/Object;)Ljava/lang/Object;, handle newInvokeSpecial net/minecraft/world/item/component/Consumable.<init>(FLnet/minecraft/world/item/ItemUseAnimation;Ljava/util/Optional;ZLjava/util/List;)V, methodType (Ljava/lang/Float;Lnet/minecraft/world/item/ItemUseAnimation;Ljava/util/Optional;Ljava/lang/Boolean;Ljava/util/List;)Lnet/minecraft/world/item/component/Consumable;]
    invokevirtual com/mojang/datafixers/Products$P5.apply (Lcom/mojang/datafixers/kinds/Applicative;Lcom/mojang/datafixers/util/Function5;)Lcom/mojang/datafixers/kinds/App;
    areturn
```

#### `CopperGolemStatueBlock.getStateForPlacement`

Tagged at `packages/block-behaviors/src/rules/javaPlacement.ts:781`.

```diff
  method net/minecraft/world/level/block/CopperGolemStatueBlock.getStateForPlacement(Lnet/minecraft/world/item/context/BlockPlaceContext;)Lnet/minecraft/world/level/block/state/BlockState;
    aload_1
-   invokevirtual net/minecraft/world/item/context/BlockPlaceContext.getLevel ()Lnet/minecraft/world/level/Level;
-   aload_1
-   invokevirtual net/minecraft/world/item/context/BlockPlaceContext.getClickedPos ()Lnet/minecraft/core/BlockPos;
-   invokevirtual net/minecraft/world/level/Level.getFluidState (Lnet/minecraft/core/BlockPos;)Lnet/minecraft/world/level/material/FluidState;
+   invokevirtual net/minecraft/world/item/context/BlockPlaceContext.getClickedFluidState ()Lnet/minecraft/world/level/material/FluidState;
    astore_2
    aload_0
…
    aload_2
    getstatic net/minecraft/world/level/material/Fluids.WATER Lnet/minecraft/world/level/material/FlowingFluid;
-   invokevirtual net/minecraft/world/level/material/FluidState.is (Ljava/lang/Object;)Z
+   invokevirtual net/minecraft/world/level/material/FluidState.isSourceOfType (Lnet/minecraft/world/level/material/Fluid;)Z
    invokestatic java/lang/Boolean.valueOf (Z)Ljava/lang/Boolean;
    invokevirtual net/minecraft/world/level/block/state/BlockState.setValue (Lnet/minecraft/world/level/block/state/properties/Property;Ljava/lang/Comparable;)Ljava/lang/Object;
```

#### `DefaultRedstoneWireEvaluator.updatePowerStrength`

Tagged at `packages/block-behaviors/src/families/redstone.ts:432`.

```diff
    invokevirtual java/lang/Integer.intValue ()I
    iload 6
-   if_icmpeq L72
+   if_icmpeq L74
    aload_1
    aload_2
…
    invokevirtual net/minecraft/world/level/Level.setBlock (Lnet/minecraft/core/BlockPos;Lnet/minecraft/world/level/block/state/BlockState;I)Z
    pop
-   invokestatic com/google/common/collect/Sets.newHashSet ()Ljava/util/HashSet;
+   new java/util/HashSet
+   dup
+   invokespecial java/util/HashSet.<init> ()V
    astore 7
    aload 7
…
    iload 10
    iload 9
-   if_icmpge L56
+   if_icmpge L58
    aload 8
    iload 10
…
    pop
    iinc 10 1
-   goto L41
+   goto L43
    aload 7
    invokeinterface java/util/Set.iterator ()Ljava/util/Iterator;
…
    aload 8
    invokeinterface java/util/Iterator.hasNext ()Z
-   ifeq L72
+   ifeq L74
    aload 8
    invokeinterface java/util/Iterator.next ()Ljava/lang/Object;
…
    getfield net/minecraft/world/level/redstone/DefaultRedstoneWireEvaluator.wireBlock Lnet/minecraft/world/level/block/RedstoneWireBlock;
    invokevirtual net/minecraft/world/level/Level.updateNeighborsAt (Lnet/minecraft/core/BlockPos;Lnet/minecraft/world/level/block/Block;)V
-   goto L59
+   goto L61
    return
  inlined net/minecraft/world/level/redstone/DefaultRedstoneWireEvaluator.calculateTargetStrength(Lnet/minecraft/world/level/Level;Lnet/minecraft/core/BlockPos;)I
```

#### `DesertPyramidStructure.afterPlace`

Tagged at `packages/prismarine/src/world/generators/datadriven/javaStructureScattered.ts:883`.

```diff
    dup
    aload 8
-   invokeinterface java/util/Set.stream ()Ljava/util/stream/Stream;
-   invokeinterface java/util/stream/Stream.toList ()Ljava/util/List;
    invokespecial it/unimi/dsi/fastutil/objects/ObjectArrayList.<init> (Ljava/util/Collection;)V
    astore 9
…
    aload 12
    invokeinterface java/util/Iterator.hasNext ()Z
-   ifeq L88
+   ifeq L86
    aload 12
    invokeinterface java/util/Iterator.next ()Ljava/lang/Object;
…
    astore 13
    iload 11
-   ifle L76
+   ifle L74
    iinc 11 -1
    aload 5
…
    aload 13
    invokestatic net/minecraft/world/level/levelgen/structure/structures/DesertPyramidStructure.placeSuspiciousSand (Lnet/minecraft/world/level/levelgen/structure/BoundingBox;Lnet/minecraft/world/level/WorldGenLevel;Lnet/minecraft/core/BlockPos;)V
-   goto L87
+   goto L85
    aload 5
    aload 13
    invokevirtual net/minecraft/world/level/levelgen/structure/BoundingBox.isInside (Lnet/minecraft/core/Vec3i;)Z
-   ifeq L87
+   ifeq L85
    aload_1
    aload 13
…
    invokeinterface net/minecraft/world/level/WorldGenLevel.setBlock (Lnet/minecraft/core/BlockPos;Lnet/minecraft/world/level/block/state/BlockState;I)Z
    pop
-   goto L61
+   goto L59
    return
  inlined net/minecraft/world/level/levelgen/structure/structures/DesertPyramidStructure.placeSuspiciousSand(Lnet/minecraft/world/level/levelgen/structure/BoundingBox;Lnet/minecraft/world/level/WorldGenLevel;Lnet/minecraft/core/BlockPos;)V
```

#### `DoublePlantBlock.preventDropFromBottomPart`

Tagged at `packages/block-behaviors/src/rules/doublePlant.ts:29`.

```diff
    invokevirtual net/minecraft/world/level/block/state/BlockState.getFluidState ()Lnet/minecraft/world/level/material/FluidState;
    getstatic net/minecraft/world/level/material/Fluids.WATER Lnet/minecraft/world/level/material/FlowingFluid;
-   invokevirtual net/minecraft/world/level/material/FluidState.is (Ljava/lang/Object;)Z
+   invokevirtual net/minecraft/world/level/material/FluidState.isSourceOfType (Lnet/minecraft/world/level/material/Fluid;)Z
    ifeq L33
    getstatic net/minecraft/world/level/block/Blocks.WATER Lnet/minecraft/world/level/block/Block;
```

#### `DragonSittingScanningPhase.doServerTick`

Tagged at `packages/entity-goals/src/goals/dragonPhases.ts:878`.

```diff
    ldc2_w double -100
    ldc2_w double 100
-   invokestatic net/minecraft/util/Mth.clamp (DDD)D
+   invokestatic java/lang/Math.clamp (DDD)D
    dstore 11
    aload_0
```

#### `DriedGhastBlock.getStateForPlacement`

Tagged at `packages/block-behaviors/src/rules/javaPlacement.ts:785`.

```diff
  method net/minecraft/world/level/block/DriedGhastBlock.getStateForPlacement(Lnet/minecraft/world/item/context/BlockPlaceContext;)Lnet/minecraft/world/level/block/state/BlockState;
    aload_1
-   invokevirtual net/minecraft/world/item/context/BlockPlaceContext.getLevel ()Lnet/minecraft/world/level/Level;
-   aload_1
-   invokevirtual net/minecraft/world/item/context/BlockPlaceContext.getClickedPos ()Lnet/minecraft/core/BlockPos;
-   invokevirtual net/minecraft/world/level/Level.getFluidState (Lnet/minecraft/core/BlockPos;)Lnet/minecraft/world/level/material/FluidState;
+   invokevirtual net/minecraft/world/item/context/BlockPlaceContext.getClickedFluidState ()Lnet/minecraft/world/level/material/FluidState;
    astore_2
    aload_2
    getstatic net/minecraft/world/level/material/Fluids.WATER Lnet/minecraft/world/level/material/FlowingFluid;
-   invokevirtual net/minecraft/world/level/material/FluidState.is (Ljava/lang/Object;)Z
+   invokevirtual net/minecraft/world/level/material/FluidState.isSourceOfType (Lnet/minecraft/world/level/material/Fluid;)Z
    istore_3
    aload_0
```

#### `DyeColor.$VALUES`

Tagged at `packages/prismarine/src/item/dyeColors.ts:12`.

```diff
    iconst_0
    ldc string "white"
-   ldc int 16383998
-   getstatic net/minecraft/world/level/material/MapColor.SNOW Lnet/minecraft/world/level/material/MapColor;
-   getstatic net/minecraft/world/level/material/MapColor.TERRACOTTA_WHITE Lnet/minecraft/world/level/material/MapColor;
-   ldc int 15790320
-   ldc int 16777215
-   invokespecial net/minecraft/world/item/DyeColor.<init> (Ljava/lang/String;IILjava/lang/String;ILnet/minecraft/world/level/material/MapColor;Lnet/minecraft/world/level/material/MapColor;II)V
+   invokespecial net/minecraft/world/item/DyeColor.<init> (Ljava/lang/String;IILjava/lang/String;)V
    putstatic net/minecraft/world/item/DyeColor.WHITE Lnet/minecraft/world/item/DyeColor;
    new net/minecraft/world/item/DyeColor
…
    iconst_1
    ldc string "orange"
-   ldc int 16351261
-   getstatic net/minecraft/world/level/material/MapColor.COLOR_ORANGE Lnet/minecraft/world/level/material/MapColor;
-   getstatic net/minecraft/world/level/material/MapColor.TERRACOTTA_ORANGE Lnet/minecraft/world/level/material/MapColor;
-   ldc int 15435844
-   ldc int 16738335
-   invokespecial net/minecraft/world/item/DyeColor.<init> (Ljava/lang/String;IILjava/lang/String;ILnet/minecraft/world/level/material/MapColor;Lnet/minecraft/world/level/material/MapColor;II)V
+   invokespecial net/minecraft/world/item/DyeColor.<init> (Ljava/lang/String;IILjava/lang/String;)V
    putstatic net/minecraft/world/item/DyeColor.ORANGE Lnet/minecraft/world/item/DyeColor;
    new net/minecraft/world/item/DyeColor
…
    iconst_2
    ldc string "magenta"
-   ldc int 13061821
-   getstatic net/minecraft/world/level/material/MapColor.COLOR_MAGENTA Lnet/minecraft/world/level/material/MapColor;
-   getstatic net/minecraft/world/level/material/MapColor.TERRACOTTA_MAGENTA Lnet/minecraft/world/level/material/MapColor;
-   ldc int 12801229
-   ldc int 16711935
-   invokespecial net/minecraft/world/item/DyeColor.<init> (Ljava/lang/String;IILjava/lang/String;ILnet/minecraft/world/level/material/MapColor;Lnet/minecraft/world/level/material/MapColor;II)V
+   invokespecial net/minecraft/world/item/DyeColor.<init> (Ljava/lang/String;IILjava/lang/String;)V
    putstatic net/minecraft/world/item/DyeColor.MAGENTA Lnet/minecraft/world/item/DyeColor;
    new net/minecraft/world/item/DyeColor
…
    iconst_3
    ldc string "light_blue"
-   ldc int 3847130
-   getstatic net/minecraft/world/level/material/MapColor.COLOR_LIGHT_BLUE Lnet/minecraft/world/level/material/MapColor;
-   getstatic net/minecraft/world/level/material/MapColor.TERRACOTTA_LIGHT_BLUE Lnet/minecraft/world/level/material/MapColor;
-   ldc int 6719955
-   ldc int 10141901
-   invokespecial net/minecraft/world/item/DyeColor.<init> (Ljava/lang/String;IILjava/lang/String;ILnet/minecraft/world/level/material/MapColor;Lnet/minecraft/world/level/material/MapColor;II)V
+   invokespecial net/minecraft/world/item/DyeColor.<init> (Ljava/lang/String;IILjava/lang/String;)V
    putstatic net/minecraft/world/item/DyeColor.LIGHT_BLUE Lnet/minecraft/world/item/DyeColor;
    new net/minecraft/world/item/DyeColor
…
    iconst_4
    ldc string "yellow"
-   ldc int 16701501
-   getstatic net/minecraft/world/level/material/MapColor.COLOR_YELLOW Lnet/minecraft/world/level/material/MapColor;
-   getstatic net/minecraft/world/level/material/MapColor.TERRACOTTA_YELLOW Lnet/minecraft/world/level/material/MapColor;
-   ldc int 14602026
-   ldc int 16776960
-   invokespecial net/minecraft/world/item/DyeColor.<init> (Ljava/lang/String;IILjava/lang/String;ILnet/minecraft/world/level/material/MapColor;Lnet/minecraft/world/level/material/MapColor;II)V
+   invokespecial net/minecraft/world/item/DyeColor.<init> (Ljava/lang/String;IILjava/lang/String;)V
    putstatic net/minecraft/world/item/DyeColor.YELLOW Lnet/minecraft/world/item/DyeColor;
    new net/minecraft/world/item/DyeColor
…
```

215 more lines. `java:sources --list 'DyeColor.$VALUES'` prints the listing under each `--java`.

#### `DyeColor.BLACK`

Tagged at `packages/prismarine/src/entity/javaSpawnEvents.ts:165`.

```diff
    iconst_0
    ldc string "white"
-   ldc int 16383998
-   getstatic net/minecraft/world/level/material/MapColor.SNOW Lnet/minecraft/world/level/material/MapColor;
-   getstatic net/minecraft/world/level/material/MapColor.TERRACOTTA_WHITE Lnet/minecraft/world/level/material/MapColor;
-   ldc int 15790320
-   ldc int 16777215
-   invokespecial net/minecraft/world/item/DyeColor.<init> (Ljava/lang/String;IILjava/lang/String;ILnet/minecraft/world/level/material/MapColor;Lnet/minecraft/world/level/material/MapColor;II)V
+   invokespecial net/minecraft/world/item/DyeColor.<init> (Ljava/lang/String;IILjava/lang/String;)V
    putstatic net/minecraft/world/item/DyeColor.WHITE Lnet/minecraft/world/item/DyeColor;
    new net/minecraft/world/item/DyeColor
…
    iconst_1
    ldc string "orange"
-   ldc int 16351261
-   getstatic net/minecraft/world/level/material/MapColor.COLOR_ORANGE Lnet/minecraft/world/level/material/MapColor;
-   getstatic net/minecraft/world/level/material/MapColor.TERRACOTTA_ORANGE Lnet/minecraft/world/level/material/MapColor;
-   ldc int 15435844
-   ldc int 16738335
-   invokespecial net/minecraft/world/item/DyeColor.<init> (Ljava/lang/String;IILjava/lang/String;ILnet/minecraft/world/level/material/MapColor;Lnet/minecraft/world/level/material/MapColor;II)V
+   invokespecial net/minecraft/world/item/DyeColor.<init> (Ljava/lang/String;IILjava/lang/String;)V
    putstatic net/minecraft/world/item/DyeColor.ORANGE Lnet/minecraft/world/item/DyeColor;
    new net/minecraft/world/item/DyeColor
…
    iconst_2
    ldc string "magenta"
-   ldc int 13061821
-   getstatic net/minecraft/world/level/material/MapColor.COLOR_MAGENTA Lnet/minecraft/world/level/material/MapColor;
-   getstatic net/minecraft/world/level/material/MapColor.TERRACOTTA_MAGENTA Lnet/minecraft/world/level/material/MapColor;
-   ldc int 12801229
-   ldc int 16711935
-   invokespecial net/minecraft/world/item/DyeColor.<init> (Ljava/lang/String;IILjava/lang/String;ILnet/minecraft/world/level/material/MapColor;Lnet/minecraft/world/level/material/MapColor;II)V
+   invokespecial net/minecraft/world/item/DyeColor.<init> (Ljava/lang/String;IILjava/lang/String;)V
    putstatic net/minecraft/world/item/DyeColor.MAGENTA Lnet/minecraft/world/item/DyeColor;
    new net/minecraft/world/item/DyeColor
…
    iconst_3
    ldc string "light_blue"
-   ldc int 3847130
-   getstatic net/minecraft/world/level/material/MapColor.COLOR_LIGHT_BLUE Lnet/minecraft/world/level/material/MapColor;
-   getstatic net/minecraft/world/level/material/MapColor.TERRACOTTA_LIGHT_BLUE Lnet/minecraft/world/level/material/MapColor;
-   ldc int 6719955
-   ldc int 10141901
-   invokespecial net/minecraft/world/item/DyeColor.<init> (Ljava/lang/String;IILjava/lang/String;ILnet/minecraft/world/level/material/MapColor;Lnet/minecraft/world/level/material/MapColor;II)V
+   invokespecial net/minecraft/world/item/DyeColor.<init> (Ljava/lang/String;IILjava/lang/String;)V
    putstatic net/minecraft/world/item/DyeColor.LIGHT_BLUE Lnet/minecraft/world/item/DyeColor;
    new net/minecraft/world/item/DyeColor
…
    iconst_4
    ldc string "yellow"
-   ldc int 16701501
-   getstatic net/minecraft/world/level/material/MapColor.COLOR_YELLOW Lnet/minecraft/world/level/material/MapColor;
-   getstatic net/minecraft/world/level/material/MapColor.TERRACOTTA_YELLOW Lnet/minecraft/world/level/material/MapColor;
-   ldc int 14602026
-   ldc int 16776960
-   invokespecial net/minecraft/world/item/DyeColor.<init> (Ljava/lang/String;IILjava/lang/String;ILnet/minecraft/world/level/material/MapColor;Lnet/minecraft/world/level/material/MapColor;II)V
+   invokespecial net/minecraft/world/item/DyeColor.<init> (Ljava/lang/String;IILjava/lang/String;)V
    putstatic net/minecraft/world/item/DyeColor.YELLOW Lnet/minecraft/world/item/DyeColor;
    new net/minecraft/world/item/DyeColor
…
```

215 more lines. `java:sources --list 'DyeColor.BLACK'` prints the listing under each `--java`.

#### `DyeItem.tryApplyToSign`

Tagged at `packages/block-behaviors/src/rules/sign.ts:115`.

```diff
    astore 6
    aload 6
-   ifnull L24
+   ifnull L22
    aload_2
    aload 6
…
    aload_3
    invokevirtual net/minecraft/world/level/block/entity/SignBlockEntity.updateText (Ljava/util/function/UnaryOperator;Lnet/minecraft/world/level/block/entity/SignTextSlot;)Z
-   ifeq L24
+   ifeq L22
    aload_1
    aconst_null
…
    getstatic net/minecraft/sounds/SoundEvents.DYE_USE Lnet/minecraft/sounds/SoundEvent;
    getstatic net/minecraft/sounds/SoundSource.BLOCKS Lnet/minecraft/sounds/SoundSource;
-   fconst_1
-   fconst_1
-   invokevirtual net/minecraft/world/level/Level.playSound (Lnet/minecraft/world/entity/Entity;Lnet/minecraft/core/BlockPos;Lnet/minecraft/sounds/SoundEvent;Lnet/minecraft/sounds/SoundSource;FF)V
+   invokevirtual net/minecraft/world/level/Level.playSound (Lnet/minecraft/world/entity/Entity;Lnet/minecraft/core/BlockPos;Lnet/minecraft/sounds/SoundEvent;Lnet/minecraft/sounds/SoundSource;)V
    iconst_1
    ireturn
```

#### `EmptyMapItem.use`

Tagged at `packages/prismarine/src/item/actorPort.ts:521`.

```diff
    aload_2
    invokevirtual net/minecraft/world/entity/player/Player.getSoundSource ()Lnet/minecraft/sounds/SoundSource;
-   fconst_1
-   fconst_1
-   invokevirtual net/minecraft/server/level/ServerLevel.playSound (Lnet/minecraft/world/entity/Entity;Lnet/minecraft/world/entity/Entity;Lnet/minecraft/sounds/SoundEvent;Lnet/minecraft/sounds/SoundSource;FF)V
+   invokevirtual net/minecraft/server/level/ServerLevel.playSound (Lnet/minecraft/world/entity/Entity;Lnet/minecraft/world/entity/Entity;Lnet/minecraft/sounds/SoundEvent;Lnet/minecraft/sounds/SoundSource;)V
    aload 5
    aload_2
…
    aload 4
    invokevirtual net/minecraft/world/item/ItemStack.isEmpty ()Z
-   ifeq L48
+   ifeq L46
    getstatic net/minecraft/world/InteractionResult.SUCCESS Lnet/minecraft/world/InteractionResult$Success;
    aload 6
…
    invokevirtual net/minecraft/world/item/ItemStack.copy ()Lnet/minecraft/world/item/ItemStack;
    invokevirtual net/minecraft/world/entity/player/Inventory.add (Lnet/minecraft/world/item/ItemStack;)Z
-   ifne L60
+   ifne L58
    aload_2
    aload 6
```

#### `EnderChestBlock.getStateForPlacement`

Tagged at `packages/block-behaviors/src/rules/javaPlacement.ts:787`.

```diff
  method net/minecraft/world/level/block/EnderChestBlock.getStateForPlacement(Lnet/minecraft/world/item/context/BlockPlaceContext;)Lnet/minecraft/world/level/block/state/BlockState;
    aload_1
-   invokevirtual net/minecraft/world/item/context/BlockPlaceContext.getLevel ()Lnet/minecraft/world/level/Level;
-   aload_1
-   invokevirtual net/minecraft/world/item/context/BlockPlaceContext.getClickedPos ()Lnet/minecraft/core/BlockPos;
-   invokevirtual net/minecraft/world/level/Level.getFluidState (Lnet/minecraft/core/BlockPos;)Lnet/minecraft/world/level/material/FluidState;
+   invokevirtual net/minecraft/world/item/context/BlockPlaceContext.getClickedFluidState ()Lnet/minecraft/world/level/material/FluidState;
    astore_2
    aload_0
…
    aload_2
    getstatic net/minecraft/world/level/material/Fluids.WATER Lnet/minecraft/world/level/material/FlowingFluid;
-   invokevirtual net/minecraft/world/level/material/FluidState.is (Ljava/lang/Object;)Z
+   invokevirtual net/minecraft/world/level/material/FluidState.isSourceOfType (Lnet/minecraft/world/level/material/Fluid;)Z
    invokestatic java/lang/Boolean.valueOf (Z)Ljava/lang/Boolean;
    invokevirtual net/minecraft/world/level/block/state/BlockState.setValue (Lnet/minecraft/world/level/block/state/properties/Property;Ljava/lang/Comparable;)Ljava/lang/Object;
```

#### `EnderDragon.aiStep`

Tagged at `packages/entity-goals/src/goals/dragonPhases.ts:1018`, `packages/entity-goals/src/goals/dragonPhases.ts:1078`, `packages/entity-goals/src/goals/dragonPhases.ts:1117`.

```diff
    invokevirtual net/minecraft/world/entity/boss/enderdragon/phases/EnderDragonPhaseManager.getCurrentPhase ()Lnet/minecraft/world/entity/boss/enderdragon/phases/DragonPhaseInstance;
    invokeinterface net/minecraft/world/entity/boss/enderdragon/phases/DragonPhaseInstance.doClientTick ()V
-   goto L479
+   goto L476
    aload_0
    getfield net/minecraft/world/entity/boss/enderdragon/EnderDragon.phaseManager Lnet/minecraft/world/entity/boss/enderdragon/phases/EnderDragonPhaseManager;
…
    astore 5
    aload 5
-   ifnull L479
+   ifnull L476
    aload 5
    getfield net/minecraft/world/phys/Vec3.x D
…
    fload 14
    f2d
-   invokestatic net/minecraft/util/Mth.clamp (DDD)D
+   invokestatic java/lang/Math.clamp (DDD)D
    dstore 8
    aload_0
-   aload_0
-   invokevirtual net/minecraft/world/entity/boss/enderdragon/EnderDragon.getDeltaMovement ()Lnet/minecraft/world/phys/Vec3;
    dconst_0
    dload 8
-   ldc2_w double 0.01
+   ldc2_w double 0.1
    dmul
    dconst_0
-   invokevirtual net/minecraft/world/phys/Vec3.add (DDD)Lnet/minecraft/world/phys/Vec3;
-   invokevirtual net/minecraft/world/entity/boss/enderdragon/EnderDragon.setDeltaMovement (Lnet/minecraft/world/phys/Vec3;)V
+   invokevirtual net/minecraft/world/entity/boss/enderdragon/EnderDragon.addDeltaMovement (DDD)V
    aload_0
    aload_0
…
    ldc2_w double 0.000009999999747378752
    dcmpl
-   ifgt L373
+   ifgt L370
    dload 10
    invokestatic java/lang/Math.abs (D)D
    ldc2_w double 0.000009999999747378752
    dcmpl
-   ifle L413
+   ifle L410
    ldc float 180
    dload 6
…
    ldc float -50
    ldc float 50
-   invokestatic net/minecraft/util/Mth.clamp (FFF)F
+   invokestatic java/lang/Math.clamp (FFF)F
    fstore 20
    aload_0
…
    aload_0
    getfield net/minecraft/world/entity/boss/enderdragon/EnderDragon.inWall Z
-   ifeq L450
+   ifeq L447
    aload_0
    getstatic net/minecraft/world/entity/MoverType.SELF Lnet/minecraft/world/entity/MoverType;
```

103 more lines. `java:sources --list 'EnderDragon.aiStep'` prints the listing under each `--java`.

#### `EnderDragon.findPath`

Tagged at `packages/entity-goals/src/goals/dragonNodes.ts:233`.

```diff
    areturn
  inlined net/minecraft/world/entity/boss/enderdragon/EnderDragon.reconstructPath(Lnet/minecraft/world/level/pathfinder/Node;Lnet/minecraft/world/level/pathfinder/Node;)Lnet/minecraft/world/level/pathfinder/Path;
-   invokestatic com/google/common/collect/Lists.newArrayList ()Ljava/util/ArrayList;
+   new java/util/ArrayList
+   dup
+   invokespecial java/util/ArrayList.<init> ()V
    astore_3
    aload_2
…
    aload 4
    getfield net/minecraft/world/level/pathfinder/Node.cameFrom Lnet/minecraft/world/level/pathfinder/Node;
-   ifnull L19
+   ifnull L21
    aload 4
    getfield net/minecraft/world/level/pathfinder/Node.cameFrom Lnet/minecraft/world/level/pathfinder/Node;
…
    aload 4
    invokeinterface java/util/List.add (ILjava/lang/Object;)V
-   goto L8
+   goto L10
    new net/minecraft/world/level/pathfinder/Path
    dup
```

#### `Enderman.teleport(DDD)Z`

Tagged at `packages/prismarine/src/entity/data/EntityRuntime.ts:9738`.

```diff
    istore 8
    iload 8
-   ifeq L65
+   ifeq L61
    aload_0
    invokevirtual net/minecraft/world/entity/monster/Enderman.level ()Lnet/minecraft/world/level/Level;
…
    aload_0
    invokevirtual net/minecraft/world/entity/monster/Enderman.isSilent ()Z
-   ifne L65
+   ifne L61
    aload 7
    invokestatic net/minecraft/core/BlockPos.containing (Lnet/minecraft/core/Position;)Lnet/minecraft/core/BlockPos;
…
    aload_0
    invokevirtual net/minecraft/world/entity/monster/Enderman.getSoundSource ()Lnet/minecraft/sounds/SoundSource;
-   fconst_1
-   fconst_1
-   invokevirtual net/minecraft/world/level/Level.playSound (Lnet/minecraft/world/entity/Entity;DDDLnet/minecraft/sounds/SoundEvent;Lnet/minecraft/sounds/SoundSource;FF)V
+   invokevirtual net/minecraft/world/level/Level.playSound (Lnet/minecraft/world/entity/Entity;DDDLnet/minecraft/sounds/SoundEvent;Lnet/minecraft/sounds/SoundSource;)V
    aload_0
    getstatic net/minecraft/sounds/SoundEvents.ENDERMAN_TELEPORT Lnet/minecraft/sounds/SoundEvent;
-   fconst_1
-   fconst_1
-   invokevirtual net/minecraft/world/entity/monster/Enderman.playSound (Lnet/minecraft/sounds/SoundEvent;FF)V
+   invokevirtual net/minecraft/world/entity/monster/Enderman.playSound (Lnet/minecraft/sounds/SoundEvent;)V
    iload 8
    ireturn
```

#### `Entity.checkInsideBlocks(Lnet/minecraft/world/phys/Vec3;Lnet/minecraft/world/phys/Vec3;Lnet/minecraft/world/entity/InsideBlockEffectApplier$StepBasedCollector;Lit/unimi/dsi/fastutil/longs/LongSet;I)I`

Tagged at `packages/prismarine/src/world/SpawnPlacement.ts:89`, `packages/prismarine/src/world/World.ts:5086`.

```diff
    iconst_0
    istore 14
-   aload_0
    aload 12
    invokevirtual net/minecraft/world/level/block/state/BlockState.getFluidState ()Lnet/minecraft/world/level/material/FluidState;
+   astore 15
+   aload_0
+   aload 15
    aload 10
    aload 4
    aload 5
    invokevirtual net/minecraft/world/entity/Entity.collidedWithFluid (Lnet/minecraft/world/level/material/FluidState;Lnet/minecraft/core/BlockPos;Lnet/minecraft/world/phys/Vec3;Lnet/minecraft/world/phys/Vec3;)Z
-   istore 15
+   istore 16
    iload 14
-   ifne L72
-   iload 15
-   ifeq L77
+   ifne L74
+   iload 16
+   ifeq L79
    aload 6
    aload 10
    invokevirtual net/minecraft/core/BlockPos.asLong ()J
    invokeinterface it/unimi/dsi/fastutil/longs/LongSet.add (J)Z
-   ifne L79
+   ifne L81
    iconst_1
    ireturn
    iload 14
-   ifeq L133
+   ifeq L142
    iload 7
-   ifne L87
+   ifne L89
    aload 8
    aload 10
    invokevirtual net/minecraft/world/phys/AABB.intersects (Lnet/minecraft/core/BlockPos;)Z
-   ifeq L89
+   ifeq L91
    iconst_1
-   goto L90
+   goto L92
    iconst_0
-   istore 16
+   istore 17
    aload 9
    iload 11
…
    aload_0
    aload 9
-   iload 16
+   iload 17
    invokevirtual net/minecraft/world/level/block/state/BlockState.entityInside (Lnet/minecraft/world/level/Level;Lnet/minecraft/core/BlockPos;Lnet/minecraft/world/entity/Entity;Lnet/minecraft/world/entity/InsideBlockEffectApplier;Z)V
+   aload 13
+   aload 4
+   aload 5
+   aload 10
+   invokedynamic getAsBoolean (Lnet/minecraft/world/phys/shapes/VoxelShape;Lnet/minecraft/world/phys/Vec3;Lnet/minecraft/world/phys/Vec3;Lnet/minecraft/core/BlockPos;)Ljava/util/function/BooleanSupplier; java/lang/invoke/LambdaMetafactory.metafactory [methodType ()Z, handle invokeStatic net/minecraft/world/entity/Entity.lambda#1(Lnet/minecraft/world/phys/shapes/VoxelShape;Lnet/minecraft/world/phys/Vec3;Lnet/minecraft/world/phys/Vec3;Lnet/minecraft/core/BlockPos;)Z, methodType ()Z]
+   astore 18
```

96 more lines. `java:sources --list 'Entity.checkInsideBlocks(Lnet/minecraft/world/phys/Vec3;Lnet/minecraft/world/phys/Vec3;Lnet/minecraft/world/entity/InsideBlockEffectApplier$StepBasedCollector;Lit/unimi/dsi/fastutil/longs/LongSet;I)I'` prints the listing under each `--java`.

#### `Entity.move`

Tagged at `packages/prismarine/src/entity/data/collision.ts:445`, `packages/prismarine/src/entity/data/droppedItems.ts:489`.

```diff
  method net/minecraft/world/entity/Entity.move(Lnet/minecraft/world/entity/MoverType;Lnet/minecraft/world/phys/Vec3;)V
-   getstatic net/minecraft/SharedConstants.IS_RUNNING_IN_IDE Z
+   getstatic net/minecraft/util/DevUtil.IS_RUNNING_IN_IDE Z
    ifeq L15
    aload_1
…
    ldc string "Attempted to move entity on a logical side not permitted to simulate movement"
    invokespecial java/lang/IllegalStateException.<init> (Ljava/lang/String;)V
-   invokestatic net/minecraft/util/Util.pauseInIde (Ljava/lang/Throwable;)Ljava/lang/Throwable;
+   invokestatic net/minecraft/util/DevUtil.pauseInIde (Ljava/lang/Throwable;)Ljava/lang/Throwable;
    checkcast java/lang/IllegalStateException
    athrow
…
    ldc2_w double 1e-7
    dcmpg
-   ifge L175
-   aload_0
-   getfield net/minecraft/world/entity/Entity.fallDistance D
-   dconst_0
-   dcmpl
-   ifeq L153
-   dload 5
-   dconst_1
-   dcmpl
-   iflt L153
-   aload 4
-   invokevirtual net/minecraft/world/phys/Vec3.length ()D
-   ldc2_w double 8
-   invokestatic java/lang/Math.min (DD)D
-   dstore 7
-   aload_0
-   invokevirtual net/minecraft/world/entity/Entity.position ()Lnet/minecraft/world/phys/Vec3;
-   aload 4
-   invokevirtual net/minecraft/world/phys/Vec3.normalize ()Lnet/minecraft/world/phys/Vec3;
-   dload 7
-   invokevirtual net/minecraft/world/phys/Vec3.scale (D)Lnet/minecraft/world/phys/Vec3;
-   invokevirtual net/minecraft/world/phys/Vec3.add (Lnet/minecraft/world/phys/Vec3;)Lnet/minecraft/world/phys/Vec3;
-   astore 9
-   aload_0
-   invokevirtual net/minecraft/world/entity/Entity.level ()Lnet/minecraft/world/level/Level;
-   new net/minecraft/world/level/ClipContext
-   dup
-   aload_0
-   invokevirtual net/minecraft/world/entity/Entity.position ()Lnet/minecraft/world/phys/Vec3;
-   aload 9
-   getstatic net/minecraft/world/level/ClipContext$Block.FALLDAMAGE_RESETTING Lnet/minecraft/world/level/ClipContext$Block;
-   getstatic net/minecraft/world/level/ClipContext$Fluid.WATER Lnet/minecraft/world/level/ClipContext$Fluid;
-   aload_0
-   invokespecial net/minecraft/world/level/ClipContext.<init> (Lnet/minecraft/world/phys/Vec3;Lnet/minecraft/world/phys/Vec3;Lnet/minecraft/world/level/ClipContext$Block;Lnet/minecraft/world/level/ClipContext$Fluid;Lnet/minecraft/world/entity/Entity;)V
-   invokevirtual net/minecraft/world/level/Level.clip (Lnet/minecraft/world/level/ClipContext;)Lnet/minecraft/world/phys/BlockHitResult;
-   astore 10
-   aload 10
-   invokevirtual net/minecraft/world/phys/BlockHitResult.getType ()Lnet/minecraft/world/phys/HitResult$Type;
-   getstatic net/minecraft/world/phys/HitResult$Type.MISS Lnet/minecraft/world/phys/HitResult$Type;
-   if_acmpeq L153
-   aload_0
-   invokevirtual net/minecraft/world/entity/Entity.resetFallDistance ()V
+   ifge L134
    aload_0
    invokevirtual net/minecraft/world/entity/Entity.position ()Lnet/minecraft/world/phys/Vec3;
```

149 more lines. `java:sources --list 'Entity.move'` prints the listing under each `--java`.

#### `Entity.playStepSound`

Tagged at `packages/prismarine/src/editions/java/javaSounds.ts:83`.

```diff
  method net/minecraft/world/entity/Entity.playStepSound(Lnet/minecraft/core/BlockPos;Lnet/minecraft/world/level/block/state/BlockState;)V
    aload_2
-   invokevirtual net/minecraft/world/level/block/state/BlockState.getSoundType ()Lnet/minecraft/world/level/block/SoundType;
-   astore_3
    aload_0
+   invokevirtual net/minecraft/world/entity/Entity.level ()Lnet/minecraft/world/level/Level;
+   invokevirtual net/minecraft/world/level/block/state/BlockState.getSounds (Lnet/minecraft/world/level/LevelReader;)Lnet/minecraft/world/level/block/sounds/BlockSoundSet;
+   astore_3
    aload_3
-   invokevirtual net/minecraft/world/level/block/SoundType.getStepSound ()Lnet/minecraft/sounds/SoundEvent;
+   invokevirtual net/minecraft/world/level/block/sounds/BlockSoundSet.stepSound ()Ljava/util/Optional;
+   aload_0
    aload_3
-   invokevirtual net/minecraft/world/level/block/SoundType.getVolume ()F
+   invokedynamic accept (Lnet/minecraft/world/entity/Entity;Lnet/minecraft/world/level/block/sounds/BlockSoundSet;)Ljava/util/function/Consumer; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;)V, handle invokeVirtual net/minecraft/world/entity/Entity.lambda#0(Lnet/minecraft/world/level/block/sounds/BlockSoundSet;Lnet/minecraft/core/Holder;)V, methodType (Lnet/minecraft/core/Holder;)V]
+   invokevirtual java/util/Optional.ifPresent (Ljava/util/function/Consumer;)V
+   return
+ inlined net/minecraft/world/entity/Entity.lambda#0(Lnet/minecraft/world/level/block/sounds/BlockSoundSet;Lnet/minecraft/core/Holder;)V
+   aload_0
+   aload_2
+   aload_1
+   invokevirtual net/minecraft/world/level/block/sounds/BlockSoundSet.volume ()F
    ldc float 0.15000000596046448
    fmul
-   aload_3
-   invokevirtual net/minecraft/world/level/block/SoundType.getPitch ()F
-   invokevirtual net/minecraft/world/entity/Entity.playSound (Lnet/minecraft/sounds/SoundEvent;FF)V
+   aload_1
+   invokevirtual net/minecraft/world/level/block/sounds/BlockSoundSet.pitch ()F
+   invokevirtual net/minecraft/world/entity/Entity.playSound (Lnet/minecraft/core/Holder;FF)V
    return
```

#### `EquipmentSlot.SADDLE`

Tagged at `packages/prismarine/src/inventory/slotAddress.ts:123`.

```diff
    invokestatic java/util/List.of ([Ljava/lang/Object;)Ljava/util/List;
    putstatic net/minecraft/world/entity/EquipmentSlot.VALUES Ljava/util/List;
-   invokedynamic applyAsInt ()Ljava/util/function/ToIntFunction; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;)I, handle invokeStatic net/minecraft/world/entity/EquipmentSlot.lambda#0(Lnet/minecraft/world/entity/EquipmentSlot;)I, methodType (Lnet/minecraft/world/entity/EquipmentSlot;)I]
-   invokestatic net/minecraft/world/entity/EquipmentSlot.values ()[Lnet/minecraft/world/entity/EquipmentSlot;
-   getstatic net/minecraft/util/ByIdMap$OutOfBoundsStrategy.ZERO Lnet/minecraft/util/ByIdMap$OutOfBoundsStrategy;
-   invokestatic net/minecraft/util/ByIdMap.continuous (Ljava/util/function/ToIntFunction;[Ljava/lang/Object;Lnet/minecraft/util/ByIdMap$OutOfBoundsStrategy;)Ljava/util/function/IntFunction;
-   putstatic net/minecraft/world/entity/EquipmentSlot.BY_ID Ljava/util/function/IntFunction;
    invokedynamic get ()Ljava/util/function/Supplier; java/lang/invoke/LambdaMetafactory.metafactory [methodType ()Ljava/lang/Object;, handle invokeStatic net/minecraft/world/entity/EquipmentSlot.values()[Lnet/minecraft/world/entity/EquipmentSlot;, methodType ()[Lnet/minecraft/world/entity/EquipmentSlot;]
    invokestatic net/minecraft/util/StringRepresentable.fromEnum (Ljava/util/function/Supplier;)Lnet/minecraft/util/StringRepresentable$EnumCodec;
    putstatic net/minecraft/world/entity/EquipmentSlot.CODEC Lnet/minecraft/util/StringRepresentable$EnumCodec;
-   getstatic net/minecraft/world/entity/EquipmentSlot.BY_ID Ljava/util/function/IntFunction;
-   invokedynamic applyAsInt ()Ljava/util/function/ToIntFunction; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;)I, handle invokeStatic net/minecraft/world/entity/EquipmentSlot.lambda#1(Lnet/minecraft/world/entity/EquipmentSlot;)I, methodType (Lnet/minecraft/world/entity/EquipmentSlot;)I]
-   invokestatic net/minecraft/network/codec/ByteBufCodecs.idMapper (Ljava/util/function/IntFunction;Ljava/util/function/ToIntFunction;)Lnet/minecraft/network/codec/StreamCodec;
+   ldc class net/minecraft/world/entity/EquipmentSlot
+   invokedynamic applyAsInt ()Ljava/util/function/ToIntFunction; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;)I, handle invokeStatic net/minecraft/world/entity/EquipmentSlot.lambda#0(Lnet/minecraft/world/entity/EquipmentSlot;)I, methodType (Lnet/minecraft/world/entity/EquipmentSlot;)I]
+   invokestatic net/minecraft/network/codec/ByteBufCodecs.enumCodec (Ljava/lang/Class;Ljava/util/function/ToIntFunction;)Lnet/minecraft/network/codec/EnumStreamCodec;
    putstatic net/minecraft/world/entity/EquipmentSlot.STREAM_CODEC Lnet/minecraft/network/codec/StreamCodec;
    return
…
    getfield net/minecraft/world/entity/EquipmentSlot.id I
    ireturn
- inlined net/minecraft/world/entity/EquipmentSlot.lambda#1(Lnet/minecraft/world/entity/EquipmentSlot;)I
-   aload_0
-   getfield net/minecraft/world/entity/EquipmentSlot.id I
-   ireturn
```

#### `EquipmentSlot.STREAM_CODEC`

Tagged at `packages/protocol/src/java/packet/itemBehavior.ts:106`.

```diff
    invokestatic java/util/List.of ([Ljava/lang/Object;)Ljava/util/List;
    putstatic net/minecraft/world/entity/EquipmentSlot.VALUES Ljava/util/List;
-   invokedynamic applyAsInt ()Ljava/util/function/ToIntFunction; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;)I, handle invokeStatic net/minecraft/world/entity/EquipmentSlot.lambda#0(Lnet/minecraft/world/entity/EquipmentSlot;)I, methodType (Lnet/minecraft/world/entity/EquipmentSlot;)I]
-   invokestatic net/minecraft/world/entity/EquipmentSlot.values ()[Lnet/minecraft/world/entity/EquipmentSlot;
-   getstatic net/minecraft/util/ByIdMap$OutOfBoundsStrategy.ZERO Lnet/minecraft/util/ByIdMap$OutOfBoundsStrategy;
-   invokestatic net/minecraft/util/ByIdMap.continuous (Ljava/util/function/ToIntFunction;[Ljava/lang/Object;Lnet/minecraft/util/ByIdMap$OutOfBoundsStrategy;)Ljava/util/function/IntFunction;
-   putstatic net/minecraft/world/entity/EquipmentSlot.BY_ID Ljava/util/function/IntFunction;
    invokedynamic get ()Ljava/util/function/Supplier; java/lang/invoke/LambdaMetafactory.metafactory [methodType ()Ljava/lang/Object;, handle invokeStatic net/minecraft/world/entity/EquipmentSlot.values()[Lnet/minecraft/world/entity/EquipmentSlot;, methodType ()[Lnet/minecraft/world/entity/EquipmentSlot;]
    invokestatic net/minecraft/util/StringRepresentable.fromEnum (Ljava/util/function/Supplier;)Lnet/minecraft/util/StringRepresentable$EnumCodec;
    putstatic net/minecraft/world/entity/EquipmentSlot.CODEC Lnet/minecraft/util/StringRepresentable$EnumCodec;
-   getstatic net/minecraft/world/entity/EquipmentSlot.BY_ID Ljava/util/function/IntFunction;
-   invokedynamic applyAsInt ()Ljava/util/function/ToIntFunction; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;)I, handle invokeStatic net/minecraft/world/entity/EquipmentSlot.lambda#1(Lnet/minecraft/world/entity/EquipmentSlot;)I, methodType (Lnet/minecraft/world/entity/EquipmentSlot;)I]
-   invokestatic net/minecraft/network/codec/ByteBufCodecs.idMapper (Ljava/util/function/IntFunction;Ljava/util/function/ToIntFunction;)Lnet/minecraft/network/codec/StreamCodec;
+   ldc class net/minecraft/world/entity/EquipmentSlot
+   invokedynamic applyAsInt ()Ljava/util/function/ToIntFunction; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;)I, handle invokeStatic net/minecraft/world/entity/EquipmentSlot.lambda#0(Lnet/minecraft/world/entity/EquipmentSlot;)I, methodType (Lnet/minecraft/world/entity/EquipmentSlot;)I]
+   invokestatic net/minecraft/network/codec/ByteBufCodecs.enumCodec (Ljava/lang/Class;Ljava/util/function/ToIntFunction;)Lnet/minecraft/network/codec/EnumStreamCodec;
    putstatic net/minecraft/world/entity/EquipmentSlot.STREAM_CODEC Lnet/minecraft/network/codec/StreamCodec;
    return
…
    getfield net/minecraft/world/entity/EquipmentSlot.id I
    ireturn
- inlined net/minecraft/world/entity/EquipmentSlot.lambda#1(Lnet/minecraft/world/entity/EquipmentSlot;)I
-   aload_0
-   getfield net/minecraft/world/entity/EquipmentSlot.id I
-   ireturn
```

#### `Equippable.STREAM_CODEC`

Tagged at `packages/protocol/src/java/packet/itemBehavior.ts:387`.

```diff
    invokedynamic apply ()Ljava/util/function/Function; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;)Ljava/lang/Object;, handle invokeVirtual net/minecraft/world/item/equipment/Equippable.slot()Lnet/minecraft/world/entity/EquipmentSlot;, methodType (Lnet/minecraft/world/item/equipment/Equippable;)Lnet/minecraft/world/entity/EquipmentSlot;]
    getstatic net/minecraft/sounds/SoundEvent.STREAM_CODEC Lnet/minecraft/network/codec/StreamCodec;
-   invokedynamic apply ()Ljava/util/function/Function; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;)Ljava/lang/Object;, handle invokeVirtual net/minecraft/world/item/equipment/Equippable.equipSound()Lnet/minecraft/core/Holder;, methodType (Lnet/minecraft/world/item/equipment/Equippable;)Lnet/minecraft/core/Holder;]
+   invokedynamic apply ()Lnet/minecraft/network/codec/StreamCodec$CodecOperation; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Lnet/minecraft/network/codec/StreamCodec;)Lnet/minecraft/network/codec/StreamCodec;, handle invokeStatic net/minecraft/network/codec/ByteBufCodecs.optional(Lnet/minecraft/network/codec/StreamCodec;)Lnet/minecraft/network/codec/StreamCodec;, methodType (Lnet/minecraft/network/codec/StreamCodec;)Lnet/minecraft/network/codec/StreamCodec;]
+   invokeinterface net/minecraft/network/codec/StreamCodec.apply (Lnet/minecraft/network/codec/StreamCodec$CodecOperation;)Lnet/minecraft/network/codec/StreamCodec;
+   invokedynamic apply ()Ljava/util/function/Function; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;)Ljava/lang/Object;, handle invokeVirtual net/minecraft/world/item/equipment/Equippable.equipSound()Ljava/util/Optional;, methodType (Lnet/minecraft/world/item/equipment/Equippable;)Ljava/util/Optional;]
    getstatic net/minecraft/world/item/equipment/EquipmentAssets.ROOT_ID Lnet/minecraft/resources/ResourceKey;
    invokestatic net/minecraft/resources/ResourceKey.streamCodec (Lnet/minecraft/resources/ResourceKey;)Lnet/minecraft/network/codec/StreamCodec;
…
    invokedynamic apply ()Ljava/util/function/Function; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;)Ljava/lang/Object;, handle invokeVirtual net/minecraft/world/item/equipment/Equippable.canBeSheared()Z, methodType (Lnet/minecraft/world/item/equipment/Equippable;)Ljava/lang/Boolean;]
    getstatic net/minecraft/sounds/SoundEvent.STREAM_CODEC Lnet/minecraft/network/codec/StreamCodec;
-   invokedynamic apply ()Ljava/util/function/Function; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;)Ljava/lang/Object;, handle invokeVirtual net/minecraft/world/item/equipment/Equippable.shearingSound()Lnet/minecraft/core/Holder;, methodType (Lnet/minecraft/world/item/equipment/Equippable;)Lnet/minecraft/core/Holder;]
-   invokedynamic apply ()Lcom/mojang/datafixers/util/Function11; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;Ljava/lang/Object;Ljava/lang/Object;Ljava/lang/Object;Ljava/lang/Object;Ljava/lang/Object;Ljava/lang/Object;Ljava/lang/Object;Ljava/lang/Object;Ljava/lang/Object;Ljava/lang/Object;)Ljava/lang/Object;, handle newInvokeSpecial net/minecraft/world/item/equipment/Equippable.<init>(Lnet/minecraft/world/entity/EquipmentSlot;Lnet/minecraft/core/Holder;Ljava/util/Optional;Ljava/util/Optional;Ljava/util/Optional;ZZZZZLnet/minecraft/core/Holder;)V, methodType (Lnet/minecraft/world/entity/EquipmentSlot;Lnet/minecraft/core/Holder;Ljava/util/Optional;Ljava/util/Optional;Ljava/util/Optional;Ljava/lang/Boolean;Ljava/lang/Boolean;Ljava/lang/Boolean;Ljava/lang/Boolean;Ljava/lang/Boolean;Lnet/minecraft/core/Holder;)Lnet/minecraft/world/item/equipment/Equippable;]
+   invokedynamic apply ()Lnet/minecraft/network/codec/StreamCodec$CodecOperation; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Lnet/minecraft/network/codec/StreamCodec;)Lnet/minecraft/network/codec/StreamCodec;, handle invokeStatic net/minecraft/network/codec/ByteBufCodecs.optional(Lnet/minecraft/network/codec/StreamCodec;)Lnet/minecraft/network/codec/StreamCodec;, methodType (Lnet/minecraft/network/codec/StreamCodec;)Lnet/minecraft/network/codec/StreamCodec;]
+   invokeinterface net/minecraft/network/codec/StreamCodec.apply (Lnet/minecraft/network/codec/StreamCodec$CodecOperation;)Lnet/minecraft/network/codec/StreamCodec;
+   invokedynamic apply ()Ljava/util/function/Function; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;)Ljava/lang/Object;, handle invokeVirtual net/minecraft/world/item/equipment/Equippable.shearingSound()Ljava/util/Optional;, methodType (Lnet/minecraft/world/item/equipment/Equippable;)Ljava/util/Optional;]
+   invokedynamic apply ()Lcom/mojang/datafixers/util/Function11; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;Ljava/lang/Object;Ljava/lang/Object;Ljava/lang/Object;Ljava/lang/Object;Ljava/lang/Object;Ljava/lang/Object;Ljava/lang/Object;Ljava/lang/Object;Ljava/lang/Object;Ljava/lang/Object;)Ljava/lang/Object;, handle newInvokeSpecial net/minecraft/world/item/equipment/Equippable.<init>(Lnet/minecraft/world/entity/EquipmentSlot;Ljava/util/Optional;Ljava/util/Optional;Ljava/util/Optional;Ljava/util/Optional;ZZZZZLjava/util/Optional;)V, methodType (Lnet/minecraft/world/entity/EquipmentSlot;Ljava/util/Optional;Ljava/util/Optional;Ljava/util/Optional;Ljava/util/Optional;Ljava/lang/Boolean;Ljava/lang/Boolean;Ljava/lang/Boolean;Ljava/lang/Boolean;Ljava/lang/Boolean;Ljava/util/Optional;)Lnet/minecraft/world/item/equipment/Equippable;]
    invokestatic net/minecraft/network/codec/StreamCodec.composite (Lnet/minecraft/network/codec/StreamCodec;Ljava/util/function/Function;Lnet/minecraft/network/codec/StreamCodec;Ljava/util/function/Function;Lnet/minecraft/network/codec/StreamCodec;Ljava/util/function/Function;Lnet/minecraft/network/codec/StreamCodec;Ljava/util/function/Function;Lnet/minecraft/network/codec/StreamCodec;Ljava/util/function/Function;Lnet/minecraft/network/codec/StreamCodec;Ljava/util/function/Function;Lnet/minecraft/network/codec/StreamCodec;Ljava/util/function/Function;Lnet/minecraft/network/codec/StreamCodec;Ljava/util/function/Function;Lnet/minecraft/network/codec/StreamCodec;Ljava/util/function/Function;Lnet/minecraft/network/codec/StreamCodec;Ljava/util/function/Function;Lnet/minecraft/network/codec/StreamCodec;Ljava/util/function/Function;Lcom/mojang/datafixers/util/Function11;)Lnet/minecraft/network/codec/StreamCodec;
    putstatic net/minecraft/world/item/equipment/Equippable.STREAM_CODEC Lnet/minecraft/network/codec/StreamCodec;
…
    getstatic net/minecraft/sounds/SoundEvent.CODEC Lcom/mojang/serialization/Codec;
    ldc string "equip_sound"
-   getstatic net/minecraft/sounds/SoundEvents.ARMOR_EQUIP_GENERIC Lnet/minecraft/core/Holder;
-   invokeinterface com/mojang/serialization/Codec.optionalFieldOf (Ljava/lang/String;Ljava/lang/Object;)Lcom/mojang/serialization/MapCodec;
-   invokedynamic apply ()Ljava/util/function/Function; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;)Ljava/lang/Object;, handle invokeVirtual net/minecraft/world/item/equipment/Equippable.equipSound()Lnet/minecraft/core/Holder;, methodType (Lnet/minecraft/world/item/equipment/Equippable;)Lnet/minecraft/core/Holder;]
+   invokeinterface com/mojang/serialization/Codec.optionalFieldOf (Ljava/lang/String;)Lcom/mojang/serialization/MapCodec;
+   invokedynamic apply ()Ljava/util/function/Function; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;)Ljava/lang/Object;, handle invokeVirtual net/minecraft/world/item/equipment/Equippable.equipSound()Ljava/util/Optional;, methodType (Lnet/minecraft/world/item/equipment/Equippable;)Ljava/util/Optional;]
    invokevirtual com/mojang/serialization/MapCodec.forGetter (Ljava/util/function/Function;)Lcom/mojang/serialization/codecs/RecordCodecBuilder;
    getstatic net/minecraft/world/item/equipment/EquipmentAssets.ROOT_ID Lnet/minecraft/resources/ResourceKey;
…
    getstatic net/minecraft/sounds/SoundEvent.CODEC Lcom/mojang/serialization/Codec;
    ldc string "shearing_sound"
-   getstatic net/minecraft/core/registries/BuiltInRegistries.SOUND_EVENT Lnet/minecraft/core/Registry;
-   getstatic net/minecraft/sounds/SoundEvents.SHEARS_SNIP Lnet/minecraft/sounds/SoundEvent;
-   invokeinterface net/minecraft/core/Registry.wrapAsHolder (Ljava/lang/Object;)Lnet/minecraft/core/Holder;
-   invokeinterface com/mojang/serialization/Codec.optionalFieldOf (Ljava/lang/String;Ljava/lang/Object;)Lcom/mojang/serialization/MapCodec;
-   invokedynamic apply ()Ljava/util/function/Function; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;)Ljava/lang/Object;, handle invokeVirtual net/minecraft/world/item/equipment/Equippable.shearingSound()Lnet/minecraft/core/Holder;, methodType (Lnet/minecraft/world/item/equipment/Equippable;)Lnet/minecraft/core/Holder;]
+   invokeinterface com/mojang/serialization/Codec.optionalFieldOf (Ljava/lang/String;)Lcom/mojang/serialization/MapCodec;
+   invokedynamic apply ()Ljava/util/function/Function; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;)Ljava/lang/Object;, handle invokeVirtual net/minecraft/world/item/equipment/Equippable.shearingSound()Ljava/util/Optional;, methodType (Lnet/minecraft/world/item/equipment/Equippable;)Ljava/util/Optional;]
    invokevirtual com/mojang/serialization/MapCodec.forGetter (Ljava/util/function/Function;)Lcom/mojang/serialization/codecs/RecordCodecBuilder;
    invokevirtual com/mojang/serialization/codecs/RecordCodecBuilder$Instance.group (Lcom/mojang/datafixers/kinds/App;Lcom/mojang/datafixers/kinds/App;Lcom/mojang/datafixers/kinds/App;Lcom/mojang/datafixers/kinds/App;Lcom/mojang/datafixers/kinds/App;Lcom/mojang/datafixers/kinds/App;Lcom/mojang/datafixers/kinds/App;Lcom/mojang/datafixers/kinds/App;Lcom/mojang/datafixers/kinds/App;Lcom/mojang/datafixers/kinds/App;Lcom/mojang/datafixers/kinds/App;)Lcom/mojang/datafixers/Products$P11;
    aload_0
-   invokedynamic apply ()Lcom/mojang/datafixers/util/Function11; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;Ljava/lang/Object;Ljava/lang/Object;Ljava/lang/Object;Ljava/lang/Object;Ljava/lang/Object;Ljava/lang/Object;Ljava/lang/Object;Ljava/lang/Object;Ljava/lang/Object;Ljava/lang/Object;)Ljava/lang/Object;, handle newInvokeSpecial net/minecraft/world/item/equipment/Equippable.<init>(Lnet/minecraft/world/entity/EquipmentSlot;Lnet/minecraft/core/Holder;Ljava/util/Optional;Ljava/util/Optional;Ljava/util/Optional;ZZZZZLnet/minecraft/core/Holder;)V, methodType (Lnet/minecraft/world/entity/EquipmentSlot;Lnet/minecraft/core/Holder;Ljava/util/Optional;Ljava/util/Optional;Ljava/util/Optional;Ljava/lang/Boolean;Ljava/lang/Boolean;Ljava/lang/Boolean;Ljava/lang/Boolean;Ljava/lang/Boolean;Lnet/minecraft/core/Holder;)Lnet/minecraft/world/item/equipment/Equippable;]
+   invokedynamic apply ()Lcom/mojang/datafixers/util/Function11; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;Ljava/lang/Object;Ljava/lang/Object;Ljava/lang/Object;Ljava/lang/Object;Ljava/lang/Object;Ljava/lang/Object;Ljava/lang/Object;Ljava/lang/Object;Ljava/lang/Object;Ljava/lang/Object;)Ljava/lang/Object;, handle newInvokeSpecial net/minecraft/world/item/equipment/Equippable.<init>(Lnet/minecraft/world/entity/EquipmentSlot;Ljava/util/Optional;Ljava/util/Optional;Ljava/util/Optional;Ljava/util/Optional;ZZZZZLjava/util/Optional;)V, methodType (Lnet/minecraft/world/entity/EquipmentSlot;Ljava/util/Optional;Ljava/util/Optional;Ljava/util/Optional;Ljava/util/Optional;Ljava/lang/Boolean;Ljava/lang/Boolean;Ljava/lang/Boolean;Ljava/lang/Boolean;Ljava/lang/Boolean;Ljava/util/Optional;)Lnet/minecraft/world/item/equipment/Equippable;]
    invokevirtual com/mojang/datafixers/Products$P11.apply (Lcom/mojang/datafixers/kinds/Applicative;Lcom/mojang/datafixers/util/Function11;)Lcom/mojang/datafixers/kinds/App;
    areturn
```

#### `EyeOfEnder.tick`

Tagged at `packages/prismarine/src/entity/data/eyeOfEnderSignals.ts:267`.

```diff
    invokevirtual net/minecraft/world/entity/projectile/EyeOfEnder.level ()Lnet/minecraft/world/level/Level;
    invokevirtual net/minecraft/world/level/Level.isClientSide ()Z
-   ifne L95
+   ifne L93
    aload_0
    dup
…
    getfield net/minecraft/world/entity/projectile/EyeOfEnder.life I
    bipush 80
-   if_icmple L95
+   if_icmple L93
    aload_0
    invokevirtual net/minecraft/world/entity/projectile/EyeOfEnder.level ()Lnet/minecraft/world/level/Level;
    invokevirtual net/minecraft/world/level/Level.isClientSide ()Z
-   ifne L95
+   ifne L93
    aload_0
    getstatic net/minecraft/sounds/SoundEvents.ENDER_EYE_DEATH Lnet/minecraft/sounds/SoundEvent;
-   fconst_1
-   fconst_1
-   invokevirtual net/minecraft/world/entity/projectile/EyeOfEnder.playSound (Lnet/minecraft/sounds/SoundEvent;FF)V
+   invokevirtual net/minecraft/world/entity/projectile/EyeOfEnder.playSound (Lnet/minecraft/sounds/SoundEvent;)V
    aload_0
    invokevirtual net/minecraft/world/entity/projectile/EyeOfEnder.discard ()V
    aload_0
    getfield net/minecraft/world/entity/projectile/EyeOfEnder.surviveAfterDeath Z
-   ifeq L88
+   ifeq L86
    aload_0
    invokevirtual net/minecraft/world/entity/projectile/EyeOfEnder.level ()Lnet/minecraft/world/level/Level;
…
    invokevirtual net/minecraft/world/level/Level.addFreshEntity (Lnet/minecraft/world/entity/Entity;)Z
    pop
-   goto L95
+   goto L93
    aload_0
    invokevirtual net/minecraft/world/entity/projectile/EyeOfEnder.level ()Lnet/minecraft/world/level/Level;
```

#### `FallingBlockEntity.tick`

Tagged at `packages/prismarine/src/entity/data/EntityRuntime.ts:9303`.

```diff
    invokevirtual net/minecraft/world/level/Level.getFluidState (Lnet/minecraft/core/BlockPos;)Lnet/minecraft/world/level/material/FluidState;
    getstatic net/minecraft/world/level/material/Fluids.WATER Lnet/minecraft/world/level/material/FlowingFluid;
-   invokevirtual net/minecraft/world/level/material/FluidState.is (Ljava/lang/Object;)Z
+   invokevirtual net/minecraft/world/level/material/FluidState.isSourceOfType (Lnet/minecraft/world/level/material/Fluid;)Z
    ifeq L202
    aload_0
…
    aload 13
    aload 14
-   invokestatic net/minecraft/world/level/storage/TagValueOutput.createWithContext (Lnet/minecraft/util/ProblemReporter;Lnet/minecraft/core/HolderLookup$Provider;)Lnet/minecraft/world/level/storage/TagValueOutput;
+   invokestatic net/minecraft/world/level/storage/TagValueOutput.createWithContext (Lnet/minecraft/util/ProblemReporter;Lnet/minecraft/core/HolderGetter$Provider;)Lnet/minecraft/world/level/storage/TagValueOutput;
    astore 15
    aload 12
…
    aload 14
    aload 16
-   invokestatic net/minecraft/world/level/storage/TagValueInput.create (Lnet/minecraft/util/ProblemReporter;Lnet/minecraft/core/HolderLookup$Provider;Lnet/minecraft/nbt/CompoundTag;)Lnet/minecraft/world/level/storage/ValueInput;
+   invokestatic net/minecraft/world/level/storage/TagValueInput.create (Lnet/minecraft/util/ProblemReporter;Lnet/minecraft/core/HolderGetter$Provider;Lnet/minecraft/nbt/CompoundTag;)Lnet/minecraft/world/level/storage/ValueInput;
    invokevirtual net/minecraft/world/level/block/entity/BlockEntity.loadWithComponents (Lnet/minecraft/world/level/storage/ValueInput;)V
    aload 13
```

#### `FireworkExplosion$Shape.$VALUES`

Tagged at `packages/prismarine/src/item/componentTags.ts:31`.

```diff
    invokestatic net/minecraft/world/item/component/FireworkExplosion$Shape.$values ()[Lnet/minecraft/world/item/component/FireworkExplosion$Shape;
    putstatic net/minecraft/world/item/component/FireworkExplosion$Shape.$VALUES [Lnet/minecraft/world/item/component/FireworkExplosion$Shape;
-   invokedynamic applyAsInt ()Ljava/util/function/ToIntFunction; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;)I, handle invokeVirtual net/minecraft/world/item/component/FireworkExplosion$Shape.getId()I, methodType (Lnet/minecraft/world/item/component/FireworkExplosion$Shape;)I]
-   invokestatic net/minecraft/world/item/component/FireworkExplosion$Shape.values ()[Lnet/minecraft/world/item/component/FireworkExplosion$Shape;
-   getstatic net/minecraft/util/ByIdMap$OutOfBoundsStrategy.ZERO Lnet/minecraft/util/ByIdMap$OutOfBoundsStrategy;
-   invokestatic net/minecraft/util/ByIdMap.continuous (Ljava/util/function/ToIntFunction;[Ljava/lang/Object;Lnet/minecraft/util/ByIdMap$OutOfBoundsStrategy;)Ljava/util/function/IntFunction;
-   putstatic net/minecraft/world/item/component/FireworkExplosion$Shape.BY_ID Ljava/util/function/IntFunction;
-   getstatic net/minecraft/world/item/component/FireworkExplosion$Shape.BY_ID Ljava/util/function/IntFunction;
+   ldc class net/minecraft/world/item/component/FireworkExplosion$Shape
    invokedynamic applyAsInt ()Ljava/util/function/ToIntFunction; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;)I, handle invokeVirtual net/minecraft/world/item/component/FireworkExplosion$Shape.getId()I, methodType (Lnet/minecraft/world/item/component/FireworkExplosion$Shape;)I]
-   invokestatic net/minecraft/network/codec/ByteBufCodecs.idMapper (Ljava/util/function/IntFunction;Ljava/util/function/ToIntFunction;)Lnet/minecraft/network/codec/StreamCodec;
+   invokestatic net/minecraft/network/codec/ByteBufCodecs.enumCodec (Ljava/lang/Class;Ljava/util/function/ToIntFunction;)Lnet/minecraft/network/codec/EnumStreamCodec;
    putstatic net/minecraft/world/item/component/FireworkExplosion$Shape.STREAM_CODEC Lnet/minecraft/network/codec/StreamCodec;
    invokedynamic get ()Ljava/util/function/Supplier; java/lang/invoke/LambdaMetafactory.metafactory [methodType ()Ljava/lang/Object;, handle invokeStatic net/minecraft/world/item/component/FireworkExplosion$Shape.values()[Lnet/minecraft/world/item/component/FireworkExplosion$Shape;, methodType ()[Lnet/minecraft/world/item/component/FireworkExplosion$Shape;]
```

#### `FireworkRocketEntity.tick`

Tagged at `packages/prismarine/src/entity/data/fireworkRockets.ts:264`.

```diff
    aload_0
    invokevirtual net/minecraft/world/entity/projectile/FireworkRocketEntity.isAttachedToEntity ()Z
-   ifeq L121
+   ifeq L119
    aload_0
    getfield net/minecraft/world/entity/projectile/FireworkRocketEntity.attachedToEntity Lnet/minecraft/world/entity/LivingEntity;
…
    aload_0
    getfield net/minecraft/world/entity/projectile/FireworkRocketEntity.attachedToEntity Lnet/minecraft/world/entity/LivingEntity;
-   ifnull L115
+   ifnull L113
    aload_0
    getfield net/minecraft/world/entity/projectile/FireworkRocketEntity.attachedToEntity Lnet/minecraft/world/entity/LivingEntity;
    invokevirtual net/minecraft/world/entity/LivingEntity.isFallFlying ()Z
-   ifeq L88
+   ifeq L86
    aload_0
    getfield net/minecraft/world/entity/projectile/FireworkRocketEntity.attachedToEntity Lnet/minecraft/world/entity/LivingEntity;
…
    aload_0
    getfield net/minecraft/world/entity/projectile/FireworkRocketEntity.attachedToEntity Lnet/minecraft/world/entity/LivingEntity;
-   aload 8
    aload_3
    getfield net/minecraft/world/phys/Vec3.x D
…
    dmul
    dadd
-   invokevirtual net/minecraft/world/phys/Vec3.add (DDD)Lnet/minecraft/world/phys/Vec3;
-   invokevirtual net/minecraft/world/entity/LivingEntity.setDeltaMovement (Lnet/minecraft/world/phys/Vec3;)V
+   invokevirtual net/minecraft/world/entity/LivingEntity.addDeltaMovement (DDD)V
    aload_0
    getfield net/minecraft/world/entity/projectile/FireworkRocketEntity.attachedToEntity Lnet/minecraft/world/entity/LivingEntity;
…
    invokevirtual net/minecraft/world/entity/LivingEntity.getHandHoldingItemAngle (Lnet/minecraft/world/item/Item;)Lnet/minecraft/world/phys/Vec3;
    astore_2
-   goto L90
+   goto L88
    getstatic net/minecraft/world/phys/Vec3.ZERO Lnet/minecraft/world/phys/Vec3;
    astore_2
…
    invokestatic net/minecraft/world/entity/projectile/ProjectileUtil.getHitResultOnMoveVector (Lnet/minecraft/world/entity/Entity;Ljava/util/function/Predicate;)Lnet/minecraft/world/phys/HitResult;
    astore_1
-   goto L160
+   goto L158
    aload_0
    invokevirtual net/minecraft/world/entity/projectile/FireworkRocketEntity.isShotAtAngle ()Z
-   ifne L143
+   ifne L141
    aload_0
    getfield net/minecraft/world/entity/projectile/FireworkRocketEntity.horizontalCollision Z
-   ifeq L129
+   ifeq L127
    dconst_1
-   goto L130
+   goto L128
    ldc2_w double 1.15
    dstore_2
…
    aload_0
    getfield net/minecraft/world/entity/projectile/FireworkRocketEntity.noPhysics Z
```

52 more lines. `java:sources --list 'FireworkRocketEntity.tick'` prints the listing under each `--java`.

#### `FlowingFluid.getHeight`

Tagged at `packages/prismarine/src/item/viewHit.ts:122`.

```diff
  inlined net/minecraft/world/level/material/FlowingFluid.hasSameAbove(Lnet/minecraft/world/level/material/FluidState;Lnet/minecraft/world/level/BlockGetter;Lnet/minecraft/core/BlockPos;)Z
    aload_0
-   invokevirtual net/minecraft/world/level/material/FluidState.getType ()Lnet/minecraft/world/level/material/Fluid;
    aload_1
    aload_2
…
    invokeinterface net/minecraft/world/level/BlockGetter.getFluidState (Lnet/minecraft/core/BlockPos;)Lnet/minecraft/world/level/material/FluidState;
    invokevirtual net/minecraft/world/level/material/FluidState.getType ()Lnet/minecraft/world/level/material/Fluid;
-   invokevirtual net/minecraft/world/level/material/Fluid.isSame (Lnet/minecraft/world/level/material/Fluid;)Z
+   invokevirtual net/minecraft/world/level/material/FluidState.is (Ljava/lang/Object;)Z
    ireturn
```

#### `FlowingFluid.getSpread`

Tagged at `packages/block-behaviors/src/rules/fluid.ts:523`.

```diff
    sipush 1000
    istore 4
+   new java/util/EnumMap
+   dup
    ldc class net/minecraft/core/Direction
-   invokestatic com/google/common/collect/Maps.newEnumMap (Ljava/lang/Class;)Ljava/util/EnumMap;
+   invokespecial java/util/EnumMap.<init> (Ljava/lang/Class;)V
    astore 5
    aconst_null
…
    aload 11
    invokevirtual net/minecraft/world/level/material/FlowingFluid.canMaybePassThrough (Lnet/minecraft/world/level/BlockGetter;Lnet/minecraft/core/BlockPos;Lnet/minecraft/world/level/block/state/BlockState;Lnet/minecraft/core/Direction;Lnet/minecraft/core/BlockPos;Lnet/minecraft/world/level/block/state/BlockState;Lnet/minecraft/world/level/material/FluidState;)Z
-   ifne L39
-   goto L10
+   ifne L41
+   goto L12
    aload_0
    aload_1
…
    aload 10
    aload 12
-   invokevirtual net/minecraft/world/level/material/FluidState.getType ()Lnet/minecraft/world/level/material/Fluid;
-   invokestatic net/minecraft/world/level/material/FlowingFluid.canHoldSpecificFluid (Lnet/minecraft/world/level/BlockGetter;Lnet/minecraft/core/BlockPos;Lnet/minecraft/world/level/block/state/BlockState;Lnet/minecraft/world/level/material/Fluid;)Z
-   ifne L53
-   goto L10
+   invokestatic net/minecraft/world/level/material/FlowingFluid.canHoldSpecificFluid (Lnet/minecraft/world/level/BlockGetter;Lnet/minecraft/core/BlockPos;Lnet/minecraft/world/level/block/state/BlockState;Lnet/minecraft/world/level/material/FluidState;)Z
+   ifne L54
+   goto L12
    aload 6
-   ifnonnull L62
+   ifnonnull L63
    new net/minecraft/world/level/material/FlowingFluid$SpreadContext
    dup
…
    aload 9
    invokevirtual net/minecraft/world/level/material/FlowingFluid$SpreadContext.isHole (Lnet/minecraft/core/BlockPos;)Z
-   ifeq L69
+   ifeq L70
    iconst_0
    istore 13
-   goto L79
+   goto L80
    aload_0
    aload_1
…
    iload 13
    iload 4
-   if_icmpge L84
+   if_icmpge L85
    aload 5
    invokeinterface java/util/Map.clear ()V
…
    aload 9
    aload 12
-   invokevirtual net/minecraft/world/level/material/FluidState.getType ()Lnet/minecraft/world/level/material/Fluid;
    aload 8
-   invokevirtual net/minecraft/world/level/material/FluidState.canBeReplacedWith (Lnet/minecraft/world/level/BlockGetter;Lnet/minecraft/core/BlockPos;Lnet/minecraft/world/level/material/Fluid;Lnet/minecraft/core/Direction;)Z
+   invokevirtual net/minecraft/world/level/material/FluidState.canBeReplacedWith (Lnet/minecraft/world/level/BlockGetter;Lnet/minecraft/core/BlockPos;Lnet/minecraft/world/level/material/FluidState;Lnet/minecraft/core/Direction;)Z
    ifeq L100
    aload 5
```

39 more lines. `java:sources --list 'FlowingFluid.getSpread'` prints the listing under each `--java`.

#### `FoodData.tick`

Tagged at `packages/prismarine/src/entity/playerHunger.ts:14`, `packages/prismarine/src/entity/playerHunger.ts:62`, `packages/prismarine/src/entity/playerHunger.ts:70`, `packages/prismarine/src/entity/playerHunger.ts:152`, `packages/prismarine/src/entity/playerHunger.ts:222`.

```diff
    ifle L90
    aload_1
-   invokevirtual net/minecraft/server/level/ServerPlayer.isHurt ()Z
+   invokevirtual net/minecraft/server/level/ServerPlayer.canHealNaturally ()Z
    ifeq L90
    aload_0
…
    ldc float 6
    fdiv
-   invokevirtual net/minecraft/server/level/ServerPlayer.heal (F)V
+   invokevirtual net/minecraft/server/level/ServerPlayer.healNaturally (F)V
    aload_0
    fload 5
…
    if_icmplt L119
    aload_1
-   invokevirtual net/minecraft/server/level/ServerPlayer.isHurt ()Z
+   invokevirtual net/minecraft/server/level/ServerPlayer.canHealNaturally ()Z
    ifeq L119
    aload_0
…
    aload_1
    fconst_1
-   invokevirtual net/minecraft/server/level/ServerPlayer.heal (F)V
+   invokevirtual net/minecraft/server/level/ServerPlayer.healNaturally (F)V
    aload_0
    ldc float 6
```

#### `Fox$DefendTrustedTargetGoal.start`

Tagged at `packages/entity-goals/src/goals/targeting.ts:439`.

```diff
    getfield net/minecraft/world/entity/animal/fox/Fox$DefendTrustedTargetGoal.this$0 Lnet/minecraft/world/entity/animal/fox/Fox;
    getstatic net/minecraft/sounds/SoundEvents.FOX_AGGRO Lnet/minecraft/sounds/SoundEvent;
-   fconst_1
-   fconst_1
-   invokevirtual net/minecraft/world/entity/animal/fox/Fox.playSound (Lnet/minecraft/sounds/SoundEvent;FF)V
+   invokevirtual net/minecraft/world/entity/animal/fox/Fox.playSound (Lnet/minecraft/sounds/SoundEvent;)V
    aload_0
    getfield net/minecraft/world/entity/animal/fox/Fox$DefendTrustedTargetGoal.this$0 Lnet/minecraft/world/entity/animal/fox/Fox;
```

#### `Fox$FoxEatBerriesGoal.onReachedTarget`

Tagged at `packages/entity-goals/src/goals/work.ts:508`.

```diff
    getfield net/minecraft/world/entity/animal/fox/Fox$FoxEatBerriesGoal.this$0 Lnet/minecraft/world/entity/animal/fox/Fox;
    getstatic net/minecraft/sounds/SoundEvents.SWEET_BERRY_BUSH_PICK_BERRIES Lnet/minecraft/sounds/SoundEvent;
-   fconst_1
-   fconst_1
-   invokevirtual net/minecraft/world/entity/animal/fox/Fox.playSound (Lnet/minecraft/sounds/SoundEvent;FF)V
+   invokevirtual net/minecraft/world/entity/animal/fox/Fox.playSound (Lnet/minecraft/sounds/SoundEvent;)V
    aload_0
    getfield net/minecraft/world/entity/animal/fox/Fox$FoxEatBerriesGoal.this$0 Lnet/minecraft/world/entity/animal/fox/Fox;
```

#### `Fox$FoxEatBerriesGoal.tick`

Tagged at `packages/entity-goals/src/goals/work.ts:507`.

```diff
    aload_0
    invokevirtual net/minecraft/world/entity/animal/fox/Fox$FoxEatBerriesGoal.onReachedTarget ()V
-   goto L33
+   goto L31
    aload_0
    dup
…
    iadd
    putfield net/minecraft/world/entity/animal/fox/Fox$FoxEatBerriesGoal.ticksWaited I
-   goto L33
+   goto L31
    aload_0
    invokevirtual net/minecraft/world/entity/animal/fox/Fox$FoxEatBerriesGoal.isReachedTarget ()Z
-   ifne L33
+   ifne L31
    aload_0
    getfield net/minecraft/world/entity/animal/fox/Fox$FoxEatBerriesGoal.this$0 Lnet/minecraft/world/entity/animal/fox/Fox;
…
    ldc float 0.05000000074505806
    fcmpg
-   ifge L33
+   ifge L31
    aload_0
    getfield net/minecraft/world/entity/animal/fox/Fox$FoxEatBerriesGoal.this$0 Lnet/minecraft/world/entity/animal/fox/Fox;
    getstatic net/minecraft/sounds/SoundEvents.FOX_SNIFF Lnet/minecraft/sounds/SoundEvent;
-   fconst_1
-   fconst_1
-   invokevirtual net/minecraft/world/entity/animal/fox/Fox.playSound (Lnet/minecraft/sounds/SoundEvent;FF)V
+   invokevirtual net/minecraft/world/entity/animal/fox/Fox.playSound (Lnet/minecraft/sounds/SoundEvent;)V
    aload_0
    invokespecial net/minecraft/world/entity/ai/goal/MoveToBlockGoal.tick ()V
```

#### `Fox$FoxPounceGoal.tick`

Tagged at `packages/entity-goals/src/goals/attacking.ts:1457`.

```diff
    ldc float 60
    ldc float 30
-   invokevirtual net/minecraft/world/entity/ai/control/LookControl.setLookAt (Lnet/minecraft/world/entity/Entity;FF)V
+   invokeinterface net/minecraft/world/entity/ai/control/LookControl.setLookAt (Lnet/minecraft/world/entity/Entity;FF)V
    aload_0
    getfield net/minecraft/world/entity/animal/fox/Fox$FoxPounceGoal.this$0 Lnet/minecraft/world/entity/animal/fox/Fox;
```

#### `FrogspawnBlock.getRandomTadpolePositionOffset`

Tagged at `packages/block-behaviors/src/families/plants.ts:675`.

```diff
    ldc2_w double 0.20000000298023224
    ldc2_w double 0.7999999970197678
-   invokestatic net/minecraft/util/Mth.clamp (DDD)D
+   invokestatic java/lang/Math.clamp (DDD)D
    dreturn
```

#### `FrogspawnBlock.spawnTadpoles`

Tagged at `packages/block-behaviors/src/families/plants.ts:684`.

```diff
    ldc2_w double 0.20000000298023224
    ldc2_w double 0.7999999970197678
-   invokestatic net/minecraft/util/Mth.clamp (DDD)D
+   invokestatic java/lang/Math.clamp (DDD)D
    dreturn
```

#### `FrogspawnBlock.tick`

Tagged at `packages/block-behaviors/src/families/plants.ts:683`.

```diff
    getstatic net/minecraft/sounds/SoundEvents.FROGSPAWN_HATCH Lnet/minecraft/sounds/SoundEvent;
    getstatic net/minecraft/sounds/SoundSource.BLOCKS Lnet/minecraft/sounds/SoundSource;
-   fconst_1
-   fconst_1
-   invokevirtual net/minecraft/server/level/ServerLevel.playSound (Lnet/minecraft/world/entity/Entity;Lnet/minecraft/core/BlockPos;Lnet/minecraft/sounds/SoundEvent;Lnet/minecraft/sounds/SoundSource;FF)V
+   invokevirtual net/minecraft/server/level/ServerLevel.playSound (Lnet/minecraft/world/entity/Entity;Lnet/minecraft/core/BlockPos;Lnet/minecraft/sounds/SoundEvent;Lnet/minecraft/sounds/SoundSource;)V
    aload_0
    aload_1
…
    ldc2_w double 0.20000000298023224
    ldc2_w double 0.7999999970197678
-   invokestatic net/minecraft/util/Mth.clamp (DDD)D
+   invokestatic java/lang/Math.clamp (DDD)D
    dreturn
```

#### `GlowInkSacItem.tryApplyToSign`

Tagged at `packages/block-behaviors/src/rules/sign.ts:116`.

```diff
    aload_3
    invokevirtual net/minecraft/world/level/block/entity/SignBlockEntity.updateText (Ljava/util/function/UnaryOperator;Lnet/minecraft/world/level/block/entity/SignTextSlot;)Z
-   ifeq L16
+   ifeq L14
    aload_1
    aconst_null
…
    getstatic net/minecraft/sounds/SoundEvents.GLOW_INK_SAC_USE Lnet/minecraft/sounds/SoundEvent;
    getstatic net/minecraft/sounds/SoundSource.BLOCKS Lnet/minecraft/sounds/SoundSource;
-   fconst_1
-   fconst_1
-   invokevirtual net/minecraft/world/level/Level.playSound (Lnet/minecraft/world/entity/Entity;Lnet/minecraft/core/BlockPos;Lnet/minecraft/sounds/SoundEvent;Lnet/minecraft/sounds/SoundSource;FF)V
+   invokevirtual net/minecraft/world/level/Level.playSound (Lnet/minecraft/world/entity/Entity;Lnet/minecraft/core/BlockPos;Lnet/minecraft/sounds/SoundEvent;Lnet/minecraft/sounds/SoundSource;)V
    iconst_1
    ireturn
```

#### `HoneycombItem.tryApplyToSign`

Tagged at `packages/block-behaviors/src/rules/sign.ts:118`.

```diff
    iconst_1
    invokevirtual net/minecraft/world/level/block/entity/SignBlockEntity.setWaxed (Z)Z
-   ifeq L23
+   ifeq L21
    aload_2
    invokevirtual net/minecraft/world/level/block/entity/SignBlockEntity.getBlockPos ()Lnet/minecraft/core/BlockPos;
…
    aconst_null
    aload 6
-   getstatic net/minecraft/sounds/SoundEvents.HONEYCOMB_WAX_ON Lnet/minecraft/sounds/SoundEvent;
+   getstatic net/minecraft/sounds/SoundEvents.HONEYCOMB_WAX_ON Lnet/minecraft/core/Holder;
    getstatic net/minecraft/sounds/SoundSource.BLOCKS Lnet/minecraft/sounds/SoundSource;
-   fconst_1
-   fconst_1
-   invokevirtual net/minecraft/world/level/Level.playSound (Lnet/minecraft/world/entity/Entity;Lnet/minecraft/core/BlockPos;Lnet/minecraft/sounds/SoundEvent;Lnet/minecraft/sounds/SoundSource;FF)V
+   invokevirtual net/minecraft/world/level/Level.playSound (Lnet/minecraft/world/entity/Entity;Lnet/minecraft/core/BlockPos;Lnet/minecraft/core/Holder;Lnet/minecraft/sounds/SoundSource;)V
    iconst_1
    ireturn
```

#### `InkSacItem.tryApplyToSign`

Tagged at `packages/block-behaviors/src/rules/sign.ts:117`.

```diff
    aload_3
    invokevirtual net/minecraft/world/level/block/entity/SignBlockEntity.updateText (Ljava/util/function/UnaryOperator;Lnet/minecraft/world/level/block/entity/SignTextSlot;)Z
-   ifeq L16
+   ifeq L14
    aload_1
    aconst_null
…
    getstatic net/minecraft/sounds/SoundEvents.INK_SAC_USE Lnet/minecraft/sounds/SoundEvent;
    getstatic net/minecraft/sounds/SoundSource.BLOCKS Lnet/minecraft/sounds/SoundSource;
-   fconst_1
-   fconst_1
-   invokevirtual net/minecraft/world/level/Level.playSound (Lnet/minecraft/world/entity/Entity;Lnet/minecraft/core/BlockPos;Lnet/minecraft/sounds/SoundEvent;Lnet/minecraft/sounds/SoundSource;FF)V
+   invokevirtual net/minecraft/world/level/Level.playSound (Lnet/minecraft/world/entity/Entity;Lnet/minecraft/core/BlockPos;Lnet/minecraft/sounds/SoundEvent;Lnet/minecraft/sounds/SoundSource;)V
    iconst_1
    ireturn
```

#### `IronGolem.doHurtTarget`

Tagged at `packages/prismarine/src/entity/data/EntityRuntime.ts:514`.

```diff
    istore 6
    iload 6
-   ifeq L71
+   ifeq L68
    aload_2
    instanceof net/minecraft/world/entity/LivingEntity
…
    dstore 9
    aload_2
-   aload_2
-   invokevirtual net/minecraft/world/entity/Entity.getDeltaMovement ()Lnet/minecraft/world/phys/Vec3;
    dconst_0
    ldc2_w double 0.4000000059604645
…
    dmul
    dconst_0
-   invokevirtual net/minecraft/world/phys/Vec3.add (DDD)Lnet/minecraft/world/phys/Vec3;
-   invokevirtual net/minecraft/world/entity/Entity.setDeltaMovement (Lnet/minecraft/world/phys/Vec3;)V
+   invokevirtual net/minecraft/world/entity/Entity.addDeltaMovement (DDD)V
    aload_1
    aload_2
…
    aload_0
    getstatic net/minecraft/sounds/SoundEvents.IRON_GOLEM_ATTACK Lnet/minecraft/sounds/SoundEvent;
-   fconst_1
-   fconst_1
-   invokevirtual net/minecraft/world/entity/animal/golem/IronGolem.playSound (Lnet/minecraft/sounds/SoundEvent;FF)V
+   invokevirtual net/minecraft/world/entity/animal/golem/IronGolem.playSound (Lnet/minecraft/sounds/SoundEvent;)V
    iload 6
    ireturn
```

#### `ItemUseAnimation.STREAM_CODEC`

Tagged at `packages/protocol/src/java/packet/itemBehavior.ts:84`.

```diff
    invokestatic net/minecraft/world/item/ItemUseAnimation.$values ()[Lnet/minecraft/world/item/ItemUseAnimation;
    putstatic net/minecraft/world/item/ItemUseAnimation.$VALUES [Lnet/minecraft/world/item/ItemUseAnimation;
-   invokedynamic applyAsInt ()Ljava/util/function/ToIntFunction; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;)I, handle invokeVirtual net/minecraft/world/item/ItemUseAnimation.getId()I, methodType (Lnet/minecraft/world/item/ItemUseAnimation;)I]
-   invokestatic net/minecraft/world/item/ItemUseAnimation.values ()[Lnet/minecraft/world/item/ItemUseAnimation;
-   getstatic net/minecraft/util/ByIdMap$OutOfBoundsStrategy.ZERO Lnet/minecraft/util/ByIdMap$OutOfBoundsStrategy;
-   invokestatic net/minecraft/util/ByIdMap.continuous (Ljava/util/function/ToIntFunction;[Ljava/lang/Object;Lnet/minecraft/util/ByIdMap$OutOfBoundsStrategy;)Ljava/util/function/IntFunction;
-   putstatic net/minecraft/world/item/ItemUseAnimation.BY_ID Ljava/util/function/IntFunction;
    invokedynamic get ()Ljava/util/function/Supplier; java/lang/invoke/LambdaMetafactory.metafactory [methodType ()Ljava/lang/Object;, handle invokeStatic net/minecraft/world/item/ItemUseAnimation.values()[Lnet/minecraft/world/item/ItemUseAnimation;, methodType ()[Lnet/minecraft/world/item/ItemUseAnimation;]
    invokestatic net/minecraft/util/StringRepresentable.fromEnum (Ljava/util/function/Supplier;)Lnet/minecraft/util/StringRepresentable$EnumCodec;
    putstatic net/minecraft/world/item/ItemUseAnimation.CODEC Lcom/mojang/serialization/Codec;
-   getstatic net/minecraft/world/item/ItemUseAnimation.BY_ID Ljava/util/function/IntFunction;
+   ldc class net/minecraft/world/item/ItemUseAnimation
    invokedynamic applyAsInt ()Ljava/util/function/ToIntFunction; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;)I, handle invokeVirtual net/minecraft/world/item/ItemUseAnimation.getId()I, methodType (Lnet/minecraft/world/item/ItemUseAnimation;)I]
-   invokestatic net/minecraft/network/codec/ByteBufCodecs.idMapper (Ljava/util/function/IntFunction;Ljava/util/function/ToIntFunction;)Lnet/minecraft/network/codec/StreamCodec;
+   invokestatic net/minecraft/network/codec/ByteBufCodecs.enumCodec (Ljava/lang/Class;Ljava/util/function/ToIntFunction;)Lnet/minecraft/network/codec/EnumStreamCodec;
    putstatic net/minecraft/world/item/ItemUseAnimation.STREAM_CODEC Lnet/minecraft/network/codec/StreamCodec;
    return
```

#### `LadderBlock.getStateForPlacement`

Tagged at `packages/block-behaviors/src/rules/javaPlacement.ts:326`.

```diff
    astore 4
    aload_1
-   invokevirtual net/minecraft/world/item/context/BlockPlaceContext.getLevel ()Lnet/minecraft/world/level/Level;
-   aload_1
-   invokevirtual net/minecraft/world/item/context/BlockPlaceContext.getClickedPos ()Lnet/minecraft/core/BlockPos;
-   invokevirtual net/minecraft/world/level/Level.getFluidState (Lnet/minecraft/core/BlockPos;)Lnet/minecraft/world/level/material/FluidState;
+   invokevirtual net/minecraft/world/item/context/BlockPlaceContext.getClickedFluidState ()Lnet/minecraft/world/level/material/FluidState;
    astore 5
    aload_1
…
    iload 8
    iload 7
-   if_icmpge L82
+   if_icmpge L79
    aload 6
    iload 8
…
    invokevirtual net/minecraft/core/Direction.getAxis ()Lnet/minecraft/core/Direction$Axis;
    invokevirtual net/minecraft/core/Direction$Axis.isHorizontal ()Z
-   ifeq L80
+   ifeq L77
    aload_2
    getstatic net/minecraft/world/level/block/LadderBlock.FACING Lnet/minecraft/world/level/block/state/properties/EnumProperty;
…
    aload 4
    invokevirtual net/minecraft/world/level/block/state/BlockState.canSurvive (Lnet/minecraft/world/level/LevelReader;Lnet/minecraft/core/BlockPos;)Z
-   ifeq L80
+   ifeq L77
    aload_2
    getstatic net/minecraft/world/level/block/LadderBlock.WATERLOGGED Lnet/minecraft/world/level/block/state/properties/BooleanProperty;
    aload 5
    getstatic net/minecraft/world/level/material/Fluids.WATER Lnet/minecraft/world/level/material/FlowingFluid;
-   invokevirtual net/minecraft/world/level/material/FluidState.is (Ljava/lang/Object;)Z
+   invokevirtual net/minecraft/world/level/material/FluidState.isSourceOfType (Lnet/minecraft/world/level/material/Fluid;)Z
    invokestatic java/lang/Boolean.valueOf (Z)Ljava/lang/Boolean;
    invokevirtual net/minecraft/world/level/block/state/BlockState.setValue (Lnet/minecraft/world/level/block/state/properties/Property;Ljava/lang/Comparable;)Ljava/lang/Object;
…
    areturn
    iinc 8 1
-   goto L48
+   goto L45
    aconst_null
    areturn
```

#### `LanternBlock.getStateForPlacement`

Tagged at `packages/block-behaviors/src/families/furniture.ts:344`.

```diff
  method net/minecraft/world/level/block/LanternBlock.getStateForPlacement(Lnet/minecraft/world/item/context/BlockPlaceContext;)Lnet/minecraft/world/level/block/state/BlockState;
    aload_1
-   invokevirtual net/minecraft/world/item/context/BlockPlaceContext.getLevel ()Lnet/minecraft/world/level/Level;
-   aload_1
-   invokevirtual net/minecraft/world/item/context/BlockPlaceContext.getClickedPos ()Lnet/minecraft/core/BlockPos;
-   invokevirtual net/minecraft/world/level/Level.getFluidState (Lnet/minecraft/core/BlockPos;)Lnet/minecraft/world/level/material/FluidState;
+   invokevirtual net/minecraft/world/item/context/BlockPlaceContext.getClickedFluidState ()Lnet/minecraft/world/level/material/FluidState;
    astore_2
    aload_1
…
    iload 5
    iload 4
-   if_icmpge L56
+   if_icmpge L53
    aload_3
    iload 5
…
    invokevirtual net/minecraft/core/Direction.getAxis ()Lnet/minecraft/core/Direction$Axis;
    getstatic net/minecraft/core/Direction$Axis.Y Lnet/minecraft/core/Direction$Axis;
-   if_acmpne L54
+   if_acmpne L51
    aload_0
    invokevirtual net/minecraft/world/level/block/LanternBlock.defaultBlockState ()Lnet/minecraft/world/level/block/state/BlockState;
…
    aload 6
    getstatic net/minecraft/core/Direction.UP Lnet/minecraft/core/Direction;
-   if_acmpne L33
+   if_acmpne L30
    iconst_1
-   goto L34
+   goto L31
    iconst_0
    invokestatic java/lang/Boolean.valueOf (Z)Ljava/lang/Boolean;
…
    invokevirtual net/minecraft/world/item/context/BlockPlaceContext.getClickedPos ()Lnet/minecraft/core/BlockPos;
    invokevirtual net/minecraft/world/level/block/state/BlockState.canSurvive (Lnet/minecraft/world/level/LevelReader;Lnet/minecraft/core/BlockPos;)Z
-   ifeq L54
+   ifeq L51
    aload 7
    getstatic net/minecraft/world/level/block/LanternBlock.WATERLOGGED Lnet/minecraft/world/level/block/state/properties/BooleanProperty;
    aload_2
    getstatic net/minecraft/world/level/material/Fluids.WATER Lnet/minecraft/world/level/material/FlowingFluid;
-   invokevirtual net/minecraft/world/level/material/FluidState.is (Ljava/lang/Object;)Z
+   invokevirtual net/minecraft/world/level/material/FluidState.isSourceOfType (Lnet/minecraft/world/level/material/Fluid;)Z
    invokestatic java/lang/Boolean.valueOf (Z)Ljava/lang/Boolean;
    invokevirtual net/minecraft/world/level/block/state/BlockState.setValue (Lnet/minecraft/world/level/block/state/properties/Property;Ljava/lang/Comparable;)Ljava/lang/Object;
…
    areturn
    iinc 5 1
-   goto L14
+   goto L11
    aconst_null
    areturn
```

#### `Leashable.tickLeash`

Tagged at `packages/prismarine/src/entity/data/EntityRuntime.ts:2681`.

```diff
    astore_3
    aload_3
-   ifnull L127
+   ifnull L125
    aload_3
    invokevirtual net/minecraft/world/entity/Entity.level ()Lnet/minecraft/world/level/Level;
    aload_1
    invokevirtual net/minecraft/world/entity/Entity.level ()Lnet/minecraft/world/level/Level;
-   if_acmpne L127
+   if_acmpne L125
    aload_1
    checkcast net/minecraft/world/entity/Leashable
…
    invokeinterface net/minecraft/world/entity/Leashable.leashSnapDistance ()D
    dcmpl
-   ifle L82
+   ifle L80
    aload_0
    aconst_null
…
    getstatic net/minecraft/sounds/SoundEvents.LEAD_BREAK Lnet/minecraft/sounds/SoundEvent;
    getstatic net/minecraft/sounds/SoundSource.NEUTRAL Lnet/minecraft/sounds/SoundSource;
-   fconst_1
-   fconst_1
-   invokevirtual net/minecraft/server/level/ServerLevel.playSound (Lnet/minecraft/world/entity/Entity;DDDLnet/minecraft/sounds/SoundEvent;Lnet/minecraft/sounds/SoundSource;FF)V
+   invokevirtual net/minecraft/server/level/ServerLevel.playSound (Lnet/minecraft/world/entity/Entity;DDDLnet/minecraft/sounds/SoundEvent;Lnet/minecraft/sounds/SoundSource;)V
    aload_1
    checkcast net/minecraft/world/entity/Leashable
    invokeinterface net/minecraft/world/entity/Leashable.leashTooFarBehaviour ()V
-   goto L110
+   goto L108
    dload 4
    aload_1
…
    dsub
    dcmpl
-   ifle L106
+   ifle L104
    aload_1
    checkcast net/minecraft/world/entity/Leashable
…
    aload_2
    invokeinterface net/minecraft/world/entity/Leashable.checkElasticInteractions (Lnet/minecraft/world/entity/Entity;Lnet/minecraft/world/entity/Leashable$LeashData;)Z
-   ifeq L106
+   ifeq L104
    aload_1
    checkcast net/minecraft/world/entity/Leashable
    invokeinterface net/minecraft/world/entity/Leashable.onElasticLeashPull ()V
-   goto L110
+   goto L108
    aload_1
    checkcast net/minecraft/world/entity/Leashable
```

#### `LeavesBlock.getOptionalDistanceAt`

Tagged at `packages/block-behaviors/src/rules/javaPlacement.ts:724`.

```diff
    aload_0
    getstatic net/minecraft/world/level/block/LeavesBlock.DISTANCE Lnet/minecraft/world/level/block/state/properties/IntegerProperty;
-   invokevirtual net/minecraft/world/level/block/state/BlockState.hasProperty (Lnet/minecraft/world/level/block/state/properties/Property;)Z
-   ifeq L18
-   aload_0
-   getstatic net/minecraft/world/level/block/LeavesBlock.DISTANCE Lnet/minecraft/world/level/block/state/properties/IntegerProperty;
-   invokevirtual net/minecraft/world/level/block/state/BlockState.getValue (Lnet/minecraft/world/level/block/state/properties/Property;)Ljava/lang/Comparable;
+   aconst_null
+   invokevirtual net/minecraft/world/level/block/state/BlockState.getValueOrElse (Lnet/minecraft/world/level/block/state/properties/Property;Ljava/lang/Comparable;)Ljava/lang/Comparable;
    checkcast java/lang/Integer
+   astore_1
+   aload_1
+   ifnull L19
+   aload_1
    invokevirtual java/lang/Integer.intValue ()I
    invokestatic java/util/OptionalInt.of (I)Ljava/util/OptionalInt;
```

#### `LeavesBlock.getStateForPlacement`

Tagged at `packages/block-behaviors/src/rules/javaPlacement.ts:722`.

```diff
  method net/minecraft/world/level/block/LeavesBlock.getStateForPlacement(Lnet/minecraft/world/item/context/BlockPlaceContext;)Lnet/minecraft/world/level/block/state/BlockState;
    aload_1
-   invokevirtual net/minecraft/world/item/context/BlockPlaceContext.getLevel ()Lnet/minecraft/world/level/Level;
-   aload_1
-   invokevirtual net/minecraft/world/item/context/BlockPlaceContext.getClickedPos ()Lnet/minecraft/core/BlockPos;
-   invokevirtual net/minecraft/world/level/Level.getFluidState (Lnet/minecraft/core/BlockPos;)Lnet/minecraft/world/level/material/FluidState;
+   invokevirtual net/minecraft/world/item/context/BlockPlaceContext.getClickedFluidState ()Lnet/minecraft/world/level/material/FluidState;
    astore_2
    aload_0
…
    aload_2
    getstatic net/minecraft/world/level/material/Fluids.WATER Lnet/minecraft/world/level/material/FlowingFluid;
-   invokevirtual net/minecraft/world/level/material/FluidState.is (Ljava/lang/Object;)Z
+   invokevirtual net/minecraft/world/level/material/FluidState.isSourceOfType (Lnet/minecraft/world/level/material/Fluid;)Z
    invokestatic java/lang/Boolean.valueOf (Z)Ljava/lang/Boolean;
    invokevirtual net/minecraft/world/level/block/state/BlockState.setValue (Lnet/minecraft/world/level/block/state/properties/Property;Ljava/lang/Comparable;)Ljava/lang/Object;
```

#### `LightningRodBlock.getStateForPlacement`

Tagged at `packages/block-behaviors/src/rules/javaPlacement.ts:791`.

```diff
  method net/minecraft/world/level/block/LightningRodBlock.getStateForPlacement(Lnet/minecraft/world/item/context/BlockPlaceContext;)Lnet/minecraft/world/level/block/state/BlockState;
    aload_1
-   invokevirtual net/minecraft/world/item/context/BlockPlaceContext.getLevel ()Lnet/minecraft/world/level/Level;
-   aload_1
-   invokevirtual net/minecraft/world/item/context/BlockPlaceContext.getClickedPos ()Lnet/minecraft/core/BlockPos;
-   invokevirtual net/minecraft/world/level/Level.getFluidState (Lnet/minecraft/core/BlockPos;)Lnet/minecraft/world/level/material/FluidState;
+   invokevirtual net/minecraft/world/item/context/BlockPlaceContext.getClickedFluidState ()Lnet/minecraft/world/level/material/FluidState;
    astore_2
    aload_2
    getstatic net/minecraft/world/level/material/Fluids.WATER Lnet/minecraft/world/level/material/FlowingFluid;
-   invokevirtual net/minecraft/world/level/material/FluidState.is (Ljava/lang/Object;)Z
+   invokevirtual net/minecraft/world/level/material/FluidState.isSourceOfType (Lnet/minecraft/world/level/material/Fluid;)Z
    istore_3
    aload_0
```

#### `LivingEntity.aiStep`

Tagged at `packages/prismarine/src/entity/data/EntityRuntime.ts:8408`.

```diff
    aload_0
    getfield net/minecraft/world/entity/LivingEntity.jumping Z
-   ifeq L211
+   ifeq L170
    aload_0
    invokevirtual net/minecraft/world/entity/LivingEntity.isAffectedByFluids ()Z
-   ifeq L211
-   aload_0
-   invokevirtual net/minecraft/world/entity/LivingEntity.isInLava ()Z
-   ifeq L148
-   aload_0
-   getstatic net/minecraft/tags/FluidTags.LAVA Lnet/minecraft/tags/TagKey;
-   invokevirtual net/minecraft/world/entity/LivingEntity.getFluidHeight (Lnet/minecraft/tags/TagKey;)D
-   dstore 9
-   goto L152
-   aload_0
-   getstatic net/minecraft/tags/FluidTags.WATER Lnet/minecraft/tags/TagKey;
-   invokevirtual net/minecraft/world/entity/LivingEntity.getFluidHeight (Lnet/minecraft/tags/TagKey;)D
-   dstore 9
-   aload_0
-   invokevirtual net/minecraft/world/entity/LivingEntity.isInWater ()Z
-   ifeq L161
-   dload 9
-   dconst_0
-   dcmpl
-   ifle L161
-   iconst_1
-   goto L162
-   iconst_0
-   istore 11
-   aload_0
-   invokevirtual net/minecraft/world/entity/LivingEntity.getFluidJumpThreshold ()D
-   dstore 12
-   iload 11
-   ifeq L179
-   aload_0
-   invokevirtual net/minecraft/world/entity/LivingEntity.onGround ()Z
-   ifeq L175
-   dload 9
-   dload 12
-   dcmpl
-   ifle L179
-   aload_0
-   getstatic net/minecraft/tags/FluidTags.WATER Lnet/minecraft/tags/TagKey;
-   invokevirtual net/minecraft/world/entity/LivingEntity.jumpInLiquid (Lnet/minecraft/tags/TagKey;)V
-   goto L210
+   ifeq L170
    aload_0
-   invokevirtual net/minecraft/world/entity/LivingEntity.isInLava ()Z
-   ifeq L193
+   getfield net/minecraft/world/entity/LivingEntity.fluidInteraction Lnet/minecraft/world/entity/EntityFluidInteraction;
    aload_0
    invokevirtual net/minecraft/world/entity/LivingEntity.onGround ()Z
-   ifeq L189
+   ifeq L148
    aload_0
-   getstatic net/minecraft/tags/FluidTags.LAVA Lnet/minecraft/tags/TagKey;
-   invokevirtual net/minecraft/world/entity/LivingEntity.isInShallowFluid (Lnet/minecraft/tags/TagKey;)Z
-   ifne L193
+   invokevirtual net/minecraft/world/entity/LivingEntity.getFluidJumpThreshold ()D
```

223 more lines. `java:sources --list 'LivingEntity.aiStep'` prints the listing under each `--java`.

#### `LivingEntity.canBeAffected`

Tagged at `packages/prismarine/src/entity/data/EntityRuntime.ts:656`.

```diff
  method net/minecraft/world/entity/LivingEntity.canBeAffected(Lnet/minecraft/world/effect/MobEffectInstance;)Z
+   aload_1
+   getstatic net/minecraft/world/effect/MobEffects.INFESTED Lnet/minecraft/core/Holder;
+   invokevirtual net/minecraft/world/effect/MobEffectInstance.is (Lnet/minecraft/core/Holder;)Z
+   ifeq L10
    aload_0
    getstatic net/minecraft/tags/EntityTypeTags.IMMUNE_TO_INFESTED Lnet/minecraft/tags/TagKey;
    invokevirtual net/minecraft/world/entity/LivingEntity.is (Lnet/minecraft/tags/TagKey;)Z
-   ifeq L12
+   ifeq L10
+   iconst_0
+   ireturn
    aload_1
-   getstatic net/minecraft/world/effect/MobEffects.INFESTED Lnet/minecraft/core/Holder;
+   getstatic net/minecraft/world/effect/MobEffects.FREEZING Lnet/minecraft/core/Holder;
    invokevirtual net/minecraft/world/effect/MobEffectInstance.is (Lnet/minecraft/core/Holder;)Z
-   ifne L10
-   iconst_1
-   goto L11
+   ifeq L20
+   aload_0
+   getstatic net/minecraft/tags/EntityTypeTags.IMMUNE_TO_FREEZING Lnet/minecraft/tags/TagKey;
+   invokevirtual net/minecraft/world/entity/LivingEntity.is (Lnet/minecraft/tags/TagKey;)Z
+   ifeq L20
    iconst_0
    ireturn
+   aload_1
+   getstatic net/minecraft/world/effect/MobEffects.OOZING Lnet/minecraft/core/Holder;
+   invokevirtual net/minecraft/world/effect/MobEffectInstance.is (Lnet/minecraft/core/Holder;)Z
+   ifeq L30
    aload_0
    getstatic net/minecraft/tags/EntityTypeTags.IMMUNE_TO_OOZING Lnet/minecraft/tags/TagKey;
    invokevirtual net/minecraft/world/entity/LivingEntity.is (Lnet/minecraft/tags/TagKey;)Z
-   ifeq L24
+   ifeq L30
+   iconst_0
+   ireturn
    aload_1
-   getstatic net/minecraft/world/effect/MobEffects.OOZING Lnet/minecraft/core/Holder;
+   getstatic net/minecraft/world/effect/MobEffects.REGENERATION Lnet/minecraft/core/Holder;
    invokevirtual net/minecraft/world/effect/MobEffectInstance.is (Lnet/minecraft/core/Holder;)Z
-   ifne L22
-   iconst_1
-   goto L23
+   ifeq L40
+   aload_0
+   getstatic net/minecraft/tags/EntityTypeTags.IMMUNE_TO_REGENERATION Lnet/minecraft/tags/TagKey;
+   invokevirtual net/minecraft/world/entity/LivingEntity.is (Lnet/minecraft/tags/TagKey;)Z
+   ifeq L40
    iconst_0
    ireturn
+   aload_1
+   getstatic net/minecraft/world/effect/MobEffects.POISON Lnet/minecraft/core/Holder;
+   invokevirtual net/minecraft/world/effect/MobEffectInstance.is (Lnet/minecraft/core/Holder;)Z
+   ifeq L50
    aload_0
-   getstatic net/minecraft/tags/EntityTypeTags.IGNORES_POISON_AND_REGEN Lnet/minecraft/tags/TagKey;
+   getstatic net/minecraft/tags/EntityTypeTags.IMMUNE_TO_POISON Lnet/minecraft/tags/TagKey;
    invokevirtual net/minecraft/world/entity/LivingEntity.is (Lnet/minecraft/tags/TagKey;)Z
-   ifeq L40
```

29 more lines. `java:sources --list 'LivingEntity.canBeAffected'` prints the listing under each `--java`.

#### `LivingEntity.canFreeze`

Tagged at `packages/prismarine/src/entity/data/EntityRuntime.ts:8388`.

```diff
    iconst_0
    ireturn
-   getstatic net/minecraft/world/entity/EquipmentSlotGroup.ARMOR Lnet/minecraft/world/entity/EquipmentSlotGroup;
-   invokevirtual net/minecraft/world/entity/EquipmentSlotGroup.iterator ()Ljava/util/Iterator;
-   astore_1
-   aload_1
-   invokeinterface java/util/Iterator.hasNext ()Z
-   ifeq L24
-   aload_1
-   invokeinterface java/util/Iterator.next ()Ljava/lang/Object;
-   checkcast net/minecraft/world/entity/EquipmentSlot
-   astore_2
    aload_0
-   aload_2
-   invokevirtual net/minecraft/world/entity/LivingEntity.getItemBySlot (Lnet/minecraft/world/entity/EquipmentSlot;)Lnet/minecraft/world/item/ItemStack;
-   getstatic net/minecraft/tags/ItemTags.FREEZE_IMMUNE_WEARABLES Lnet/minecraft/tags/TagKey;
-   invokevirtual net/minecraft/world/item/ItemStack.is (Lnet/minecraft/tags/TagKey;)Z
-   ifeq L23
+   invokevirtual net/minecraft/world/entity/LivingEntity.isWearingFreezeImmuneWearables ()Z
+   ifeq L10
    iconst_0
    ireturn
-   goto L8
    aload_0
    invokespecial net/minecraft/world/entity/Entity.canFreeze ()Z
```

#### `LivingEntity.computeModifiedFriction`

Tagged at `packages/prismarine/src/entity/data/EntityRuntime.ts:632`.

```diff
    fconst_0
    fconst_1
-   invokestatic net/minecraft/util/Mth.clamp (FFF)F
+   invokestatic java/lang/Math.clamp (FFF)F
    freturn
```

#### `LivingEntity.getVisibilityPercent`

Tagged at `packages/entity-goals/src/visibility.ts:40`.

```diff
    dconst_0
    ldc2_w double 10
-   invokestatic net/minecraft/util/Mth.clamp (DDD)D
+   invokestatic java/lang/Math.clamp (DDD)D
    dreturn
```

#### `LivingEntity.handleOnClimbable`

Tagged at `packages/prismarine/src/entity/data/EntityRuntime.ts:10196`.

```diff
    ldc2_w double -0.15000000596046448
    ldc2_w double 0.15000000596046448
-   invokestatic net/minecraft/util/Mth.clamp (DDD)D
+   invokestatic java/lang/Math.clamp (DDD)D
    dstore_3
    aload_1
…
    ldc2_w double -0.15000000596046448
    ldc2_w double 0.15000000596046448
-   invokestatic net/minecraft/util/Mth.clamp (DDD)D
+   invokestatic java/lang/Math.clamp (DDD)D
    dstore 5
    aload_1
```

#### `LivingEntity.hurtServer`

Tagged at `packages/prismarine/src/entity/data/EntityRuntime.ts:4842`.

```diff
    aload_2
    fload_3
-   invokevirtual net/minecraft/world/entity/LivingEntity.applyItemBlocking (Lnet/minecraft/server/level/ServerLevel;Lnet/minecraft/world/damagesource/DamageSource;F)F
-   fstore 6
+   invokevirtual net/minecraft/world/entity/LivingEntity.applyItemBlocking (Lnet/minecraft/server/level/ServerLevel;Lnet/minecraft/world/damagesource/DamageSource;F)Ljava/util/Optional;
+   astore 6
+   aload 6
+   invokevirtual java/util/Optional.isPresent ()Z
+   istore 7
+   iload 7
+   ifeq L59
    fload_3
-   fload 6
+   aload 6
+   invokevirtual java/util/Optional.get ()Ljava/lang/Object;
+   checkcast java/lang/Float
+   invokevirtual java/lang/Float.floatValue ()F
    fsub
    fstore_3
-   fload 6
-   fconst_0
-   fcmpl
-   ifle L57
-   iconst_1
-   goto L58
-   iconst_0
-   istore 7
    aload_2
    getstatic net/minecraft/tags/DamageTypeTags.IS_FREEZING Lnet/minecraft/tags/TagKey;
…
    istore 9
    iload 9
-   ifeq L273
+   ifeq L268
    aload_0
    aload_2
-   putfield net/minecraft/world/entity/LivingEntity.lastDamageSource Lnet/minecraft/world/damagesource/DamageSource;
-   aload_0
-   aload_0
-   invokevirtual net/minecraft/world/entity/LivingEntity.level ()Lnet/minecraft/world/level/Level;
-   invokevirtual net/minecraft/world/level/Level.getGameTime ()J
-   putfield net/minecraft/world/entity/LivingEntity.lastDamageStamp J
+   invokevirtual net/minecraft/world/entity/LivingEntity.setLastDamageSource (Lnet/minecraft/world/damagesource/DamageSource;)V
    aload_0
    invokevirtual net/minecraft/world/entity/LivingEntity.getActiveEffects ()Ljava/util/Collection;
…
    aload 10
    invokeinterface java/util/Iterator.hasNext ()Z
-   ifeq L273
+   ifeq L268
    aload 10
    invokeinterface java/util/Iterator.next ()Ljava/lang/Object;
…
    fload_3
    invokevirtual net/minecraft/world/effect/MobEffectInstance.onMobHurt (Lnet/minecraft/server/level/ServerLevel;Lnet/minecraft/world/entity/LivingEntity;Lnet/minecraft/world/damagesource/DamageSource;F)V
-   goto L259
+   goto L254
    aload_0
    astore 11
…
```

46 more lines. `java:sources --list 'LivingEntity.hurtServer'` prints the listing under each `--java`.

#### `LivingEntity.playBlockFallSound`

Tagged at `packages/prismarine/src/editions/java/javaSounds.ts:84`.

```diff
    aload 4
    invokevirtual net/minecraft/world/level/block/state/BlockState.isAir ()Z
-   ifne L46
+   ifne L42
    aload 4
-   invokevirtual net/minecraft/world/level/block/state/BlockState.getSoundType ()Lnet/minecraft/world/level/block/SoundType;
-   astore 5
    aload_0
+   invokevirtual net/minecraft/world/entity/LivingEntity.level ()Lnet/minecraft/world/level/Level;
+   invokevirtual net/minecraft/world/level/block/state/BlockState.getSounds (Lnet/minecraft/world/level/LevelReader;)Lnet/minecraft/world/level/block/sounds/BlockSoundSet;
+   astore 5
    aload 5
-   invokevirtual net/minecraft/world/level/block/SoundType.getFallSound ()Lnet/minecraft/sounds/SoundEvent;
+   invokevirtual net/minecraft/world/level/block/sounds/BlockSoundSet.fallSound ()Ljava/util/Optional;
+   aload_0
    aload 5
-   invokevirtual net/minecraft/world/level/block/SoundType.getVolume ()F
+   invokedynamic accept (Lnet/minecraft/world/entity/LivingEntity;Lnet/minecraft/world/level/block/sounds/BlockSoundSet;)Ljava/util/function/Consumer; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;)V, handle invokeVirtual net/minecraft/world/entity/LivingEntity.lambda#0(Lnet/minecraft/world/level/block/sounds/BlockSoundSet;Lnet/minecraft/core/Holder;)V, methodType (Lnet/minecraft/core/Holder;)V]
+   invokevirtual java/util/Optional.ifPresent (Ljava/util/function/Consumer;)V
+   return
+ inlined net/minecraft/world/entity/LivingEntity.lambda#0(Lnet/minecraft/world/level/block/sounds/BlockSoundSet;Lnet/minecraft/core/Holder;)V
+   aload_0
+   aload_2
+   aload_1
+   invokevirtual net/minecraft/world/level/block/sounds/BlockSoundSet.volume ()F
    ldc float 0.5
    fmul
-   aload 5
-   invokevirtual net/minecraft/world/level/block/SoundType.getPitch ()F
+   aload_1
+   invokevirtual net/minecraft/world/level/block/sounds/BlockSoundSet.pitch ()F
    ldc float 0.75
    fmul
-   invokevirtual net/minecraft/world/entity/LivingEntity.playSound (Lnet/minecraft/sounds/SoundEvent;FF)V
+   invokevirtual net/minecraft/world/entity/LivingEntity.playSound (Lnet/minecraft/core/Holder;FF)V
    return
```

#### `LivingEntity.tick`

Tagged at `packages/prismarine/src/entity/data/EntityRuntime.ts:460`, `packages/prismarine/src/entity/data/EntityRuntime.ts:4681`.

```diff
    return
  inlined net/minecraft/world/entity/LivingEntity.handleEquipmentChanges(Ljava/util/Map;)V
+   new java/util/ArrayList
+   dup
    aload_1
    invokeinterface java/util/Map.size ()I
-   invokestatic com/google/common/collect/Lists.newArrayListWithCapacity (I)Ljava/util/ArrayList;
+   invokespecial java/util/ArrayList.<init> (I)V
    astore_2
    aload_1
```

#### `LivingEntity.travel`

Tagged at `packages/prismarine/src/entity/data/travel.ts:60`.

```diff
    aload_0
    getfield net/minecraft/world/entity/LivingEntity.horizontalCollision Z
-   ifeq L32
+   ifeq L30
    dload_1
    dload_3
…
    fconst_0
    fcmpl
-   ifle L32
+   ifle L30
    aload_0
    aload_0
…
    f2i
    invokevirtual net/minecraft/world/entity/LivingEntity.getFallDamageSound (I)Lnet/minecraft/sounds/SoundEvent;
-   fconst_1
-   fconst_1
-   invokevirtual net/minecraft/world/entity/LivingEntity.playSound (Lnet/minecraft/sounds/SoundEvent;FF)V
+   invokevirtual net/minecraft/world/entity/LivingEntity.playSound (Lnet/minecraft/sounds/SoundEvent;)V
    aload_0
    aload_0
…
    fconst_0
    fconst_1
-   invokestatic net/minecraft/util/Mth.clamp (FFF)F
+   invokestatic java/lang/Math.clamp (FFF)F
    freturn
  inlined net/minecraft/world/entity/LivingEntity.handleRelativeFrictionAndCalculateMovement(Lnet/minecraft/world/phys/Vec3;F)Lnet/minecraft/world/phys/Vec3;
…
    ldc2_w double -0.15000000596046448
    ldc2_w double 0.15000000596046448
-   invokestatic net/minecraft/util/Mth.clamp (DDD)D
+   invokestatic java/lang/Math.clamp (DDD)D
    dstore_3
    aload_1
…
    ldc2_w double -0.15000000596046448
    ldc2_w double 0.15000000596046448
-   invokestatic net/minecraft/util/Mth.clamp (DDD)D
+   invokestatic java/lang/Math.clamp (DDD)D
    dstore 5
    aload_1
```

#### `Llama.handleEating`

Tagged at `packages/prismarine/src/entity/javaBabyFood.ts:40`.

```diff
    invokevirtual net/minecraft/world/entity/animal/equine/Llama.setInLove (Lnet/minecraft/world/entity/player/Player;)V
    aload_0
-   invokevirtual net/minecraft/world/entity/animal/equine/Llama.getHealth ()F
-   aload_0
-   invokevirtual net/minecraft/world/entity/animal/equine/Llama.getMaxHealth ()F
-   fcmpg
-   ifge L58
+   invokevirtual net/minecraft/world/entity/animal/equine/Llama.canHealNaturally ()Z
+   ifeq L55
    fload 5
    fconst_0
    fcmpl
-   ifle L58
+   ifle L55
    aload_0
    fload 5
-   invokevirtual net/minecraft/world/entity/animal/equine/Llama.heal (F)V
+   invokevirtual net/minecraft/world/entity/animal/equine/Llama.healNaturally (F)V
    iconst_1
    istore 6
    aload_0
    invokevirtual net/minecraft/world/entity/animal/equine/Llama.isBaby ()Z
-   ifeq L92
+   ifeq L89
    iload_3
-   ifle L92
+   ifle L89
    aload_0
    invokevirtual net/minecraft/world/entity/animal/equine/Llama.isAgeLocked ()Z
-   ifne L92
+   ifne L89
    aload_0
    invokevirtual net/minecraft/world/entity/animal/equine/Llama.level ()Lnet/minecraft/world/level/Level;
…
    invokevirtual net/minecraft/world/entity/animal/equine/Llama.level ()Lnet/minecraft/world/level/Level;
    invokevirtual net/minecraft/world/level/Level.isClientSide ()Z
-   ifne L92
+   ifne L89
    aload_0
    iload_3
…
    istore 6
    iload 4
-   ifle L114
+   ifle L111
    iload 6
-   ifne L99
+   ifne L96
    aload_0
    invokevirtual net/minecraft/world/entity/animal/equine/Llama.isTamed ()Z
-   ifne L114
+   ifne L111
    aload_0
    invokevirtual net/minecraft/world/entity/animal/equine/Llama.getTemper ()I
    aload_0
    invokevirtual net/minecraft/world/entity/animal/equine/Llama.getMaxTemper ()I
-   if_icmpge L114
+   if_icmpge L111
    aload_0
    invokevirtual net/minecraft/world/entity/animal/equine/Llama.level ()Lnet/minecraft/world/level/Level;
```

22 more lines. `java:sources --list 'Llama.handleEating'` prints the listing under each `--java`.

#### `LootTable.shuffleAndSplitItems`

Tagged at `packages/prismarine/src/inventory/containerLoot.ts:88`.

```diff
  method net/minecraft/world/level/storage/loot/LootTable.shuffleAndSplitItems(Lit/unimi/dsi/fastutil/objects/ObjectArrayList;ILnet/minecraft/util/RandomSource;)V
-   invokestatic com/google/common/collect/Lists.newArrayList ()Ljava/util/ArrayList;
+   new java/util/ArrayList
+   dup
+   invokespecial java/util/ArrayList.<init> ()V
    astore 4
    aload_1
…
    aload 5
    invokeinterface java/util/Iterator.hasNext ()Z
-   ifeq L29
+   ifeq L31
    aload 5
    invokeinterface java/util/Iterator.next ()Ljava/lang/Object;
…
    aload 6
    invokevirtual net/minecraft/world/item/ItemStack.isEmpty ()Z
-   ifeq L18
+   ifeq L20
    aload 5
    invokeinterface java/util/Iterator.remove ()V
-   goto L28
+   goto L30
    aload 6
    invokevirtual net/minecraft/world/item/ItemStack.getCount ()I
    iconst_1
-   if_icmple L28
+   if_icmple L30
    aload 4
    aload 6
…
    aload 5
    invokeinterface java/util/Iterator.remove ()V
-   goto L5
+   goto L7
    iload_2
    aload_1
…
    invokeinterface java/util/List.size ()I
    isub
-   ifle L96
+   ifle L98
    aload 4
    invokeinterface java/util/List.isEmpty ()Z
-   ifne L96
+   ifne L98
    aload 4
    aload_3
…
    invokevirtual net/minecraft/world/item/ItemStack.getCount ()I
    iconst_1
-   if_icmple L75
+   if_icmple L77
    aload_3
    invokeinterface net/minecraft/util/RandomSource.nextBoolean ()Z
-   ifeq L75
+   ifeq L77
    aload 4
    aload 5
    invokeinterface java/util/List.add (Ljava/lang/Object;)Z
```

28 more lines. `java:sources --list 'LootTable.shuffleAndSplitItems'` prints the listing under each `--java`.

#### `MangrovePropaguleBlock.getStateForPlacement`

Tagged at `packages/block-behaviors/src/rules/javaPlacement.ts:807`.

```diff
  method net/minecraft/world/level/block/MangrovePropaguleBlock.getStateForPlacement(Lnet/minecraft/world/item/context/BlockPlaceContext;)Lnet/minecraft/world/level/block/state/BlockState;
    aload_1
-   invokevirtual net/minecraft/world/item/context/BlockPlaceContext.getLevel ()Lnet/minecraft/world/level/Level;
-   aload_1
-   invokevirtual net/minecraft/world/item/context/BlockPlaceContext.getClickedPos ()Lnet/minecraft/core/BlockPos;
-   invokevirtual net/minecraft/world/level/Level.getFluidState (Lnet/minecraft/core/BlockPos;)Lnet/minecraft/world/level/material/FluidState;
+   invokevirtual net/minecraft/world/item/context/BlockPlaceContext.getClickedFluidState ()Lnet/minecraft/world/level/material/FluidState;
    astore_2
    aload_2
    getstatic net/minecraft/world/level/material/Fluids.WATER Lnet/minecraft/world/level/material/FlowingFluid;
-   invokevirtual net/minecraft/world/level/material/FluidState.is (Ljava/lang/Object;)Z
+   invokevirtual net/minecraft/world/level/material/FluidState.isSourceOfType (Lnet/minecraft/world/level/material/Fluid;)Z
    istore_3
    aload_0
```

#### `MapItemSavedData.createFresh`

Tagged at `packages/prismarine/src/world/savedMap.ts:74`, `packages/prismarine/src/world/savedMap.ts:213`.

```diff
    putfield net/minecraft/world/level/saveddata/maps/MapItemSavedData.colors [B
    aload_0
-   invokestatic com/google/common/collect/Lists.newArrayList ()Ljava/util/ArrayList;
+   new java/util/ArrayList
+   dup
+   invokespecial java/util/ArrayList.<init> ()V
    putfield net/minecraft/world/level/saveddata/maps/MapItemSavedData.carriedBy Ljava/util/List;
    aload_0
-   invokestatic com/google/common/collect/Maps.newHashMap ()Ljava/util/HashMap;
+   new java/util/HashMap
+   dup
+   invokespecial java/util/HashMap.<init> ()V
    putfield net/minecraft/world/level/saveddata/maps/MapItemSavedData.carriedByPlayers Ljava/util/Map;
    aload_0
-   invokestatic com/google/common/collect/Maps.newHashMap ()Ljava/util/HashMap;
+   new java/util/HashMap
+   dup
+   invokespecial java/util/HashMap.<init> ()V
    putfield net/minecraft/world/level/saveddata/maps/MapItemSavedData.bannerMarkers Ljava/util/Map;
    aload_0
-   invokestatic com/google/common/collect/Maps.newLinkedHashMap ()Ljava/util/LinkedHashMap;
+   new java/util/LinkedHashMap
+   dup
+   invokespecial java/util/LinkedHashMap.<init> ()V
    putfield net/minecraft/world/level/saveddata/maps/MapItemSavedData.decorations Ljava/util/Map;
    aload_0
-   invokestatic com/google/common/collect/Maps.newHashMap ()Ljava/util/HashMap;
+   new java/util/HashMap
+   dup
+   invokespecial java/util/HashMap.<init> ()V
    putfield net/minecraft/world/level/saveddata/maps/MapItemSavedData.frameMarkers Ljava/util/Map;
    aload_0
```

#### `MapItemSavedData.locked()Lnet/minecraft/world/level/saveddata/maps/MapItemSavedData;`

Tagged at `packages/prismarine/src/world/savedMap.ts:325`.

```diff
    putfield net/minecraft/world/level/saveddata/maps/MapItemSavedData.colors [B
    aload_0
-   invokestatic com/google/common/collect/Lists.newArrayList ()Ljava/util/ArrayList;
+   new java/util/ArrayList
+   dup
+   invokespecial java/util/ArrayList.<init> ()V
    putfield net/minecraft/world/level/saveddata/maps/MapItemSavedData.carriedBy Ljava/util/List;
    aload_0
-   invokestatic com/google/common/collect/Maps.newHashMap ()Ljava/util/HashMap;
+   new java/util/HashMap
+   dup
+   invokespecial java/util/HashMap.<init> ()V
    putfield net/minecraft/world/level/saveddata/maps/MapItemSavedData.carriedByPlayers Ljava/util/Map;
    aload_0
-   invokestatic com/google/common/collect/Maps.newHashMap ()Ljava/util/HashMap;
+   new java/util/HashMap
+   dup
+   invokespecial java/util/HashMap.<init> ()V
    putfield net/minecraft/world/level/saveddata/maps/MapItemSavedData.bannerMarkers Ljava/util/Map;
    aload_0
-   invokestatic com/google/common/collect/Maps.newLinkedHashMap ()Ljava/util/LinkedHashMap;
+   new java/util/LinkedHashMap
+   dup
+   invokespecial java/util/LinkedHashMap.<init> ()V
    putfield net/minecraft/world/level/saveddata/maps/MapItemSavedData.decorations Ljava/util/Map;
    aload_0
-   invokestatic com/google/common/collect/Maps.newHashMap ()Ljava/util/HashMap;
+   new java/util/HashMap
+   dup
+   invokespecial java/util/HashMap.<init> ()V
    putfield net/minecraft/world/level/saveddata/maps/MapItemSavedData.frameMarkers Ljava/util/Map;
    aload_0
```

#### `MapItemSavedData.scaled`

Tagged at `packages/prismarine/src/world/savedMap.ts:338`.

```diff
    iconst_1
    iadd
+   i2l
    iconst_0
    iconst_4
-   invokestatic net/minecraft/util/Mth.clamp (III)I
+   invokestatic java/lang/Math.clamp (JII)I
    i2b
    aload_0
```

#### `MerchantOffer.getModifiedCostCount`

Tagged at `packages/prismarine/src/editions/java/javaMerchant.ts:28`.

```diff
    getfield net/minecraft/world/item/trading/MerchantOffer.specialPriceDiff I
    iadd
+   i2l
    iconst_1
    aload_1
    invokevirtual net/minecraft/world/item/trading/ItemCost.itemStack ()Lnet/minecraft/world/item/ItemStack;
    invokevirtual net/minecraft/world/item/ItemStack.getMaxStackSize ()I
-   invokestatic net/minecraft/util/Mth.clamp (III)I
+   invokestatic java/lang/Math.clamp (JII)I
    ireturn
```

#### `MerchantOffer.satisfiedBy`

Tagged at `packages/prismarine/src/inventory/merchantTrade.ts:79`.

```diff
    getfield net/minecraft/world/item/trading/MerchantOffer.specialPriceDiff I
    iadd
+   i2l
    iconst_1
    aload_1
    invokevirtual net/minecraft/world/item/trading/ItemCost.itemStack ()Lnet/minecraft/world/item/ItemStack;
    invokevirtual net/minecraft/world/item/ItemStack.getMaxStackSize ()I
-   invokestatic net/minecraft/util/Mth.clamp (III)I
+   invokestatic java/lang/Math.clamp (JII)I
    ireturn
```

#### `Mth.cos`

Tagged at `packages/math/src/javaMth.ts:111`.

```diff
  method net/minecraft/util/Mth.cos(D)F
+   dload_0
+   dconst_0
+   dcmpl
+   iflt L18
    getstatic net/minecraft/util/Mth.SIN [F
    dload_0
…
    ldc2_w double 16384
    dadd
+   ldc2_w double 0.5
+   dadd
    d2l
    ldc2_w long 65535
…
    faload
    freturn
+   getstatic net/minecraft/util/Mth.SIN [F
+   dload_0
+   dneg
+   ldc2_w double 10430.378350470453
+   dmul
+   ldc2_w double 16384
+   dadd
+   ldc2_w double 0.5
+   dadd
+   d2l
+   ldc2_w long 65535
+   land
+   l2i
+   faload
+   freturn
```

#### `Mth.outFromOrigin(IIII)Ljava/util/stream/IntStream;`

Tagged at `packages/prismarine/src/world/generators/datadriven/biomeSearch.ts:94`.

```diff
    athrow
    iload_0
+   i2l
    iload_1
    iload_2
-   invokestatic net/minecraft/util/Mth.clamp (III)I
+   invokestatic java/lang/Math.clamp (JII)I
    istore 4
    iload 4
```

#### `Mth.sin`

Tagged at `packages/math/src/javaMth.ts:110`.

```diff
  method net/minecraft/util/Mth.sin(D)F
+   dload_0
+   dconst_0
+   dcmpl
+   iflt L16
    getstatic net/minecraft/util/Mth.SIN [F
    dload_0
    ldc2_w double 10430.378350470453
    dmul
+   ldc2_w double 0.5
+   dadd
    d2l
    ldc2_w long 65535
…
    faload
    freturn
+   getstatic net/minecraft/util/Mth.SIN [F
+   dload_0
+   dneg
+   ldc2_w double 10430.378350470453
+   dmul
+   ldc2_w double 0.5
+   dadd
+   d2l
+   ldc2_w long 65535
+   land
+   l2i
+   faload
+   fneg
+   freturn
```

#### `MushroomBlock.canSurvive`

Tagged at `packages/block-behaviors/src/families/plants.ts:268`, `packages/block-behaviors/src/families/plants.ts:292`.

```diff
  method net/minecraft/world/level/block/MushroomBlock.canSurvive(Lnet/minecraft/world/level/block/state/BlockState;Lnet/minecraft/world/level/LevelReader;Lnet/minecraft/core/BlockPos;)Z
-   aload_3
-   invokevirtual net/minecraft/core/BlockPos.below ()Lnet/minecraft/core/BlockPos;
-   astore 4
    aload_2
-   aload 4
-   invokeinterface net/minecraft/world/level/LevelReader.getBlockState (Lnet/minecraft/core/BlockPos;)Lnet/minecraft/world/level/block/state/BlockState;
-   astore 5
-   aload 5
-   getstatic net/minecraft/tags/BlockTags.OVERRIDES_MUSHROOM_LIGHT_REQUIREMENT Lnet/minecraft/tags/TagKey;
-   invokevirtual net/minecraft/world/level/block/state/BlockState.is (Lnet/minecraft/tags/TagKey;)Z
-   ifeq L13
-   iconst_1
-   ireturn
-   aload_2
    aload_3
-   iconst_0
-   invokeinterface net/minecraft/world/level/LevelReader.getRawBrightness (Lnet/minecraft/core/BlockPos;I)I
-   bipush 13
-   if_icmpge L27
-   aload_0
-   aload 5
-   aload_2
-   aload 4
-   invokevirtual net/minecraft/world/level/block/MushroomBlock.mayPlaceOn (Lnet/minecraft/world/level/block/state/BlockState;Lnet/minecraft/world/level/BlockGetter;Lnet/minecraft/core/BlockPos;)Z
-   ifeq L27
-   iconst_1
-   goto L28
-   iconst_0
+   invokestatic net/minecraft/world/level/block/MushroomBlock.canSupportCenter (Lnet/minecraft/world/level/LevelReader;Lnet/minecraft/core/BlockPos;)Z
    ireturn
```

#### `NetherFossilStructure.findGenerationPoint`

Tagged at `packages/prismarine/src/world/generators/datadriven/javaStructureLegacyTemplates.ts:602`.

```diff
    invokevirtual net/minecraft/world/level/chunk/ChunkGenerator.getSeaLevel ()I
    istore 5
-   new net/minecraft/world/level/levelgen/WorldGenerationContext
-   dup
+   aload_0
+   getfield net/minecraft/world/level/levelgen/structure/structures/NetherFossilStructure.height Lnet/minecraft/world/level/levelgen/heightproviders/HeightProvider;
+   aload_2
    aload_1
    invokevirtual net/minecraft/world/level/levelgen/structure/Structure$GenerationContext.chunkGenerator ()Lnet/minecraft/world/level/chunk/ChunkGenerator;
    aload_1
    invokevirtual net/minecraft/world/level/levelgen/structure/Structure$GenerationContext.heightAccessor ()Lnet/minecraft/world/level/LevelHeightAccessor;
-   invokespecial net/minecraft/world/level/levelgen/WorldGenerationContext.<init> (Lnet/minecraft/world/level/chunk/ChunkGenerator;Lnet/minecraft/world/level/LevelHeightAccessor;)V
-   astore 6
-   aload_0
-   getfield net/minecraft/world/level/levelgen/structure/structures/NetherFossilStructure.height Lnet/minecraft/world/level/levelgen/heightproviders/HeightProvider;
-   aload_2
-   aload 6
-   invokevirtual net/minecraft/world/level/levelgen/heightproviders/HeightProvider.sample (Lnet/minecraft/util/RandomSource;Lnet/minecraft/world/level/levelgen/WorldGenerationContext;)I
-   istore 7
+   invokestatic net/minecraft/world/level/levelgen/VerticalAnchor$Context.from (Lnet/minecraft/world/level/chunk/ChunkGenerator;Lnet/minecraft/world/level/LevelHeightAccessor;)Lnet/minecraft/world/level/levelgen/VerticalAnchor$Context;
+   invokevirtual net/minecraft/world/level/levelgen/heightproviders/HeightProvider.sample (Lnet/minecraft/util/RandomSource;Lnet/minecraft/world/level/levelgen/VerticalAnchor$Context;)I
+   istore 6
    aload_1
    invokevirtual net/minecraft/world/level/levelgen/structure/Structure$GenerationContext.chunkGenerator ()Lnet/minecraft/world/level/chunk/ChunkGenerator;
…
    aload_1
    invokevirtual net/minecraft/world/level/levelgen/structure/Structure$GenerationContext.randomState ()Lnet/minecraft/world/level/levelgen/RandomState;
-   invokevirtual net/minecraft/world/level/chunk/ChunkGenerator.getBaseColumn (IILnet/minecraft/world/level/LevelHeightAccessor;Lnet/minecraft/world/level/levelgen/RandomState;)Lnet/minecraft/world/level/NoiseColumn;
-   astore 8
-   new net/minecraft/core/BlockPos$MutableBlockPos
-   dup
-   iload_3
-   iload 7
-   iload 4
-   invokespecial net/minecraft/core/BlockPos$MutableBlockPos.<init> (III)V
-   astore 9
-   iload 7
+   invokevirtual net/minecraft/world/level/chunk/ChunkGenerator.getBaseColumn (IILnet/minecraft/world/level/LevelHeightAccessor;Lnet/minecraft/world/level/levelgen/RandomState;)Lnet/minecraft/world/level/levelgen/NoiseColumn;
+   astore 7
+   iload 6
    iload 5
-   if_icmple L83
-   aload 8
-   iload 7
-   invokevirtual net/minecraft/world/level/NoiseColumn.getBlock (I)Lnet/minecraft/world/level/block/state/BlockState;
-   astore 10
-   iinc 7 -1
-   aload 8
-   iload 7
-   invokevirtual net/minecraft/world/level/NoiseColumn.getBlock (I)Lnet/minecraft/world/level/block/state/BlockState;
-   astore 11
-   aload 10
-   invokevirtual net/minecraft/world/level/block/state/BlockState.isAir ()Z
-   ifeq L82
-   aload 11
-   getstatic net/minecraft/world/level/block/Blocks.SOUL_SAND Lnet/minecraft/world/level/block/Block;
-   invokevirtual net/minecraft/world/level/block/state/BlockState.is (Ljava/lang/Object;)Z
-   ifne L83
-   aload 11
-   getstatic net/minecraft/world/level/EmptyBlockGetter.INSTANCE Lnet/minecraft/world/level/EmptyBlockGetter;
```

47 more lines. `java:sources --list 'NetherFossilStructure.findGenerationPoint'` prints the listing under each `--java`.

#### `OceanMonumentStructure.findGenerationPoint`

Tagged at `packages/prismarine/src/world/generators/datadriven/javaStructureOceanMonument.ts:1861`.

```diff
    istore_3
    aload_1
-   invokevirtual net/minecraft/world/level/levelgen/structure/Structure$GenerationContext.biomeResolver ()Lnet/minecraft/world/level/biome/BiomeResolver;
+   invokevirtual net/minecraft/world/level/levelgen/structure/Structure$GenerationContext.noiseBiomeResolver ()Lnet/minecraft/world/level/biome/NoiseBiomeResolver;
    iload_2
    aload_1
…
    iload_3
    bipush 29
-   invokeinterface net/minecraft/world/level/biome/BiomeResolver.getBiomesWithin (IIII)Ljava/util/Set;
+   invokeinterface net/minecraft/world/level/biome/NoiseBiomeResolver.getBiomesWithin (IIII)Ljava/util/Set;
    astore 4
    aload 4
```

#### `OceanRuinPieces.addClusterRuins`

Tagged at `packages/prismarine/src/world/generators/datadriven/javaStructureLegacyTemplates.ts:394`.

```diff
    return
  inlined net/minecraft/world/level/levelgen/structure/structures/OceanRuinPieces.allPositions(Lnet/minecraft/util/RandomSource;Lnet/minecraft/core/BlockPos;)Ljava/util/List;
-   invokestatic com/google/common/collect/Lists.newArrayList ()Ljava/util/ArrayList;
+   new java/util/ArrayList
+   dup
+   invokespecial java/util/ArrayList.<init> ()V
    astore_2
    aload_2
```

#### `OceanRuinPieces.addPieces`

Tagged at `packages/prismarine/src/world/generators/datadriven/javaStructureLegacyTemplates.ts:334`.

```diff
    areturn
  inlined net/minecraft/world/level/levelgen/structure/structures/OceanRuinPieces.allPositions(Lnet/minecraft/util/RandomSource;Lnet/minecraft/core/BlockPos;)Ljava/util/List;
-   invokestatic com/google/common/collect/Lists.newArrayList ()Ljava/util/ArrayList;
+   new java/util/ArrayList
+   dup
+   invokespecial java/util/ArrayList.<init> ()V
    astore_2
    aload_2
```

#### `OceanRuinPieces.allPositions`

Tagged at `packages/prismarine/src/world/generators/datadriven/javaStructureLegacyTemplates.ts:430`.

```diff
  method net/minecraft/world/level/levelgen/structure/structures/OceanRuinPieces.allPositions(Lnet/minecraft/util/RandomSource;Lnet/minecraft/core/BlockPos;)Ljava/util/List;
-   invokestatic com/google/common/collect/Lists.newArrayList ()Ljava/util/ArrayList;
+   new java/util/ArrayList
+   dup
+   invokespecial java/util/ArrayList.<init> ()V
    astore_2
    aload_2
```

#### `Painting.create`

Tagged at `packages/prismarine/src/entity/data/hangingEntities.ts:200`, `packages/prismarine/src/entity/data/paintings.ts:62`.

```diff
    invokevirtual net/minecraft/world/entity/decoration/painting/Painting.setVariant (Lnet/minecraft/core/Holder;)V
    aload_0
-   invokevirtual net/minecraft/world/entity/decoration/painting/Painting.survives ()Z
+   invokevirtual net/minecraft/world/entity/decoration/painting/Painting.canBePlaced ()Z
    ifne L8
    iconst_1
```

#### `Player.aiStep`

Tagged at `packages/prismarine/src/entity/data/experienceOrbs.ts:423`, `packages/prismarine/src/entity/playerHunger.ts:84`, `packages/prismarine/src/entity/playerHunger.ts:91`, `packages/prismarine/src/entity/playerHunger.ts:287`.

```diff
    fconst_0
    fcmpl
-   ifle L113
+   ifle L115
    aload_0
    invokevirtual net/minecraft/world/entity/player/Player.isSpectator ()Z
-   ifne L113
+   ifne L115
    aload_0
    invokevirtual net/minecraft/world/entity/player/Player.isPassenger ()Z
…
    invokevirtual net/minecraft/world/level/Level.getEntities (Lnet/minecraft/world/entity/Entity;Lnet/minecraft/world/phys/AABB;)Ljava/util/List;
    astore_2
-   invokestatic com/google/common/collect/Lists.newArrayList ()Ljava/util/ArrayList;
+   new java/util/ArrayList
+   dup
+   invokespecial java/util/ArrayList.<init> ()V
    astore_3
    aload_2
…
    aload 4
    invokeinterface java/util/Iterator.hasNext ()Z
-   ifeq L103
+   ifeq L105
    aload 4
    invokeinterface java/util/Iterator.next ()Ljava/lang/Object;
…
    getstatic net/minecraft/world/entity/EntityTypes.EXPERIENCE_ORB Lnet/minecraft/world/entity/EntityType;
    invokevirtual net/minecraft/world/entity/Entity.is (Ljava/lang/Object;)Z
-   ifeq L96
+   ifeq L98
    aload_3
    aload 5
    invokeinterface java/util/List.add (Ljava/lang/Object;)Z
    pop
-   goto L102
+   goto L104
    aload 5
    invokevirtual net/minecraft/world/entity/Entity.isRemoved ()Z
-   ifne L102
+   ifne L104
    aload_0
    aload 5
    invokevirtual net/minecraft/world/entity/player/Player.touch (Lnet/minecraft/world/entity/Entity;)V
-   goto L80
+   goto L82
    aload_3
    invokeinterface java/util/List.isEmpty ()Z
-   ifne L113
+   ifne L115
    aload_0
    aload_3
```

#### `Player.hurtServer`

Tagged at `packages/prismarine/src/entity/Difficulty.ts:16`.

```diff
    fconst_0
    fcmpl
-   ifne L64
+   ifne L73
+   aload_2
+   invokevirtual net/minecraft/world/damagesource/DamageSource.getWeaponItem ()Lnet/minecraft/world/item/ItemStack;
+   astore 4
+   aload 4
+   ifnull L71
+   aload 4
+   getstatic net/minecraft/tags/ItemTags.KNOCKS_BACK_PLAYERS_EVEN_WITH_ZERO_DAMAGE Lnet/minecraft/tags/TagKey;
+   invokevirtual net/minecraft/world/item/ItemStack.is (Lnet/minecraft/tags/TagKey;)Z
+   ifne L73
    iconst_0
    ireturn
```

#### `PlayerList.respawn`

Tagged at `packages/prismarine/src/player/PlayerSession.ts:2499`.

```diff
    new net/minecraft/network/protocol/game/ClientboundSoundPacket
    dup
-   getstatic net/minecraft/sounds/SoundEvents.RESPAWN_ANCHOR_DEPLETE Lnet/minecraft/core/Holder$Reference;
+   getstatic net/minecraft/sounds/SoundEvents.RESPAWN_ANCHOR_DEPLETE Lnet/minecraft/core/Holder;
    getstatic net/minecraft/sounds/SoundSource.BLOCKS Lnet/minecraft/sounds/SoundSource;
    aload 14
```

#### `PlayTagWithOtherKids.create`

Tagged at `packages/entity-brains/src/mobs/villager.ts:1444`.

```diff
    ireturn
  inlined net/minecraft/world/entity/ai/behavior/PlayTagWithOtherKids.checkHowManyChasersEachFriendHas(Ljava/util/List;)Ljava/util/Map;
-   invokestatic com/google/common/collect/Maps.newHashMap ()Ljava/util/HashMap;
+   new java/util/HashMap
+   dup
+   invokespecial java/util/HashMap.<init> ()V
    astore_1
    aload_0
```

#### `PointedDripstoneBlock.canGrow`

Tagged at `packages/block-behaviors/src/rules/dripstone.ts:400`.

```diff
    aload_2
    invokespecial net/minecraft/world/level/block/SpeleothemBlock.canGrow (Lnet/minecraft/world/level/LevelReader;Lnet/minecraft/core/BlockPos;)Z
-   ifeq L21
+   ifeq L18
    aload_3
    getstatic net/minecraft/world/level/material/Fluids.WATER Lnet/minecraft/world/level/material/FlowingFluid;
-   invokevirtual net/minecraft/world/level/material/FluidState.is (Ljava/lang/Object;)Z
-   ifeq L21
-   aload_3
-   invokevirtual net/minecraft/world/level/material/FluidState.isSource ()Z
-   ifeq L21
+   invokevirtual net/minecraft/world/level/material/FluidState.isSourceOfType (Lnet/minecraft/world/level/material/Fluid;)Z
+   ifeq L18
    iconst_1
-   goto L22
+   goto L19
    iconst_0
    ireturn
```

#### `PointedDripstoneBlock.getCauldronFillFluidType`

Tagged at `packages/block-behaviors/src/rules/dripstone.ts:356`.

```diff
    invokevirtual net/minecraft/server/level/ServerLevel.getBlockState (Lnet/minecraft/core/BlockPos;)Lnet/minecraft/world/level/block/state/BlockState;
    invokestatic net/minecraft/world/level/block/PointedDripstoneBlock.getFluidAboveStalactite (Lnet/minecraft/world/level/Level;Lnet/minecraft/core/BlockPos;Lnet/minecraft/world/level/block/state/BlockState;)Ljava/util/Optional;
+   invokedynamic test ()Ljava/util/function/Predicate; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;)Z, handle invokeVirtual net/minecraft/world/level/block/PointedDripstoneBlock$FluidInfo.canFillCauldron()Z, methodType (Lnet/minecraft/world/level/block/PointedDripstoneBlock$FluidInfo;)Z]
+   invokevirtual java/util/Optional.filter (Ljava/util/function/Predicate;)Ljava/util/Optional;
    invokedynamic apply ()Ljava/util/function/Function; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;)Ljava/lang/Object;, handle invokeStatic net/minecraft/world/level/block/PointedDripstoneBlock.lambda#0(Lnet/minecraft/world/level/block/PointedDripstoneBlock$FluidInfo;)Lnet/minecraft/world/level/material/Fluid;, methodType (Lnet/minecraft/world/level/block/PointedDripstoneBlock$FluidInfo;)Lnet/minecraft/world/level/material/Fluid;]
    invokevirtual java/util/Optional.map (Ljava/util/function/Function;)Ljava/util/Optional;
-   invokedynamic test ()Ljava/util/function/Predicate; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;)Z, handle invokeStatic net/minecraft/world/level/block/PointedDripstoneBlock.canFillCauldron(Lnet/minecraft/world/level/material/Fluid;)Z, methodType (Lnet/minecraft/world/level/material/Fluid;)Z]
-   invokevirtual java/util/Optional.filter (Ljava/util/function/Predicate;)Ljava/util/Optional;
    getstatic net/minecraft/world/level/material/Fluids.EMPTY Lnet/minecraft/world/level/material/Fluid;
    invokevirtual java/util/Optional.orElse (Ljava/lang/Object;)Ljava/lang/Object;
…
    getfield net/minecraft/world/level/block/PointedDripstoneBlock$FluidInfo.fluid Lnet/minecraft/world/level/material/Fluid;
    areturn
- inlined net/minecraft/world/level/block/PointedDripstoneBlock.canFillCauldron(Lnet/minecraft/world/level/material/Fluid;)Z
-   aload_0
-   getstatic net/minecraft/world/level/material/Fluids.LAVA Lnet/minecraft/world/level/material/FlowingFluid;
-   if_acmpeq L6
-   aload_0
-   getstatic net/minecraft/world/level/material/Fluids.WATER Lnet/minecraft/world/level/material/FlowingFluid;
-   if_acmpne L8
-   iconst_1
-   goto L9
-   iconst_0
-   ireturn
  inlined net/minecraft/world/level/block/PointedDripstoneBlock.findRootBlock(Lnet/minecraft/world/level/Level;Lnet/minecraft/core/BlockPos;Lnet/minecraft/world/level/block/state/BlockState;I)Ljava/util/Optional;
    aload_2
…
    getstatic net/minecraft/world/level/block/Blocks.MUD Lnet/minecraft/world/level/block/Block;
    invokevirtual net/minecraft/world/level/block/state/BlockState.is (Ljava/lang/Object;)Z
-   ifeq L22
+   ifeq L24
    aload_0
    invokevirtual net/minecraft/world/level/Level.environmentAttributes ()Lnet/minecraft/world/attribute/EnvironmentAttributeSystem;
…
    checkcast java/lang/Boolean
    invokevirtual java/lang/Boolean.booleanValue ()Z
-   ifne L22
+   ifne L24
    getstatic net/minecraft/world/level/material/Fluids.WATER Lnet/minecraft/world/level/material/FlowingFluid;
    astore 4
-   goto L27
+   iconst_1
+   istore 5
+   goto L34
    aload_0
    aload_2
    invokevirtual net/minecraft/world/level/Level.getFluidState (Lnet/minecraft/core/BlockPos;)Lnet/minecraft/world/level/material/FluidState;
+   astore 6
+   aload 6
    invokevirtual net/minecraft/world/level/material/FluidState.getType ()Lnet/minecraft/world/level/material/Fluid;
    astore 4
+   aload 6
+   invokevirtual net/minecraft/world/level/material/FluidState.isSource ()Z
+   istore 5
    new net/minecraft/world/level/block/PointedDripstoneBlock$FluidInfo
    dup
    aload_2
    aload 4
+   iload 5
    aload_3
```

4 more lines. `java:sources --list 'PointedDripstoneBlock.getCauldronFillFluidType'` prints the listing under each `--java`.

#### `PointedDripstoneBlock.getFluidAboveStalactite`

Tagged at `packages/block-behaviors/src/rules/dripstone.ts:249`.

```diff
    getstatic net/minecraft/world/level/block/Blocks.MUD Lnet/minecraft/world/level/block/Block;
    invokevirtual net/minecraft/world/level/block/state/BlockState.is (Ljava/lang/Object;)Z
-   ifeq L22
+   ifeq L24
    aload_0
    invokevirtual net/minecraft/world/level/Level.environmentAttributes ()Lnet/minecraft/world/attribute/EnvironmentAttributeSystem;
…
    checkcast java/lang/Boolean
    invokevirtual java/lang/Boolean.booleanValue ()Z
-   ifne L22
+   ifne L24
    getstatic net/minecraft/world/level/material/Fluids.WATER Lnet/minecraft/world/level/material/FlowingFluid;
    astore 4
-   goto L27
+   iconst_1
+   istore 5
+   goto L34
    aload_0
    aload_2
    invokevirtual net/minecraft/world/level/Level.getFluidState (Lnet/minecraft/core/BlockPos;)Lnet/minecraft/world/level/material/FluidState;
+   astore 6
+   aload 6
    invokevirtual net/minecraft/world/level/material/FluidState.getType ()Lnet/minecraft/world/level/material/Fluid;
    astore 4
+   aload 6
+   invokevirtual net/minecraft/world/level/material/FluidState.isSource ()Z
+   istore 5
    new net/minecraft/world/level/block/PointedDripstoneBlock$FluidInfo
    dup
    aload_2
    aload 4
+   iload 5
    aload_3
-   invokespecial net/minecraft/world/level/block/PointedDripstoneBlock$FluidInfo.<init> (Lnet/minecraft/core/BlockPos;Lnet/minecraft/world/level/material/Fluid;Lnet/minecraft/world/level/block/state/BlockState;)V
+   invokespecial net/minecraft/world/level/block/PointedDripstoneBlock$FluidInfo.<init> (Lnet/minecraft/core/BlockPos;Lnet/minecraft/world/level/material/Fluid;ZLnet/minecraft/world/level/block/state/BlockState;)V
    areturn
  inlined net/minecraft/world/level/block/PointedDripstoneBlock.lambda#1(Lnet/minecraft/world/level/block/state/BlockState;Lnet/minecraft/core/Direction;Lnet/minecraft/core/BlockPos;Lnet/minecraft/world/level/block/state/BlockState;)Z
```

#### `PointedDripstoneBlock.maybeTransferFluid`

Tagged at `packages/block-behaviors/src/rules/dripstone.ts:315`.

```diff
    ldc float 0.17578125
    fcmpl
-   ifle L9
-   fload_3
-   ldc float 0.05859375
-   fcmpl
-   ifle L9
+   ifle L5
    return
    aload_0
…
    aload_2
    invokestatic net/minecraft/world/level/block/PointedDripstoneBlock.isStalactiteStartPos (Lnet/minecraft/world/level/block/state/BlockState;Lnet/minecraft/world/level/LevelReader;Lnet/minecraft/core/BlockPos;)Z
-   ifne L15
+   ifne L11
    return
    aload_1
…
    aload 4
    invokevirtual java/util/Optional.isEmpty ()Z
-   ifeq L24
+   ifeq L20
    return
    aload 4
    invokevirtual java/util/Optional.get ()Ljava/lang/Object;
    checkcast net/minecraft/world/level/block/PointedDripstoneBlock$FluidInfo
-   getfield net/minecraft/world/level/block/PointedDripstoneBlock$FluidInfo.fluid Lnet/minecraft/world/level/material/Fluid;
    astore 5
    aload 5
-   getstatic net/minecraft/world/level/material/Fluids.WATER Lnet/minecraft/world/level/material/FlowingFluid;
-   if_acmpne L35
-   ldc float 0.17578125
-   fstore 6
-   goto L42
+   invokevirtual net/minecraft/world/level/block/PointedDripstoneBlock$FluidInfo.canFillCauldron ()Z
+   ifne L28
+   return
    aload 5
-   getstatic net/minecraft/world/level/material/Fluids.LAVA Lnet/minecraft/world/level/material/FlowingFluid;
-   if_acmpne L41
-   ldc float 0.05859375
-   fstore 6
-   goto L42
+   getfield net/minecraft/world/level/block/PointedDripstoneBlock$FluidInfo.fluid Lnet/minecraft/world/level/material/Fluid;
+   astore 6
+   aload 6
+   invokevirtual net/minecraft/world/level/material/Fluid.dripstoneTransferProbability ()Ljava/util/OptionalDouble;
+   astore 7
+   aload 7
+   invokevirtual java/util/OptionalDouble.isEmpty ()Z
+   ifeq L38
    return
    fload_3
-   fload 6
-   fcmpl
-   iflt L47
+   f2d
+   aload 7
+   invokevirtual java/util/OptionalDouble.getAsDouble ()D
+   dcmpl
```

162 more lines. `java:sources --list 'PointedDripstoneBlock.maybeTransferFluid'` prints the listing under each `--java`.

#### `PoiTypes.HOME`

Tagged at `packages/prismarine/src/entity/data/poi.ts:140`.

```diff
- field net/minecraft/world/entity/ai/village/poi/PoiTypes.HOME Lnet/minecraft/resources/ResourceKey;
+ field net/minecraft/world/entity/ai/village/poi/PoiTypes.HOME Lnet/minecraft/core/Holder;
  inlined net/minecraft/world/entity/ai/village/poi/PoiTypes.<clinit>()V
-   ldc string "armorer"
-   invokestatic net/minecraft/world/entity/ai/village/poi/PoiTypes.createKey (Ljava/lang/String;)Lnet/minecraft/resources/ResourceKey;
-   putstatic net/minecraft/world/entity/ai/village/poi/PoiTypes.ARMORER Lnet/minecraft/resources/ResourceKey;
-   ldc string "butcher"
-   invokestatic net/minecraft/world/entity/ai/village/poi/PoiTypes.createKey (Ljava/lang/String;)Lnet/minecraft/resources/ResourceKey;
-   putstatic net/minecraft/world/entity/ai/village/poi/PoiTypes.BUTCHER Lnet/minecraft/resources/ResourceKey;
-   ldc string "cartographer"
-   invokestatic net/minecraft/world/entity/ai/village/poi/PoiTypes.createKey (Ljava/lang/String;)Lnet/minecraft/resources/ResourceKey;
-   putstatic net/minecraft/world/entity/ai/village/poi/PoiTypes.CARTOGRAPHER Lnet/minecraft/resources/ResourceKey;
-   ldc string "cleric"
-   invokestatic net/minecraft/world/entity/ai/village/poi/PoiTypes.createKey (Ljava/lang/String;)Lnet/minecraft/resources/ResourceKey;
-   putstatic net/minecraft/world/entity/ai/village/poi/PoiTypes.CLERIC Lnet/minecraft/resources/ResourceKey;
-   ldc string "farmer"
-   invokestatic net/minecraft/world/entity/ai/village/poi/PoiTypes.createKey (Ljava/lang/String;)Lnet/minecraft/resources/ResourceKey;
-   putstatic net/minecraft/world/entity/ai/village/poi/PoiTypes.FARMER Lnet/minecraft/resources/ResourceKey;
-   ldc string "fisherman"
-   invokestatic net/minecraft/world/entity/ai/village/poi/PoiTypes.createKey (Ljava/lang/String;)Lnet/minecraft/resources/ResourceKey;
-   putstatic net/minecraft/world/entity/ai/village/poi/PoiTypes.FISHERMAN Lnet/minecraft/resources/ResourceKey;
-   ldc string "fletcher"
-   invokestatic net/minecraft/world/entity/ai/village/poi/PoiTypes.createKey (Ljava/lang/String;)Lnet/minecraft/resources/ResourceKey;
-   putstatic net/minecraft/world/entity/ai/village/poi/PoiTypes.FLETCHER Lnet/minecraft/resources/ResourceKey;
-   ldc string "leatherworker"
-   invokestatic net/minecraft/world/entity/ai/village/poi/PoiTypes.createKey (Ljava/lang/String;)Lnet/minecraft/resources/ResourceKey;
-   putstatic net/minecraft/world/entity/ai/village/poi/PoiTypes.LEATHERWORKER Lnet/minecraft/resources/ResourceKey;
-   ldc string "librarian"
-   invokestatic net/minecraft/world/entity/ai/village/poi/PoiTypes.createKey (Ljava/lang/String;)Lnet/minecraft/resources/ResourceKey;
-   putstatic net/minecraft/world/entity/ai/village/poi/PoiTypes.LIBRARIAN Lnet/minecraft/resources/ResourceKey;
-   ldc string "mason"
-   invokestatic net/minecraft/world/entity/ai/village/poi/PoiTypes.createKey (Ljava/lang/String;)Lnet/minecraft/resources/ResourceKey;
-   putstatic net/minecraft/world/entity/ai/village/poi/PoiTypes.MASON Lnet/minecraft/resources/ResourceKey;
-   ldc string "shepherd"
-   invokestatic net/minecraft/world/entity/ai/village/poi/PoiTypes.createKey (Ljava/lang/String;)Lnet/minecraft/resources/ResourceKey;
-   putstatic net/minecraft/world/entity/ai/village/poi/PoiTypes.SHEPHERD Lnet/minecraft/resources/ResourceKey;
-   ldc string "toolsmith"
-   invokestatic net/minecraft/world/entity/ai/village/poi/PoiTypes.createKey (Ljava/lang/String;)Lnet/minecraft/resources/ResourceKey;
-   putstatic net/minecraft/world/entity/ai/village/poi/PoiTypes.TOOLSMITH Lnet/minecraft/resources/ResourceKey;
-   ldc string "weaponsmith"
-   invokestatic net/minecraft/world/entity/ai/village/poi/PoiTypes.createKey (Ljava/lang/String;)Lnet/minecraft/resources/ResourceKey;
-   putstatic net/minecraft/world/entity/ai/village/poi/PoiTypes.WEAPONSMITH Lnet/minecraft/resources/ResourceKey;
-   ldc string "home"
-   invokestatic net/minecraft/world/entity/ai/village/poi/PoiTypes.createKey (Ljava/lang/String;)Lnet/minecraft/resources/ResourceKey;
-   putstatic net/minecraft/world/entity/ai/village/poi/PoiTypes.HOME Lnet/minecraft/resources/ResourceKey;
-   ldc string "meeting"
-   invokestatic net/minecraft/world/entity/ai/village/poi/PoiTypes.createKey (Ljava/lang/String;)Lnet/minecraft/resources/ResourceKey;
-   putstatic net/minecraft/world/entity/ai/village/poi/PoiTypes.MEETING Lnet/minecraft/resources/ResourceKey;
-   ldc string "beehive"
-   invokestatic net/minecraft/world/entity/ai/village/poi/PoiTypes.createKey (Ljava/lang/String;)Lnet/minecraft/resources/ResourceKey;
-   putstatic net/minecraft/world/entity/ai/village/poi/PoiTypes.BEEHIVE Lnet/minecraft/resources/ResourceKey;
-   ldc string "bee_nest"
-   invokestatic net/minecraft/world/entity/ai/village/poi/PoiTypes.createKey (Ljava/lang/String;)Lnet/minecraft/resources/ResourceKey;
-   putstatic net/minecraft/world/entity/ai/village/poi/PoiTypes.BEE_NEST Lnet/minecraft/resources/ResourceKey;
-   ldc string "nether_portal"
-   invokestatic net/minecraft/world/entity/ai/village/poi/PoiTypes.createKey (Ljava/lang/String;)Lnet/minecraft/resources/ResourceKey;
-   putstatic net/minecraft/world/entity/ai/village/poi/PoiTypes.NETHER_PORTAL Lnet/minecraft/resources/ResourceKey;
-   ldc string "lodestone"
-   invokestatic net/minecraft/world/entity/ai/village/poi/PoiTypes.createKey (Ljava/lang/String;)Lnet/minecraft/resources/ResourceKey;
-   putstatic net/minecraft/world/entity/ai/village/poi/PoiTypes.LODESTONE Lnet/minecraft/resources/ResourceKey;
```

228 more lines. `java:sources --list 'PoiTypes.HOME'` prints the listing under each `--java`.

#### `PortalForcer.createPortal`

Tagged at `packages/block-behaviors/src/rules/portal.ts:562`, `packages/prismarine/src/world/portal/create.ts:28`.

```diff
    ldc2_w double -1
    dcmpl
-   ifne L309
+   ifne L310
    aload_0
    getfield net/minecraft/world/level/portal/PortalForcer.level Lnet/minecraft/server/level/ServerLevel;
…
    aload_1
    invokevirtual net/minecraft/core/BlockPos.getY ()I
+   i2l
    iload 14
    iload 15
-   invokestatic net/minecraft/util/Mth.clamp (III)I
+   invokestatic java/lang/Math.clamp (JII)I
    aload_1
    invokevirtual net/minecraft/core/BlockPos.getZ ()I
…
    iload 17
    iconst_2
-   if_icmpge L309
+   if_icmpge L310
    iconst_0
    istore 18
    iload 18
    iconst_2
-   if_icmpge L307
+   if_icmpge L308
    iconst_m1
    istore 19
    iload 19
    iconst_3
-   if_icmpge L305
+   if_icmpge L306
    iload 19
-   ifge L271
+   ifge L272
    getstatic net/minecraft/world/level/block/Blocks.OBSIDIAN Lnet/minecraft/world/level/block/Block;
    invokevirtual net/minecraft/world/level/block/Block.defaultBlockState ()Lnet/minecraft/world/level/block/state/BlockState;
-   goto L273
+   goto L274
    getstatic net/minecraft/world/level/block/Blocks.AIR Lnet/minecraft/world/level/block/Block;
    invokevirtual net/minecraft/world/level/block/Block.defaultBlockState ()Lnet/minecraft/world/level/block/state/BlockState;
…
    pop
    iinc 19 1
-   goto L263
+   goto L264
    iinc 18 1
-   goto L258
+   goto L259
    iinc 17 1
-   goto L253
+   goto L254
    iconst_m1
    istore 14
    iload 14
    iconst_3
-   if_icmpge L355
+   if_icmpge L356
    iconst_m1
```

56 more lines. `java:sources --list 'PortalForcer.createPortal'` prints the listing under each `--java`.

#### `PortalForcer.findClosestPortalPosition`

Tagged at `packages/prismarine/src/world/portal/PortalIndex.ts:60`, `packages/prismarine/src/world/portal/rules.ts:32`.

```diff
  inlined net/minecraft/world/level/portal/PortalForcer.lambda#0(Lnet/minecraft/core/Holder;)Z
    aload_0
-   getstatic net/minecraft/world/entity/ai/village/poi/PoiTypes.NETHER_PORTAL Lnet/minecraft/resources/ResourceKey;
+   getstatic net/minecraft/world/entity/ai/village/poi/PoiTypeIds.NETHER_PORTAL Lnet/minecraft/resources/ResourceKey;
    invokeinterface net/minecraft/core/Holder.is (Lnet/minecraft/resources/ResourceKey;)Z
    ireturn
```

#### `PortalShape.getRelativePosition`

Tagged at `packages/prismarine/src/world/portal/search.ts:161`.

```diff
    dconst_0
    dconst_1
-   invokestatic net/minecraft/util/Mth.clamp (DDD)D
+   invokestatic java/lang/Math.clamp (DDD)D
    dstore 9
    goto L49
…
    dconst_0
    dconst_1
-   invokestatic net/minecraft/util/Mth.clamp (DDD)D
+   invokestatic java/lang/Math.clamp (DDD)D
    dstore 11
    goto L73
```

#### `Potions.SWIFTNESS`

Tagged at `packages/prismarine/src/entity/javaGoals.ts:30`.

```diff
    invokestatic net/minecraft/world/item/alchemy/Potions.register (Lnet/minecraft/resources/ResourceKey;Lnet/minecraft/world/item/alchemy/Potion;)Lnet/minecraft/core/Holder;
    putstatic net/minecraft/world/item/alchemy/Potions.INFESTED Lnet/minecraft/core/Holder;
+   getstatic net/minecraft/world/item/alchemy/PotionIds.FREEZING Lnet/minecraft/resources/ResourceKey;
+   new net/minecraft/world/item/alchemy/Potion
+   dup
+   ldc string "freezing"
+   iconst_1
+   anewarray net/minecraft/world/effect/MobEffectInstance
+   dup
+   iconst_0
+   new net/minecraft/world/effect/MobEffectInstance
+   dup
+   getstatic net/minecraft/world/effect/MobEffects.FREEZING Lnet/minecraft/core/Holder;
+   sipush 900
+   invokespecial net/minecraft/world/effect/MobEffectInstance.<init> (Lnet/minecraft/core/Holder;I)V
+   aastore
+   invokespecial net/minecraft/world/item/alchemy/Potion.<init> (Ljava/lang/String;[Lnet/minecraft/world/effect/MobEffectInstance;)V
+   invokestatic net/minecraft/world/item/alchemy/Potions.register (Lnet/minecraft/resources/ResourceKey;Lnet/minecraft/world/item/alchemy/Potion;)Lnet/minecraft/core/Holder;
+   putstatic net/minecraft/world/item/alchemy/Potions.FREEZING Lnet/minecraft/core/Holder;
+   getstatic net/minecraft/world/item/alchemy/PotionIds.LONG_FREEZING Lnet/minecraft/resources/ResourceKey;
+   new net/minecraft/world/item/alchemy/Potion
+   dup
+   ldc string "freezing"
+   iconst_1
+   anewarray net/minecraft/world/effect/MobEffectInstance
+   dup
+   iconst_0
+   new net/minecraft/world/effect/MobEffectInstance
+   dup
+   getstatic net/minecraft/world/effect/MobEffects.FREEZING Lnet/minecraft/core/Holder;
+   sipush 1800
+   invokespecial net/minecraft/world/effect/MobEffectInstance.<init> (Lnet/minecraft/core/Holder;I)V
+   aastore
+   invokespecial net/minecraft/world/item/alchemy/Potion.<init> (Ljava/lang/String;[Lnet/minecraft/world/effect/MobEffectInstance;)V
+   invokestatic net/minecraft/world/item/alchemy/Potions.register (Lnet/minecraft/resources/ResourceKey;Lnet/minecraft/world/item/alchemy/Potion;)Lnet/minecraft/core/Holder;
+   putstatic net/minecraft/world/item/alchemy/Potions.LONG_FREEZING Lnet/minecraft/core/Holder;
    return
  inlined net/minecraft/world/item/alchemy/Potions.register(Lnet/minecraft/resources/ResourceKey;Lnet/minecraft/world/item/alchemy/Potion;)Lnet/minecraft/core/Holder;
```

#### `SegmentableBlock.getStateForPlacement`

Tagged at `packages/block-behaviors/src/rules/javaPlacement.ts:746`.

```diff
  method net/minecraft/world/level/block/SegmentableBlock.getStateForPlacement(Lnet/minecraft/world/item/context/BlockPlaceContext;Lnet/minecraft/world/level/block/Block;Lnet/minecraft/world/level/block/state/properties/IntegerProperty;Lnet/minecraft/world/level/block/state/properties/EnumProperty;)Lnet/minecraft/world/level/block/state/BlockState;
    aload_1
-   invokevirtual net/minecraft/world/item/context/BlockPlaceContext.getLevel ()Lnet/minecraft/world/level/Level;
-   aload_1
-   invokevirtual net/minecraft/world/item/context/BlockPlaceContext.getClickedPos ()Lnet/minecraft/core/BlockPos;
-   invokevirtual net/minecraft/world/level/Level.getBlockState (Lnet/minecraft/core/BlockPos;)Lnet/minecraft/world/level/block/state/BlockState;
+   invokevirtual net/minecraft/world/item/context/BlockPlaceContext.getClickedBlockState ()Lnet/minecraft/world/level/block/state/BlockState;
    astore 5
    aload 5
    aload_2
    invokevirtual net/minecraft/world/level/block/state/BlockState.is (Ljava/lang/Object;)Z
-   ifeq L25
+   ifeq L22
    aload 5
    aload_3
```

#### `ServerboundChangeDifficultyPacket.STREAM_CODEC`

Tagged at `packages/protocol/src/java/packet/play.ts:2113`.

```diff
  field net/minecraft/network/protocol/game/ServerboundChangeDifficultyPacket.STREAM_CODEC Lnet/minecraft/network/codec/StreamCodec;
  inlined net/minecraft/network/protocol/game/ServerboundChangeDifficultyPacket.<clinit>()V
-   getstatic net/minecraft/world/Difficulty.STREAM_CODEC Lnet/minecraft/network/codec/StreamCodec;
+   getstatic net/minecraft/world/Difficulty.STREAM_CODEC Lnet/minecraft/network/codec/EnumStreamCodec;
    invokedynamic apply ()Ljava/util/function/Function; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;)Ljava/lang/Object;, handle invokeVirtual net/minecraft/network/protocol/game/ServerboundChangeDifficultyPacket.difficulty()Lnet/minecraft/world/Difficulty;, methodType (Lnet/minecraft/network/protocol/game/ServerboundChangeDifficultyPacket;)Lnet/minecraft/world/Difficulty;]
    invokedynamic apply ()Ljava/util/function/Function; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;)Ljava/lang/Object;, handle newInvokeSpecial net/minecraft/network/protocol/game/ServerboundChangeDifficultyPacket.<init>(Lnet/minecraft/world/Difficulty;)V, methodType (Lnet/minecraft/world/Difficulty;)Lnet/minecraft/network/protocol/game/ServerboundChangeDifficultyPacket;]
```

#### `ServerboundChangeGameModePacket.STREAM_CODEC`

Tagged at `packages/protocol/src/java/packet/play.ts:1066`.

```diff
  field net/minecraft/network/protocol/game/ServerboundChangeGameModePacket.STREAM_CODEC Lnet/minecraft/network/codec/StreamCodec;
  inlined net/minecraft/network/protocol/game/ServerboundChangeGameModePacket.<clinit>()V
-   getstatic net/minecraft/world/level/GameType.STREAM_CODEC Lnet/minecraft/network/codec/StreamCodec;
+   getstatic net/minecraft/world/level/GameType.STREAM_CODEC Lnet/minecraft/network/codec/EnumStreamCodec;
    invokedynamic apply ()Ljava/util/function/Function; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;)Ljava/lang/Object;, handle invokeVirtual net/minecraft/network/protocol/game/ServerboundChangeGameModePacket.mode()Lnet/minecraft/world/level/GameType;, methodType (Lnet/minecraft/network/protocol/game/ServerboundChangeGameModePacket;)Lnet/minecraft/world/level/GameType;]
    invokedynamic apply ()Ljava/util/function/Function; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;)Ljava/lang/Object;, handle newInvokeSpecial net/minecraft/network/protocol/game/ServerboundChangeGameModePacket.<init>(Lnet/minecraft/world/level/GameType;)V, methodType (Lnet/minecraft/world/level/GameType;)Lnet/minecraft/network/protocol/game/ServerboundChangeGameModePacket;]
```

#### `ServerboundCustomPayloadPacket.STREAM_CODEC`

Tagged at `packages/protocol/src/java/packet/configuration.ts:113`, `packages/protocol/src/java/packet/play.ts:222`.

```diff
  inlined net/minecraft/network/protocol/common/ServerboundCustomPayloadPacket.<clinit>()V
    invokedynamic create ()Lnet/minecraft/network/protocol/common/custom/CustomPacketPayload$FallbackProvider; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Lnet/minecraft/resources/Identifier;)Lnet/minecraft/network/codec/StreamCodec;, handle invokeStatic net/minecraft/network/protocol/common/ServerboundCustomPayloadPacket.lambda#0(Lnet/minecraft/resources/Identifier;)Lnet/minecraft/network/codec/StreamCodec;, methodType (Lnet/minecraft/resources/Identifier;)Lnet/minecraft/network/codec/StreamCodec;]
-   iconst_1
-   anewarray net/minecraft/network/protocol/common/custom/CustomPacketPayload$TypeAndCodec
-   dup
-   iconst_0
-   new net/minecraft/network/protocol/common/custom/CustomPacketPayload$TypeAndCodec
+   new java/util/ArrayList
    dup
-   getstatic net/minecraft/network/protocol/common/custom/BrandPayload.TYPE Lnet/minecraft/network/protocol/common/custom/CustomPacketPayload$Type;
-   getstatic net/minecraft/network/protocol/common/custom/BrandPayload.STREAM_CODEC Lnet/minecraft/network/codec/StreamCodec;
-   invokespecial net/minecraft/network/protocol/common/custom/CustomPacketPayload$TypeAndCodec.<init> (Lnet/minecraft/network/protocol/common/custom/CustomPacketPayload$Type;Lnet/minecraft/network/codec/StreamCodec;)V
-   aastore
-   invokestatic com/google/common/collect/Lists.newArrayList ([Ljava/lang/Object;)Ljava/util/ArrayList;
+   invokespecial java/util/ArrayList.<init> ()V
    invokedynamic accept ()Ljava/util/function/Consumer; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;)V, handle invokeStatic net/minecraft/network/protocol/common/ServerboundCustomPayloadPacket.lambda#1(Ljava/util/ArrayList;)V, methodType (Ljava/util/ArrayList;)V]
    invokestatic net/minecraft/util/Util.make (Ljava/lang/Object;Ljava/util/function/Consumer;)Ljava/lang/Object;
…
    areturn
  inlined net/minecraft/network/protocol/common/ServerboundCustomPayloadPacket.lambda#1(Ljava/util/ArrayList;)V
+   aload_0
+   new net/minecraft/network/protocol/common/custom/CustomPacketPayload$TypeAndCodec
+   dup
+   getstatic net/minecraft/network/protocol/common/custom/BrandPayload.TYPE Lnet/minecraft/network/protocol/common/custom/CustomPacketPayload$Type;
+   getstatic net/minecraft/network/protocol/common/custom/BrandPayload.STREAM_CODEC Lnet/minecraft/network/codec/StreamCodec;
+   invokespecial net/minecraft/network/protocol/common/custom/CustomPacketPayload$TypeAndCodec.<init> (Lnet/minecraft/network/protocol/common/custom/CustomPacketPayload$Type;Lnet/minecraft/network/codec/StreamCodec;)V
+   invokevirtual java/util/ArrayList.add (Ljava/lang/Object;)Z
+   pop
+   aload_0
+   new net/minecraft/network/protocol/common/custom/CustomPacketPayload$TypeAndCodec
+   dup
+   getstatic net/minecraft/network/protocol/common/custom/ModListPayload.TYPE Lnet/minecraft/network/protocol/common/custom/CustomPacketPayload$Type;
+   getstatic net/minecraft/network/protocol/common/custom/ModListPayload.STREAM_CODEC Lnet/minecraft/network/codec/StreamCodec;
+   invokespecial net/minecraft/network/protocol/common/custom/CustomPacketPayload$TypeAndCodec.<init> (Lnet/minecraft/network/protocol/common/custom/CustomPacketPayload$Type;Lnet/minecraft/network/codec/StreamCodec;)V
+   invokevirtual java/util/ArrayList.add (Ljava/lang/Object;)Z
+   pop
    return
```

#### `ServerboundKeyPacket.STREAM_CODEC`

Tagged at `packages/protocol/src/java/packet/login.ts:41`.

```diff
  field net/minecraft/network/protocol/login/ServerboundKeyPacket.STREAM_CODEC Lnet/minecraft/network/codec/StreamCodec;
  inlined net/minecraft/network/protocol/login/ServerboundKeyPacket.<clinit>()V
-   invokedynamic encode ()Lnet/minecraft/network/codec/StreamMemberEncoder; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;Ljava/lang/Object;)V, handle invokeVirtual net/minecraft/network/protocol/login/ServerboundKeyPacket.write(Lnet/minecraft/network/FriendlyByteBuf;)V, methodType (Lnet/minecraft/network/protocol/login/ServerboundKeyPacket;Lnet/minecraft/network/FriendlyByteBuf;)V]
-   invokedynamic decode ()Lnet/minecraft/network/codec/StreamDecoder; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;)Ljava/lang/Object;, handle newInvokeSpecial net/minecraft/network/protocol/login/ServerboundKeyPacket.<init>(Lnet/minecraft/network/FriendlyByteBuf;)V, methodType (Lnet/minecraft/network/FriendlyByteBuf;)Lnet/minecraft/network/protocol/login/ServerboundKeyPacket;]
-   invokestatic net/minecraft/network/protocol/Packet.codec (Lnet/minecraft/network/codec/StreamMemberEncoder;Lnet/minecraft/network/codec/StreamDecoder;)Lnet/minecraft/network/codec/StreamCodec;
+   getstatic net/minecraft/network/codec/ByteBufCodecs.X509_XDH_PUBLIC_KEY Lnet/minecraft/network/codec/StreamCodec;
+   invokedynamic apply ()Ljava/util/function/Function; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;)Ljava/lang/Object;, handle invokeVirtual net/minecraft/network/protocol/login/ServerboundKeyPacket.clientKey()Ljava/security/PublicKey;, methodType (Lnet/minecraft/network/protocol/login/ServerboundKeyPacket;)Ljava/security/PublicKey;]
+   bipush 32
+   invokestatic net/minecraft/network/codec/ByteBufCodecs.fixedSizeByteArray (I)Lnet/minecraft/network/codec/StreamCodec;
+   invokedynamic apply ()Ljava/util/function/Function; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;)Ljava/lang/Object;, handle invokeVirtual net/minecraft/network/protocol/login/ServerboundKeyPacket.signature()[B, methodType (Lnet/minecraft/network/protocol/login/ServerboundKeyPacket;)[B]
+   invokedynamic apply ()Ljava/util/function/BiFunction; java/lang/invoke/LambdaMetafactory.metafactory [methodType (Ljava/lang/Object;Ljava/lang/Object;)Ljava/lang/Object;, handle newInvokeSpecial net/minecraft/network/protocol/login/ServerboundKeyPacket.<init>(Ljava/security/PublicKey;[B)V, methodType (Ljava/security/PublicKey;[B)Lnet/minecraft/network/protocol/login/ServerboundKeyPacket;]
+   invokestatic net/minecraft/network/codec/StreamCodec.composite (Lnet/minecraft/network/codec/StreamCodec;Ljava/util/function/Function;Lnet/minecraft/network/codec/StreamCodec;Ljava/util/function/Function;Ljava/util/function/BiFunction;)Lnet/minecraft/network/codec/StreamCodec;
    putstatic net/minecraft/network/protocol/login/ServerboundKeyPacket.STREAM_CODEC Lnet/minecraft/network/codec/StreamCodec;
    return
- inlined net/minecraft/network/protocol/login/ServerboundKeyPacket.write(Lnet/minecraft/network/FriendlyByteBuf;)V
-   aload_1
-   aload_0
-   getfield net/minecraft/network/protocol/login/ServerboundKeyPacket.keybytes [B
-   invokevirtual net/minecraft/network/FriendlyByteBuf.writeByteArray ([B)Lnet/minecraft/network/FriendlyByteBuf;
-   pop
-   aload_1
-   aload_0
-   getfield net/minecraft/network/protocol/login/ServerboundKeyPacket.encryptedChallenge [B
-   invokevirtual net/minecraft/network/FriendlyByteBuf.writeByteArray ([B)Lnet/minecraft/network/FriendlyByteBuf;
-   pop
-   return
- inlined net/minecraft/network/protocol/login/ServerboundKeyPacket.<init>(Lnet/minecraft/network/FriendlyByteBuf;)V
-   aload_0
-   invokespecial java/lang/Object.<init> ()V
-   aload_0
-   aload_1
-   invokevirtual net/minecraft/network/FriendlyByteBuf.readByteArray ()[B
-   putfield net/minecraft/network/protocol/login/ServerboundKeyPacket.keybytes [B
-   aload_0
-   aload_1
-   invokevirtual net/minecraft/network/FriendlyByteBuf.readByteArray ()[B
-   putfield net/minecraft/network/protocol/login/ServerboundKeyPacket.encryptedChallenge [B
-   return
```

#### `ServerChunkCache.tickChunks()V`

Tagged at `packages/prismarine/src/world/World.ts:4056`, `packages/prismarine/src/world/WorldSystems.ts:689`.

```diff
  method net/minecraft/server/level/ServerChunkCache.tickChunks()V
-   aload_0
-   getfield net/minecraft/server/level/ServerChunkCache.level Lnet/minecraft/server/level/ServerLevel;
-   invokevirtual net/minecraft/server/level/ServerLevel.isDebug ()Z
-   ifeq L5
-   return
    invokestatic net/minecraft/util/profiling/Profiler.get ()Lnet/minecraft/util/profiling/ProfilerFiller;
    astore_1
…
    invokevirtual net/minecraft/server/level/ServerLevel.tickRateManager ()Lnet/minecraft/world/TickRateManager;
    invokevirtual net/minecraft/world/TickRateManager.runsNormally ()Z
-   ifeq L23
+   ifeq L18
    aload_1
    ldc string "tickingChunks"
```

#### `ServerLevel.findLightningTargetAround`

Tagged at `packages/prismarine/src/world/thunder.ts:12`, `packages/prismarine/src/world/thunder.ts:68`.

```diff
  inlined net/minecraft/server/level/ServerLevel.lambda#1(Lnet/minecraft/core/Holder;)Z
    aload_0
-   getstatic net/minecraft/world/entity/ai/village/poi/PoiTypes.LIGHTNING_ROD Lnet/minecraft/resources/ResourceKey;
+   getstatic net/minecraft/world/entity/ai/village/poi/PoiTypeIds.LIGHTNING_ROD Lnet/minecraft/resources/ResourceKey;
    invokeinterface net/minecraft/core/Holder.is (Lnet/minecraft/resources/ResourceKey;)Z
    ireturn
```

#### `ServerPlaceRecipe.placeRecipe(Lnet/minecraft/recipebook/ServerPlaceRecipe$CraftingMenuAccess;IILjava/util/List;Ljava/util/List;Lnet/minecraft/world/entity/player/Inventory;Lnet/minecraft/world/item/crafting/RecipeHolder;ZZ)Lnet/minecraft/world/inventory/RecipeBookMenu$PostPlaceAction;`

Tagged at `packages/prismarine/src/crafting/placeRecipe.ts:232`.

```diff
    return
  inlined net/minecraft/recipebook/ServerPlaceRecipe.testClearGrid()Z
-   invokestatic com/google/common/collect/Lists.newArrayList ()Ljava/util/ArrayList;
+   new java/util/ArrayList
+   dup
+   invokespecial java/util/ArrayList.<init> ()V
    astore_1
    aload_0
…
    aload_3
    invokeinterface java/util/Iterator.hasNext ()Z
-   ifeq L92
+   ifeq L94
    aload_3
    invokeinterface java/util/Iterator.next ()Ljava/lang/Object;
…
    aload 5
    invokevirtual net/minecraft/world/item/ItemStack.isEmpty ()Z
-   ifeq L24
-   goto L9
+   ifeq L26
+   goto L11
    aload_0
    getfield net/minecraft/recipebook/ServerPlaceRecipe.inventory Lnet/minecraft/world/entity/player/Inventory;
…
    iload 6
    iconst_m1
-   if_icmpne L86
+   if_icmpne L88
    aload_1
    invokeinterface java/util/List.size ()I
    iload_2
-   if_icmpgt L86
+   if_icmpgt L88
    aload_1
    invokeinterface java/util/List.iterator ()Ljava/util/Iterator;
…
    aload 7
    invokeinterface java/util/Iterator.hasNext ()Z
-   ifeq L72
+   ifeq L74
    aload 7
    invokeinterface java/util/Iterator.next ()Ljava/lang/Object;
…
    aload 5
    invokestatic net/minecraft/world/item/ItemStack.isSameItem (Lnet/minecraft/world/item/ItemStack;Lnet/minecraft/world/item/ItemStack;)Z
-   ifeq L71
+   ifeq L73
    aload 8
    invokevirtual net/minecraft/world/item/ItemStack.getCount ()I
    aload 8
    invokevirtual net/minecraft/world/item/ItemStack.getMaxStackSize ()I
-   if_icmpeq L71
+   if_icmpeq L73
    aload 8
    invokevirtual net/minecraft/world/item/ItemStack.getCount ()I
…
    aload 8
    invokevirtual net/minecraft/world/item/ItemStack.getMaxStackSize ()I
-   if_icmpgt L71
```

37 more lines. `java:sources --list 'ServerPlaceRecipe.placeRecipe(Lnet/minecraft/recipebook/ServerPlaceRecipe$CraftingMenuAccess;IILjava/util/List;Ljava/util/List;Lnet/minecraft/world/entity/player/Inventory;Lnet/minecraft/world/item/crafting/RecipeHolder;ZZ)Lnet/minecraft/world/inventory/RecipeBookMenu$PostPlaceAction;'` prints the listing under each `--java`.

#### `ServerPlaceRecipe.testClearGrid`

Tagged at `packages/prismarine/src/crafting/placeRecipe.ts:82`.

```diff
  method net/minecraft/recipebook/ServerPlaceRecipe.testClearGrid()Z
-   invokestatic com/google/common/collect/Lists.newArrayList ()Ljava/util/ArrayList;
+   new java/util/ArrayList
+   dup
+   invokespecial java/util/ArrayList.<init> ()V
    astore_1
    aload_0
…
    aload_3
    invokeinterface java/util/Iterator.hasNext ()Z
-   ifeq L92
+   ifeq L94
    aload_3
    invokeinterface java/util/Iterator.next ()Ljava/lang/Object;
…
    aload 5
    invokevirtual net/minecraft/world/item/ItemStack.isEmpty ()Z
-   ifeq L24
-   goto L9
+   ifeq L26
+   goto L11
    aload_0
    getfield net/minecraft/recipebook/ServerPlaceRecipe.inventory Lnet/minecraft/world/entity/player/Inventory;
…
    iload 6
    iconst_m1
-   if_icmpne L86
+   if_icmpne L88
    aload_1
    invokeinterface java/util/List.size ()I
    iload_2
-   if_icmpgt L86
+   if_icmpgt L88
    aload_1
    invokeinterface java/util/List.iterator ()Ljava/util/Iterator;
…
    aload 7
    invokeinterface java/util/Iterator.hasNext ()Z
-   ifeq L72
+   ifeq L74
    aload 7
    invokeinterface java/util/Iterator.next ()Ljava/lang/Object;
…
    aload 5
    invokestatic net/minecraft/world/item/ItemStack.isSameItem (Lnet/minecraft/world/item/ItemStack;Lnet/minecraft/world/item/ItemStack;)Z
-   ifeq L71
+   ifeq L73
    aload 8
    invokevirtual net/minecraft/world/item/ItemStack.getCount ()I
    aload 8
    invokevirtual net/minecraft/world/item/ItemStack.getMaxStackSize ()I
-   if_icmpeq L71
+   if_icmpeq L73
    aload 8
    invokevirtual net/minecraft/world/item/ItemStack.getCount ()I
…
    aload 8
    invokevirtual net/minecraft/world/item/ItemStack.getMaxStackSize ()I
-   if_icmpgt L71
+   if_icmpgt L73
```

36 more lines. `java:sources --list 'ServerPlaceRecipe.testClearGrid'` prints the listing under each `--java`.

#### `ServerPlayer.setExperiencePoints`

Tagged at `packages/prismarine/src/command/host/entities.ts:124`.

```diff
    fconst_0
    fload_3
-   invokestatic net/minecraft/util/Mth.clamp (FFF)F
+   invokestatic java/lang/Math.clamp (FFF)F
    fstore 4
    fload 4
```

#### `SetClosestHomeAsWalkTarget.create`

Tagged at `packages/entity-brains/src/mobs/villager.ts:409`.

```diff
  inlined net/minecraft/world/entity/ai/behavior/SetClosestHomeAsWalkTarget.lambda#3(Lnet/minecraft/core/Holder;)Z
    aload_0
-   getstatic net/minecraft/world/entity/ai/village/poi/PoiTypes.HOME Lnet/minecraft/resources/ResourceKey;
+   getstatic net/minecraft/world/entity/ai/village/poi/PoiTypeIds.HOME Lnet/minecraft/resources/ResourceKey;
    invokeinterface net/minecraft/core/Holder.is (Lnet/minecraft/resources/ResourceKey;)Z
    ireturn
…
  inlined net/minecraft/world/entity/ai/behavior/SetClosestHomeAsWalkTarget.lambda#5(Lnet/minecraft/core/Holder;)Z
    aload_0
-   getstatic net/minecraft/world/entity/ai/village/poi/PoiTypes.HOME Lnet/minecraft/resources/ResourceKey;
+   getstatic net/minecraft/world/entity/ai/village/poi/PoiTypeIds.HOME Lnet/minecraft/resources/ResourceKey;
    invokeinterface net/minecraft/core/Holder.is (Lnet/minecraft/resources/ResourceKey;)Z
    ireturn
```

#### `ShelfBlock.getStateForPlacement`

Tagged at `packages/block-behaviors/src/rules/javaPlacement.ts:798`.

```diff
  method net/minecraft/world/level/block/ShelfBlock.getStateForPlacement(Lnet/minecraft/world/item/context/BlockPlaceContext;)Lnet/minecraft/world/level/block/state/BlockState;
    aload_1
-   invokevirtual net/minecraft/world/item/context/BlockPlaceContext.getLevel ()Lnet/minecraft/world/level/Level;
-   aload_1
-   invokevirtual net/minecraft/world/item/context/BlockPlaceContext.getClickedPos ()Lnet/minecraft/core/BlockPos;
-   invokevirtual net/minecraft/world/level/Level.getFluidState (Lnet/minecraft/core/BlockPos;)Lnet/minecraft/world/level/material/FluidState;
+   invokevirtual net/minecraft/world/item/context/BlockPlaceContext.getClickedFluidState ()Lnet/minecraft/world/level/material/FluidState;
    astore_2
    aload_0
…
    aload_2
    getstatic net/minecraft/world/level/material/Fluids.WATER Lnet/minecraft/world/level/material/FlowingFluid;
-   invokevirtual net/minecraft/world/level/material/FluidState.is (Ljava/lang/Object;)Z
+   invokevirtual net/minecraft/world/level/material/FluidState.isSourceOfType (Lnet/minecraft/world/level/material/Fluid;)Z
    invokestatic java/lang/Boolean.valueOf (Z)Ljava/lang/Boolean;
    invokevirtual net/minecraft/world/level/block/state/BlockState.setValue (Lnet/minecraft/world/level/block/state/properties/Property;Ljava/lang/Comparable;)Ljava/lang/Object;
```

#### `ShulkerBullet.tick`

Tagged at `packages/prismarine/src/entity/data/projectileFlight.ts:33`.

```diff
    invokevirtual net/minecraft/world/entity/projectile/ShulkerBullet.level ()Lnet/minecraft/world/level/Level;
    invokevirtual net/minecraft/world/level/Level.isClientSide ()Z
-   ifne L99
+   ifne L97
    aload_1
    ifnonnull L25
…
    putfield net/minecraft/world/entity/projectile/ShulkerBullet.finalTarget Lnet/minecraft/world/entity/EntityReference;
    aload_1
-   ifnull L92
+   ifnull L90
    aload_1
    invokevirtual net/minecraft/world/entity/Entity.isAlive ()Z
-   ifeq L92
+   ifeq L90
    aload_1
    instanceof net/minecraft/world/entity/player/Player
…
    aload_1
    invokevirtual net/minecraft/world/entity/Entity.isSpectator ()Z
-   ifne L92
+   ifne L90
    aload_0
    aload_0
…
    ldc2_w double -1
    dconst_1
-   invokestatic net/minecraft/util/Mth.clamp (DDD)D
+   invokestatic java/lang/Math.clamp (DDD)D
    putfield net/minecraft/world/entity/projectile/ShulkerBullet.targetDeltaX D
    aload_0
…
    ldc2_w double -1
    dconst_1
-   invokestatic net/minecraft/util/Mth.clamp (DDD)D
+   invokestatic java/lang/Math.clamp (DDD)D
    putfield net/minecraft/world/entity/projectile/ShulkerBullet.targetDeltaY D
    aload_0
…
    ldc2_w double -1
    dconst_1
-   invokestatic net/minecraft/util/Mth.clamp (DDD)D
+   invokestatic java/lang/Math.clamp (DDD)D
    putfield net/minecraft/world/entity/projectile/ShulkerBullet.targetDeltaZ D
    aload_0
…
    astore_3
    aload_0
-   aload_3
    aload_0
    getfield net/minecraft/world/entity/projectile/ShulkerBullet.targetDeltaX D
…
    ldc2_w double 0.2
    dmul
-   invokevirtual net/minecraft/world/phys/Vec3.add (DDD)Lnet/minecraft/world/phys/Vec3;
-   invokevirtual net/minecraft/world/entity/projectile/ShulkerBullet.setDeltaMovement (Lnet/minecraft/world/phys/Vec3;)V
-   goto L94
+   invokevirtual net/minecraft/world/entity/projectile/ShulkerBullet.addDeltaMovement (DDD)V
+   goto L92
    aload_0
```

285 more lines. `java:sources --list 'ShulkerBullet.tick'` prints the listing under each `--java`.

#### `SignBlock.useWithoutItem`

Tagged at `packages/block-behaviors/src/families/furniture.ts:89`.

```diff
    ldc string "Expected to only call this on server"
    invokespecial java/lang/IllegalStateException.<init> (Ljava/lang/String;)V
-   invokestatic net/minecraft/util/Util.pauseInIde (Ljava/lang/Throwable;)Ljava/lang/Throwable;
+   invokestatic net/minecraft/util/DevUtil.pauseInIde (Ljava/lang/Throwable;)Ljava/lang/Throwable;
    pop
    getstatic net/minecraft/world/InteractionResult.CONSUME Lnet/minecraft/world/InteractionResult$Success;
```

#### `SkeletonTrapGoal.tick`

Tagged at `packages/entity-goals/src/goals/specials.ts:592`.

```diff
    aload_1
    invokevirtual net/minecraft/world/entity/monster/skeleton/Skeleton.getRandom ()Lnet/minecraft/util/RandomSource;
-   invokestatic net/minecraft/world/item/enchantment/EnchantmentHelper.enchantItemFromProvider (Lnet/minecraft/world/item/ItemStack;Lnet/minecraft/core/RegistryAccess;Lnet/minecraft/resources/ResourceKey;Lnet/minecraft/world/DifficultyInstance;Lnet/minecraft/util/RandomSource;)V
+   invokestatic net/minecraft/world/item/enchantment/EnchantmentHelper.enchantItemFromProvider (Lnet/minecraft/world/item/ItemStack;Lnet/minecraft/core/HolderGetter$Provider;Lnet/minecraft/resources/ResourceKey;Lnet/minecraft/world/DifficultyInstance;Lnet/minecraft/util/RandomSource;)V
    aload_1
    aload_2
```

#### `SleepInBed.checkExtraStartConditions`

Tagged at `packages/entity-brains/src/mobs/villager.ts:947`.

```diff
    ldc2_w double 2
    invokevirtual net/minecraft/core/BlockPos.closerToCenterThan (Lnet/minecraft/core/Position;D)Z
-   ifeq L70
+   ifeq L72
    aload 6
    getstatic net/minecraft/tags/BlockTags.VILLAGERS_CAN_SLEEP_ON_BED Lnet/minecraft/tags/TagKey;
    invokevirtual net/minecraft/world/level/block/state/BlockState.is (Lnet/minecraft/tags/TagKey;)Z
-   ifeq L70
+   ifeq L72
    aload 6
    getstatic net/minecraft/world/level/block/AbstractBedBlock.OCCUPIED Lnet/minecraft/world/level/block/state/properties/BooleanProperty;
-   invokevirtual net/minecraft/world/level/block/state/BlockState.getValue (Lnet/minecraft/world/level/block/state/properties/Property;)Ljava/lang/Comparable;
+   iconst_0
+   invokestatic java/lang/Boolean.valueOf (Z)Ljava/lang/Boolean;
+   invokevirtual net/minecraft/world/level/block/state/BlockState.getValueOrElse (Lnet/minecraft/world/level/block/state/properties/Property;Ljava/lang/Comparable;)Ljava/lang/Comparable;
    checkcast java/lang/Boolean
    invokevirtual java/lang/Boolean.booleanValue ()Z
-   ifne L70
+   ifne L72
    iconst_1
-   goto L71
+   goto L73
    iconst_0
    ireturn
```

#### `SpeleothemBlock.calculateSpeleothemThickness`

Tagged at `packages/block-behaviors/src/rules/dripstone.ts:93`.

```diff
    getstatic net/minecraft/tags/BlockTags.SPELEOTHEMS Lnet/minecraft/tags/TagKey;
    invokevirtual net/minecraft/world/level/block/state/BlockState.is (Lnet/minecraft/tags/TagKey;)Z
-   ifeq L11
+   ifeq L15
    aload_0
+   invokevirtual net/minecraft/world/level/block/state/BlockState.getBlock ()Lnet/minecraft/world/level/block/Block;
+   instanceof net/minecraft/world/level/block/SpeleothemBlock
+   ifeq L15
+   aload_0
    getstatic net/minecraft/world/level/block/SpeleothemBlock.TIP_DIRECTION Lnet/minecraft/world/level/block/state/properties/EnumProperty;
    invokevirtual net/minecraft/world/level/block/state/BlockState.getValue (Lnet/minecraft/world/level/block/state/properties/Property;)Ljava/lang/Comparable;
    aload_1
-   if_acmpne L11
+   if_acmpne L15
    iconst_1
-   goto L12
+   goto L16
    iconst_0
    ireturn
```

#### `SpeleothemBlock.calculateTipDirection`

Tagged at `packages/block-behaviors/src/rules/dripstone.ts:71`.

```diff
    getstatic net/minecraft/tags/BlockTags.SPELEOTHEMS Lnet/minecraft/tags/TagKey;
    invokevirtual net/minecraft/world/level/block/state/BlockState.is (Lnet/minecraft/tags/TagKey;)Z
-   ifeq L11
+   ifeq L15
    aload_0
+   invokevirtual net/minecraft/world/level/block/state/BlockState.getBlock ()Lnet/minecraft/world/level/block/Block;
+   instanceof net/minecraft/world/level/block/SpeleothemBlock
+   ifeq L15
+   aload_0
    getstatic net/minecraft/world/level/block/SpeleothemBlock.TIP_DIRECTION Lnet/minecraft/world/level/block/state/properties/EnumProperty;
    invokevirtual net/minecraft/world/level/block/state/BlockState.getValue (Lnet/minecraft/world/level/block/state/properties/Property;)Ljava/lang/Comparable;
    aload_1
-   if_acmpne L11
+   if_acmpne L15
    iconst_1
-   goto L12
+   goto L16
    iconst_0
    ireturn
```

#### `SpeleothemBlock.canTipGrow`

Tagged at `packages/block-behaviors/src/rules/dripstone.ts:433`.

```diff
    iconst_0
    ireturn
- inlined net/minecraft/world/level/block/SpeleothemBlock.isTip(Lnet/minecraft/world/level/block/state/BlockState;Z)Z
-   aload_0
-   getstatic net/minecraft/tags/BlockTags.SPELEOTHEMS Lnet/minecraft/tags/TagKey;
-   invokevirtual net/minecraft/world/level/block/state/BlockState.is (Lnet/minecraft/tags/TagKey;)Z
-   ifne L6
-   iconst_0
-   ireturn
-   aload_0
-   getstatic net/minecraft/world/level/block/SpeleothemBlock.THICKNESS Lnet/minecraft/world/level/block/state/properties/EnumProperty;
-   invokevirtual net/minecraft/world/level/block/state/BlockState.getValue (Lnet/minecraft/world/level/block/state/properties/Property;)Ljava/lang/Comparable;
-   checkcast net/minecraft/world/level/block/state/properties/SpeleothemThickness
-   astore_2
-   aload_2
-   getstatic net/minecraft/world/level/block/state/properties/SpeleothemThickness.TIP Lnet/minecraft/world/level/block/state/properties/SpeleothemThickness;
-   if_acmpeq L19
-   iload_1
-   ifeq L21
-   aload_2
-   getstatic net/minecraft/world/level/block/state/properties/SpeleothemThickness.TIP_MERGE Lnet/minecraft/world/level/block/state/properties/SpeleothemThickness;
-   if_acmpne L21
-   iconst_1
-   goto L22
-   iconst_0
-   ireturn
```

#### `SpeleothemBlock.createMergedTips`

Tagged at `packages/block-behaviors/src/rules/dripstone.ts:466`.

```diff
    invokeinterface net/minecraft/world/level/LevelAccessor.getFluidState (Lnet/minecraft/core/BlockPos;)Lnet/minecraft/world/level/material/FluidState;
    getstatic net/minecraft/world/level/material/Fluids.WATER Lnet/minecraft/world/level/material/FlowingFluid;
-   invokevirtual net/minecraft/world/level/material/FluidState.is (Ljava/lang/Object;)Z
+   invokevirtual net/minecraft/world/level/material/FluidState.isSourceOfType (Lnet/minecraft/world/level/material/Fluid;)Z
    invokestatic java/lang/Boolean.valueOf (Z)Ljava/lang/Boolean;
    invokevirtual net/minecraft/world/level/block/state/BlockState.setValue (Lnet/minecraft/world/level/block/state/properties/Property;Ljava/lang/Comparable;)Ljava/lang/Object;
```

#### `SpeleothemBlock.createSpeleothem`

Tagged at `packages/block-behaviors/src/rules/dripstone.ts:446`.

```diff
    invokeinterface net/minecraft/world/level/LevelAccessor.getFluidState (Lnet/minecraft/core/BlockPos;)Lnet/minecraft/world/level/material/FluidState;
    getstatic net/minecraft/world/level/material/Fluids.WATER Lnet/minecraft/world/level/material/FlowingFluid;
-   invokevirtual net/minecraft/world/level/material/FluidState.is (Ljava/lang/Object;)Z
+   invokevirtual net/minecraft/world/level/material/FluidState.isSourceOfType (Lnet/minecraft/world/level/material/Fluid;)Z
    invokestatic java/lang/Boolean.valueOf (Z)Ljava/lang/Boolean;
    invokevirtual net/minecraft/world/level/block/state/BlockState.setValue (Lnet/minecraft/world/level/block/state/properties/Property;Ljava/lang/Comparable;)Ljava/lang/Object;
```

#### `SpeleothemBlock.findTip`

Tagged at `packages/block-behaviors/src/rules/dripstone.ts:267`.

```diff
    checkcast net/minecraft/core/BlockPos
    areturn
- inlined net/minecraft/world/level/block/SpeleothemBlock.isTip(Lnet/minecraft/world/level/block/state/BlockState;Z)Z
-   aload_0
-   getstatic net/minecraft/tags/BlockTags.SPELEOTHEMS Lnet/minecraft/tags/TagKey;
-   invokevirtual net/minecraft/world/level/block/state/BlockState.is (Lnet/minecraft/tags/TagKey;)Z
-   ifne L6
-   iconst_0
-   ireturn
-   aload_0
-   getstatic net/minecraft/world/level/block/SpeleothemBlock.THICKNESS Lnet/minecraft/world/level/block/state/properties/EnumProperty;
-   invokevirtual net/minecraft/world/level/block/state/BlockState.getValue (Lnet/minecraft/world/level/block/state/properties/Property;)Ljava/lang/Comparable;
-   checkcast net/minecraft/world/level/block/state/properties/SpeleothemThickness
-   astore_2
-   aload_2
-   getstatic net/minecraft/world/level/block/state/properties/SpeleothemThickness.TIP Lnet/minecraft/world/level/block/state/properties/SpeleothemThickness;
-   if_acmpeq L19
-   iload_1
-   ifeq L21
-   aload_2
-   getstatic net/minecraft/world/level/block/state/properties/SpeleothemThickness.TIP_MERGE Lnet/minecraft/world/level/block/state/properties/SpeleothemThickness;
-   if_acmpne L21
-   iconst_1
-   goto L22
-   iconst_0
-   ireturn
  inlined net/minecraft/world/level/block/SpeleothemBlock.lambda#0(Lnet/minecraft/world/level/block/state/BlockState;Lnet/minecraft/core/Direction;Lnet/minecraft/core/BlockPos;Lnet/minecraft/world/level/block/state/BlockState;)Z
    aload_3
```

#### `SpeleothemBlock.getStateForPlacement`

Tagged at `packages/block-behaviors/src/families/ground.ts:431`.

```diff
    invokeinterface net/minecraft/world/level/LevelAccessor.getFluidState (Lnet/minecraft/core/BlockPos;)Lnet/minecraft/world/level/material/FluidState;
    getstatic net/minecraft/world/level/material/Fluids.WATER Lnet/minecraft/world/level/material/FlowingFluid;
-   invokevirtual net/minecraft/world/level/material/FluidState.is (Ljava/lang/Object;)Z
+   invokevirtual net/minecraft/world/level/material/FluidState.isSourceOfType (Lnet/minecraft/world/level/material/Fluid;)Z
    invokestatic java/lang/Boolean.valueOf (Z)Ljava/lang/Boolean;
    invokevirtual net/minecraft/world/level/block/state/BlockState.setValue (Lnet/minecraft/world/level/block/state/properties/Property;Ljava/lang/Comparable;)Ljava/lang/Object;
…
    getstatic net/minecraft/tags/BlockTags.SPELEOTHEMS Lnet/minecraft/tags/TagKey;
    invokevirtual net/minecraft/world/level/block/state/BlockState.is (Lnet/minecraft/tags/TagKey;)Z
-   ifeq L11
+   ifeq L15
    aload_0
+   invokevirtual net/minecraft/world/level/block/state/BlockState.getBlock ()Lnet/minecraft/world/level/block/Block;
+   instanceof net/minecraft/world/level/block/SpeleothemBlock
+   ifeq L15
+   aload_0
    getstatic net/minecraft/world/level/block/SpeleothemBlock.TIP_DIRECTION Lnet/minecraft/world/level/block/state/properties/EnumProperty;
    invokevirtual net/minecraft/world/level/block/state/BlockState.getValue (Lnet/minecraft/world/level/block/state/properties/Property;)Ljava/lang/Comparable;
    aload_1
-   if_acmpne L11
+   if_acmpne L15
    iconst_1
-   goto L12
+   goto L16
    iconst_0
    ireturn
```

#### `SpeleothemBlock.grow`

Tagged at `packages/block-behaviors/src/rules/dripstone.ts:465`.

```diff
    invokevirtual net/minecraft/core/Direction.getOpposite ()Lnet/minecraft/core/Direction;
    invokevirtual net/minecraft/world/level/block/SpeleothemBlock.isUnmergedTipWithDirection (Lnet/minecraft/world/level/block/state/BlockState;Lnet/minecraft/core/Direction;)Z
-   ifeq L20
+   ifeq L23
    aload_0
+   invokevirtual net/minecraft/world/level/block/SpeleothemBlock.shouldMergeTips ()Z
+   ifeq L23
+   aload_0
    aload 5
    aload_1
    aload 4
    invokevirtual net/minecraft/world/level/block/SpeleothemBlock.createMergedTips (Lnet/minecraft/world/level/block/state/BlockState;Lnet/minecraft/world/level/LevelAccessor;Lnet/minecraft/core/BlockPos;)V
-   goto L33
+   goto L36
    aload 5
    invokevirtual net/minecraft/world/level/block/state/BlockState.isAir ()Z
-   ifne L27
+   ifne L30
    aload 5
    getstatic net/minecraft/world/level/block/Blocks.WATER Lnet/minecraft/world/level/block/Block;
    invokevirtual net/minecraft/world/level/block/state/BlockState.is (Ljava/lang/Object;)Z
-   ifeq L33
+   ifeq L36
    aload_0
    aload_1
…
    invokeinterface net/minecraft/world/level/LevelAccessor.getFluidState (Lnet/minecraft/core/BlockPos;)Lnet/minecraft/world/level/material/FluidState;
    getstatic net/minecraft/world/level/material/Fluids.WATER Lnet/minecraft/world/level/material/FlowingFluid;
-   invokevirtual net/minecraft/world/level/material/FluidState.is (Ljava/lang/Object;)Z
+   invokevirtual net/minecraft/world/level/material/FluidState.isSourceOfType (Lnet/minecraft/world/level/material/Fluid;)Z
    invokestatic java/lang/Boolean.valueOf (Z)Ljava/lang/Boolean;
    invokevirtual net/minecraft/world/level/block/state/BlockState.setValue (Lnet/minecraft/world/level/block/state/properties/Property;Ljava/lang/Comparable;)Ljava/lang/Object;
…
    pop
    return
- inlined net/minecraft/world/level/block/SpeleothemBlock.isTip(Lnet/minecraft/world/level/block/state/BlockState;Z)Z
-   aload_0
-   getstatic net/minecraft/tags/BlockTags.SPELEOTHEMS Lnet/minecraft/tags/TagKey;
-   invokevirtual net/minecraft/world/level/block/state/BlockState.is (Lnet/minecraft/tags/TagKey;)Z
-   ifne L6
-   iconst_0
-   ireturn
-   aload_0
-   getstatic net/minecraft/world/level/block/SpeleothemBlock.THICKNESS Lnet/minecraft/world/level/block/state/properties/EnumProperty;
-   invokevirtual net/minecraft/world/level/block/state/BlockState.getValue (Lnet/minecraft/world/level/block/state/properties/Property;)Ljava/lang/Comparable;
-   checkcast net/minecraft/world/level/block/state/properties/SpeleothemThickness
-   astore_2
-   aload_2
-   getstatic net/minecraft/world/level/block/state/properties/SpeleothemThickness.TIP Lnet/minecraft/world/level/block/state/properties/SpeleothemThickness;
-   if_acmpeq L19
-   iload_1
-   ifeq L21
-   aload_2
-   getstatic net/minecraft/world/level/block/state/properties/SpeleothemThickness.TIP_MERGE Lnet/minecraft/world/level/block/state/properties/SpeleothemThickness;
-   if_acmpne L21
-   iconst_1
-   goto L22
-   iconst_0
-   ireturn
```

#### `SpeleothemBlock.growStalactiteOrStalagmiteIfPossible`

Tagged at `packages/block-behaviors/src/rules/dripstone.ts:523`.

```diff
    ifne L31
    return
+   aload_0
+   invokevirtual net/minecraft/world/level/block/SpeleothemBlock.getNaturalGrowthDirections ()Ljava/util/List;
+   astore 7
+   aload 7
+   invokeinterface java/util/List.isEmpty ()Z
+   ifeq L39
+   aconst_null
+   goto L46
+   aload 7
    aload 4
-   invokeinterface net/minecraft/util/RandomSource.nextBoolean ()Z
-   ifeq L40
+   aload 7
+   invokeinterface java/util/List.size ()I
+   invokeinterface net/minecraft/util/RandomSource.nextInt (I)I
+   invokeinterface java/util/List.get (I)Ljava/lang/Object;
+   checkcast net/minecraft/core/Direction
+   astore 8
+   aload 8
+   getstatic net/minecraft/core/Direction.DOWN Lnet/minecraft/core/Direction;
+   if_acmpne L56
    aload_0
    aload_2
…
    getstatic net/minecraft/core/Direction.DOWN Lnet/minecraft/core/Direction;
    invokevirtual net/minecraft/world/level/block/SpeleothemBlock.grow (Lnet/minecraft/server/level/ServerLevel;Lnet/minecraft/core/BlockPos;Lnet/minecraft/core/Direction;)V
-   goto L44
+   goto L63
+   aload 8
+   getstatic net/minecraft/core/Direction.UP Lnet/minecraft/core/Direction;
+   if_acmpne L63
    aload_0
    aload_2
…
    invokevirtual net/minecraft/core/Direction.getOpposite ()Lnet/minecraft/core/Direction;
    invokevirtual net/minecraft/world/level/block/SpeleothemBlock.isUnmergedTipWithDirection (Lnet/minecraft/world/level/block/state/BlockState;Lnet/minecraft/core/Direction;)Z
-   ifeq L20
+   ifeq L23
    aload_0
+   invokevirtual net/minecraft/world/level/block/SpeleothemBlock.shouldMergeTips ()Z
+   ifeq L23
+   aload_0
    aload 5
    aload_1
    aload 4
    invokevirtual net/minecraft/world/level/block/SpeleothemBlock.createMergedTips (Lnet/minecraft/world/level/block/state/BlockState;Lnet/minecraft/world/level/LevelAccessor;Lnet/minecraft/core/BlockPos;)V
-   goto L33
+   goto L36
    aload 5
    invokevirtual net/minecraft/world/level/block/state/BlockState.isAir ()Z
-   ifne L27
+   ifne L30
    aload 5
    getstatic net/minecraft/world/level/block/Blocks.WATER Lnet/minecraft/world/level/block/Block;
    invokevirtual net/minecraft/world/level/block/state/BlockState.is (Ljava/lang/Object;)Z
-   ifeq L33
+   ifeq L36
    aload_0
```

56 more lines. `java:sources --list 'SpeleothemBlock.growStalactiteOrStalagmiteIfPossible'` prints the listing under each `--java`.

#### `SpeleothemBlock.growStalagmiteBelow`

Tagged at `packages/block-behaviors/src/rules/dripstone.ts:489`.

```diff
    invokevirtual net/minecraft/core/Direction.getOpposite ()Lnet/minecraft/core/Direction;
    invokevirtual net/minecraft/world/level/block/SpeleothemBlock.isUnmergedTipWithDirection (Lnet/minecraft/world/level/block/state/BlockState;Lnet/minecraft/core/Direction;)Z
-   ifeq L20
+   ifeq L23
    aload_0
+   invokevirtual net/minecraft/world/level/block/SpeleothemBlock.shouldMergeTips ()Z
+   ifeq L23
+   aload_0
    aload 5
    aload_1
    aload 4
    invokevirtual net/minecraft/world/level/block/SpeleothemBlock.createMergedTips (Lnet/minecraft/world/level/block/state/BlockState;Lnet/minecraft/world/level/LevelAccessor;Lnet/minecraft/core/BlockPos;)V
-   goto L33
+   goto L36
    aload 5
    invokevirtual net/minecraft/world/level/block/state/BlockState.isAir ()Z
-   ifne L27
+   ifne L30
    aload 5
    getstatic net/minecraft/world/level/block/Blocks.WATER Lnet/minecraft/world/level/block/Block;
    invokevirtual net/minecraft/world/level/block/state/BlockState.is (Ljava/lang/Object;)Z
-   ifeq L33
+   ifeq L36
    aload_0
    aload_1
…
    iconst_0
    ireturn
- inlined net/minecraft/world/level/block/SpeleothemBlock.isTip(Lnet/minecraft/world/level/block/state/BlockState;Z)Z
-   aload_0
-   getstatic net/minecraft/tags/BlockTags.SPELEOTHEMS Lnet/minecraft/tags/TagKey;
-   invokevirtual net/minecraft/world/level/block/state/BlockState.is (Lnet/minecraft/tags/TagKey;)Z
-   ifne L6
-   iconst_0
-   ireturn
-   aload_0
-   getstatic net/minecraft/world/level/block/SpeleothemBlock.THICKNESS Lnet/minecraft/world/level/block/state/properties/EnumProperty;
-   invokevirtual net/minecraft/world/level/block/state/BlockState.getValue (Lnet/minecraft/world/level/block/state/properties/Property;)Ljava/lang/Comparable;
-   checkcast net/minecraft/world/level/block/state/properties/SpeleothemThickness
-   astore_2
-   aload_2
-   getstatic net/minecraft/world/level/block/state/properties/SpeleothemThickness.TIP Lnet/minecraft/world/level/block/state/properties/SpeleothemThickness;
-   if_acmpeq L19
-   iload_1
-   ifeq L21
-   aload_2
-   getstatic net/minecraft/world/level/block/state/properties/SpeleothemThickness.TIP_MERGE Lnet/minecraft/world/level/block/state/properties/SpeleothemThickness;
-   if_acmpne L21
-   iconst_1
-   goto L22
-   iconst_0
-   ireturn
  inlined net/minecraft/world/level/block/SpeleothemBlock.createMergedTips(Lnet/minecraft/world/level/block/state/BlockState;Lnet/minecraft/world/level/LevelAccessor;Lnet/minecraft/core/BlockPos;)V
    aload_1
…
    invokeinterface net/minecraft/world/level/LevelAccessor.getFluidState (Lnet/minecraft/core/BlockPos;)Lnet/minecraft/world/level/material/FluidState;
    getstatic net/minecraft/world/level/material/Fluids.WATER Lnet/minecraft/world/level/material/FlowingFluid;
-   invokevirtual net/minecraft/world/level/material/FluidState.is (Ljava/lang/Object;)Z
+   invokevirtual net/minecraft/world/level/material/FluidState.isSourceOfType (Lnet/minecraft/world/level/material/Fluid;)Z
    invokestatic java/lang/Boolean.valueOf (Z)Ljava/lang/Boolean;
```

21 more lines. `java:sources --list 'SpeleothemBlock.growStalagmiteBelow'` prints the listing under each `--java`.

#### `SpeleothemBlock.isSpeleothemWithDirection`

Tagged at `packages/block-behaviors/src/rules/dripstone.ts:42`.

```diff
    getstatic net/minecraft/tags/BlockTags.SPELEOTHEMS Lnet/minecraft/tags/TagKey;
    invokevirtual net/minecraft/world/level/block/state/BlockState.is (Lnet/minecraft/tags/TagKey;)Z
-   ifeq L11
+   ifeq L15
    aload_0
+   invokevirtual net/minecraft/world/level/block/state/BlockState.getBlock ()Lnet/minecraft/world/level/block/Block;
+   instanceof net/minecraft/world/level/block/SpeleothemBlock
+   ifeq L15
+   aload_0
    getstatic net/minecraft/world/level/block/SpeleothemBlock.TIP_DIRECTION Lnet/minecraft/world/level/block/state/properties/EnumProperty;
    invokevirtual net/minecraft/world/level/block/state/BlockState.getValue (Lnet/minecraft/world/level/block/state/properties/Property;)Ljava/lang/Comparable;
    aload_1
-   if_acmpne L11
+   if_acmpne L15
    iconst_1
-   goto L12
+   goto L16
    iconst_0
    ireturn
```

#### `SpeleothemBlock.isUnmergedTipWithDirection`

Tagged at `packages/block-behaviors/src/rules/dripstone.ts:424`.

```diff
    iconst_0
    ireturn
- inlined net/minecraft/world/level/block/SpeleothemBlock.isTip(Lnet/minecraft/world/level/block/state/BlockState;Z)Z
-   aload_0
-   getstatic net/minecraft/tags/BlockTags.SPELEOTHEMS Lnet/minecraft/tags/TagKey;
-   invokevirtual net/minecraft/world/level/block/state/BlockState.is (Lnet/minecraft/tags/TagKey;)Z
-   ifne L6
-   iconst_0
-   ireturn
-   aload_0
-   getstatic net/minecraft/world/level/block/SpeleothemBlock.THICKNESS Lnet/minecraft/world/level/block/state/properties/EnumProperty;
-   invokevirtual net/minecraft/world/level/block/state/BlockState.getValue (Lnet/minecraft/world/level/block/state/properties/Property;)Ljava/lang/Comparable;
-   checkcast net/minecraft/world/level/block/state/properties/SpeleothemThickness
-   astore_2
-   aload_2
-   getstatic net/minecraft/world/level/block/state/properties/SpeleothemThickness.TIP Lnet/minecraft/world/level/block/state/properties/SpeleothemThickness;
-   if_acmpeq L19
-   iload_1
-   ifeq L21
-   aload_2
-   getstatic net/minecraft/world/level/block/state/properties/SpeleothemThickness.TIP_MERGE Lnet/minecraft/world/level/block/state/properties/SpeleothemThickness;
-   if_acmpne L21
-   iconst_1
-   goto L22
-   iconst_0
-   ireturn
```

#### `SpeleothemBlock.isValidSpeleothemPlacement`

Tagged at `packages/block-behaviors/src/rules/dripstone.ts:58`, `packages/block-behaviors/src/rules/dripstone.ts:490`.

```diff
    getstatic net/minecraft/tags/BlockTags.SPELEOTHEMS Lnet/minecraft/tags/TagKey;
    invokevirtual net/minecraft/world/level/block/state/BlockState.is (Lnet/minecraft/tags/TagKey;)Z
-   ifeq L11
+   ifeq L15
    aload_0
+   invokevirtual net/minecraft/world/level/block/state/BlockState.getBlock ()Lnet/minecraft/world/level/block/Block;
+   instanceof net/minecraft/world/level/block/SpeleothemBlock
+   ifeq L15
+   aload_0
    getstatic net/minecraft/world/level/block/SpeleothemBlock.TIP_DIRECTION Lnet/minecraft/world/level/block/state/properties/EnumProperty;
    invokevirtual net/minecraft/world/level/block/state/BlockState.getValue (Lnet/minecraft/world/level/block/state/properties/Property;)Ljava/lang/Comparable;
    aload_1
-   if_acmpne L11
+   if_acmpne L15
    iconst_1
-   goto L12
+   goto L16
    iconst_0
    ireturn
```

#### `SpeleothemBlock.spawnFallingStalactite`

Tagged at `packages/block-behaviors/src/rules/dripstone.ts:134`.

```diff
    goto L5
    return
- inlined net/minecraft/world/level/block/SpeleothemBlock.isTip(Lnet/minecraft/world/level/block/state/BlockState;Z)Z
-   aload_0
-   getstatic net/minecraft/tags/BlockTags.SPELEOTHEMS Lnet/minecraft/tags/TagKey;
-   invokevirtual net/minecraft/world/level/block/state/BlockState.is (Lnet/minecraft/tags/TagKey;)Z
-   ifne L6
-   iconst_0
-   ireturn
-   aload_0
-   getstatic net/minecraft/world/level/block/SpeleothemBlock.THICKNESS Lnet/minecraft/world/level/block/state/properties/EnumProperty;
-   invokevirtual net/minecraft/world/level/block/state/BlockState.getValue (Lnet/minecraft/world/level/block/state/properties/Property;)Ljava/lang/Comparable;
-   checkcast net/minecraft/world/level/block/state/properties/SpeleothemThickness
-   astore_2
-   aload_2
-   getstatic net/minecraft/world/level/block/state/properties/SpeleothemThickness.TIP Lnet/minecraft/world/level/block/state/properties/SpeleothemThickness;
-   if_acmpeq L19
-   iload_1
-   ifeq L21
-   aload_2
-   getstatic net/minecraft/world/level/block/state/properties/SpeleothemThickness.TIP_MERGE Lnet/minecraft/world/level/block/state/properties/SpeleothemThickness;
-   if_acmpne L21
-   iconst_1
-   goto L22
-   iconst_0
-   ireturn
```

#### `SpeleothemBlock.updateShape`

Tagged at `packages/block-behaviors/src/families/ground.ts:413`.

```diff
    getstatic net/minecraft/tags/BlockTags.SPELEOTHEMS Lnet/minecraft/tags/TagKey;
    invokevirtual net/minecraft/world/level/block/state/BlockState.is (Lnet/minecraft/tags/TagKey;)Z
-   ifeq L11
+   ifeq L15
    aload_0
+   invokevirtual net/minecraft/world/level/block/state/BlockState.getBlock ()Lnet/minecraft/world/level/block/Block;
+   instanceof net/minecraft/world/level/block/SpeleothemBlock
+   ifeq L15
+   aload_0
    getstatic net/minecraft/world/level/block/SpeleothemBlock.TIP_DIRECTION Lnet/minecraft/world/level/block/state/properties/EnumProperty;
    invokevirtual net/minecraft/world/level/block/state/BlockState.getValue (Lnet/minecraft/world/level/block/state/properties/Property;)Ljava/lang/Comparable;
    aload_1
-   if_acmpne L11
+   if_acmpne L15
    iconst_1
-   goto L12
+   goto L16
    iconst_0
    ireturn
```

#### `StandingSignBlock.getStateForPlacement`

Tagged at `packages/block-behaviors/src/rules/javaPlacement.ts:372`.

```diff
  method net/minecraft/world/level/block/StandingSignBlock.getStateForPlacement(Lnet/minecraft/world/item/context/BlockPlaceContext;)Lnet/minecraft/world/level/block/state/BlockState;
    aload_1
-   invokevirtual net/minecraft/world/item/context/BlockPlaceContext.getLevel ()Lnet/minecraft/world/level/Level;
-   aload_1
-   invokevirtual net/minecraft/world/item/context/BlockPlaceContext.getClickedPos ()Lnet/minecraft/core/BlockPos;
-   invokevirtual net/minecraft/world/level/Level.getFluidState (Lnet/minecraft/core/BlockPos;)Lnet/minecraft/world/level/material/FluidState;
+   invokevirtual net/minecraft/world/item/context/BlockPlaceContext.getClickedFluidState ()Lnet/minecraft/world/level/material/FluidState;
    astore_2
    aload_0
…
    aload_2
    getstatic net/minecraft/world/level/material/Fluids.WATER Lnet/minecraft/world/level/material/FlowingFluid;
-   invokevirtual net/minecraft/world/level/material/FluidState.is (Ljava/lang/Object;)Z
+   invokevirtual net/minecraft/world/level/material/FluidState.isSourceOfType (Lnet/minecraft/world/level/material/Fluid;)Z
    invokestatic java/lang/Boolean.valueOf (Z)Ljava/lang/Boolean;
    invokevirtual net/minecraft/world/level/block/state/BlockState.setValue (Lnet/minecraft/world/level/block/state/properties/Property;Ljava/lang/Comparable;)Ljava/lang/Object;
```

#### `StructureManager.getStructureAt(Lnet/minecraft/core/BlockPos;Lnet/minecraft/world/level/levelgen/structure/Structure;)Lnet/minecraft/world/level/levelgen/structure/StructureStart;`

Tagged at `packages/prismarine/src/world/Generator.ts:276`.

```diff
    areturn
    goto L15
-   getstatic net/minecraft/world/level/levelgen/structure/StructureStart.INVALID_START Lnet/minecraft/world/level/levelgen/structure/StructureStart;
+   aconst_null
    areturn
```

#### `StructureTemplate.buildInfoList`

Tagged at `packages/prismarine/src/world/generators/datadriven/javaStructureTemplatePiece.ts:794`.

```diff
    aload_3
    invokeinterface java/util/List.sort (Ljava/util/Comparator;)V
-   invokestatic com/google/common/collect/Lists.newArrayList ()Ljava/util/ArrayList;
+   new java/util/ArrayList
+   dup
+   invokespecial java/util/ArrayList.<init> ()V
    astore 4
    aload 4
```

#### `SulfurCube.knockback`

Tagged at `packages/prismarine/src/entity/data/EntityRuntime.ts:4885`, `packages/prismarine/src/entity/data/sulfurCubeKnockback.ts:117`.

```diff
    fload 14
    fstore 16
-   aload_0
-   getfield net/minecraft/world/entity/monster/cubemob/SulfurCube.soundSettings Lnet/minecraft/world/entity/SulfurCubeArchetype$SoundSettings;
-   invokevirtual net/minecraft/world/entity/SulfurCubeArchetype$SoundSettings.hitSound ()Lnet/minecraft/core/Holder;
-   astore 17
    new net/minecraft/world/phys/Vec2
    dup
…
    d2f
    invokespecial net/minecraft/world/phys/Vec2.<init> (FF)V
-   astore 18
+   astore 17
    aload_0
    ldc float 1.600000023841858
-   aload 18
+   aload 17
    aload 7
    invokevirtual net/minecraft/world/damagesource/DamageSource.getEntity ()Lnet/minecraft/world/entity/Entity;
…
    invokevirtual net/minecraft/world/phys/AABB.getCenter ()Lnet/minecraft/world/phys/Vec3;
    invokevirtual net/minecraft/world/entity/monster/cubemob/SulfurCube.applyHorizontalHitAngleScale (FLnet/minecraft/world/phys/Vec2;Lnet/minecraft/world/phys/Vec3;Lnet/minecraft/world/phys/Vec3;Lnet/minecraft/world/phys/Vec3;)Lnet/minecraft/world/phys/Vec2;
-   astore 19
+   astore 18
    aload_0
    ldc float 0.5
…
    invokevirtual net/minecraft/world/entity/monster/cubemob/SulfurCube.getBbHeight ()F
    invokevirtual net/minecraft/world/entity/monster/cubemob/SulfurCube.applyVerticalHitAnglePowerTransfer (FFFLnet/minecraft/world/phys/Vec3;Lnet/minecraft/world/phys/Vec3;Lnet/minecraft/world/phys/Vec3;F)Lnet/minecraft/world/phys/Vec2;
-   astore 20
-   aload 20
+   astore 19
+   aload 19
    getfield net/minecraft/world/phys/Vec2.x F
    fstore 13
-   aload 20
+   aload 19
    getfield net/minecraft/world/phys/Vec2.y F
    fstore 14
…
    invokevirtual net/minecraft/world/entity/monster/cubemob/SulfurCube.position ()Lnet/minecraft/world/phys/Vec3;
    invokevirtual net/minecraft/world/entity/monster/cubemob/SulfurCube.applyVerticalPositionAnglePowerRotation (FFFFFLnet/minecraft/world/phys/Vec3;Lnet/minecraft/world/phys/Vec3;)Lnet/minecraft/world/phys/Vec2;
-   astore 20
-   aload 20
+   astore 19
+   aload 19
    getfield net/minecraft/world/phys/Vec2.x F
    fstore 13
-   aload 20
+   aload 19
    getfield net/minecraft/world/phys/Vec2.y F
    fstore 14
-   aload 19
+   aload 18
    getfield net/minecraft/world/phys/Vec2.x F
    f2d
    dstore_3
-   aload 19
+   aload 18
    getfield net/minecraft/world/phys/Vec2.y F
```

106 more lines. `java:sources --list 'SulfurCube.knockback'` prints the listing under each `--java`.

#### `ThrowableProjectile.tick`

Tagged at `packages/prismarine/src/entity/data/projectileFlight.ts:27`.

```diff
    aload_0
    invokevirtual net/minecraft/world/entity/projectile/ThrowableProjectile.isInWater ()Z
-   ifeq L52
-   iconst_0
-   istore 4
-   iload 4
-   iconst_4
-   if_icmpge L49
-   ldc float 0.25
-   fstore 5
+   ifeq L15
    aload_0
-   invokevirtual net/minecraft/world/entity/projectile/ThrowableProjectile.level ()Lnet/minecraft/world/level/Level;
-   getstatic net/minecraft/core/particles/ParticleTypes.BUBBLE Lnet/minecraft/core/particles/SimpleParticleType;
    aload_2
-   getfield net/minecraft/world/phys/Vec3.x D
-   aload_1
-   getfield net/minecraft/world/phys/Vec3.x D
-   ldc2_w double 0.25
-   dmul
-   dsub
-   aload_2
-   getfield net/minecraft/world/phys/Vec3.y D
-   aload_1
-   getfield net/minecraft/world/phys/Vec3.y D
-   ldc2_w double 0.25
-   dmul
-   dsub
-   aload_2
-   getfield net/minecraft/world/phys/Vec3.z D
-   aload_1
-   getfield net/minecraft/world/phys/Vec3.z D
-   ldc2_w double 0.25
-   dmul
-   dsub
-   aload_1
-   getfield net/minecraft/world/phys/Vec3.x D
-   aload_1
-   getfield net/minecraft/world/phys/Vec3.y D
-   aload_1
-   getfield net/minecraft/world/phys/Vec3.z D
-   invokevirtual net/minecraft/world/level/Level.addParticle (Lnet/minecraft/core/particles/ParticleOptions;DDDDDD)V
-   iinc 4 1
-   goto L11
+   invokevirtual net/minecraft/world/entity/projectile/ThrowableProjectile.addBubbleParticles (Lnet/minecraft/world/phys/Vec3;)V
    ldc float 0.800000011920929
    fstore_3
-   goto L55
+   goto L18
    aload_0
    invokevirtual net/minecraft/world/entity/projectile/ThrowableProjectile.getAirDrag ()F
```

#### `TntBlock.prime(Lnet/minecraft/world/level/Level;Lnet/minecraft/core/BlockPos;Lnet/minecraft/world/entity/LivingEntity;Lnet/minecraft/world/item/ItemStack;)Z`

Tagged at `packages/block-behaviors/src/families/redstone.ts:938`.

```diff
    getstatic net/minecraft/sounds/SoundEvents.TNT_PRIMED Lnet/minecraft/sounds/SoundEvent;
    getstatic net/minecraft/sounds/SoundSource.BLOCKS Lnet/minecraft/sounds/SoundSource;
-   fconst_1
-   fconst_1
-   invokevirtual net/minecraft/world/level/Level.playSound (Lnet/minecraft/world/entity/Entity;DDDLnet/minecraft/sounds/SoundEvent;Lnet/minecraft/sounds/SoundSource;FF)V
+   invokevirtual net/minecraft/world/level/Level.playSound (Lnet/minecraft/world/entity/Entity;DDDLnet/minecraft/sounds/SoundEvent;Lnet/minecraft/sounds/SoundSource;)V
    aload_0
    aload_2
```

#### `TrapDoorBlock.getStateForPlacement`

Tagged at `packages/block-behaviors/src/families/openable.ts:220`, `packages/block-behaviors/src/families/openable.ts:235`.

```diff
    astore_2
    aload_1
-   invokevirtual net/minecraft/world/item/context/BlockPlaceContext.getLevel ()Lnet/minecraft/world/level/Level;
-   aload_1
-   invokevirtual net/minecraft/world/item/context/BlockPlaceContext.getClickedPos ()Lnet/minecraft/core/BlockPos;
-   invokevirtual net/minecraft/world/level/Level.getFluidState (Lnet/minecraft/core/BlockPos;)Lnet/minecraft/world/level/material/FluidState;
+   invokevirtual net/minecraft/world/item/context/BlockPlaceContext.getClickedFluidState ()Lnet/minecraft/world/level/material/FluidState;
    astore_3
    aload_1
…
    aload_1
    invokevirtual net/minecraft/world/item/context/BlockPlaceContext.replacingClickedOnBlock ()Z
-   ifne L19
+   ifne L16
    aload 4
    invokevirtual net/minecraft/core/Direction.getAxis ()Lnet/minecraft/core/Direction$Axis;
    invokevirtual net/minecraft/core/Direction$Axis.isHorizontal ()Z
-   ifne L37
+   ifne L34
    aload_2
    getstatic net/minecraft/world/level/block/TrapDoorBlock.FACING Lnet/minecraft/world/level/block/state/properties/EnumProperty;
…
    aload 4
    getstatic net/minecraft/core/Direction.UP Lnet/minecraft/core/Direction;
-   if_acmpne L32
+   if_acmpne L29
    getstatic net/minecraft/world/level/block/state/properties/Half.BOTTOM Lnet/minecraft/world/level/block/state/properties/Half;
-   goto L33
+   goto L30
    getstatic net/minecraft/world/level/block/state/properties/Half.TOP Lnet/minecraft/world/level/block/state/properties/Half;
    invokevirtual net/minecraft/world/level/block/state/BlockState.setValue (Lnet/minecraft/world/level/block/state/properties/Property;Ljava/lang/Comparable;)Ljava/lang/Object;
    checkcast net/minecraft/world/level/block/state/BlockState
    astore_2
-   goto L60
+   goto L57
    aload_2
    getstatic net/minecraft/world/level/block/TrapDoorBlock.FACING Lnet/minecraft/world/level/block/state/properties/EnumProperty;
…
    ldc2_w double 0.5
    dcmpl
-   ifle L56
+   ifle L53
    getstatic net/minecraft/world/level/block/state/properties/Half.TOP Lnet/minecraft/world/level/block/state/properties/Half;
-   goto L57
+   goto L54
    getstatic net/minecraft/world/level/block/state/properties/Half.BOTTOM Lnet/minecraft/world/level/block/state/properties/Half;
    invokevirtual net/minecraft/world/level/block/state/BlockState.setValue (Lnet/minecraft/world/level/block/state/properties/Property;Ljava/lang/Comparable;)Ljava/lang/Object;
…
    invokevirtual net/minecraft/world/item/context/BlockPlaceContext.getClickedPos ()Lnet/minecraft/core/BlockPos;
    invokevirtual net/minecraft/world/level/Level.hasNeighborSignal (Lnet/minecraft/core/BlockPos;)Z
-   ifeq L78
+   ifeq L75
    aload_2
    getstatic net/minecraft/world/level/block/TrapDoorBlock.OPEN Lnet/minecraft/world/level/block/state/properties/BooleanProperty;
…
    aload_3
    getstatic net/minecraft/world/level/material/Fluids.WATER Lnet/minecraft/world/level/material/FlowingFluid;
-   invokevirtual net/minecraft/world/level/material/FluidState.is (Ljava/lang/Object;)Z
+   invokevirtual net/minecraft/world/level/material/FluidState.isSourceOfType (Lnet/minecraft/world/level/material/Fluid;)Z
    invokestatic java/lang/Boolean.valueOf (Z)Ljava/lang/Boolean;
```

1 more lines. `java:sources --list 'TrapDoorBlock.getStateForPlacement'` prints the listing under each `--java`.

#### `TreeNodePosition.<init>`

Tagged at `packages/advancements/src/layout.ts:30`.

```diff
    invokespecial java/lang/Object.<init> ()V
    aload_0
-   invokestatic com/google/common/collect/Lists.newArrayList ()Ljava/util/ArrayList;
+   new java/util/ArrayList
+   dup
+   invokespecial java/util/ArrayList.<init> ()V
    putfield net/minecraft/advancements/TreeNodePosition.children Ljava/util/List;
    aload_1
…
    invokevirtual net/minecraft/advancements/Advancement.display ()Ljava/util/Optional;
    invokevirtual java/util/Optional.isEmpty ()Z
-   ifeq L15
+   ifeq L17
    new java/lang/IllegalArgumentException
    dup
…
    aload 7
    invokeinterface java/util/Iterator.hasNext ()Z
-   ifeq L55
+   ifeq L57
    aload 7
    invokeinterface java/util/Iterator.next ()Ljava/lang/Object;
…
    invokevirtual net/minecraft/advancements/TreeNodePosition.addChild (Lnet/minecraft/advancements/AdvancementNode;Lnet/minecraft/advancements/TreeNodePosition;)Lnet/minecraft/advancements/TreeNodePosition;
    astore 6
-   goto L42
+   goto L44
    return
  inlined net/minecraft/advancements/TreeNodePosition.addChild(Lnet/minecraft/advancements/AdvancementNode;Lnet/minecraft/advancements/TreeNodePosition;)Lnet/minecraft/advancements/TreeNodePosition;
```

#### `ValidateNearbyPoi.bedIsOccupied`

Tagged at `packages/entity-brains/src/mobs/villager.ts:562`.

```diff
    getstatic net/minecraft/tags/BlockTags.VILLAGERS_CAN_SLEEP_ON_BED Lnet/minecraft/tags/TagKey;
    invokevirtual net/minecraft/world/level/block/state/BlockState.is (Lnet/minecraft/tags/TagKey;)Z
-   ifeq L19
+   ifeq L21
    aload_3
    getstatic net/minecraft/world/level/block/BedBlock.OCCUPIED Lnet/minecraft/world/level/block/state/properties/BooleanProperty;
-   invokevirtual net/minecraft/world/level/block/state/BlockState.getValue (Lnet/minecraft/world/level/block/state/properties/Property;)Ljava/lang/Comparable;
+   iconst_0
+   invokestatic java/lang/Boolean.valueOf (Z)Ljava/lang/Boolean;
+   invokevirtual net/minecraft/world/level/block/state/BlockState.getValueOrElse (Lnet/minecraft/world/level/block/state/properties/Property;Ljava/lang/Comparable;)Ljava/lang/Comparable;
    checkcast java/lang/Boolean
    invokevirtual java/lang/Boolean.booleanValue ()Z
-   ifeq L19
+   ifeq L21
    aload_2
    invokevirtual net/minecraft/world/entity/LivingEntity.isSleeping ()Z
-   ifne L19
+   ifne L21
    iconst_1
-   goto L20
+   goto L22
    iconst_0
    ireturn
```

#### `ValidateNearbyPoi.create`

Tagged at `packages/entity-brains/src/mobs/villager.ts:561`.

```diff
    getstatic net/minecraft/tags/BlockTags.VILLAGERS_CAN_SLEEP_ON_BED Lnet/minecraft/tags/TagKey;
    invokevirtual net/minecraft/world/level/block/state/BlockState.is (Lnet/minecraft/tags/TagKey;)Z
-   ifeq L19
+   ifeq L21
    aload_3
    getstatic net/minecraft/world/level/block/BedBlock.OCCUPIED Lnet/minecraft/world/level/block/state/properties/BooleanProperty;
-   invokevirtual net/minecraft/world/level/block/state/BlockState.getValue (Lnet/minecraft/world/level/block/state/properties/Property;)Ljava/lang/Comparable;
+   iconst_0
+   invokestatic java/lang/Boolean.valueOf (Z)Ljava/lang/Boolean;
+   invokevirtual net/minecraft/world/level/block/state/BlockState.getValueOrElse (Lnet/minecraft/world/level/block/state/properties/Property;Ljava/lang/Comparable;)Ljava/lang/Comparable;
    checkcast java/lang/Boolean
    invokevirtual java/lang/Boolean.booleanValue ()Z
-   ifeq L19
+   ifeq L21
    aload_2
    invokevirtual net/minecraft/world/entity/LivingEntity.isSleeping ()Z
-   ifne L19
+   ifne L21
    iconst_1
-   goto L20
+   goto L22
    iconst_0
    ireturn
```

#### `VillagerGoalPackages.validateBedPoi`

Tagged at `packages/entity-brains/src/mobs/villager.ts:552`.

```diff
    getstatic net/minecraft/tags/BlockTags.VILLAGERS_CAN_SLEEP_ON_BED Lnet/minecraft/tags/TagKey;
    invokevirtual net/minecraft/world/level/block/state/BlockState.is (Lnet/minecraft/tags/TagKey;)Z
-   ifeq L16
+   ifeq L18
    aload_2
    getstatic net/minecraft/world/level/block/BedBlock.OCCUPIED Lnet/minecraft/world/level/block/state/properties/BooleanProperty;
-   invokevirtual net/minecraft/world/level/block/state/BlockState.getValue (Lnet/minecraft/world/level/block/state/properties/Property;)Ljava/lang/Comparable;
+   iconst_0
+   invokestatic java/lang/Boolean.valueOf (Z)Ljava/lang/Boolean;
+   invokevirtual net/minecraft/world/level/block/state/BlockState.getValueOrElse (Lnet/minecraft/world/level/block/state/properties/Property;Ljava/lang/Comparable;)Ljava/lang/Comparable;
    checkcast java/lang/Boolean
    invokevirtual java/lang/Boolean.booleanValue ()Z
-   ifne L16
+   ifne L18
    iconst_1
-   goto L17
+   goto L19
    iconst_0
    ireturn
```

#### `VineBlock.getStateForPlacement`

Tagged at `packages/block-behaviors/src/rules/javaPlacement.ts:586`.

```diff
  method net/minecraft/world/level/block/VineBlock.getStateForPlacement(Lnet/minecraft/world/item/context/BlockPlaceContext;)Lnet/minecraft/world/level/block/state/BlockState;
    aload_1
-   invokevirtual net/minecraft/world/item/context/BlockPlaceContext.getLevel ()Lnet/minecraft/world/level/Level;
-   aload_1
-   invokevirtual net/minecraft/world/item/context/BlockPlaceContext.getClickedPos ()Lnet/minecraft/core/BlockPos;
-   invokevirtual net/minecraft/world/level/Level.getBlockState (Lnet/minecraft/core/BlockPos;)Lnet/minecraft/world/level/block/state/BlockState;
+   invokevirtual net/minecraft/world/item/context/BlockPlaceContext.getClickedBlockState ()Lnet/minecraft/world/level/block/state/BlockState;
    astore_2
    aload_2
…
    istore_3
    iload_3
-   ifeq L14
+   ifeq L11
    aload_2
-   goto L16
+   goto L13
    aload_0
    invokevirtual net/minecraft/world/level/block/VineBlock.defaultBlockState ()Lnet/minecraft/world/level/block/state/BlockState;
…
    iload 7
    iload 6
-   if_icmpge L69
+   if_icmpge L66
    aload 5
    iload 7
…
    aload 8
    getstatic net/minecraft/core/Direction.DOWN Lnet/minecraft/core/Direction;
-   if_acmpeq L67
+   if_acmpeq L64
    aload 8
    invokestatic net/minecraft/world/level/block/VineBlock.getPropertyForFace (Lnet/minecraft/core/Direction;)Lnet/minecraft/world/level/block/state/properties/BooleanProperty;
    astore 9
    iload_3
-   ifeq L48
+   ifeq L45
    aload_2
    aload 9
…
    checkcast java/lang/Boolean
    invokevirtual java/lang/Boolean.booleanValue ()Z
-   ifeq L48
+   ifeq L45
    iconst_1
-   goto L49
+   goto L46
    iconst_0
    istore 10
    iload 10
-   ifne L67
+   ifne L64
    aload_0
    aload_1
…
    aload 8
    invokevirtual net/minecraft/world/level/block/VineBlock.canSupportAtFace (Lnet/minecraft/world/level/BlockGetter;Lnet/minecraft/core/BlockPos;Lnet/minecraft/core/Direction;)Z
-   ifeq L67
+   ifeq L64
    aload 4
```

14 more lines. `java:sources --list 'VineBlock.getStateForPlacement'` prints the listing under each `--java`.

#### `WallHangingSignBlock.getStateForPlacement`

Tagged at `packages/block-behaviors/src/rules/javaPlacement.ts:475`.

```diff
    astore_2
    aload_1
-   invokevirtual net/minecraft/world/item/context/BlockPlaceContext.getLevel ()Lnet/minecraft/world/level/Level;
-   aload_1
-   invokevirtual net/minecraft/world/item/context/BlockPlaceContext.getClickedPos ()Lnet/minecraft/core/BlockPos;
-   invokevirtual net/minecraft/world/level/Level.getFluidState (Lnet/minecraft/core/BlockPos;)Lnet/minecraft/world/level/material/FluidState;
+   invokevirtual net/minecraft/world/item/context/BlockPlaceContext.getClickedFluidState ()Lnet/minecraft/world/level/material/FluidState;
    astore_3
    aload_1
…
    iload 8
    iload 7
-   if_icmpge L72
+   if_icmpge L69
    aload 6
    iload 8
…
    invokevirtual net/minecraft/core/Direction.getAxis ()Lnet/minecraft/core/Direction$Axis;
    invokevirtual net/minecraft/core/Direction$Axis.isHorizontal ()Z
-   ifeq L70
+   ifeq L67
    aload 9
    invokevirtual net/minecraft/core/Direction.getAxis ()Lnet/minecraft/core/Direction$Axis;
…
    invokevirtual net/minecraft/world/item/context/BlockPlaceContext.getClickedFace ()Lnet/minecraft/core/Direction;
    invokevirtual net/minecraft/core/Direction$Axis.test (Lnet/minecraft/core/Direction;)Z
-   ifeq L41
-   goto L70
+   ifeq L38
+   goto L67
    aload 9
    invokevirtual net/minecraft/core/Direction.getOpposite ()Lnet/minecraft/core/Direction;
…
    aload 5
    invokevirtual net/minecraft/world/level/block/state/BlockState.canSurvive (Lnet/minecraft/world/level/LevelReader;Lnet/minecraft/core/BlockPos;)Z
-   ifeq L70
+   ifeq L67
    aload_0
    aload_2
…
    aload 5
    invokevirtual net/minecraft/world/level/block/WallHangingSignBlock.canPlace (Lnet/minecraft/world/level/block/state/BlockState;Lnet/minecraft/world/level/LevelReader;Lnet/minecraft/core/BlockPos;)Z
-   ifeq L70
+   ifeq L67
    aload_2
    getstatic net/minecraft/world/level/block/WallHangingSignBlock.WATERLOGGED Lnet/minecraft/world/level/block/state/properties/BooleanProperty;
    aload_3
    getstatic net/minecraft/world/level/material/Fluids.WATER Lnet/minecraft/world/level/material/FlowingFluid;
-   invokevirtual net/minecraft/world/level/material/FluidState.is (Ljava/lang/Object;)Z
+   invokevirtual net/minecraft/world/level/material/FluidState.isSourceOfType (Lnet/minecraft/world/level/material/Fluid;)Z
    invokestatic java/lang/Boolean.valueOf (Z)Ljava/lang/Boolean;
    invokevirtual net/minecraft/world/level/block/state/BlockState.setValue (Lnet/minecraft/world/level/block/state/properties/Property;Ljava/lang/Comparable;)Ljava/lang/Object;
…
    areturn
    iinc 8 1
-   goto L23
+   goto L20
    aconst_null
    areturn
```

#### `WallSignBlock.getStateForPlacement`

Tagged at `packages/block-behaviors/src/rules/javaPlacement.ts:806`.

```diff
    astore_2
    aload_1
-   invokevirtual net/minecraft/world/item/context/BlockPlaceContext.getLevel ()Lnet/minecraft/world/level/Level;
-   aload_1
-   invokevirtual net/minecraft/world/item/context/BlockPlaceContext.getClickedPos ()Lnet/minecraft/core/BlockPos;
-   invokevirtual net/minecraft/world/level/Level.getFluidState (Lnet/minecraft/core/BlockPos;)Lnet/minecraft/world/level/material/FluidState;
+   invokevirtual net/minecraft/world/item/context/BlockPlaceContext.getClickedFluidState ()Lnet/minecraft/world/level/material/FluidState;
    astore_3
    aload_1
…
    iload 9
    iload 8
-   if_icmpge L62
+   if_icmpge L59
    aload 7
    iload 9
…
    invokevirtual net/minecraft/core/Direction.getAxis ()Lnet/minecraft/core/Direction$Axis;
    invokevirtual net/minecraft/core/Direction$Axis.isHorizontal ()Z
-   ifne L37
-   goto L60
+   ifne L34
+   goto L57
    aload 10
    invokevirtual net/minecraft/core/Direction.getOpposite ()Lnet/minecraft/core/Direction;
…
    aload 5
    invokevirtual net/minecraft/world/level/block/state/BlockState.canSurvive (Lnet/minecraft/world/level/LevelReader;Lnet/minecraft/core/BlockPos;)Z
-   ifeq L60
+   ifeq L57
    aload_2
    getstatic net/minecraft/world/level/block/WallSignBlock.WATERLOGGED Lnet/minecraft/world/level/block/state/properties/BooleanProperty;
    aload_3
    getstatic net/minecraft/world/level/material/Fluids.WATER Lnet/minecraft/world/level/material/FlowingFluid;
-   invokevirtual net/minecraft/world/level/material/FluidState.is (Ljava/lang/Object;)Z
+   invokevirtual net/minecraft/world/level/material/FluidState.isSourceOfType (Lnet/minecraft/world/level/material/Fluid;)Z
    invokestatic java/lang/Boolean.valueOf (Z)Ljava/lang/Boolean;
    invokevirtual net/minecraft/world/level/block/state/BlockState.setValue (Lnet/minecraft/world/level/block/state/properties/Property;Ljava/lang/Comparable;)Ljava/lang/Object;
…
    areturn
    iinc 9 1
-   goto L25
+   goto L22
    aconst_null
    areturn
```

#### `Warden$VibrationUser.onReceiveVibration`

Tagged at `packages/prismarine/src/entity/data/EntityRuntime.ts:3631`.

```diff
    aload_2
    astore 7
+   aload 4
+   astore 8
    aload 5
-   ifnull L68
+   ifnull L70
    aload_0
    getfield net/minecraft/world/entity/monster/warden/Warden$VibrationUser.this$0 Lnet/minecraft/world/entity/monster/warden/Warden;
…
    ldc2_w double 30
    invokevirtual net/minecraft/world/entity/monster/warden/Warden.closerThan (Lnet/minecraft/world/entity/Entity;D)Z
-   ifeq L60
+   ifeq L62
    aload_0
    getfield net/minecraft/world/entity/monster/warden/Warden$VibrationUser.this$0 Lnet/minecraft/world/entity/monster/warden/Warden;
…
    getstatic net/minecraft/world/entity/ai/memory/MemoryModuleType.RECENT_PROJECTILE Lnet/minecraft/world/entity/ai/memory/MemoryModuleType;
    invokevirtual net/minecraft/world/entity/ai/Brain.hasMemoryValue (Lnet/minecraft/world/entity/ai/memory/MemoryModuleType;)Z
-   ifeq L54
+   ifeq L56
    aload_0
    getfield net/minecraft/world/entity/monster/warden/Warden$VibrationUser.this$0 Lnet/minecraft/world/entity/monster/warden/Warden;
    aload 5
    invokevirtual net/minecraft/world/entity/monster/warden/Warden.canTargetEntity (Lnet/minecraft/world/entity/Entity;)Z
-   ifeq L49
+   ifeq L51
    aload 5
    invokevirtual net/minecraft/world/entity/Entity.blockPosition ()Lnet/minecraft/core/BlockPos;
…
    aload 5
    invokevirtual net/minecraft/world/entity/monster/warden/Warden.increaseAngerAt (Lnet/minecraft/world/entity/Entity;)V
-   goto L60
+   goto L62
    aload_0
    getfield net/minecraft/world/entity/monster/warden/Warden$VibrationUser.this$0 Lnet/minecraft/world/entity/monster/warden/Warden;
…
    ldc2_w long 100
    invokevirtual net/minecraft/world/entity/ai/Brain.setMemoryWithExpiry (Lnet/minecraft/world/entity/ai/memory/MemoryModuleType;Ljava/lang/Object;J)V
-   goto L72
+   goto L81
+   aload 4
+   invokestatic net/minecraft/world/level/block/entity/SculkShriekerBlockEntity.getLastDamagingEntity (Lnet/minecraft/world/entity/Entity;)Lnet/minecraft/world/entity/Entity;
+   astore 9
+   aload 9
+   ifnull L77
+   aload 9
+   astore 8
    aload_0
    getfield net/minecraft/world/entity/monster/warden/Warden$VibrationUser.this$0 Lnet/minecraft/world/entity/monster/warden/Warden;
-   aload 4
+   aload 8
    invokevirtual net/minecraft/world/entity/monster/warden/Warden.increaseAngerAt (Lnet/minecraft/world/entity/Entity;)V
    aload_0
…
    invokevirtual net/minecraft/world/entity/monster/warden/Warden.getAngerLevel ()Lnet/minecraft/world/entity/monster/warden/AngerLevel;
    invokevirtual net/minecraft/world/entity/monster/warden/AngerLevel.isAngry ()Z
-   ifne L95
+   ifne L104
    aload_0
```

22 more lines. `java:sources --list 'Warden$VibrationUser.onReceiveVibration'` prints the listing under each `--java`.

#### `WorldBorder.clampVec3ToBound(DDD)Lnet/minecraft/world/phys/Vec3;`

Tagged at `packages/block-behaviors/src/rules/portal.ts:538`.

```diff
    ldc2_w double 0.000009999999747378752
    dsub
-   invokestatic net/minecraft/util/Mth.clamp (DDD)D
+   invokestatic java/lang/Math.clamp (DDD)D
    dload_3
    dload 5
…
    ldc2_w double 0.000009999999747378752
    dsub
-   invokestatic net/minecraft/util/Mth.clamp (DDD)D
+   invokestatic java/lang/Math.clamp (DDD)D
    invokespecial net/minecraft/world/phys/Vec3.<init> (DDD)V
    areturn
```

#### `Zombie.DOOR_BREAKING_PREDICATE`

Tagged at `packages/entity-goals/src/goals/movement.ts:2274`.

```diff
    invokestatic net/minecraft/network/syncher/SynchedEntityData.defineId (Ljava/lang/Class;Lnet/minecraft/network/syncher/EntityDataSerializer;)Lnet/minecraft/network/syncher/EntityDataAccessor;
    putstatic net/minecraft/world/entity/monster/zombie/Zombie.DATA_DROWNED_CONVERSION_ID Lnet/minecraft/network/syncher/EntityDataAccessor;
+   ldc class net/minecraft/world/entity/monster/zombie/Zombie
+   getstatic net/minecraft/network/syncher/EntityDataSerializers.BOOLEAN Lnet/minecraft/network/syncher/EntityDataSerializer;
+   invokestatic net/minecraft/network/syncher/SynchedEntityData.defineId (Ljava/lang/Class;Lnet/minecraft/network/syncher/EntityDataSerializer;)Lnet/minecraft/network/syncher/EntityDataAccessor;
+   putstatic net/minecraft/world/entity/monster/zombie/Zombie.DATA_FROSTBITE_CONVERSION_ID Lnet/minecraft/network/syncher/EntityDataAccessor;
    ldc float 0.49000000953674316
    ldc float 0.9800000190734863
```

### Removed or renamed

- `AmethystClusterBlock.getStateForPlacement`, tagged at `packages/block-behaviors/src/rules/javaPlacement.ts:792`: net/minecraft/world/level/block/AmethystClusterBlock declares no getStateForPlacement. The closest 26.4-rc-1 member is `net/minecraft/world/level/block/AbstractCrystalClusterBlock.getStateForPlacement(Lnet/minecraft/world/item/context/BlockPlaceContext;)Lnet/minecraft/world/level/block/state/BlockState;`, which a superclass declares now.
- `BiomeManager.getBiome(Lnet/minecraft/core/BlockPos;)Lnet/minecraft/core/Holder;`, tagged at `packages/prismarine/src/world/generators/datadriven/DataDrivenGenerator.ts:2192`: net/minecraft/world/level/biome/BiomeManager declares no getBiome.
- `BiomeResolver.getBiomesWithin`, tagged at `packages/prismarine/src/world/generators/datadriven/javaStructureOceanMonument.ts:1862`: net/minecraft/world/level/biome/BiomeResolver declares no getBiomesWithin.
- `BlocksAttacks.resolveBlockedDamage`, tagged at `packages/prismarine/src/entity/data/itemBlocking.ts:65`: resolves to net/minecraft/world/item/component/BlocksAttacks.resolveBlockedDamage(Lnet/minecraft/world/damagesource/DamageSource;FD)Ljava/util/Optional;, not net/minecraft/world/item/component/BlocksAttacks.resolveBlockedDamage(Lnet/minecraft/world/damagesource/DamageSource;FD)F. The closest 26.4-rc-1 member is `net/minecraft/world/item/component/BlocksAttacks.resolveBlockedDamage(Lnet/minecraft/world/damagesource/DamageSource;FD)Ljava/util/Optional;`.
- `ChunkGenerator.lambda$createStructures$0`, tagged at `packages/structures/src/structureSets.ts:383`: resolves to net/minecraft/world/level/chunk/ChunkGenerator.lambda$createStructures$0(Lnet/minecraft/world/level/StructureManager;Lnet/minecraft/world/level/chunk/ChunkAccess;Lnet/minecraft/world/level/chunk/ChunkGeneratorStructureState;Lnet/minecraft/world/level/ChunkPos;Lnet/minecraft/core/Holder;)Z, not net/minecraft/world/level/chunk/ChunkGenerator.lambda$createStructures$0(Lnet/minecraft/world/level/StructureManager;Lnet/minecraft/world/level/chunk/ChunkAccess;Lnet/minecraft/world/level/chunk/ChunkGeneratorStructureState;Lnet/minecraft/world/level/ChunkPos;Lnet/minecraft/core/RegistryAccess;Lnet/minecraft/world/level/levelgen/RandomState;Lnet/minecraft/world/level/levelgen/structure/templatesystem/StructureTemplateManager;Lnet/minecraft/resources/ResourceKey;Lnet/minecraft/world/level/biome/Climate$Sampler;Lnet/minecraft/core/Holder;)V. The closest 26.4-rc-1 member is `net/minecraft/world/level/chunk/ChunkGenerator.lambda$createStructures$0(Lnet/minecraft/world/level/StructureManager;Lnet/minecraft/world/level/chunk/ChunkAccess;Lnet/minecraft/world/level/chunk/ChunkGeneratorStructureState;Lnet/minecraft/world/level/ChunkPos;Lnet/minecraft/core/Holder;)Z`.
- `ClientboundCommandsPacket.readNode`, tagged at `packages/protocol/src/java/packet/commandNodes.ts:189`: resolves to net/minecraft/network/protocol/game/ClientboundCommandsPacket.readNode(Lnet/minecraft/network/RegistryFriendlyByteBuf;)Lnet/minecraft/network/protocol/game/ClientboundCommandsPacket$Entry;, not net/minecraft/network/protocol/game/ClientboundCommandsPacket.readNode(Lnet/minecraft/network/FriendlyByteBuf;)Lnet/minecraft/network/protocol/game/ClientboundCommandsPacket$Entry;. The closest 26.4-rc-1 member is `net/minecraft/network/protocol/game/ClientboundCommandsPacket.readNode(Lnet/minecraft/network/RegistryFriendlyByteBuf;)Lnet/minecraft/network/protocol/game/ClientboundCommandsPacket$Entry;`.
- `ClientboundHelloPacket.STREAM_CODEC`, tagged at `packages/protocol/src/java/packet/login.ts:30`: the jar holds no class ClientboundHelloPacket.
- `ClientboundLoginCompressionPacket.STREAM_CODEC`, tagged at `packages/protocol/src/java/packet/login.ts:50`: the jar holds no class ClientboundLoginCompressionPacket.
- `EnchantmentMenu.getEnchantmentList`, tagged at `packages/prismarine/src/enchantment/enchantingTable.ts:106`: resolves to net/minecraft/world/inventory/EnchantmentMenu.getEnchantmentList(Lnet/minecraft/core/HolderGetter$Provider;Lnet/minecraft/world/item/ItemStack;II)Ljava/util/List;, not net/minecraft/world/inventory/EnchantmentMenu.getEnchantmentList(Lnet/minecraft/core/RegistryAccess;Lnet/minecraft/world/item/ItemStack;II)Ljava/util/List;. The closest 26.4-rc-1 member is `net/minecraft/world/inventory/EnchantmentMenu.getEnchantmentList(Lnet/minecraft/core/HolderGetter$Provider;Lnet/minecraft/world/item/ItemStack;II)Ljava/util/List;`.
- `Entity.checkFallDamage`, tagged at `packages/prismarine/src/entity/data/EntityRuntime.ts:8442`: resolves to net/minecraft/world/entity/Entity.checkFallDamage(ZLnet/minecraft/world/level/block/state/BlockState;Lnet/minecraft/core/BlockPos;)V, not net/minecraft/world/entity/Entity.checkFallDamage(DZLnet/minecraft/world/level/block/state/BlockState;Lnet/minecraft/core/BlockPos;)V. The closest 26.4-rc-1 member is `net/minecraft/world/entity/Entity.checkFallDamage(ZLnet/minecraft/world/level/block/state/BlockState;Lnet/minecraft/core/BlockPos;)V`.
- `InfestedBlock.spawnAfterBreak`, tagged at `packages/block-behaviors/src/families/simple.ts:127`: resolves to net/minecraft/world/level/block/InfestedBlock.spawnAfterBreak(Lnet/minecraft/world/level/block/state/BlockState;Lnet/minecraft/server/level/ServerLevel;Lnet/minecraft/core/BlockPos;Lnet/minecraft/world/item/ItemStack;ZLnet/minecraft/world/entity/Entity;)V, not net/minecraft/world/level/block/InfestedBlock.spawnAfterBreak(Lnet/minecraft/world/level/block/state/BlockState;Lnet/minecraft/server/level/ServerLevel;Lnet/minecraft/core/BlockPos;Lnet/minecraft/world/item/ItemStack;Z)V. The closest 26.4-rc-1 member is `net/minecraft/world/level/block/InfestedBlock.spawnAfterBreak(Lnet/minecraft/world/level/block/state/BlockState;Lnet/minecraft/server/level/ServerLevel;Lnet/minecraft/core/BlockPos;Lnet/minecraft/world/item/ItemStack;ZLnet/minecraft/world/entity/Entity;)V`.
- `ItemCommands.applyModifier`, tagged at `packages/prismarine/src/command/host/inventory.ts:291`: resolves to net/minecraft/server/commands/item/ItemCommands.applyModifier(Lnet/minecraft/commands/CommandSourceStack;Lnet/minecraft/commands/arguments/ValidationWrapper;)Ljava/util/function/UnaryOperator;, not net/minecraft/server/commands/item/ItemCommands.applyModifier(Lnet/minecraft/commands/CommandSourceStack;Lnet/minecraft/world/level/storage/loot/functions/LootItemFunction;)Ljava/util/function/UnaryOperator;. The closest 26.4-rc-1 member is `net/minecraft/server/commands/item/ItemCommands.applyModifier(Lnet/minecraft/commands/CommandSourceStack;Lnet/minecraft/commands/arguments/ValidationWrapper;)Ljava/util/function/UnaryOperator;`.
- `LivingEntity.applyItemBlocking`, tagged at `packages/prismarine/src/entity/data/EntityRuntime.ts:4984`: resolves to net/minecraft/world/entity/LivingEntity.applyItemBlocking(Lnet/minecraft/server/level/ServerLevel;Lnet/minecraft/world/damagesource/DamageSource;F)Ljava/util/Optional;, not net/minecraft/world/entity/LivingEntity.applyItemBlocking(Lnet/minecraft/server/level/ServerLevel;Lnet/minecraft/world/damagesource/DamageSource;F)F. The closest 26.4-rc-1 member is `net/minecraft/world/entity/LivingEntity.applyItemBlocking(Lnet/minecraft/server/level/ServerLevel;Lnet/minecraft/world/damagesource/DamageSource;F)Ljava/util/Optional;`.
- `LivingEntity.jumpInLiquid`, tagged at `packages/prismarine/src/entity/data/DataEntity.ts:154`: resolves to net/minecraft/world/entity/LivingEntity.jumpInLiquid(Ljava/util/List;)V, not net/minecraft/world/entity/LivingEntity.jumpInLiquid(Lnet/minecraft/tags/TagKey;)V. The closest 26.4-rc-1 member is `net/minecraft/world/entity/LivingEntity.jumpInLiquid(Ljava/util/List;)V`.
- `net/minecraft/server/commands/ExecuteCommand.countItems`, tagged at `packages/prismarine/src/command/host/slotSource.ts:159`: resolves to net/minecraft/server/commands/ExecuteCommand.countItems(Lnet/minecraft/commands/CommandSourceStack;Lnet/minecraft/server/commands/item/ItemAccessor;Lnet/minecraft/commands/arguments/SlotSourceArgument$SlotResult;Ljava/util/function/Predicate;)I, not net/minecraft/server/commands/ExecuteCommand.countItems(Lnet/minecraft/commands/CommandSourceStack;Lnet/minecraft/server/commands/item/ItemAccessor;Lnet/minecraft/commands/arguments/SlotSourceArgument$Result;Ljava/util/function/Predicate;)I. The closest 26.4-rc-1 member is `net/minecraft/server/commands/ExecuteCommand.countItems(Lnet/minecraft/commands/CommandSourceStack;Lnet/minecraft/server/commands/item/ItemAccessor;Lnet/minecraft/commands/arguments/SlotSourceArgument$SlotResult;Ljava/util/function/Predicate;)I`.
- `SculkCatalystBlock.spawnAfterBreak`, tagged at `packages/block-behaviors/src/families/world.ts:260`: net/minecraft/world/level/block/SculkCatalystBlock declares no spawnAfterBreak.
- `SculkSensorBlock.spawnAfterBreak`, tagged at `packages/block-behaviors/src/families/redstone.ts:485`: net/minecraft/world/level/block/SculkSensorBlock declares no spawnAfterBreak.
- `SculkShriekerBlock.spawnAfterBreak`, tagged at `packages/block-behaviors/src/families/world.ts:259`: net/minecraft/world/level/block/SculkShriekerBlock declares no spawnAfterBreak.

### Changed callees

Advisory. Methods of other classes that tagged members call, that no tag names, and whose
bytecode changed in 26.4-rc-1. Read each one and tag it, or note why it does not matter to the copy.

- `net/minecraft/commands/arguments/SlotSourceArgument$Result.value()Lnet/minecraft/world/item/slot/SlotSource;`, called by `net/minecraft/server/commands/ExecuteCommand.countItems`
- `net/minecraft/commands/Commands.performPrefixedCommand(Lnet/minecraft/commands/CommandSourceStack;Ljava/lang/String;)V`, called by `BaseCommandBlock.performCommand`
- `net/minecraft/commands/CommandSourceStack.sendSuccess(Ljava/util/function/Supplier;Z)V`, called by `RideCommand.dismount`, `RideCommand.mount`
- `net/minecraft/commands/synchronization/ArgumentTypeInfo.deserializeFromNetwork(Lnet/minecraft/network/FriendlyByteBuf;)Lnet/minecraft/commands/synchronization/ArgumentTypeInfo$Template;`, called by `ClientboundCommandsPacket.STREAM_CODEC`, `ClientboundCommandsPacket.readNode`
- `net/minecraft/core/BlockPos$6.<init>(Lnet/minecraft/core/Direction;Lnet/minecraft/core/Direction;Lnet/minecraft/core/BlockPos;I)V`, called by `BlockPos.spiralAround`
- `net/minecraft/core/HolderLookup$Provider.createSerializationContext(Lcom/mojang/serialization/DynamicOps;)Lnet/minecraft/resources/RegistryOps;`, called by `ClientboundLoginDisconnectPacket.STREAM_CODEC`, `ClientboundStatusResponsePacket.STREAM_CODEC`
- `net/minecraft/core/Registry.getTagOrEmpty(Lnet/minecraft/tags/TagKey;)Ljava/lang/Iterable;`, called by `Painting.create`
- `net/minecraft/core/Registry.register(Lnet/minecraft/core/Registry;Ljava/lang/String;Ljava/lang/Object;)Ljava/lang/Object;`, called by `Stats.TIME_SINCE_REST`
- `net/minecraft/core/Registry.register(Lnet/minecraft/core/Registry;Lnet/minecraft/resources/ResourceKey;Ljava/lang/Object;)Ljava/lang/Object;`, called by `Blocks.SNOW`
- `net/minecraft/CrashReportCategory.populateBlockDetails(Lnet/minecraft/CrashReportCategory;Lnet/minecraft/world/level/LevelHeightAccessor;Lnet/minecraft/core/BlockPos;Lnet/minecraft/world/level/block/state/BlockState;)V`, called by `Entity.checkInsideBlocks(Lnet/minecraft/world/phys/Vec3;Lnet/minecraft/world/phys/Vec3;Lnet/minecraft/world/entity/InsideBlockEffectApplier$StepBasedCollector;Lit/unimi/dsi/fastutil/longs/LongSet;I)I`
- `net/minecraft/network/chat/Component.getString()Ljava/lang/String;`, called by `AnvilMenu.onTake`, `BaseCommandBlock.performCommand`
- `net/minecraft/network/codec/ByteBufCodecs.holder(Lnet/minecraft/resources/ResourceKey;Lnet/minecraft/network/codec/StreamCodec;)Lnet/minecraft/network/codec/StreamCodec;`, called by `SoundEvent.STREAM_CODEC`, `TrimPattern.STREAM_CODEC`
- `net/minecraft/network/codec/ByteBufCodecs.idMapper(Ljava/util/function/IntFunction;Ljava/util/function/ToIntFunction;)Lnet/minecraft/network/codec/StreamCodec;`, called by `DyeColor.$VALUES`, `DyeColor.BLACK`, `EquipmentSlot.SADDLE`, `EquipmentSlot.STREAM_CODEC`, `FireworkExplosion$Shape.$VALUES`, `ItemUseAnimation.STREAM_CODEC`
- `net/minecraft/network/codec/ByteBufCodecs.idMapper(Lnet/minecraft/core/IdMap;)Lnet/minecraft/network/codec/StreamCodec;`, called by `ClientboundBlockUpdatePacket.STREAM_CODEC`
- `net/minecraft/network/codec/ByteBufCodecs.lenientJson(I)Lnet/minecraft/network/codec/StreamCodec;`, called by `ClientboundLoginDisconnectPacket.STREAM_CODEC`, `ClientboundStatusResponsePacket.STREAM_CODEC`
- `net/minecraft/network/codec/ByteBufCodecs.map(Ljava/util/function/IntFunction;Lnet/minecraft/network/codec/StreamCodec;Lnet/minecraft/network/codec/StreamCodec;I)Lnet/minecraft/network/codec/StreamCodec;`, called by `ServerboundContainerClickPacket.STREAM_CODEC`
- `net/minecraft/network/codec/ByteBufCodecs.registry(Lnet/minecraft/resources/ResourceKey;)Lnet/minecraft/network/codec/StreamCodec;`, called by `ClientboundAddEntityPacket.STREAM_CODEC`, `ClientboundOpenScreenPacket.STREAM_CODEC`, `ConsumeEffect.STREAM_CODEC`, `RecipeDisplay.STREAM_CODEC`, `RecipeDisplayEntry.STREAM_CODEC`, `SlotDisplay.STREAM_CODEC`
- `net/minecraft/network/codec/ByteBufCodecs$34.<init>(Lnet/minecraft/resources/ResourceKey;)V`, called by `ByteBufCodecs.holderSet`
- `net/minecraft/network/protocol/game/ClientboundCommandsPacket$ArgumentNodeStub.<init>(Ljava/lang/String;Lnet/minecraft/commands/synchronization/ArgumentTypeInfo$Template;Lnet/minecraft/resources/Identifier;)V`, called by `ClientboundCommandsPacket.STREAM_CODEC`, `ClientboundCommandsPacket.readNode`
- `net/minecraft/network/protocol/game/ClientboundCommandsPacket$Entry.write(Lnet/minecraft/network/FriendlyByteBuf;)V`, called by `ClientboundCommandsPacket.STREAM_CODEC`
- `net/minecraft/network/protocol/handshake/ClientIntent.byId(I)Lnet/minecraft/network/protocol/handshake/ClientIntent;`, called by `ClientIntentionPacket.STREAM_CODEC`
- `net/minecraft/resources/ResourceKey.createRegistryKey(Lnet/minecraft/resources/Identifier;)Lnet/minecraft/resources/ResourceKey;`, called by `RecipePropertySet.STREAM_CODEC`
- `net/minecraft/server/commands/item/ItemAccessor.getSlots(Lnet/minecraft/commands/CommandSourceStack;Lnet/minecraft/world/item/slot/SlotSource;)Lnet/minecraft/world/item/slot/SlotCollection;`, called by `net/minecraft/server/commands/ExecuteCommand.countItems`
- `net/minecraft/server/level/ClientInformation.<init>(Lnet/minecraft/network/FriendlyByteBuf;)V`, called by `ServerboundClientInformationPacket.STREAM_CODEC`
- `net/minecraft/server/level/ClientInformation.write(Lnet/minecraft/network/FriendlyByteBuf;)V`, called by `ServerboundClientInformationPacket.STREAM_CODEC`
- `net/minecraft/server/level/ServerPlayer.<init>(Lnet/minecraft/server/MinecraftServer;Lnet/minecraft/server/level/ServerLevel;Lcom/mojang/authlib/GameProfile;Lnet/minecraft/server/level/ClientInformation;)V`, called by `PlayerList.respawn`
- `net/minecraft/server/level/ServerPlayer.createCommonSpawnInfo(Lnet/minecraft/server/level/ServerLevel;)Lnet/minecraft/network/protocol/game/CommonPlayerSpawnInfo;`, called by `PlayerList.respawn`
- `net/minecraft/server/level/ServerPlayer.sendPostEffects()V`, called by `PlayerList.respawn`
- `net/minecraft/tags/TagKey.create(Lnet/minecraft/resources/ResourceKey;Lnet/minecraft/resources/Identifier;)Lnet/minecraft/tags/TagKey;`, called by `BiomeTags.WATER_ON_MAP_OUTLINES`, `BlockTags.DOORS`, `PaintingVariantTags.PLACEABLE`
- `net/minecraft/TracingExecutor.forName(Ljava/lang/String;)Ljava/util/concurrent/Executor;`, called by `ChunkGeneratorStructureState.generateRingPositions`
- `net/minecraft/util/BlockUtil.clampedPackDifferenceInPosition(Lnet/minecraft/core/BlockPos;Lnet/minecraft/core/BlockPos;III)I`, called by `Enderman.teleport(DDD)Z`
- `net/minecraft/util/ByIdMap.continuous(Ljava/util/function/ToIntFunction;[Ljava/lang/Object;Lnet/minecraft/util/ByIdMap$OutOfBoundsStrategy;)Ljava/util/function/IntFunction;`, called by `DyeColor.$VALUES`, `DyeColor.BLACK`, `EquipmentSlot.SADDLE`, `EquipmentSlot.STREAM_CODEC`, `FireworkExplosion$Shape.$VALUES`, `ItemUseAnimation.STREAM_CODEC`
- `net/minecraft/util/Mth.clamp(DDD)D`, called by `DragonSittingScanningPhase.doServerTick`, `EnderDragon.aiStep`, `FrogspawnBlock.getRandomTadpolePositionOffset`, `FrogspawnBlock.spawnTadpoles`, `FrogspawnBlock.tick`, `LivingEntity.getVisibilityPercent`, `LivingEntity.handleOnClimbable`, `LivingEntity.travel`, `PortalShape.getRelativePosition`, `ShulkerBullet.tick`, `WorldBorder.clampVec3ToBound(DDD)Lnet/minecraft/world/phys/Vec3;`
- `net/minecraft/util/Mth.clamp(FFF)F`, called by `BlocksAttacks.resolveBlockedDamage`, `BodyRotationControl.clientTick`, `CombatRules.getDamageAfterMagicAbsorb`, `EnderDragon.aiStep`, `LivingEntity.computeModifiedFriction`, `LivingEntity.travel`, `ServerPlayer.setExperiencePoints`, `SulfurCube.knockback`
- `net/minecraft/util/Mth.clamp(III)I`, called by `ChunkMap.getPlayerViewDistance`, `MapItemSavedData.scaled`, `MerchantOffer.getModifiedCostCount`, `MerchantOffer.satisfiedBy`, `PortalForcer.createPortal`
- `net/minecraft/util/Mth.rotateIfNecessary(FFF)F`, called by `BackUpIfTooClose.create`, `BodyRotationControl.clientTick`
- `net/minecraft/util/ProblemReporter$ScopedCollector.close()V`, called by `FallingBlockEntity.tick`
- `net/minecraft/util/Util.pauseInIde(Ljava/lang/Throwable;)Ljava/lang/Throwable;`, called by `Entity.move`, `SignBlock.useWithoutItem`
- `net/minecraft/world/damagesource/DamageSources.explosion(Lnet/minecraft/world/entity/Entity;Lnet/minecraft/world/entity/Entity;)Lnet/minecraft/world/damagesource/DamageSource;`, called by `EndCrystal.hurtServer`, `EnderDragon.onCrystalDestroyed`
- `net/minecraft/world/damagesource/DamageSources.fireball(Lnet/minecraft/world/entity/projectile/hurtingprojectile/Fireball;Lnet/minecraft/world/entity/Entity;)Lnet/minecraft/world/damagesource/DamageSource;`, called by `SmallFireball.onHitEntity`
- `net/minecraft/world/damagesource/DamageSources.fireworks(Lnet/minecraft/world/entity/projectile/FireworkRocketEntity;Lnet/minecraft/world/entity/Entity;)Lnet/minecraft/world/damagesource/DamageSource;`, called by `FireworkRocketEntity.dealExplosionDamage`, `FireworkRocketEntity.explode`, `FireworkRocketEntity.tick`
- `net/minecraft/world/damagesource/DamageSources.indirectMagic(Lnet/minecraft/world/entity/Entity;Lnet/minecraft/world/entity/Entity;)Lnet/minecraft/world/damagesource/DamageSource;`, called by `AbstractThrownPotion.onHit`, `HealOrHarmMobEffect.applyInstantaneousEffect`
- `net/minecraft/world/damagesource/DamageSources.mobAttack(Lnet/minecraft/world/entity/LivingEntity;)Lnet/minecraft/world/damagesource/DamageSource;`, called by `EnderDragon.aiStep`, `EnderDragon.knockBack`, `IronGolem.doHurtTarget`, `Ravager.roar`
- `net/minecraft/world/entity/ai/behavior/ShufflingList.<init>()V`, called by `TriggerGate.triggerGate`
- `net/minecraft/world/entity/ai/control/LookControl.setLookAt(Lnet/minecraft/world/entity/Entity;FF)V`, called by `Fox$FoxPounceGoal.tick`
- `net/minecraft/world/entity/ai/village/poi/PoiManager.release(Lnet/minecraft/core/BlockPos;)Z`, called by `GoToPotentialJobSite.stop`, `ValidateNearbyPoi.create`
- `net/minecraft/world/entity/animal/equine/AbstractHorse.aiStep()V`, called by `SkeletonHorse.aiStep`
- `net/minecraft/world/entity/animal/feline/Cat.hiss()V`, called by `Phantom$PhantomSweepAttackGoal.canContinueToUse`
- `net/minecraft/world/entity/animal/sniffer/Sniffer.transitionTo(Lnet/minecraft/world/entity/animal/sniffer/Sniffer$State;)Lnet/minecraft/world/entity/animal/sniffer/Sniffer;`, called by `SnifferAi$Digging.start`, `SnifferAi$FeelingHappy.start`, `SnifferAi$FeelingHappy.stop`, `SnifferAi$FinishedDigging.start`, `SnifferAi$FinishedDigging.stop`, `SnifferAi$Scenting.start`, `SnifferAi$Scenting.stop`, `SnifferAi$Searching.canStillUse`, `SnifferAi$Searching.start`, `SnifferAi$Sniffing.start`, `SnifferAi$Sniffing.stop`, `SnifferAi.resetSniffing`
- `net/minecraft/world/entity/AreaEffectCloud.setRadius(F)V`, called by `Creeper.explodeCreeper`, `DragonSittingFlamingPhase.doServerTick`
- `net/minecraft/world/entity/decoration/ItemFrame.setItem(Lnet/minecraft/world/item/ItemStack;Z)V`, called by `EndCityPieces$EndCityPiece.handleDataMarker`
- `net/minecraft/world/entity/decoration/LeashFenceKnotEntity.playPlacementSound()V`, called by `LeadItem.bindPlayerMobs`
- `net/minecraft/world/entity/Entity.applyEffectsFromBlocks(Lnet/minecraft/world/phys/Vec3;Lnet/minecraft/world/phys/Vec3;)V`, called by `PistonMovingBlockEntity.moveCollidedEntities`
- `net/minecraft/world/entity/Entity.canFreeze()Z`, called by `LivingEntity.canFreeze`
- `net/minecraft/world/entity/Entity.isInLava()Z`, called by `ServerPlayer.trackEnteredOrExitedLavaOnVehicle`, `Strider$StriderGoToLavaGoal.canContinueToUse`, `Strider$StriderGoToLavaGoal.canUse`
- `net/minecraft/world/entity/Entity.isInLiquid()Z`, called by `ArmadilloAi$ArmadilloBallUp.checkExtraStartConditions`
- `net/minecraft/world/entity/Entity.isInWater()Z`, called by `AxolotlAi.canSetWalkTargetFromLookTarget`, `AxolotlAi.getSpeedModifier`, `CamelAi$RandomSitting.checkExtraStartConditions`, `LookAndFollowTradingPlayerSink.checkExtraStartConditions`, `NautilusAi.findNearestValidAttackTarget`, `Panda$PandaSitGoal.canContinueToUse`, `Panda$PandaSitGoal.canUse`, `RandomStroll.stroll(FZ)Lnet/minecraft/world/entity/ai/behavior/OneShot;`, `Squid$SquidFleeGoal.canUse`
- `net/minecraft/world/entity/Entity.push(DDD)V`, called by `AbstractArrow.doKnockback`, `EnderDragon.aiStep`, `EnderDragon.knockBack`, `HoglinBase.throwTarget`, `Ravager.roar`, `SkeletonTrapGoal.tick`
- `net/minecraft/world/entity/Entity.setXRot(F)V`, called by `Fox$FoxPounceGoal.tick`
- `net/minecraft/world/entity/Entity.setYRot(F)V`, called by `BackUpIfTooClose.create`, `BoatItem.use`, `DragonSittingScanningPhase.doServerTick`, `Leashable.tickLeash`
- `net/minecraft/world/entity/Entity.startRiding(Lnet/minecraft/world/entity/Entity;ZZ)Z`, called by `RideCommand.mount`
- `net/minecraft/world/entity/Entity$Movement.<init>(Lnet/minecraft/world/phys/Vec3;Lnet/minecraft/world/phys/Vec3;)V`, called by `Entity.move`
- `net/minecraft/world/entity/Entity$Movement.<init>(Lnet/minecraft/world/phys/Vec3;Lnet/minecraft/world/phys/Vec3;Lnet/minecraft/world/phys/Vec3;)V`, called by `Entity.move`
- `net/minecraft/world/entity/item/FallingBlockEntity.fall(Lnet/minecraft/world/level/Level;Lnet/minecraft/core/BlockPos;Lnet/minecraft/world/level/block/state/BlockState;)Lnet/minecraft/world/entity/item/FallingBlockEntity;`, called by `SpeleothemBlock.spawnFallingStalactite`
- `net/minecraft/world/entity/LivingEntity.setHealth(F)V`, called by `PlayerList.respawn`
- `net/minecraft/world/entity/Mob.tick()V`, called by `AbstractSchoolingFish.tick`
- `net/minecraft/world/entity/player/Player.giveExperiencePoints(I)V`, called by `ExperienceOrb.playerTouch`
- `net/minecraft/world/entity/player/Player.isHurt()Z`, called by `FoodData.tick`
- `net/minecraft/world/entity/player/Player.tick()V`, called by `ServerPlayer.doTick`
- `net/minecraft/world/entity/projectile/Projectile.mayBreak(Lnet/minecraft/server/level/ServerLevel;Lnet/minecraft/core/BlockPos;)Z`, called by `ChorusFlowerBlock.onProjectileHit`, `SpeleothemBlock.onProjectileHit`
- `net/minecraft/world/entity/raid/Raid.<init>(Lnet/minecraft/core/BlockPos;Lnet/minecraft/world/Difficulty;)V`, called by `Raids.createOrExtendRaid`
- `net/minecraft/world/entity/raid/Raid.absorbRaidOmen(Lnet/minecraft/server/level/ServerPlayer;)Z`, called by `Raids.createOrExtendRaid`
- `net/minecraft/world/entity/SulfurCubeArchetype$SoundSettings.hitSound()Lnet/minecraft/core/Holder;`, called by `SulfurCube.knockback`
- `net/minecraft/world/entity/vehicle/minecart/AbstractMinecart.comeOffTrack(Lnet/minecraft/server/level/ServerLevel;)V`, called by `OldMinecartBehavior.tick`
- `net/minecraft/world/item/component/BlocksAttacks$DamageReduction.resolve(Lnet/minecraft/world/damagesource/DamageSource;FD)F`, called by `BlocksAttacks.resolveBlockedDamage`
- `net/minecraft/world/item/context/BlockPlaceContext.canPlace()Z`, called by `BlockItem.place`
- `net/minecraft/world/item/DyeColor.getFireworkColor()I`, called by `CelebrateVillagersSurvivedRaid.tick`
- `net/minecraft/world/item/DyeColor.getMapColor()Lnet/minecraft/world/level/material/MapColor;`, called by `Blocks.SNOW`
- `net/minecraft/world/item/DyeColor.getTerracottaColor()Lnet/minecraft/world/level/material/MapColor;`, called by `Blocks.SNOW`
- `net/minecraft/world/item/enchantment/EnchantmentHelper.enchantItemFromProvider(Lnet/minecraft/world/item/ItemStack;Lnet/minecraft/core/RegistryAccess;Lnet/minecraft/resources/ResourceKey;Lnet/minecraft/world/DifficultyInstance;Lnet/minecraft/util/RandomSource;)V`, called by `SkeletonTrapGoal.tick`
- `net/minecraft/world/item/enchantment/EnchantmentHelper.selectEnchantment(Lnet/minecraft/util/RandomSource;Lnet/minecraft/world/item/ItemStack;ILjava/util/stream/Stream;)Ljava/util/List;`, called by `EnchantmentMenu.getEnchantmentList`
- `net/minecraft/world/item/ItemStack.getDamageValue()I`, called by `ExperienceOrb.playerTouch`, `GrindstoneMenu.computeResult`, `GrindstoneMenu.mergeItems`
- `net/minecraft/world/item/ItemStack.setDamageValue(I)V`, called by `ExperienceOrb.playerTouch`, `GrindstoneMenu.computeResult`, `GrindstoneMenu.mergeItems`
- `net/minecraft/world/level/biome/BiomeResolver.getNoiseBiome(III)Lnet/minecraft/core/Holder;`, called by `BiomeSource.findBiomeHorizontal(IIIIILjava/util/function/Predicate;Lnet/minecraft/util/RandomSource;ZLnet/minecraft/world/level/levelgen/RandomState;)Lcom/mojang/datafixers/util/Pair;`
- `net/minecraft/world/level/block/AmethystClusterBlock.<init>(FFLnet/minecraft/world/level/block/state/BlockBehaviour$Properties;)V`, called by `Blocks.SNOW`
- `net/minecraft/world/level/block/Block.<init>(Lnet/minecraft/world/level/block/state/BlockBehaviour$Properties;)V`, called by `Blocks.SNOW`
- `net/minecraft/world/level/block/ButtonBlock.<init>(Lnet/minecraft/world/level/block/state/properties/BlockSetType;ILnet/minecraft/world/level/block/state/BlockBehaviour$Properties;)V`, called by `Blocks.SNOW`
- `net/minecraft/world/level/block/CaveVines.hasGlowBerries(Lnet/minecraft/world/level/block/state/BlockState;)Z`, called by `Fox$FoxEatBerriesGoal.isValidTarget`, `Fox$FoxEatBerriesGoal.onReachedTarget`
- `net/minecraft/world/level/block/CeilingHangingSignBlock.<init>(Lnet/minecraft/world/level/block/state/properties/WoodType;Lnet/minecraft/world/level/block/state/BlockBehaviour$Properties;)V`, called by `Blocks.SNOW`
- `net/minecraft/world/level/block/ComposterBlock.extractProduce(Lnet/minecraft/world/entity/Entity;Lnet/minecraft/world/level/block/state/BlockState;Lnet/minecraft/world/level/Level;Lnet/minecraft/core/BlockPos;)Lnet/minecraft/world/level/block/state/BlockState;`, called by `WorkAtComposter.useWorkstation`
- `net/minecraft/world/level/block/ComposterBlock.insertItem(Lnet/minecraft/world/entity/Entity;Lnet/minecraft/world/level/block/state/BlockState;Lnet/minecraft/server/level/ServerLevel;Lnet/minecraft/world/item/ItemStack;Lnet/minecraft/core/BlockPos;)Lnet/minecraft/world/level/block/state/BlockState;`, called by `WorkAtComposter.useWorkstation`
- `net/minecraft/world/level/block/DoorBlock.<init>(Lnet/minecraft/world/level/block/state/properties/BlockSetType;Lnet/minecraft/world/level/block/state/BlockBehaviour$Properties;)V`, called by `Blocks.SNOW`
- `net/minecraft/world/level/block/FenceGateBlock.<init>(Lnet/minecraft/world/level/block/state/properties/WoodType;Lnet/minecraft/world/level/block/state/BlockBehaviour$Properties;)V`, called by `Blocks.SNOW`
- `net/minecraft/world/level/block/LeavesBlock.<init>(Lnet/minecraft/world/level/block/sounds/AmbientLeavesBlockSoundPlayer;Lnet/minecraft/world/level/block/state/BlockBehaviour$Properties;)V`, called by `Blocks.SNOW`
- `net/minecraft/world/level/block/LiquidBlock.<init>(Lnet/minecraft/world/level/material/FlowingFluid;Lnet/minecraft/world/level/block/state/BlockBehaviour$Properties;)V`, called by `Blocks.SNOW`
- `net/minecraft/world/level/block/LiquidBlockContainer.canPlaceLiquid(Lnet/minecraft/world/entity/LivingEntity;Lnet/minecraft/world/level/BlockGetter;Lnet/minecraft/core/BlockPos;Lnet/minecraft/world/level/block/state/BlockState;Lnet/minecraft/world/level/material/Fluid;)Z`, called by `FlowingFluid.getSpread`
- `net/minecraft/world/level/block/PointedDripstoneBlock$FluidInfo.<init>(Lnet/minecraft/core/BlockPos;Lnet/minecraft/world/level/material/Fluid;Lnet/minecraft/world/level/block/state/BlockState;)V`, called by `PointedDripstoneBlock.getCauldronFillFluidType`, `PointedDripstoneBlock.getFluidAboveStalactite`, `PointedDripstoneBlock.maybeTransferFluid`
- `net/minecraft/world/level/block/RailState.<init>(Lnet/minecraft/world/level/Level;Lnet/minecraft/core/BlockPos;Lnet/minecraft/world/level/block/state/BlockState;)V`, called by `BaseRailBlock.updateDir`, `DetectorRailBlock.updatePowerToConnected`, `RailBlock.updateState`
- `net/minecraft/world/level/block/SculkSensorBlock.getStateForPlacement(Lnet/minecraft/world/item/context/BlockPlaceContext;)Lnet/minecraft/world/level/block/state/BlockState;`, called by `CalibratedSculkSensorBlock.getStateForPlacement`
- `net/minecraft/world/level/block/sounds/AmbientLeavesBlockSoundPlayer.noAmbientSound()Lnet/minecraft/world/level/block/sounds/AmbientLeavesBlockSoundPlayer;`, called by `Blocks.SNOW`
- `net/minecraft/world/level/block/sounds/AmbientLeavesBlockSoundPlayer.of(Lnet/minecraft/core/Holder;Lnet/minecraft/tags/TagKey;)Lnet/minecraft/world/level/block/sounds/AmbientLeavesBlockSoundPlayer;`, called by `Blocks.SNOW`
- `net/minecraft/world/level/block/SoundType.getFallSound()Lnet/minecraft/sounds/SoundEvent;`, called by `LivingEntity.playBlockFallSound`
- `net/minecraft/world/level/block/SoundType.getPitch()F`, called by `BlockItem.place`, `Entity.playStepSound`, `LivingEntity.playBlockFallSound`
- `net/minecraft/world/level/block/SoundType.getStepSound()Lnet/minecraft/sounds/SoundEvent;`, called by `Entity.playStepSound`
- `net/minecraft/world/level/block/SoundType.getVolume()F`, called by `BlockItem.place`, `Entity.playStepSound`, `LivingEntity.playBlockFallSound`
- `net/minecraft/world/level/block/StandingSignBlock.<init>(Lnet/minecraft/world/level/block/state/properties/WoodType;Lnet/minecraft/world/level/block/state/BlockBehaviour$Properties;)V`, called by `Blocks.SNOW`
- `net/minecraft/world/level/block/state/BlockBehaviour.onExplosionHit(Lnet/minecraft/world/level/block/state/BlockState;Lnet/minecraft/server/level/ServerLevel;Lnet/minecraft/core/BlockPos;Lnet/minecraft/world/level/Explosion;Ljava/util/function/BiConsumer;)V`, called by `AbstractCandleBlock.onExplosionHit`, `BellBlock.onExplosionHit`, `ButtonBlock.onExplosionHit`, `DoorBlock.onExplosionHit`, `FenceGateBlock.onExplosionHit`, `LeverBlock.onExplosionHit`, `TrapDoorBlock.onExplosionHit`
- `net/minecraft/world/level/block/state/BlockBehaviour.spawnAfterBreak(Lnet/minecraft/world/level/block/state/BlockState;Lnet/minecraft/server/level/ServerLevel;Lnet/minecraft/core/BlockPos;Lnet/minecraft/world/item/ItemStack;Z)V`, called by `InfestedBlock.spawnAfterBreak`, `SculkCatalystBlock.spawnAfterBreak`, `SculkSensorBlock.spawnAfterBreak`, `SculkShriekerBlock.spawnAfterBreak`
- `net/minecraft/world/level/block/state/BlockBehaviour$BlockStateBase.getSoundType()Lnet/minecraft/world/level/block/SoundType;`, called by `BlockItem.place`, `Entity.playStepSound`, `LivingEntity.playBlockFallSound`
- `net/minecraft/world/level/block/state/BlockBehaviour$Properties.of()Lnet/minecraft/world/level/block/state/BlockBehaviour$Properties;`, called by `Blocks.SNOW`
- `net/minecraft/world/level/block/state/BlockBehaviour$Properties.offsetType(Lnet/minecraft/world/level/block/state/BlockBehaviour$OffsetType;)Lnet/minecraft/world/level/block/state/BlockBehaviour$Properties;`, called by `Blocks.SNOW`
- `net/minecraft/world/level/block/state/BlockBehaviour$Properties.ofLegacyCopy(Lnet/minecraft/world/level/block/state/BlockBehaviour;)Lnet/minecraft/world/level/block/state/BlockBehaviour$Properties;`, called by `Blocks.SNOW`
- `net/minecraft/world/level/block/state/BlockBehaviour$Properties.sound(Lnet/minecraft/world/level/block/SoundType;)Lnet/minecraft/world/level/block/state/BlockBehaviour$Properties;`, called by `Blocks.SNOW`
- `net/minecraft/world/level/block/TintedParticleLeavesBlock.<init>(FLnet/minecraft/world/level/block/state/BlockBehaviour$Properties;)V`, called by `Blocks.SNOW`
- `net/minecraft/world/level/block/TrapDoorBlock.<init>(Lnet/minecraft/world/level/block/state/properties/BlockSetType;Lnet/minecraft/world/level/block/state/BlockBehaviour$Properties;)V`, called by `Blocks.SNOW`
- `net/minecraft/world/level/block/UntintedParticleLeavesBlock.<init>(FLnet/minecraft/core/particles/ParticleOptions;Lnet/minecraft/world/level/block/sounds/AmbientLeavesBlockSoundPlayer;Lnet/minecraft/world/level/block/state/BlockBehaviour$Properties;)V`, called by `Blocks.SNOW`
- `net/minecraft/world/level/block/WallHangingSignBlock.<init>(Lnet/minecraft/world/level/block/state/properties/WoodType;Lnet/minecraft/world/level/block/state/BlockBehaviour$Properties;)V`, called by `Blocks.SNOW`
- `net/minecraft/world/level/block/WallSignBlock.<init>(Lnet/minecraft/world/level/block/state/properties/WoodType;Lnet/minecraft/world/level/block/state/BlockBehaviour$Properties;)V`, called by `Blocks.SNOW`
- `net/minecraft/world/level/BlockGetter.forEachBlockIntersectedBetween(Lnet/minecraft/world/phys/Vec3;Lnet/minecraft/world/phys/Vec3;Lnet/minecraft/world/phys/AABB;Lnet/minecraft/world/level/BlockGetter$BlockStepVisitor;)Z`, called by `Entity.checkInsideBlocks(Lnet/minecraft/world/phys/Vec3;Lnet/minecraft/world/phys/Vec3;Lnet/minecraft/world/entity/InsideBlockEffectApplier$StepBasedCollector;Lit/unimi/dsi/fastutil/longs/LongSet;I)I`
- `net/minecraft/world/level/border/WorldBorder.isInsideCloseToBorder(Lnet/minecraft/world/entity/Entity;Lnet/minecraft/world/phys/AABB;)Z`, called by `Entity.collide`, `Entity.move`
- `net/minecraft/world/level/chunk/ChunkGenerator.getBaseColumn(IILnet/minecraft/world/level/LevelHeightAccessor;Lnet/minecraft/world/level/levelgen/RandomState;)Lnet/minecraft/world/level/NoiseColumn;`, called by `NetherFossilStructure.findGenerationPoint`
- `net/minecraft/world/level/chunk/LevelChunk.getBlockState(Lnet/minecraft/core/BlockPos;)Lnet/minecraft/world/level/block/state/BlockState;`, called by `TheEndGatewayBlockEntity.findOrCreateValidTeleportPos`, `TheEndGatewayBlockEntity.findValidSpawnInChunk`, `TheEndGatewayBlockEntity.getPortalPosition`
- `net/minecraft/world/level/Level.explode(Lnet/minecraft/world/entity/Entity;DDDFLnet/minecraft/world/level/Level$ExplosionInteraction;)V`, called by `Creeper.explodeCreeper`, `DragonRespawnStage$3.tick`
- `net/minecraft/world/level/Level.explode(Lnet/minecraft/world/entity/Entity;Lnet/minecraft/world/damagesource/DamageSource;Lnet/minecraft/world/level/ExplosionDamageCalculator;DDDFZLnet/minecraft/world/level/Level$ExplosionInteraction;)V`, called by `EndCrystal.hurtServer`
- `net/minecraft/world/level/Level.getEntities(Lnet/minecraft/world/entity/Entity;Lnet/minecraft/world/phys/AABB;Ljava/util/function/Predicate;)Ljava/util/List;`, called by `BoatItem.use`, `EnderDragon.aiStep`, `HopperBlockEntity.suckInItems`, `LightningBolt.tick`
- `net/minecraft/world/level/Level.isDebug()Z`, called by `ServerChunkCache.tickChunks()V`
- `net/minecraft/world/level/levelgen/heightproviders/HeightProvider.sample(Lnet/minecraft/util/RandomSource;Lnet/minecraft/world/level/levelgen/WorldGenerationContext;)I`, called by `NetherFossilStructure.findGenerationPoint`
- `net/minecraft/world/level/levelgen/structure/BoundingBox.<init>(IIIIII)V`, called by `MineshaftPieces$MineShaftCorridor.findCorridorSize`, `MineshaftPieces$MineShaftCrossing.findCrossing`, `MineshaftPieces$MineShaftStairs.findStairs`, `StructurePiece.makeBoundingBox`
- `net/minecraft/world/level/levelgen/structure/pieces/StructurePiecesBuilder.<init>()V`, called by `Structure$GenerationStub.getPiecesBuilder`
- `net/minecraft/world/level/levelgen/structure/Structure.generate(Lnet/minecraft/core/Holder;Lnet/minecraft/resources/ResourceKey;Lnet/minecraft/core/RegistryAccess;Lnet/minecraft/world/level/chunk/ChunkGenerator;Lnet/minecraft/world/level/biome/BiomeSource;Lnet/minecraft/world/level/biome/Climate$Sampler;Lnet/minecraft/world/level/levelgen/RandomState;Lnet/minecraft/world/level/levelgen/structure/templatesystem/StructureTemplateManager;JLnet/minecraft/world/level/ChunkPos;ILnet/minecraft/world/level/LevelHeightAccessor;Ljava/util/function/Predicate;)Lnet/minecraft/world/level/levelgen/structure/StructureStart;`, called by `ChunkGenerator.lambda$createStructures$0`
- `net/minecraft/world/level/levelgen/structure/Structure$GenerationContext.biomeResolver()Lnet/minecraft/world/level/biome/BiomeResolver;`, called by `OceanMonumentStructure.findGenerationPoint`
- `net/minecraft/world/level/levelgen/structure/structures/NetherFortressPieces$StartPiece.<init>(Lnet/minecraft/util/RandomSource;II)V`, called by `NetherFortressStructure.generatePieces`
- `net/minecraft/world/level/levelgen/structure/structures/OceanMonumentPieces$MonumentBuilding.<init>(Lnet/minecraft/util/RandomSource;IILnet/minecraft/core/Direction;)V`, called by `OceanMonumentStructure.findGenerationPoint`
- `net/minecraft/world/level/levelgen/structure/StructureStart.isValid()Z`, called by `ChunkGenerator.findNearestMapStructure`, `ChunkGenerator.getNearestGeneratedStructure(Ljava/util/Set;Lnet/minecraft/world/level/LevelReader;Lnet/minecraft/world/level/StructureManager;IIIZJLnet/minecraft/world/level/levelgen/structure/placement/RandomSpreadStructurePlacement;)Lcom/mojang/datafixers/util/Pair;`, `ChunkGenerator.lambda$createStructures$0`
- `net/minecraft/world/level/levelgen/structure/TemplateStructurePiece.postProcess(Lnet/minecraft/world/level/WorldGenLevel;Lnet/minecraft/world/level/StructureManager;Lnet/minecraft/world/level/chunk/ChunkGenerator;Lnet/minecraft/util/RandomSource;Lnet/minecraft/world/level/levelgen/structure/BoundingBox;Lnet/minecraft/world/level/ChunkPos;Lnet/minecraft/core/BlockPos;)V`, called by `IglooPieces$IglooPiece.postProcess`, `OceanRuinPieces$OceanRuinPiece.postProcess`, `RuinedPortalPiece.postProcess`
- `net/minecraft/world/level/levelgen/structure/templatesystem/StructurePlaceSettings.<init>()V`, called by `IglooPieces$IglooPiece.postProcess`, `OceanRuinPieces$OceanRuinPiece.makeSettings`
- `net/minecraft/world/level/levelgen/WorldGenerationContext.<init>(Lnet/minecraft/world/level/chunk/ChunkGenerator;Lnet/minecraft/world/level/LevelHeightAccessor;)V`, called by `NetherFossilStructure.findGenerationPoint`
- `net/minecraft/world/level/LevelReader.getBiome(Lnet/minecraft/core/BlockPos;)Lnet/minecraft/core/Holder;`, called by `Drowned.finalizeSpawn`, `MapItem.renderBiomePreviewMap`
- `net/minecraft/world/level/LocalMobCapCalculator.<init>(Lnet/minecraft/server/level/ChunkMap;)V`, called by `ServerChunkCache.tickChunks()V`
- `net/minecraft/world/level/material/FlowingFluid.getSource(Z)Lnet/minecraft/world/level/material/FluidState;`, called by `BubbleColumnBlock.getFluidState`
- `net/minecraft/world/level/material/Fluid.isSame(Lnet/minecraft/world/level/material/Fluid;)Z`, called by `FlowingFluid.getHeight`, `FlowingFluid.getSpread`
- `net/minecraft/world/level/material/FluidState.canBeReplacedWith(Lnet/minecraft/world/level/BlockGetter;Lnet/minecraft/core/BlockPos;Lnet/minecraft/world/level/material/Fluid;Lnet/minecraft/core/Direction;)Z`, called by `FlowingFluid.getSpread`
- `net/minecraft/world/level/NoiseColumn.getBlock(I)Lnet/minecraft/world/level/block/state/BlockState;`, called by `NetherFossilStructure.findGenerationPoint`
- `net/minecraft/world/level/storage/LevelData$RespawnData.of(Lnet/minecraft/resources/ResourceKey;Lnet/minecraft/core/BlockPos;FF)Lnet/minecraft/world/level/storage/LevelData$RespawnData;`, called by `ServerPlayer.startSleepInBed`
- `net/minecraft/world/level/storage/loot/LootParams$Builder.<init>(Lnet/minecraft/server/level/ServerLevel;)V`, called by `ItemCommands.applyModifier`
- `net/minecraft/world/level/storage/TagValueInput.create(Lnet/minecraft/util/ProblemReporter;Lnet/minecraft/core/HolderLookup$Provider;Lnet/minecraft/nbt/CompoundTag;)Lnet/minecraft/world/level/storage/ValueInput;`, called by `FallingBlockEntity.tick`
- `net/minecraft/world/level/storage/TagValueOutput.createWithContext(Lnet/minecraft/util/ProblemReporter;Lnet/minecraft/core/HolderLookup$Provider;)Lnet/minecraft/world/level/storage/TagValueOutput;`, called by `FallingBlockEntity.tick`
- `net/minecraft/world/phys/AABB.ofSize(Lnet/minecraft/world/phys/Vec3;DDD)Lnet/minecraft/world/phys/AABB;`, called by `Entity.isInWall`, `Painting.calculateBoundingBox`
- `net/minecraft/world/phys/shapes/Shapes.joinIsNotEmpty(Lnet/minecraft/world/phys/shapes/VoxelShape;Lnet/minecraft/world/phys/shapes/VoxelShape;Lnet/minecraft/world/phys/shapes/BooleanOp;)Z`, called by `Entity.isInWall`, `PointedDripstoneBlock.blocksStalagmiteScan`, `PointedDripstoneBlock.canDripThrough`, `PointedDripstoneBlock.findFillableCauldronBelowStalactiteTip`, `PointedDripstoneBlock.findStalactiteTipAboveCauldron`, `PointedDripstoneBlock.maybeTransferFluid`, `WallBlock.shouldRaisePost`
- `net/minecraft/world/phys/shapes/VoxelShape.bounds()Lnet/minecraft/world/phys/AABB;`, called by `ButtonBlock.checkPressed`, `PistonMovingBlockEntity.moveCollidedEntities`
- `net/minecraft/world/phys/shapes/VoxelShape.toAabbs()Ljava/util/List;`, called by `AbstractArrow.tick`, `Blocks.SNOW`, `Entity.checkInsideBlocks(Lnet/minecraft/world/phys/Vec3;Lnet/minecraft/world/phys/Vec3;Lnet/minecraft/world/entity/InsideBlockEffectApplier$StepBasedCollector;Lit/unimi/dsi/fastutil/longs/LongSet;I)I`, `PistonMovingBlockEntity.moveCollidedEntities`
