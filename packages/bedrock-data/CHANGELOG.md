# @jsprismarine/bedrock-data

## 0.30.4

### Patch Changes

- [#4460](https://github.com/JSPrismarine/JSPrismarine/pull/4460) [`b7887c8`](https://github.com/JSPrismarine/JSPrismarine/commit/b7887c8d956390c7ef095a639e7771b6ba1add6b) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4475](https://github.com/JSPrismarine/JSPrismarine/pull/4475) [`4c1a46f`](https://github.com/JSPrismarine/JSPrismarine/commit/4c1a46f172b1f8123394fa91b5250f1e0abf4271) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4481](https://github.com/JSPrismarine/JSPrismarine/pull/4481) [`c788037`](https://github.com/JSPrismarine/JSPrismarine/commit/c788037fa3ced644eae4db4c60bc4307115839ac) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

## 0.30.3

### Patch Changes

- [#4439](https://github.com/JSPrismarine/JSPrismarine/pull/4439) [`fcb3f9b`](https://github.com/JSPrismarine/JSPrismarine/commit/fcb3f9b83807c234db896ae21eb8e1f28c64c5c6) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4444](https://github.com/JSPrismarine/JSPrismarine/pull/4444) [`3551fdb`](https://github.com/JSPrismarine/JSPrismarine/commit/3551fdb1c4ca2723fc2579c9e6e6dbb2335c603f) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

## 0.30.2

### Patch Changes

- [#4430](https://github.com/JSPrismarine/JSPrismarine/pull/4430) [`8750f75`](https://github.com/JSPrismarine/JSPrismarine/commit/8750f75cd9a1849f74173f24b475c9f8484659e7) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

## 0.30.1

No changes in this release.

## 0.30.0

### Patch Changes

- [#4404](https://github.com/JSPrismarine/JSPrismarine/pull/4404) [`d4f90c8`](https://github.com/JSPrismarine/JSPrismarine/commit/d4f90c8105d4c047ff4f8f288635e1543a11e0c1) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

## 0.29.2

### Patch Changes

- [#4361](https://github.com/JSPrismarine/JSPrismarine/pull/4361) [`2a3bd3b`](https://github.com/JSPrismarine/JSPrismarine/commit/2a3bd3b8d42d7fcb35e827dffd89a0e9d73b46fa) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4378](https://github.com/JSPrismarine/JSPrismarine/pull/4378) [`a272d3e`](https://github.com/JSPrismarine/JSPrismarine/commit/a272d3ed6a5cbd14efb007f2623f26d9dcf08751) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

## 0.29.1

No changes in this release.

## 0.29.0

### Patch Changes

- [#4323](https://github.com/JSPrismarine/JSPrismarine/pull/4323) [`8f769bd`](https://github.com/JSPrismarine/JSPrismarine/commit/8f769bdefde93a5338b44553152b8f2138324bbe) Thanks [@filiphsps](https://github.com/filiphsps)! - Bedrock's `/aimassist` sets and clears a player's camera aim assist, with the checks, their order and the messages of the pinned Bedrock Dedicated Servers. The server now applies a client's `ClientCameraAimAssistPacket` in the input step, so `ClientCameraAimAssistHandler.handle` takes an `InputContext`: its `Allow aim assist` flag decides whether `/aimassist set` reaches the player, and a report with the clear action is answered with the player's settings or a clear. `/aimassist` and a script's `PlayerAimAssist` share one state for each player, so `/aimassist clear` removes what a script set and `settings` reads what the command applied. `PlayerAimAssist.set` now defaults `distance` to 8.5. `ServerCommandHost` gains `aimAssistPreset` and `setAimAssist`, and `ScriptEntitySystems` gains `aimAssistSettings`. A new `aim-assist` exchange and console probes check the command and the reports at every pinned protocol.

- [`294d7ce`](https://github.com/JSPrismarine/JSPrismarine/commit/294d7ce3941fc111840c81affde85adc719f2326) Thanks [@filiphsps](https://github.com/filiphsps)! - The default capture is now BDS 1.26.70.3, protocol 2259. The unversioned exports, the `jsp/block_definitions` and `jsp/required_item_list` re-exports and the Script API tables in `scriptCatalog` carry 2259's data, and `bedrock-samples` moves to the v1.26.70.3 release tag. `v2193` and `v2225` keep publishing those protocols' own tables for older clients, and Java 26.4 now pairs with the default protocol, so its entry in `sources.json` no longer names one. `@jsprismarine/bedrock-data/sources` exports `defaultMinecraftVersion`, the game version of the default protocol's server, such as `1.26.70`.

- [`d2bbcc1`](https://github.com/JSPrismarine/JSPrismarine/commit/d2bbcc1b3d38c2e87415f8b79573a8cb11418227) Thanks [@filiphsps](https://github.com/filiphsps)! - Regenerate the unversioned tables when `sources.json` changes, so moving the default protocol rebuilds them in an existing checkout.

- [#4226](https://github.com/JSPrismarine/JSPrismarine/pull/4226) [`8981544`](https://github.com/JSPrismarine/JSPrismarine/commit/8981544a1c934d26a50971998ad827fb04620e1b) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4244](https://github.com/JSPrismarine/JSPrismarine/pull/4244) [`5c91d85`](https://github.com/JSPrismarine/JSPrismarine/commit/5c91d854e3f5f02af6838a04383ee93c03282983) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4336](https://github.com/JSPrismarine/JSPrismarine/pull/4336) [`07f9976`](https://github.com/JSPrismarine/JSPrismarine/commit/07f9976724ec64452e2a779db65863514000944a) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [`4d6a792`](https://github.com/JSPrismarine/JSPrismarine/commit/4d6a792407190bc606aa939516b9bec88bcfd40f) Thanks [@filiphsps](https://github.com/filiphsps)! - A Java 26.4 client hears blocks placed, broken, stepped on and fallen on again. 26.4 moved block sounds into the `block_sound_set` registry, so `java_sounds.soundTypes` was empty for it; the Java dump now fills it from the generated `block_sound_set` files, keyed by set id. `JavaBlockSoundType`'s events are optional, since a 26.4 set leaves out an event that plays nothing.

- [`bc9e64d`](https://github.com/JSPrismarine/JSPrismarine/commit/bc9e64dc65ce183da96a7d9b46a17748a36877c1) Thanks [@filiphsps](https://github.com/filiphsps)! - The vanilla 26.4 `upscale` density function samples with 26.4's arithmetic, `(1 - a) * s0 + a * s1` per axis, in its per-block value and its cell fill, where it used 26.3's lerp and came out one unit in the last place off at some blocks. 26.3's `interpolated` keeps the lerp. The native library does not have the new arithmetic yet, so a 26.4 tree that reaches the node runs in TypeScript. `@jsprismarine/bedrock-data/sources` exports `javaReleaseUnderTest` and `JAVA_RELEASE_ENV`, the Java release a test run plays. A piston placed at a look exactly between two directions faces the way Java's `Direction.orderedByNearest` picks on 26.4.

- [#4194](https://github.com/JSPrismarine/JSPrismarine/pull/4194) [`6b54271`](https://github.com/JSPrismarine/JSPrismarine/commit/6b54271357d6ee006ad0a40cc60504475d39ce10) Thanks [@filiphsps](https://github.com/filiphsps)! - The Java preview is now 26.4-rc-1, in place of 26.4-pre-1. A server whose `content-java-version` names 26.4-pre-1 now stops at startup and needs 26.4-rc-1.

- [`7861081`](https://github.com/JSPrismarine/JSPrismarine/commit/78610819ce27d9298aba41521ee55c6db13df1ed) Thanks [@filiphsps](https://github.com/filiphsps)! - Java 26.4 is now the default release, in place of 26.3, which stays pinned. A server with no `content-java-version` runs 26.4, and no Java preview is pinned. A server speaks Java 26.4 and 26.3 clients, newest first. `GENERATION_DATA_VERSION` is 5136 and `OLD_GENERATION_BELOW_DATA_VERSION` 5122, 26.4's, so chunks a 26.3 world saved blend into new terrain. The item component catalog registers 26.4's `minecraft:dispense_behavior`. A server loads the vanilla Bedrock behavior pack of the protocol its Java release pairs with, so one whose `content-java-version` is 26.3 runs 1.26.60's pack, protocol 2225, rather than the default's.

- [#4307](https://github.com/JSPrismarine/JSPrismarine/pull/4307) [`2ca14e7`](https://github.com/JSPrismarine/JSPrismarine/commit/2ca14e7948b0463dd306101a242d89cfc15e3961) Thanks [@filiphsps](https://github.com/filiphsps)! - Java's goal capture now decides which goals a vanilla mob runs, as ADR 0034 records, where before it decided only their numbers. The server adds each goal a mob's Java class registers that its Bedrock file runs nothing for, at Java's priority and with Java's arguments: zombies, husks and zombie villagers walk through villages at night, a vindicator in a patrol holds its ground, and a drowned walks to the beach at night through the new `jsprismarine:behavior.drowned_go_to_beach` goal. The camel and the camel husk lose the idling, tempting, breeding and sitting goals Java's empty `Camel.registerGoals` never runs, so their brain alone idles, tempts and breeds them. `@jsprismarine/entity-goals` adds `missingJavaGoals`, translations for `move_through_village` and `hold_ground`, and the `./goals/drownedBeach` export. `java_entity_goals` in `@jsprismarine/bedrock-data` now lists every Java mob type, with an empty list for one whose class registers no goals.

- [#4194](https://github.com/JSPrismarine/JSPrismarine/pull/4194) [`e3e6012`](https://github.com/JSPrismarine/JSPrismarine/commit/e3e6012cfd80fe6e782946fab9267c77a98d6d44) Thanks [@filiphsps](https://github.com/filiphsps)! - `javaBedrockPair` and `javaBedrockPairs` pair the default Java release with the `bedrockProtocol` its `sources.json` entry names, when it names one, in place of `bds.defaultProtocolVersion`. A Java release promoted before the Bedrock default reaches its game drop keeps the Bedrock protocol it was paired with as the preview.

- [#4151](https://github.com/JSPrismarine/JSPrismarine/pull/4151) [`ebab0a1`](https://github.com/JSPrismarine/JSPrismarine/commit/ebab0a1e995791645faebd62293bc5cb1c339727) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `java_entity_tracking`: each Java entity type's `clientTrackingRange`, the period of its `updateInterval` (or null when it has none) and whether it tracks its velocity, dumped from the pinned server jar.

- [#4218](https://github.com/JSPrismarine/JSPrismarine/pull/4218) [`b97f9b6`](https://github.com/JSPrismarine/JSPrismarine/commit/b97f9b69ee7571cc2fae30e6a083bb19f4270682) Thanks [@filiphsps](https://github.com/filiphsps)! - A Java Edition client on the preview release is sent the command tree, written in 26.4's argument types and suggestion providers, so it completes commands as it types them. `javaCommandArgumentAt` in `@jsprismarine/protocol/java/packet/commandNodes` turns a 26.3 parser into the release's, a node's `suggestions` is now an object with the provider's `type`, and `writesJavaCommandTree` is removed since every release's tree is written. The protocol package defines 26.4's `Commands (configuration)` and `Add Entity Velocity`, and each release's tables carry its command suggestion types and context key sets. A preview connection's recipe book, advancement icons and statistics use the preview's ids, and a server running the preview checks scoreboard criteria against the preview's registries and prints chat in its English.

- [#4218](https://github.com/JSPrismarine/JSPrismarine/pull/4218) [`8c3b8eb`](https://github.com/JSPrismarine/JSPrismarine/commit/8c3b8ebd0c4a4d9d42b7883139979c8d2e57052c) Thanks [@filiphsps](https://github.com/filiphsps)! - `@jsprismarine/bedrock-data/sources` exports `JAVA_PREVIEW_KEY_SUFFIX`, the `@preview` that marks the Java preview's own rows in a record keyed by family, such as the parity suite's behavior gaps. `java:track` keeps those rows as the new preview's when it re-pins the preview, and moves them into the default release's rows when it promotes the preview.

- [#4194](https://github.com/JSPrismarine/JSPrismarine/pull/4194) [`eac2cb6`](https://github.com/JSPrismarine/JSPrismarine/commit/eac2cb6416fc9cef76e5bef2b6216511981f9e05) Thanks [@filiphsps](https://github.com/filiphsps)! - A Java Edition client on the pinned preview release can join a server whose `content-java-version` names the preview. The protocol package exports the preview as `JAVA_PREVIEW_RELEASE`, gives every `JavaProtocol` its release's block states, configuration and registries as `tables`, and encodes each packet with the tables of the connection's release. It defines the 26.4 login, whose X25519 key exchange `deriveJavaSessionKeys` in `@jsprismarine/protocol/java/javaIdentity` derives, and gates the layouts 26.4 changed. A server running the preview speaks the preview alone and shows each connection the world in its own release's ids, and `JavaClient` joins it when given the preview as its `protocol`.

- [`a98d139`](https://github.com/JSPrismarine/JSPrismarine/commit/a98d1393c4878e7c6cb9d515314242bc60dd5c99) Thanks [@filiphsps](https://github.com/filiphsps)! - `@jsprismarine/mapping` exports `blockPropertiesOfRelease`, which reads the per-state block property table of a pinned Java release, map color included, and throws `MappingErrors.NoBlockPropertyTable` for a release with no table. The unqualified exports still read the release paired with the Bedrock default, which `@jsprismarine/bedrock-data/sources` now names as `javaReleaseOfDefaultProtocol()`.

- [`6f0c5ad`](https://github.com/JSPrismarine/JSPrismarine/commit/6f0c5ade9043c95aa6c333e54516d23cba76b879) Thanks [@filiphsps](https://github.com/filiphsps)! - `@jsprismarine/bedrock-data/v2259` carries the join data captured from Bedrock Dedicated Server 1.26.70.3 and now exports `jigsaw_structure_data`, so a 2259 session is sent 2259's own jigsaw rules rather than the default version's. Against the 1.26.70.24 preview capture, the release drops `requires_correct_tool_for_drops` from four calcite blocks' definitions; the item list, biome definitions and actor list are unchanged.

- [`487fd27`](https://github.com/JSPrismarine/JSPrismarine/commit/487fd27d285a482734aec271e1de4946fa9102b2) Thanks [@filiphsps](https://github.com/filiphsps)! - The protocol 2259 exchange captures are retaken from Bedrock Dedicated Server 1.26.70.3.

- [`15486ac`](https://github.com/JSPrismarine/JSPrismarine/commit/15486ac263fea9462588520cedaca699b528237c) Thanks [@filiphsps](https://github.com/filiphsps)! - `src/jsp/v2259/` holds the Script API tables and the console command answers captured from Bedrock Dedicated Server 1.26.70.3, the two passes the default version has that 2259 lacked. Nothing reads them until 2259 becomes the default capture.

- [`88a30d9`](https://github.com/JSPrismarine/JSPrismarine/commit/88a30d9c5f7e4e73b685ca16ae6982faf328495e) Thanks [@filiphsps](https://github.com/filiphsps)! - Protocol 2259 is Minecraft 1.26.70, a release rather than a preview. Its pin moves to Bedrock Dedicated Server 1.26.70.3, `ProtocolVersions.v2259` drops `preview`, and `wire/versions/v2259` no longer exports `preview`. `newestRelease` is now 2259, so the server advertises 1.26.70 and accepts it alone under the default `protocol-window` of 1, and `@jsprismarine/client` announces 2259 unless told otherwise. The world's tables still come from the default capture, 2225: `@jsprismarine/bedrock-data/sources` exports `defaultProtocolVersion`, and the server's canonical item table follows it rather than the newest release. A 1.26.70 session is sent its own block states: `@jsprismarine/minecraft` exports the 2259 block catalog at `generated/v2259/block-schemas`, and a state 1.26.70 added, such as a repeater's `locked` or the scaffolding's `bottom`, takes its default. A `Bot` takes a `protocolVersion` to speak. A Java preview now pairs with the newest pinned Bedrock protocol, so the 26.4 preview keeps its 2259 pair.

## 0.28.0

### Patch Changes

- [#3983](https://github.com/JSPrismarine/JSPrismarine/pull/3983) [`3ed14b2`](https://github.com/JSPrismarine/JSPrismarine/commit/3ed14b290c296fd1616df14f0f1a34cc613a13c7) Thanks [@filiphsps](https://github.com/filiphsps)! - Java Edition players hear the world. A mob's hurt, death and ambient calls, a block placed or broken, and every sound the server plays by name reach a Java client as `Sound Effect`, in the category Java plays them in. The server names each sound by Java's own data: an entity's event by its type where Java's sound registry has it, else the sound its class returns, so a mooshroom moos as a cow; a block's by its Java sound type, at the volume and pitch Java plays it; and a Bedrock sound definition, such as `random.chestopen`, by the Java event that plays it.
  
  Bedrock players hear a mob's ambient call again. The sound an entity file's `play_sound`, `spawn_sound`, `angry_sound` or interaction `play_sounds` names, such as `ambient`, `mad` or `milk`, is a level sound event, and now plays as the entity's own, which a Bedrock client voices by the entity's type, instead of as a sound definition of that name, which no client has. A Bedrock client is no longer sent a hurt level sound event beside each blow, which no pinned Bedrock Dedicated Server sends: the client plays an actor's hurt sound with the hurt animation.
  
  `@jsprismarine/bedrock-data` exports `java_sounds`, the block sound types and living entities' sounds dumped from the pinned Java server jar. `@jsprismarine/mapping/soundMapping` exports `bedrockSoundToJava`. `@jsprismarine/minecraft` exports `levelSoundEventOf`, which looks a level sound event up by its name. `@jsprismarine/protocol` defines Java's `Sound` and `SoundEntity` packets and `JAVA_SOUND_SOURCES`. The server's `SessionPresenter` gains `playSound`.

- [#3999](https://github.com/JSPrismarine/JSPrismarine/pull/3999) [`b195a6a`](https://github.com/JSPrismarine/JSPrismarine/commit/b195a6ad225881ee1f231276eeaea8c70ee82121) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency glob to v14.0.7

- [#4006](https://github.com/JSPrismarine/JSPrismarine/pull/4006) [`07bd99a`](https://github.com/JSPrismarine/JSPrismarine/commit/07bd99a858b4eeb5dfa12716ed86713f43c85122) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency glob to v15

- [#4069](https://github.com/JSPrismarine/JSPrismarine/pull/4069) [`bc4383c`](https://github.com/JSPrismarine/JSPrismarine/commit/bc4383c0c8ccf265fa6625f9a7c67182fdf600b2) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency vite to v8.4.1

- [#4098](https://github.com/JSPrismarine/JSPrismarine/pull/4098) [`34e12d5`](https://github.com/JSPrismarine/JSPrismarine/commit/34e12d5c2666427a3cf59c9cdf810859299ab220) Thanks [@filiphsps](https://github.com/filiphsps)! - `DEFAULT_JAVA_DATA_TARGET` is generated from the default Java release's `version.json`, so it follows `javaServer.defaultVersion` in `@jsprismarine/bedrock-data`'s `sources.json` when the default moves. `dump:java-target` writes it, and `java:regenerate` runs it for the default release.
  
  Breaking: `DATA_PACK_FORMAT` from `@jsprismarine/packs/mcmeta` and `DATA_PACK_RELEASE` from `@jsprismarine/packs/mcdocValidator` are removed. Read `format` and `release` from `DEFAULT_JAVA_DATA_TARGET`, or from the target you pass to `load` and `createMcdocValidator`.

- [`c2d7198`](https://github.com/JSPrismarine/JSPrismarine/commit/c2d719865cab06e5b9e416f4a93e89c2dd8140b8) Thanks [@filiphsps](https://github.com/filiphsps)! - `@jsprismarine/bedrock-data/sources` exports `javaPreviewRelease`, the Java snapshot, pre-release or release candidate `sources.json` pins as the preview, or `undefined` when it pins none.

- [#4047](https://github.com/JSPrismarine/JSPrismarine/pull/4047) [`5ba9bb7`](https://github.com/JSPrismarine/JSPrismarine/commit/5ba9bb7cce8dee252a79fb1cc1e6d8f9d3b6f627) Thanks [@filiphsps](https://github.com/filiphsps)! - `java_sounds` gains `toggles`: each Java door, trapdoor, fence gate, button and pressure plate's sound as it opens or is pressed (`on`) and as it closes or is released (`off`), read from the `BlockSetType` or `WoodType` the block holds in the pinned Java server jar. `JavaToggleSounds` types an entry.

## 0.27.0

### Patch Changes

- [#3886](https://github.com/JSPrismarine/JSPrismarine/pull/3886) [`3a7e94b`](https://github.com/JSPrismarine/JSPrismarine/commit/3a7e94b89acda05d76e99409711ea15afd122c0f) Thanks [@filiphsps](https://github.com/filiphsps)! - Five exchanges, such as opening a chest and dying, are checked at each Bedrock protocol against that protocol's own pinned Bedrock Dedicated Server. `dump:bedrock --pass exchanges --protocol <n>` drives the client through the exchange scenarios in `@jsprismarine/client/exchanges/scenarios` against that protocol's server and writes what it sent under `src/jsp/v<n>/exchanges/`, captured here for protocols 2193, 2225 and 2259. The captures changed the server in two places: a death screen sends `DeathInfo` before `Respawn`, and a client's first window opens as 2, as every pinned server does. The client decodes `DeathInfo`, `ClientPacketRegistry.decodesNamed` says whether a packet class reaches the client's listeners, and a loopback join can speak another protocol.

- [#3743](https://github.com/JSPrismarine/JSPrismarine/pull/3743) [`ddbf63c`](https://github.com/JSPrismarine/JSPrismarine/commit/ddbf63cd7d5c971e4ef224f11c72f5227acc5816) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#3758](https://github.com/JSPrismarine/JSPrismarine/pull/3758) [`f71822e`](https://github.com/JSPrismarine/JSPrismarine/commit/f71822e9a631edf44c55b8fbe70dfc9a728e78cc) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#3927](https://github.com/JSPrismarine/JSPrismarine/pull/3927) [`5b44ab9`](https://github.com/JSPrismarine/JSPrismarine/commit/5b44ab91f1a2770b04b571006ce00dfb2b0878ab) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `dump:java-blockstates`, which writes the vanilla blockstates of the blocks custom blocks borrow on Java from the pinned client jar.

- [#3897](https://github.com/JSPrismarine/JSPrismarine/pull/3897) [`6a5c881`](https://github.com/JSPrismarine/JSPrismarine/commit/6a5c881814137a5b2682cc5fcc098a2bf5970514) Thanks [@filiphsps](https://github.com/filiphsps)! - A change of world and the respawn exchange go through the session's presenter. `SessionPresenter` gains `showWorldChange`, which returns the loading screen the session waits on, `showRespawnPoint`, and `placesItselfOnRespawn`. `ShownDimension` carries the dimension's `bedrockId`. `PlayerSession.sendRespawn` is removed: call `session.presenter.showRespawnPoint` instead.
  
  A Bedrock dimension change now sends what each protocol's pinned Bedrock Dedicated Server sends in its `change-dimension` exchange: `ChangeDimension` and the server's `ChangeDimensionAck`, with no `StopSound` and no `PlayStatus(PlayerSpawn)`. The `change-dimension` captures at protocols 2193, 2225 and 2259 now record the `StopSound` and `PlayerAction` packets as well.

## 0.26.0

### Patch Changes

- [#3709](https://github.com/JSPrismarine/JSPrismarine/pull/3709) [`ec53015`](https://github.com/JSPrismarine/JSPrismarine/commit/ec53015a6a6466cc10c65f7ce3df31238b49ac7b) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#3692](https://github.com/JSPrismarine/JSPrismarine/pull/3692) [`42d89cb`](https://github.com/JSPrismarine/JSPrismarine/commit/42d89cb12a2d727d59651fb0b3799e39bc9871bd) Thanks [@filiphsps](https://github.com/filiphsps)! - The Java preview is now 26.4 Pre-Release 1 (`26.4-pre-1`), data pack format 128.1, in place of 26.4 Snapshot 10. `sources.json` pins its server jar, `fetch:sources --java 26.4-pre-1` downloads it, and the mapping and item type tables for the preview move to `26.4-pre-1`, still mapped onto Bedrock preview protocol 2259. A server whose `content-java-version` names `26.4-snapshot-10` now stops at startup and needs `26.4-pre-1`.
  
  The preview's Java goal capture lists no goals for the camel and camel husk, as Java's `Camel.registerGoals` registers none.

## 0.25.0

### Patch Changes

- [#3653](https://github.com/JSPrismarine/JSPrismarine/pull/3653) [`2aeca21`](https://github.com/JSPrismarine/JSPrismarine/commit/2aeca21e5f8099902f4db6ffc78c6c59a84402a2) Thanks [@filiphsps](https://github.com/filiphsps)! - Adds `/allowlist`, with Java's `/whitelist` as its alias: `add`, `remove`, `list`, `on`, `off` and `reload`, answering with the lines Bedrock Dedicated Server's console prints for each. `/allowlist on` is refused while `online-mode` is off, as on BDS. A player whose allow list entry has `ignoresPlayerLimit` set now joins a full server.
  
  `ServerCommandHost` has a new `allowList` member, so a host that implements it has to add one. The `minor` bump is that change.

- [#3663](https://github.com/JSPrismarine/JSPrismarine/pull/3663) [`8b4dfcd`](https://github.com/JSPrismarine/JSPrismarine/commit/8b4dfcdb2643f73e9c3b803928495b7b5b57ed2d) Thanks [@filiphsps](https://github.com/filiphsps)! - The wither fires a wither skull at its target every 40 ticks within 20 blocks, Java's `RangedAttackGoal(this, 1.0, 40, 20.0F)`, where it only flew at it. A wither skeleton given a bow shoots arrows with Java's bow goal and goes back to its sword attack without one, as Java's `AbstractSkeleton.reassessWeaponGoal` swaps them.
  
  The Java goal capture no longer credits a mob with the goals of an ancestor's `registerGoals` that its own `registerGoals` override never calls. Java's camel and camel husk register no goals, and the llama no longer lists `AbstractHorse`'s float, panic and tempt goals a second time.

## 0.24.0

### Patch Changes

- [#3492](https://github.com/JSPrismarine/JSPrismarine/pull/3492) [`0875ffb`](https://github.com/JSPrismarine/JSPrismarine/commit/0875ffb40a4dc2e04cd4596e3e6dfb6ce100ab66) Thanks [@filiphsps](https://github.com/filiphsps)! - Report the legacy block states BDS's Script API still lists, such as an oak log's `old_log_type` and a slab's `top_slot_bit`, in `BlockPermutation.getAllStates` and `getState`, and accept them in `BlockPermutation.resolve`. The captured `block-types` table records how each state follows another, and `ScriptWorld` gains an optional `legacyStates` the script host reads them from.

- [#3540](https://github.com/JSPrismarine/JSPrismarine/pull/3540) [`7607ea8`](https://github.com/JSPrismarine/JSPrismarine/commit/7607ea87fba31edd33f24bfd408dd2571fdd9a82) Thanks [@filiphsps](https://github.com/filiphsps)! - `Block.liquidCanFlowFromDirection` answers as on a Bedrock Dedicated Server instead of throwing. `@jsprismarine/bedrock-data` captures a new `block-liquid-flow` table, the sides each permutation of a slab, stairs, shelf, sculk sensor or heavy core stops water from, and exports it as `scriptBlockLiquidFlow`; every other block lets water in from every side.

## 0.23.2

No changes in this release.

## 0.23.1

### Patch Changes

- [#3478](https://github.com/JSPrismarine/JSPrismarine/pull/3478) [`37abdb0`](https://github.com/JSPrismarine/JSPrismarine/commit/37abdb09ee9b2bb654ae123dd527b85d87229102) Thanks [@filiphsps](https://github.com/filiphsps)! - Record each block type's default states in the captured `block-types` table, as the pinned Bedrock Dedicated Server's Script API reports them, legacy states such as `old_log_type` included.

## 0.23.0

### Minor Changes

- [#3259](https://github.com/JSPrismarine/JSPrismarine/pull/3259) [`d1c300d`](https://github.com/JSPrismarine/JSPrismarine/commit/d1c300d3c7e3eff62ca0b6fdf5e06bb5e5aa0617) Thanks [@filiphsps](https://github.com/filiphsps)! - Take the default Bedrock data from Bedrock Dedicated Server 1.26.60.6, the release the server advertises, instead of 1.26.51.1, and `bedrock-samples` from v1.26.60.5. The unversioned exports now carry protocol 2225's item table, actor list, jigsaw rules and creative menu. The new `v2193` module carries protocol 2193's, including its jigsaw rules, so a 1.26.51 client is still sent its own numbering, and `v2225` gains `jigsaw_structure_data`. `@jsprismarine/bedrock-data/sources` names the cache folders of the pinned server and samples, and `ensure:bedrock-pack` fetches the pinned server when the cache holds only an older one.

- [#3270](https://github.com/JSPrismarine/JSPrismarine/pull/3270) [`5d2fb0e`](https://github.com/JSPrismarine/JSPrismarine/commit/5d2fb0eb3730e59260a09e60c130e57e5fdb099c) Thanks [@filiphsps](https://github.com/filiphsps)! - Replace the `"./*"` pattern in each export map with an entry for each module another package or the docs import, as ADR 0010 asks. A deep import of any other module no longer resolves. Import it from the package root, or ask for the module to be exported.

### Patch Changes

- [#3218](https://github.com/JSPrismarine/JSPrismarine/pull/3218) [`ccdc766`](https://github.com/JSPrismarine/JSPrismarine/commit/ccdc7669a0e245c2b57c5f83e01bf8e4def34a6e) Thanks [@filiphsps](https://github.com/filiphsps)! - Each captured version now exports `camera_presets` and `aim_assist_presets`, the payloads of the `CameraPresetsPacket` and `CameraAimAssistPresetsPacket` a Bedrock Dedicated Server sends a joining client, and the unversioned module exports the default version's.

- [#3288](https://github.com/JSPrismarine/JSPrismarine/pull/3288) [`cb2be20`](https://github.com/JSPrismarine/JSPrismarine/commit/cb2be2031f03ec680801d6df82e1524b6ab532df) Thanks [@filiphsps](https://github.com/filiphsps)! - `sources.json` pins Java Edition 26.4 Snapshot 10 (`26.4-snapshot-10`) as the Java preview, paired with Bedrock preview 2259. `fetch:sources --java 26.4-snapshot-10` downloads and verifies its server jar.

- [#3288](https://github.com/JSPrismarine/JSPrismarine/pull/3288) [`c6ece8e`](https://github.com/JSPrismarine/JSPrismarine/commit/c6ece8ef0c06bf24c86754705e32ce95e57c6a83) Thanks [@filiphsps](https://github.com/filiphsps)! - `@jsprismarine/bedrock-data/sources` exports `javaBedrockPairs` and `javaBedrockPair`, which derive the (Java release, Bedrock protocol) pairs from `sources.json`: the default Java release with the default protocol, and a Java preview with the Bedrock preview, or with the default protocol when no Bedrock preview is pinned. Any other pinned Java release pairs with the protocol its entry declares in `bedrockProtocol`, and loading the manifest fails when such an entry lacks one or names a protocol `bds` does not pin.

- [#3288](https://github.com/JSPrismarine/JSPrismarine/pull/3288) [`e991068`](https://github.com/JSPrismarine/JSPrismarine/commit/e99106882737d2034c9814e8dee8fc808f8e94d9) Thanks [@filiphsps](https://github.com/filiphsps)! - `@jsprismarine/bedrock-data/sources` exports `javaServerCacheFolder`, the pinned Java Edition release that names its folders in the fetch cache.

- [#3288](https://github.com/JSPrismarine/JSPrismarine/pull/3288) [`2459f48`](https://github.com/JSPrismarine/JSPrismarine/commit/2459f48f90f73f09152b3f7e896e4ca765769fbd) Thanks [@filiphsps](https://github.com/filiphsps)! - The Java goldens moved under `src/jsp/java/<release>/`. `dump:java` and `dump:java-goals` write the release `--java` names, or the default when the flag is absent. The `java_entity_*` exports still read the default release.

- [#3288](https://github.com/JSPrismarine/JSPrismarine/pull/3288) [`66903e9`](https://github.com/JSPrismarine/JSPrismarine/commit/66903e9ab6feae1ce3e41397e6940c11123819f7) Thanks [@filiphsps](https://github.com/filiphsps)! - `datagen:java` writes `version.json` beside the vanilla datapack's `pack.mcmeta`, with the release id, JDK, data pack format and data version the jar declares, and `@jsprismarine/bedrock-data/sources` exports `readGeneratedJavaVersion` to read it.

- [#3288](https://github.com/JSPrismarine/JSPrismarine/pull/3288) [`d45e581`](https://github.com/JSPrismarine/JSPrismarine/commit/d45e581b911465da55228316f59bdb1c476a8840) Thanks [@filiphsps](https://github.com/filiphsps)! - `sources.json` pins the Java Edition server jar per release under `javaServer.versions`, with `defaultVersion` naming the release the server runs and at most one entry marked `preview`. `javaServerCacheFolder` is the default release.

- [#3218](https://github.com/JSPrismarine/JSPrismarine/pull/3218) [`afb6ef5`](https://github.com/JSPrismarine/JSPrismarine/commit/afb6ef5bbfc805a7ef2831117094c168d2a585c5) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `@jsprismarine/bedrock-data/script-catalog`, the pinned Bedrock Dedicated Server's Script API answers about its registries: each block type's components and placed-block facts, the block states and their values, each item type's tags, weight, stack size and components, the enchantments with the items they go on and the ones they refuse, the status effect types, and the potion effects, deliveries and the items each makes. The dump pack captures the new tables.

- [`e21105e`](https://github.com/JSPrismarine/JSPrismarine/commit/e21105e6f2cd090786d2bf3b31fc0bd95ace9d64) Thanks [@filiphsps](https://github.com/filiphsps)! - Declare the dual license, `(MIT OR MPL-2.0)`, in every package's `license` field. JSPrismarine may be used under either license.

- [`3bb64da`](https://github.com/JSPrismarine/JSPrismarine/commit/3bb64dae3e3ea4e01bca0de55cdedfd678c9c3bf) Thanks [@filiphsps](https://github.com/filiphsps)! - Peaceful follows Java's rules for the mobs already in a world. Each row of `java_entity_attributes` carries `allowedInPeaceful`, Java's `EntityType.isAllowedInPeaceful` from the pinned server, and the entity runtime discards a mob whose type is not allowed on its next tick while the world is on peaceful, named or not, as `Mob.checkDespawn` does. Hostile mobs are gone once the difficulty changes to peaceful, and a monster loaded from a save goes on its first tick. No mob takes a player as its target on peaceful, as Java's `LivingEntity.canAttack` refuses, so a neutral mob a player hits does not turn on them.

- [#3288](https://github.com/JSPrismarine/JSPrismarine/pull/3288) [`6e758f9`](https://github.com/JSPrismarine/JSPrismarine/commit/6e758f9de80c357c12d992bf473f1bdac86fb274) Thanks [@filiphsps](https://github.com/filiphsps)! - Add the `content-java-version` setting, which picks the pinned Java release whose vanilla datapack the server loads. The pack stack reads that release's data pack format and data version from the generated `version.json` and loads the datapacks for it; a release that is not pinned or not generated stops startup with an error naming the pinned releases and the `datagen:java --java <release>` command. `JSP_VANILLA_DATAPACK` takes precedence: when it is set, the server loads that datapack whatever release `content-java-version` names, checks only that the named release is pinned, and skips the check that its data is generated. Each level records the release's data version in `level.dat` as `JSPrismarineJavaDataVersion` and refuses to open a world saved under a newer one. `@jsprismarine/bedrock-data/sources` exports `pinnedJavaReleases`.

## 0.22.0

### Minor Changes

- [#3111](https://github.com/JSPrismarine/JSPrismarine/pull/3111) [`defb0a9`](https://github.com/JSPrismarine/JSPrismarine/commit/defb0a9f9defe6ae0dbc7d9d952157d35acb2123) Thanks [@filiphsps](https://github.com/filiphsps)! - Build the item versions, item components, creative menu and actor list from the join packets a Bedrock Dedicated Server sent, captured under `src/jsp/v<protocol>/wire/`, instead of from CloudburstMC/Data. A creative entry's `block_states` and a group's `icon_block_states` now hold a compound with only the `network_id`, because the packet carries the hashed block runtime id and nothing else. The compound no longer has `name`, `states`, `version`, `block_id` or `name_hash`.

### Patch Changes

- [#3229](https://github.com/JSPrismarine/JSPrismarine/pull/3229) [`88e2ea5`](https://github.com/JSPrismarine/JSPrismarine/commit/88e2ea5674df47aa1503a8ba6bde1daf6ef6d7f5) Thanks [@filiphsps](https://github.com/filiphsps)! - `java_entity_goals` records `selfEntities` on a goal that calls `setAlertOthers`: the entity types whose class is the registering mob's class or extends it, which Java's `HurtByTargetGoal.alertOthers` searches.

- [#3229](https://github.com/JSPrismarine/JSPrismarine/pull/3229) [`2619388`](https://github.com/JSPrismarine/JSPrismarine/commit/26193886953b4e1c9313d74c0282187dabcc0268) Thanks [@filiphsps](https://github.com/filiphsps)! - Export `java_entity_goals`, the goals each Java mob registers and the arguments it passes them, read from the pinned 26.3 server jar's bytecode by the new `dump:java-goals` script. A class literal lists every entity type it covers, and an item predicate lists the item tags and items its code reads.

- [#3229](https://github.com/JSPrismarine/JSPrismarine/pull/3229) [`a1e9ab8`](https://github.com/JSPrismarine/JSPrismarine/commit/a1e9ab8d87e99f47d1514496feec1f820893cf6a) Thanks [@filiphsps](https://github.com/filiphsps)! - Record each Java mob's move control, the degrees a smooth swimmer turns a tick, and whether its path finder opens doors, passes open doors and walks over fences in `java_entity_navigation`. The table now also covers the iron, snow and copper golems.

- [#3111](https://github.com/JSPrismarine/JSPrismarine/pull/3111) [`724ce2e`](https://github.com/JSPrismarine/JSPrismarine/commit/724ce2e8dd9a3a8cd01888d7444a4182f51a272e) Thanks [@filiphsps](https://github.com/filiphsps)! - Serve the Minecraft Preview protocol 2259 (1.26.70.24). `@jsprismarine/bedrock-data/v2259` publishes the item table, block definitions and biome definitions captured from BDS 1.26.70.24, and the server negotiates 2259 with preview clients using them while still advertising 1.26.62.

- [`87d037b`](https://github.com/JSPrismarine/JSPrismarine/commit/87d037b97f4df2d2c8e64b91434db12e87fb91dc) Thanks [@filiphsps](https://github.com/filiphsps)! - Publish `entity_identifiers` from `@jsprismarine/bedrock-data/v2225` and `/v2259`, built from each version's own `AvailableActorIdentifiersPacket` capture. A protocol 2225 or 2259 session now receives its version's actor list, so a 2225 client can be told about `minecraft:ice_ball`.

- [#3229](https://github.com/JSPrismarine/JSPrismarine/pull/3229) [`5008a9d`](https://github.com/JSPrismarine/JSPrismarine/commit/5008a9ddf6357a0d46df2b62c1b3aeabee636623) Thanks [@filiphsps](https://github.com/filiphsps)! - `java_entity_navigation` now holds the villager. The dumper's probe level gives the villager's constructor an empty environment attribute system to read its schedule from, so the server pins Java's ground navigation for villagers: they turn toward a waypoint by Java's move control and open wooden doors by Java's path costs.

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

- [`2f242cd`](https://github.com/JSPrismarine/JSPrismarine/commit/2f242cdd46bca371c7658e208b20a7bc2b42b4cf) Thanks [@filiphsps](https://github.com/filiphsps)! - A checkout without the Bedrock vanilla behavior pack no longer runs silently without mobs. `pnpm dev` now downloads the pack when the cache lacks it, and the server logs a warning that names the consequence when the pack is missing. Before, a fresh clone or git worktree started with one entity type: nothing spawned, `/summon` answered "Unable to summon entity" for every type, and the End had no ender dragon.

- [#2890](https://github.com/JSPrismarine/JSPrismarine/pull/2890) [`2ed840e`](https://github.com/JSPrismarine/JSPrismarine/commit/2ed840e8fd0ec1651fbba1bdfb3e2ab728c8bfe1) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency glob to v13.0.7

- [#2893](https://github.com/JSPrismarine/JSPrismarine/pull/2893) [`2d468b0`](https://github.com/JSPrismarine/JSPrismarine/commit/2d468b068fa56b158a7fe43168368dbef0c49015) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency vite to v8.3.6

- [#2902](https://github.com/JSPrismarine/JSPrismarine/pull/2902) [`0a03bb6`](https://github.com/JSPrismarine/JSPrismarine/commit/0a03bb69b0c8b11d9432f8f306111b66d7ff3596) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency glob to v14

- [`cd2a60d`](https://github.com/JSPrismarine/JSPrismarine/commit/cd2a60d428ee7f983601dc0fdf2638bdec7e4fe5) Thanks [@filiphsps](https://github.com/filiphsps)! - Name the built files `index.js` and so on instead of `index.es.js`. Every `exports`, `main`, `module` and `bin` path in the packages points at the new names, so a consumer that imports through a package name needs no change; one that reaches into `dist/` by file name has to drop the `.es`.

- [`7418be1`](https://github.com/JSPrismarine/JSPrismarine/commit/7418be10dd694d6bb5f284896ea80cab1efdb551) Thanks [@filiphsps](https://github.com/filiphsps)! - Villagers of every profession trade, wear their biome's clothes and show their profession on the trade screen. The Bedrock Dedicated Server ships some definitions as binary files the loader cannot read and leaves out others, and an unreadable file shadowed the readable copy of the same path in an earlier pack, so butchers, clerics and stone masons had no trade table at all. The pack stack now puts `bedrock-samples` beneath the server's pack, an unreadable file no longer hides a readable one, and `pnpm dev` downloads both. The client is also sent a villager's `mark_variant` and `skin_id`, which choose its clothes, and the trade screen is titled with the table's `display_name` instead of the entity's type name.

## 0.17.0

### Minor Changes

- [#2661](https://github.com/JSPrismarine/JSPrismarine/pull/2661) [`9061024`](https://github.com/JSPrismarine/JSPrismarine/commit/9061024a45c9e8b00be4963b61406d7474f2f82d) Thanks [@filiphsps](https://github.com/filiphsps)! - Remove CommonJS package outputs

## 0.16.0

### Minor Changes

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`4fd861a`](https://github.com/JSPrismarine/JSPrismarine/commit/4fd861abbae002d42f680a9e17c85f6e37fdb8d1) Thanks [@filiphsps](https://github.com/filiphsps)! - Remove the legacy `item_id_map` export; consumers read item runtime IDs from `item_table`.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`fee087d`](https://github.com/JSPrismarine/JSPrismarine/commit/fee087d594e2a2961e5b75d7d16403518c143a14) Thanks [@filiphsps](https://github.com/filiphsps)! - Arrange the Java Edition world generation data as a prerequisite of `pnpm dev`, so a clean clone
  needs nothing beyond `pnpm install && pnpm dev`.
  
  The default overworld is built from Mojang's published world generation data, which `pnpm install`
  did not fetch. Starting a fresh checkout therefore reached the first chunk and threw, naming two
  commands to run by hand. The new `ensure:worldgen` script runs those two steps itself, and only
  when the cache is missing something: on a complete cache it compares file names and exits in a
  fraction of a second without touching the network, so an offline checkout with a warm cache still
  starts.
  
  It stays out of `prepare`, `start` and CI. The server jar is a 62 MB download that only somebody
  starting a server needs, and builds and tests arrange their own data.
  
  Failures that a script cannot fix now print one actionable line rather than a stack trace, naming
  the override environment variable and the flat-world option for a machine that will not have a JDK.
  The JDK is looked for before the jar is downloaded, so a machine without Java finds out
  immediately.
  
  `findJdkHome` also searches the `java` on `PATH`, having previously looked only at `JSP_JAVA_HOME`,
  `JAVA_HOME` and macOS's `java_home`. A Linux install with a JDK on `PATH` but no `JAVA_HOME` set
  was not finding it.

### Patch Changes

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`f60ce7d`](https://github.com/JSPrismarine/JSPrismarine/commit/f60ce7dd0fef48e4f586f4c307b215e370a69d17) Thanks [@filiphsps](https://github.com/filiphsps)! - Run the Bedrock capture in a Linux x86-64 container on hosts where Mojang's server binary cannot
  run, so `dump:bedrock` works on an Apple Silicon or Linux arm64 machine. A Linux x86-64 host still
  runs the binary directly, and that is what CI does. The runner is chosen from the host platform
  and from whether a container daemon actually answers, and `JSP_BDS_RUNNER`,
  `JSP_BDS_CONTAINER_CLI` and `JSP_BDS_CONTAINER_IMAGE` override the choice. No image carries the
  server: the container mounts the staged copy from the gitignored fetch cache.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`b8ee548`](https://github.com/JSPrismarine/JSPrismarine/commit/b8ee548b13eb663a2aab41a4197e054854b4e2db) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `dump:bedrock`, the Bedrock half of the capture job. It copies the pinned Bedrock Dedicated Server into a run directory of its own, makes the binary executable, turns the content log on, and drives three passes: a dump behavior pack that writes every Script API registry to `src/jsp/bedrock/`, a reference world generated from a fixed seed and reduced to `src/jsp/reference_world.json`, and the packet capture, which now also keeps the raw payloads of the engine tables with no decoder yet under `src/jsp/packets/`. The reference world carries a digest per chunk of the heightmap, the 3D biome arrays, the terrain-class row and the block states, whole arrays for sixteen chunks, and one block histogram for the region. The job runs on Linux x86-64, which is the zip `sources.json` pins, and refuses anywhere else.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`f5ea701`](https://github.com/JSPrismarine/JSPrismarine/commit/f5ea701bd7297d63eb524be1d4b76c07cf204569) Thanks [@filiphsps](https://github.com/filiphsps)! - Publish the Bedrock 1.26.60 (protocol 2225) data this repository can now capture.
  
  The `packets` pass was run twice against the pinned BDS 1.26.60.6. `required_item_list.json`,
  `block_definitions.json` and `biome_definitions_network.nbt` reproduced byte for byte and are
  committed under `src/jsp/v2225/`. `jigsaw_structure_data.nbt` is deliberately not: the engine
  iterates its template pools out of an unordered container, so two runs agreeing is not the order
  being fixed, and the same goes for the block palette — `datagen/manifest.json`'s 2225 entry still
  declares no `blocks` for that reason, and 2193 stays `defaultProtocolVersion`.
  
  What the capture says is that the item registry is the only one of the three that moved. Against
  2193 it adds four names, removes none, and **moves 82 runtime ids**; the block definitions and
  the biome definitions came back identical. `utils/build.js` now builds an item table and the
  binary payload conversions for every captured version, not only the default one, joining each
  with its own version's CloudburstMC dump for the `Item Version` column the capture does not
  record. The default version's generated files are byte-identical to what the previous generator
  produced, which was checked by running both.
  
  The result is a new entry point, `@jsprismarine/bedrock-data/v2225`, exporting `item_table`,
  `block_definitions` and `biome_definitions_network` for that protocol. It is published beside
  the unversioned exports rather than in place of them: picking a table per session is a later
  slice, and nothing that imports the unversioned names changes. A `registry.items-2225` parity
  family compares the published table against the capture it was built from, which is the way this
  goes wrong quietly — a 2225 table rebuilt from the 2193 capture looks right and is 82 items out.
  
  `packages/minecraft`'s 2225 entry also declares `recipes` now. The output is 2193's recipe set
  exactly apart from its `minecraftVersion` header, because `vanilla_1.26.60` ships structures and
  a manifest and no recipe layer at all: 1.26.60 revised no recipe.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`91a7a0b`](https://github.com/JSPrismarine/JSPrismarine/commit/91a7a0bfac2eac8c81961d5263e54b53dc0c3fc5) Thanks [@filiphsps](https://github.com/filiphsps)! - Resolve the unpacked Bedrock Dedicated Server from one place. `fetch:sources` writes the
  cache path, and the Bedrock capture and the datagen generators now read it back from the
  fetch instead of each building it themselves, so the writer and its readers cannot drift
  apart over how the directory is keyed.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`0dac56a`](https://github.com/JSPrismarine/JSPrismarine/commit/0dac56a679dfcb3b0a2953e1bb451592833ec2a4) Thanks [@filiphsps](https://github.com/filiphsps)! - Let the client speak protocol 2225, so a 1.26.60 server can be captured.
  
  `Client` hardcoded protocol 2193, and a Bedrock Dedicated Server refuses a login at any version
  but its own — pointing the capture at the pinned 1.26.60.6 server got "this client is out of
  date" before a byte of data arrived. `ClientOptions` now takes a `protocolVersion`, the offline
  identity reports the `GameVersion` that goes with it, and an unsupported version is refused in
  the constructor rather than at the socket.
  
  `StartGamePacket` is the one packet the client decodes whose layout moved at 2225: `Editor Level
  Migration Version`, an int8 inserted into the level settings between `Is Exported From Editor`
  and `Day Cycle Stop Time`. `@jsprismarine/protocol` gains `StartGamePacket2225`, a subclass over
  two hooks on the 2193 class, with both wire directions and round-trip coverage. A 2193 reader on
  2225 bytes is one byte out from the insert on, so the block properties a capture is run for come
  back wrong; whether the rest resynchronizes is luck, which the tests say in those terms.
  
  `capture-server-data.mjs` takes `--protocol`, and the `packets` pass of `dump:bedrock` passes the
  version it staged.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`dbdbe5c`](https://github.com/JSPrismarine/JSPrismarine/commit/dbdbe5cfb8e43929ad1f4687bc5eed8353c5525d) Thanks [@filiphsps](https://github.com/filiphsps)! - Fix what running the containerized Bedrock capture for real turned up. `pnpm run dump:bedrock --`
  forwards pnpm's own `--` to the script, which Node's `parseArgs` read as the end of the options and
  then rejected `--pass` as a positional, so every documented invocation with a flag failed before it
  reached a server, including the `--protocol` one in CI. Only the `packets` pass has a client to let
  in, so only it publishes the container's UDP ports now; publishing them for every pass made the
  other three fail with `port is already allocated` whenever anything else held 19132. The image is
  obtained once before the first pass rather than mid-capture, and a pull that fails because Docker
  Desktop's credential helper is not on `PATH` says so instead of reporting a missing executable. The
  reference world pass no longer hangs on its fourth tile: the engine's ticking budget fits exactly
  three tiles, and releasing areas and creating the next one in the same tick never resolved.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`94793d0`](https://github.com/JSPrismarine/JSPrismarine/commit/94793d040e3e687f3698758c6aac5e18b8df5c5f) Thanks [@filiphsps](https://github.com/filiphsps)! - Replace the CloudburstMC/Data Git submodule with pinned downloads keyed by Bedrock protocol
  version. A submodule is one checkout at one commit, so it could only ever carry one Bedrock
  version's dumps. The `cloudburstData` entry of `sources.json` now holds a `versions` table -
  `minecraftVersion`, `commit`, `url` and `sha256` per protocol version, plus
  `defaultProtocolVersion` - and reuses the existing fetch machinery: each version caches under
  `node_modules/.cache/jsprismarine/cloudburst-data/v<protocol>/`, is sha256-verified before
  unpacking, and unpacks only the names in a new `extract` allowlist, `LICENSE` among them for the
  Apache-2.0 attribution.
  
  `pnpm run fetch:cloudburst` fetches the default version and links it to `src/resources`, so
  `utils/build.js` and every other consumer keep reading one path; `--protocol <n>` selects another
  pinned version, and `JSP_CLOUDBURST_DATA_PATH` points at a local checkout for offline work.
  Protocol 2193 (Minecraft 1.26.51) and 2225 (1.26.60) are pinned. The generated output under
  `src/generated/` is unchanged.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`582536f`](https://github.com/JSPrismarine/JSPrismarine/commit/582536f53c4ed407b065155dc6dce7f5f48982d8) Thanks [@filiphsps](https://github.com/filiphsps)! - Carry out the event actions, fire the `minecraft:on_*` triggers, and give the components that
  measure most real behavior. The package parsed the vanilla pack well and then did almost nothing
  with it: 16 of the 157 implemented components carried behavior, every event action was collected
  raw and reported, and nothing fired the eleven trigger components.
  
  **Event actions.** Nine keys parse into an `EntityAction` and run. Eight are everything the composed
  vanilla pack writes, measured over its 850 events: `play_sound` 23 uses, `set_home_position` 17,
  `emit_vibration` 9, `drop_item` 2, `execute_event_on_home_block` 2, and one each of
  `emit_particle`, `reset_target` and `stop_movement`. The ninth is `queue_command`, which the
  documentation describes and no vanilla entity uses. Six leave through the new
  `EntityEnvironment.effects` seam; `set_home_position` and `stop_movement` go through the actuator
  and `reset_target` clears the attack target the entity now owns. An action key the package does not
  parse, a body it cannot read, and an action whose environment member a caller left out each reach
  the report.
  
  **Damage and triggers.** `EntityInstance.damage` applies the damage instead of only offering it to
  the components. The sensors decide the amount with the damager answering the `damager` and `other`
  filter subjects, `minecraft:fire_immune` and `minecraft:freezing_immune` turn their causes aside
  after the sensors have seen them, the rest comes off the `health` attribute, and
  `minecraft:on_hurt`, `minecraft:on_hurt_by_player` and `minecraft:on_death` fire in that order.
  `setAttackTarget` fires the two target triggers. `EntityInstance.trigger` is the firing point for
  all eleven; the six that name equipment, fire, flight, sleep and friendly anger wait for a caller.
  
  **Components.** `minecraft:hurt_on_condition` (87 of the 129 vanilla entities),
  `minecraft:breathable` (84), `minecraft:ageable` (35), `minecraft:ambient_sound_interval` (32),
  `minecraft:rideable` (36), `minecraft:angry` (20) and `minecraft:damage_over_time` (3) stopped being
  parse-only. `minecraft:despawn` now leaves a `minecraft:persistent` entity alone, and
  `minecraft:timer` and `minecraft:environment_sensor` honor a `target` other than `self` through the
  new `EntityInstance.raise`. 37 of the 157 implemented keys carry behavior, up from 16.
  
  **Breaking.** `EntityInstance.damage` returns a `DamageResult` rather than a `DamageOutcome`,
  `EventAction` gained a `parsed` member, `TriggerComponentParams` and `RideableParams` moved to their
  own modules with `target` narrowed from `string` to `EventTarget`, and `TRIGGER_COMPONENTS` is now a
  tuple of its eleven names.
  
  `@jsprismarine/bedrock-data` exports the Java attribute golden as `java_entity_attributes`, which
  the entity corpus test measures the Bedrock stats against: 423 stats are published in both editions
  and 279 agree.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`0bc486e`](https://github.com/JSPrismarine/JSPrismarine/commit/0bc486e90372d7ae43425da17c71275a097e9722) Thanks [@filiphsps](https://github.com/filiphsps)! - Generate Java Edition's structures. Nothing generated before: the world generator read none of
  the three registries a structure is built from, and `@jsprismarine/structures` was imported
  nowhere in the server. It now loads `worldgen/structure`, `worldgen/structure_set` and
  `worldgen/template_pool` alongside the eleven registries it already read, decides which chunks a
  structure starts in from the 21 structure sets, lays the structure out against the bare noise
  terrain, and writes its pieces into every chunk it covers. 50 of Java's 52 structures generate;
  the end city and the nether fortress are the two left, and neither has a dimension to generate
  in. [docs/data-driven/structures.md](../docs/data-driven/structures.md) is the inventory.
  
  29 structures ask for terrain adaptation through `terrain_adaptation`, and the field was not
  read at all, so a village landed on whatever the noise happened to make. Java's beardifier
  density function now runs from the structure starts before a chunk's terrain is sampled.
  
  The decoration pass runs Java's own loop: each step's structures, then that step's features,
  sharing one index counter. A step's features are therefore seeded from the structure count
  onward, which is what Java does and what this did not.
  
  `@jsprismarine/structures`' jigsaw assembler changed to match Java's placer. It draws the
  rotation before the start element rather than after, sits a `terrain_matching` element on the
  terrain through the new `JigsawSources.terrainHeight`, settles a projected start onto the
  surface through `JigsawConfig.projectStartToHeightmap`, reserves vertical room under
  `JigsawConfig.useExpansionHack`, and reports the generation point as `JigsawAssembly.origin`. A
  pool element's `processors` may now be an inline list as well as an identifier, which is how
  1439 of the 2287 vanilla pool elements write it. The same seed and pools no longer produce the
  same layout as before, because the draw order and the ground level delta both changed.
  
  `@jsprismarine/bedrock-data` gained `extract:structures`, which lifts the 1511 `.nbt` templates
  out of the pinned server jar into `node_modules/.cache/jsprismarine/java-structures/<version>/`;
  `datagen:java` now runs it too. Reading them from the jar instead meant inflating all 17655 of
  its entries inside the first chunk that placed one.
  
  The generator's hand-written Bedrock biome id table is gone. The ids come from
  `@jsprismarine/mapping`'s generated registry table instead, so they regenerate with the pinned
  version rather than drifting. `BEDROCK_BIOME_IDS` is no longer exported.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`c1591b1`](https://github.com/JSPrismarine/JSPrismarine/commit/c1591b1e567a51dc80ecbbdfdbdc8e7c7f4f6c42) Thanks [@filiphsps](https://github.com/filiphsps)! - Add the Java data generator step the pipeline was missing. `pnpm --filter
  @jsprismarine/bedrock-data run datagen:java` re-checks the fetched server jar's sha1, runs
  Mojang's `net.minecraft.data.Main` against it, and writes the vanilla datapack to
  `node_modules/.cache/jsprismarine/vanilla-datapack/<version>/` and the data reports to
  `node_modules/.cache/jsprismarine/java-reports/<version>/generated/reports/`, the two
  directories every Java-data reader already looks in. A re-run is a no-op unless `--force` is
  passed.
  
  Nothing produced those directories before, so the data-driven overworld generator failed on
  every server start with a message naming `fetch:sources` and `dump:java`, neither of which
  writes them. Those messages now name `datagen:java`, and so does the pack stack diagnostic for
  a missing Java vanilla datapack.
  
  The mapping and item table generators read `java -version` from stdout, which is empty
  because the banner goes to stderr, so their own fallback run of the data generator always
  threw "No JDK >= 25 found". They read `java --version` now.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`1acfa57`](https://github.com/JSPrismarine/JSPrismarine/commit/1acfa5708eace6165592fde0fa80032416957bdf) Thanks [@filiphsps](https://github.com/filiphsps)! - Add the Java Edition property and attribute dumper and its goldens. `pnpm run dump:java` fetches
  the pinned 26.3 server jar, verifies its sha1, compiles `utils/java-dump/DumpJavaData.java`
  against it and writes `src/jsp/java/block_properties.json` (per-state properties for all 1286
  blocks and 35723 states) and `src/jsp/java/entity_attributes.json` (2619 default attribute
  values, dimensions and category for 93 entity types).

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`f939230`](https://github.com/JSPrismarine/JSPrismarine/commit/f93923009aeecd86cc40835805fe08527aec6435) Thanks [@filiphsps](https://github.com/filiphsps)! - Write the captured jigsaw structure rules with their four registries in identifier order. The
  engine serializes `template_pools` out of an unordered container, so two captures of one server
  carried the same 64 pools in a different order and the committed golden was byte stable only by
  luck. Reordering is invisible to a client - every entry names itself in `description.identifier`,
  and every reference between the registries is that name rather than a position - so the payload a
  server replays is unchanged apart from the order of whole entries, and a recapture of an unchanged
  server is now an empty diff.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`3eac4a7`](https://github.com/JSPrismarine/JSPrismarine/commit/3eac4a7901492b6b46231baeacba64081799d2cd) Thanks [@filiphsps](https://github.com/filiphsps)! - Run the capture job's host-side halves under the same `tsx` resolver the server starts under, so
  the `palette` and `packets` passes can reach workspace packages. Both died on an import before
  doing any work, because a workspace package resolves to TypeScript sources whose relative imports
  carry no file extension.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`08de1ba`](https://github.com/JSPrismarine/JSPrismarine/commit/08de1bac21f3c5785a02649e4faa11d9a11f82b0) Thanks [@filiphsps](https://github.com/filiphsps)! - Make the Bedrock capture pipeline multi-version and remove the last manual step.
  
  `sources.json` pinned exactly one Bedrock Dedicated Server, so a capture could only ever target
  one Bedrock version while `packages/minecraft` was already keyed per protocol. The `bds` entry
  now carries a `versions` map, the same shape `cloudburstData` uses, and `fetch:sources` and
  `dump:bedrock` take `--protocol <n>`. Protocol 2225 is pinned to BDS 1.26.60.6, whose sha256 was
  measured from the download and whose sha1 and byte count match Bedrock-OSS/BDS-Versions. Each
  version caches under `bds/v<protocol>/`, so two servers coexist, and only the selected one is
  downloaded, because the zips are ~95 MB each.
  
  The captures themselves move to `src/jsp/v<protocol>/`, mirroring `src/generated/v<protocol>/`.
  Generated re-export modules keep `jsp/block_definitions` and `jsp/required_item_list` resolving
  at the paths they already had, so a consumer deep-importing either is unaffected and the
  published surface only gains the versioned entries. `src/jsp/java/` stays unversioned: it tracks
  Java Edition releases, which have no Bedrock protocol version.
  
  The block palette was the one artifact a human still had to make, through two server runs with
  two hand edits between them. It is now the `palette` pass of the same job, reusing the manifest
  writer the other passes already had, so
  `pnpm --filter @jsprismarine/bedrock-data run dump:bedrock --pass palette` produces
  `snapshot/v<protocol>/block-palette.json` with no manual step. `generate-recipes.js` defaults to
  the server `fetch:sources` already unpacks instead of needing a hand-set path, keeping
  `BEDROCK_SERVER` as the escape hatch.
  
  Also fixes four readers in `@jsprismarine/mapping` that still used the pre-versioning
  `datagen/snapshot/block-palette.json`; two were tests that had been failing with ENOENT.
  
  Two unreferenced files, `src/jsp/block_id_map.json` and `src/jsp/runtime_block_states.dat`, are
  deleted. No code read either, and nothing in the pipeline regenerated them.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`29aa940`](https://github.com/JSPrismarine/JSPrismarine/commit/29aa940e8ddc1db5bf37b213179adad8e3eb21a5) Thanks [@filiphsps](https://github.com/filiphsps)! - Validate Java datapack definitions against `SpyglassMC/vanilla-mcdoc`.
  `@jsprismarine/packs/mcdocValidator` exports `createMcdocValidator`, which reads a vanilla-mcdoc
  checkout and returns a synchronous `DefinitionValidator`; construction is asynchronous because
  binding the schema modules is, so `load` stays synchronous. Findings name the JSON pointer and the
  reason, and the release gates `#[since=]` and `#[until=]` fields, which matters: the 26.3 vanilla
  datapack reports one finding at 26.3 and thousands at 26.1.
  
  A vanilla-mcdoc finding is a warning by default, because the schema set trails Mojang's releases
  and an error would drop the definition. At 26.3 the one disagreement is
  `recipe/map_extending.json`, which vanilla ships with `"result": {}` where the schema wants an
  `id`. `severity: 'error'` opts into the stricter reading.
  
  The four `@spyglassmc` packages are optional peer dependencies and the module is not re-exported
  from the package index, so the eleven workspace packages importing the loader do not pay for 91
  transitive packages they never load.
  
  `bedrock-data` pins `SpyglassMC/vanilla-mcdoc` in `sources.json`, so `fetch:sources` puts a
  checkout in the cache beside the other pinned upstreams.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`c32bfed`](https://github.com/JSPrismarine/JSPrismarine/commit/c32bfededb57b65bab45897dda54e0fa621d0ff1) Thanks [@filiphsps](https://github.com/filiphsps)! - Use Java-derived mob navigation and path costs, and separate overlapping mobs during movement.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`d795857`](https://github.com/JSPrismarine/JSPrismarine/commit/d7958576ad576a489298cdd772a8d68759af55c0) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `sources.json`, a manifest pinning the upstream data sources (the BDS 1.26.51.1 zip, Mojang/bedrock-samples v1.26.50.4, the Java Edition 26.3 server jar and GeyserMC/mappings), and a `fetch:sources` script that downloads them into `node_modules/.cache/jsprismarine/`, verifies each hash before unpacking, and writes `pack-hashes.json` with a sha256 per top-level folder. Environment overrides (`JSP_BDS_PATH`, `JSP_JAVA_JAR_PATH`, `JSP_BEDROCK_SAMPLES_PATH`, `JSP_GEYSER_MAPPINGS_PATH`) point at local copies for offline work.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`3c40d16`](https://github.com/JSPrismarine/JSPrismarine/commit/3c40d1636595c254ba2869a6a1b03f6e30f929ce) Thanks [@filiphsps](https://github.com/filiphsps)! - `pnpm run bringup --protocol <n>` is the first command of a protocol bring-up: it verifies the
  version is pinned in `sources.json` and `packages/minecraft/datagen/manifest.json` (and says
  exactly what to pin when it is not), boots the pinned Bedrock Dedicated Server through the same
  staging and runner machinery as `dump:bedrock`, and walks the capture client's full login against
  it. `packages/client/tools/bringup-probe.mjs` reports each stage — network settings, login,
  resource packs, start game, spawn — as pass or fail, and on a failure prints the undecodable
  packet ids with the reader's offset and the last raw packets, which is what a developer iterates
  on while implementing a new version's delta codec. The exit status is the probe's: 0 means our
  client spawned on the real server, which exercises both wire directions of every join-path
  packet. The runner selection `run.ts` always did now lives in `launcherForHost` in `runner.ts`,
  shared by both entry points. `.agents/skills/protocol-bringup/SKILL.md` places the tool inside
  the whole bring-up workflow.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`815800d`](https://github.com/JSPrismarine/JSPrismarine/commit/815800d3410bfd829fc583eb9bcd896369812247) Thanks [@filiphsps](https://github.com/filiphsps)! - Run data-defined interaction loot tables, resolve legacy Bedrock item variants, and preserve item counts and drop offsets.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`9258ef1`](https://github.com/JSPrismarine/JSPrismarine/commit/9258ef152ef8c0802eefc2cad93e1f8ddb950f46) Thanks [@filiphsps](https://github.com/filiphsps)! - Run ageable pause and reset effects, and drop data-defined items when entities grow up.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`494be3e`](https://github.com/JSPrismarine/JSPrismarine/commit/494be3e9d5dae9d074c7cc084d6eb136f86ae231) Thanks [@filiphsps](https://github.com/filiphsps)! - Wait for every chunk of each reference-region tile to load before releasing its ticking area. `createTickingArea` resolves on registration, not on chunk load, so the refworld pass saved a partial region; the pass now polls `dimension.getBlock` per chunk, and both the pack and the save reader fail with expected-versus-saved counts and missing chunk coordinates instead of writing a partial `reference_world.json`.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`8128a63`](https://github.com/JSPrismarine/JSPrismarine/commit/8128a6344645e6798453b7c7eae77a69594e848c) Thanks [@filiphsps](https://github.com/filiphsps)! - Hold declarative wire layouts to a real server's bytes.
  
  The capture client gains `--wire`: one raw payload per packet kind the Bedrock Dedicated Server
  sent during the login, written per protocol version as `src/jsp/v<protocol>/wire/<id>.bin` by the
  `packets` pass. A new parity family, `protocol.wire-roundtrip`, decodes each captured payload
  through its declarative layout and re-encodes it, and the bytes must come back exactly - the
  layout our client decoded a real server's bytes through is the same frozen record our server
  encodes with, so one round trip proves both directions and both roles. Coverage over the capture
  is reported, not gated, and grows as packets gain definitions; the suite also holds every
  captured id to having a name in the codec tables, which all 41 already do. The fixtures are a
  committed snapshot: a re-capture may rewrite the recipe payload, whose net ids are per-session.

## 0.15.2

No changes in this release.

## 0.15.1

No changes in this release.

## 0.15.0

### Minor Changes

- [#2595](https://github.com/JSPrismarine/JSPrismarine/pull/2595) [`f7d2297`](https://github.com/JSPrismarine/JSPrismarine/commit/f7d2297ce7176489a19a141ab4b071eb7a2461a6) Thanks [@filiphsps](https://github.com/filiphsps)! - Read the game data from CloudburstMC/Data at 1.26.50, because pmmp/BedrockData is gone.
  
  The `resources` submodule pointed at pmmp/BedrockData, pinned to 1.21.40. That repository was archived in July 2026 at 1.26.30 and will never carry the version this server targets, so the submodule now points at [CloudburstMC/Data](https://github.com/CloudburstMC/Data) at commit `659ce1e`, which is the 1.26.50 drop. The pin is a commit rather than a branch on purpose: the branch head carries 1.26.60, whose item runtime ids disagree with protocol 2193. Its item table was checked against this project's own capture of a 1.26.51 server and agrees on all 2076 items, ids and component flags included.
  
  **21 vanilla recipes come back.** `item_tags` stopped at 1.21.40 and had never heard of `minecraft:egg`, `minecraft:metal_nuggets` or `minecraft:mushrooms_for_stew`, so every recipe asking for one was dropped as unsatisfiable - correctly, for the wrong reason. The table is now dragonfly's, at 1.26.50 and 77 tags, vendored under `src/vendor` with its MIT notice.
  
  **The creative menu gains its headings and 62 entries.** The old list had 1919 entries, 1918 of which the item table could name, and no group data at all, so `CreativeContentPacket` filed everything under one anonymous group. The new one has 1980 entries and 124 groups across the four tabs. `CreativeContentPacket.items` becomes `entries`, each an item and the group it sits under, and `CreativeInventory` gains `getEntries` and `getGroups`.
  
  Removed, none of which had a consumer: `banner_patterns`, `biome_id_map`, `entity_id_map`, `block_id_map`, `biome_definitions` (superseded by `biome_definitions_network`), `canonical_block_states` and `r12_to_current_block_map`. `item_tags` is now typed by the question a caller asks - a tag name is a string, not one of the 77 keys the file happens to hold. The published `dist` drops from 22 MB to 5.3 MB, because the submodule's raw files are inputs to the generator and were never meant to be bundles.

- [#2579](https://github.com/JSPrismarine/JSPrismarine/pull/2579) [`ff8648e`](https://github.com/JSPrismarine/JSPrismarine/commit/ff8648e6f92e87f702a1fefc09d306db3307da8a) Thanks [@filiphsps](https://github.com/filiphsps)! - Build declaration files with TypeScript 7 through `tsc-ts`. JSON data exports are now typed structurally (`string`, `number`) instead of as literal values.

### Patch Changes

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`4734cfb`](https://github.com/JSPrismarine/JSPrismarine/commit/4734cfb951a2924f503a3d7447af06bc9a675e1b) Thanks [@filiphsps](https://github.com/filiphsps)! - `creative_groups` entries carry `icon_block_states`, the block state vanilla draws for a group's icon, so a server can send the icon with the same hashed block runtime id vanilla does. Both `block_states` fields now document what their NBT holds.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`43b59de`](https://github.com/JSPrismarine/JSPrismarine/commit/43b59de62ff05ebea0b71d9498b776669329e1c3) Thanks [@filiphsps](https://github.com/filiphsps)! - `item_table` entries now carry `version`, the `Item Version` a Bedrock Dedicated Server 1.26.51 sends for the item (0 `Legacy`, 1 `DataDriven`, 2 `None`), and a new `item_components` export maps the 78 vanilla items that travel with component data to that data as network NBT. Both come from the CloudburstMC data submodule; the generator checks that its item list agrees with the captured table before producing either.

- [#2577](https://github.com/JSPrismarine/JSPrismarine/pull/2577) [`1b825f1`](https://github.com/JSPrismarine/JSPrismarine/commit/1b825f10efeeb776ff859a1d10eea15f43d306f6) Thanks [@filiphsps](https://github.com/filiphsps)! - Add the codec for Minecraft: Bedrock Edition's on-disk chunk format, so a world folder can be read and written exactly as the game writes it.
  
  - **Keys.** Chunk records are addressed by x and z as signed little endian int32s, the dimension only when it is not the Overworld, a tag byte, and for a sub chunk a *signed* index byte - 0xfc is -4, the Overworld's bottom slice. Non-chunk keys such as `~local_player` and `portals` are recognized as not being chunk records rather than mis-parsed.
  - **Sub chunks.** Versions 1, 8 and 9, including the second storage layer that water-logging uses. The version a sub chunk was read at is kept, so writing it back does not silently upgrade it.
  - **Block storage.** The same bit packing as the network form, but with the persistent flag clear, a fixed width palette count, and each palette entry an NBT compound of `{name, states, version}`. Palette entries go through the existing `BlockRuntimeIds`, which already hashes exactly that compound - so there is no second mapping table to keep in step. A block this version does not know resolves to the unknown id, and a known block with an unknown property value falls back to its default state, rather than either making a whole world unreadable.
  - **Biomes.** The `Data3D` record: a 512 byte heightmap measured from the world floor, then one palette per sub chunk with little endian int32 biome ids, including the header byte that means "the same as the sub chunk below" and the truncated tail the game leaves when the rest would all inherit.
  - **level.dat.** The 8 byte header and little endian NBT payload, plus `levelname.txt`, keeping the previous file as `level.dat_old` the way the game does.
  
  `BlockStorage` gains `getPalette` and `getPaletteIndexAt`, which the disk codec needs to write the packed indices directly instead of round-tripping every block through the palette. `@jsprismarine/bedrock-data` now exports `biome_id_map`.

- [#2579](https://github.com/JSPrismarine/JSPrismarine/pull/2579) [`b6c3d73`](https://github.com/JSPrismarine/JSPrismarine/commit/b6c3d73168fa0397205e20fcbf3cc19c4d0bac36) Thanks [@filiphsps](https://github.com/filiphsps)! - Remove constructs that ahead-of-time compilation with scriptc cannot lower, keeping runtime behavior the same.
  
  - `@jsprismarine/bedrock-data` exports `creativeitems` from a generated, explicitly typed module (`CreativeItemEntry[]`) instead of the raw JSON.
  - `@jsprismarine/brigadier` keeps each argument builder in the module of the node it builds (the old paths re-export), declares `literal` and `argument` as functions, and its exception types call message factories positionally.
  - `@jsprismarine/errors` declares its `Error` base without a type parameter.
  - `@jsprismarine/math` exposes `Vector2.ZERO` and `Vector3.ZERO` as shared immutable instances, and `Vector3` subclasses keep their class through `withX` and friends by overriding `create`.
  - `@jsprismarine/minecraft` exports `blockSchemas` from a generated, typed module (`BlockSchemaCatalog`).
  - `@jsprismarine/prismarine` replaces the `evt`-based event bus with its own `EventEmitter` (same `on`, `once`, `removeListener`, `removeAllListeners`, `emit` and `post`), carries inventory transaction data as a discriminated union (`kind`), exposes `allBlocks()`, `allItems()` and `allEntities()` registries, and drops the `heap`, `evt`, `fast-jwt` and `confbox` dependencies.
  - `@jsprismarine/raknet` declares `sendPacket` without a type parameter.

- [#2577](https://github.com/JSPrismarine/JSPrismarine/pull/2577) [`aeaf717`](https://github.com/JSPrismarine/JSPrismarine/commit/aeaf7171f271b7c6b03df42a6152d1f63b82826b) Thanks [@filiphsps](https://github.com/filiphsps)! - Protocol 2193: Minecraft 1.26.50 and 1.26.51.
  
  Everything that was captured for 1.26.40 was captured again from a Bedrock Dedicated Server 1.26.51.1 - the item table (2076 items), the block palette (1477 blocks, 22079 states: 98 new wool and concrete stairs and slabs, a `minecraft:corner` on every stair, four connection states on every fence, pane and bar) and the recipes (1967) - and three things a 2193 client will not get into the world without were captured for the first time: the jigsaw structure rules, sent as `JigsawStructureDataPacket` before `StartGame` because the client disconnects with `MissingStructureData` otherwise; the definitions of the ninety-eight vanilla blocks that 1.26.50 defines in data, which `StartGamePacket` now declares the way a real server does; and the biome definitions, whose packet stopped being two loose lists and became a map of biome data plus a shared string table - a client reaches the world-generation screen with an empty one and gives up, so the real payload is now replayed. `packages/client/tools/capture-server-data.mjs` records all of them in one login.
  
  This was found the only way it could be: a retail 1.26.51 client reaching the world-generation screen and stalling. The same client also confirmed that, faced with a server that answers NetherNet's `GET /v1/join` signaling probe with a 404, it falls back to a direct RakNet connection - which is the transport this server speaks.
  
  The `LevelChunkPacket` payload wrote its biome sections with the wrong palette header. Each biome sub chunk is a paletted store like the block ones, and its header is `(bitsPerBlock << 1) | networkFlag`; the server wrote `bitsPerBlock 0` but left the network flag clear (`0` instead of `1`), which tells the client the palette is the *persistent* on-disk kind whose entries are NBT compounds. The client then reads the biome value varint as the start of a tag, the whole column decodes to nonsense, and it drops the join at world generation - the last thing standing between a real client and spawning. The section is now `01` (single value, network flag set) plus the biome value per sub chunk, one sub chunk for every one of the client's twenty-four, then the border byte, checked by decoding the packet the server sends and confirming it is consumed to the last byte. This too was invisible to the server's own client, which never deserialized terrain.
  
  **The packets the client actually sends were wrong at 2168, and are right now.** The 2168 work was checked with this repository's own client, which reads `StartGame` partially, moves with `MovePlayerPacket` and never touches an inventory - so nothing exercised the paths a real client takes, and several of those had drifted years earlier:
  
  - `StartGamePacket` still wrote a movement mode in front of the movement settings. That field left the protocol at 1.21.90, when client authoritative movement was retired, and every field after it went out one byte late. The full layout is now modeled in `@jsprismarine/protocol` and checked by decoding the packet BDS 1.26.51 sends and writing it back byte for byte.
  - A real client moves with `PlayerAuthInputPacket`, every tick, and has since 1.21.80; the server had no decoder for it, so a real player could not move, and neither could they break a block, because a survival break rides in that packet's block actions. Both are read now and go through the same code as `MovePlayer` and `PlayerAction` do.
  - `InventoryTransactionPacket` was read in its 748 layout: no presence byte before the legacy slot list, window ids and flags inferred rather than read, and no `Hand`, which 2193 added. `ItemStackRequestPacket` likewise: an action's selector, the four fixed bytes of a stack net id, the client's own descriptor form for auto-craft ingredients. `ItemStackResponsePacket` wrote none of its three optionals. All three follow gophertunnel's 2193 encoding now, with tests that write the bytes by hand.
  - Block positions in `PlayerActionPacket` were read with an unsigned y, the layout up to 1.26.0; a block below sea level came out in the billions.
  
  `PlaySoundPacket` gained the loop count, the range bypass and the two optionals 1.26.50 added, and can be encoded at all. `BuildPlatform` lost its retired members, `UWP` among them: BDS validates a login against the list now and refuses the value the client used to report, so it reports `WIN32`.
  
  **The datagen reads Mojang's new publications.** `enums.html` is gone; a release is a `metadata.zip` of JSON schemas attached to a GitHub release, and the schemas list an enum's members without their values. `import-schemas.js` pins two releases - the target for the members, the first later preview whose schemas carry `x-enum-binary-value` for the numbers - into `snapshot/enums.json`, which `generate-enums.js` prefers over the old HTML dump wherever the schemas describe an enum. `DisconnectReason` and `PlayerAuthInputData` are generated from them. The recipe generator reads the `.brarchive` files a 1.26.50 server packs its behavior packs into, and the palette capture places every block in four settings so that none pops before the save.
  
  One thing this release cannot fix: BDS 1.26.51 defaults to `transport=nethernet` and prints that RakNet is no longer a supported transport for players. This server speaks RakNet only. Whether a 1.26.51 client still connects to a RakNet server by address is not something this repository can test.

## 0.14.2

No changes in this release.

## 0.14.1

### Patch Changes

- [`53eb2f6`](https://github.com/JSPrismarine/JSPrismarine/commit/53eb2f605a8a90bee72788ac785fd4046ecce2b2) Thanks [@filiphsps](https://github.com/filiphsps)! - Bump Vite to 8.0.12 across the root, every workspace package, and the turbo generator template, and roll in the follow-up fixes needed to keep the codebase happy under Vite 8 (Rolldown):
    - Drop the `vite-tsconfig-paths` plugin in favor of Vite 8's native `resolve.tsconfigPaths: true` option, rename `build.rollupOptions` to `build.rolldownOptions` in the shared root config, drop the no-longer-supported output options (`hoistTransitiveImports: true`, `indent: false`, `interop: 'auto'`, `validate: true`), and remove the dropped `rollupTypes` option on `vite-plugin-dts`.
    - Untangle the `BuiltInExceptions -> SimpleCommandExceptionType -> CommandSyntaxException -> BuiltInExceptions` module load cycle that Rolldown refused to swallow the way the previous esbuild-based bundler did:
        - Defer `CommandSyntaxException.BUILT_IN_EXCEPTIONS` construction to a lazy getter and wrap every `BuiltInExceptions` static field in a memoized factory so no `new SimpleCommandExceptionType(...)` / `new DynamicCommandExceptionType(...)` runs during the class's static-initialization phase.
        - Add named exports for `SimpleCommandExceptionType` and `DynamicCommandExceptionType` alongside their existing default exports and switch the in-package call sites (`BuiltInExceptions`, `BuiltInExceptionProvider`, the brigadier barrel, and `SimpleCommandSyntaxExceptionType.test.ts`) to the named imports so they side-step Rolldown's stricter default-binding resolution while external default-import call sites keep working unchanged.
    - Hoist `vi.mock('@jsprismarine/raknet', ...)` out of the `describe` block in `Server.test.ts` so vitest stops warning about runtime hoisting (it will become an error in a future vitest release).
    - Replace the `fs.readdirSync` block enumeration in `Block.test.ts` with an eager `import.meta.glob` so vite's `dynamic-import-vars` plugin stops complaining about the missing static file extension.
    - Teach typedoc about the `@todo` block tag (plus the rest of TSDoc's standard tags) via a `blockTags` allow-list in `typedoc.json` so internal todo comments stop emitting "unknown block tag" warnings, and re-point Logger's `@document` to `../../../docs/log-levels.md` so the path resolves from the source file (`packages/logger/src/logger.ts`) up to the repo root's `docs/log-levels.md`.
    - Add `packages/bedrock-data/src/generated/*` to `.prettierignore` so the auto-generated JSON blobs don't trip prettier formatting checks.

## 0.14.0

### Minor Changes

- [`4364c2f`](https://github.com/JSPrismarine/JSPrismarine/commit/4364c2fee5b4cc8f8dce04ee3213db3f5a434e4a) Thanks [@filiphsps](https://github.com/filiphsps)! - Republish every package with its compiled `dist/` output. The previous stable release shipped without any built code — every tarball on npm contained only `package.json`, `README.md`, `CHANGELOG.md`, and `LICENSE` — because `pnpm run build` had been commented out of the release workflow at the time of the cut. The build step has since been restored; this minor bump forces a fresh stable publish so consumers actually receive the compiled code.

### Patch Changes

- [`0590f70`](https://github.com/JSPrismarine/JSPrismarine/commit/0590f70413e7e8038473c309f1b7c41889f3f6de) Thanks [@filiphsps](https://github.com/filiphsps)! - Explicitly update the BedrockData submodule in the release workflow before building so publishes never ship with stale or missing data.

- [`3a6587f`](https://github.com/JSPrismarine/JSPrismarine/commit/3a6587fc1244f84ca9e7bcf1a9f8606d8f08f1d7) Thanks [@filiphsps](https://github.com/filiphsps)! - Include `src/generated/**` in turbo build outputs so cache hits restore the JSON files that typedoc needs to resolve `@jsprismarine/bedrock-data` source.

- [`3aa7813`](https://github.com/JSPrismarine/JSPrismarine/commit/3aa78132d3805cefe776d8de835b0b1081ca3095) Thanks [@filiphsps](https://github.com/filiphsps)! - Bump TypeScript to 6.0.3 and drop deprecated `downlevelIteration`/`baseUrl` from tsconfigs.

## 0.13.5

### Patch Changes

- [`5a9f6d3`](https://github.com/JSPrismarine/JSPrismarine/commit/5a9f6d3459722aa9fe2d18b225eb939a6ddbca51) Thanks [@filiphsps](https://github.com/filiphsps)! - Force-republish all packages at 0.13.4 to recover from a broken release pipeline.

    Previous attempts to publish 0.13.3 left the npm registry in an inconsistent state: a handful of packages (`brigadier`, `client`, `color-parser`, `errors`, `prismarine`, `raknet`) were pushed under the `unstable` dist-tag at the non-snapshot version `0.13.3`, while the rest failed mid-publish. Rather than try to repair 0.13.3 in place, we're skipping it entirely and resyncing every package on `latest` at 0.13.4.

## 0.13.2

## 0.13.1

## 0.13.0

## 0.12.1

### Patch Changes

- [`d32eb1d`](https://github.com/JSPrismarine/JSPrismarine/commit/d32eb1d812125a096cf33d4eea94c6a662c15b72) Thanks [@filiphsps](https://github.com/filiphsps)! - Fix types order in package.json.

## 0.12.0

## 0.11.1

## 0.11.0

## 0.10.0

### Patch Changes

- [`34d13ae`](https://github.com/JSPrismarine/JSPrismarine/commit/34d13ae152d432ef40d1c192509384173fd63ef0) Thanks [@filiphsps](https://github.com/filiphsps)! - Fix json inclusion.

- [`e852e2b`](https://github.com/JSPrismarine/JSPrismarine/commit/e852e2b5beb6418d9aaae7574c21b1cfde048a0a) Thanks [@filiphsps](https://github.com/filiphsps)! - Bring tooling closer to supporting `composite: true`.

## 0.9.0

## 0.8.0
