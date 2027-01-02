# @jsprismarine/protocol

## 0.30.4

### Patch Changes

- [#4502](https://github.com/JSPrismarine/JSPrismarine/pull/4502) [`aa57cdb`](https://github.com/JSPrismarine/JSPrismarine/commit/aa57cdb0733302a6c335189c800571492bd7fbb6) Thanks [@coderabbitai](https://github.com/apps/coderabbitai)! - <!-- coderabbit-ai-generated:v1 -->
  
  
  Limit incoming Bedrock chat messages before decoding UTF-8 and bound the work needed to clean each message.

- [#4460](https://github.com/JSPrismarine/JSPrismarine/pull/4460) [`b7887c8`](https://github.com/JSPrismarine/JSPrismarine/commit/b7887c8d956390c7ef095a639e7771b6ba1add6b) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4475](https://github.com/JSPrismarine/JSPrismarine/pull/4475) [`4c1a46f`](https://github.com/JSPrismarine/JSPrismarine/commit/4c1a46f172b1f8123394fa91b5250f1e0abf4271) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4481](https://github.com/JSPrismarine/JSPrismarine/pull/4481) [`c788037`](https://github.com/JSPrismarine/JSPrismarine/commit/c788037fa3ced644eae4db4c60bc4307115839ac) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4493](https://github.com/JSPrismarine/JSPrismarine/pull/4493) [`d40e84a`](https://github.com/JSPrismarine/JSPrismarine/commit/d40e84a01f90d4ef5d83c092e6e9d365c66dc578) Thanks [@filiphsps](https://github.com/filiphsps)! - Show a server icon in Java Edition's multiplayer screen
  
  The server sends the 64 by 64 `server-icon.png` in its data folder with its status, as a vanilla Java server does. An addon reads the icon as `serverList.icon` of `@jsprismarine/server` and changes it with `serverList.update({ icon })`, which takes a PNG data URL, the picture's RGBA bytes, or `null` for none.
  
  `JavaStatusSource` of `@jsprismarine/prismarine` gains `getIcon`, so code that builds one of its own has to add it. Return `undefined` for no icon.

- [#4482](https://github.com/JSPrismarine/JSPrismarine/pull/4482) [`3faab10`](https://github.com/JSPrismarine/JSPrismarine/commit/3faab10d142883ebdd00ad31886cdb45875d8824) Thanks [@filiphsps](https://github.com/filiphsps)! - Make the tab list work for Java Edition clients. Java's `Player Info Update` gains an `UpdateDisplayName` action, and the server sends tab-list additions, removals and display-name changes to each client in its own edition's packets instead of broadcasting Bedrock's `PlayerList` packet to every client.
- Updated dependencies [[`aa57cdb`](https://github.com/JSPrismarine/JSPrismarine/commit/aa57cdb0733302a6c335189c800571492bd7fbb6), [`8e280ae`](https://github.com/JSPrismarine/JSPrismarine/commit/8e280aebf9d738d49deb422ef98f29cd4ea2f999), [`5b7817a`](https://github.com/JSPrismarine/JSPrismarine/commit/5b7817af99bbcdc24e86d51f3437db77f0547089), [`5626177`](https://github.com/JSPrismarine/JSPrismarine/commit/5626177fb86ce41f0f3c62b249e7a96bbe253971), [`b7887c8`](https://github.com/JSPrismarine/JSPrismarine/commit/b7887c8d956390c7ef095a639e7771b6ba1add6b), [`4c1a46f`](https://github.com/JSPrismarine/JSPrismarine/commit/4c1a46f172b1f8123394fa91b5250f1e0abf4271), [`c788037`](https://github.com/JSPrismarine/JSPrismarine/commit/c788037fa3ced644eae4db4c60bc4307115839ac), [`12dfb50`](https://github.com/JSPrismarine/JSPrismarine/commit/12dfb5060d33e04007e012d710c59c728dbcf44f), [`d40e84a`](https://github.com/JSPrismarine/JSPrismarine/commit/d40e84a01f90d4ef5d83c092e6e9d365c66dc578)]:
  - @jsprismarine/errors@0.30.4
  - @jsprismarine/blocks@0.30.4
  - @jsprismarine/content@0.30.4
  - @jsprismarine/binaryutils@0.30.4
  - @jsprismarine/items@0.30.4
  - @jsprismarine/math@0.30.4
  - @jsprismarine/minecraft@0.30.4
  - @jsprismarine/nbt@0.30.4
  - @jsprismarine/packs@0.30.4
  - @jsprismarine/recipes@0.30.4
  - @jsprismarine/text@0.30.4

## 0.30.3

### Patch Changes

- [#4439](https://github.com/JSPrismarine/JSPrismarine/pull/4439) [`fcb3f9b`](https://github.com/JSPrismarine/JSPrismarine/commit/fcb3f9b83807c234db896ae21eb8e1f28c64c5c6) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4444](https://github.com/JSPrismarine/JSPrismarine/pull/4444) [`3551fdb`](https://github.com/JSPrismarine/JSPrismarine/commit/3551fdb1c4ca2723fc2579c9e6e6dbb2335c603f) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4443](https://github.com/JSPrismarine/JSPrismarine/pull/4443) [`25bcd2f`](https://github.com/JSPrismarine/JSPrismarine/commit/25bcd2f670ae7668caa7911ff4b019a26f3069f0) Thanks [@filiphsps](https://github.com/filiphsps)! - Allow Bedrock Editor clients to connect when `enable-editor` is enabled, detect editor sessions from login client data, and limit editor sessions to operators.
  
  Editor StartGame now matches BDS: `DEFAULT` gamemode, `EDITOR_PROJECT` world type, `MATCH_WORLD_TYPE` editor connection policy, and commands enabled. Editor sessions stay ephemeral (no normal player save/load, no dimension-move save) and start in `DEFAULT` internally with level/XP at zero. Editor movement defaults to flight + noclip (E up / Q down) through permissive abilities, and the editor UI is built from BDS-observed `EditorNetworkPacket` handshake/handshake-response packets.
  
  `EditorNetworkPacket` is decoded to an `editorNetwork` intent and handled by `EditorNetworkIntentHandler`, so editor logic stays protocol-agnostic. The `editorMode` client option sends `IsEditorMode`/`ClientEditorConnectionIntent`/`ClientIsEditorCapable` login flags. `Gametype.DEFAULT` (5) is now a valid gametype value. `getChatManager()` usages resolved through `server.getKernel().get(chatToken)`.

- [#4451](https://github.com/JSPrismarine/JSPrismarine/pull/4451) [`1de1ad0`](https://github.com/JSPrismarine/JSPrismarine/commit/1de1ad0224a74b1af284291ee17961720b800163) Thanks [@filiphsps](https://github.com/filiphsps)! - Handle Java `Client Tick End` packets through the input intent system, and define and handle
  configuration-phase ping/pong packets.

- [#4452](https://github.com/JSPrismarine/JSPrismarine/pull/4452) [`e3d7583`](https://github.com/JSPrismarine/JSPrismarine/commit/e3d7583addcf7721f2899446f0c75fdad71a9f47) Thanks [@filiphsps](https://github.com/filiphsps)! - Fix scriptc ahead-of-time compilation errors in `@jsprismarine/blocks`, `@jsprismarine/entities`, `@jsprismarine/items`, `@jsprismarine/prismarine`, `@jsprismarine/protocol`, and `@jsprismarine/script-host`. Replace `Object.entries` over typed records with `Object.keys` iteration, narrow `ComponentStates.holds` to a boolean return, return non-generic `JavaPacketHandler` from handler factories, type `JavaConnection.transport` as the `TransportConnection` interface, and extend `ScriptApiError` from `JSPrismarineError` instead of `Error`. The experimental `package:scriptc` CI build now uses `--optimization dev` and a persistent build cache so it completes on a hosted runner.

- [#4433](https://github.com/JSPrismarine/JSPrismarine/pull/4433) [`aef01cb`](https://github.com/JSPrismarine/JSPrismarine/commit/aef01cbc2bca4ba386dfcf2556df1044b53fc696) Thanks [@filiphsps](https://github.com/filiphsps)! - Bundles now open their screen and hold items. The item actor port performs `open-screen` instead of reporting it missing, `PlayerSession` shows a bundle's `minecraft:bundle_contents` as a virtual container, and `BedrockPresenter` announces it with `VirtualContainerOpenPacket` (protocol 2259 and up). The `bundle-holds-items` parity rows now pass.
- Updated dependencies [[`0aa5698`](https://github.com/JSPrismarine/JSPrismarine/commit/0aa5698a02e5a7658d886e301cf847003198bade), [`fcb3f9b`](https://github.com/JSPrismarine/JSPrismarine/commit/fcb3f9b83807c234db896ae21eb8e1f28c64c5c6), [`3551fdb`](https://github.com/JSPrismarine/JSPrismarine/commit/3551fdb1c4ca2723fc2579c9e6e6dbb2335c603f), [`25bcd2f`](https://github.com/JSPrismarine/JSPrismarine/commit/25bcd2f670ae7668caa7911ff4b019a26f3069f0), [`e3d7583`](https://github.com/JSPrismarine/JSPrismarine/commit/e3d7583addcf7721f2899446f0c75fdad71a9f47)]:
  - @jsprismarine/errors@0.30.3
  - @jsprismarine/binaryutils@0.30.3
  - @jsprismarine/blocks@0.30.3
  - @jsprismarine/content@0.30.3
  - @jsprismarine/items@0.30.3
  - @jsprismarine/math@0.30.3
  - @jsprismarine/minecraft@0.30.3
  - @jsprismarine/nbt@0.30.3
  - @jsprismarine/packs@0.30.3
  - @jsprismarine/recipes@0.30.3
  - @jsprismarine/text@0.30.3

## 0.30.2

### Patch Changes

- [#4426](https://github.com/JSPrismarine/JSPrismarine/pull/4426) [`444a018`](https://github.com/JSPrismarine/JSPrismarine/commit/444a018c65a8b6707144ed85bcbc71413cb7e066) Thanks [@enricoangelon](https://github.com/enricoangelon)! - `SubChunkPacket` and `LevelChunkPacket` size their stream before they write, so the terrain is copied into the packet once instead of again at every step the stream grows.

- [#4426](https://github.com/JSPrismarine/JSPrismarine/pull/4426) [`d7a8f3c`](https://github.com/JSPrismarine/JSPrismarine/commit/d7a8f3c99fd77c813fc8fd65dfead46ce0c79e85) Thanks [@enricoangelon](https://github.com/enricoangelon)! - Add `BatchCodec.decodeAdaptive`, which returns a batch's packets at once, and a promise only when a
  large compressed body inflates on zlib's thread pool.

- [#4426](https://github.com/JSPrismarine/JSPrismarine/pull/4426) [`238f646`](https://github.com/JSPrismarine/JSPrismarine/commit/238f64674cfe6333d2b9968b82afd74339b271b5) Thanks [@enricoangelon](https://github.com/enricoangelon)! - Decode `PlayerAuthInputPacket` into one payload. The item stack request is one versioned field of the definition, where two gated fields had to be split and folded again for every packet, and the field walker an AOT executable uses assigns a payload's fields. `PlayerAuthInputLayoutPayload` is gone with the split.

- [#4430](https://github.com/JSPrismarine/JSPrismarine/pull/4430) [`8750f75`](https://github.com/JSPrismarine/JSPrismarine/commit/8750f75cd9a1849f74173f24b475c9f8484659e7) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies
- Updated dependencies [[`7ed1a8d`](https://github.com/JSPrismarine/JSPrismarine/commit/7ed1a8d033c1564ead8f0b0f8e4bbaa817af2c8b), [`d697ebb`](https://github.com/JSPrismarine/JSPrismarine/commit/d697ebbede7467c1bf1368657ead5e473c428cf7), [`8750f75`](https://github.com/JSPrismarine/JSPrismarine/commit/8750f75cd9a1849f74173f24b475c9f8484659e7), [`d2916fb`](https://github.com/JSPrismarine/JSPrismarine/commit/d2916fbe75df6215a7b1e424231c1895000a4ce4), [`7cb528e`](https://github.com/JSPrismarine/JSPrismarine/commit/7cb528efa4c76dec0c3958d37a32cf310652e473), [`7dc5819`](https://github.com/JSPrismarine/JSPrismarine/commit/7dc581946ae559c0def5bcc090624b4ed2c2281a), [`00c9d64`](https://github.com/JSPrismarine/JSPrismarine/commit/00c9d6423c148fd17f386a55a83744fb6a365120), [`d22b5f8`](https://github.com/JSPrismarine/JSPrismarine/commit/d22b5f8eb1efd48687425b8e2670951da54a5c33), [`594b278`](https://github.com/JSPrismarine/JSPrismarine/commit/594b278207201984d4a84a809333852eda4f1e80), [`bce3d27`](https://github.com/JSPrismarine/JSPrismarine/commit/bce3d27557fc85b38df26f0432f076699ece308e), [`14fb771`](https://github.com/JSPrismarine/JSPrismarine/commit/14fb771ba314da4217e7e16cb632feab2322bc82), [`6230b6a`](https://github.com/JSPrismarine/JSPrismarine/commit/6230b6ad2d07d2dfca987fbee0d61dcb6ae7171a), [`97799d7`](https://github.com/JSPrismarine/JSPrismarine/commit/97799d7dc330d880b78763b616abd68a7b3275f0), [`cea2dbf`](https://github.com/JSPrismarine/JSPrismarine/commit/cea2dbf0270c0f6f7157b2db7d944c1ce7f3325b)]:
  - @jsprismarine/binaryutils@0.30.2
  - @jsprismarine/errors@0.30.2
  - @jsprismarine/blocks@0.30.2
  - @jsprismarine/content@0.30.2
  - @jsprismarine/items@0.30.2
  - @jsprismarine/math@0.30.2
  - @jsprismarine/minecraft@0.30.2
  - @jsprismarine/nbt@0.30.2
  - @jsprismarine/packs@0.30.2
  - @jsprismarine/recipes@0.30.2
  - @jsprismarine/text@0.30.2

## 0.30.1

### Patch Changes

- Updated dependencies []:
  - @jsprismarine/binaryutils@0.30.1
  - @jsprismarine/blocks@0.30.1
  - @jsprismarine/content@0.30.1
  - @jsprismarine/errors@0.30.1
  - @jsprismarine/items@0.30.1
  - @jsprismarine/math@0.30.1
  - @jsprismarine/minecraft@0.30.1
  - @jsprismarine/nbt@0.30.1
  - @jsprismarine/packs@0.30.1
  - @jsprismarine/recipes@0.30.1
  - @jsprismarine/text@0.30.1

## 0.30.0

### Patch Changes

- [#4404](https://github.com/JSPrismarine/JSPrismarine/pull/4404) [`d4f90c8`](https://github.com/JSPrismarine/JSPrismarine/commit/d4f90c8105d4c047ff4f8f288635e1543a11e0c1) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4411](https://github.com/JSPrismarine/JSPrismarine/pull/4411) [`165fbbe`](https://github.com/JSPrismarine/JSPrismarine/commit/165fbbec1b04ada7c1b783a1e69324b23ca9b6a3) Thanks [@filiphsps](https://github.com/filiphsps)! - Send a Java client a painting's variant as entity data, so it draws the picture the server chose instead of the first variant of its registry. The painting overlay now carries `jsprismarine:painting`, so the picture is saved and replicated with the entity.

- [#4387](https://github.com/JSPrismarine/JSPrismarine/pull/4387) [`01997e8`](https://github.com/JSPrismarine/JSPrismarine/commit/01997e838e8a3f5863081dfd25431f2a2db52bd4) Thanks [@filiphsps](https://github.com/filiphsps)! - Deflate Java Edition chunks, and any Java packet above 64 KiB, on libuv's thread pool instead of the server's main thread. `@jsprismarine/protocol/java/wire/compression` gains `compressFrameAsync`.

- [`1595597`](https://github.com/JSPrismarine/JSPrismarine/commit/1595597b51a605cc96aab54784eaf098a7e0e8da) Thanks [@filiphsps](https://github.com/filiphsps)! - feat(text): add rich hover/click events and content types
  
  Carry rich Java text components (click/hover events and keybind, score,
  selector and NBT content types) through the server's text module, the
  Bedrock presenters, the Java wire codec and the console.

- [#4393](https://github.com/JSPrismarine/JSPrismarine/pull/4393) [`9b99b2d`](https://github.com/JSPrismarine/JSPrismarine/commit/9b99b2d20eb101ce915d3a7946e24113ca96ba30) Thanks [@filiphsps](https://github.com/filiphsps)! - Add Java Edition text components with click and hover events, Bedrock conversion, an addon `text` module, and a clickable `/help` proof of concept.
- Updated dependencies [[`d4f90c8`](https://github.com/JSPrismarine/JSPrismarine/commit/d4f90c8105d4c047ff4f8f288635e1543a11e0c1), [`1595597`](https://github.com/JSPrismarine/JSPrismarine/commit/1595597b51a605cc96aab54784eaf098a7e0e8da), [`9b99b2d`](https://github.com/JSPrismarine/JSPrismarine/commit/9b99b2d20eb101ce915d3a7946e24113ca96ba30), [`d5caf35`](https://github.com/JSPrismarine/JSPrismarine/commit/d5caf3577e71f1fbccb91b73bbd18ac718965dc5), [`6678dd7`](https://github.com/JSPrismarine/JSPrismarine/commit/6678dd780052807929fa7f0e046b7a995193f1db)]:
  - @jsprismarine/binaryutils@0.30.0
  - @jsprismarine/blocks@0.30.0
  - @jsprismarine/content@0.30.0
  - @jsprismarine/errors@0.30.0
  - @jsprismarine/items@0.30.0
  - @jsprismarine/math@0.30.0
  - @jsprismarine/minecraft@0.30.0
  - @jsprismarine/nbt@0.30.0
  - @jsprismarine/packs@0.30.0
  - @jsprismarine/recipes@0.30.0
  - @jsprismarine/text@0.30.0

## 0.29.2

### Patch Changes

- [#4361](https://github.com/JSPrismarine/JSPrismarine/pull/4361) [`2a3bd3b`](https://github.com/JSPrismarine/JSPrismarine/commit/2a3bd3b8d42d7fcb35e827dffd89a0e9d73b46fa) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4378](https://github.com/JSPrismarine/JSPrismarine/pull/4378) [`a272d3e`](https://github.com/JSPrismarine/JSPrismarine/commit/a272d3ed6a5cbd14efb007f2623f26d9dcf08751) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies
- Updated dependencies [[`2a3bd3b`](https://github.com/JSPrismarine/JSPrismarine/commit/2a3bd3b8d42d7fcb35e827dffd89a0e9d73b46fa), [`a272d3e`](https://github.com/JSPrismarine/JSPrismarine/commit/a272d3ed6a5cbd14efb007f2623f26d9dcf08751)]:
  - @jsprismarine/binaryutils@0.29.2
  - @jsprismarine/blocks@0.29.2
  - @jsprismarine/content@0.29.2
  - @jsprismarine/errors@0.29.2
  - @jsprismarine/items@0.29.2
  - @jsprismarine/math@0.29.2
  - @jsprismarine/minecraft@0.29.2
  - @jsprismarine/nbt@0.29.2
  - @jsprismarine/packs@0.29.2
  - @jsprismarine/recipes@0.29.2

## 0.29.1

### Patch Changes

- Updated dependencies []:
  - @jsprismarine/binaryutils@0.29.1
  - @jsprismarine/blocks@0.29.1
  - @jsprismarine/content@0.29.1
  - @jsprismarine/errors@0.29.1
  - @jsprismarine/items@0.29.1
  - @jsprismarine/math@0.29.1
  - @jsprismarine/minecraft@0.29.1
  - @jsprismarine/nbt@0.29.1
  - @jsprismarine/packs@0.29.1
  - @jsprismarine/recipes@0.29.1

## 0.29.0

### Patch Changes

- [#4283](https://github.com/JSPrismarine/JSPrismarine/pull/4283) [`4f0b914`](https://github.com/JSPrismarine/JSPrismarine/commit/4f0b914a50b7e88af728cb3931f6708b02e3f664) Thanks [@filiphsps](https://github.com/filiphsps)! - `BatchCodec` refuses a batch holding more than `MAX_PACKETS_PER_BATCH` (812) packets with `BatchTooManyPackets`. The inflate ceiling capped a batch's bytes only, so about 16 KB of zlib split into 8 million packets before login. The new `maxPacketsPerBatch` option of `BatchCodec.compressed` and `BatchCodec.uncompressed` changes the limit, and `@jsprismarine/client` lifts it for the batches a server sends.

- [#4283](https://github.com/JSPrismarine/JSPrismarine/pull/4283) [`4f0b914`](https://github.com/JSPrismarine/JSPrismarine/commit/4f0b914a50b7e88af728cb3931f6708b02e3f664) Thanks [@filiphsps](https://github.com/filiphsps)! - `CommandOriginData` reads an origin named `constructor` or `__proto__` as an unknown origin, `Player`, instead of the member every object inherits under that name.

- [#4133](https://github.com/JSPrismarine/JSPrismarine/pull/4133) [`0baf0e9`](https://github.com/JSPrismarine/JSPrismarine/commit/0baf0e9730628cffea23ad29c0e92787762234b1) Thanks [@filiphsps](https://github.com/filiphsps)! - Handle `ServerboundCursorItemDragPacket`, which a protocol 2225 client sends when it starts or stops
  splitting a stack across slots by dragging. The server had no handler for it and logged a
  `prismarine-no-handler` error on every drag. The packet only marks the drag's ends, since the item
  moves arrive as item stack requests, so the handler logs it at debug level. The protocol package
  now exports the packet's module.

- [#4226](https://github.com/JSPrismarine/JSPrismarine/pull/4226) [`8981544`](https://github.com/JSPrismarine/JSPrismarine/commit/8981544a1c934d26a50971998ad827fb04620e1b) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4244](https://github.com/JSPrismarine/JSPrismarine/pull/4244) [`5c91d85`](https://github.com/JSPrismarine/JSPrismarine/commit/5c91d854e3f5f02af6838a04383ee93c03282983) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4336](https://github.com/JSPrismarine/JSPrismarine/pull/4336) [`07f9976`](https://github.com/JSPrismarine/JSPrismarine/commit/07f9976724ec64452e2a779db65863514000944a) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4327](https://github.com/JSPrismarine/JSPrismarine/pull/4327) [`307eafb`](https://github.com/JSPrismarine/JSPrismarine/commit/307eafb9363eeb861dc13be09cdd6ca23445d5e3) Thanks [@filiphsps](https://github.com/filiphsps)! - `/fillbiome <from> <to> <biome> [replace <filter>]` runs in Java's command tree. It sets the biome of every block of the region, up to the 32768 blocks `/fill` may change, refuses a corner not loaded or outside the world, a biome or tag the server does not have and a fill that changes nothing with Java's messages, and reports how many blocks changed. A Java client that holds a changed chunk is sent its biomes as `Chunk Biomes`, which `@jsprismarine/protocol` now defines with `encodeSectionBiomes` and `decodeSectionBiomes`, and a Bedrock client is sent the chunk again. `WorldCommandHost` has a `fillBiome` verb, and `SessionPresenter` a `showBiomes` call.

- [#4351](https://github.com/JSPrismarine/JSPrismarine/pull/4351) [`ea011ec`](https://github.com/JSPrismarine/JSPrismarine/commit/ea011ecb5b77665cb52be8da017ec2f5b7b9b4b1) Thanks [@filiphsps](https://github.com/filiphsps)! - Java 26.4 clients finish joining. The play `Login` and `Respawn` packets no longer write the seed and debug flag that 26.4 dropped from spawn info, which made `Login` nine bytes too long for the client.

- [`7861081`](https://github.com/JSPrismarine/JSPrismarine/commit/78610819ce27d9298aba41521ee55c6db13df1ed) Thanks [@filiphsps](https://github.com/filiphsps)! - Java 26.4 is now the default release, in place of 26.3, which stays pinned. A server with no `content-java-version` runs 26.4, and no Java preview is pinned. A server speaks Java 26.4 and 26.3 clients, newest first. `GENERATION_DATA_VERSION` is 5136 and `OLD_GENERATION_BELOW_DATA_VERSION` 5122, 26.4's, so chunks a 26.3 world saved blend into new terrain. The item component catalog registers 26.4's `minecraft:dispense_behavior`. A server loads the vanilla Bedrock behavior pack of the protocol its Java release pairs with, so one whose `content-java-version` is 26.3 runs 1.26.60's pack, protocol 2225, rather than the default's.

- [#4327](https://github.com/JSPrismarine/JSPrismarine/pull/4327) [`08b33fb`](https://github.com/JSPrismarine/JSPrismarine/commit/08b33fba514cf90864d65267f26227077ab6b5b7) Thanks [@filiphsps](https://github.com/filiphsps)! - A Java 26.4 client is sent a biome for every block of a chunk section, as 26.4 keeps them, rather than 26.3's 4 by 4 by 4 grid, which a 26.4 client misread in any section that held more than one biome. `biomesKind` takes the release's protocol number, and `JavaChunkTranslator` and `javaSectionKindsOf` take the release instead of its tables.

- [#4148](https://github.com/JSPrismarine/JSPrismarine/pull/4148) [`88704c0`](https://github.com/JSPrismarine/JSPrismarine/commit/88704c05f1120d909f209f8c9885b07030f4d6ab) Thanks [@filiphsps](https://github.com/filiphsps)! - Java Edition clients now see combat and the world's events. A blow flashes the entity it hit and plays its hurt sound, tilts a hurt player's camera toward it and pushes the player back. Java clients also see other players' arm swings, critical and magic critical hits, animals falling in love, and entering and leaving combat. In the world, a Java client sees block events such as a chest's lid, other players' block breaking, a zombie at a door, a villager's sparkles, explosions, sign text in chunks and when it changes, and the light a block change moves. The light engine reports the sections whose light changed through `takeChangedSections`, and the protocol package defines the Java packets these need. A Java chunk now carries its block entities, so the `JavaChunkHasBlockEntities` error is gone.

- [#4209](https://github.com/JSPrismarine/JSPrismarine/pull/4209) [`e5b0ba5`](https://github.com/JSPrismarine/JSPrismarine/commit/e5b0ba5d0f343a34a55ebc57082ed5079c72119e) Thanks [@filiphsps](https://github.com/filiphsps)! - Add the Java Edition dialog packets: `ShowDialog`, which carries a dialog by its registry id or written out as NBT, `ClearDialog` and the serverbound `CustomClickAction`, whose payload is read as an NBT compound.

- [#4327](https://github.com/JSPrismarine/JSPrismarine/pull/4327) [`1551073`](https://github.com/JSPrismarine/JSPrismarine/commit/1551073504d4784eaa86aa8c9798624666f9b6dc) Thanks [@filiphsps](https://github.com/filiphsps)! - An operator on a Java Edition client can lock the difficulty from the options screen. The lock goes in the new `difficulty-locked` setting in `config.json`, every Java client is shown it, and the options screen can no longer change a locked difficulty, though `/difficulty` still can. `SessionPresenter.showDifficulty` now takes whether the difficulty is locked, and the protocol package defines Java's `Lock Difficulty` packet.

- [#4155](https://github.com/JSPrismarine/JSPrismarine/pull/4155) [`f1fd5c6`](https://github.com/JSPrismarine/JSPrismarine/commit/f1fd5c67f7f5a10875d75f20837484538feec9a3) Thanks [@filiphsps](https://github.com/filiphsps)! - Java Edition clients hear sounds that follow an entity, and `/playsound` and `/stopsound`. A goat horn and a trident's riptide play from the player, so a Java client that holds the player hears the sound move with it. `/playsound`, `/stopsound` and the scripts' `stopSound` now reach Java clients, which they skipped before. An item behavior's `play-sound` action can name the entity its sound `follows` and the player whose client plays it itself (`madeBy`). The protocol package defines `Stop Sound`.

- [#4158](https://github.com/JSPrismarine/JSPrismarine/pull/4158) [`ebb0706`](https://github.com/JSPrismarine/JSPrismarine/commit/ebb0706119e8f705d611d5e1c60d4d2244246d65) Thanks [@filiphsps](https://github.com/filiphsps)! - Java Edition clients are told the game events vanilla sends them: a lost respawn point, which the client now words itself, the ding when the player's arrow hits another player, a pufferfish's sting, an elder guardian's curse, and changes to the `doImmediateRespawn` and `doLimitedCrafting` rules. A Bedrock client is still told its home bed was missing or obstructed as before.

- [#4283](https://github.com/JSPrismarine/JSPrismarine/pull/4283) [`d61e74a`](https://github.com/JSPrismarine/JSPrismarine/commit/d61e74a7a52e6f205e1a51245ae65ab1a699410e) Thanks [@filiphsps](https://github.com/filiphsps)! - A Java connection that has not reached its configuration 30 seconds after connecting is closed, and one still logging in is told `multiplayer.disconnect.slow_login`, as vanilla tells it. `JavaFrameReader` keeps a partial frame's chunks and joins them once, when the frame's last byte arrives, instead of copying the whole partial frame on every read.

- [#4163](https://github.com/JSPrismarine/JSPrismarine/pull/4163) [`6c758f9`](https://github.com/JSPrismarine/JSPrismarine/commit/6c758f9c82bb57e485b66e8a1f094d3a55465ec4) Thanks [@filiphsps](https://github.com/filiphsps)! - Java Edition clients see the maps they carry. A filled map's stack carries its `minecraft:map_id`, and the pixels and markers a carried map fills in reach a Java client as `Map Data`. The protocol package defines `Map Data` and the map decoration type registry, and an item stack reads and writes `minecraft:map_id`.

- [#4159](https://github.com/JSPrismarine/JSPrismarine/pull/4159) [`bf3615f`](https://github.com/JSPrismarine/JSPrismarine/commit/bf3615f891d86ffc7ddcb40d6afe4fadc455d23c) Thanks [@filiphsps](https://github.com/filiphsps)! - Adds Java's `Open Horse Screen` packet, which opens a mount's inventory screen.

- [#4283](https://github.com/JSPrismarine/JSPrismarine/pull/4283) [`6fc6daa`](https://github.com/JSPrismarine/JSPrismarine/commit/6fc6daa97dde3575de26f08ee98cdab9f06b7176) Thanks [@filiphsps](https://github.com/filiphsps)! - Big-endian NBT, Java Edition's, writes and reads strings as Java's modified UTF-8, and so do the Java text components the protocol writes. An emoji in a chat message used to go out as standard UTF-8, which every Java client failed to decode. Bedrock's little-endian NBT keeps standard UTF-8. The new `@jsprismarine/nbt/mutf8` export holds the encoder and decoder, and a malformed string throws `MalformedModifiedUtf8`.

- [#4218](https://github.com/JSPrismarine/JSPrismarine/pull/4218) [`b97f9b6`](https://github.com/JSPrismarine/JSPrismarine/commit/b97f9b69ee7571cc2fae30e6a083bb19f4270682) Thanks [@filiphsps](https://github.com/filiphsps)! - A Java Edition client on the preview release is sent the command tree, written in 26.4's argument types and suggestion providers, so it completes commands as it types them. `javaCommandArgumentAt` in `@jsprismarine/protocol/java/packet/commandNodes` turns a 26.3 parser into the release's, a node's `suggestions` is now an object with the provider's `type`, and `writesJavaCommandTree` is removed since every release's tree is written. The protocol package defines 26.4's `Commands (configuration)` and `Add Entity Velocity`, and each release's tables carry its command suggestion types and context key sets. A preview connection's recipe book, advancement icons and statistics use the preview's ids, and a server running the preview checks scoreboard criteria against the preview's registries and prints chat in its English.

- [#4194](https://github.com/JSPrismarine/JSPrismarine/pull/4194) [`eac2cb6`](https://github.com/JSPrismarine/JSPrismarine/commit/eac2cb6416fc9cef76e5bef2b6216511981f9e05) Thanks [@filiphsps](https://github.com/filiphsps)! - A Java Edition client on the pinned preview release can join a server whose `content-java-version` names the preview. The protocol package exports the preview as `JAVA_PREVIEW_RELEASE`, gives every `JavaProtocol` its release's block states, configuration and registries as `tables`, and encodes each packet with the tables of the connection's release. It defines the 26.4 login, whose X25519 key exchange `deriveJavaSessionKeys` in `@jsprismarine/protocol/java/javaIdentity` derives, and gates the layouts 26.4 changed. A server running the preview speaks the preview alone and shows each connection the world in its own release's ids, and `JavaClient` joins it when given the preview as its `protocol`.

- [#4159](https://github.com/JSPrismarine/JSPrismarine/pull/4159) [`f27ff8b`](https://github.com/JSPrismarine/JSPrismarine/commit/f27ff8b9c7a886dda0b025942cba8396b1b9f851) Thanks [@filiphsps](https://github.com/filiphsps)! - Defines Java Edition's `Link Entities` (`set_entity_link`) and `Look At` (`player_look_at`) packets, with `JavaEntityAnchor` for the point of an entity a look starts from or aims at.

- [#4160](https://github.com/JSPrismarine/JSPrismarine/pull/4160) [`9e135ab`](https://github.com/JSPrismarine/JSPrismarine/commit/9e135abf2b8cd956f7038fbb55a081cdddb1f885) Thanks [@filiphsps](https://github.com/filiphsps)! - A Java Edition client that watched a falling block land is sent the block it became as `Add Transient Block`, as vanilla does, so the block shows with no gap between the falling entity going and the block update arriving.

- [#4327](https://github.com/JSPrismarine/JSPrismarine/pull/4327) [`b332952`](https://github.com/JSPrismarine/JSPrismarine/commit/b3329529781356b1e3510d163ed21c0c8d15647a) Thanks [@filiphsps](https://github.com/filiphsps)! - Add Java Edition's world border packets to `@jsprismarine/protocol/java/packet/play`: `InitializeBorder`, `SetBorderCenter`, `SetBorderLerpSize`, `SetBorderSize`, `SetBorderWarningDelay` and `SetBorderWarningDistance`.

- [#4184](https://github.com/JSPrismarine/JSPrismarine/pull/4184) [`229e452`](https://github.com/JSPrismarine/JSPrismarine/commit/229e452fc66daf93069ca97078bf953dc3c3d637) Thanks [@filiphsps](https://github.com/filiphsps)! - `collisionShapeOf` now reads a `minecraft:collision_box` with its x axis mirrored, as Bedrock draws it, so a pack block's step lies on the half of the cell the client shows. A box with `origin: [0, 8, -8]` and `size: [8, 8, 8]` spans x 0 to 0.5, not 0.5 to 1. `cornersOfBox` and `boxOfCorners`, new exports, hold that conversion, and the protocol's block properties and the vanilla overlay generator use them too. The vanilla overlay's asymmetric collision boxes, such as stairs, are regenerated with the same mirrored x origin, so the shapes `collisionShapeOf` returns for vanilla blocks do not change.

- [#4283](https://github.com/JSPrismarine/JSPrismarine/pull/4283) [`6fc6daa`](https://github.com/JSPrismarine/JSPrismarine/commit/6fc6daa97dde3575de26f08ee98cdab9f06b7176) Thanks [@filiphsps](https://github.com/filiphsps)! - The NBT reader refuses compounds and lists nested more than 512 levels deep, the root included, with `NestedTooDeep`, as Java does; nested lists used to overflow the stack. It charges its allocation budget for each list element and string, and the new `NBTStreamReader.PEER_ALLOCATION_LIMIT` (2 MiB) budget applies to every NBT compound the protocol reads off the network, so a list of millions of empty compounds no longer allocates gigabytes. `NBTTagCompound.readFromStream` takes the budget as an optional last argument. Readers of data on disk keep no budget. A `StructureTemplateDataResponsePacket` template is read against a larger budget, sized for the two block index layers of a 64 × 384 × 64 structure plus the 2 MiB, so a full-size structure still decodes. A varint list of ints or longs no longer needs four or eight bytes of input per element, since a small varint value takes one; such lists used to fail with `ExpectedIntList` or `ExpectedLongList`.

- [#4240](https://github.com/JSPrismarine/JSPrismarine/pull/4240) [`e6820d7`](https://github.com/JSPrismarine/JSPrismarine/commit/e6820d730694721befac876a3654223c54b78903) Thanks [@filiphsps](https://github.com/filiphsps)! - `NetworkStructure` takes the stream type its subclass reads and writes as a type parameter, `NetworkStructure<S extends BinaryStream = NetworkBinaryStream>`. The fourteen structures that only use fixed-width fields, such as `SubChunkPos`, `PrimitiveShapeData`, `CameraPreset` and `UUID`, extend `NetworkStructure<BinaryStream>`, so their methods match the base signature instead of widening it. The static `deserialize` takes the stream the class's own `deserialize` reads: `SubChunkPos.deserialize` accepts a plain `BinaryStream`, and `Vec3.deserialize` still requires a `NetworkBinaryStream`.

- [#4354](https://github.com/JSPrismarine/JSPrismarine/pull/4354) [`cd85d63`](https://github.com/JSPrismarine/JSPrismarine/commit/cd85d6349a839c740dbfb8744ae119131c6bcaf9) Thanks [@filiphsps](https://github.com/filiphsps)! - A named sound plays once again. `PlaySoundPacket` defaulted its `loopCount` to -1, which a Bedrock client from 1.26.50 on reads as "loop forever", so a chest's opening sound, `/playsound` and every other named sound the server played kept repeating. The default is now 0, which plays the sound once, as the Script API's `loopCount` documents.

- [`88a30d9`](https://github.com/JSPrismarine/JSPrismarine/commit/88a30d9c5f7e4e73b685ca16ae6982faf328495e) Thanks [@filiphsps](https://github.com/filiphsps)! - Protocol 2259 is Minecraft 1.26.70, a release rather than a preview. Its pin moves to Bedrock Dedicated Server 1.26.70.3, `ProtocolVersions.v2259` drops `preview`, and `wire/versions/v2259` no longer exports `preview`. `newestRelease` is now 2259, so the server advertises 1.26.70 and accepts it alone under the default `protocol-window` of 1, and `@jsprismarine/client` announces 2259 unless told otherwise. The world's tables still come from the default capture, 2225: `@jsprismarine/bedrock-data/sources` exports `defaultProtocolVersion`, and the server's canonical item table follows it rather than the newest release. A 1.26.70 session is sent its own block states: `@jsprismarine/minecraft` exports the 2259 block catalog at `generated/v2259/block-schemas`, and a state 1.26.70 added, such as a repeater's `locked` or the scaffolding's `bottom`, takes its default. A `Bot` takes a `protocolVersion` to speak. A Java preview now pairs with the newest pinned Bedrock protocol, so the 26.4 preview keeps its 2259 pair.

- [`86a7818`](https://github.com/JSPrismarine/JSPrismarine/commit/86a7818cf871ea3037fdc6bdc7bed6c91d6e050a) Thanks [@filiphsps](https://github.com/filiphsps)! - `buildBlockProperties` writes a block's definition as BDS 1.26.70.3 does: a collision box carries the empty `shape` and the `useVoxelShapes` flag that server adds, `minecraft:destructible_by_mining` reads the `base_time_to_destroy` that 1.26.70's vanilla blocks write, and `minecraft:vibration_properties` stays on the server.

- [#4151](https://github.com/JSPrismarine/JSPrismarine/pull/4151) [`b257cd3`](https://github.com/JSPrismarine/JSPrismarine/commit/b257cd358d5982e4c16b019c5aab6afd085af385) Thanks [@filiphsps](https://github.com/filiphsps)! - Export `rotationByteOf` from `bedrock/wire/definitions/movement`: the byte an angle in degrees goes on the wire as in the movement packets, so a caller can tell whether two angles reach a client as the same one.

- [#4283](https://github.com/JSPrismarine/JSPrismarine/pull/4283) [`4f0b914`](https://github.com/JSPrismarine/JSPrismarine/commit/4f0b914a50b7e88af728cb3931f6708b02e3f664) Thanks [@filiphsps](https://github.com/filiphsps)! - `snappyDecompress` refuses a block whose declared length is more than its input could expand to with `SnappyLengthPastInput`, before allocating the output. Six bytes could make it allocate 16 MiB.

- [#4208](https://github.com/JSPrismarine/JSPrismarine/pull/4208) [`6a1b72b`](https://github.com/JSPrismarine/JSPrismarine/commit/6a1b72b36a1641e60adbd1eb9248bf000043a0f9) Thanks [@filiphsps](https://github.com/filiphsps)! - `readPacketHeader` reads a Bedrock packet's id and both sub-client ids without decoding its body, and `withSubClientIds` gives an encoded packet other sub-client ids, for a server that encodes a packet once and sends it to several split screen players.

- [#4283](https://github.com/JSPrismarine/JSPrismarine/pull/4283) [`4f0b914`](https://github.com/JSPrismarine/JSPrismarine/commit/4f0b914a50b7e88af728cb3931f6708b02e3f664) Thanks [@filiphsps](https://github.com/filiphsps)! - `SubChunkRequestPacket` refuses more than `MAX_SUB_CHUNK_OFFSETS` offsets with `TooManySubChunkOffsets`: the sub chunks a client at the largest render distance can see. The server answered every offset a client listed, however many.
- Updated dependencies [[`e264e60`](https://github.com/JSPrismarine/JSPrismarine/commit/e264e608eecb359ed1a4b5990aa72cdc5ab4d3a7), [`111234b`](https://github.com/JSPrismarine/JSPrismarine/commit/111234b4b12f1d8d1b991e95b04f69efaeb00953), [`4838996`](https://github.com/JSPrismarine/JSPrismarine/commit/483899631d88e6f632b8e4e07fa3951e7022a476), [`8f769bd`](https://github.com/JSPrismarine/JSPrismarine/commit/8f769bdefde93a5338b44553152b8f2138324bbe), [`3912f39`](https://github.com/JSPrismarine/JSPrismarine/commit/3912f399e55c4911e2f6d53a8cad47c8caeae608), [`4f0b914`](https://github.com/JSPrismarine/JSPrismarine/commit/4f0b914a50b7e88af728cb3931f6708b02e3f664), [`327f1db`](https://github.com/JSPrismarine/JSPrismarine/commit/327f1db7daa77aed4c1bdf0caf6fdbba3942fc44), [`1439759`](https://github.com/JSPrismarine/JSPrismarine/commit/1439759cd4bed675390d2b734607875a180e4795), [`91d34f4`](https://github.com/JSPrismarine/JSPrismarine/commit/91d34f42811ba4b76cf4dcb57676eefcca673491), [`20aa87d`](https://github.com/JSPrismarine/JSPrismarine/commit/20aa87d950023bb2432b773e836e8f0bb1a97a3a), [`febd73b`](https://github.com/JSPrismarine/JSPrismarine/commit/febd73b8d3305583da41c7305f8a45f4a939142d), [`8981544`](https://github.com/JSPrismarine/JSPrismarine/commit/8981544a1c934d26a50971998ad827fb04620e1b), [`5c91d85`](https://github.com/JSPrismarine/JSPrismarine/commit/5c91d854e3f5f02af6838a04383ee93c03282983), [`07f9976`](https://github.com/JSPrismarine/JSPrismarine/commit/07f9976724ec64452e2a779db65863514000944a), [`83b1083`](https://github.com/JSPrismarine/JSPrismarine/commit/83b108347d1e9ec424a1fb187be4422b723137e1), [`ac62541`](https://github.com/JSPrismarine/JSPrismarine/commit/ac6254155379d0ca7fd7f5f2b94d3fc7b9d10fd9), [`0cf249a`](https://github.com/JSPrismarine/JSPrismarine/commit/0cf249ade4ba38006e290d012ab9838e67bd12c6), [`fa6c726`](https://github.com/JSPrismarine/JSPrismarine/commit/fa6c72690a030e9abc8dbb00746fdca413431f10), [`1fedd5a`](https://github.com/JSPrismarine/JSPrismarine/commit/1fedd5a7175863a13db24896d849e06d1bbbcd1f), [`becb393`](https://github.com/JSPrismarine/JSPrismarine/commit/becb39334042887974d32de6d59e5e5d2e77104f), [`6b54271`](https://github.com/JSPrismarine/JSPrismarine/commit/6b54271357d6ee006ad0a40cc60504475d39ce10), [`7861081`](https://github.com/JSPrismarine/JSPrismarine/commit/78610819ce27d9298aba41521ee55c6db13df1ed), [`88704c0`](https://github.com/JSPrismarine/JSPrismarine/commit/88704c05f1120d909f209f8c9885b07030f4d6ab), [`6fc6daa`](https://github.com/JSPrismarine/JSPrismarine/commit/6fc6daa97dde3575de26f08ee98cdab9f06b7176), [`eac2cb6`](https://github.com/JSPrismarine/JSPrismarine/commit/eac2cb6416fc9cef76e5bef2b6216511981f9e05), [`26d9871`](https://github.com/JSPrismarine/JSPrismarine/commit/26d9871cf1085f43e148725391db9d97f3abcca1), [`20f6d53`](https://github.com/JSPrismarine/JSPrismarine/commit/20f6d5323e19f3a98a8f756ab13f566a7fe70991), [`d54e12a`](https://github.com/JSPrismarine/JSPrismarine/commit/d54e12a1713acb99aa0d5857365c03de4f483c53), [`a98d139`](https://github.com/JSPrismarine/JSPrismarine/commit/a98d1393c4878e7c6cb9d515314242bc60dd5c99), [`265e278`](https://github.com/JSPrismarine/JSPrismarine/commit/265e278f67766eb924de47bed86809fd96cbe019), [`229e452`](https://github.com/JSPrismarine/JSPrismarine/commit/229e452fc66daf93069ca97078bf953dc3c3d637), [`6fc6daa`](https://github.com/JSPrismarine/JSPrismarine/commit/6fc6daa97dde3575de26f08ee98cdab9f06b7176), [`ea92b48`](https://github.com/JSPrismarine/JSPrismarine/commit/ea92b48c5e11d51eeb51ebdcddee705abeb7d3d9), [`f41f29b`](https://github.com/JSPrismarine/JSPrismarine/commit/f41f29bc33b2f9f06d7b8b08ad605d9e973cd6fa), [`88a30d9`](https://github.com/JSPrismarine/JSPrismarine/commit/88a30d9c5f7e4e73b685ca16ae6982faf328495e), [`74160e3`](https://github.com/JSPrismarine/JSPrismarine/commit/74160e3e3d9e3ba38b7930433abdea6d26303fee), [`083e733`](https://github.com/JSPrismarine/JSPrismarine/commit/083e73324616d95b458f20abc7d4504011723a48), [`e6d1c50`](https://github.com/JSPrismarine/JSPrismarine/commit/e6d1c504bbf9c7469f49cab2b9678a142f23e6cc), [`5481fc2`](https://github.com/JSPrismarine/JSPrismarine/commit/5481fc25e29b2358ee99509f178e683f49452384), [`4f0b914`](https://github.com/JSPrismarine/JSPrismarine/commit/4f0b914a50b7e88af728cb3931f6708b02e3f664), [`6c1fce8`](https://github.com/JSPrismarine/JSPrismarine/commit/6c1fce8f8c695394c6ee1f7f89e0e48e566a9604), [`df93504`](https://github.com/JSPrismarine/JSPrismarine/commit/df93504b01b52ad4e8b0e4f9e8832651b569cec3), [`bc974d1`](https://github.com/JSPrismarine/JSPrismarine/commit/bc974d1fccfcf9d577807b63735036cf0cd5b0a6), [`4f0b914`](https://github.com/JSPrismarine/JSPrismarine/commit/4f0b914a50b7e88af728cb3931f6708b02e3f664), [`865110f`](https://github.com/JSPrismarine/JSPrismarine/commit/865110f25603658fac6a2b7d0658ccf0ea6511a3)]:
  - @jsprismarine/errors@0.29.0
  - @jsprismarine/blocks@0.29.0
  - @jsprismarine/items@0.29.0
  - @jsprismarine/binaryutils@0.29.0
  - @jsprismarine/content@0.29.0
  - @jsprismarine/math@0.29.0
  - @jsprismarine/minecraft@0.29.0
  - @jsprismarine/nbt@0.29.0
  - @jsprismarine/packs@0.29.0
  - @jsprismarine/recipes@0.29.0

## 0.28.0

### Minor Changes

- [#4059](https://github.com/JSPrismarine/JSPrismarine/pull/4059) [`8147ec4`](https://github.com/JSPrismarine/JSPrismarine/commit/8147ec421cfdb62ddf6411977c1a827b134e4c88) Thanks [@filiphsps](https://github.com/filiphsps)! - The Java presenter now looks up every `Set Entity Metadata` field by the entity's Java type in `ENTITY_DATA`, so it no longer sends a field to a type that does not have it. An entity that Java does not treat as living gets no health and no death event when it dies. `JavaEntityDataIndex` is removed: look fields up with `ENTITY_DATA.fieldOf` instead. `javaEntityDataOf` and `javaSkinPartsOf` now take the Java type the entity was shown as.

- [#4129](https://github.com/JSPrismarine/JSPrismarine/pull/4129) [`ff32c84`](https://github.com/JSPrismarine/JSPrismarine/commit/ff32c840106b8965c23d44721559b31caae05c21) Thanks [@filiphsps](https://github.com/filiphsps)! - Adds Java's `Set Passengers` packet, which tells a client who rides an entity.

- [#4129](https://github.com/JSPrismarine/JSPrismarine/pull/4129) [`067d243`](https://github.com/JSPrismarine/JSPrismarine/commit/067d2438f518eb0b2deacd93a7907ee12d5ae51b) Thanks [@filiphsps](https://github.com/filiphsps)! - Adds Java's `Move Vehicle` packets, both ways, and `Paddle Boat`.

### Patch Changes

- [#3983](https://github.com/JSPrismarine/JSPrismarine/pull/3983) [`3ed14b2`](https://github.com/JSPrismarine/JSPrismarine/commit/3ed14b290c296fd1616df14f0f1a34cc613a13c7) Thanks [@filiphsps](https://github.com/filiphsps)! - Java Edition players hear the world. A mob's hurt, death and ambient calls, a block placed or broken, and every sound the server plays by name reach a Java client as `Sound Effect`, in the category Java plays them in. The server names each sound by Java's own data: an entity's event by its type where Java's sound registry has it, else the sound its class returns, so a mooshroom moos as a cow; a block's by its Java sound type, at the volume and pitch Java plays it; and a Bedrock sound definition, such as `random.chestopen`, by the Java event that plays it.
  
  Bedrock players hear a mob's ambient call again. The sound an entity file's `play_sound`, `spawn_sound`, `angry_sound` or interaction `play_sounds` names, such as `ambient`, `mad` or `milk`, is a level sound event, and now plays as the entity's own, which a Bedrock client voices by the entity's type, instead of as a sound definition of that name, which no client has. A Bedrock client is no longer sent a hurt level sound event beside each blow, which no pinned Bedrock Dedicated Server sends: the client plays an actor's hurt sound with the hurt animation.
  
  `@jsprismarine/bedrock-data` exports `java_sounds`, the block sound types and living entities' sounds dumped from the pinned Java server jar. `@jsprismarine/mapping/soundMapping` exports `bedrockSoundToJava`. `@jsprismarine/minecraft` exports `levelSoundEventOf`, which looks a level sound event up by its name. `@jsprismarine/protocol` defines Java's `Sound` and `SoundEntity` packets and `JAVA_SOUND_SOURCES`. The server's `SessionPresenter` gains `playSound`.

- [#4083](https://github.com/JSPrismarine/JSPrismarine/pull/4083) [`74e0721`](https://github.com/JSPrismarine/JSPrismarine/commit/74e072161043957ea48677cff648779ffe8b23d1) Thanks [@filiphsps](https://github.com/filiphsps)! - Add Java's `Set Beacon` packet, which carries the effects a player chose on a beacon's screen, and keep the two effect ids of Bedrock's `BEACON_PAYMENT` request action as `primaryEffect` and `secondaryEffect` instead of dropping them.

- [#3999](https://github.com/JSPrismarine/JSPrismarine/pull/3999) [`b195a6a`](https://github.com/JSPrismarine/JSPrismarine/commit/b195a6ad225881ee1f231276eeaea8c70ee82121) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency glob to v14.0.7

- [#4006](https://github.com/JSPrismarine/JSPrismarine/pull/4006) [`07bd99a`](https://github.com/JSPrismarine/JSPrismarine/commit/07bd99a858b4eeb5dfa12716ed86713f43c85122) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency glob to v15

- [#4069](https://github.com/JSPrismarine/JSPrismarine/pull/4069) [`bc4383c`](https://github.com/JSPrismarine/JSPrismarine/commit/bc4383c0c8ccf265fa6625f9a7c67182fdf600b2) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency vite to v8.4.1

- [#4105](https://github.com/JSPrismarine/JSPrismarine/pull/4105) [`033f06c`](https://github.com/JSPrismarine/JSPrismarine/commit/033f06c2980b3a82d767a41420c59019b71b50ef) Thanks [@filiphsps](https://github.com/filiphsps)! - Let a player who may run `/difficulty` change the difficulty from their settings or options screen. Bedrock's `SetDifficulty` and Java's `Change Difficulty` decode into one `setDifficulty` intent, whose handler sets the difficulty and shows it to every player, as Java's `handleChangeDifficulty` does. Before, Bedrock's request was always refused, though `/difficulty` and the management protocol had changed the difficulty at run time for a while. `/difficulty`, the management protocol and the intent now share one `changeDifficulty`.

- [#4048](https://github.com/JSPrismarine/JSPrismarine/pull/4048) [`91b53a3`](https://github.com/JSPrismarine/JSPrismarine/commit/91b53a398f90baf2b65edb42fcac15de50e42330) Thanks [@filiphsps](https://github.com/filiphsps)! - Respawning the ender dragon no longer digs a hole down to the void around each pillar it rebuilds. The reset clears only the space around the pillar's top, as Java does. The rebuild still clears the pillar's square above the main island's usual surface height, as Java's does, so the island's ground stays but a block built there beside a pillar goes. The dragon now growls while the respawn prepares and summons, heard from the exit portal, and the pillar blasts make a sound. End crystal beams now show on Java clients. On Bedrock, a crystal whose beam is cleared stops drawing it. `JavaEntityDataIndex` gains `EndCrystalBeamTarget`, and a named sound can carry an audience radius.

- [#4026](https://github.com/JSPrismarine/JSPrismarine/pull/4026) [`fa47206`](https://github.com/JSPrismarine/JSPrismarine/commit/fa4720654f19cf57903965c324997661448e9cb3) Thanks [@filiphsps](https://github.com/filiphsps)! - Add Java's `Animate` packet, the animation a client plays on an entity, with `JavaAnimation` naming its actions: a sleeper waking up, a critical hit and a magic critical hit.

- [#4083](https://github.com/JSPrismarine/JSPrismarine/pull/4083) [`b933199`](https://github.com/JSPrismarine/JSPrismarine/commit/b93319986746d0163bb105982854aa68fafa48b8) Thanks [@filiphsps](https://github.com/filiphsps)! - Read and write `minecraft:bundle_contents` in a Java `Slot`: the stacks a bundle holds, newest first, as item stack templates. A client's slot whose component holds a stack with a component the codec does not read now skips that component by its length instead of refusing the slot.

- [#4100](https://github.com/JSPrismarine/JSPrismarine/pull/4100) [`8a83a5a`](https://github.com/JSPrismarine/JSPrismarine/commit/8a83a5a873f46cd7d4a3aa8ec94706a8be96fa6f) Thanks [@filiphsps](https://github.com/filiphsps)! - Read Java's `Change Game Mode`, the F3+F4 game mode switcher, as the `changeGameMode` intent Bedrock's game mode dropdown decodes into. A player who may run `/gamemode` gets the picked mode, and anyone else is shown their own mode back.

- [`1fc595a`](https://github.com/JSPrismarine/JSPrismarine/commit/1fc595a3b32528ce6ff12a7016c725700076029c) Thanks [@filiphsps](https://github.com/filiphsps)! - Add Java's serverbound `Click Container Button` packet, which a client sends when it presses one of a window's buttons, such as an enchanting table's rows.

- [#4055](https://github.com/JSPrismarine/JSPrismarine/pull/4055) [`7a8ae5a`](https://github.com/JSPrismarine/JSPrismarine/commit/7a8ae5ab4869aeb957a561ab5b698c334c249bde) Thanks [@filiphsps](https://github.com/filiphsps)! - A Java Edition slot carries `minecraft:container`, so a Java client sees what a container item holds, such as a chest picked with its data or a full shulker box. The server writes the slots up to the last one that holds something, as vanilla does, and reads the component back from a creative client's stack. `ShownStack` gains `contents`. A container item of more than 256 slots throws `JavaContainerTooManySlots`, whether read or written.

- [#4118](https://github.com/JSPrismarine/JSPrismarine/pull/4118) [`cd38f75`](https://github.com/JSPrismarine/JSPrismarine/commit/cd38f75612eca05886bedd691d24dafb779f62e2) Thanks [@filiphsps](https://github.com/filiphsps)! - Show a Java client its own status effects, with their icons and the time they have left, and its attributes: its speed with Speed, Slowness and the sprint applied as Java's modifiers, its maximum health, knockback resistance and luck. A player's effects go through the presenter's new `showStatusEffect` for both editions, and `showAttributes` takes the effects and sprint beside the attributes, so `PlayerSession` no longer builds a Bedrock effect packet itself.

- [#4059](https://github.com/JSPrismarine/JSPrismarine/pull/4059) [`99ef285`](https://github.com/JSPrismarine/JSPrismarine/commit/99ef28558888be01d48f8e2955425fc12ef918fe) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `ENTITY_DATA` to `@jsprismarine/protocol/java/versions/newest`, which gives the index and serializer of each synced field of each Java entity type, read from the release's server jar. Look up a field by type and Java name, such as `ENTITY_DATA.fieldOf('minecraft:zombie_villager', 'ZombieVillager.DATA_VILLAGER_DATA')`. The same field sits at different indices on different types.

- [#4052](https://github.com/JSPrismarine/JSPrismarine/pull/4052) [`d872d9f`](https://github.com/JSPrismarine/JSPrismarine/commit/d872d9f8b4fe5f36e17d1fe5694f2d277f7ad2e1) Thanks [@filiphsps](https://github.com/filiphsps)! - Write and read Java's `BOOLEAN` and `OPTIONAL_UNSIGNED_INT` entity data, name a firework rocket's three entity data indices and `JavaEntityEvent.FireworksExplode`, and export `MovementEffectPacket` at `@jsprismarine/protocol/bedrock/packet/MovementEffectPacket`.

- [#4083](https://github.com/JSPrismarine/JSPrismarine/pull/4083) [`0c5b6f8`](https://github.com/JSPrismarine/JSPrismarine/commit/0c5b6f86c4334a7c3ffd16055b8de95fb94de198) Thanks [@filiphsps](https://github.com/filiphsps)! - Add the Java Edition `Set Player Inventory Slot` (`play/clientbound/set_player_inventory`) and `Change Container Slot State` (`play/serverbound/container_slot_state_changed`) packet layouts.

- [#3988](https://github.com/JSPrismarine/JSPrismarine/pull/3988) [`cde9319`](https://github.com/JSPrismarine/JSPrismarine/commit/cde931958e8ed6f9db01744c8ea49be3fe588ece) Thanks [@filiphsps](https://github.com/filiphsps)! - Add Java's clientbound `Merchant Offers` and serverbound `Select Trade` packets, and the `itemCost` field type a trade's price is written with.

- [#4104](https://github.com/JSPrismarine/JSPrismarine/pull/4104) [`2d25e54`](https://github.com/JSPrismarine/JSPrismarine/commit/2d25e54ce2195ef214d6855768a1b506f2df67ec) Thanks [@filiphsps](https://github.com/filiphsps)! - Show a Java client its own abilities with `Player Abilities`: whether it may fly, is flying, builds instantly and is invulnerable, from its game mode as Bedrock's `UpdateAbilities` reads it. Its double tap of jump decodes into the `setFlying` intent, so a Java player in creative starts and stops flying the way a Bedrock player does, and the server puts a refused flight right.

- [#4099](https://github.com/JSPrismarine/JSPrismarine/pull/4099) [`b85d0c2`](https://github.com/JSPrismarine/JSPrismarine/commit/b85d0c28adc36d680514dc774caf81cd1367942d) Thanks [@filiphsps](https://github.com/filiphsps)! - Read Java's `Punch` packet, which a Java client sends with every left click, as the `animate` intent's swing, so other players see a Java player swing its arm and plugins hear `playerSwing` for it.

- [#4083](https://github.com/JSPrismarine/JSPrismarine/pull/4083) [`b0777c9`](https://github.com/JSPrismarine/JSPrismarine/commit/b0777c9ab7aef40a48ce90e7d94633302ee4a1fb) Thanks [@filiphsps](https://github.com/filiphsps)! - Add the Java Edition recipe book packets: `Update Recipes`, `Recipe Book Add`, `Recipe Book Remove`, `Recipe Book Settings`, `Place Ghost Recipe`, `Place Recipe` and `Recipe Book Seen Recipe`, with codecs for the slot and recipe displays a book entry draws (`java/packet/recipeDisplay`). The 26.3 registry tables gain the recipe display, slot display and recipe book category registries those packets name entries of.

- [`304af96`](https://github.com/JSPrismarine/JSPrismarine/commit/304af9605f3d0a6a7675c33849bd5d54e0cca92a) Thanks [@filiphsps](https://github.com/filiphsps)! - Add Java's serverbound `Rename Item` packet, which a client sends as a player types a name into an anvil's field.

- [#4083](https://github.com/JSPrismarine/JSPrismarine/pull/4083) [`e588b7a`](https://github.com/JSPrismarine/JSPrismarine/commit/e588b7a8946d01591c20321972464ca35a9721f4) Thanks [@filiphsps](https://github.com/filiphsps)! - Define Java's `Bundle Item Selected` packet as `SelectBundleItem`: the slot of the open window and the place in the bundle of the stack the player picked, or -1 for none.

- [#4026](https://github.com/JSPrismarine/JSPrismarine/pull/4026) [`0d8b250`](https://github.com/JSPrismarine/JSPrismarine/commit/0d8b250ca8d2b50ab6e12c8930bd906ee5b34a74) Thanks [@filiphsps](https://github.com/filiphsps)! - Read and write a Java entity's optional block position in `Set Entity Metadata`, under the `OptionalBlockPos` serializer. `JavaEntityDataIndex.LivingEntitySleepingPos` is the index of the bed a living entity lies in.

- [#4103](https://github.com/JSPrismarine/JSPrismarine/pull/4103) [`9fbd4df`](https://github.com/JSPrismarine/JSPrismarine/commit/9fbd4dfd2b166934c0a06b39893253cbeb048c7f) Thanks [@filiphsps](https://github.com/filiphsps)! - Java text components carry a translation's `fallback`, the text a client shows when it does not have the key, and read it back.

- [#3990](https://github.com/JSPrismarine/JSPrismarine/pull/3990) [`711f3d9`](https://github.com/JSPrismarine/JSPrismarine/commit/711f3d91b00e7ef38d88ca0da67aa485bd29996f) Thanks [@filiphsps](https://github.com/filiphsps)! - Read and write a Java villager's data in `Set Entity Metadata`: its type, profession and level under the `VillagerData` serializer, at `JavaEntityDataIndex.VillagerData`. `VILLAGER_PROFESSIONS` and `VILLAGER_TYPES` name the ids it carries.

- [#4067](https://github.com/JSPrismarine/JSPrismarine/pull/4067) [`124c13a`](https://github.com/JSPrismarine/JSPrismarine/commit/124c13a195bb98eeb8f94b88608111c2937a44a2) Thanks [@filiphsps](https://github.com/filiphsps)! - `ItemStackRequest` reads a Bedrock loom's `CraftLoom` action with its pattern code and number of crafts, as `patternId` and `repetitions`, and a Java item stack carries `minecraft:banner_patterns`, each layer's pattern by its registry entry and its dye by `DyeColor` id. `@jsprismarine/mapping` adds `bedrockBannerPatternToJava`, the inverse of `javaBannerPatternToBedrock`, and `javaDyeColorAt`, the inverse of `javaDyeColorIndexOf`.

- [#4026](https://github.com/JSPrismarine/JSPrismarine/pull/4026) [`bf31f0f`](https://github.com/JSPrismarine/JSPrismarine/commit/bf31f0f0062f28848c8a13a7ab34c0fca2f582a8) Thanks [@filiphsps](https://github.com/filiphsps)! - Export `SetTimePacket` and `SyncWorldClocksPacket` by their own paths.

- [#4101](https://github.com/JSPrismarine/JSPrismarine/pull/4101) [`fabd254`](https://github.com/JSPrismarine/JSPrismarine/commit/fabd2549c060a90fb75a72511ddec21c3a2d8d7e) Thanks [@filiphsps](https://github.com/filiphsps)! - Read Java's `Update Sign` as the `editSign` intent, and decode Bedrock's `BlockActorData` into it instead of handling it. The intent's faces are optional, and `editSignText` keeps the text of a face left out, since a Java client sends only the face it edited.

- [#4031](https://github.com/JSPrismarine/JSPrismarine/pull/4031) [`1e721ba`](https://github.com/JSPrismarine/JSPrismarine/commit/1e721bad16d81578792815157d8f7a07a9e6d5ac) Thanks [@filiphsps](https://github.com/filiphsps)! - A player under Speed or Slowness is sent its `minecraft:movement` with the effect applied, and a `MovementSpeed` or `MovementSlowdown` modifier for each, worked out in 32-bit floats as each pinned Bedrock Dedicated Server sends it. The server keeps the base value, and sends the movement again whenever either effect is given, changed or taken away ([#4016](https://github.com/JSPrismarine/JSPrismarine/issues/4016)).
  
  `Attribute` carries the modifiers an `AttributeData` lists: the constructor takes `modifiers`, `getModifiers` returns them, and `networkSerialize` and `networkDeserialize` write and read them instead of an empty list. The client's exchange scenarios add `speed-and-slowness`.

- [#4057](https://github.com/JSPrismarine/JSPrismarine/pull/4057) [`0a1f483`](https://github.com/JSPrismarine/JSPrismarine/commit/0a1f4836908d6a333c0640bbbabd99c43419d55b) Thanks [@filiphsps](https://github.com/filiphsps)! - A Java client no longer disconnects with "Invalid entity data item type for field 19" when a zombie villager comes into view. The server sent a zombie villager's villager data at a villager's index, where a zombie villager keeps its conversion flag; it now sends it at index 20, and sends no villager data for other entity types. `JavaEntityDataIndex` gains `ZombieVillagerData`.
- Updated dependencies [[`3ed14b2`](https://github.com/JSPrismarine/JSPrismarine/commit/3ed14b290c296fd1616df14f0f1a34cc613a13c7), [`63d4ae2`](https://github.com/JSPrismarine/JSPrismarine/commit/63d4ae27607c1fc9a77e8ee93183eafb737ec190), [`5cb97e9`](https://github.com/JSPrismarine/JSPrismarine/commit/5cb97e94daa518c076694e1ab589169f36de40a7), [`5046e12`](https://github.com/JSPrismarine/JSPrismarine/commit/5046e12946c4f780ce498e685cd9ed799a27d98b), [`068721f`](https://github.com/JSPrismarine/JSPrismarine/commit/068721f3e0d1cf1a8a2d2f56dc75e11e06de089d), [`0f2c186`](https://github.com/JSPrismarine/JSPrismarine/commit/0f2c186a19d9c08ec9ae99b551cb07dfde10bdb2), [`b7b311a`](https://github.com/JSPrismarine/JSPrismarine/commit/b7b311a2c1a3e9692b30fd5fe5ea1694be6a1ad5), [`789ca10`](https://github.com/JSPrismarine/JSPrismarine/commit/789ca10470d301077f848df04bc8700fcd7b88d3), [`b195a6a`](https://github.com/JSPrismarine/JSPrismarine/commit/b195a6ad225881ee1f231276eeaea8c70ee82121), [`07bd99a`](https://github.com/JSPrismarine/JSPrismarine/commit/07bd99a858b4eeb5dfa12716ed86713f43c85122), [`bc4383c`](https://github.com/JSPrismarine/JSPrismarine/commit/bc4383c0c8ccf265fa6625f9a7c67182fdf600b2), [`6321e33`](https://github.com/JSPrismarine/JSPrismarine/commit/6321e33e192dd76c2b6ad589abf9dd78dbbdc68f), [`b8681e4`](https://github.com/JSPrismarine/JSPrismarine/commit/b8681e4290a79cf2c169096c9bd1fa4a9fe05c61), [`65161af`](https://github.com/JSPrismarine/JSPrismarine/commit/65161af0f2b1cbbded9e3ac987f837e142f7ef44), [`34e12d5`](https://github.com/JSPrismarine/JSPrismarine/commit/34e12d5c2666427a3cf59c9cdf810859299ab220), [`60fad86`](https://github.com/JSPrismarine/JSPrismarine/commit/60fad86dd3be58db4ece7f8c79b706f0f0fc54f2), [`4c72ab2`](https://github.com/JSPrismarine/JSPrismarine/commit/4c72ab2b990c3b819c6560ce1a2c3902cb223ca9), [`c993aa5`](https://github.com/JSPrismarine/JSPrismarine/commit/c993aa5e940a8cbdbd1fe51716144a26a5e8dbf2), [`9c630dd`](https://github.com/JSPrismarine/JSPrismarine/commit/9c630dd15d9d69d64553d61d44f6f3d8315c4413), [`8b57cda`](https://github.com/JSPrismarine/JSPrismarine/commit/8b57cdae9d6948ce80fbcc512faa1c520e70e0c7), [`7a8ae5a`](https://github.com/JSPrismarine/JSPrismarine/commit/7a8ae5ab4869aeb957a561ab5b698c334c249bde), [`9dab689`](https://github.com/JSPrismarine/JSPrismarine/commit/9dab68982804727e5e467b148cd60dc6e788adb6), [`89ae12e`](https://github.com/JSPrismarine/JSPrismarine/commit/89ae12e4bc77970f3f6233731659db7bb1b94454), [`27a77f1`](https://github.com/JSPrismarine/JSPrismarine/commit/27a77f17540c5a5529c8a8501ac91f69f589885b), [`ce95c84`](https://github.com/JSPrismarine/JSPrismarine/commit/ce95c84e5d7ac22345deb7f9cc95246b5a3960cc), [`b3cfe3e`](https://github.com/JSPrismarine/JSPrismarine/commit/b3cfe3ecaf42867c622c362741f09b29adbc8956), [`6357ccc`](https://github.com/JSPrismarine/JSPrismarine/commit/6357ccca90d94cfad984c27c8f7e7ccb40c03cdc), [`3644077`](https://github.com/JSPrismarine/JSPrismarine/commit/3644077e99595d53a6a47381a3c889e12013687a)]:
  - @jsprismarine/minecraft@0.28.0
  - @jsprismarine/blocks@0.28.0
  - @jsprismarine/binaryutils@0.28.0
  - @jsprismarine/content@0.28.0
  - @jsprismarine/errors@0.28.0
  - @jsprismarine/items@0.28.0
  - @jsprismarine/math@0.28.0
  - @jsprismarine/nbt@0.28.0
  - @jsprismarine/packs@0.28.0
  - @jsprismarine/recipes@0.28.0

## 0.27.0

### Minor Changes

- [#3828](https://github.com/JSPrismarine/JSPrismarine/pull/3828) [`fe4031e`](https://github.com/JSPrismarine/JSPrismarine/commit/fe4031ed26211ecc141d48eb74a52f6720ec9fa6) Thanks [@filiphsps](https://github.com/filiphsps)! - `buildCraftingData` writes each cooking recipe as a shapeless entry of one ingredient under its station's tag (`furnace`, `blast_furnace`, `smoker`, `campfire` or `soul_campfire`), one entry per station and input item, as the Bedrock Dedicated Server does. A client reads these entries to know what a furnace's input slot takes, so shift-clicking raw iron or any other cookable stack now puts it in the furnace. The `furnace` list and the `FurnaceRecipeEntry` type are removed from the protocol package, and the `furnaceRecipes` count is removed from `ContentPayloadReport`.

- [#3824](https://github.com/JSPrismarine/JSPrismarine/pull/3824) [`28dd8cb`](https://github.com/JSPrismarine/JSPrismarine/commit/28dd8cb856314f902ed2ba9fdc0eb065d9b6798f) Thanks [@filiphsps](https://github.com/filiphsps)! - Add Java Edition's `TakeItemEntity` and `SetExperience` packets to `@jsprismarine/protocol/java/packet/play`. `Set Entity Metadata` now carries item stacks, as `JavaEntityDataSerializer.ItemStack`, and `JavaEntityDataIndex` names an item entity's stack and an experience orb's value.
  
  Breaking: `JavaEntityDataEntry` is now a union, and its `value` is a `JavaItemStack | null` for the item stack serializer. Code that reads `value` as a number has to check `serializer` first.

- [`68a0e1b`](https://github.com/JSPrismarine/JSPrismarine/commit/68a0e1b820981bab5d69830066d824ca937e1021) Thanks [@filiphsps](https://github.com/filiphsps)! - Java Edition packets are now `definePacket` definitions, as Bedrock's are, and name their packet by phase, direction and Mojang's name instead of by number. Each release's generated table gives the number, so `encodeJavaPacket`, `decodeJavaPacket` and the new `javaPacketId` take the release the connection speaks, and `NEWEST_JAVA_RELEASE` carries its packet ids. `defineJavaPacket` takes a `phase/direction/name` path in place of an id.

- [#3881](https://github.com/JSPrismarine/JSPrismarine/pull/3881) [`c35144a`](https://github.com/JSPrismarine/JSPrismarine/commit/c35144acb33d5b1a6237c523595df8674e349a0f) Thanks [@filiphsps](https://github.com/filiphsps)! - Java Edition slots carry data components. `JavaItemStack` moved from `@jsprismarine/protocol/java/packet/play` to `@jsprismarine/protocol/java/packet/itemStack`, with `components` and `removed` for the patch a stack sets: its damage, names, lore, enchantments, item model, custom model data, cooldown and food among them, and the `consumable`, `tool` and `equippable` components a client predicts eating, mining and wearing from, whose codecs `@jsprismarine/protocol/java/packet/itemBehavior` holds. A client's slot skips the components it has no codec for. `ProtocolWireErrors.JavaItemComponentsUnread` is replaced by `JavaItemComponentUnread`, which names the component, and `JavaRegistryEntryUnknown` reports a component type or enchantment the release lacks.

- [#3808](https://github.com/JSPrismarine/JSPrismarine/pull/3808) [`b3b5c78`](https://github.com/JSPrismarine/JSPrismarine/commit/b3b5c78ecb06c17026791d40b32beaf22ea45615) Thanks [@filiphsps](https://github.com/filiphsps)! - A pack's blocks are numbered the way a Bedrock Dedicated Server numbers them. `buildBlockProperties` takes a `fromPacks` option that ignores each block's `internal_vanilla_data` and numbers every block from 10000, as that server does for a pack's blocks, and the server's join payloads set it. A pack can no longer move its blocks onto a vanilla block's id or past the item ids the registry can carry. `blockItemRuntimeId` now wraps an item id past the int16 range the way that server does. `buildItemRegistry` gives no item to a block whose item id another item already has, and lists it in a new `unnumberedBlocks` result. An invented item's id now skips every id already in use. The server's startup line counts the blocks left without an item.

- [#3802](https://github.com/JSPrismarine/JSPrismarine/pull/3802) [`aa920be`](https://github.com/JSPrismarine/JSPrismarine/commit/aa920beaf6a2c993005cc25181e28e097955239c) Thanks [@filiphsps](https://github.com/filiphsps)! - A vanilla Bedrock client can join a server whose addon adds blocks. The item registry now carries an item for every block that `StartGame` declares and that has no item of its own, numbered `255 - block_id` as a Bedrock Dedicated Server numbers it. Before this, the client closed on the resource pack loading screen. `buildItemRegistry` takes the declared blocks as a new `blocks` option, `buildBlockProperties` returns the `block_id` each block got, and `blockItemRuntimeId` is exported.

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

- [#3889](https://github.com/JSPrismarine/JSPrismarine/pull/3889) [`c836dac`](https://github.com/JSPrismarine/JSPrismarine/commit/c836dac76a41e697fb7c8d1594224cdaf5cdbece) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `appendBiomeDefinitions` to `@jsprismarine/protocol/bedrock/packet/BiomeDefinitionListPacket`. It adds biome entries to a captured `BiomeDefinitionList` payload, interning their names and tags in the string list, and writes the same bytes BDS 1.26.60.6 sends for a behavior pack's biomes. A payload entry with chunk generation data throws `ProtocolCodecErrors.BiomeChunkGenerationDataUnsupported`.

- [#3837](https://github.com/JSPrismarine/JSPrismarine/pull/3837) [`0f1eb3f`](https://github.com/JSPrismarine/JSPrismarine/commit/0f1eb3fa1dad48e5026873495ab499e4c00ab45c) Thanks [@filiphsps](https://github.com/filiphsps)! - A block pick, an entity pick and a lectern page turn are intents, which both editions decode into: Bedrock's `BlockPickRequest`, `ActorPickRequest` and `LecternUpdate`, and Java's `Pick Item From Block` and `Pick Item From Entity`, which the protocol package now defines. `PickBlockHandler`, `PickEntityHandler` and `TurnLecternPageHandler` under `input/handlers/` replace the three Bedrock packet handlers. An entity pick names the actor by runtime id and is dropped when the player was never shown that actor. Picking still only logs, as before.

- [#3804](https://github.com/JSPrismarine/JSPrismarine/pull/3804) [`307dd94`](https://github.com/JSPrismarine/JSPrismarine/commit/307dd9470ec76c787218175d980494c9e01bb840) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `CommandDataFlags` to `bedrock/wire/structures/CommandData`, with `NOT_CHEAT` (`0x80`): the bit a Bedrock Dedicated Server sets on a command a client may send in a world with cheats off.

- [#3831](https://github.com/JSPrismarine/JSPrismarine/pull/3831) [`6f393de`](https://github.com/JSPrismarine/JSPrismarine/commit/6f393de049a0fe6e7a5a579dfcf78b30e6c845d0) Thanks [@filiphsps](https://github.com/filiphsps)! - Export the data-driven UI packets (`ClientboundDataStorePacket`, `ClientboundDataDrivenUIShowScreenPacket`, `ClientboundDataDrivenUICloseScreenPacket`, `ServerboundDataStorePacket` and `ServerboundDataDrivenScreenClosedPacket`), `DataStoreUpdate` and the wire gates as subpaths.

- [#3743](https://github.com/JSPrismarine/JSPrismarine/pull/3743) [`ddbf63c`](https://github.com/JSPrismarine/JSPrismarine/commit/ddbf63cd7d5c971e4ef224f11c72f5227acc5816) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#3758](https://github.com/JSPrismarine/JSPrismarine/pull/3758) [`f71822e`](https://github.com/JSPrismarine/JSPrismarine/commit/f71822e9a631edf44c55b8fbe70dfc9a728e78cc) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#3854](https://github.com/JSPrismarine/JSPrismarine/pull/3854) [`601fb0c`](https://github.com/JSPrismarine/JSPrismarine/commit/601fb0c48b05b83dd9ee708c332a4d38fc8af2f2) Thanks [@filiphsps](https://github.com/filiphsps)! - A form's answer, a book and quill edit and a command block's or a command block minecart's edit are intents, run by `AnswerFormHandler`, `EditBookHandler`, `EditCommandBlockHandler` and `EditCommandMinecartHandler` under `input/handlers/`. Bedrock's `BookEdit` and `CommandBlockUpdate` packets decode into them, replacing their packet handlers, and a Java client's `Edit Book`, `Set Command Block` and `Set Command Minecart` decode into the same ones, which the protocol package now defines. `CommandBlockEdit`'s `customName`, `tickDelay` and `executeOnFirstTick` and `MinecartCommandEdit`'s `customName` are optional, and an edit that leaves one out keeps the block's or the cart's own, since a Java client's screen sends none of them.

- [#3929](https://github.com/JSPrismarine/JSPrismarine/pull/3929) [`67ad90b`](https://github.com/JSPrismarine/JSPrismarine/commit/67ad90b5d1d3275064cd961bf916b523465afacf) Thanks [@filiphsps](https://github.com/filiphsps)! - A Java client is shown an item cooldown, such as a shield's after an axe disables it, with `Set Cooldown`. `SessionPresenter` gains `showItemCooldown`, which Bedrock's presenter answers with `PlayerStartItemCooldown`, and the shield and the script API's `startItemCooldown` send through it. `@jsprismarine/protocol` defines Java's `Cooldown` packet.

- [#3845](https://github.com/JSPrismarine/JSPrismarine/pull/3845) [`b7a8ed5`](https://github.com/JSPrismarine/JSPrismarine/commit/b7a8ed5021cec984a41d17ca2f7f3ebf793bfa24) Thanks [@filiphsps](https://github.com/filiphsps)! - A Java player can hit mobs and players and use the item in hand at nothing or on a mob, as a Bedrock player can. Both editions decode their packets into the same intents: Bedrock's `InventoryTransaction` bodies and Java's `Use Item`, `Attack`, `Interact` and `Player Action` release become `useItem`, `attackEntity`, `interactEntity` and `releaseItem`, run by handlers under `input/handlers/`, and a Bedrock block use is the `useItemOnBlock` intent Java's already was. The protocol package defines `Use Item`, `Attack` and `Interact`, and an `lpVec3` field type for Java's packed low-precision vector.

- [#3922](https://github.com/JSPrismarine/JSPrismarine/pull/3922) [`3f3af95`](https://github.com/JSPrismarine/JSPrismarine/commit/3f3af95bcbd463f042fe84084270819f0be3ae1a) Thanks [@filiphsps](https://github.com/filiphsps)! - Add the Java `Set Block Destroy Stage` and `Update Attributes` packets, and the `minecraft:attribute` registry they name attributes from.

- [#3781](https://github.com/JSPrismarine/JSPrismarine/pull/3781) [`7756f1c`](https://github.com/JSPrismarine/JSPrismarine/commit/7756f1c349bb40b381252a231d6fd4b6518ae997) Thanks [@filiphsps](https://github.com/filiphsps)! - Add Java Edition's `Boss Event` packet (`BossEvent` in `@jsprismarine/protocol/java/packet/play`), which adds, removes and updates a boss bar, with its operations, colors, overlays and flags. Reading an operation that Java 26.3 does not define throws `JavaBossEventOperationUnknown`.

- [#3913](https://github.com/JSPrismarine/JSPrismarine/pull/3913) [`0e5b22c`](https://github.com/JSPrismarine/JSPrismarine/commit/0e5b22c636b959aa8453001dba1ec21ea2ff713a) Thanks [@filiphsps](https://github.com/filiphsps)! - Java Edition's secure chat packets have layouts: `Player Session`, `Message Acknowledgment`, `Signed Chat Command`, `Player Chat Message`, `Disguised Chat Message`, `Delete Message`, and `Player Info Update` sharing players' chat sessions as `PlayerInfoInitializeChat`.

- [#3913](https://github.com/JSPrismarine/JSPrismarine/pull/3913) [`fb0d529`](https://github.com/JSPrismarine/JSPrismarine/commit/fb0d52964af39a3c6c5584d2b9e80f080556e4a3) Thanks [@filiphsps](https://github.com/filiphsps)! - Java Edition's `Commands`, `Command Suggestions Request`, `Command Suggestions Response` and `Custom Chat Completions` packets have layouts, and `java/packet/commandNodes` writes and reads the command tree's nodes with each argument parser's properties. `java/versions/newest` exports `COMMAND_ARGUMENT_TYPES`, the release's argument parsers by id.

- [#3920](https://github.com/JSPrismarine/JSPrismarine/pull/3920) [`6f3e633`](https://github.com/JSPrismarine/JSPrismarine/commit/6f3e63315b67c32c85277f78e85823827f0e712e) Thanks [@filiphsps](https://github.com/filiphsps)! - Roll the credits for a Java player who first leaves the End through its exit portal, and bring them to their spawn once the credits end. They used to stay in the portal. `@jsprismarine/protocol` exports the `WIN_GAME` `Game Event` number.

- [#3919](https://github.com/JSPrismarine/JSPrismarine/pull/3919) [`0c693f1`](https://github.com/JSPrismarine/JSPrismarine/commit/0c693f1a06c619effafebbdd098434fdb03ba3b2) Thanks [@filiphsps](https://github.com/filiphsps)! - Adds the Java `EntityEvent` packet with the `JavaEntityEvent` ids for a death and the puff of smoke that ends it, the `Float` entity data serializer and `JavaEntityDataIndex.LivingEntityHealth`.

- [#3947](https://github.com/JSPrismarine/JSPrismarine/pull/3947) [`e738619`](https://github.com/JSPrismarine/JSPrismarine/commit/e7386193e311e332e78232b745374f84a5a3b050) Thanks [@filiphsps](https://github.com/filiphsps)! - A Java player opens a furnace, a blast furnace or a smoker and watches its flame and its arrow move. A click in their screens moves nothing yet. `@jsprismarine/protocol` defines Java's `Set Container Property`.

- [#3913](https://github.com/JSPrismarine/JSPrismarine/pull/3913) [`d427087`](https://github.com/JSPrismarine/JSPrismarine/commit/d427087033fd94e064ea12effeb807aa662828dd) Thanks [@filiphsps](https://github.com/filiphsps)! - Java Edition's `Game Rule Values` and `Set Game Rule` packets have layouts.

- [#3798](https://github.com/JSPrismarine/JSPrismarine/pull/3798) [`832bd7b`](https://github.com/JSPrismarine/JSPrismarine/commit/832bd7b2e1237f1cc98622cdcb1c21a3a6d37503) Thanks [@filiphsps](https://github.com/filiphsps)! - Add Java Edition's title, scoreboard and tab list game mode packets to `@jsprismarine/protocol/java/packet/play`:
  
  - `SetTitleText`, `SetSubtitleText`, `SetActionBarText`, `SetTitlesAnimation` and `ClearTitles`.
  - `SetObjective`, `SetDisplayObjective`, `SetScore` and `ResetScore`, with the blank and fixed number formats.
  - `PlayerInfoUpdateGameMode`, a `Player Info Update` that carries each player's game mode.
  
  Reading an objective method that Java 26.3 does not define throws `JavaObjectiveMethodUnknown`. Reading the styled number format, which this server does not read, throws `JavaNumberFormatUnread`.

- [#3779](https://github.com/JSPrismarine/JSPrismarine/pull/3779) [`cbb1544`](https://github.com/JSPrismarine/JSPrismarine/commit/cbb1544aefe806a236b467c2f04a350ba2dae8ae) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `@jsprismarine/protocol/java/versions/newest`, which exports the newest Java release's block states, registries, configuration and English under the names each release's own modules use, so code that serves Java clients names no release. `dump:java-protocol` now writes every module of a release, captures its configuration phase and regenerates `javaReleases.ts` and `newest.ts` from the releases it finds. Each Java packet definition names the vanilla codec it copies with `@javaSource`, so a new Java release's changed layouts show up in the `java.transcriptions` parity family.

- [#3805](https://github.com/JSPrismarine/JSPrismarine/pull/3805) [`fb8b5ff`](https://github.com/JSPrismarine/JSPrismarine/commit/fb8b5ff02f653b533596761a0bb33eb9aa5e3a45) Thanks [@filiphsps](https://github.com/filiphsps)! - `@jsprismarine/protocol/java/javaIdentity` gives `offlineUuid`, the UUID an offline-mode server gives a name, and `serverHash`, the hash a client and a server each send Mojang's session server, so both ends of a Java login compute them in one place.
  
  `brandOf` in `@jsprismarine/protocol/java/packet/configuration` reads a `minecraft:brand` payload, as `brandPayload` writes it.

- [#3913](https://github.com/JSPrismarine/JSPrismarine/pull/3913) [`49d3dfe`](https://github.com/JSPrismarine/JSPrismarine/commit/49d3dfe92043e9b898dea9cab420c01225746934) Thanks [@filiphsps](https://github.com/filiphsps)! - Java Edition's `Award Statistics`, `Update Advancements`, `Select Advancements Tab` and `Seen Advancements` packets have layouts, and `java/packet/itemStack` exports `itemStackTemplate`, the never-empty stack an advancement's icon carries.

- [#3865](https://github.com/JSPrismarine/JSPrismarine/pull/3865) [`6f7d621`](https://github.com/JSPrismarine/JSPrismarine/commit/6f7d621d364ec15674a5e37acc7d4c5d816cd68b) Thanks [@filiphsps](https://github.com/filiphsps)! - `JavaRelease` carries `resourcePackFormat`, the resource pack format a client of the release reads, as its jar's `version.json` gives it: `[97, 1]` for Java 26.3.

- [#3867](https://github.com/JSPrismarine/JSPrismarine/pull/3867) [`de2af71`](https://github.com/JSPrismarine/JSPrismarine/commit/de2af71d8beb5e046d3f5d07f72c7e7efda32994) Thanks [@filiphsps](https://github.com/filiphsps)! - Add the Java Edition resource pack packets for both phases: `Add Resource Pack`, `Remove Resource Pack` and `Resource Pack Response`, with `JavaResourcePackAction` and `isTerminalResourcePackAction` for the client's answers.

- [#3810](https://github.com/JSPrismarine/JSPrismarine/pull/3810) [`e9c2cd9`](https://github.com/JSPrismarine/JSPrismarine/commit/e9c2cd9bdbf83410eed9835d3dbde0b0e26efd73) Thanks [@filiphsps](https://github.com/filiphsps)! - Add Java Edition's client settings, keep-alive and plugin message packets for the configuration phase to `@jsprismarine/protocol/java/packet/configuration`, with the `JavaChatVisibility`, `JavaMainHand` and `JavaParticleStatus` enums. Add `PlayClientInformation`, `PlayServerboundPluginMessage`, `PlayPingRequest`, `PlayPongResponse`, `ServerData` and `PlayTransfer` to `@jsprismarine/protocol/java/packet/play`.

- [#3909](https://github.com/JSPrismarine/JSPrismarine/pull/3909) [`5b2e879`](https://github.com/JSPrismarine/JSPrismarine/commit/5b2e8790d9c1a1e42225d379635c1230f1bf1873) Thanks [@filiphsps](https://github.com/filiphsps)! - `JavaEntityDataIndex.PlayerModeCustomisation` is entity data index 16, where a Java player's skin parts go: the cape, jacket, sleeves, trouser legs and hat.

- [#3932](https://github.com/JSPrismarine/JSPrismarine/pull/3932) [`5ea8cb6`](https://github.com/JSPrismarine/JSPrismarine/commit/5ea8cb61f8cf5cf43b1cd6b26d60654c6200e766) Thanks [@filiphsps](https://github.com/filiphsps)! - A Java player opens a chest, a barrel, an ender chest, a shulker box, a hopper, a dispenser or a dropper and sees what it holds above their own inventory, and the server closes the window when they do. A click in a window moves nothing yet: the server answers it with the window as it holds it, so the client puts back what it predicted. `SessionPresenter.openContainer` takes the player's inventory as a third argument. `@jsprismarine/protocol` defines Java's `Open Screen`, `Close Container` in both directions, `Click Container` and `Set Cursor Item`, and generates the `MENUS` registry.

- [#3800](https://github.com/JSPrismarine/JSPrismarine/pull/3800) [`a84c67e`](https://github.com/JSPrismarine/JSPrismarine/commit/a84c67ee26588484835371597123eddb73d91b64) Thanks [@filiphsps](https://github.com/filiphsps)! - Add Java Edition's world state packets to `@jsprismarine/protocol/java/packet/play`: `SetTime` with its world clocks, `SetDefaultSpawnPosition`, `ChangeDifficulty`, `ForgetLevelChunk`, `SetChunkCacheRadius`, `SetSimulationDistance`, `TickingState` and `TickingStep`, and the `Game Event` numbers for rain and thunder.

- [#3840](https://github.com/JSPrismarine/JSPrismarine/pull/3840) [`3a37b9f`](https://github.com/JSPrismarine/JSPrismarine/commit/3a37b9f8ca21e04478d2f8a099b25844b1858cba) Thanks [@filiphsps](https://github.com/filiphsps)! - Export `LegacyTelemetryEventPacket` as `@jsprismarine/protocol/bedrock/packet/LegacyTelemetryEventPacket`.

- [#3754](https://github.com/JSPrismarine/JSPrismarine/pull/3754) [`9bc0e3f`](https://github.com/JSPrismarine/JSPrismarine/commit/9bc0e3f68870d53e00f2509416c1a4901311ea1c) Thanks [@filiphsps](https://github.com/filiphsps)! - Java Edition players' sprinting, sneaking and jumps now count as Bedrock players' do. Other players see them crouch and sprint, a jump tires them, and scripts hear their jump and sneak buttons through `playerButtonInput`. Both editions now report a move, a jump, a sprint, a sneak, a flight and getting into or out of bed as the same intents, run by one handler each. `@jsprismarine/protocol` adds the Java `Player Command` and `Player Input` packets.

- [#3889](https://github.com/JSPrismarine/JSPrismarine/pull/3889) [`9c50058`](https://github.com/JSPrismarine/JSPrismarine/commit/9c50058fda934215cd0dd084f215c2b5dba4d695) Thanks [@filiphsps](https://github.com/filiphsps)! - Write a pack block's `StartGame` block properties as BDS 1.26.60.6 does: each trait in its own shape, with every state of `minecraft:placement_direction` and `minecraft:placement_position` named and `minecraft:connection` as the int 1, `bone_visibility` written as `"true"` or `"false"` as a float, `blockTags` in name order, a collision box's x axis mirrored from the file's, and `minecraft:item_visual` sent as its own geometry and material instances. The Sift's slabs, stairs, fences and portal now reach the client as BDS sends them.

- [#3834](https://github.com/JSPrismarine/JSPrismarine/pull/3834) [`f4e9715`](https://github.com/JSPrismarine/JSPrismarine/commit/f4e9715448f756eb1af6384f4fe2a11854e0aa62) Thanks [@filiphsps](https://github.com/filiphsps)! - List a behavior pack's blocks and items in the creative menu. A block or item whose `description.menu_category` names a category other than `none` now gets a `CreativeContentPacket` entry, filed as the pinned Bedrock Dedicated Server files it: a `minecraft:` group joins that vanilla heading, any other group opens a heading of its own, and an entry with no group joins the last nameless heading of its tab. A pack item's registry entry now carries the `creative_category` and `creative_group` its file declares. An item catalog group named in the `minecraft` namespace, such as `minecraft:itemGroup.name.planks`, now joins that vanilla heading instead of opening a new one. `@jsprismarine/protocol` adds `withPackMenuPlacements` and `creativeGroupName`, and a creative catalog entry can carry a `block_runtime_id`.

- [#3868](https://github.com/JSPrismarine/JSPrismarine/pull/3868) [`33398ea`](https://github.com/JSPrismarine/JSPrismarine/commit/33398eab50aa3271f53d9bb2676efc190fac7e3b) Thanks [@filiphsps](https://github.com/filiphsps)! - The scoreboard raises a player's score for the statistics and criteria Java raises it for. `minecraft.custom:minecraft.play_time`, `total_world_time`, `time_since_death`, `sneak_time` and `time_since_rest` count up each tick. A death counts toward `deaths` and `deathCount`, and a player's kill toward `totalKillCount`, `playerKillCount`, `player_kills`, `mob_kills`, `minecraft.killed:<entity>` and `minecraft.killed_by:<entity>`. `health`, `food`, `air` and `level` follow the player's readings. A joining Bedrock or Java player is shown the level's display slots, which before this showed only after a move between levels. An objective's display name is read as a text component. `@jsprismarine/protocol/java/versions/newest` adds `CUSTOM_STATS` and `STAT_TYPES`, `JavaRegistry` gains `entries` and `JavaBlockStates` gains `blocks`.

- [#3851](https://github.com/JSPrismarine/JSPrismarine/pull/3851) [`c6bc3df`](https://github.com/JSPrismarine/JSPrismarine/commit/c6bc3dfa989de7c0257ea4d61549e607223e25cb) Thanks [@filiphsps](https://github.com/filiphsps)! - An anvil's wear, a crafter's slot toggle, an Education Edition lab table action and a recipe book's settings are intents, run by `DamageAnvilHandler`, `ToggleCrafterSlotHandler`, `UseLabTableHandler` and `SetRecipeBookHandler` under `input/handlers/`. Bedrock's `AnvilDamage`, `PlayerToggleCrafterSlotRequest`, `LabTable`, `SetPlayerFurnaceOptions` and `SetPlayerInventoryOptions` packets decode into them, replacing their packet handlers, and a Java client's `Change Recipe Book Settings` decodes into the recipe book's. The `editions/bedrock/handler/AnvilDamageHandler` subpath is gone; run the `damageAnvil` intent with `DamageAnvilHandler` instead. The protocol package defines `Change Recipe Book Settings`.

- [#3777](https://github.com/JSPrismarine/JSPrismarine/pull/3777) [`004b8b1`](https://github.com/JSPrismarine/JSPrismarine/commit/004b8b14bfbb69aaadadd47a0c4b4b36013ce785) Thanks [@filiphsps](https://github.com/filiphsps)! - Bedrock clients now download the installed addons' resource packs when they join. The login lists each pack in `ResourcePacksInfoPacket`, a request for packs gets a `ResourcePackDataInfoPacket` per pack, each chunk request gets its `ResourcePackChunkDataPacket`, and the pack stack lists the packs top first, each above the packs it depends on. The new `texturepack-required` setting, off by default, makes players take the packs to join. `@jsprismarine/protocol` exports `ResourcePackChunkDataPacket` and `ResourcePackDataInfoPacket` from their own subpaths.

- [#3870](https://github.com/JSPrismarine/JSPrismarine/pull/3870) [`868b213`](https://github.com/JSPrismarine/JSPrismarine/commit/868b2139d5448b69f71ccc24557f2b5da0c3b659) Thanks [@filiphsps](https://github.com/filiphsps)! - A structure block's settings and its save, load, scan or query are intents, run by `EditStructureBlockHandler` and `UseStructureBlockHandler` under `input/handlers/`. Bedrock's `StructureBlockUpdate` and `StructureTemplateDataRequest` packets decode into them, replacing their packet handlers, and a Java client's `Set Structure Block` decodes into the same ones, which the protocol package now defines.
- Updated dependencies [[`2625130`](https://github.com/JSPrismarine/JSPrismarine/commit/2625130f47f326564e73a8864cc541edf3cea504), [`44c0251`](https://github.com/JSPrismarine/JSPrismarine/commit/44c02515fa4810e75de3185001a8490aa7766ebd), [`c836dac`](https://github.com/JSPrismarine/JSPrismarine/commit/c836dac76a41e697fb7c8d1594224cdaf5cdbece), [`edb1160`](https://github.com/JSPrismarine/JSPrismarine/commit/edb116075c62fa251747acaf9d6db80bf1b448c4), [`3a7e94b`](https://github.com/JSPrismarine/JSPrismarine/commit/3a7e94b89acda05d76e99409711ea15afd122c0f), [`d4faaf4`](https://github.com/JSPrismarine/JSPrismarine/commit/d4faaf4250ea34c1f244a7a5047072c7dcff8b6b), [`70924dd`](https://github.com/JSPrismarine/JSPrismarine/commit/70924dd5d70e19c29277b43037fbd3fd977b7f8c), [`47e3a38`](https://github.com/JSPrismarine/JSPrismarine/commit/47e3a389a2f9781fa30d21828bc465bd89e6cfce), [`9b87dd9`](https://github.com/JSPrismarine/JSPrismarine/commit/9b87dd967ec02d3a161a964947f5925577db49be), [`88fc786`](https://github.com/JSPrismarine/JSPrismarine/commit/88fc78645d05b732a620dbfcc6ee2a106950c093), [`9684f81`](https://github.com/JSPrismarine/JSPrismarine/commit/9684f8141a8cfe1a17f21d48afa34521379a75b9), [`ddbf63c`](https://github.com/JSPrismarine/JSPrismarine/commit/ddbf63cd7d5c971e4ef224f11c72f5227acc5816), [`f71822e`](https://github.com/JSPrismarine/JSPrismarine/commit/f71822e9a631edf44c55b8fbe70dfc9a728e78cc), [`ffb86ad`](https://github.com/JSPrismarine/JSPrismarine/commit/ffb86ad9e67431eeb9f1568ea66758a5cbffd050), [`78a7882`](https://github.com/JSPrismarine/JSPrismarine/commit/78a788299aea78261d12c200641934a48ee1e30b), [`cf7fe3c`](https://github.com/JSPrismarine/JSPrismarine/commit/cf7fe3c485a52482dcdbda6da2f822749b256f36), [`99742d8`](https://github.com/JSPrismarine/JSPrismarine/commit/99742d8031c804766ff0f5623039c02f55cbff91), [`457a5e9`](https://github.com/JSPrismarine/JSPrismarine/commit/457a5e91aff5581b80b01fc43d7adf7f5961ed24), [`7756f1c`](https://github.com/JSPrismarine/JSPrismarine/commit/7756f1c349bb40b381252a231d6fd4b6518ae997), [`ce0f038`](https://github.com/JSPrismarine/JSPrismarine/commit/ce0f038e31a3976859d62295b8f04786cdbb0eb3), [`6580502`](https://github.com/JSPrismarine/JSPrismarine/commit/6580502b8aa1bab3091d98d581fd3501d5049b36), [`832bd7b`](https://github.com/JSPrismarine/JSPrismarine/commit/832bd7b2e1237f1cc98622cdcb1c21a3a6d37503), [`68a0e1b`](https://github.com/JSPrismarine/JSPrismarine/commit/68a0e1b820981bab5d69830066d824ca937e1021), [`14aeb2c`](https://github.com/JSPrismarine/JSPrismarine/commit/14aeb2cf0b75913f02907de47112af392f517d53), [`c35144a`](https://github.com/JSPrismarine/JSPrismarine/commit/c35144acb33d5b1a6237c523595df8674e349a0f), [`edb0aca`](https://github.com/JSPrismarine/JSPrismarine/commit/edb0aca4ea9cf705456e84948490819691f2da5a), [`9d84682`](https://github.com/JSPrismarine/JSPrismarine/commit/9d846821f5c62f6591f45c77fec261801a5d9021), [`c4aa27d`](https://github.com/JSPrismarine/JSPrismarine/commit/c4aa27d8e035b66c02ef5e2997a6c81141646cfe), [`9bb0384`](https://github.com/JSPrismarine/JSPrismarine/commit/9bb038416c87b34dfe469e2febe5d0ed8707afb8), [`0cd4ddb`](https://github.com/JSPrismarine/JSPrismarine/commit/0cd4ddb62d4a05f212368dbca7f217a8bb3a7f08), [`fd07315`](https://github.com/JSPrismarine/JSPrismarine/commit/fd07315101923766c69a1f1fd2981de9afb9cf99), [`5d3699e`](https://github.com/JSPrismarine/JSPrismarine/commit/5d3699e81d3d68ee727a3c932379cd6b6ab526ef), [`2b5358c`](https://github.com/JSPrismarine/JSPrismarine/commit/2b5358c9b6be965d48af4670f786edc8c90861c0), [`37722e2`](https://github.com/JSPrismarine/JSPrismarine/commit/37722e2d12c913328b9dfa9776e70b6300868d5e), [`f833114`](https://github.com/JSPrismarine/JSPrismarine/commit/f833114f69502143fa2f17ec2f5fa5c263758c14), [`3080c0f`](https://github.com/JSPrismarine/JSPrismarine/commit/3080c0f9e854591991500c408533b2cf27272ddd), [`dfe4b85`](https://github.com/JSPrismarine/JSPrismarine/commit/dfe4b85f7b9c075988d0231f4fb48e572e332ce1)]:
  - @jsprismarine/packs@0.27.0
  - @jsprismarine/errors@0.27.0
  - @jsprismarine/blocks@0.27.0
  - @jsprismarine/binaryutils@0.27.0
  - @jsprismarine/content@0.27.0
  - @jsprismarine/items@0.27.0
  - @jsprismarine/math@0.27.0
  - @jsprismarine/minecraft@0.27.0
  - @jsprismarine/nbt@0.27.0
  - @jsprismarine/recipes@0.27.0

## 0.26.0

### Patch Changes

- [#3709](https://github.com/JSPrismarine/JSPrismarine/pull/3709) [`ec53015`](https://github.com/JSPrismarine/JSPrismarine/commit/ec53015a6a6466cc10c65f7ce3df31238b49ac7b) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#3695](https://github.com/JSPrismarine/JSPrismarine/pull/3695) [`6b879ba`](https://github.com/JSPrismarine/JSPrismarine/commit/6b879ba04da81bbc81e3d9652c70c8699d91130f) Thanks [@filiphsps](https://github.com/filiphsps)! - Explorer maps show their marker on a Bedrock client. `LevelView.newMapId` now receives the map to make (a `NewMap`: a position it covers, its zoom and its decorations), which `exploration_map` passes when it falls back to the level. `ItemDrop` gains `mapId`. The mapping gives each of the 16 Java structure locator maps its Bedrock aux value (`EXPLORER_MAP_DATA`), so a buried treasure map is a Treasure Map. `@jsprismarine/protocol` exports `ClientboundMapItemDataPacket`. The server saves each map a level makes (center, scale, dimension and markers, placed as Java's `MapItemSavedData` places them) under the LevelDB key `jsprismarine:maps`, and the structures explorer maps point at under `jsprismarine:structure_references`, both as NBT lists that a provider's `LevelRecords` carry as `maps` and `referencedStructures`; it carries the id on the stack as `map_uuid` in its NBT and its client user data, keeps two maps with different ids in separate slots, and answers `MapInfoRequest` with the map's markers and Java's biome preview. Cartographer trades offer the Bedrock filled map with its id. With `skip_existing_chunks`, a search also passes over the structure it starts in, as Java 26.3's `claimStructureAt` does.

- [#3693](https://github.com/JSPrismarine/JSPrismarine/pull/3693) [`0e3e886`](https://github.com/JSPrismarine/JSPrismarine/commit/0e3e8864d57489ad93922a285bb0f2b05aac5233) Thanks [@filiphsps](https://github.com/filiphsps)! - The server advertises Java's special recipes, transmutes and armor trims to a joining client, and crafts them when the client names their net id. Repairing, fireworks, map extending and cloning, book cloning, banner duplicating and the decorated pot go out as the multi recipe UUIDs the Bedrock Dedicated Server sends. Each `crafting_transmute`, such as dyeing a shulker box or a bundle, goes out as one user data shapeless entry per input item, and a dyed shulker box keeps its contents. Every `smithing_trim` recipe goes out as the server's one trim entry.
  
  `buildCraftingData` in `@jsprismarine/protocol/bedrock/payload` fills `multi`, `userDataShapeless` and the new `recipesByNetId`, which names the Java recipes behind each net id. `NetworkContentPayloads` carries the same map. `ContentPayloadReport` no longer has `smithingTrimRecipes`, since trims are no longer held back.
- Updated dependencies [[`b2406b9`](https://github.com/JSPrismarine/JSPrismarine/commit/b2406b966f2ffafa7ab2ec5511821b8296d80dd5), [`ec53015`](https://github.com/JSPrismarine/JSPrismarine/commit/ec53015a6a6466cc10c65f7ce3df31238b49ac7b), [`caf9c62`](https://github.com/JSPrismarine/JSPrismarine/commit/caf9c62fb12a14400caeecbc2e9b4a916aa30143), [`6b879ba`](https://github.com/JSPrismarine/JSPrismarine/commit/6b879ba04da81bbc81e3d9652c70c8699d91130f), [`42d89cb`](https://github.com/JSPrismarine/JSPrismarine/commit/42d89cb12a2d727d59651fb0b3799e39bc9871bd), [`ea601a5`](https://github.com/JSPrismarine/JSPrismarine/commit/ea601a5497b38b1357c3c83d23e202921ef5b698)]:
  - @jsprismarine/blocks@0.26.0
  - @jsprismarine/binaryutils@0.26.0
  - @jsprismarine/content@0.26.0
  - @jsprismarine/errors@0.26.0
  - @jsprismarine/items@0.26.0
  - @jsprismarine/math@0.26.0
  - @jsprismarine/minecraft@0.26.0
  - @jsprismarine/nbt@0.26.0
  - @jsprismarine/recipes@0.26.0

## 0.25.0

### Minor Changes

- [#3660](https://github.com/JSPrismarine/JSPrismarine/pull/3660) [`ee9993a`](https://github.com/JSPrismarine/JSPrismarine/commit/ee9993a8e4938e0c41ff0af0ecc714af747b560d) Thanks [@filiphsps](https://github.com/filiphsps)! - `NetworkPacket.getName()` is abstract, and every packet class returns its own name from it instead of the base class reading `this.constructor.name`. A packet class defined outside `@jsprismarine/protocol` must now implement `getName()`, returning the class name that keys its wire id in the packet tables, such as `'ShowCreditsPacket'`. `FieldNetworkPacket` is abstract too. `nbtToPlain` recognizes tag classes with `instanceof` rather than by their constructor.

- [#3659](https://github.com/JSPrismarine/JSPrismarine/pull/3659) [`fed6a7d`](https://github.com/JSPrismarine/JSPrismarine/commit/fed6a7d3cde57705f488e4b09f37ad98123e992b) Thanks [@filiphsps](https://github.com/filiphsps)! - `Vec2`, `Vec3` and `BlockPos` now read and write their fields with `read` and `write`, which accept any `BinaryStream`. Their `serialize` and `deserialize` methods take a `NetworkBinaryStream`, the same as `NetworkStructure`, so a vector can stand in wherever its base class is expected. Code that passed a plain `BinaryStream` to `serialize` or `deserialize` should call `write` or `read` instead.

### Patch Changes

- Updated dependencies [[`dda9dbe`](https://github.com/JSPrismarine/JSPrismarine/commit/dda9dbe5ebfdcdc338e37bf24ae8fe561c9308bb), [`d8c99ac`](https://github.com/JSPrismarine/JSPrismarine/commit/d8c99ace8564fd624413a972103b4e057a4a916f), [`2132959`](https://github.com/JSPrismarine/JSPrismarine/commit/2132959244601c90055b091a4273a008eadf0f3d), [`d4adb53`](https://github.com/JSPrismarine/JSPrismarine/commit/d4adb5381a368d2076a0648ce2522c12cf72ab48), [`27c272f`](https://github.com/JSPrismarine/JSPrismarine/commit/27c272f90af03738b7fd9778e2bddea955fe9cb6), [`d1e9714`](https://github.com/JSPrismarine/JSPrismarine/commit/d1e97142dcfdab12f895719eca9bcbee78346c9a), [`47aad59`](https://github.com/JSPrismarine/JSPrismarine/commit/47aad598440fd81e5177c60ffeb49972ce697960), [`fc513cf`](https://github.com/JSPrismarine/JSPrismarine/commit/fc513cf74a16caf6f9da30f3323b094c519d1043), [`253f214`](https://github.com/JSPrismarine/JSPrismarine/commit/253f214c096cad79e6f53cd8a88a828b262af315), [`c053dfc`](https://github.com/JSPrismarine/JSPrismarine/commit/c053dfcdd32006386469c31b8448cdfa33b9333f), [`239659a`](https://github.com/JSPrismarine/JSPrismarine/commit/239659a6927aa7f2b713ad994fe92fab0f2cece9), [`fea2fcd`](https://github.com/JSPrismarine/JSPrismarine/commit/fea2fcd1d4424bf4c766ba996e9eb0ceb742310a), [`055b1ca`](https://github.com/JSPrismarine/JSPrismarine/commit/055b1ca984f47515b42af6109ea88a7ec7b4d451), [`f76f4f2`](https://github.com/JSPrismarine/JSPrismarine/commit/f76f4f25eb0449327fcc06b46797588a0b6879ff), [`c6fc056`](https://github.com/JSPrismarine/JSPrismarine/commit/c6fc056233588d453bcb33febae92189ecfc8b4b)]:
  - @jsprismarine/errors@0.25.0
  - @jsprismarine/blocks@0.25.0
  - @jsprismarine/nbt@0.25.0
  - @jsprismarine/binaryutils@0.25.0
  - @jsprismarine/content@0.25.0
  - @jsprismarine/items@0.25.0
  - @jsprismarine/minecraft@0.25.0
  - @jsprismarine/recipes@0.25.0
  - @jsprismarine/math@0.25.0

## 0.24.0

### Patch Changes

- [#3514](https://github.com/JSPrismarine/JSPrismarine/pull/3514) [`fe04e1c`](https://github.com/JSPrismarine/JSPrismarine/commit/fe04e1cfd7e4a730b40314b74fd27715b6777901) Thanks [@filiphsps](https://github.com/filiphsps)! - A Java Edition player sees blocks change around them: a block placed, broken or filled reaches their client as Java's block state. A session's presenter now shows block changes, which the replicator hands a non-Bedrock viewer as plain data. `@jsprismarine/protocol` gains Java's `Block Update` and `Update Section Blocks` packets and the `VarLong`, `Position` and section position wire types.

- [#3498](https://github.com/JSPrismarine/JSPrismarine/pull/3498) [`f4eb592`](https://github.com/JSPrismarine/JSPrismarine/commit/f4eb5921862accbb5e07749c38bd1c63495587a0) Thanks [@filiphsps](https://github.com/filiphsps)! - A Java Edition player sees the players and mobs around them, which come into and leave their view and tab list and move as the server moves them. A session's presenter now names its edition and shows and hides entities, and the replicator hands a non-Bedrock viewer its moves as plain data for its presenter to encode. `@jsprismarine/protocol` gains Java's entity and player info packets and 26.3's entity type and item registries, generated by `dump:java-protocol`.

- [#3573](https://github.com/JSPrismarine/JSPrismarine/pull/3573) [`a19ba96`](https://github.com/JSPrismarine/JSPrismarine/commit/a19ba968ae53bd5c34c9515227a9d08ff7c69e33) Thanks [@filiphsps](https://github.com/filiphsps)! - A Java Edition player sees the mobs and players around them crouch, sprint, swim, glide, sleep and burn, when they come into view and as it changes. An entity's shown facts carry its state, the session presenter gains `showEntityState`, and `Metadata.getGenericFlag` reads a flag `setGenericFlag` wrote. `@jsprismarine/protocol` gains Java's `Set Entity Metadata` packet for the shared flags and the pose.

- [#3569](https://github.com/JSPrismarine/JSPrismarine/pull/3569) [`4217ca0`](https://github.com/JSPrismarine/JSPrismarine/commit/4217ca0439a40e20de7616bb1415205f60b7ee1c) Thanks [@filiphsps](https://github.com/filiphsps)! - A Java Edition player sees what the mobs and players around them hold and wear, when they come into view and whenever it changes. An entity's shown facts carry its equipment, the session presenter gains `showEquipment`, and the replicator's sends to an entity's trackers reach Bedrock viewers only, with other editions shown the change through their presenter. `@jsprismarine/protocol` gains Java's `Set Equipment` packet and `JavaEquipmentSlot`.

- [`f9d1f33`](https://github.com/JSPrismarine/JSPrismarine/commit/f9d1f3339168960f7c5f9c276035dd79f90aa824) Thanks [@filiphsps](https://github.com/filiphsps)! - A Java Edition player sees their health, food and saturation, gets a death screen when they die and comes back with its respawn button. The death screen's button, on either edition, decodes into a new `pressRespawn` intent. The session presenter gains `showVitals`, `showDeath` and `showRespawn`. `@jsprismarine/protocol` gains Java's `Set Health`, `Combat Death`, `Client Command` and `Respawn` packets, and `Respawn` shares the login's spawn fields.

- [#3544](https://github.com/JSPrismarine/JSPrismarine/pull/3544) [`a64ab41`](https://github.com/JSPrismarine/JSPrismarine/commit/a64ab41bf639ffb0144117810600a4abf306a850) Thanks [@filiphsps](https://github.com/filiphsps)! - A Java Edition player sees their inventory, armor and off hand, and the hotbar slot they hold. A Java client's hotbar choice decodes into `selectHotbarSlot`, and a creative player's slot changes into the new `setCreativeSlot` intent. The session presenter gains `showInventory` and `showOwnSlot`, and `javaItemTranslation` maps items both ways. `@jsprismarine/protocol` gains Java's container content, container slot, held item and creative slot packets, the `Short` wire type, and item stacks without data components.

- [#3529](https://github.com/JSPrismarine/JSPrismarine/pull/3529) [`f021344`](https://github.com/JSPrismarine/JSPrismarine/commit/f021344888b4127ed32d701d4646c90b2d5d5fb1) Thanks [@filiphsps](https://github.com/filiphsps)! - A Java Edition player can break blocks: a creative player breaks them at once, and a survival player's break is timed by the server and checked as a Bedrock player's is. Bedrock's mining actions and Java's `Player Action` now decode into one `mineBlock` intent, which plugins can append handlers to, and `HandlerServices` gains `intents`. `@jsprismarine/protocol` gains Java's `Player Action` and `Acknowledge Block Change` packets.

- [#3549](https://github.com/JSPrismarine/JSPrismarine/pull/3549) [`33f8188`](https://github.com/JSPrismarine/JSPrismarine/commit/33f8188ef5816664e754da4eab524732bff2de68) Thanks [@filiphsps](https://github.com/filiphsps)! - A Java Edition player places blocks and uses items on blocks: Java's `Use Item On` decodes into a new `useItemOnBlock` intent, whose handler offers the click to the content path a Bedrock click goes through. `@jsprismarine/protocol` gains Java's `Use Item On` packet and `JavaHand`.

- [#3489](https://github.com/JSPrismarine/JSPrismarine/pull/3489) [`0e03436`](https://github.com/JSPrismarine/JSPrismarine/commit/0e03436fdb9afb2bf90a35885a45f7ac79605087) Thanks [@filiphsps](https://github.com/filiphsps)! - A Java Edition player joins the world as a player: a session like a Bedrock player's, whose chat, commands, movement and loading go through the same handlers, with chunks that follow them as they walk and a Java presenter for messages, their own position and game mode. Bedrock players see them with a default skin. `PlayerSession` and `createConnectedPlayer` take an optional presenter; `@jsprismarine/protocol` gains Java chat packets and translated text components; `@jsprismarine/auth` exports `DefaultSkin`.

- [#3511](https://github.com/JSPrismarine/JSPrismarine/pull/3511) [`bcb6f22`](https://github.com/JSPrismarine/JSPrismarine/commit/bcb6f224d2c9063b19c0c08be23f00354f258ded) Thanks [@filiphsps](https://github.com/filiphsps)! - Script music, property overrides, client messages and camera splines now reach the player's client, with the packets a Bedrock Dedicated Server sends. `Player.playMusic`, `queueMusic` and `stopMusic`, and `World`'s, send `LevelEventGenericPacket` music events instead of a sound. `Player.setPropertyOverrideForEntity` and its siblings send `PlayerUpdateEntityOverridesPacket`, `Player.postClientMessage` sends `ScriptMessagePacket`, and `Camera.playAnimation` sends a spline camera instruction. `Camera.playAnimation` refuses a spline with too few control points or key frames that do not start at time 0, and `Player.playMusic` and `queueMusic` refuse a negative fade, with BDS's errors. `@jsprismarine/protocol` now exports `LevelEventGenericPacket` and `PlayerUpdateEntityOverridesPacket`.
- Updated dependencies [[`54ae4dd`](https://github.com/JSPrismarine/JSPrismarine/commit/54ae4dd998002a49935182a1c32a301a9c9a1c3a), [`f60848b`](https://github.com/JSPrismarine/JSPrismarine/commit/f60848bcfa396c2070d18a7f9324e08b92b909e5), [`1f3b347`](https://github.com/JSPrismarine/JSPrismarine/commit/1f3b347d94e934767993eb3506a412b01d334a0b), [`3c19f11`](https://github.com/JSPrismarine/JSPrismarine/commit/3c19f11b712b228563d7af7fc5f6df6995726fe3), [`6365a56`](https://github.com/JSPrismarine/JSPrismarine/commit/6365a5628a161352be1466954f0fba67ebb555b9), [`f4eb592`](https://github.com/JSPrismarine/JSPrismarine/commit/f4eb5921862accbb5e07749c38bd1c63495587a0), [`a19ba96`](https://github.com/JSPrismarine/JSPrismarine/commit/a19ba968ae53bd5c34c9515227a9d08ff7c69e33), [`a64ab41`](https://github.com/JSPrismarine/JSPrismarine/commit/a64ab41bf639ffb0144117810600a4abf306a850), [`f601458`](https://github.com/JSPrismarine/JSPrismarine/commit/f601458356766013707b4b0253ff534d73c8ce68), [`9c4bd38`](https://github.com/JSPrismarine/JSPrismarine/commit/9c4bd38bc8532b277ae4eea0b75923ad81993c05), [`05f03f7`](https://github.com/JSPrismarine/JSPrismarine/commit/05f03f78e186000a5e76cc34894a61a384ca5333), [`02d9cb6`](https://github.com/JSPrismarine/JSPrismarine/commit/02d9cb69d53cf22a406dd86e95f08b2bbc48eb5c), [`a29ff83`](https://github.com/JSPrismarine/JSPrismarine/commit/a29ff83b2e5fb9d3cedabc980c4001c5baba4bb5), [`2272a78`](https://github.com/JSPrismarine/JSPrismarine/commit/2272a78ffd0754e8efff802bc7040cb17c7bdf7a), [`8a41ef4`](https://github.com/JSPrismarine/JSPrismarine/commit/8a41ef432e4274717875eb8bf010cff00ef435ea), [`b30a127`](https://github.com/JSPrismarine/JSPrismarine/commit/b30a1272d2d0ebee7e6c73c69d6b2c87ba06e9fa), [`64126de`](https://github.com/JSPrismarine/JSPrismarine/commit/64126de681d7b3cfad3f415a3dfa3e5e50afa6ca), [`cce50d8`](https://github.com/JSPrismarine/JSPrismarine/commit/cce50d8d16917a3ad6843be08c35e15af5aab7c4), [`905abae`](https://github.com/JSPrismarine/JSPrismarine/commit/905abaebe028a49444dbfd35dbf794fad9b2dc22), [`e515b52`](https://github.com/JSPrismarine/JSPrismarine/commit/e515b52206a0e9ce6223c860ab6bcb0da6483643)]:
  - @jsprismarine/errors@0.24.0
  - @jsprismarine/blocks@0.24.0
  - @jsprismarine/items@0.24.0
  - @jsprismarine/binaryutils@0.24.0
  - @jsprismarine/content@0.24.0
  - @jsprismarine/minecraft@0.24.0
  - @jsprismarine/nbt@0.24.0
  - @jsprismarine/recipes@0.24.0
  - @jsprismarine/math@0.24.0

## 0.23.2

### Patch Changes

- [`8db0f69`](https://github.com/JSPrismarine/JSPrismarine/commit/8db0f69109c70f63f1ba1feacf3cabdf756d2317) Thanks [@filiphsps](https://github.com/filiphsps)! - The built `java/versions/26.3/configuration` and `java/versions/26.3/blockStates` modules export `CONFIGURATION` and `BLOCK_STATES` again. The build made each module's JSON capture an entry of the same name, which replaced the module in `dist`, so a server started from the built packages failed to import `CONFIGURATION`.
- Updated dependencies [[`5f48cd1`](https://github.com/JSPrismarine/JSPrismarine/commit/5f48cd10e4ca5b53ef19ebd214b70b1de18acca9)]:
  - @jsprismarine/errors@0.23.2
  - @jsprismarine/binaryutils@0.23.2
  - @jsprismarine/blocks@0.23.2
  - @jsprismarine/content@0.23.2
  - @jsprismarine/items@0.23.2
  - @jsprismarine/minecraft@0.23.2
  - @jsprismarine/nbt@0.23.2
  - @jsprismarine/math@0.23.2
  - @jsprismarine/recipes@0.23.2

## 0.23.1

### Patch Changes

- [#3481](https://github.com/JSPrismarine/JSPrismarine/pull/3481) [`fd86ce8`](https://github.com/JSPrismarine/JSPrismarine/commit/fd86ce879e71bb55a64d0b7fd379a2016c8a3d9f) Thanks [@filiphsps](https://github.com/filiphsps)! - Export the types the public API already uses, so a consumer can name what a function takes or returns. Each package's entry point now exports the interfaces, type aliases and classes its exported signatures reference, and `@jsprismarine/prismarine` and `@jsprismarine/script-host` publish the modules that define them.
  
  `@jsprismarine/protocol` exports five wire types under new names, because the packet API already uses the plain names for other types: `ActorLinkFields`, `AbilityLayerFields`, `SerializedAbilitiesDataFields`, `GameRuleFields` and `UUIDValue`.

- [#3480](https://github.com/JSPrismarine/JSPrismarine/pull/3480) [`8876fae`](https://github.com/JSPrismarine/JSPrismarine/commit/8876faec0d0cbd4232446e5081338461e420450e) Thanks [@filiphsps](https://github.com/filiphsps)! - A Java Edition player who joins is shown the default world around spawn, lit from the server's light engine, and kept connected with keep-alives. Blocks and biomes go through a new two-way edition translation that joins the Java and Bedrock mappings to each side's ids. `@jsprismarine/protocol` gains the Java chunk encoding (paletted containers, heightmaps, light), the play packets the join uses, and `JavaBlockStates.stateOf`, the inverse of `idOf`.
- Updated dependencies [[`fd86ce8`](https://github.com/JSPrismarine/JSPrismarine/commit/fd86ce879e71bb55a64d0b7fd379a2016c8a3d9f), [`8876fae`](https://github.com/JSPrismarine/JSPrismarine/commit/8876faec0d0cbd4232446e5081338461e420450e)]:
  - @jsprismarine/blocks@0.23.1
  - @jsprismarine/errors@0.23.1
  - @jsprismarine/items@0.23.1
  - @jsprismarine/minecraft@0.23.1
  - @jsprismarine/recipes@0.23.1
  - @jsprismarine/binaryutils@0.23.1
  - @jsprismarine/content@0.23.1
  - @jsprismarine/nbt@0.23.1
  - @jsprismarine/math@0.23.1

## 0.23.0

### Minor Changes

- [#3270](https://github.com/JSPrismarine/JSPrismarine/pull/3270) [`5d2fb0e`](https://github.com/JSPrismarine/JSPrismarine/commit/5d2fb0eb3730e59260a09e60c130e57e5fdb099c) Thanks [@filiphsps](https://github.com/filiphsps)! - Replace the `"./*"` pattern in each export map with an entry for each module another package or the docs import, as ADR 0010 asks. A deep import of any other module no longer resolves. Import it from the package root, or ask for the module to be exported.

- [#3408](https://github.com/JSPrismarine/JSPrismarine/pull/3408) [`98b006d`](https://github.com/JSPrismarine/JSPrismarine/commit/98b006d1ab878ac992bdaefc2dd5b158987db71e) Thanks [@filiphsps](https://github.com/filiphsps)! - Move every Bedrock module under `bedrock/`, so that an import path names the edition it belongs to and the package can hold a second one. `@jsprismarine/protocol/packet/X` is now `@jsprismarine/protocol/bedrock/packet/X`, and the same move applies to `structure`, `payload`, `wire/definitions`, `wire/structures`, `wire/versions`, `wire/wireGates`, `wire/structureTypes`, `ProtocolVersion`, `ProtocolCodec`, `ProtocolCodecRegistry`, `ProtocolContext`, `PacketIdentifier`, `BatchCodec`, `CompressionCodec`, `EncryptionCodec`, `HandshakeCodec`, `Snappy` and `BlockRuntimeId`. The package root still exports everything it did, and `NetworkPacket`, `NetworkBinaryStream`, `handler/` and `wire/networkUtil` keep their paths.

### Patch Changes

- [#3241](https://github.com/JSPrismarine/JSPrismarine/pull/3241) [`b41035b`](https://github.com/JSPrismarine/JSPrismarine/commit/b41035be9b61570008b3405aa169418b19081915) Thanks [@filiphsps](https://github.com/filiphsps)! - Errors carry a stable code and a link to their entry in the error reference at https://jsprismarine.dev/errors/, from their catalog in `@jsprismarine/errors`. Messages are unchanged.

- [#3473](https://github.com/JSPrismarine/JSPrismarine/pull/3473) [`1e0f824`](https://github.com/JSPrismarine/JSPrismarine/commit/1e0f8242677fe0c447be308520879162d716280a) Thanks [@filiphsps](https://github.com/filiphsps)! - `@jsprismarine/protocol/java/versions/26.3/blockStates` exports `BLOCK_STATES`, whose `idOf(name, properties)` gives Java Edition 26.3's id for a block state, from rows `dump:java-protocol` generates out of the server jar's blocks report.

- [#3471](https://github.com/JSPrismarine/JSPrismarine/pull/3471) [`57caf26`](https://github.com/JSPrismarine/JSPrismarine/commit/57caf2632f92e5da55ce6eedc4eb0be3d66190d4) Thanks [@filiphsps](https://github.com/filiphsps)! - A logged-in Java Edition client is configured as vanilla 26.3 configures it: the brand, the feature flags, the `minecraft:core` known pack, every registry by id and every tag. The join then ends as the client reaches play, until Java Edition players can play. `@jsprismarine/protocol` gains the configuration packets, `Disconnect (play)`, the 26.3 configuration capture and `capture:java-configuration`, which records it from the pinned server jar, and the Java frame and compression helpers move into it from the server.

- [#3467](https://github.com/JSPrismarine/JSPrismarine/pull/3467) [`4b590cf`](https://github.com/JSPrismarine/JSPrismarine/commit/4b590cf6c529d17d8df20d8eab9b2157dc213a19) Thanks [@filiphsps](https://github.com/filiphsps)! - A Java Edition client can log in. With `online-mode` on, the server verifies the player with Mojang's session server, as a vanilla server does, and encrypts the connection; off, the player gets the UUID their name gives. Every login is compressed, and the server then ends the join in the configuration phase until Java Edition players can play. `@jsprismarine/protocol` gains the login packets, `Disconnect (configuration)`, and Java's UUID and plain text component types.

- [#3458](https://github.com/JSPrismarine/JSPrismarine/pull/3458) [`dd4f1a5`](https://github.com/JSPrismarine/JSPrismarine/commit/dd4f1a5e2a966bf0ae5c04d385ea1a90841da782) Thanks [@filiphsps](https://github.com/filiphsps)! - `@jsprismarine/protocol/java/versions/26.3/packets` holds Java Edition 26.3's packet ids by phase and direction, and `.../26.3/release` its protocol number, both generated from the release's server jar by `pnpm --filter @jsprismarine/bedrock-data run dump:java-protocol`.

- [#3456](https://github.com/JSPrismarine/JSPrismarine/pull/3456) [`349a814`](https://github.com/JSPrismarine/JSPrismarine/commit/349a81448bfc8be2f901efe14527b8c9334f11eb) Thanks [@filiphsps](https://github.com/filiphsps)! - With `java-enabled` on, the server listens for Java Edition clients on `java-port`, 25565 by default. A Java client's server list shows the server's MOTD, the Java release it speaks and the player count of both editions; a join is refused with a message saying Java Edition players cannot join yet. `@jsprismarine/protocol` gains `src/java/` with Java's wire types, its handshake, status and login disconnect packets, and the Java releases the server speaks.

- [#3218](https://github.com/JSPrismarine/JSPrismarine/pull/3218) [`cc1b92e`](https://github.com/JSPrismarine/JSPrismarine/commit/cc1b92e154a5e7ef0f67dc608a274d7cd2305ed5) Thanks [@filiphsps](https://github.com/filiphsps)! - The package exports the camera and aim assist packets (`CameraPresetsPacket`, `CameraAimAssistPresetsPacket`, `CameraInstructionPacket`, `CameraAimAssistPacket`), `SetHudPacket`, `UpdateClientInputLocksPacket`, `PlayerStartItemCooldownPacket`, `ClientboundControlSchemeSetPacket`, the camera and aim assist structures, and `wire/structures/PlayerAuthInput`.

- [#3259](https://github.com/JSPrismarine/JSPrismarine/pull/3259) [`095ba6a`](https://github.com/JSPrismarine/JSPrismarine/commit/095ba6af49729f5c1be92fa06617c39e16f35067) Thanks [@filiphsps](https://github.com/filiphsps)! - Export `newestRelease`, the newest release protocol the package supports: the version a server advertises and a client announces unless told otherwise.

- [#3218](https://github.com/JSPrismarine/JSPrismarine/pull/3218) [`0792e2a`](https://github.com/JSPrismarine/JSPrismarine/commit/0792e2a7e6e5e98729b80df412262fd549ea3cb9) Thanks [@filiphsps](https://github.com/filiphsps)! - Behavior pack scripts hear most of the remaining `world.afterEvents` and `world.beforeEvents` of `@minecraft/server`: a player's block placement, game mode change, change of dimension, emote, button input, input mode, hotbar slot, inventory changes, cursor, crafting, mining, arm swing, item use stages, dropped and picked-up stacks, containers opened and closed, name tags and script messages; an entity's load and removal, melee hits, projectile hits, status effects, heals, health changes, taming and data-driven events; explosions and the blocks they clear, game rule changes, and pistons, levers, buttons and pressure plates. The before-events run as guards of their actions and can cancel them or change what they allow, such as an effect's duration, a blow's damage, a heal's amount, a game mode or the blocks a blast clears. Each subscriber's options pick the events it gets. Block custom components get `onStepOn`, `onEntityFallOn`, `onEntity`, `onRedstoneUpdate` and `onBlockStateChange`.
  
  The server raises a kernel event for each of these, which plugins can listen to as well: `playerPlaceBlock` and `playerBlockPlaced`, `playerGamemodeChanged`, `playerDimensionChanged`, `entityRemove` and `entityRemoved`, `entityEffectAdd` and `entityEffectAdded`, `entityHeal`, `entityHealed` and `entityHealthChanged`, `explosion` and `exploded`, and the rest that `docs/guide/extending.md` lists. `playerSetGamemode`'s mode is writable.
  
  For code that embeds these packages: `ScriptWorld` has an optional `guardGameEvents`, `ScriptWorldEvent` has a `game` variant, engine-systems' `ExplosionOptions` takes a `guard`, entities' `EntityEnvironment` takes `eventApplied`, block-behaviors' `WorldActions` takes `redstoneActivated`, and protocol exports `ScriptMessagePacket`.
- Updated dependencies [[`60edd7a`](https://github.com/JSPrismarine/JSPrismarine/commit/60edd7a1234650367fe5c2406ee402641be33ed9), [`bf419b8`](https://github.com/JSPrismarine/JSPrismarine/commit/bf419b82bfea52c095ca09b02c1c4ac955ac1d0a), [`0afbafd`](https://github.com/JSPrismarine/JSPrismarine/commit/0afbafda42c8517746dcf4ee50ac3de13fe950f9), [`1d022c3`](https://github.com/JSPrismarine/JSPrismarine/commit/1d022c3a59a1d33b6498f96c0aa755d85b252a19), [`9601250`](https://github.com/JSPrismarine/JSPrismarine/commit/9601250aea5e3639b3c1a7b5371eda1d1d3e0daf), [`e8b329d`](https://github.com/JSPrismarine/JSPrismarine/commit/e8b329d3470a38fe4af4a6bbcebba991e599178d), [`c8e1685`](https://github.com/JSPrismarine/JSPrismarine/commit/c8e1685ae8316255d39674af9d00ac8d778f674d), [`b41035b`](https://github.com/JSPrismarine/JSPrismarine/commit/b41035be9b61570008b3405aa169418b19081915), [`b41035b`](https://github.com/JSPrismarine/JSPrismarine/commit/b41035be9b61570008b3405aa169418b19081915), [`4bda824`](https://github.com/JSPrismarine/JSPrismarine/commit/4bda8241a8631da2d205133c85fd361871d6cf61), [`7e2e6f3`](https://github.com/JSPrismarine/JSPrismarine/commit/7e2e6f3cff1f20a11a3f59aac94c68a33fa71a35), [`3e71a8d`](https://github.com/JSPrismarine/JSPrismarine/commit/3e71a8dd75bd0a97e0f8587666f60f160844ff0b), [`586269e`](https://github.com/JSPrismarine/JSPrismarine/commit/586269e324cddfe57caf4206f387895cda6d479f), [`5d2fb0e`](https://github.com/JSPrismarine/JSPrismarine/commit/5d2fb0eb3730e59260a09e60c130e57e5fdb099c), [`14e71bb`](https://github.com/JSPrismarine/JSPrismarine/commit/14e71bb4606e91ca6a57c6f274678f933252d0af), [`357c93f`](https://github.com/JSPrismarine/JSPrismarine/commit/357c93f46d12599b79670adc65a401d7c4397a45), [`936970c`](https://github.com/JSPrismarine/JSPrismarine/commit/936970c04f98b392e4b753f3c89224da3d03cb49), [`9b2a5ef`](https://github.com/JSPrismarine/JSPrismarine/commit/9b2a5ef7f5a5167e1913a71799272042b01cf449), [`aa1f193`](https://github.com/JSPrismarine/JSPrismarine/commit/aa1f1937e483ac4faa17bec8065e05c0a05806eb), [`57caf26`](https://github.com/JSPrismarine/JSPrismarine/commit/57caf2632f92e5da55ce6eedc4eb0be3d66190d4), [`4b590cf`](https://github.com/JSPrismarine/JSPrismarine/commit/4b590cf6c529d17d8df20d8eab9b2157dc213a19), [`349a814`](https://github.com/JSPrismarine/JSPrismarine/commit/349a81448bfc8be2f901efe14527b8c9334f11eb), [`b29c5de`](https://github.com/JSPrismarine/JSPrismarine/commit/b29c5deca0848f515161b10344af46b7a2d8b430), [`56200a6`](https://github.com/JSPrismarine/JSPrismarine/commit/56200a61535d916f0c41a11d077752b194e4c08b), [`2e2b61b`](https://github.com/JSPrismarine/JSPrismarine/commit/2e2b61b272cac241dc765cc46c841828e1a89beb), [`a7591d2`](https://github.com/JSPrismarine/JSPrismarine/commit/a7591d22bc0489db3499fc7dbe3a0c6d3537b354), [`c500335`](https://github.com/JSPrismarine/JSPrismarine/commit/c5003358e3a7199593c6ddcdbe4bdf63f8c29fac), [`e090dd7`](https://github.com/JSPrismarine/JSPrismarine/commit/e090dd75379edbfc415d84925e48af29aaa4864e), [`6e758f9`](https://github.com/JSPrismarine/JSPrismarine/commit/6e758f9de80c357c12d992bf473f1bdac86fb274), [`a56f916`](https://github.com/JSPrismarine/JSPrismarine/commit/a56f9160bbb5769e4c596b78073dc931517e6497), [`93a1b61`](https://github.com/JSPrismarine/JSPrismarine/commit/93a1b610493f401c4ac62881f70b3dee8c882f33), [`e1c982e`](https://github.com/JSPrismarine/JSPrismarine/commit/e1c982eeed0dfd682b5680c45c69159e21fd9ec0), [`9579362`](https://github.com/JSPrismarine/JSPrismarine/commit/9579362b4070e246d6300d2f4e2dca2ab4715124), [`f18ef7c`](https://github.com/JSPrismarine/JSPrismarine/commit/f18ef7c595f58a267b5371baab96390d0282616d), [`cf88d2f`](https://github.com/JSPrismarine/JSPrismarine/commit/cf88d2f8c2184bd4e116db888d4528fa27f5338d), [`d6c69e4`](https://github.com/JSPrismarine/JSPrismarine/commit/d6c69e43051eb091f0b4a17c0f33799f5944caf3), [`0792e2a`](https://github.com/JSPrismarine/JSPrismarine/commit/0792e2a7e6e5e98729b80df412262fd549ea3cb9), [`1c3be54`](https://github.com/JSPrismarine/JSPrismarine/commit/1c3be5465a2865072ac0f16b4848ee0cd9b6b13a), [`db04d85`](https://github.com/JSPrismarine/JSPrismarine/commit/db04d8520c1d43b88196c14229f36f5c8e71f3c1)]:
  - @jsprismarine/errors@0.23.0
  - @jsprismarine/binaryutils@0.23.0
  - @jsprismarine/blocks@0.23.0
  - @jsprismarine/content@0.23.0
  - @jsprismarine/items@0.23.0
  - @jsprismarine/minecraft@0.23.0
  - @jsprismarine/nbt@0.23.0
  - @jsprismarine/math@0.23.0
  - @jsprismarine/recipes@0.23.0

## 0.22.0

### Minor Changes

- [#3111](https://github.com/JSPrismarine/JSPrismarine/pull/3111) [`5b27434`](https://github.com/JSPrismarine/JSPrismarine/commit/5b27434a78665edde9971cd72611551e45e64dae) Thanks [@filiphsps](https://github.com/filiphsps)! - Add the wire layouts of Minecraft Preview protocol 2259 (1.26.70.24). `ResourcePackStack.includeEditorPacks` is now `editorPackTypes`, a set of `EditorPackType` flags written as a byte from 2259 and as a boolean before it. `CommandBlockUpdate`, `StructureBlockUpdate` and `Transfer` payloads gain the fields 2259 appended (`lastOutputIsRawMessage`, `keepStructureVoid`, `transferSettings`), which read as their defaults at older protocols. `NetworkSettings` accepts an optional `sctpRecoveryProfile`. `PlaySoundPacket`, `CommandOutputMessage`, the `Text` body, `ServerJoinInformation` and `PassengerOfBlock` gain optional members for their 2259 fields. A field spec can now name its layout per protocol version with `versioned()`. The client can speak 2259, and its capture and bring-up tools take `--network`.

- [#3111](https://github.com/JSPrismarine/JSPrismarine/pull/3111) [`96ac6ee`](https://github.com/JSPrismarine/JSPrismarine/commit/96ac6ee330cbb1d9a6c0148c8751871bf8a17b17) Thanks [@filiphsps](https://github.com/filiphsps)! - Add the seven packets Minecraft Preview protocol 2259 introduced: `ChatPacket`, `ServerboundRequestOnlineMusicPlaybackPacket`, `ClientboundOnlineMusicPlaybackResponsePacket`, `PlayerToggleArmorVisibilityRequestPacket`, `ClientboundMusicPlaybackFailurePacket`, `VirtualContainerOpenPacket` and `VirtualContainerClosePacket`. The data store packets carry 2259's variable-name records under `variableUpdates` and `variableUpdate`; `ServerboundDataStore.update` is now `null` from 2259. Attribute values gain a `String` alternative, which `ClientboundAttributeLayerSyncPacket` refuses to write before 2259.

### Patch Changes

- [`b3fa388`](https://github.com/JSPrismarine/JSPrismarine/commit/b3fa3886bf17dc1bd93f6d733eae384e0b664fbf) Thanks [@filiphsps](https://github.com/filiphsps)! - Mark every `AvailableCommandsPacket` overload that starts with one of its command's chained keywords as `isChaining`, not only the ones that end in a chained subcommand. `/execute run <command>` is now sent as chaining, the way a Bedrock Dedicated Server sends it.

- [`49c8e60`](https://github.com/JSPrismarine/JSPrismarine/commit/49c8e60a1de3b304a78f2010a849ac9b2d5c6bd9) Thanks [@filiphsps](https://github.com/filiphsps)! - Give `CODEBUILDERARGS`, the command `/execute run` takes, the type id 90 a Bedrock Dedicated Server writes, not 92. `AvailableCommandsPacket` now decodes a real server's packet, which it rejected as carrying an unknown parse symbol.

- [`bb1a6d8`](https://github.com/JSPrismarine/JSPrismarine/commit/bb1a6d8d827409951c56c2bc16302f5396e30042) Thanks [@filiphsps](https://github.com/filiphsps)! - Write an item's Bedrock tags as the `minecraft:tags` component as well as `item_tags` in `buildItemRegistry`, as the Bedrock Dedicated Server does whenever the list is not empty. A client reads that component to match a component-based item against a recipe's tag, so coal and charcoal were not `minecraft:coals` to it. The recipe book then hid the torch recipes and showed the wrong craftable state.

- [#3229](https://github.com/JSPrismarine/JSPrismarine/pull/3229) [`45aac79`](https://github.com/JSPrismarine/JSPrismarine/commit/45aac797b6835465fc0e91eb956a2cf778e424e3) Thanks [@filiphsps](https://github.com/filiphsps)! - Run a player's hunger by Java's `FoodData`. A fresh player starts on 5 saturation instead of 20. Exhaustion adds up to a cap of 40, and each tick spends 4 of it on one point of saturation or food once it is above 4, where it used to spend everything at once and at exactly 4. The player exhaustion attribute's maximum is now 40.

- [#3111](https://github.com/JSPrismarine/JSPrismarine/pull/3111) [`c7c7e05`](https://github.com/JSPrismarine/JSPrismarine/commit/c7c7e05ce1dc2cc87c3a282b7e619ca10bfdfd9b) Thanks [@filiphsps](https://github.com/filiphsps)! - Support one Minecraft Preview protocol alongside the released ones. A `ProtocolVersionDefinition` and its codec can set `preview`, and `ProtocolCodecRegistry` gains `advertisedCodec`, the newest release. The registry refuses more than one preview, or a preview older than a release.

- [#3111](https://github.com/JSPrismarine/JSPrismarine/pull/3111) [`2a6f360`](https://github.com/JSPrismarine/JSPrismarine/commit/2a6f3603f15c76f87935cd32142af6dff197127d) Thanks [@filiphsps](https://github.com/filiphsps)! - `readCapturedBlockState` reads a compound that has no `states` tag instead of throwing, and returns no states for it.

- [#3111](https://github.com/JSPrismarine/JSPrismarine/pull/3111) [`ea15ac7`](https://github.com/JSPrismarine/JSPrismarine/commit/ea15ac79cd4c7fde87093c27e972bed763f1c2f1) Thanks [@filiphsps](https://github.com/filiphsps)! - A decoded packet now gets its own empty list for a field its protocol version leaves off the wire. Every decode used to return the same array, so pushing into one payload's list changed the next one.
- Updated dependencies [[`51cd835`](https://github.com/JSPrismarine/JSPrismarine/commit/51cd8359d07faf342bb191fefd3d58303ddac488), [`b1b1871`](https://github.com/JSPrismarine/JSPrismarine/commit/b1b18714efe02837d35771b5198bd529a54b6403)]:
  - @jsprismarine/blocks@0.22.0
  - @jsprismarine/items@0.22.0
  - @jsprismarine/minecraft@0.22.0
  - @jsprismarine/recipes@0.22.0
  - @jsprismarine/binaryutils@0.22.0
  - @jsprismarine/content@0.22.0
  - @jsprismarine/math@0.22.0
  - @jsprismarine/nbt@0.22.0

## 0.21.0

### Minor Changes

- [#3073](https://github.com/JSPrismarine/JSPrismarine/pull/3073) [`ffcafa4`](https://github.com/JSPrismarine/JSPrismarine/commit/ffcafa4e8f555489e638afd66d975f9637ea7a20) Thanks [@filiphsps](https://github.com/filiphsps)! - Every packet in `@jsprismarine/protocol` now takes its body from a declarative wire layout, and each layout was checked field by field against Mojang's protocol docs for 1.26.50 (protocol 2193) and 1.26.60 (protocol 2225). Where the code departs from the docs, a test loads the captured server bytes or Mojang's enum dump that backs it.
  
  Packets whose wire bytes change:
  
  - `CraftingDataPacket` decodes a real server's packet, with all eleven recipe lists typed.
  - `AvailableCommandsPacket` writes chained subcommand pairs and chained parameters the way a real server does.
  - `ClientboundAttributeLayerSyncPacket` and `ClientboundUpdateSoundDataPacket` gain their protocol 2225 layouts.
  - `PlayerSkinPacket` and `PlayerListPacket` number persona piece types per protocol.
  - `MovePlayerPacket` writes teleport data exactly when the mode is a teleport.
  - `InventorySlotPacket` writes its container id as one byte.
  - `PartyChangedPacket`, `ServerPresenceInfoPacket`, `ServerStoreInfoPacket`, `ServerboundDiagnosticsPacket`, `SyncWorldClocksPacket` and `ClientboundMatchmakingStatePacket` carry presence bytes on the fields the docs mark optional, and `CameraInstructionPacket`, `CameraSplinePacket` and `StartGamePacket` drop the ones the docs do not.
  
  Payload changes for consumers: `DisconnectPacket` nests its messages under `messages`, `MovePlayerPacket` carries `teleportData`, `ResourcePacksInfoPacket` names its list `resourcePackEntries`, `CameraSplinePacket` holds plain objects, and `EmoteListPacket`, `EducationSettingsPacket` and `ClientMovementPredictionSyncPacket` take their payload through the constructor.

### Patch Changes

- [#3017](https://github.com/JSPrismarine/JSPrismarine/pull/3017) [`114fd2b`](https://github.com/JSPrismarine/JSPrismarine/commit/114fd2b891c6dde6145805382ce053448bc646dc) Thanks [@filiphsps](https://github.com/filiphsps)! - `AvailableCommandsPacket` decodes enum constraints through a value-to-offset map built once per constrained enum, instead of searching the enum's values for every constraint. A packet with many enum values and many constraints used to cost their product to decode.

- [#2948](https://github.com/JSPrismarine/JSPrismarine/pull/2948) [`ce4370c`](https://github.com/JSPrismarine/JSPrismarine/commit/ce4370ce748cd2a122d75d0c674e2e8660d33175) Thanks [@filiphsps](https://github.com/filiphsps)! - Fix the published type declarations for TypeScript consumers that resolve with `NodeNext` or `Node16`. Each relative import in the declaration files now names its `.js` module, so the package root exports its members instead of resolving to nothing.

- [#2973](https://github.com/JSPrismarine/JSPrismarine/pull/2973) [`5ca8ea8`](https://github.com/JSPrismarine/JSPrismarine/commit/5ca8ea810ac561c9c35ff1648cdf49ffa922379e) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency vite to v8.3.8

- [#2986](https://github.com/JSPrismarine/JSPrismarine/pull/2986) [`d82f8b2`](https://github.com/JSPrismarine/JSPrismarine/commit/d82f8b218de94e51ae474d78a44960c93dd33964) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency glob to v14.0.5

- [#3022](https://github.com/JSPrismarine/JSPrismarine/pull/3022) [`e069aee`](https://github.com/JSPrismarine/JSPrismarine/commit/e069aeec377e288603352901756e024f8bf7610c) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency glob to v14.0.6

- [#3011](https://github.com/JSPrismarine/JSPrismarine/pull/3011) [`dfb4629`](https://github.com/JSPrismarine/JSPrismarine/commit/dfb46299c2cdc282c3f500a60a58ef2d8c039a2e) Thanks [@coderabbitai](https://github.com/apps/coderabbitai)! - <!-- coderabbit-ai-generated:v1 -->
  
  
  Guard animation image decoding against non-string login claims that can select the array-like Buffer allocation overload.

- [#3010](https://github.com/JSPrismarine/JSPrismarine/pull/3010) [`a2da3c6`](https://github.com/JSPrismarine/JSPrismarine/commit/a2da3c66fef11c13b6bd943ca1853b90f1a86ea3) Thanks [@coderabbitai](https://github.com/apps/coderabbitai)! - <!-- coderabbit-ai-generated:v1 -->
  
  
  Escape wire-supplied command identifiers in decoding errors to prevent forged log lines and terminal control injection.

- [#2948](https://github.com/JSPrismarine/JSPrismarine/pull/2948) [`37e1ad9`](https://github.com/JSPrismarine/JSPrismarine/commit/37e1ad9c7742c7f1fa2523ea607f3ec915fcd042) Thanks [@filiphsps](https://github.com/filiphsps)! - Add the packet handler shape the server and the client share, under `@jsprismarine/protocol/handler/PacketHandler`: a `PacketHandler` takes the packet and a context its side supplies, lists the session phases it accepts, and a serverbound handler declares its `lane`. An `InputHandler` returns `undefined`, so an asynchronous input-lane handler does not type-check. The lanes, `LANES` and `strictestLane` move here from the server, under `@jsprismarine/protocol/handler/Lane`.

- [`d2e8075`](https://github.com/JSPrismarine/JSPrismarine/commit/d2e80757443cca0569efe15357866c01a8e8229b) Thanks [@filiphsps](https://github.com/filiphsps)! - RakNet's unconnected pong and NetherNet's join status and LAN advertisement now name the software, `JSPrismarine`, in the field Bedrock Dedicated Server fills with the level name, as other third-party servers do. Protocol 2225 now lists Minecraft 1.26.61 and 1.26.62 beside 1.26.60, since the hotfixes kept its protocol number and wire layout, and the server list advertises 1.26.62.

- [#3017](https://github.com/JSPrismarine/JSPrismarine/pull/3017) [`fc6c19c`](https://github.com/JSPrismarine/JSPrismarine/commit/fc6c19c34f7ba9af48c2aa0c8bf7d75b05788436) Thanks [@filiphsps](https://github.com/filiphsps)! - The wire layout walker, which decodes when the compiled decoder is unavailable, defines each decoded field and fallback as an own property, as the compiled decoder does. Assigning them used to run the inherited `__proto__` setter for a field of that name, so an object value became the payload's prototype instead of a field.
- Updated dependencies [[`3d07749`](https://github.com/JSPrismarine/JSPrismarine/commit/3d07749f87f00a669397d4720ca6fb28fbe92545), [`ce4370c`](https://github.com/JSPrismarine/JSPrismarine/commit/ce4370ce748cd2a122d75d0c674e2e8660d33175), [`5ca8ea8`](https://github.com/JSPrismarine/JSPrismarine/commit/5ca8ea810ac561c9c35ff1648cdf49ffa922379e), [`d82f8b2`](https://github.com/JSPrismarine/JSPrismarine/commit/d82f8b218de94e51ae474d78a44960c93dd33964), [`e069aee`](https://github.com/JSPrismarine/JSPrismarine/commit/e069aeec377e288603352901756e024f8bf7610c), [`aed0570`](https://github.com/JSPrismarine/JSPrismarine/commit/aed057021fc0c9169a6e3ec78c2b37b0b54d798a), [`778fb37`](https://github.com/JSPrismarine/JSPrismarine/commit/778fb37670bb087a056e33802ebeef39b1eccc2f)]:
  - @jsprismarine/binaryutils@0.21.0
  - @jsprismarine/blocks@0.21.0
  - @jsprismarine/content@0.21.0
  - @jsprismarine/items@0.21.0
  - @jsprismarine/math@0.21.0
  - @jsprismarine/minecraft@0.21.0
  - @jsprismarine/nbt@0.21.0
  - @jsprismarine/recipes@0.21.0

## 0.20.0

### Patch Changes

- [#2945](https://github.com/JSPrismarine/JSPrismarine/pull/2945) [`7f8040c`](https://github.com/JSPrismarine/JSPrismarine/commit/7f8040c97c2d5b8de33303a9d5cfcf5c2c2c7ba9) Thanks [@filiphsps](https://github.com/filiphsps)! - Move the bodies of the flat packets onto declarative wire layouts. Each class keeps its payload
  shape and writes the same bytes. The layout definitions, such as `animateEntityPacket` and
  `unlockedRecipesPacket`, are now exported from the package.
- Updated dependencies [[`f030c63`](https://github.com/JSPrismarine/JSPrismarine/commit/f030c63e5c6269288d8dc576bddde160eda3cc74), [`4871ae6`](https://github.com/JSPrismarine/JSPrismarine/commit/4871ae64bf290095e3af06a7d7e13206d2989d16)]:
  - @jsprismarine/binaryutils@0.20.0
  - @jsprismarine/minecraft@0.20.0
  - @jsprismarine/math@0.20.0
  - @jsprismarine/nbt@0.20.0
  - @jsprismarine/blocks@0.20.0
  - @jsprismarine/items@0.20.0
  - @jsprismarine/recipes@0.20.0
  - @jsprismarine/content@0.20.0

## 0.19.2

### Patch Changes

- [#2941](https://github.com/JSPrismarine/JSPrismarine/pull/2941) [`6940e89`](https://github.com/JSPrismarine/JSPrismarine/commit/6940e89cc065ec5076aebb2dbc373cf0bd1cb50e) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency @mtcute/wasm to v0.32.8
- Updated dependencies []:
  - @jsprismarine/binaryutils@0.19.2
  - @jsprismarine/blocks@0.19.2
  - @jsprismarine/content@0.19.2
  - @jsprismarine/items@0.19.2
  - @jsprismarine/math@0.19.2
  - @jsprismarine/minecraft@0.19.2
  - @jsprismarine/nbt@0.19.2
  - @jsprismarine/recipes@0.19.2

## 0.19.1

### Patch Changes

- Updated dependencies []:
  - @jsprismarine/blocks@0.19.1
  - @jsprismarine/items@0.19.1
  - @jsprismarine/recipes@0.19.1
  - @jsprismarine/binaryutils@0.19.1
  - @jsprismarine/content@0.19.1
  - @jsprismarine/math@0.19.1
  - @jsprismarine/minecraft@0.19.1
  - @jsprismarine/nbt@0.19.1

## 0.19.0

### Patch Changes

- Updated dependencies [[`9a914c5`](https://github.com/JSPrismarine/JSPrismarine/commit/9a914c5e493a7aac47bdf7d1e21fa9f53f3d0622), [`47d5d19`](https://github.com/JSPrismarine/JSPrismarine/commit/47d5d19bdc211dda8ca06b979dc5645791b63801), [`e785c39`](https://github.com/JSPrismarine/JSPrismarine/commit/e785c393143af8f1812350c7de218f809d6e5c8e)]:
  - @jsprismarine/blocks@0.19.0
  - @jsprismarine/math@0.19.0
  - @jsprismarine/nbt@0.19.0
  - @jsprismarine/minecraft@0.19.0
  - @jsprismarine/items@0.19.0
  - @jsprismarine/recipes@0.19.0
  - @jsprismarine/binaryutils@0.19.0
  - @jsprismarine/content@0.19.0

## 0.18.0

### Patch Changes

- [`8f946da`](https://github.com/JSPrismarine/JSPrismarine/commit/8f946da228aef4f47cf78f6cb579bf40438d7d3b) Thanks [@filiphsps](https://github.com/filiphsps)! - Describe `CameraSplinePacket`, `CurrentStructureFeaturePacket` and `SyncWorldClocksPacket` as declarative wire layouts, exported as `cameraSplinePacket`, `currentStructureFeaturePacket` and `syncWorldClocksPacket`. The packet classes are unchanged, and each layout writes the same bytes as its class.

- [#2890](https://github.com/JSPrismarine/JSPrismarine/pull/2890) [`2ed840e`](https://github.com/JSPrismarine/JSPrismarine/commit/2ed840e8fd0ec1651fbba1bdfb3e2ab728c8bfe1) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency glob to v13.0.7

- [#2893](https://github.com/JSPrismarine/JSPrismarine/pull/2893) [`2d468b0`](https://github.com/JSPrismarine/JSPrismarine/commit/2d468b068fa56b158a7fe43168368dbef0c49015) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency vite to v8.3.6

- [#2902](https://github.com/JSPrismarine/JSPrismarine/pull/2902) [`0a03bb6`](https://github.com/JSPrismarine/JSPrismarine/commit/0a03bb69b0c8b11d9432f8f306111b66d7ff3596) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency glob to v14

- [`cd2a60d`](https://github.com/JSPrismarine/JSPrismarine/commit/cd2a60d428ee7f983601dc0fdf2638bdec7e4fe5) Thanks [@filiphsps](https://github.com/filiphsps)! - Name the built files `index.js` and so on instead of `index.es.js`. Every `exports`, `main`, `module` and `bin` path in the packages points at the new names, so a consumer that imports through a package name needs no change; one that reaches into `dist/` by file name has to drop the `.es`.
- Updated dependencies [[`2ed840e`](https://github.com/JSPrismarine/JSPrismarine/commit/2ed840e8fd0ec1651fbba1bdfb3e2ab728c8bfe1), [`2d468b0`](https://github.com/JSPrismarine/JSPrismarine/commit/2d468b068fa56b158a7fe43168368dbef0c49015), [`0a03bb6`](https://github.com/JSPrismarine/JSPrismarine/commit/0a03bb69b0c8b11d9432f8f306111b66d7ff3596), [`cd2a60d`](https://github.com/JSPrismarine/JSPrismarine/commit/cd2a60d428ee7f983601dc0fdf2638bdec7e4fe5)]:
  - @jsprismarine/binaryutils@0.18.0
  - @jsprismarine/blocks@0.18.0
  - @jsprismarine/content@0.18.0
  - @jsprismarine/items@0.18.0
  - @jsprismarine/math@0.18.0
  - @jsprismarine/minecraft@0.18.0
  - @jsprismarine/nbt@0.18.0
  - @jsprismarine/recipes@0.18.0

## 0.17.0

### Minor Changes

- [#2661](https://github.com/JSPrismarine/JSPrismarine/pull/2661) [`9061024`](https://github.com/JSPrismarine/JSPrismarine/commit/9061024a45c9e8b00be4963b61406d7474f2f82d) Thanks [@filiphsps](https://github.com/filiphsps)! - Remove CommonJS package outputs

### Patch Changes

- [#2795](https://github.com/JSPrismarine/JSPrismarine/pull/2795) [`1a9fad5`](https://github.com/JSPrismarine/JSPrismarine/commit/1a9fad5a52f9a21c4c43d34e85c3ec462c34573c) Thanks [@filiphsps](https://github.com/filiphsps)! - Assemble packet batches in pre-sized buffers and expose a transient packet encoder for synchronous framing.

- [#2795](https://github.com/JSPrismarine/JSPrismarine/pull/2795) [`7238fbe`](https://github.com/JSPrismarine/JSPrismarine/commit/7238fbe48bf5853fc86e3f0bccb332050f1c717e) Thanks [@filiphsps](https://github.com/filiphsps)! - Compile declarative wire layouts into straight-line encoders and decoders.

- [#2795](https://github.com/JSPrismarine/JSPrismarine/pull/2795) [`d499106`](https://github.com/JSPrismarine/JSPrismarine/commit/d49910658d7aa57fedfe32512977f79aa0023832) Thanks [@filiphsps](https://github.com/filiphsps)! - Write varlongs and UTF-8 strings directly into reserved stream capacity to reduce encoding overhead.

- [#2795](https://github.com/JSPrismarine/JSPrismarine/pull/2795) [`a31852f`](https://github.com/JSPrismarine/JSPrismarine/commit/a31852ffef421e2f267847a81102781165b407e0) Thanks [@filiphsps](https://github.com/filiphsps)! - Cache the version-gate check for each immutable packet definition.

- [#2795](https://github.com/JSPrismarine/JSPrismarine/pull/2795) [`3007468`](https://github.com/JSPrismarine/JSPrismarine/commit/300746857aedf99c2329414eb9da1e06fb8749a5) Thanks [@filiphsps](https://github.com/filiphsps)! - Add an opt-in full-flush fragment batch prototype

- [#2795](https://github.com/JSPrismarine/JSPrismarine/pull/2795) [`0d60c16`](https://github.com/JSPrismarine/JSPrismarine/commit/0d60c161c06ca65e42ea0e694164956738cdc4c7) Thanks [@filiphsps](https://github.com/filiphsps)! - Inflate small inbound batches synchronously to avoid waiting on the shared worker pool.

- [#2795](https://github.com/JSPrismarine/JSPrismarine/pull/2795) [`64b8573`](https://github.com/JSPrismarine/JSPrismarine/commit/64b8573fc7ad1f5a9c6dfa319433feab7804f250) Thanks [@filiphsps](https://github.com/filiphsps)! - Support negotiated ZLib, Snappy, and no-compression batch algorithms, while keeping ZLib as the default.

- [#2795](https://github.com/JSPrismarine/JSPrismarine/pull/2795) [`9770942`](https://github.com/JSPrismarine/JSPrismarine/commit/977094203278d4f13434bd487c069a986b565b75) Thanks [@filiphsps](https://github.com/filiphsps)! - Add request-mode subchunk delivery with client blob-cache reuse.
- Updated dependencies [[`183e92c`](https://github.com/JSPrismarine/JSPrismarine/commit/183e92c7f577bc34608555a13aaa88fd64f61530), [`ac02142`](https://github.com/JSPrismarine/JSPrismarine/commit/ac021424a6534c7b023d1288b6d78da999a65fb0), [`09d523c`](https://github.com/JSPrismarine/JSPrismarine/commit/09d523c5fbd04af60800bee5ad2b12f2a7619e02), [`d499106`](https://github.com/JSPrismarine/JSPrismarine/commit/d49910658d7aa57fedfe32512977f79aa0023832), [`9061024`](https://github.com/JSPrismarine/JSPrismarine/commit/9061024a45c9e8b00be4963b61406d7474f2f82d), [`0560f8f`](https://github.com/JSPrismarine/JSPrismarine/commit/0560f8fe0c92da772f9013fd05a318d543b948dd), [`3934d28`](https://github.com/JSPrismarine/JSPrismarine/commit/3934d281e96f022a0d57c95d8de99794ed6dd244)]:
  - @jsprismarine/minecraft@0.17.0
  - @jsprismarine/math@0.17.0
  - @jsprismarine/blocks@0.17.0
  - @jsprismarine/items@0.17.0
  - @jsprismarine/binaryutils@0.17.0
  - @jsprismarine/nbt@0.17.0
  - @jsprismarine/content@0.17.0
  - @jsprismarine/recipes@0.17.0

## 0.16.0

### Minor Changes

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`01d95b3`](https://github.com/JSPrismarine/JSPrismarine/commit/01d95b3a07c6924cf90386536e6d4a69deaa407c) Thanks [@filiphsps](https://github.com/filiphsps)! - Implement the eight packets protocol 2225 added.
  
  Their ids have been in the 2225 table since the delta codec landed, as protocol surface a codec
  knew about but could not build, so a 1.26.60 session decoded each to `null`. All eight now have
  a declarative layout and a packet class: the two matchmaking packets, the two stonecutter ones,
  `SetPassengerOfBlock`, `ServerboundCursorItemDrag`, and the two audio content packets.
  
  Every layout is read off Mojang's v1.26.60 release schemas, the `metadata.zip` this repository
  already pins, using the ordinals and serialization options those schemas declare. That decides
  two things a careless reading gets wrong: an integer marked `Compression` is a ZigZag varint
  rather than a fixed-width little-endian value, which is what `Recipe Index` is, and a property
  the schema leaves out of `required` travels behind a presence byte. No capture exercises these
  packets, because a vanilla login sends none of them, so each definition carries its ordinals and
  a round-trip test instead; `docs/research/protocol-2225-added-packets.md` records the provenance.
  
  Registering a packet now resolves its id against the newest registered codec rather than 2193,
  since a packet a later protocol added has no id at the older one.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`ef12ef8`](https://github.com/JSPrismarine/JSPrismarine/commit/ef12ef8dee0fb445a80811306d20c44aabeb237d) Thanks [@filiphsps](https://github.com/filiphsps)! - Four fixes the `@jsprismarine/protocol` payload builders found by comparing generated payloads against
  a captured Bedrock Dedicated Server 1.26.51.1 session.
  
  `@jsprismarine/nbt` now types an empty list `TAG_End`, which is what a Bedrock Dedicated Server
  writes, instead of `TAG_Byte`. That was the only byte of disagreement across the 98 captured block
  definitions: `minecraft:red_shrub` turns its collision box off with no boxes in it, and the writer
  gave the resulting empty list an element type the server never writes. All 98 now read and rewrite
  byte for byte, and the generated definitions match the capture byte for byte too. The reader
  already accepted both forms and still does, so worlds this server has already written load
  unchanged. A behavior fix, so `patch` under
  [the versioning policy](https://github.com/JSPrismarine/JSPrismarine/blob/master/docs/versioning.md)
  below `1.0.0`.
  
  `@jsprismarine/protocol` gains four things. `CreativeContentPacket` and `CraftingDataPacket` moved
  here from `@jsprismarine/prismarine` and take plain payload types rather than the server's `Item`
  and `Recipe` classes, so any package that builds those payloads can now be checked against them.
  `CraftingDataPacket` carries a `potionMixes` list, where the old one wrote a literal zero and the
  brewing recipes could not be sent at all. `BlockRuntimeId` holds the FNV-1a 32 hash and the little
  endian state serialization that decide a block's runtime id, which `@jsprismarine/prismarine` had
  one copy of and the protocol package another; it reproduces all 1065 `network_id` values the
  captured creative catalog carries. The packet index exports every member type a `StartGame` payload
  is built from, so a consumer no longer deep imports `@jsprismarine/protocol/bedrock/packet/StartGamePacket`
  to name a `BlockProperty` or a `GameRule`. Moving public API in is a feature, which the versioning
  policy maps to `minor` below `1.0.0`.
  
  `@jsprismarine/prismarine` keeps `CreativeContentPacket`, `CraftingDataPacket` and `BlockRuntimeIds`
  with the same public interfaces and the same bytes on the wire; each now builds the payload and
  hands it to the protocol package rather than carrying its own copy of the format.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`f0294ef`](https://github.com/JSPrismarine/JSPrismarine/commit/f0294ef0b8e358f4fda308d7c8f1c901bf1bf3e7) Thanks [@filiphsps](https://github.com/filiphsps)! - Move protocol codec construction, packet lookup, version metadata, and handshake filtering into
  `@jsprismarine/protocol`. Prismarine now passes captured item, block, and world data through
  `ProtocolContext`, and no longer re-exports the Protocol namespace, packet barrel, or identifier
  compatibility API. Server packet dispatch is held by `PacketHandlerRegistry`, and Prismarine
  declares the Brigadier dependency its command source and public declarations import.
  
  `ServerName` now receives protocol metadata directly instead of reading `getIdentifiers()` from
  the Prismarine server object.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`c3277be`](https://github.com/JSPrismarine/JSPrismarine/commit/c3277be5928541348011c503daaf74c671050d20) Thanks [@filiphsps](https://github.com/filiphsps)! - Unify StartGame protocol layouts under one version-stamped packet.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`d5056d3`](https://github.com/JSPrismarine/JSPrismarine/commit/d5056d3fe5f8d2be49f42d3d03edab591bedf55a) Thanks [@filiphsps](https://github.com/filiphsps)! - Every packet wire layout now lives in `@jsprismarine/protocol`, so a third party can speak the
  Bedrock protocol without the server package. The eight layouts the server still defined -
  AddActor, AddPlayer, GameRulesChanged, InventoryTransaction, PlayerList, PlayerSkin,
  SetActorData and UpdateAttributes - join the protocol package's registry, together with the
  structures they carry: `NetworkUtil`, `Attribute`, `Metadata`, `SyncedProperties`, `GameRule`,
  `PassengerOfBlock`, `UUID`, `Skin`, `PlayerListEntry`, the inventory transaction's bodies and a
  `NetworkItemStackDescriptor` codec. The protocol package gains a dependency on
  `@jsprismarine/math` for the positions those structures carry.
  
  The server re-exports each moved structure from its old path, so existing imports keep working.
  `network/codec/prismarineWireDefinitions` and `network/wire/fieldTypes` are gone - the one
  registry is `wireDefinitions` - and `AddPlayerPacket.carriedItem` is the stack descriptor the
  layout carries rather than an `Item`; the packet's own `item` property is unchanged.

### Patch Changes

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`30c3b75`](https://github.com/JSPrismarine/JSPrismarine/commit/30c3b757659005a41f24948cb22c1aad2d7c0a8d) Thanks [@filiphsps](https://github.com/filiphsps)! - Move the painting spawn packet and its typed payload into the protocol package.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`94378af`](https://github.com/JSPrismarine/JSPrismarine/commit/94378afa7703ea12239c4837f8b18fbc4b5974cc) Thanks [@filiphsps](https://github.com/filiphsps)! - Move diagnostics and telemetry packet codecs into Protocol.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`d4d0080`](https://github.com/JSPrismarine/JSPrismarine/commit/d4d00808c51e69517519dd35cc4071952387c88b) Thanks [@filiphsps](https://github.com/filiphsps)! - Move the animate entity packet codec into the protocol package.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`d5dc760`](https://github.com/JSPrismarine/JSPrismarine/commit/d5dc760107a1dbc9c5ba9eb5fc9fb544d725c02d) Thanks [@filiphsps](https://github.com/filiphsps)! - Project explicit Bedrock item display names into item registry component data.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`c140ef6`](https://github.com/JSPrismarine/JSPrismarine/commit/c140ef6e3072eb97c7a8b123876ea08726ed9910) Thanks [@filiphsps](https://github.com/filiphsps)! - Use scalar Bedrock item components when projecting item registry properties.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`e0b6601`](https://github.com/JSPrismarine/JSPrismarine/commit/e0b6601c7d15192bf5067a4b6c0dd7aa6741e2f9) Thanks [@filiphsps](https://github.com/filiphsps)! - Move the block actor data packet codec into the protocol package.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`09979cd`](https://github.com/JSPrismarine/JSPrismarine/commit/09979cd9e3d6e3971f7d3e3d370f9a32473b8bf4) Thanks [@filiphsps](https://github.com/filiphsps)! - Move UpdatePlayerGameTypePacket into protocol.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`ff19749`](https://github.com/JSPrismarine/JSPrismarine/commit/ff19749df1f7e776064bd80a13547dcc9c421ac1) Thanks [@filiphsps](https://github.com/filiphsps)! - Move the book edit packet and its typed operation data into the protocol package.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`c9d1849`](https://github.com/JSPrismarine/JSPrismarine/commit/c9d1849bc559d8222140b20852f7af89074660d6) Thanks [@filiphsps](https://github.com/filiphsps)! - Move Education, photo, warning, settings, and store-offer packets into Protocol.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`14ff23a`](https://github.com/JSPrismarine/JSPrismarine/commit/14ff23ad9b2df838457f98d58fcef567d7242d68) Thanks [@filiphsps](https://github.com/filiphsps)! - Move `SetSpawnPositionPacket` into the protocol package.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`153ef65`](https://github.com/JSPrismarine/JSPrismarine/commit/153ef650f6a99338115fac97ce4face3a59ededf) Thanks [@filiphsps](https://github.com/filiphsps)! - Move SetPlayerGameTypePacket into protocol.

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

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`9ec832e`](https://github.com/JSPrismarine/JSPrismarine/commit/9ec832e9cb80462b10f2f9584af2e73bc327a498) Thanks [@filiphsps](https://github.com/filiphsps)! - Move the command block update packet codec into the protocol package.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`5a0b34b`](https://github.com/JSPrismarine/JSPrismarine/commit/5a0b34b3da74e8c0d4d1e83ddab701563c9505ce) Thanks [@filiphsps](https://github.com/filiphsps)! - Move the movement prediction correction packet codec into the protocol package.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`3d31eca`](https://github.com/JSPrismarine/JSPrismarine/commit/3d31ecaa4cb2b13394deacdfc3b95ae4eb0de51e) Thanks [@filiphsps](https://github.com/filiphsps)! - Move the clientbound debug renderer packet codec into the protocol package.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`eee1692`](https://github.com/JSPrismarine/JSPrismarine/commit/eee1692f9692eb172a6ba6abbb64e46daa060a9c) Thanks [@filiphsps](https://github.com/filiphsps)! - Move ability, permission, and inventory option packets into protocol.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`2244da2`](https://github.com/JSPrismarine/JSPrismarine/commit/2244da2ab1a8f6b1f46d42a68de40af4e8023e2d) Thanks [@filiphsps](https://github.com/filiphsps)! - Move the server player position packet codec into Protocol.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`2f86764`](https://github.com/JSPrismarine/JSPrismarine/commit/2f86764d56a7e9ae5038854c27dd8fc9b3dfd0de) Thanks [@filiphsps](https://github.com/filiphsps)! - Move LevelChunkPacket into Protocol with versioned fields

- [#2656](https://github.com/JSPrismarine/JSPrismarine/pull/2656) [`1606252`](https://github.com/JSPrismarine/JSPrismarine/commit/16062522d82a4d15282a6bdf4bb027394cacd3e6) Thanks [@filiphsps](https://github.com/filiphsps)! - Carry `Cloud Height` and `Render Clouds` in `DimensionDefinition` at protocol 2225. The structure is now a declarative field list gated by `SINCE_2225`, and `DimensionDataPacket` writes and reads each definition in the layout of the connection's protocol version. The `DimensionDefinition` constructor gains `cloudHeight` and `renderClouds` after `defaultBiome`, both defaulted, and `serialize`/`deserialize` accept an optional protocol version that defaults to 2193.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`2c459cd`](https://github.com/JSPrismarine/JSPrismarine/commit/2c459cd2ab8822f0364c1ce8e473cf0487b294a8) Thanks [@filiphsps](https://github.com/filiphsps)! - Project Java tool rules to Bedrock digger data

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`c776757`](https://github.com/JSPrismarine/JSPrismarine/commit/c77675747b1bb4ef14e48c28dda0865bdd232ad2) Thanks [@filiphsps](https://github.com/filiphsps)! - Move the packet stream base into the protocol package.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`38422a0`](https://github.com/JSPrismarine/JSPrismarine/commit/38422a034cfdd5efd8956bbd4552830a103a8a18) Thanks [@filiphsps](https://github.com/filiphsps)! - Move resource pack chunk transfer packets into protocol.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`5a0d8e1`](https://github.com/JSPrismarine/JSPrismarine/commit/5a0d8e1cc55a81414223aa2089fce8301776f8f7) Thanks [@filiphsps](https://github.com/filiphsps)! - Move UpdateAdventureSettingsPacket into protocol.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`56487c6`](https://github.com/JSPrismarine/JSPrismarine/commit/56487c6347873aedbc3c828b2e532ea13a10fb00) Thanks [@filiphsps](https://github.com/filiphsps)! - Move command packet codecs into the protocol package.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`7af8680`](https://github.com/JSPrismarine/JSPrismarine/commit/7af86809e55ed550b22a4d04118e1532d729262d) Thanks [@filiphsps](https://github.com/filiphsps)! - Move cache and session state packet codecs into protocol.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`0627e9b`](https://github.com/JSPrismarine/JSPrismarine/commit/0627e9be0fbf1813ed28999742165c4ed9ca3a4d) Thanks [@filiphsps](https://github.com/filiphsps)! - Move NetworkChunkPublisherUpdatePacket into protocol.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`d1a241c`](https://github.com/JSPrismarine/JSPrismarine/commit/d1a241c40329c0cb5a1c7ad49c2896d89bdae2a1) Thanks [@filiphsps](https://github.com/filiphsps)! - Move actor and world state packet codecs into the protocol package.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`b6b916f`](https://github.com/JSPrismarine/JSPrismarine/commit/b6b916fa7328a12b7467f9112791d3281cd43cfb) Thanks [@filiphsps](https://github.com/filiphsps)! - Use Protocol's TextPacket for chat messages

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`8687de7`](https://github.com/JSPrismarine/JSPrismarine/commit/8687de7e31ac990b5b0b79c0b9059db2c127d106) Thanks [@filiphsps](https://github.com/filiphsps)! - Move container open, close, and property packets into protocol.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`ccfb982`](https://github.com/JSPrismarine/JSPrismarine/commit/ccfb982275c8bcfa98de89f61048daeff811819c) Thanks [@filiphsps](https://github.com/filiphsps)! - Move matchmaking and audio content packets into protocol.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`1150058`](https://github.com/JSPrismarine/JSPrismarine/commit/1150058a0dad77ee54871f7c4ba234ef3d8c79b8) Thanks [@filiphsps](https://github.com/filiphsps)! - Move MovePlayerPacket and PositionMode into Protocol

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`fb2eeaa`](https://github.com/JSPrismarine/JSPrismarine/commit/fb2eeaa6c76b546d45742c3cca1800c512a04e63) Thanks [@filiphsps](https://github.com/filiphsps)! - Move scoreboard packet codecs into the protocol package.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`91bdbee`](https://github.com/JSPrismarine/JSPrismarine/commit/91bdbee54178fda1cfa835e4eda6a51f8ffa0c59) Thanks [@filiphsps](https://github.com/filiphsps)! - Add Inventory Transaction to Protocol and resolve server item stacks at the Prismarine boundary.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`86526cc`](https://github.com/JSPrismarine/JSPrismarine/commit/86526cc6d8e3422b6154963f75715fc3f7fba376) Thanks [@filiphsps](https://github.com/filiphsps)! - Move map, world-event, sound, position-tracking, and sub-chunk request packets into protocol.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`f198a15`](https://github.com/JSPrismarine/JSPrismarine/commit/f198a156a8c307c941efd01a4bd4604eba0f5626) Thanks [@filiphsps](https://github.com/filiphsps)! - Send Bedrock item tag memberships and declared icon textures in the item registry component data.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`4c88047`](https://github.com/JSPrismarine/JSPrismarine/commit/4c88047abd9a979343d8f0ab9393dacd1a037275) Thanks [@filiphsps](https://github.com/filiphsps)! - Send the four join payloads from the content registries. `StartGamePacket`'s block properties,
  `ItemRegistryPacket`, `CreativeContentPacket` and `CraftingDataPacket` are written from
  `ServerContent` when `content-packs` is on, and from the captured tables when it is off, which is
  still the default. `joinContentPayloads` builds them once at startup, logs what the build sends and
  warns about what it had to invent, and returns nothing rather than throwing, so a build whose
  payloads cannot be produced leaves every packet on the path it used before.
  
  Measured against the captures for the vanilla pack stack: all 98 block definitions come out byte
  identical and the whole `StartGamePacket` matches the captured path; all 1606 items both sides name
  take the capture's number, component flag and version; and the creative menu is the same 1980
  entries in the same order with the same ids, metas, block ids and groups, 175 of which now carry
  the NBT the old path dropped. Creative picks are read against the menu that went out, so the two
  cannot disagree about which entry a position names.
  
  Two gaps are recorded rather than hidden. Mojang's vanilla behavior pack files seven items under
  pre-flattening names (`minecraft:fish`, `minecraft:muttonRaw` and five more) that a dedicated
  server renames before writing its table, so those seven travel with ids of this server's own; all
  seven modern names are in the registry as well. And the item component compounds come from Java's
  components rather than Mojang's tables, so none of the 78 captured compounds is reproduced byte for
  byte; `@jsprismarine/protocol` measures that gap field by field.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`3204465`](https://github.com/JSPrismarine/JSPrismarine/commit/320446537230cbe4830ff9ca0bffa05133cf0592) Thanks [@filiphsps](https://github.com/filiphsps)! - Move the lab table packet codec and its wire enums into the protocol package.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`88db8cd`](https://github.com/JSPrismarine/JSPrismarine/commit/88db8cdc94238bbdec632ca8451d8f36bf4b2416) Thanks [@filiphsps](https://github.com/filiphsps)! - Move the lectern update packet codec into the protocol package.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`9611f5d`](https://github.com/JSPrismarine/JSPrismarine/commit/9611f5d1588935528a0fa5dbd95b8ab08498739a) Thanks [@filiphsps](https://github.com/filiphsps)! - Move the level event packet codec into the protocol package.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`e3a0042`](https://github.com/JSPrismarine/JSPrismarine/commit/e3a0042b06e7493219bd869523775a0f10423440) Thanks [@filiphsps](https://github.com/filiphsps)! - Move inventory content and slot encoding into Protocol

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`934b5d2`](https://github.com/JSPrismarine/JSPrismarine/commit/934b5d22e8c158cde43c80ea9df8d7589e8bcafa) Thanks [@filiphsps](https://github.com/filiphsps)! - Move purchase receipt packet serialization into Protocol and adapt the server handler to its typed payload.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`88c985e`](https://github.com/JSPrismarine/JSPrismarine/commit/88c985edcb1666f9e15c79eb4c3ee2ee1f134e62) Thanks [@filiphsps](https://github.com/filiphsps)! - Move the map item data packet codec and marker types into the protocol package.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`ab2abdd`](https://github.com/JSPrismarine/JSPrismarine/commit/ab2abddd4567a51630e851566dc55a226d0cbccd) Thanks [@filiphsps](https://github.com/filiphsps)! - Move gameplay status packet codecs into protocol.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`b786016`](https://github.com/JSPrismarine/JSPrismarine/commit/b78601670a934710ae604a88a33e47aaaff408ab) Thanks [@filiphsps](https://github.com/filiphsps)! - Move dropped-item and player-spawn packet codecs into Protocol and pass their typed payload data from the server.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`7a20ad8`](https://github.com/JSPrismarine/JSPrismarine/commit/7a20ad80c99ab96a461e1a37c363cf1d64904d8e) Thanks [@filiphsps](https://github.com/filiphsps)! - Move AvailableCommands packet encoding and its command wire structures into Protocol.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`fec76ec`](https://github.com/JSPrismarine/JSPrismarine/commit/fec76ec7039ebf9543a62cc4167732f16754927c) Thanks [@filiphsps](https://github.com/filiphsps)! - Move entity equipment packet codecs into the protocol package and resolve item descriptors with the receiving connection's protocol context.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`6b0d00b`](https://github.com/JSPrismarine/JSPrismarine/commit/6b0d00bd2876ba30c45e45aa8e1d31b535050f27) Thanks [@filiphsps](https://github.com/filiphsps)! - Move sound packets into protocol.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`57e3422`](https://github.com/JSPrismarine/JSPrismarine/commit/57e34226bd0f570548282994e088db7213f7fdc8) Thanks [@filiphsps](https://github.com/filiphsps)! - Move the network settings handshake packets and compression threshold values into Protocol, and send typed payloads from the server handler.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`1427d68`](https://github.com/JSPrismarine/JSPrismarine/commit/1427d68b60d21a54c1a077792f71be0eccdac36e) Thanks [@filiphsps](https://github.com/filiphsps)! - Move actor, player, and emote packet codecs into the protocol package.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`b46c7f5`](https://github.com/JSPrismarine/JSPrismarine/commit/b46c7f5886ad6ce3aa0468630995743af6dc4cfd) Thanks [@filiphsps](https://github.com/filiphsps)! - Move 2225 stonecutter and cursor drag packets into protocol.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`f3f9fc3`](https://github.com/JSPrismarine/JSPrismarine/commit/f3f9fc3e9918a58054715f1923ad7e88b1804d91) Thanks [@filiphsps](https://github.com/filiphsps)! - Move the serverbound pack setting change packet into the protocol package.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`537865c`](https://github.com/JSPrismarine/JSPrismarine/commit/537865cfe62a996b4f17872021d86ae87373b786) Thanks [@filiphsps](https://github.com/filiphsps)! - Route field-based packet codecs through the shared protocol NetworkPacket base.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`a7192d2`](https://github.com/JSPrismarine/JSPrismarine/commit/a7192d24a34fc313bb255d8ff083a81515e567fb) Thanks [@filiphsps](https://github.com/filiphsps)! - Move the player enchant options packet codec into the protocol package.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`3f5537f`](https://github.com/JSPrismarine/JSPrismarine/commit/3f5537fb7ff52b79b5a5211c96c1e38545e32f98) Thanks [@filiphsps](https://github.com/filiphsps)! - Move player location and motion prediction packet codecs into the protocol package.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`c889ff9`](https://github.com/JSPrismarine/JSPrismarine/commit/c889ff93e1ab889d16fe0b6ddf401693e1ef2837) Thanks [@filiphsps](https://github.com/filiphsps)! - Move registry packet codecs into protocol and read captured actor, biome, and jigsaw data from ProtocolContext.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`f82703f`](https://github.com/JSPrismarine/JSPrismarine/commit/f82703f58e970ee0dcfbcc71bf7070b43247cc93) Thanks [@filiphsps](https://github.com/filiphsps)! - Move registry-to-payload builders and injected protocol data into `@jsprismarine/protocol`, and
  update Prismarine to use the protocol payload API directly.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`5ada190`](https://github.com/JSPrismarine/JSPrismarine/commit/5ada190f45738827cd2b67328404ce49226aea56) Thanks [@filiphsps](https://github.com/filiphsps)! - Move the pick-block popup packet codec into Protocol.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`220290c`](https://github.com/JSPrismarine/JSPrismarine/commit/220290cf27e6ffeea04c6e0fc2e4d2e124ab4341) Thanks [@filiphsps](https://github.com/filiphsps)! - Move the automation behavior-tree packet codec into Protocol.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`7bbe9d6`](https://github.com/JSPrismarine/JSPrismarine/commit/7bbe9d66c3bc2f032f0fbc98f4c10c1cfaabfc35) Thanks [@filiphsps](https://github.com/filiphsps)! - Use Protocol's typed party change packet and party id limit.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`b6cdccf`](https://github.com/JSPrismarine/JSPrismarine/commit/b6cdccf53598c32a024a774033b6cc4b06fd3da8) Thanks [@filiphsps](https://github.com/filiphsps)! - Use protocol NetworkPacket across server networking.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`703bf42`](https://github.com/JSPrismarine/JSPrismarine/commit/703bf42237b001abcacbbdfbd67d3a8ed9de555e) Thanks [@filiphsps](https://github.com/filiphsps)! - Move `RespawnPacket` into the protocol package.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`cf0908c`](https://github.com/JSPrismarine/JSPrismarine/commit/cf0908cb644c07241cb0cef6c8f4acf4282e7d59) Thanks [@filiphsps](https://github.com/filiphsps)! - Decode protocol 2225 item stack request actions.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`4855bcc`](https://github.com/JSPrismarine/JSPrismarine/commit/4855bcc3a5fffef4b6a2e362415caa6f672126dd) Thanks [@filiphsps](https://github.com/filiphsps)! - Move PlayerFogPacket into protocol.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`1825a4c`](https://github.com/JSPrismarine/JSPrismarine/commit/1825a4cf5443453bf306e6282c31c80446fd59e5) Thanks [@filiphsps](https://github.com/filiphsps)! - Move PlayerHotbarPacket into the protocol package.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`587b01a`](https://github.com/JSPrismarine/JSPrismarine/commit/587b01a9e42381394bfc195c5a5597315145a1e8) Thanks [@filiphsps](https://github.com/filiphsps)! - Move anvil damage and block pick packet codecs into Protocol and use its typed block positions in the server handlers.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`f3501ba`](https://github.com/JSPrismarine/JSPrismarine/commit/f3501ba313b497cbd28fd465a962867a08738e32) Thanks [@filiphsps](https://github.com/filiphsps)! - Move the serverbound loading screen packet into the protocol package.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`5f838b2`](https://github.com/JSPrismarine/JSPrismarine/commit/5f838b2c01ab875611fefd411c05a18f3172f26a) Thanks [@filiphsps](https://github.com/filiphsps)! - Move LoginPacket framing into Protocol and leave identity parsing in the server.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`f5c7d59`](https://github.com/JSPrismarine/JSPrismarine/commit/f5c7d591d3fe46e95c5058c2114c382ecc61784a) Thanks [@filiphsps](https://github.com/filiphsps)! - Move block event packet serialization into Protocol and use its block-position structure.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`8086b8c`](https://github.com/JSPrismarine/JSPrismarine/commit/8086b8c5b689736084844b4ed11587df9d432fbf) Thanks [@filiphsps](https://github.com/filiphsps)! - Move ChangeDimensionPacket into the protocol package.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`62c83dd`](https://github.com/JSPrismarine/JSPrismarine/commit/62c83dda69b32e25c7d21207b30c3a07fde22609) Thanks [@filiphsps](https://github.com/filiphsps)! - Lowercase command registry enum values and send atlas keys for vanilla items that need explicit icons.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`e2fcf7a`](https://github.com/JSPrismarine/JSPrismarine/commit/e2fcf7afa78e58a5a768d0f42abc035e50389a33) Thanks [@filiphsps](https://github.com/filiphsps)! - Move settings-command serialization into Protocol and adapt the server handler to its typed payload.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`61c3417`](https://github.com/JSPrismarine/JSPrismarine/commit/61c3417ea32f651a7add6275c6ef81fbbfda3611) Thanks [@filiphsps](https://github.com/filiphsps)! - Move the structure editor packet codecs and settings structure into the protocol package.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`18b2fa6`](https://github.com/JSPrismarine/JSPrismarine/commit/18b2fa6dfe248dc201e6d9a232413831dcaf7060) Thanks [@filiphsps](https://github.com/filiphsps)! - Move the sub-client login packet codec into the protocol package.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`a0d4b3f`](https://github.com/JSPrismarine/JSPrismarine/commit/a0d4b3fc39cc6ad3637e7b81ad535ae5afd869fd) Thanks [@filiphsps](https://github.com/filiphsps)! - Move resource pack exchange packets into Protocol

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`3cb7c4d`](https://github.com/JSPrismarine/JSPrismarine/commit/3cb7c4d773526e3bc45a7cb786a37b199cde00ad) Thanks [@filiphsps](https://github.com/filiphsps)! - Move world-time and health packet codecs into the protocol package.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`168bbb6`](https://github.com/JSPrismarine/JSPrismarine/commit/168bbb6c45890879074549cab88cf987a5fef829) Thanks [@filiphsps](https://github.com/filiphsps)! - Move PlayerActionPacket wire codec and action types into Protocol

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`ef39583`](https://github.com/JSPrismarine/JSPrismarine/commit/ef395830d28b1b242b20a7246c8bb6ec781f5f4c) Thanks [@filiphsps](https://github.com/filiphsps)! - Project Bedrock block placer components

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`3549805`](https://github.com/JSPrismarine/JSPrismarine/commit/354980555c096e06c6a54c8d06a3710fa247a6b2) Thanks [@filiphsps](https://github.com/filiphsps)! - Pass per-connection ProtocolContext data through packet encode and decode paths.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`152ff12`](https://github.com/JSPrismarine/JSPrismarine/commit/152ff1277534718f1c46827040b5f9e18fd806d8) Thanks [@filiphsps](https://github.com/filiphsps)! - Move modal form request and response packets into protocol.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`9847149`](https://github.com/JSPrismarine/JSPrismarine/commit/9847149ce4428d5a4c166f9ec4d87c78f7406d83) Thanks [@filiphsps](https://github.com/filiphsps)! - Move `PlayerAuthInputPacket` and its wire structures into Protocol. Prismarine now resolves item descriptors and block positions at the handler boundary, and Protocol can read and write item stack requests carried by player input.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`0e208a5`](https://github.com/JSPrismarine/JSPrismarine/commit/0e208a5c1b79d9d568083e6cc6f473c6df89b33b) Thanks [@filiphsps](https://github.com/filiphsps)! - Move the transfer packet and its wire codec into the protocol package.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`439eb59`](https://github.com/JSPrismarine/JSPrismarine/commit/439eb59cfd5c5bea9050c4945b8a57f0038ecd66) Thanks [@filiphsps](https://github.com/filiphsps)! - Preserve captured Bedrock components for vanilla items

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`1e7a45b`](https://github.com/JSPrismarine/JSPrismarine/commit/1e7a45b8f9209c7844a76693b019ddb040bdd475) Thanks [@filiphsps](https://github.com/filiphsps)! - Move the synchronized block update packet codec into the protocol package.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`eb85543`](https://github.com/JSPrismarine/JSPrismarine/commit/eb85543638be38c53b604d70e11358ba72c9f61f) Thanks [@filiphsps](https://github.com/filiphsps)! - Move the soft enum update packet and its codec into the protocol package.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`25fcdf8`](https://github.com/JSPrismarine/JSPrismarine/commit/25fcdf8b3d3835ecb66c0d4effe0da1a80b95368) Thanks [@filiphsps](https://github.com/filiphsps)! - Move the trade update packet codec into the protocol package.

- [#2628](https://github.com/JSPrismarine/JSPrismarine/pull/2628) [`cd01052`](https://github.com/JSPrismarine/JSPrismarine/commit/cd01052548178421cd323b316d77d87374cee9dc) Thanks [@filiphsps](https://github.com/filiphsps)! - Project Java repair materials into Bedrock item components

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`912f83e`](https://github.com/JSPrismarine/JSPrismarine/commit/912f83eb3dd233d756506e1d6a309ed780fde00a) Thanks [@filiphsps](https://github.com/filiphsps)! - Move server-authoritative inventory request codecs into Protocol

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

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`8a368eb`](https://github.com/JSPrismarine/JSPrismarine/commit/8a368ebb1f02d851ba3f8585a37639b4a418d9c8) Thanks [@filiphsps](https://github.com/filiphsps)! - Move Education automation and NPC request packets into Protocol.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`1b92d98`](https://github.com/JSPrismarine/JSPrismarine/commit/1b92d984399f419962640740bfd8f689a3c5c5d3) Thanks [@filiphsps](https://github.com/filiphsps)! - Move the spawn experience orb packet implementation into the protocol package.

- [#2633](https://github.com/JSPrismarine/JSPrismarine/pull/2633) [`20a16d1`](https://github.com/JSPrismarine/JSPrismarine/commit/20a16d1aec16579eaf25b61f7eeffd261408ef3b) Thanks [@filiphsps](https://github.com/filiphsps)! - Move command permission and difficulty packet codecs into the protocol package.
- Updated dependencies [[`f5ea701`](https://github.com/JSPrismarine/JSPrismarine/commit/f5ea701bd7297d63eb524be1d4b76c07cf204569), [`d5dc760`](https://github.com/JSPrismarine/JSPrismarine/commit/d5dc760107a1dbc9c5ba9eb5fc9fb544d725c02d), [`c140ef6`](https://github.com/JSPrismarine/JSPrismarine/commit/c140ef6e3072eb97c7a8b123876ea08726ed9910), [`91a7a0b`](https://github.com/JSPrismarine/JSPrismarine/commit/91a7a0bfac2eac8c81961d5263e54b53dc0c3fc5), [`ea083fb`](https://github.com/JSPrismarine/JSPrismarine/commit/ea083fb8d67d0c285724b73bf94b41947afc4013), [`f33a57c`](https://github.com/JSPrismarine/JSPrismarine/commit/f33a57c3750488f1ed77a441ab26b7c1086eff68), [`f3fa1c6`](https://github.com/JSPrismarine/JSPrismarine/commit/f3fa1c6bf9096223ac9d2b0396bcc71cd04e244e), [`57f252b`](https://github.com/JSPrismarine/JSPrismarine/commit/57f252b2781508290fac2e842cf37fb652467d66), [`d4afedd`](https://github.com/JSPrismarine/JSPrismarine/commit/d4afeddfc1a6016173261b800813e9f248208db8), [`89a02c8`](https://github.com/JSPrismarine/JSPrismarine/commit/89a02c81dd66293ab2b303851aad61c891535081), [`bfb9a31`](https://github.com/JSPrismarine/JSPrismarine/commit/bfb9a31a40c8173f1b811ee63b2308f357c47fd0), [`b3a2a6f`](https://github.com/JSPrismarine/JSPrismarine/commit/b3a2a6f2d8baca370c541439257bfb4dc4786902), [`b6eccf4`](https://github.com/JSPrismarine/JSPrismarine/commit/b6eccf49493ed702c5c13eb831ad9fa54258a47d), [`e17199e`](https://github.com/JSPrismarine/JSPrismarine/commit/e17199e28be25659495b398dc05d6a48baa2b593), [`18f0d0c`](https://github.com/JSPrismarine/JSPrismarine/commit/18f0d0ca7bfb691c75d2d2453eb21b0126e4a4e3), [`d4a2a0b`](https://github.com/JSPrismarine/JSPrismarine/commit/d4a2a0b2787e171583e6db0aec1b750e8aeb1e95), [`9f58b70`](https://github.com/JSPrismarine/JSPrismarine/commit/9f58b7012e39f08ef869149252312f3617c5d057), [`440e164`](https://github.com/JSPrismarine/JSPrismarine/commit/440e164b88f43548c9c4fe8ae896387157f21701), [`2c459cd`](https://github.com/JSPrismarine/JSPrismarine/commit/2c459cd2ab8822f0364c1ce8e473cf0487b294a8), [`d220519`](https://github.com/JSPrismarine/JSPrismarine/commit/d220519e2e460148a90cbde9d643033e27bf8f5e), [`e678a6a`](https://github.com/JSPrismarine/JSPrismarine/commit/e678a6a48dd00568f1186f37f2d460b1c898f059), [`28b5c00`](https://github.com/JSPrismarine/JSPrismarine/commit/28b5c00af0d5377e7030e82d409b6def544619ba), [`a540a4c`](https://github.com/JSPrismarine/JSPrismarine/commit/a540a4cc5879f62d5d3b39d59100200af8e3d313), [`a4abb61`](https://github.com/JSPrismarine/JSPrismarine/commit/a4abb61b7a03101b4f22ebab35da281066530430), [`2d20fee`](https://github.com/JSPrismarine/JSPrismarine/commit/2d20fee23b5fd58cf78dfa12b266f074dab110b8), [`bbda9ea`](https://github.com/JSPrismarine/JSPrismarine/commit/bbda9ea5c0ed57fe60e93c25d6131234a7e8e049), [`f198a15`](https://github.com/JSPrismarine/JSPrismarine/commit/f198a156a8c307c941efd01a4bd4604eba0f5626), [`c1591b1`](https://github.com/JSPrismarine/JSPrismarine/commit/c1591b1e567a51dc80ecbbdfdbdc8e7c7f4f6c42), [`08de1ba`](https://github.com/JSPrismarine/JSPrismarine/commit/08de1bac21f3c5785a02649e4faa11d9a11f82b0), [`ef12ef8`](https://github.com/JSPrismarine/JSPrismarine/commit/ef12ef8dee0fb445a80811306d20c44aabeb237d), [`5e47439`](https://github.com/JSPrismarine/JSPrismarine/commit/5e474396321b54f696760962ceb9d24b85917640), [`fc10888`](https://github.com/JSPrismarine/JSPrismarine/commit/fc10888391866037519afbf8e057d4ecece48757), [`6bac6b1`](https://github.com/JSPrismarine/JSPrismarine/commit/6bac6b173e5e283b4e6e3d106268319caa51ed40), [`9d93172`](https://github.com/JSPrismarine/JSPrismarine/commit/9d931725e8d48fab773c2fe9f659b2f3e1d26325), [`f0584a3`](https://github.com/JSPrismarine/JSPrismarine/commit/f0584a381c6bab5c61e5aa2cd3782218bc8d74e7), [`0d1512e`](https://github.com/JSPrismarine/JSPrismarine/commit/0d1512e0d028a2644883407b03ff20fe7c224633), [`4ab02e5`](https://github.com/JSPrismarine/JSPrismarine/commit/4ab02e5cf76b88f09ba19106e971337c1da2d1b9), [`b96ce93`](https://github.com/JSPrismarine/JSPrismarine/commit/b96ce93238f3efd66c709f213cd8d5d42fc8f425), [`a3db50e`](https://github.com/JSPrismarine/JSPrismarine/commit/a3db50eef709e1d2e3848d71383d6801d5f69773), [`cc8b110`](https://github.com/JSPrismarine/JSPrismarine/commit/cc8b1109b9c174940cdd4549615a05affb459b9a), [`ef39583`](https://github.com/JSPrismarine/JSPrismarine/commit/ef395830d28b1b242b20a7246c8bb6ec781f5f4c), [`35e7df5`](https://github.com/JSPrismarine/JSPrismarine/commit/35e7df54b5bba03f65c9e3a972bac32b01ba4fe4), [`13792da`](https://github.com/JSPrismarine/JSPrismarine/commit/13792daea4f024f559c9392e93328694db22e164), [`8b1bf1b`](https://github.com/JSPrismarine/JSPrismarine/commit/8b1bf1b337e7cb9e1d8f61d8df8b42e2b2badcb6), [`a645006`](https://github.com/JSPrismarine/JSPrismarine/commit/a645006caa290b45c728b7ad87435249091cbd56), [`bffe7a8`](https://github.com/JSPrismarine/JSPrismarine/commit/bffe7a89abe4151001fe7a8c323f5ce31ad55d1c), [`23450ee`](https://github.com/JSPrismarine/JSPrismarine/commit/23450ee6e61092c05e2cebeca492c95b28e8da0d), [`cd01052`](https://github.com/JSPrismarine/JSPrismarine/commit/cd01052548178421cd323b316d77d87374cee9dc)]:
  - @jsprismarine/minecraft@0.16.0
  - @jsprismarine/items@0.16.0
  - @jsprismarine/blocks@0.16.0
  - @jsprismarine/content@0.16.0
  - @jsprismarine/nbt@0.16.0
  - @jsprismarine/recipes@0.16.0
  - @jsprismarine/binaryutils@0.16.0
  - @jsprismarine/math@0.16.0

## 0.15.2

### Patch Changes

- Updated dependencies []:
  - @jsprismarine/binaryutils@0.15.2
  - @jsprismarine/minecraft@0.15.2
  - @jsprismarine/nbt@0.15.2

## 0.15.1

### Patch Changes

- Updated dependencies []:
  - @jsprismarine/binaryutils@0.15.1
  - @jsprismarine/minecraft@0.15.1
  - @jsprismarine/nbt@0.15.1

## 0.15.0

### Minor Changes

- [#2585](https://github.com/JSPrismarine/JSPrismarine/pull/2585) [`6bac604`](https://github.com/JSPrismarine/JSPrismarine/commit/6bac604599b909ba32f93fc855de11e88455d184) Thanks [@filiphsps](https://github.com/filiphsps)! - Replace `as` type assertions with inferred types, type guards and narrower parameter types across the packages.
  
  Most of the change is internal, but a few public signatures moved so the compiler can carry the type instead of a cast:
  
  - **brigadier.** `ArgumentType.parse` receives an `ArgumentParseContext<S>` (the dispatcher's context builder, which is what it always got at runtime) instead of a `CommandContext`. `ParseResults.getExceptions()` holds `Error` values, since argument parsers throw plain errors. `CommandContext.getLastChild()` no longer claims it can return `null`. `ArgumentType` and `ArgumentParseContext` are exported from the package root.
  - **protocol.** `DataItem` is built from one `DataItemEntry` whose `type` tag decides the type of `value`, and exposes `getId`, `getType` and `getValue`. `NetworkStructure.deserialize` now returns a real instance: it used to copy the prototype with `Object.assign`, which copies nothing, so a decoded `BlockPos` or `Vec3` had no `serialize` method and failed `instanceof`.
  - **raknet.** `ServerName` takes a `ServerNameSource` naming the two methods it reads instead of `any`.
  - **client.** `ClientPacketRegistry` exports an `isPacket(packet, id)` guard that narrows `DecodedPacket.data` by id. The handshake rejects a JWT claim that is present but not a string with the existing clear error instead of a later `TypeError`.
  - **minecraft.** `BlockSchemaProperty.type` is the union of the three NBT tags the palette uses, so a palette with a new tag fails type-checking instead of slipping through as a string.
  - **prismarine.** The command dispatcher is typed over `CommandExecutor`, with typed `literal`/`argument` builders and runtime-checked argument accessors; selectors and relative coordinates from the console fail with a clear error instead of a `TypeError`, and relative `~` coordinates, which threw on every use, now work. `Metadata` stores typed entries so a value that does not match its `FlagType` is a compile error. Several managers take the narrow slice of `Server` they use (`BanManager`, `BlockManager`, `PacketRegistry`, `RecipeManager`, `CreativeInventory`), so tests build plain doubles. A shorthand ambient module had typed every import from `@jsprismarine/bedrock-data` as `any` inside the package; it is gone, so the generated types reach the compiler.
  - **logger, nbt, leveldb.** No signature changes. `Logger.getNamespace` returns an empty string instead of throwing when `Error.stack` is undefined, and `NBTTagCompound` getters return the default for a tag of the wrong kind instead of throwing.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`277da2e`](https://github.com/JSPrismarine/JSPrismarine/commit/277da2ed6c76cb85b500863cd5243ebf935e5ba0) Thanks [@filiphsps](https://github.com/filiphsps)! - Rename the `SocialGamePublishSettings` enum in `structure/LevelSettings` to `GamePublishSetting`, the docs' name. Members and values are unchanged.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`a848770`](https://github.com/JSPrismarine/JSPrismarine/commit/a8487700bb0534a0a3b7415671a69edbb8628e3a) Thanks [@filiphsps](https://github.com/filiphsps)! - `PlayStatus` members now carry the docs' names: `LoginFailedClient` is `LoginFailed_ClientOld`, `LoginFailedServer` is `LoginFailed_ServerOld`, `LoginFailedInvalidTenant` is `LoginFailed_InvalidTenant`, `LoginFailedVanillaEdu` and `LoginFailedEduVanilla` are `LoginFailed_EditionMismatchEduToVanilla` and `LoginFailed_EditionMismatchVanillaToEdu`, `LoginFailedServerFull` is `LoginFailed_ServerFullSubClient`, and `LoginFailedEditorVanilla` and `LoginFailedVanillaEditor` are `LoginFailed_EditorMismatchEditorToVanilla` and `LoginFailed_EditorMismatchVanillaToEditor`. Values are unchanged.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`1cbf13d`](https://github.com/JSPrismarine/JSPrismarine/commit/1cbf13d6fbf30be2e747057cbe2805d286e8f6a6) Thanks [@filiphsps](https://github.com/filiphsps)! - `PlayerActionType` members now carry the docs' names in PascalCase: `START_BREAK` is `StartDestroyBlock`, `JUMP` is `StartJump`, `BUILD_DENIED` is `DenyDestroyBlock`, `CREATIVE_PLAYER_DESTROY_BLOCK` is `CreativeDestroyBlock`, `DIMENSION_CHANGE_ACK` is `ChangeDimensionAck`, `START_SPRINT` is `StartSprinting`, and so on for every member. Values are unchanged.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`f4f55c1`](https://github.com/JSPrismarine/JSPrismarine/commit/f4f55c1664bdff45e0d35c90f400b4bc3b3f6691) Thanks [@filiphsps](https://github.com/filiphsps)! - Rename the `MovementType` enum to `PositionMode`, the name the Bedrock docs give the Position Mode byte of `MovePlayerPacket`. Its members `Reset` and `Pitch` are now `Respawn` and `OnlyHeadRot`, matching the docs. Values are unchanged.

- [#2595](https://github.com/JSPrismarine/JSPrismarine/pull/2595) [`5fd1c5e`](https://github.com/JSPrismarine/JSPrismarine/commit/5fd1c5ed275a800446ee803e6145b26a626928ef) Thanks [@filiphsps](https://github.com/filiphsps)! - The shared wire structures in `@jsprismarine/protocol` now encode what protocol 2193 specifies, checked against hand-built byte vectors.
  
  `DataItem` wrote one type byte where the docs have a one-of selector (varuint32) followed by the variant's own type byte, wrote a `Byte` value unsigned and an `Int64` value as a fixed eight bytes instead of a varint64. `ActorLink` gains the sixth field, `Vehicle Angular Velocity`. `PropertySyncData` never wrote its `Float Entries List` and could not deserialize. `ItemInstanceUserData` wrote a version byte and a compound even when it had none, used varint string lengths where the lists carry int16 lengths, and had no way to carry a shield's blocking tick; the marker is now derived from whether a compound is present, and `deserialize` takes a `shield` flag because nothing on the wire says a tick follows. `NetworkItemStackDescriptor` dropped a supplied `userDataBuffer`. `UUID` threw a `RangeError` for any half at or above 2^63, which is half of all random UUIDs. `ItemData` wrote `Item Id` as a varuint, which cannot carry a block item's negative id, and omitted `Item Version` and `Item Component Data`; the new `ItemVersion` enum names the version values.
  
  Constructor signatures changed: `ActorLink` takes `vehicleAngularVelocity`, `ItemData` takes `version` and an optional `componentData`, and `ItemInstanceUserData` takes the compound (or null) first with the lists and blocking tick in its config.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`5b96d5a`](https://github.com/JSPrismarine/JSPrismarine/commit/5b96d5ac59cfbc754a3977aeaaa57e9991a1404a) Thanks [@filiphsps](https://github.com/filiphsps)! - Rename the `TextType` enum to `TextPacketType`, the docs' name for the Message Type of `TextPacket`. Members now use the docs' names: `Translation` is `Translate`, `System` is `SystemMessage`, and `JsonWhisper`, `Json`, `JsonAnnouncement` are `TextObjectWhisper`, `TextObject`, `TextObjectAnnouncement`. Values are unchanged.

### Patch Changes

- [#2577](https://github.com/JSPrismarine/JSPrismarine/pull/2577) [`74722e8`](https://github.com/JSPrismarine/JSPrismarine/commit/74722e8b07e5865ca42b04ff81503f2a0559bd0b) Thanks [@filiphsps](https://github.com/filiphsps)! - Add the batch layer to `@jsprismarine/protocol`, and a socketless RakNet pair to `@jsprismarine/raknet`.
  
  **`BatchCodec` and `CompressionCodec`.** The outermost Minecraft layer - `0xFE`, an optional algorithm byte, then length-prefixed packets - as something both sides of a connection can use, and which knows nothing about what a packet *is*. A batch is a list of opaque buffers, which is what lets it serve a client, a server and a proxy alike.
  
  The distinction it draws that the server's `BatchPacket` does not: the algorithm byte is present if and only if compression has been *negotiated*, which is not the same as this batch being compressed. `RequestNetworkSettings` and `NetworkSettings` carry no prefix; from the next packet onward every batch carries one, and a peer may set it to `0xff` whenever compressing would not pay. Those are two codecs - `BatchCodec.uncompressed()` and `BatchCodec.compressed()` - rather than one boolean.
  
  Three things fall out of writing it as a codec rather than a packet:
  
  - **A compression threshold**, so a small payload goes out uncompressed and says so, instead of deflate reliably making it larger. Mojang's threshold of 0 means "never compress"; read as a plain `byteLength >= threshold` it would have meant the exact opposite.
  - **Bounded inflation.** A batch arrives inside one RakNet message, so the compressed bytes are bounded at roughly 2.8 MiB by reassembly - what they *expand* to was bounded by nothing, and both a client and a server read compressed bytes from a peer they have not authenticated. zlib now enforces a ceiling itself.
  - **Strict splitting.** Every declared length is checked against what actually remains, and the error says at which offset the batch went wrong. An empty batch yields no packets: the `do/while` this replaces always ran once and read a varint out of nothing.
  
  `BatchCodecInterop.test.ts` in `@jsprismarine/prismarine` pins the two implementations together, byte for byte in both directions. They will not be swapped for one another in a single commit - the client is built on the codec while the server still runs `BatchPacket` - so for as long as both exist, a disagreement between them is a client that cannot talk to this server.
  
  **`LoopbackSocket`.** A connected RakNet pair with no sockets under it, for running a server in the same process as its client. The server keeps talking to a `RakNetSession` and cannot tell it is not on a wire.
  
  Framing, ordering, acknowledgment, reassembly and the connected handshake are the ordinary `Session`, unmodified - the alternative, handing frames across directly, would have meant reimplementing `Session.handlePacket`, and single player would then run *similar* code to multiplayer rather than the same code. What is skipped is the offline exchange, which exists only to discover a path MTU and a guid across a network that is not there.
  
  Two details it has to get right: delivery goes through a microtask, so a packet answered inline does not nest a second delivery inside the first; and the MTU is 8 KiB rather than "as large as possible", because `Frame` writes its content length *in bits* into an unsigned 16 bit field and anything past 8191 bytes silently wraps it. That is still five and a half times what a real connection negotiates, so a chunk batch that fragments seventeen ways on the wire fragments three ways here.
  
  `Loopback.test.ts` runs the same five scenarios twice, once over real sockets and once in memory, and asserts the two agree.

- [#2577](https://github.com/JSPrismarine/JSPrismarine/pull/2577) [`6b60a88`](https://github.com/JSPrismarine/JSPrismarine/commit/6b60a88e40ad9751ea177f4273779869486de7e0) Thanks [@filiphsps](https://github.com/filiphsps)! - Move JSBinaryUtils into the monorepo as `@jsprismarine/binaryutils`.
  
  It was developed in its own repository and consumed here as a pinned npm dependency, which meant a
  change to the binary stream needed a release there before it could be used here. It now lives in
  `packages/binaryutils` and every consumer resolves it through the workspace, so it builds, typechecks
  and tests together with the packages that use it.
  
  The published name changes: `@jsprismarine/jsbinaryutils` is deprecated on npm and its last release
  re-exports this package, so existing installs keep working. The API is unchanged.
  
  Two things came along with the jump from the pinned 5.5.3 to current: `write()` accepted a
  `Uint8Array` in its signature but called `Buffer#copy` on it, so anything not already a `Buffer`
  threw at runtime — it now uses `set`. And the single internal `buffer` field is split into a read and
  a write buffer, so code reaching past the public API to assign `.buffer` no longer populates the read
  side; use `setReadBuffer()`.
  
  `@jsprismarine/protocol` also gained the dependency in its manifest — it imported the package while
  relying on it being hoisted into the root `node_modules`.

- [#2577](https://github.com/JSPrismarine/JSPrismarine/pull/2577) [`5cd4d0a`](https://github.com/JSPrismarine/JSPrismarine/commit/5cd4d0aaf1b101135135157e9f11c55c4c73a5f9) Thanks [@filiphsps](https://github.com/filiphsps)! - A load-testing harness: N synthetic players against a server, and the numbers they produce.
  
  `Fleet` connects a fleet at a configured rate, ticks each bot's behaviors at the server's own twenty per second, and reports what happened - login latency percentiles, RakNet round trip, bytes and packets per direction, how many of the requested bots actually got in, and what each refusal was. A bot that fails to connect is recorded and left out rather than aborting the run, because "how many of five hundred got in" is usually the question being asked.
  
  Everything random comes from one seed, derived per bot rather than shared. `Math.random` cannot be seeded, and a run that cannot be repeated is not a measurement: two runs against the same server have to differ because the *server* behaved differently. A single generator handed to five hundred bots would have them take turns drawing from one sequence, so what each did would depend on how the others were scheduled - which is the non-determinism the seed exists to remove.
  
  Four behaviors, deliberately separable, because a load test is a question and the question is usually about one kind of traffic: `walk` (chunk streaming and entity tracking), `look` (the broadcast path, without touching streaming), `chat` (fan-out - two hundred bots speaking once each is forty thousand deliveries), and `break` (the three-step action sequence a real client sends).
  
  It lives in `packages/client/src/bot/` rather than in a package of its own: it is under a thousand lines, it depends only on the client, and nothing will ever depend on it.
  
  **A command line, `jsp-client`**, in the same package and for the same reason - the command line is a way of driving the client, not a separate product.
  
  ```
  jsp-client bot   --host <address> --count <n> [--behavior walk,chat,break]
                   [--duration 10m] [--ramp 5/s] [--seed 1234] [--view-distance 4]
                   [--report report.json]
  jsp-client connect --host <address> [--name Steve]
  jsp-client ping    --host <address>
  ```
  
  Built on `node:util.parseArgs` rather than a dependency: the repository has no argument library anywhere, Node 21 is already the engine requirement, and a binary that has to stay `bun build --compile`-able has every reason not to grow a dependency tree for five flags. A bare `--duration 60` means sixty *seconds*, because the alternative reading wastes an afternoon. It exits 2 for a command line it cannot read and 1 when any bot failed to get in, so it works as a CI gate and not only as something to read.
  
  **Five more packets migrated to `NetworkPacket<T>`** - `MovePlayer`, `PlayerAction`, `RequestChunkRadius`, `ChunkRadiusUpdated` and `LevelChunk` - each pinned against the server's own class byte for byte. Two carry traps worth naming: `MovePlayer`'s length depends on one of its own bytes, since the teleport fields exist only for a teleport, and `PlayerAction` writes its block positions with an *unsigned* y, so writing all three signed encodes every height above 63 one byte differently and the reader takes the block face out of the middle of a coordinate. `LevelChunk` reads its envelope and hands the terrain over unparsed, which is what lets a bot skip the expensive half of the packet that makes up most of a server's output.
  
  Two more bugs the real binary found that the tests could not:
  
  - **Nothing kept the process alive.** Every handle the client owns is `unref`ed so a library never holds its host process open, which in a process whose only job *is* that client leaves nothing holding the event loop. Node exited between the first await and the answer: `ping` printed nothing, the fleet connected nobody, and both returned zero. Invisible under a test runner, which keeps the loop alive by itself.
  - **The report's round-trip time was always `-`.** A report is produced after the run ends, and the RTT lived only on a session that had already been torn down, so the number no report ever saw was the one the harness existed to measure. The transport keeps the last live measurement now.
  
  **`ClientSocket.kill` closed its socket one tick too early.** `disconnect` queues a DISCONNECTION_NOTIFICATION and `dgram.send` is asynchronous however immediate the priority was, so closing the handle in the same tick dropped the datagram and the goodbye was never sent. The server then held the session until it timed out - ten seconds counting against the player limit - and a fleet that reconnected found the server full of clients that had already left. Found by the harness itself, on the fifth fleet of a test run.

- [#2577](https://github.com/JSPrismarine/JSPrismarine/pull/2577) [`5cd4d0a`](https://github.com/JSPrismarine/JSPrismarine/commit/5cd4d0aaf1b101135135157e9f11c55c4c73a5f9) Thanks [@filiphsps](https://github.com/filiphsps)! - The client can log in. `@jsprismarine/client` connects to a Bedrock server, completes the handshake and stands in the world - proved by a test that boots a real `Server` in-process and joins it with nothing mocked in between.
  
  **`@jsprismarine/auth`, new.** The login identity: the JWT chain, the client data blob, and the P-384 key both are signed with. A package of its own because the proxy shares it - it needs to *verify* an incoming chain when acting as a server in online mode, which a client never does. A provider is chosen at the edge of the application, so which one is in play is a deployment decision rather than a build-time one. `OfflineAuthProvider` signs the single self-signed chain link a real client sends when it is not signed in, and generates its key per instance, because the key *is* the identity: five hundred bots under one name still need five hundred of them.
  
  The default skin is generated from flat color blocks laid over the regions the classic humanoid geometry samples. Mojang's textures cannot be redistributed and a client that refused to log in without one would be useless. It is also not optional in the way it looks: the server builds a `Skin` out of the client data and dereferences eighteen fields without checking any of them, so a client that omits one crashes the login handler rather than being refused.
  
  **Ten packets migrated to `NetworkPacket<T>`** - the ones a join cannot do without. `Login` is among them, and is encodable for the first time: `LoginPacket.encodePayload` had been a commented-out block with a hardcoded chain in it since it was written. `StartGame` is deliberately partial, reading the fields a client cannot function without and stopping; the rest is positional and would have to be modeled in full before any of it could be read. Stopping early is safe because a batch length-delimits each packet.
  
  **`@jsprismarine/client`, rebuilt.** It was a 230-line proof of concept that could not finish a handshake - it hardcoded RakNet protocol 10 against this repository's own 11, drove a *server* session by passing itself as `this as any`, and sent a Login that encoded nothing. It is now a transport seam, a packet registry with no `Server` in the signature, a batching session and a login state machine, and it depends on `@jsprismarine/protocol` rather than on the server.
  
  Three bugs found by pointing it at a real server:
  
  - **Inbound batches were dispatched out of order.** Decoding is asynchronous because inflating runs on libuv's thread pool, so a batch takes as long as its *size* says, and a large one was overtaken by every small one that arrived while it was still inflating. A 37 KiB `StartGame` surfacing after the `PlayStatus` that was meant to follow it is not a slow `StartGame`, it is a missing one - the login failed with "the server spawned us without ever sending StartGame" while the packet was still inflating. Inbound is now a chain, the receiving mirror of the one `MinecraftSession` already kept on the way out.
  - **`ResourcePackResponsePacket.encodePayload` could not be read by its own `decodePayload`**: a spare `writeUnsignedShortLE(0)` sat in front of the count. Latent while only the server handled this packet, which decodes and never writes one.
  - **`World.getPlayerData` raised "Player has no XUID"** for every unauthenticated player - a case `LoginHandler` explicitly permits, `savePlayerData` has always written a file for, and the very next line already had a fallback for. It logged as an error on every offline join. Reader and writer now share one key.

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

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`b176610`](https://github.com/JSPrismarine/JSPrismarine/commit/b176610cbad718b946e0144aec3fbe118a329eeb) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `AddVolumeEntityPacket` (id 166), which carries a volume entity's network id, its components as network NBT, its JSON identifier and instance name, its min and max bounds, its dimension, and the engine version it was written for.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`44eacb3`](https://github.com/JSPrismarine/JSPrismarine/commit/44eacb30f3c214dbe3ac6179d0ad18df49d7ce36) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `AgentActionEventPacket` (id 181) with its `AgentActionType` enum, numbered from 1 as the client writes it.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`513ded0`](https://github.com/JSPrismarine/JSPrismarine/commit/513ded056f2857f2206c9c12fe8b86923fa9ea56) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `AgentAnimationPacket` (id 304) with its `AgentAnimation` enum.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`d158cd1`](https://github.com/JSPrismarine/JSPrismarine/commit/d158cd1a9e9daabf3fc0f7c4d229ec1783fc1a1a) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `AwardAchievementPacket` (id 309) with an `AchievementId` enum carrying the wire values of `MinecraftEventing::AchievementIds`.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`69c8c8b`](https://github.com/JSPrismarine/JSPrismarine/commit/69c8c8be34bea5b6b86e34e76702f82e912d09b5) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `CameraAimAssistActorPriorityPacket` (id 339): a list of `AimAssistActorPriorityData` entries, each four little-endian int32s (`Preset Index`, `Category Index`, `Actor Index`, `Priority Value`), as protocol 2193 defines.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`45e2180`](https://github.com/JSPrismarine/JSPrismarine/commit/45e21809b6517e710b6d675375b35a1015d5d6dc) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `CameraAimAssistPacket` (id 316): `Preset Id`, `View Angle`, `Distance`, `Target Mode`, `Action`, and `Show Debug Render`, in the order protocol 2193 defines, with the `CameraAimAssistTargetMode` and `CameraAimAssistAction` enums.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`b60eb24`](https://github.com/JSPrismarine/JSPrismarine/commit/b60eb241bf2cb4efa47f802f67244644d079b290) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `CameraAimAssistPresetsPacket` (id 320) and the structures it lists: `CameraAimAssistCategoryDefinition`, `CameraAimAssistCategoryPriorities`, and `CameraAimAssistPresetDefinition`. Categories come first, then presets, then the `Operation` byte, in the order protocol 2193 defines.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`252710e`](https://github.com/JSPrismarine/JSPrismarine/commit/252710ecac704f75053a3ab2998da56f6a74e5d3) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `CameraInstructionPacket` (id 300) with a `CameraInstruction` structure covering the set, clear, fade, target, remove target, field of view, spline, attach to entity and detach from entity parts, plus the `EasingType` enum and the `EasingFunction` string names.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`ee36e67`](https://github.com/JSPrismarine/JSPrismarine/commit/ee36e67f668a141c8fea4e25c68acc67aab318f3) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `CameraPresetsPacket` (id 198) with a `CameraPreset` structure and the `CameraAudioListener`, `AimAssistTargetMode` and `ControlScheme` enums. `NetworkBinaryStream` gains `readOptional` and `writeOptional` for fields Cereal binds as `brstd::optional<T>`: a presence byte, then the value.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`dc254e3`](https://github.com/JSPrismarine/JSPrismarine/commit/dc254e3444729fcec772e269741496ad24d0a4c2) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `CameraSplinePacket` (id 338) and the `CameraSplineDefinition` structure with the `CameraSplineType` enum: named camera paths from behavior packs, each with an optional spline type, control points and progress and rotation key frames whose easing is optional.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`36cce55`](https://github.com/JSPrismarine/JSPrismarine/commit/36cce5505a3b9498b12d6d6d676199d224559090) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `ChangeMobPropertyPacket` (id 182), which sets one data-driven property on a mob.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`c6ae6ee`](https://github.com/JSPrismarine/JSPrismarine/commit/c6ae6ee9c4fba9ef58124d3d96b3c62713c51658) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `ClientCameraAimAssistPacket` (id 321): `Camera Preset Id`, `Action`, and `Allow aim assist`, in the order protocol 2193 defines, with the `ClientCameraAimAssistAction` enum.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`f7c3678`](https://github.com/JSPrismarine/JSPrismarine/commit/f7c3678c0ce868a4240a1c41e68ab2c9e06fa670) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `ClientboundAttributeLayerSyncPacket` (id 345) with its `Data` tagged variant (`UpdateAttributeLayersData`, `UpdateAttributeLayerSettingsData`, `UpdateEnvironmentAttributesData`, `RemoveEnvironmentAttributesData`) as a discriminated union on `AttributeLayerSyncDataType`, plus the `AttributeLayerData`, `AttributeLayerSettings`, `EnvironmentAttributeData` and `NoiseAlignment` structures and the `BoolAttributeOperation`, `FloatAttributeOperation` and `ColorAttributeOperation` enums.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`8f80b82`](https://github.com/JSPrismarine/JSPrismarine/commit/8f80b82f2d9f3e5ed58b3c72f9fbdd46be53f6dc) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `ClientboundCloseFormPacket` (id 310), the empty packet a server sends to close every server form on the client.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`3d1383d`](https://github.com/JSPrismarine/JSPrismarine/commit/3d1383d3be610562d340519258d24c3792483f56) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `ClientboundControlSchemeSetPacket` (id 327), which carries a `ControlScheme` (the enum `CameraPreset` uses) as one byte, numbered as protocol 2193 defines.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`cebaebc`](https://github.com/JSPrismarine/JSPrismarine/commit/cebaebcb4d05adb428e749ab3492ae8c2b490eb3) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `ClientboundDataStorePacket` (id 330) and the `DataStoreUpdate` structure it shares with `ServerboundDataStorePacket`. Each `Updates` entry is a tagged variant over `Data Store Update`, `Data Store Change`, and `Data Store Removal`, in the order protocol 2193 defines.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`8b69964`](https://github.com/JSPrismarine/JSPrismarine/commit/8b69964a6aa92258025e8a63df11d15e7c574b57) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `ClientboundTextureShiftPacket` (id 336) with the `TextureShiftAction` enum: an action byte, the collection and step names, the step list, two varuint64 tick lengths and an enabled flag.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`5803605`](https://github.com/JSPrismarine/JSPrismarine/commit/5803605491d65c38f335e7b32cb16503334b2af1) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `ClientboundUpdateSoundDataPacket` (id 348): `Server Sound Handle` as a little-endian uint64, then seven update slots, each a varuint32 alternative index (`Stop`, `SetVolume`, `SetPitch`, `Fade`, `SeekTo`, `Pause`, `Resume`) followed by that alternative's float32 fields.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`02be069`](https://github.com/JSPrismarine/JSPrismarine/commit/02be069794557206af5ede656b0ccba4894a9a75) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `CodeBuilderSourcePacket` (id 178) with the `CodeBuilderOperation`, `CodeBuilderCategory`, and `CodeBuilderCodeStatus` enums, each written as one byte in the order protocol 2193 defines.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`242cd92`](https://github.com/JSPrismarine/JSPrismarine/commit/242cd92e03b3a7efb106bc9678c3d3677e6da889) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `ContainerRegistryCleanupPacket` (id 317) and the `FullContainerName` structure it lists: a `ContainerUiId` byte, then an optional `Dynamic ID` written as a presence byte and a little-endian uint32.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`1574fdb`](https://github.com/JSPrismarine/JSPrismarine/commit/1574fdb63320fc99e02cf2a4c80b8b12226a29e0) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `CreatePhotoPacket` (id 171), the Education Edition request to turn a portfolio photo into a photo item: `Raw ID` as a little-endian uint64, then the `Photo Name` and `Photo Item Name` strings.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`567faa0`](https://github.com/JSPrismarine/JSPrismarine/commit/567faa09375d9c9632ac893a7cb62ddca2d71b12) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `CurrentStructureFeaturePacket` (id 314): the `Current Structure Feature` identifier string, empty when the player is outside every structure.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`8535455`](https://github.com/JSPrismarine/JSPrismarine/commit/85354556a17db4908eccbf4d7aa6662324bd3b39) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `ServerboundDataDrivenScreenClosedPacket` (id 343) and its `DataDrivenScreenClosedReason` enum: `FormId`, then the close reason as the lowercase member name string protocol 2193 puts on the wire.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`8eded3f`](https://github.com/JSPrismarine/JSPrismarine/commit/8eded3f230c4b8b707cb15047ac596fcfe264a65) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `ClientboundDataDrivenUICloseScreenPacket` (id 334): an optional `FormId` whose absence closes every data-driven screen, as protocol 2193 defines.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`fadb03d`](https://github.com/JSPrismarine/JSPrismarine/commit/fadb03d2b763c427686e926cc86eeb71ffbf8b9f) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `ClientboundDataDrivenUIReloadPacket` (id 335), which carries no payload.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`25bfb44`](https://github.com/JSPrismarine/JSPrismarine/commit/25bfb44acf70c2d3f1d7ab79c5c821ee355b78cb) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `ClientboundDataDrivenUIShowScreenPacket` (id 333): `ScreenId`, `FormId`, and the optional `DataInstanceId`, in the order protocol 2193 defines.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`377749c`](https://github.com/JSPrismarine/JSPrismarine/commit/377749cf41e27510fd2d2dd28311e2745ad11936) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `DeathInfoPacket` (id 189), which carries the death message key and its parameters a server sends when a player dies.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`ebf5ed5`](https://github.com/JSPrismarine/JSPrismarine/commit/ebf5ed5475c44b1ddf41065acae664f8d1d5c8a9) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `DimensionDataPacket` (id 180) and the `DimensionDefinition` structure it lists: identifier, `Minimum Y`, `Height Range`, `Generator Type`, `Dimension Type`, `Pack Id`, and `Default Biome`, in the order protocol 2193 defines.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`601c5f8`](https://github.com/JSPrismarine/JSPrismarine/commit/601c5f8f3814455400c06b3bfd6392960ce1b203) Thanks [@filiphsps](https://github.com/filiphsps)! - `DisconnectPacket` now reads and writes `Skip Message` as the one bool byte the client uses. It was a varuint compared against 1, which agreed with the client for 0 and 1 but took any other byte as "strings follow" and read past the packet.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`576437e`](https://github.com/JSPrismarine/JSPrismarine/commit/576437ecff1a00d451b79a7d98f3553ccf222600) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `EditorNetworkPacket` (id 190), which carries an opaque Bedrock Editor payload.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`9d1b862`](https://github.com/JSPrismarine/JSPrismarine/commit/9d1b8623bcfe95396ae65b64b840fa7b25ac4ffc) Thanks [@filiphsps](https://github.com/filiphsps)! - Add the `EduSharedUriResource` structure, the `Button Name` and `Link Uri` string pair that `EduUriResourcePacket` and `LevelSettings` carry, with the `EduSharedUriResourceData` type for its fields. `LevelSettings` now takes that type for `eduSharedUriResource` instead of its own private copy.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`2420ef3`](https://github.com/JSPrismarine/JSPrismarine/commit/2420ef3d6aa588ec09d635e4de06d2e65dd313fc) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `EduUriResourcePacket` (id 170), which carries one `EduSharedUriResource` so a server can update the shared Education Edition link for players already in the world.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`a844cb3`](https://github.com/JSPrismarine/JSPrismarine/commit/a844cb3e402095e24deece5e9c1e16ca3edf98a6) Thanks [@filiphsps](https://github.com/filiphsps)! - Export every packet the 1.26.51 (protocol 2193) documentation lists from the package root. The package now carries a class, data interface and tests for all 231 packets.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`f74b8e1`](https://github.com/JSPrismarine/JSPrismarine/commit/f74b8e11788d3ef9eed1be2de8056f09bc28420e) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `FeatureRegistryPacket` (id 191): a list of `Feature Name` and `Binary Json Output` string pairs, as protocol 2193 lays it out.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`b78d24b`](https://github.com/JSPrismarine/JSPrismarine/commit/b78d24be2d037d03bad94c3bd5941f83c3eb2850) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `GameTestRequestPacket` (id 194) with the `Rotation` enum, written in the order protocol 2193 defines: two ZigZag varint32 counts, the rotation byte, the stop flag, a `BlockPos`, the tests-per-row count, then the test name.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`78f79e3`](https://github.com/JSPrismarine/JSPrismarine/commit/78f79e367d1affbf6da3593cd4e5c4b58892a61c) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `GameTestResultsPacket` (id 195): the `Succeeded` byte, then the `Error` and `TestName` strings, as protocol 2193 defines.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`8ef0331`](https://github.com/JSPrismarine/JSPrismarine/commit/8ef0331839c6d0d4f25fbb5268e6249474474da3) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `GraphicsOverrideParameterPacket` (id 331) with the `GraphicsOverrideParameterType` enum: `Parameter Keyframe Values`, optional `Float Value` and `Vec3 Value`, `Biome Identifier`, optional `Player Identifier`, `Identifier for Parameter`, and `Reset Parameter`, in the order protocol 2193 defines.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`de5a310`](https://github.com/JSPrismarine/JSPrismarine/commit/de5a310503c3050a4c39f489a7ee8dd02b881102) Thanks [@filiphsps](https://github.com/filiphsps)! - `ItemRegistryPacket` serializes as well as deserializes, through the `ItemData` structure, and each `ItemRegistryEntry` carries its `Item Component Data` compound. It used to throw on serialize and drop the compound on read.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`988e073`](https://github.com/JSPrismarine/JSPrismarine/commit/988e073a443a69d815549645889f638c973b37f1) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `LessonProgressPacket` (id 183) and its `LessonAction` enum, which report an Education Edition lesson starting, completing or restarting.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`35948e3`](https://github.com/JSPrismarine/JSPrismarine/commit/35948e3f020af2db2cf4de827e8b67defb0144b6) Thanks [@filiphsps](https://github.com/filiphsps)! - `LevelChunkPacket` carries `Cache Metadata`. `LevelChunk` gains an optional `blobHashes` list that is written after `Cache Enabled` and filled in on read, where the packet used to write an empty list whatever the cache flag said and drop the hashes it read. The class documents the protocol 2193 wire layout, and `ChunkRadiusUpdatedPacket` and `ChunkPos` gain byte-level tests.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`fbc2fdd`](https://github.com/JSPrismarine/JSPrismarine/commit/fbc2fdd0a2c1acd0a85e2c6d9da713f07fcc4ad9) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `LocatorBarPacket` (id 341) with the `LocatorBarWaypointPayload` and `ServerWaypointPayload` structures and the `ServerWaypointGroupAction` enum: a `GroupHandle` uuid, the `UpdateFlag` and seven optional waypoint fields, then the `ActionFlag`, in the order protocol 2193 defines.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`cda08a0`](https://github.com/JSPrismarine/JSPrismarine/commit/cda08a0343ab6b072945b289c3e891ef698b9e9b) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `MovementEffectPacket` (id 318) with the `MovementEffectType` enum: `Target Runtime ID` and `Tick` as varuint64, `Effect ID` and `Effect Duration` as ZigZag varint32, in the order protocol 2193 defines.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`8c3d052`](https://github.com/JSPrismarine/JSPrismarine/commit/8c3d052c043b6d54c8d443a94fc13410a4d7ebe5) Thanks [@filiphsps](https://github.com/filiphsps)! - `NetworkSettings.compressionAlgorithm` is typed as `PacketCompressionAlgorithm` instead of `number`, and `NetworkSettingsPacket` and `RequestNetworkSettingsPacket` document their protocol 2193 wire layout and ship byte-level tests.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`93b0c1a`](https://github.com/JSPrismarine/JSPrismarine/commit/93b0c1aae5ef1198187fd05ba4388bf4646cb40e) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `NpcDialoguePacket` (id 169) with its `NpcDialogueActionType` enum.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`4905238`](https://github.com/JSPrismarine/JSPrismarine/commit/49052388894748c9d1acdf19f3927111678eb119) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `OpenSignPacket` (id 303): `Pos` as a `BlockPos`, then `Is Front Side`.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`6c69430`](https://github.com/JSPrismarine/JSPrismarine/commit/6c6943009b0a483c9274c122e1f84ea5b8aba912) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `PartyChangedPacket` (id 342) and the `PlayerPartyInfo` structure it carries: `party_id` then `is_party_leader`, with no presence byte at protocol 2193.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`a8561c8`](https://github.com/JSPrismarine/JSPrismarine/commit/a8561c8014907284fcab23c24c5b1f1b7305d97e) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `PartyDestinationCookieResponsePacket` (id 350): `cookie` as a string, then `accepted` as one byte.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`fed1f50`](https://github.com/JSPrismarine/JSPrismarine/commit/fed1f50db5800ef6b8dea15e5a66263039c5c25d) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `PlayerStartItemCooldownPacket` (id 176): `Item Category` as a string, then `Duration Ticks` as a ZigZag varint32. The server sends it when a player uses an item with a cooldown, and the client greys out that category's slots for the duration.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`688119a`](https://github.com/JSPrismarine/JSPrismarine/commit/688119aa7fde987dc8430003fc4975dc5a431b0b) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `PlayerUpdateEntityOverridesPacket` (id 325) with its `Update` tagged variant (`ClearOverrides`, `RemoveOverride`, `SetIntOverride`, `SetFloatOverride`) in the layout protocol 2193 defines: a varuint32 selector, the alternative's type string, then the int32 or float value.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`e05ae9d`](https://github.com/JSPrismarine/JSPrismarine/commit/e05ae9d01e1ef72f3b77b22a45341205f9d118e0) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `PlayerVideoCapturePacket` (id 324) with the `PlayerVideoCaptureAction` enum: a start or stop byte, then for a start the `FrameRate` as a little-endian uint32 and the `FilePrefix` string.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`67883b8`](https://github.com/JSPrismarine/JSPrismarine/commit/67883b85f3524614cc257d0c80f7bc86fb1677c6) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `PrimitiveShapesPacket` (id 328) and the `PrimitiveShapeData` structure it lists, with the `PrimitiveShapeType` and `PrimitiveShapeExtraDataType` enums and the ten `Extra Shape Data` alternatives, in the layout protocol 2193 defines.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`ab1c7b5`](https://github.com/JSPrismarine/JSPrismarine/commit/ab1c7b556dda4b6c1f6bb33b10f5339e5aab415a) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `RecordStartedPacket` (id 352): `Block Position` as a `BlockPos`, then `Server Sound Handle` as a little-endian uint64.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`743ff36`](https://github.com/JSPrismarine/JSPrismarine/commit/743ff360ae20b8f61f299ecfb5de66004aae694d) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `RefreshEntitlementsPacket` (id 305), the empty packet a client sends to have its entitlements re-read.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`bb82cdb`](https://github.com/JSPrismarine/JSPrismarine/commit/bb82cdba221175a5e83592536b16d474902f9fb1) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `RemoveVolumeEntityPacket` (id 167), which names the volume entity to drop by its network id and dimension.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`6b77308`](https://github.com/JSPrismarine/JSPrismarine/commit/6b773085d0cd87fd285949908efa68facce446fd) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `ResourcePacksReadyForValidationPacket` (id 340), the empty packet a client sends once it has loaded every resource pack.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`ebbe3f9`](https://github.com/JSPrismarine/JSPrismarine/commit/ebbe3f9476dde4f3282ff6ec5c6f9c24282e8571) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `ScriptMessagePacket` (id 177): `Message Id` then `Message Value`, both strings. It carries a Script API script event in either direction.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`a4fa498`](https://github.com/JSPrismarine/JSPrismarine/commit/a4fa498f84cf78da063928af6ab658a9c5993c22) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `SendPartyDestinationCookiePacket` (id 349): `cookie`, `intent` as the `PartyDestinationCookieIntent` member name string, then `destination_name`.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`fbe7f4b`](https://github.com/JSPrismarine/JSPrismarine/commit/fbe7f4b42c880929ad15f35c420f825e4d722e15) Thanks [@filiphsps](https://github.com/filiphsps)! - `SerializedAbilitiesData` reads and writes "Player Permissions" as the signed byte the 1.26.51 docs specify, and `SerializedAbilityLayer` documents how the two bitsets and the three speed floats relate.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`d85faf3`](https://github.com/JSPrismarine/JSPrismarine/commit/d85faf37fd9be0295931458c58c86f40750c7abb) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `ServerPresenceInfoPacket` (id 347) and the `PresenceConfig` structure it carries: an optional `richPresenceId`.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`d9b1496`](https://github.com/JSPrismarine/JSPrismarine/commit/d9b1496ad2144ec3d9ed0cf3f48e7f14005f5901) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `ServerStatsPacket` (id 192): `ServerTime` then `NetworkTime` as little-endian floats, as protocol 2193 lays it out.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`655dbd0`](https://github.com/JSPrismarine/JSPrismarine/commit/655dbd0f5c721a9325ad3144c1e245ce068ec423) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `ServerStoreInfoPacket` (id 346) and the `ClientStoreEntryPointConfig` structure it carries: `storeId` then `storeName`.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`78a5a6c`](https://github.com/JSPrismarine/JSPrismarine/commit/78a5a6c10d10a4f3bf27098d6093a9988736df40) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `ServerboundDataStorePacket` (id 332), whose payload is a single `DataStoreUpdate`: `Data Store Name`, `Property`, `Path`, the `Data` one-of, `Property Update Count`, and `Path Update Count`, in the order protocol 2193 defines.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`f60310c`](https://github.com/JSPrismarine/JSPrismarine/commit/f60310c669ad1b212ff4ec1b3905f34c29d1083d) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `SetHudPacket` (id 308) with the `HudElement` and `HudVisibility` enums, which hides or restores HUD elements on the client.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`8b37263`](https://github.com/JSPrismarine/JSPrismarine/commit/8b37263e758c8f64a2328dc4f26103d0998990e9) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `SetPlayerFurnaceOptionsPacket` (id 351): `FurnaceType` as one byte, then `Furnace Options` as `Left Furnace Tab` (ZigZag varint32), `Filtering` (one byte) and `Layout` (ZigZag varint32).

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`a2d820c`](https://github.com/JSPrismarine/JSPrismarine/commit/a2d820c16b89fbfd81e272cd7a43c9a0d71e63e9) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `SimulationTypePacket` (id 168) with its `SimulationType` enum.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`64e1df3`](https://github.com/JSPrismarine/JSPrismarine/commit/64e1df3061e97ef1e45932a830960825e276d1f9) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `SubChunkPacket` (id 174), the server's answer to `SubChunkRequestPacket`, at the protocol 2193 layout: a cache flag, the dimension, a center `SubChunkPos`, then one entry per sub chunk with its `SubChunkPosOffset`, result, optional serialized sub chunk, `SubChunkHeightmapData`, and optional blob id. The three structures are new and exported from `structure/`. The optionals carry presence bytes and each heightmap row a length prefix, as Mojang's Cereal migration at protocol 2168 defines; the serialized sub chunk stays an unparsed buffer, like `LevelChunkPacket`'s payload.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`0fcc990`](https://github.com/JSPrismarine/JSPrismarine/commit/0fcc9902098c8f825f95a8737b158e1a23d88250) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `SyncWorldClocksPacket` (id 344) with its `Data` tagged variant: `SyncStateData`, `InitializeRegistryData`, `AddTimeMarkerData` and `RemoveTimeMarkerData`, exposed as a discriminated union on `SyncWorldClocksDataType`.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`5940943`](https://github.com/JSPrismarine/JSPrismarine/commit/59409430950ae131ce1cdc5e15220bac176b4b62) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `ToastRequestPacket` (id 186), which asks the client to show a toast with a title and content.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`52e4907`](https://github.com/JSPrismarine/JSPrismarine/commit/52e490722eb7c0d76c6342d3ac7ddc6fe88d91a2) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `TrimDataPacket` (id 302), which carries the armor trim pattern and material lists a server sends during the join.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`650d0bf`](https://github.com/JSPrismarine/JSPrismarine/commit/650d0bf72f637e0972c287095eb74145ec8ed638) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `UnlockedRecipesPacket` (id 199) with the `UnlockedRecipesType` enum, so a server can send the recipes a player has unlocked.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`64cc66e`](https://github.com/JSPrismarine/JSPrismarine/commit/64cc66e90d5c29aa03016d66e6e393daec1f5063) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `UpdateClientInputLocksPacket` (id 196) with the `ClientInputLock` bit flags. The payload is one varuint32 bitmask, as the protocol 2193 schema and gophertunnel master define it.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`1f304c1`](https://github.com/JSPrismarine/JSPrismarine/commit/1f304c13099487c5381a676929c8c7671bf4d560) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `UpdateSubChunkBlocksPacket` (id 172) and the `UpdateSubChunkNetworkBlockInfo` structure it carries, so a sub chunk's block changes for one tick can be read and written as one packet.

- [#2603](https://github.com/JSPrismarine/JSPrismarine/pull/2603) [`09fa244`](https://github.com/JSPrismarine/JSPrismarine/commit/09fa2442ab5677d0ea64547b7260d386deb149f5) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `VoxelShapesPacket` (id 337) and the `SerializableVoxelShape` structure: the block collision shape registry a server sends before `StartGamePacket`, as a shape list, a name-to-handle map and a custom shape count.

- [#2579](https://github.com/JSPrismarine/JSPrismarine/pull/2579) [`ff8648e`](https://github.com/JSPrismarine/JSPrismarine/commit/ff8648e6f92e87f702a1fefc09d306db3307da8a) Thanks [@filiphsps](https://github.com/filiphsps)! - Build declaration files with TypeScript 7 through `tsc-ts`. JSON data exports are now typed structurally (`string`, `number`) instead of as literal values.
- Updated dependencies [[`07dcd6b`](https://github.com/JSPrismarine/JSPrismarine/commit/07dcd6b97fe3f18b7e4359890f08b2497633c70c), [`6b60a88`](https://github.com/JSPrismarine/JSPrismarine/commit/6b60a88e40ad9751ea177f4273779869486de7e0), [`b6c3d73`](https://github.com/JSPrismarine/JSPrismarine/commit/b6c3d73168fa0397205e20fcbf3cc19c4d0bac36), [`07dcd6b`](https://github.com/JSPrismarine/JSPrismarine/commit/07dcd6b97fe3f18b7e4359890f08b2497633c70c), [`6bac604`](https://github.com/JSPrismarine/JSPrismarine/commit/6bac604599b909ba32f93fc855de11e88455d184), [`60e9e6f`](https://github.com/JSPrismarine/JSPrismarine/commit/60e9e6f981cce46edf2bb2ee0b7b1eea3b7360ee), [`aeaf717`](https://github.com/JSPrismarine/JSPrismarine/commit/aeaf7171f271b7c6b03df42a6152d1f63b82826b), [`ff8648e`](https://github.com/JSPrismarine/JSPrismarine/commit/ff8648e6f92e87f702a1fefc09d306db3307da8a)]:
  - @jsprismarine/minecraft@0.15.0
  - @jsprismarine/binaryutils@0.15.0
  - @jsprismarine/nbt@0.15.0

## 0.14.2

### Patch Changes

- Updated dependencies []:
  - @jsprismarine/minecraft@0.14.2
  - @jsprismarine/nbt@0.14.2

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

- Updated dependencies [[`53eb2f6`](https://github.com/JSPrismarine/JSPrismarine/commit/53eb2f605a8a90bee72788ac785fd4046ecce2b2)]:
    - @jsprismarine/minecraft@0.14.1
    - @jsprismarine/nbt@0.14.1

## 0.14.0

### Minor Changes

- [`4364c2f`](https://github.com/JSPrismarine/JSPrismarine/commit/4364c2fee5b4cc8f8dce04ee3213db3f5a434e4a) Thanks [@filiphsps](https://github.com/filiphsps)! - Republish every package with its compiled `dist/` output. The previous stable release shipped without any built code — every tarball on npm contained only `package.json`, `README.md`, `CHANGELOG.md`, and `LICENSE` — because `pnpm run build` had been commented out of the release workflow at the time of the cut. The build step has since been restored; this minor bump forces a fresh stable publish so consumers actually receive the compiled code.

### Patch Changes

- Updated dependencies [[`4364c2f`](https://github.com/JSPrismarine/JSPrismarine/commit/4364c2fee5b4cc8f8dce04ee3213db3f5a434e4a)]:
    - @jsprismarine/minecraft@0.14.0
    - @jsprismarine/nbt@0.14.0

## 0.13.5

### Patch Changes

- [`5a9f6d3`](https://github.com/JSPrismarine/JSPrismarine/commit/5a9f6d3459722aa9fe2d18b225eb939a6ddbca51) Thanks [@filiphsps](https://github.com/filiphsps)! - Force-republish all packages at 0.13.4 to recover from a broken release pipeline.

    Previous attempts to publish 0.13.3 left the npm registry in an inconsistent state: a handful of packages (`brigadier`, `client`, `color-parser`, `errors`, `prismarine`, `raknet`) were pushed under the `unstable` dist-tag at the non-snapshot version `0.13.3`, while the rest failed mid-publish. Rather than try to repair 0.13.3 in place, we're skipping it entirely and resyncing every package on `latest` at 0.13.4.

- Updated dependencies [[`5a9f6d3`](https://github.com/JSPrismarine/JSPrismarine/commit/5a9f6d3459722aa9fe2d18b225eb939a6ddbca51)]:
    - @jsprismarine/minecraft@0.13.5
    - @jsprismarine/nbt@0.13.5

## 0.13.2

### Patch Changes

- Updated dependencies []:
    - @jsprismarine/minecraft@0.13.2
    - @jsprismarine/nbt@0.13.2

## 0.13.1

### Patch Changes

- Updated dependencies []:
    - @jsprismarine/minecraft@0.13.1
    - @jsprismarine/nbt@0.13.1

## 0.13.0

### Patch Changes

- Updated dependencies []:
    - @jsprismarine/minecraft@0.13.0
    - @jsprismarine/nbt@0.13.0

## 0.12.1

### Patch Changes

- [`d32eb1d`](https://github.com/JSPrismarine/JSPrismarine/commit/d32eb1d812125a096cf33d4eea94c6a662c15b72) Thanks [@filiphsps](https://github.com/filiphsps)! - Fix types order in package.json.

- Updated dependencies [[`d32eb1d`](https://github.com/JSPrismarine/JSPrismarine/commit/d32eb1d812125a096cf33d4eea94c6a662c15b72)]:
    - @jsprismarine/minecraft@0.12.1
    - @jsprismarine/nbt@0.12.1

## 0.12.0

### Patch Changes

- Updated dependencies []:
    - @jsprismarine/minecraft@0.12.0
    - @jsprismarine/nbt@0.12.0

## 0.11.1

### Patch Changes

- Updated dependencies []:
    - @jsprismarine/minecraft@0.11.1
    - @jsprismarine/nbt@0.11.1

## 0.11.0

### Patch Changes

- Updated dependencies []:
    - @jsprismarine/minecraft@0.11.0
    - @jsprismarine/nbt@0.11.0

## 0.10.0

### Patch Changes

- [`e852e2b`](https://github.com/JSPrismarine/JSPrismarine/commit/e852e2b5beb6418d9aaae7574c21b1cfde048a0a) Thanks [@filiphsps](https://github.com/filiphsps)! - Bring tooling closer to supporting `composite: true`.

- Updated dependencies [[`e852e2b`](https://github.com/JSPrismarine/JSPrismarine/commit/e852e2b5beb6418d9aaae7574c21b1cfde048a0a)]:
    - @jsprismarine/minecraft@0.10.0
    - @jsprismarine/nbt@0.10.0

## 0.9.0

### Minor Changes

- [`9963470`](https://github.com/JSPrismarine/JSPrismarine/commit/996347038b55d4d08b08b1efdc451e89d7265b30) Thanks [@filiphsps](https://github.com/filiphsps)! - - Use correct file extension for commonjs modules (`cjs`).

### Patch Changes

- Updated dependencies [[`9963470`](https://github.com/JSPrismarine/JSPrismarine/commit/996347038b55d4d08b08b1efdc451e89d7265b30)]:
    - @jsprismarine/minecraft@0.9.0
    - @jsprismarine/nbt@0.9.0

## 0.8.0

### Minor Changes

- [`d8d45e8`](https://github.com/JSPrismarine/JSPrismarine/commit/d8d45e838af9e5a15269064c7cf24de87f10ab6a) Thanks [@filiphsps](https://github.com/filiphsps)! - - Update to latest bedrock edition.

### Patch Changes

- [`15b5fe1`](https://github.com/JSPrismarine/JSPrismarine/commit/15b5fe169a7917d199de273d1906a78c4b768cb7) Thanks [@filiphsps](https://github.com/filiphsps)! - - Replace `assert` with `with`.

- Updated dependencies [[`15b5fe1`](https://github.com/JSPrismarine/JSPrismarine/commit/15b5fe169a7917d199de273d1906a78c4b768cb7), [`d8d45e8`](https://github.com/JSPrismarine/JSPrismarine/commit/d8d45e838af9e5a15269064c7cf24de87f10ab6a)]:
    - @jsprismarine/minecraft@0.8.0
    - @jsprismarine/nbt@0.8.0

## 0.7.0

### Patch Changes

- Updated dependencies []:
    - @jsprismarine/minecraft@0.7.0
    - @jsprismarine/nbt@0.7.0

## 0.6.0

### Patch Changes

- Updated dependencies []:
    - @jsprismarine/minecraft@0.6.0
    - @jsprismarine/nbt@0.6.0

## 0.5.0

### Patch Changes

- [#1486](https://github.com/JSPrismarine/JSPrismarine/pull/1486) [`02aaf4b`](https://github.com/JSPrismarine/JSPrismarine/commit/02aaf4b0082e76f4f438f59dacd373a04959df53) Thanks [@filiphsps](https://github.com/filiphsps)! - Upgrade `typescript` to `v5.5.2`.

- Updated dependencies [[`02aaf4b`](https://github.com/JSPrismarine/JSPrismarine/commit/02aaf4b0082e76f4f438f59dacd373a04959df53), [`c8d976f`](https://github.com/JSPrismarine/JSPrismarine/commit/c8d976f627ef96deb9b2213561848f84214c07a1)]:
    - @jsprismarine/minecraft@0.5.0
    - @jsprismarine/nbt@0.5.0

## 0.4.5

### Patch Changes

- [#1460](https://github.com/JSPrismarine/JSPrismarine/pull/1460) [`07bc603`](https://github.com/JSPrismarine/JSPrismarine/commit/07bc603b887eb5cf0b69646bd7799abd035a21fe) Thanks [@filiphsps](https://github.com/filiphsps)! - Slightly revamp build system to allow for way better dev UX.

    Fix error getting thrown on first run due to missing the `level.json`
    file. We no longer try to read it if it doesn't exist.

    Fix logic error in `BatchPacket`'s `decodeHeader` resulting in invalid
    `pid` validation.

- [`204a9b4`](https://github.com/JSPrismarine/JSPrismarine/commit/204a9b4c142fe89d5d63e2f72ba3cb89f9b375e3) Thanks [@filiphsps](https://github.com/filiphsps)! - Upgrade turbo to v2.

- Updated dependencies [[`07bc603`](https://github.com/JSPrismarine/JSPrismarine/commit/07bc603b887eb5cf0b69646bd7799abd035a21fe), [`204a9b4`](https://github.com/JSPrismarine/JSPrismarine/commit/204a9b4c142fe89d5d63e2f72ba3cb89f9b375e3)]:
    - @jsprismarine/minecraft@0.4.5
    - @jsprismarine/nbt@0.4.5

## 0.4.4

### Patch Changes

- Updated dependencies [[`adffd12`](https://github.com/JSPrismarine/JSPrismarine/commit/adffd12b09d07dc878a2e01cd795c3056317946a)]:
    - @jsprismarine/minecraft@0.4.4
    - @jsprismarine/nbt@0.4.4
