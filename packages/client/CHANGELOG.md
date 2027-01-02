# @jsprismarine/client

## 0.30.4

### Patch Changes

- [#4460](https://github.com/JSPrismarine/JSPrismarine/pull/4460) [`b7887c8`](https://github.com/JSPrismarine/JSPrismarine/commit/b7887c8d956390c7ef095a639e7771b6ba1add6b) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4475](https://github.com/JSPrismarine/JSPrismarine/pull/4475) [`4c1a46f`](https://github.com/JSPrismarine/JSPrismarine/commit/4c1a46f172b1f8123394fa91b5250f1e0abf4271) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4481](https://github.com/JSPrismarine/JSPrismarine/pull/4481) [`c788037`](https://github.com/JSPrismarine/JSPrismarine/commit/c788037fa3ced644eae4db4c60bc4307115839ac) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies
- Updated dependencies [[`aa57cdb`](https://github.com/JSPrismarine/JSPrismarine/commit/aa57cdb0733302a6c335189c800571492bd7fbb6), [`5b7817a`](https://github.com/JSPrismarine/JSPrismarine/commit/5b7817af99bbcdc24e86d51f3437db77f0547089), [`b7887c8`](https://github.com/JSPrismarine/JSPrismarine/commit/b7887c8d956390c7ef095a639e7771b6ba1add6b), [`4c1a46f`](https://github.com/JSPrismarine/JSPrismarine/commit/4c1a46f172b1f8123394fa91b5250f1e0abf4271), [`c788037`](https://github.com/JSPrismarine/JSPrismarine/commit/c788037fa3ced644eae4db4c60bc4307115839ac), [`12dfb50`](https://github.com/JSPrismarine/JSPrismarine/commit/12dfb5060d33e04007e012d710c59c728dbcf44f), [`d40e84a`](https://github.com/JSPrismarine/JSPrismarine/commit/d40e84a01f90d4ef5d83c092e6e9d365c66dc578), [`90a7f6a`](https://github.com/JSPrismarine/JSPrismarine/commit/90a7f6a87264509a4aa23a45a9052abbcd1a4123), [`3faab10`](https://github.com/JSPrismarine/JSPrismarine/commit/3faab10d142883ebdd00ad31886cdb45875d8824)]:
  - @jsprismarine/errors@0.30.4
  - @jsprismarine/protocol@0.30.4
  - @jsprismarine/auth@0.30.4
  - @jsprismarine/logger@0.30.4
  - @jsprismarine/math@0.30.4
  - @jsprismarine/minecraft@0.30.4
  - @jsprismarine/nbt@0.30.4
  - @jsprismarine/nethernet@0.30.4
  - @jsprismarine/raknet@0.30.4
  - @jsprismarine/text@0.30.4

## 0.30.3

### Patch Changes

- [#4439](https://github.com/JSPrismarine/JSPrismarine/pull/4439) [`fcb3f9b`](https://github.com/JSPrismarine/JSPrismarine/commit/fcb3f9b83807c234db896ae21eb8e1f28c64c5c6) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4444](https://github.com/JSPrismarine/JSPrismarine/pull/4444) [`3551fdb`](https://github.com/JSPrismarine/JSPrismarine/commit/3551fdb1c4ca2723fc2579c9e6e6dbb2335c603f) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4443](https://github.com/JSPrismarine/JSPrismarine/pull/4443) [`25bcd2f`](https://github.com/JSPrismarine/JSPrismarine/commit/25bcd2f670ae7668caa7911ff4b019a26f3069f0) Thanks [@filiphsps](https://github.com/filiphsps)! - Allow Bedrock Editor clients to connect when `enable-editor` is enabled, detect editor sessions from login client data, and limit editor sessions to operators.
  
  Editor StartGame now matches BDS: `DEFAULT` gamemode, `EDITOR_PROJECT` world type, `MATCH_WORLD_TYPE` editor connection policy, and commands enabled. Editor sessions stay ephemeral (no normal player save/load, no dimension-move save) and start in `DEFAULT` internally with level/XP at zero. Editor movement defaults to flight + noclip (E up / Q down) through permissive abilities, and the editor UI is built from BDS-observed `EditorNetworkPacket` handshake/handshake-response packets.
  
  `EditorNetworkPacket` is decoded to an `editorNetwork` intent and handled by `EditorNetworkIntentHandler`, so editor logic stays protocol-agnostic. The `editorMode` client option sends `IsEditorMode`/`ClientEditorConnectionIntent`/`ClientIsEditorCapable` login flags. `Gametype.DEFAULT` (5) is now a valid gametype value. `getChatManager()` usages resolved through `server.getKernel().get(chatToken)`.
- Updated dependencies [[`0aa5698`](https://github.com/JSPrismarine/JSPrismarine/commit/0aa5698a02e5a7658d886e301cf847003198bade), [`fcb3f9b`](https://github.com/JSPrismarine/JSPrismarine/commit/fcb3f9b83807c234db896ae21eb8e1f28c64c5c6), [`3551fdb`](https://github.com/JSPrismarine/JSPrismarine/commit/3551fdb1c4ca2723fc2579c9e6e6dbb2335c603f), [`25bcd2f`](https://github.com/JSPrismarine/JSPrismarine/commit/25bcd2f670ae7668caa7911ff4b019a26f3069f0), [`b7dd1ee`](https://github.com/JSPrismarine/JSPrismarine/commit/b7dd1ee9eebb45c13e45b0a94e7bb285a0c996bb), [`1de1ad0`](https://github.com/JSPrismarine/JSPrismarine/commit/1de1ad0224a74b1af284291ee17961720b800163), [`e3d7583`](https://github.com/JSPrismarine/JSPrismarine/commit/e3d7583addcf7721f2899446f0c75fdad71a9f47), [`aef01cb`](https://github.com/JSPrismarine/JSPrismarine/commit/aef01cbc2bca4ba386dfcf2556df1044b53fc696)]:
  - @jsprismarine/errors@0.30.3
  - @jsprismarine/auth@0.30.3
  - @jsprismarine/logger@0.30.3
  - @jsprismarine/math@0.30.3
  - @jsprismarine/minecraft@0.30.3
  - @jsprismarine/nbt@0.30.3
  - @jsprismarine/nethernet@0.30.3
  - @jsprismarine/protocol@0.30.3
  - @jsprismarine/raknet@0.30.3
  - @jsprismarine/text@0.30.3

## 0.30.2

### Patch Changes

- [#4430](https://github.com/JSPrismarine/JSPrismarine/pull/4430) [`8750f75`](https://github.com/JSPrismarine/JSPrismarine/commit/8750f75cd9a1849f74173f24b475c9f8484659e7) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies
- Updated dependencies [[`d697ebb`](https://github.com/JSPrismarine/JSPrismarine/commit/d697ebbede7467c1bf1368657ead5e473c428cf7), [`444a018`](https://github.com/JSPrismarine/JSPrismarine/commit/444a018c65a8b6707144ed85bcbc71413cb7e066), [`d7a8f3c`](https://github.com/JSPrismarine/JSPrismarine/commit/d7a8f3c99fd77c813fc8fd65dfead46ce0c79e85), [`238f646`](https://github.com/JSPrismarine/JSPrismarine/commit/238f64674cfe6333d2b9968b82afd74339b271b5), [`8750f75`](https://github.com/JSPrismarine/JSPrismarine/commit/8750f75cd9a1849f74173f24b475c9f8484659e7), [`d2916fb`](https://github.com/JSPrismarine/JSPrismarine/commit/d2916fbe75df6215a7b1e424231c1895000a4ce4), [`7cb528e`](https://github.com/JSPrismarine/JSPrismarine/commit/7cb528efa4c76dec0c3958d37a32cf310652e473), [`7dc5819`](https://github.com/JSPrismarine/JSPrismarine/commit/7dc581946ae559c0def5bcc090624b4ed2c2281a), [`00c9d64`](https://github.com/JSPrismarine/JSPrismarine/commit/00c9d6423c148fd17f386a55a83744fb6a365120), [`d22b5f8`](https://github.com/JSPrismarine/JSPrismarine/commit/d22b5f8eb1efd48687425b8e2670951da54a5c33), [`d5b585c`](https://github.com/JSPrismarine/JSPrismarine/commit/d5b585c7a3cbae9246bb38523d3d8bcfd5288c1f), [`bce3d27`](https://github.com/JSPrismarine/JSPrismarine/commit/bce3d27557fc85b38df26f0432f076699ece308e), [`14fb771`](https://github.com/JSPrismarine/JSPrismarine/commit/14fb771ba314da4217e7e16cb632feab2322bc82), [`6230b6a`](https://github.com/JSPrismarine/JSPrismarine/commit/6230b6ad2d07d2dfca987fbee0d61dcb6ae7171a), [`97799d7`](https://github.com/JSPrismarine/JSPrismarine/commit/97799d7dc330d880b78763b616abd68a7b3275f0), [`cea2dbf`](https://github.com/JSPrismarine/JSPrismarine/commit/cea2dbf0270c0f6f7157b2db7d944c1ce7f3325b)]:
  - @jsprismarine/errors@0.30.2
  - @jsprismarine/protocol@0.30.2
  - @jsprismarine/auth@0.30.2
  - @jsprismarine/logger@0.30.2
  - @jsprismarine/math@0.30.2
  - @jsprismarine/minecraft@0.30.2
  - @jsprismarine/nbt@0.30.2
  - @jsprismarine/nethernet@0.30.2
  - @jsprismarine/raknet@0.30.2
  - @jsprismarine/text@0.30.2

## 0.30.1

### Patch Changes

- Updated dependencies []:
  - @jsprismarine/auth@0.30.1
  - @jsprismarine/errors@0.30.1
  - @jsprismarine/logger@0.30.1
  - @jsprismarine/math@0.30.1
  - @jsprismarine/minecraft@0.30.1
  - @jsprismarine/nbt@0.30.1
  - @jsprismarine/nethernet@0.30.1
  - @jsprismarine/protocol@0.30.1
  - @jsprismarine/raknet@0.30.1
  - @jsprismarine/text@0.30.1

## 0.30.0

### Patch Changes

- [#4404](https://github.com/JSPrismarine/JSPrismarine/pull/4404) [`d4f90c8`](https://github.com/JSPrismarine/JSPrismarine/commit/d4f90c8105d4c047ff4f8f288635e1543a11e0c1) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [`1595597`](https://github.com/JSPrismarine/JSPrismarine/commit/1595597b51a605cc96aab54784eaf098a7e0e8da) Thanks [@filiphsps](https://github.com/filiphsps)! - feat(text): add rich hover/click events and content types
  
  Carry rich Java text components (click/hover events and keybind, score,
  selector and NBT content types) through the server's text module, the
  Bedrock presenters, the Java wire codec and the console.
- Updated dependencies [[`d4f90c8`](https://github.com/JSPrismarine/JSPrismarine/commit/d4f90c8105d4c047ff4f8f288635e1543a11e0c1), [`165fbbe`](https://github.com/JSPrismarine/JSPrismarine/commit/165fbbec1b04ada7c1b783a1e69324b23ca9b6a3), [`01997e8`](https://github.com/JSPrismarine/JSPrismarine/commit/01997e838e8a3f5863081dfd25431f2a2db52bd4), [`1595597`](https://github.com/JSPrismarine/JSPrismarine/commit/1595597b51a605cc96aab54784eaf098a7e0e8da), [`9b99b2d`](https://github.com/JSPrismarine/JSPrismarine/commit/9b99b2d20eb101ce915d3a7946e24113ca96ba30), [`d5caf35`](https://github.com/JSPrismarine/JSPrismarine/commit/d5caf3577e71f1fbccb91b73bbd18ac718965dc5), [`6678dd7`](https://github.com/JSPrismarine/JSPrismarine/commit/6678dd780052807929fa7f0e046b7a995193f1db)]:
  - @jsprismarine/auth@0.30.0
  - @jsprismarine/errors@0.30.0
  - @jsprismarine/logger@0.30.0
  - @jsprismarine/math@0.30.0
  - @jsprismarine/minecraft@0.30.0
  - @jsprismarine/nbt@0.30.0
  - @jsprismarine/nethernet@0.30.0
  - @jsprismarine/protocol@0.30.0
  - @jsprismarine/raknet@0.30.0
  - @jsprismarine/text@0.30.0

## 0.29.2

### Patch Changes

- [#4361](https://github.com/JSPrismarine/JSPrismarine/pull/4361) [`2a3bd3b`](https://github.com/JSPrismarine/JSPrismarine/commit/2a3bd3b8d42d7fcb35e827dffd89a0e9d73b46fa) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4378](https://github.com/JSPrismarine/JSPrismarine/pull/4378) [`a272d3e`](https://github.com/JSPrismarine/JSPrismarine/commit/a272d3ed6a5cbd14efb007f2623f26d9dcf08751) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies
- Updated dependencies [[`2a3bd3b`](https://github.com/JSPrismarine/JSPrismarine/commit/2a3bd3b8d42d7fcb35e827dffd89a0e9d73b46fa), [`a272d3e`](https://github.com/JSPrismarine/JSPrismarine/commit/a272d3ed6a5cbd14efb007f2623f26d9dcf08751)]:
  - @jsprismarine/auth@0.29.2
  - @jsprismarine/errors@0.29.2
  - @jsprismarine/logger@0.29.2
  - @jsprismarine/math@0.29.2
  - @jsprismarine/minecraft@0.29.2
  - @jsprismarine/nbt@0.29.2
  - @jsprismarine/nethernet@0.29.2
  - @jsprismarine/protocol@0.29.2
  - @jsprismarine/raknet@0.29.2

## 0.29.1

### Patch Changes

- Updated dependencies []:
  - @jsprismarine/auth@0.29.1
  - @jsprismarine/errors@0.29.1
  - @jsprismarine/logger@0.29.1
  - @jsprismarine/math@0.29.1
  - @jsprismarine/minecraft@0.29.1
  - @jsprismarine/nbt@0.29.1
  - @jsprismarine/nethernet@0.29.1
  - @jsprismarine/protocol@0.29.1
  - @jsprismarine/raknet@0.29.1

## 0.29.0

### Patch Changes

- [#4323](https://github.com/JSPrismarine/JSPrismarine/pull/4323) [`8f769bd`](https://github.com/JSPrismarine/JSPrismarine/commit/8f769bdefde93a5338b44553152b8f2138324bbe) Thanks [@filiphsps](https://github.com/filiphsps)! - Bedrock's `/aimassist` sets and clears a player's camera aim assist, with the checks, their order and the messages of the pinned Bedrock Dedicated Servers. The server now applies a client's `ClientCameraAimAssistPacket` in the input step, so `ClientCameraAimAssistHandler.handle` takes an `InputContext`: its `Allow aim assist` flag decides whether `/aimassist set` reaches the player, and a report with the clear action is answered with the player's settings or a clear. `/aimassist` and a script's `PlayerAimAssist` share one state for each player, so `/aimassist clear` removes what a script set and `settings` reads what the command applied. `PlayerAimAssist.set` now defaults `distance` to 8.5. `ServerCommandHost` gains `aimAssistPreset` and `setAimAssist`, and `ScriptEntitySystems` gains `aimAssistSettings`. A new `aim-assist` exchange and console probes check the command and the reports at every pinned protocol.

- [#4283](https://github.com/JSPrismarine/JSPrismarine/pull/4283) [`4f0b914`](https://github.com/JSPrismarine/JSPrismarine/commit/4f0b914a50b7e88af728cb3931f6708b02e3f664) Thanks [@filiphsps](https://github.com/filiphsps)! - `BatchCodec` refuses a batch holding more than `MAX_PACKETS_PER_BATCH` (812) packets with `BatchTooManyPackets`. The inflate ceiling capped a batch's bytes only, so about 16 KB of zlib split into 8 million packets before login. The new `maxPacketsPerBatch` option of `BatchCodec.compressed` and `BatchCodec.uncompressed` changes the limit, and `@jsprismarine/client` lifts it for the batches a server sends.

- [#4214](https://github.com/JSPrismarine/JSPrismarine/pull/4214) [`1169b3a`](https://github.com/JSPrismarine/JSPrismarine/commit/1169b3a57e52d45666f3efa8260fdfa4c046a6c1) Thanks [@filiphsps](https://github.com/filiphsps)! - A Bedrock player can use the chest of a chested donkey or llama. The mount's screen now sends its container whole in the mount's own order, the donkey's saddle at 0 and the llama's carpet at 0 with the chest after, and a request that names a slot under `LEVEL_ENTITY_CONTAINER` reaches that container slot, as the pinned Bedrock Dedicated Servers number them. A slot past the container is refused as one that takes nothing. New `chest-donkey` and `chest-llama` exchanges check both.

- [#4214](https://github.com/JSPrismarine/JSPrismarine/pull/4214) [`b68d988`](https://github.com/JSPrismarine/JSPrismarine/commit/b68d988f19a15eb9cb9c375ca3b8b5c2af09e82e) Thanks [@filiphsps](https://github.com/filiphsps)! - A Bedrock player riding a horse can jump it and open its inventory. Letting go of a held jump leaps a saddled mount that can jump, and the inventory key opens the tamed mount's screen with `UpdateEquip` and its saddle and armor slots, as the pinned servers open it. Taking the saddle out or putting it back goes through the mount's slots, so it unsaddles or saddles the horse. A rider's seat offset is summed in 32-bit floats, as Bedrock Dedicated Server sends it. The client decodes `UpdateEquip`, and a new `ride-horse` exchange saddles, rides, jumps and opens a horse.

- [#4214](https://github.com/JSPrismarine/JSPrismarine/pull/4214) [`c41f0f3`](https://github.com/JSPrismarine/JSPrismarine/commit/c41f0f3e6b8af5746bf49a979ecfa46316f7f3a3) Thanks [@filiphsps](https://github.com/filiphsps)! - Bedrock clients now see a horse rear and a camel's dash cool down. A standing horse is sent the `STANDING` actor flag, and a camel that dashed is sent `HAS_DASH_COOLDOWN` until it can dash again, which is what the pinned Bedrock Dedicated Servers send. New `rear-horse` and `dash-camel` exchanges capture both, with a second player watching.

- [`a3a9b36`](https://github.com/JSPrismarine/JSPrismarine/commit/a3a9b36052b397b63b5e1586b12c601a3c52848f) Thanks [@filiphsps](https://github.com/filiphsps)! - `Client` decodes `EmotePacket`, so a listener can read the emotes other players play.

- [#4341](https://github.com/JSPrismarine/JSPrismarine/pull/4341) [`a16d17f`](https://github.com/JSPrismarine/JSPrismarine/commit/a16d17f5bd59b581618fa6b7dc200f0fbc95d782) Thanks [@filiphsps](https://github.com/filiphsps)! - `ClientOptions.answersScreenCloses` turns off the client's own report of each data-driven screen the server closes, for a caller that scripts its own reports.

- [#4226](https://github.com/JSPrismarine/JSPrismarine/pull/4226) [`8981544`](https://github.com/JSPrismarine/JSPrismarine/commit/8981544a1c934d26a50971998ad827fb04620e1b) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4244](https://github.com/JSPrismarine/JSPrismarine/pull/4244) [`5c91d85`](https://github.com/JSPrismarine/JSPrismarine/commit/5c91d854e3f5f02af6838a04383ee93c03282983) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4336](https://github.com/JSPrismarine/JSPrismarine/pull/4336) [`07f9976`](https://github.com/JSPrismarine/JSPrismarine/commit/07f9976724ec64452e2a779db65863514000944a) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4217](https://github.com/JSPrismarine/JSPrismarine/pull/4217) [`99976f7`](https://github.com/JSPrismarine/JSPrismarine/commit/99976f784314ae416c2582a2f70877af112c7330) Thanks [@filiphsps](https://github.com/filiphsps)! - A Bedrock player's equipped emotes now reach the other players, as Bedrock Dedicated Server sends them, so their clients can download the emotes before the player plays one. The server tells every other Bedrock player of each emote once, the first time any player equips it, and drops a list that names another player or holds more than six emotes. A Java player is told nothing, since Java Edition has no emotes. The client decodes `EmoteList`, an exchange capture writes a uuid as its string, and a new `emote-lists` exchange records what a player and a watcher are sent when they equip emotes.

- [#4159](https://github.com/JSPrismarine/JSPrismarine/pull/4159) [`4cb8840`](https://github.com/JSPrismarine/JSPrismarine/commit/4cb8840d7ec6fc557af63bfad6dc38fe887e8380) Thanks [@filiphsps](https://github.com/filiphsps)! - `playerAuthInput` takes a `held` list of input flags, such as a boat's paddles, and an exchange driver can hold them down with `hold`. A new `row-boat` exchange rows a boat with them.

- [#4339](https://github.com/JSPrismarine/JSPrismarine/pull/4339) [`ac62541`](https://github.com/JSPrismarine/JSPrismarine/commit/ac6254155379d0ca7fd7f5f2b94d3fc7b9d10fd9) Thanks [@filiphsps](https://github.com/filiphsps)! - `runExchange` takes the state no exchange scenario may start recording from, `EXCHANGE_LEFTOVERS`, and throws `ExchangeLeftover` when a scenario would record on top of what an earlier one left: a ride's seat or a spawn point of the player's own. A scenario with `rejoins` starts from a player that joined again, and an `ExchangeHost` now implements `rejoin`. The new `respawn-at-lost-bed` exchange covers a respawn after the player's bed is gone.

- [#4304](https://github.com/JSPrismarine/JSPrismarine/pull/4304) [`2934761`](https://github.com/JSPrismarine/JSPrismarine/commit/29347612e772430897ca8a3d32a848233eb017ae) Thanks [@filiphsps](https://github.com/filiphsps)! - The `rear-horse` and `dash-camel` exchange scenarios teleport the player back to where its client says it stands once the mount is gone. A camel's dash carries its rider about 20 blocks, and the client, which does not move its player with a vehicle, went on building and clicking from where it mounted, so the next chested mount scenario clicked a donkey the server had out of reach.

- [#4214](https://github.com/JSPrismarine/JSPrismarine/pull/4214) [`91aa116`](https://github.com/JSPrismarine/JSPrismarine/commit/91aa116a7476e16e147455179c2e4608b4528048) Thanks [@filiphsps](https://github.com/filiphsps)! - An exchange scenario can join a second player, a watcher, and compare what the watcher is sent as well as the player. `runExchange` now takes an `ExchangeHost` and returns the player's packets with the watcher's beside them, and `recordingDifferences` compares both against a capture. A new `row-boat-watched` exchange records what a player watching a rowed boat is sent.

- [#4209](https://github.com/JSPrismarine/JSPrismarine/pull/4209) [`9aeeed7`](https://github.com/JSPrismarine/JSPrismarine/commit/9aeeed781dbd88d04bbeaf5848673d37e923b632) Thanks [@filiphsps](https://github.com/filiphsps)! - `JavaClient` now keeps the dialog a server shows. `getDialog()` returns it, `pressDialogButton()` presses one of its buttons with the values the player set its inputs to, and `escapeDialog()` closes it with Escape, each sending the `Custom Click Action` a vanilla client sends.

- [#4194](https://github.com/JSPrismarine/JSPrismarine/pull/4194) [`eac2cb6`](https://github.com/JSPrismarine/JSPrismarine/commit/eac2cb6416fc9cef76e5bef2b6216511981f9e05) Thanks [@filiphsps](https://github.com/filiphsps)! - A Java Edition client on the pinned preview release can join a server whose `content-java-version` names the preview. The protocol package exports the preview as `JAVA_PREVIEW_RELEASE`, gives every `JavaProtocol` its release's block states, configuration and registries as `tables`, and encodes each packet with the tables of the connection's release. It defines the 26.4 login, whose X25519 key exchange `deriveJavaSessionKeys` in `@jsprismarine/protocol/java/javaIdentity` derives, and gates the layouts 26.4 changed. A server running the preview speaks the preview alone and shows each connection the world in its own release's ids, and `JavaClient` joins it when given the preview as its `protocol`.

- [`88a30d9`](https://github.com/JSPrismarine/JSPrismarine/commit/88a30d9c5f7e4e73b685ca16ae6982faf328495e) Thanks [@filiphsps](https://github.com/filiphsps)! - Protocol 2259 is Minecraft 1.26.70, a release rather than a preview. Its pin moves to Bedrock Dedicated Server 1.26.70.3, `ProtocolVersions.v2259` drops `preview`, and `wire/versions/v2259` no longer exports `preview`. `newestRelease` is now 2259, so the server advertises 1.26.70 and accepts it alone under the default `protocol-window` of 1, and `@jsprismarine/client` announces 2259 unless told otherwise. The world's tables still come from the default capture, 2225: `@jsprismarine/bedrock-data/sources` exports `defaultProtocolVersion`, and the server's canonical item table follows it rather than the newest release. A 1.26.70 session is sent its own block states: `@jsprismarine/minecraft` exports the 2259 block catalog at `generated/v2259/block-schemas`, and a state 1.26.70 added, such as a repeater's `locked` or the scaffolding's `bottom`, takes its default. A `Bot` takes a `protocolVersion` to speak. A Java preview now pairs with the newest pinned Bedrock protocol, so the 26.4 preview keeps its 2259 pair.

- [#4208](https://github.com/JSPrismarine/JSPrismarine/pull/4208) [`6c1fce8`](https://github.com/JSPrismarine/JSPrismarine/commit/6c1fce8f8c695394c6ee1f7f89e0e48e566a9604) Thanks [@filiphsps](https://github.com/filiphsps)! - `Client.subClient()` adds a split screen player to a client's connection: `SubClient.connect()` logs it in with `SubClientLoginPacket` and resolves once the server has spawned it, and its `send()` stamps each packet with its sub-client id. The server's packets for a split screen player reach its own `packet` event, and the client's session sends them to `subClientPacket` instead of its own handlers and `packet` listeners. An exchange scenario's subjects can name a header field, such as `header.senderSubClientId`.
- Updated dependencies [[`e264e60`](https://github.com/JSPrismarine/JSPrismarine/commit/e264e608eecb359ed1a4b5990aa72cdc5ab4d3a7), [`111234b`](https://github.com/JSPrismarine/JSPrismarine/commit/111234b4b12f1d8d1b991e95b04f69efaeb00953), [`4838996`](https://github.com/JSPrismarine/JSPrismarine/commit/483899631d88e6f632b8e4e07fa3951e7022a476), [`8f769bd`](https://github.com/JSPrismarine/JSPrismarine/commit/8f769bdefde93a5338b44553152b8f2138324bbe), [`3912f39`](https://github.com/JSPrismarine/JSPrismarine/commit/3912f399e55c4911e2f6d53a8cad47c8caeae608), [`4f0b914`](https://github.com/JSPrismarine/JSPrismarine/commit/4f0b914a50b7e88af728cb3931f6708b02e3f664), [`327f1db`](https://github.com/JSPrismarine/JSPrismarine/commit/327f1db7daa77aed4c1bdf0caf6fdbba3942fc44), [`4f0b914`](https://github.com/JSPrismarine/JSPrismarine/commit/4f0b914a50b7e88af728cb3931f6708b02e3f664), [`0baf0e9`](https://github.com/JSPrismarine/JSPrismarine/commit/0baf0e9730628cffea23ad29c0e92787762234b1), [`8981544`](https://github.com/JSPrismarine/JSPrismarine/commit/8981544a1c934d26a50971998ad827fb04620e1b), [`5c91d85`](https://github.com/JSPrismarine/JSPrismarine/commit/5c91d854e3f5f02af6838a04383ee93c03282983), [`07f9976`](https://github.com/JSPrismarine/JSPrismarine/commit/07f9976724ec64452e2a779db65863514000944a), [`ac62541`](https://github.com/JSPrismarine/JSPrismarine/commit/ac6254155379d0ca7fd7f5f2b94d3fc7b9d10fd9), [`307eafb`](https://github.com/JSPrismarine/JSPrismarine/commit/307eafb9363eeb861dc13be09cdd6ca23445d5e3), [`0cf249a`](https://github.com/JSPrismarine/JSPrismarine/commit/0cf249ade4ba38006e290d012ab9838e67bd12c6), [`ea011ec`](https://github.com/JSPrismarine/JSPrismarine/commit/ea011ecb5b77665cb52be8da017ec2f5b7b9b4b1), [`7861081`](https://github.com/JSPrismarine/JSPrismarine/commit/78610819ce27d9298aba41521ee55c6db13df1ed), [`08b33fb`](https://github.com/JSPrismarine/JSPrismarine/commit/08b33fba514cf90864d65267f26227077ab6b5b7), [`88704c0`](https://github.com/JSPrismarine/JSPrismarine/commit/88704c05f1120d909f209f8c9885b07030f4d6ab), [`e5b0ba5`](https://github.com/JSPrismarine/JSPrismarine/commit/e5b0ba5d0f343a34a55ebc57082ed5079c72119e), [`1551073`](https://github.com/JSPrismarine/JSPrismarine/commit/1551073504d4784eaa86aa8c9798624666f9b6dc), [`f1fd5c6`](https://github.com/JSPrismarine/JSPrismarine/commit/f1fd5c67f7f5a10875d75f20837484538feec9a3), [`ebb0706`](https://github.com/JSPrismarine/JSPrismarine/commit/ebb0706119e8f705d611d5e1c60d4d2244246d65), [`d61e74a`](https://github.com/JSPrismarine/JSPrismarine/commit/d61e74a7a52e6f205e1a51245ae65ab1a699410e), [`6c758f9`](https://github.com/JSPrismarine/JSPrismarine/commit/6c758f9c82bb57e485b66e8a1f094d3a55465ec4), [`bf3615f`](https://github.com/JSPrismarine/JSPrismarine/commit/bf3615f891d86ffc7ddcb40d6afe4fadc455d23c), [`6fc6daa`](https://github.com/JSPrismarine/JSPrismarine/commit/6fc6daa97dde3575de26f08ee98cdab9f06b7176), [`b97f9b6`](https://github.com/JSPrismarine/JSPrismarine/commit/b97f9b69ee7571cc2fae30e6a083bb19f4270682), [`eac2cb6`](https://github.com/JSPrismarine/JSPrismarine/commit/eac2cb6416fc9cef76e5bef2b6216511981f9e05), [`f27ff8b`](https://github.com/JSPrismarine/JSPrismarine/commit/f27ff8b9c7a886dda0b025942cba8396b1b9f851), [`9e135ab`](https://github.com/JSPrismarine/JSPrismarine/commit/9e135abf2b8cd956f7038fbb55a081cdddb1f885), [`b332952`](https://github.com/JSPrismarine/JSPrismarine/commit/b3329529781356b1e3510d163ed21c0c8d15647a), [`26d9871`](https://github.com/JSPrismarine/JSPrismarine/commit/26d9871cf1085f43e148725391db9d97f3abcca1), [`c2de1cb`](https://github.com/JSPrismarine/JSPrismarine/commit/c2de1cbd22d51daf8f7a8bb7d1ae28feb4bf428d), [`d4cb6d5`](https://github.com/JSPrismarine/JSPrismarine/commit/d4cb6d558fec0e95521d55c5a7576a476017de7e), [`20f6d53`](https://github.com/JSPrismarine/JSPrismarine/commit/20f6d5323e19f3a98a8f756ab13f566a7fe70991), [`a98d139`](https://github.com/JSPrismarine/JSPrismarine/commit/a98d1393c4878e7c6cb9d515314242bc60dd5c99), [`265e278`](https://github.com/JSPrismarine/JSPrismarine/commit/265e278f67766eb924de47bed86809fd96cbe019), [`229e452`](https://github.com/JSPrismarine/JSPrismarine/commit/229e452fc66daf93069ca97078bf953dc3c3d637), [`6fc6daa`](https://github.com/JSPrismarine/JSPrismarine/commit/6fc6daa97dde3575de26f08ee98cdab9f06b7176), [`31b2f4b`](https://github.com/JSPrismarine/JSPrismarine/commit/31b2f4b1c63bf12b8d290264e6e7e3f359b5a41f), [`a64f04c`](https://github.com/JSPrismarine/JSPrismarine/commit/a64f04c55ec862ff5b5f54a02f70fca8aabd46f6), [`2fe5993`](https://github.com/JSPrismarine/JSPrismarine/commit/2fe5993bec60c2e85b2378fa2591371f86c7f1ea), [`16d788d`](https://github.com/JSPrismarine/JSPrismarine/commit/16d788dd27bf68fee5f7dbabeae76a3a21fbff18), [`ae70fc4`](https://github.com/JSPrismarine/JSPrismarine/commit/ae70fc43c87d0d01bf7bc2f2a47836914908a7a5), [`e6820d7`](https://github.com/JSPrismarine/JSPrismarine/commit/e6820d730694721befac876a3654223c54b78903), [`cd85d63`](https://github.com/JSPrismarine/JSPrismarine/commit/cd85d6349a839c740dbfb8744ae119131c6bcaf9), [`f41f29b`](https://github.com/JSPrismarine/JSPrismarine/commit/f41f29bc33b2f9f06d7b8b08ad605d9e973cd6fa), [`88a30d9`](https://github.com/JSPrismarine/JSPrismarine/commit/88a30d9c5f7e4e73b685ca16ae6982faf328495e), [`86a7818`](https://github.com/JSPrismarine/JSPrismarine/commit/86a7818cf871ea3037fdc6bdc7bed6c91d6e050a), [`bf41d84`](https://github.com/JSPrismarine/JSPrismarine/commit/bf41d844b5411df7d5709904f1bb57c91bd67342), [`bf41d84`](https://github.com/JSPrismarine/JSPrismarine/commit/bf41d844b5411df7d5709904f1bb57c91bd67342), [`bf41d84`](https://github.com/JSPrismarine/JSPrismarine/commit/bf41d844b5411df7d5709904f1bb57c91bd67342), [`bf41d84`](https://github.com/JSPrismarine/JSPrismarine/commit/bf41d844b5411df7d5709904f1bb57c91bd67342), [`b257cd3`](https://github.com/JSPrismarine/JSPrismarine/commit/b257cd358d5982e4c16b019c5aab6afd085af385), [`74160e3`](https://github.com/JSPrismarine/JSPrismarine/commit/74160e3e3d9e3ba38b7930433abdea6d26303fee), [`083e733`](https://github.com/JSPrismarine/JSPrismarine/commit/083e73324616d95b458f20abc7d4504011723a48), [`e6d1c50`](https://github.com/JSPrismarine/JSPrismarine/commit/e6d1c504bbf9c7469f49cab2b9678a142f23e6cc), [`5481fc2`](https://github.com/JSPrismarine/JSPrismarine/commit/5481fc25e29b2358ee99509f178e683f49452384), [`4f0b914`](https://github.com/JSPrismarine/JSPrismarine/commit/4f0b914a50b7e88af728cb3931f6708b02e3f664), [`6c1fce8`](https://github.com/JSPrismarine/JSPrismarine/commit/6c1fce8f8c695394c6ee1f7f89e0e48e566a9604), [`df93504`](https://github.com/JSPrismarine/JSPrismarine/commit/df93504b01b52ad4e8b0e4f9e8832651b569cec3), [`6a1b72b`](https://github.com/JSPrismarine/JSPrismarine/commit/6a1b72b36a1641e60adbd1eb9248bf000043a0f9), [`4f0b914`](https://github.com/JSPrismarine/JSPrismarine/commit/4f0b914a50b7e88af728cb3931f6708b02e3f664), [`865110f`](https://github.com/JSPrismarine/JSPrismarine/commit/865110f25603658fac6a2b7d0658ccf0ea6511a3)]:
  - @jsprismarine/errors@0.29.0
  - @jsprismarine/protocol@0.29.0
  - @jsprismarine/auth@0.29.0
  - @jsprismarine/logger@0.29.0
  - @jsprismarine/math@0.29.0
  - @jsprismarine/minecraft@0.29.0
  - @jsprismarine/nbt@0.29.0
  - @jsprismarine/nethernet@0.29.0
  - @jsprismarine/raknet@0.29.0

## 0.28.0

### Patch Changes

- [`76f7565`](https://github.com/JSPrismarine/JSPrismarine/commit/76f7565c2e47ee84acf4894ec03b9f298c89392e) Thanks [@filiphsps](https://github.com/filiphsps)! - The `break` bot behavior no longer gets bots disconnected by the Bedrock Dedicated Server. It starts the break in the tick's `PlayerAuthInput` and finishes it with a `CreativeDestroyBlock` action on the next tick, where it used to send the start, swing and stop as `PlayerActionPacket`s, which the server disconnects a client for. It also aims at the block the bot stands on, not the air at its feet. Behaviors can add block actions to the tick's input with the new `blockAction` on their context.

- [#4067](https://github.com/JSPrismarine/JSPrismarine/pull/4067) [`1f9e1dc`](https://github.com/JSPrismarine/JSPrismarine/commit/1f9e1dc165fa0e077702fe1be7b1e20127d3edba) Thanks [@filiphsps](https://github.com/filiphsps)! - The block mapping writes Java's water and powder snow cauldron levels 1, 2 and 3 as Bedrock `fill_level` 2, 4 and 6, the levels each pinned Bedrock Dedicated Server writes for one, two and three bottles. It wrote 3, 4 and 6, and read 2 back as an empty cauldron, so a bottle poured into a cauldron and a stalactite's drip landed on different levels. The exchange scenarios add `fill-cauldron-from-bottles`.

- [#4083](https://github.com/JSPrismarine/JSPrismarine/pull/4083) [`0035918`](https://github.com/JSPrismarine/JSPrismarine/commit/00359180cd6acb8e9f0f3249da1718808c43420a) Thanks [@filiphsps](https://github.com/filiphsps)! - Add the `beacon-payment` exchange scenario, which puts an iron ingot in a beacon on an iron pyramid and pays for Speed with it three ways: spending nothing, consuming the ingot and destroying it. The client decodes `ItemStackResponse`.

- [#4083](https://github.com/JSPrismarine/JSPrismarine/pull/4083) [`6ce1a73`](https://github.com/JSPrismarine/JSPrismarine/commit/6ce1a7364beb7d20771ea6aecf5f59e574655251) Thanks [@filiphsps](https://github.com/filiphsps)! - Add the `toggle-crafter-slot` exchange scenario, which turns a crafter's middle slot off and on again and records the `BlockActorData` the server answers each toggle with. The client decodes `BlockActorData`, and an exchange subject can name an NBT compound's tag, as in `actorDataTags.children.disabled_slots`.

- [#4129](https://github.com/JSPrismarine/JSPrismarine/pull/4129) [`5088ac7`](https://github.com/JSPrismarine/JSPrismarine/commit/5088ac751fde3be670702fc326b4bc79cdfdb826) Thanks [@filiphsps](https://github.com/filiphsps)! - The client world empties an inventory slot the server sends with no item, instead of keeping what the slot held.

- [#4026](https://github.com/JSPrismarine/JSPrismarine/pull/4026) [`bf31f0f`](https://github.com/JSPrismarine/JSPrismarine/commit/bf31f0f0062f28848c8a13a7ab34c0fca2f582a8) Thanks [@filiphsps](https://github.com/filiphsps)! - Decode `SetActorData`, `SetTime`, `SyncWorldClocks`, `Animate` and `ActorEvent`. An exchange scenario can keep only some of its subject packets with `keeps`, and read one actor flag with `metadata.flag<n>`. Two exchanges cover a bed: one clicked at noon, and one slept in until morning.

- [#4083](https://github.com/JSPrismarine/JSPrismarine/pull/4083) [`a9ead02`](https://github.com/JSPrismarine/JSPrismarine/commit/a9ead021eaa994c3a73fd3bdfebef665d1593eef) Thanks [@filiphsps](https://github.com/filiphsps)! - Add exchange scenarios that put stacks into slots that take only some items: a furnace's fuel and result slots, a blast furnace's and a smoker's result slots, a beacon's payment slot, an enchanting table's item and lapis slots, a brewing stand's slots, a shulker box, a crafter's slot that is turned off and a player's head armor slot. Each records whether the server takes the move and what it answers.

- [#3999](https://github.com/JSPrismarine/JSPrismarine/pull/3999) [`b195a6a`](https://github.com/JSPrismarine/JSPrismarine/commit/b195a6ad225881ee1f231276eeaea8c70ee82121) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency glob to v14.0.7

- [#4006](https://github.com/JSPrismarine/JSPrismarine/pull/4006) [`07bd99a`](https://github.com/JSPrismarine/JSPrismarine/commit/07bd99a858b4eeb5dfa12716ed86713f43c85122) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency glob to v15

- [#4027](https://github.com/JSPrismarine/JSPrismarine/pull/4027) [`01f0f0b`](https://github.com/JSPrismarine/JSPrismarine/commit/01f0f0b15604f0a6f3b22be80124bb9c49c6624c) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#4069](https://github.com/JSPrismarine/JSPrismarine/pull/4069) [`bc4383c`](https://github.com/JSPrismarine/JSPrismarine/commit/bc4383c0c8ccf265fa6625f9a7c67182fdf600b2) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency vite to v8.4.1

- [#4052](https://github.com/JSPrismarine/JSPrismarine/pull/4052) [`622fa2c`](https://github.com/JSPrismarine/JSPrismarine/commit/622fa2cf4e44ff4d2907b2728903cf0614d9db2a) Thanks [@filiphsps](https://github.com/filiphsps)! - Add the `launch-firework` exchange scenario, which uses a firework rocket on a block and records the rocket's actor, its launch and its explosion, and write NBT compounds and lists into exchange captures by their entries.

- [#4129](https://github.com/JSPrismarine/JSPrismarine/pull/4129) [`c1e7feb`](https://github.com/JSPrismarine/JSPrismarine/commit/c1e7feb37494bfccf816f8583e48d29d32e2d27f) Thanks [@filiphsps](https://github.com/filiphsps)! - Add the `ride-boat`, `ride-minecart`, `ride-pig` and `place-boat-on-water` exchange scenarios, which mount and leave each vehicle and use a boat on water, and decode `SetActorLinkPacket` so a listener can read who rides what.

- [#4031](https://github.com/JSPrismarine/JSPrismarine/pull/4031) [`1e721ba`](https://github.com/JSPrismarine/JSPrismarine/commit/1e721bad16d81578792815157d8f7a07a9e6d5ac) Thanks [@filiphsps](https://github.com/filiphsps)! - A player under Speed or Slowness is sent its `minecraft:movement` with the effect applied, and a `MovementSpeed` or `MovementSlowdown` modifier for each, worked out in 32-bit floats as each pinned Bedrock Dedicated Server sends it. The server keeps the base value, and sends the movement again whenever either effect is given, changed or taken away ([#4016](https://github.com/JSPrismarine/JSPrismarine/issues/4016)).
  
  `Attribute` carries the modifiers an `AttributeData` lists: the constructor takes `modifiers`, `getModifiers` returns them, and `networkSerialize` and `networkDeserialize` write and read them instead of an empty list. The client's exchange scenarios add `speed-and-slowness`.
- Updated dependencies [[`3ed14b2`](https://github.com/JSPrismarine/JSPrismarine/commit/3ed14b290c296fd1616df14f0f1a34cc613a13c7), [`74e0721`](https://github.com/JSPrismarine/JSPrismarine/commit/74e072161043957ea48677cff648779ffe8b23d1), [`b195a6a`](https://github.com/JSPrismarine/JSPrismarine/commit/b195a6ad225881ee1f231276eeaea8c70ee82121), [`07bd99a`](https://github.com/JSPrismarine/JSPrismarine/commit/07bd99a858b4eeb5dfa12716ed86713f43c85122), [`01f0f0b`](https://github.com/JSPrismarine/JSPrismarine/commit/01f0f0b15604f0a6f3b22be80124bb9c49c6624c), [`bc4383c`](https://github.com/JSPrismarine/JSPrismarine/commit/bc4383c0c8ccf265fa6625f9a7c67182fdf600b2), [`033f06c`](https://github.com/JSPrismarine/JSPrismarine/commit/033f06c2980b3a82d767a41420c59019b71b50ef), [`91b53a3`](https://github.com/JSPrismarine/JSPrismarine/commit/91b53a398f90baf2b65edb42fcac15de50e42330), [`fa47206`](https://github.com/JSPrismarine/JSPrismarine/commit/fa4720654f19cf57903965c324997661448e9cb3), [`8b57cda`](https://github.com/JSPrismarine/JSPrismarine/commit/8b57cdae9d6948ce80fbcc512faa1c520e70e0c7), [`b933199`](https://github.com/JSPrismarine/JSPrismarine/commit/b93319986746d0163bb105982854aa68fafa48b8), [`8a83a5a`](https://github.com/JSPrismarine/JSPrismarine/commit/8a83a5a873f46cd7d4a3aa8ec94706a8be96fa6f), [`1fc595a`](https://github.com/JSPrismarine/JSPrismarine/commit/1fc595a3b32528ce6ff12a7016c725700076029c), [`7a8ae5a`](https://github.com/JSPrismarine/JSPrismarine/commit/7a8ae5ab4869aeb957a561ab5b698c334c249bde), [`cd38f75`](https://github.com/JSPrismarine/JSPrismarine/commit/cd38f75612eca05886bedd691d24dafb779f62e2), [`8147ec4`](https://github.com/JSPrismarine/JSPrismarine/commit/8147ec421cfdb62ddf6411977c1a827b134e4c88), [`99ef285`](https://github.com/JSPrismarine/JSPrismarine/commit/99ef28558888be01d48f8e2955425fc12ef918fe), [`d872d9f`](https://github.com/JSPrismarine/JSPrismarine/commit/d872d9f8b4fe5f36e17d1fe5694f2d277f7ad2e1), [`0c5b6f8`](https://github.com/JSPrismarine/JSPrismarine/commit/0c5b6f86c4334a7c3ffd16055b8de95fb94de198), [`cde9319`](https://github.com/JSPrismarine/JSPrismarine/commit/cde931958e8ed6f9db01744c8ea49be3fe588ece), [`2d25e54`](https://github.com/JSPrismarine/JSPrismarine/commit/2d25e54ce2195ef214d6855768a1b506f2df67ec), [`b85d0c2`](https://github.com/JSPrismarine/JSPrismarine/commit/b85d0c28adc36d680514dc774caf81cd1367942d), [`b0777c9`](https://github.com/JSPrismarine/JSPrismarine/commit/b0777c9ab7aef40a48ce90e7d94633302ee4a1fb), [`304af96`](https://github.com/JSPrismarine/JSPrismarine/commit/304af9605f3d0a6a7675c33849bd5d54e0cca92a), [`e588b7a`](https://github.com/JSPrismarine/JSPrismarine/commit/e588b7a8946d01591c20321972464ca35a9721f4), [`ff32c84`](https://github.com/JSPrismarine/JSPrismarine/commit/ff32c840106b8965c23d44721559b31caae05c21), [`0d8b250`](https://github.com/JSPrismarine/JSPrismarine/commit/0d8b250ca8d2b50ab6e12c8930bd906ee5b34a74), [`9fbd4df`](https://github.com/JSPrismarine/JSPrismarine/commit/9fbd4dfd2b166934c0a06b39893253cbeb048c7f), [`067d243`](https://github.com/JSPrismarine/JSPrismarine/commit/067d2438f518eb0b2deacd93a7907ee12d5ae51b), [`711f3d9`](https://github.com/JSPrismarine/JSPrismarine/commit/711f3d91b00e7ef38d88ca0da67aa485bd29996f), [`124c13a`](https://github.com/JSPrismarine/JSPrismarine/commit/124c13a195bb98eeb8f94b88608111c2937a44a2), [`89ae12e`](https://github.com/JSPrismarine/JSPrismarine/commit/89ae12e4bc77970f3f6233731659db7bb1b94454), [`bf31f0f`](https://github.com/JSPrismarine/JSPrismarine/commit/bf31f0f0062f28848c8a13a7ab34c0fca2f582a8), [`fabd254`](https://github.com/JSPrismarine/JSPrismarine/commit/fabd2549c060a90fb75a72511ddec21c3a2d8d7e), [`1e721ba`](https://github.com/JSPrismarine/JSPrismarine/commit/1e721bad16d81578792815157d8f7a07a9e6d5ac), [`0a1f483`](https://github.com/JSPrismarine/JSPrismarine/commit/0a1f4836908d6a333c0640bbbabd99c43419d55b)]:
  - @jsprismarine/minecraft@0.28.0
  - @jsprismarine/protocol@0.28.0
  - @jsprismarine/auth@0.28.0
  - @jsprismarine/errors@0.28.0
  - @jsprismarine/logger@0.28.0
  - @jsprismarine/math@0.28.0
  - @jsprismarine/nethernet@0.28.0
  - @jsprismarine/raknet@0.28.0

## 0.27.0

### Patch Changes

- [#3886](https://github.com/JSPrismarine/JSPrismarine/pull/3886) [`3a7e94b`](https://github.com/JSPrismarine/JSPrismarine/commit/3a7e94b89acda05d76e99409711ea15afd122c0f) Thanks [@filiphsps](https://github.com/filiphsps)! - Five exchanges, such as opening a chest and dying, are checked at each Bedrock protocol against that protocol's own pinned Bedrock Dedicated Server. `dump:bedrock --pass exchanges --protocol <n>` drives the client through the exchange scenarios in `@jsprismarine/client/exchanges/scenarios` against that protocol's server and writes what it sent under `src/jsp/v<n>/exchanges/`, captured here for protocols 2193, 2225 and 2259. The captures changed the server in two places: a death screen sends `DeathInfo` before `Respawn`, and a client's first window opens as 2, as every pinned server does. The client decodes `DeathInfo`, `ClientPacketRegistry.decodesNamed` says whether a packet class reaches the client's listeners, and a loopback join can speak another protocol.

- [#3951](https://github.com/JSPrismarine/JSPrismarine/pull/3951) [`47af6b0`](https://github.com/JSPrismarine/JSPrismarine/commit/47af6b0756d09c45f4ab1e2f93ba500c195a2d35) Thanks [@filiphsps](https://github.com/filiphsps)! - Doors, trapdoors, fence gates, buttons and pressure plates play their sounds on Bedrock. The families played named sounds such as `open.door`, which Bedrock does not define, and a pressure plate played none. They now call the new `WorldActions.playBlockSound` with a `BlockSound` such as `door-open` or `pressure-plate-click-on`. The server sends each as the level sound event the pinned Bedrock Dedicated Servers send, with the block's runtime id, so the client plays the block's material, and the player who moved the block hears it too. A mob that opens a door plays the door's sound as well. `WorldActions` gains `playBlockSound`, so a world that implements it needs the method.
  
  The client decodes `LevelSoundEvent`, `PlaySound` and `LevelEvent`, and `ClientWorld.blockAt` reads `UpdateSubChunkBlocks` as well as `UpdateBlock`.

- [#3965](https://github.com/JSPrismarine/JSPrismarine/pull/3965) [`ee7a9e5`](https://github.com/JSPrismarine/JSPrismarine/commit/ee7a9e5a9939c41d7af2bb6a7ab6a6804d22a0ce) Thanks [@filiphsps](https://github.com/filiphsps)! - Lava and fire set what touches them alight, and clients see it burn. A mob or a player in lava catches fire for fifteen seconds and one in a fire block for eight, the longer of that and the fire it already had, unless its type is fire immune. A creative or spectator player burns for a tick at most. A fire block also deals its `inFire` damage, 1 for fire and 2 for soul fire. A dropped stack catches fire the same way unless it resists fire, keeps burning out of the fire until water puts it out, and takes `onFire` damage once a second while it burns. Bedrock clients are shown the burning flag on dropped stacks as well as on mobs and players. A stack that burns away in lava now plays the `fizz` level sound event, as Bedrock Dedicated Server does, and one that burns away in fire stays silent.
  
  The exchange scenarios find the player's feet even when the client's eye height is a rounding error under a whole block, and capture a stack burning away in lava and in fire.

- [`73e1c5d`](https://github.com/JSPrismarine/JSPrismarine/commit/73e1c5d8c2832368853a7322d2212e16e6bd4880) Thanks [@filiphsps](https://github.com/filiphsps)! - The client now answers the server's `NetworkStackLatency` pings, echoing the time with Is From Server cleared. JSPrismarine sends them as its keep-alive and disconnects a client that leaves one unanswered, so a `Bot` used to be dropped after about 30 seconds.

- [#3964](https://github.com/JSPrismarine/JSPrismarine/pull/3964) [`3594aba`](https://github.com/JSPrismarine/JSPrismarine/commit/3594abab8ee56579748777a0f6b46b5e74bd420e) Thanks [@filiphsps](https://github.com/filiphsps)! - Add the `open-brewing-stand` exchange scenario, which opens a brewing stand that burns blaze powder and records the `ContainerSetData` it is sent.

- [#3964](https://github.com/JSPrismarine/JSPrismarine/pull/3964) [`998b5b8`](https://github.com/JSPrismarine/JSPrismarine/commit/998b5b81d3472538be9ce2418d50e00fe2a6c8d7) Thanks [@filiphsps](https://github.com/filiphsps)! - Decode `ContainerSetData` in `ClientWorld`, so a test sees a screen's progress properties.

- [#3757](https://github.com/JSPrismarine/JSPrismarine/pull/3757) [`228dc5f`](https://github.com/JSPrismarine/JSPrismarine/commit/228dc5fb7afcdc7f7ba97a74f39745d0bdc807d5) Thanks [@filiphsps](https://github.com/filiphsps)! - Report the join loading screen opening and closing, as a retail client does. The Bedrock Dedicated Server ignores a player's `PlayerAuthInput` until that screen closes, so a scripted client could not walk on it or go through a portal ([#3722](https://github.com/JSPrismarine/JSPrismarine/issues/3722)).

- [#3925](https://github.com/JSPrismarine/JSPrismarine/pull/3925) [`bd18928`](https://github.com/JSPrismarine/JSPrismarine/commit/bd18928d7e74e2ccc79be3fdfe20fc58bfb7a7b4) Thanks [@filiphsps](https://github.com/filiphsps)! - `ClientWorld` reads `UpdateTrade`, so `getOpenContainer` reports a trade screen the server opened. A trade screen opens with its offers alone, without a `ContainerOpen`.

- [#3797](https://github.com/JSPrismarine/JSPrismarine/pull/3797) [`d19e741`](https://github.com/JSPrismarine/JSPrismarine/commit/d19e7416a4319fb83cc0a8074c27627ca522d2a6) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `ClientWorld`, which keeps what a client learns from the server's packets: where its player is, which chunks it holds, the actors it can see, its health and inventory, the chat, titles and forms it was sent, and why it was disconnected. A client decodes the extra packets only after a `ClientWorld` is attached to it.

- [#3831](https://github.com/JSPrismarine/JSPrismarine/pull/3831) [`b3d0647`](https://github.com/JSPrismarine/JSPrismarine/commit/b3d0647a7b6b4889655fb99a3d7d75773fdd2f3f) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `Client.getScreens()`, which follows the data-driven `@minecraft/server-ui` screens a behavior pack shows, keeps each screen's values by path, sends a player's clicks, writes and dismissals, and reports a screen closed when the server asks.

- [#3743](https://github.com/JSPrismarine/JSPrismarine/pull/3743) [`ddbf63c`](https://github.com/JSPrismarine/JSPrismarine/commit/ddbf63cd7d5c971e4ef224f11c72f5227acc5816) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#3758](https://github.com/JSPrismarine/JSPrismarine/pull/3758) [`f71822e`](https://github.com/JSPrismarine/JSPrismarine/commit/f71822e9a631edf44c55b8fbe70dfc9a728e78cc) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies

- [#3824](https://github.com/JSPrismarine/JSPrismarine/pull/3824) [`5c73f39`](https://github.com/JSPrismarine/JSPrismarine/commit/5c73f3903749aedb445b82fd82af61fb00dbc79f) Thanks [@filiphsps](https://github.com/filiphsps)! - `JavaClient` gains `dropHeldItem`, which presses the drop key: one item of the stack in the hand, or the whole stack.

- [#3913](https://github.com/JSPrismarine/JSPrismarine/pull/3913) [`1f7b474`](https://github.com/JSPrismarine/JSPrismarine/commit/1f7b4741c2876dd2953ad0ec76d3a572601eff86) Thanks [@filiphsps](https://github.com/filiphsps)! - The Java client reads a player info update that shares chat sessions, and emits `chat` for player chat and disguised chat as the line a vanilla client draws: the sender's name, then the text.

- [#3810](https://github.com/JSPrismarine/JSPrismarine/pull/3810) [`8c9cae7`](https://github.com/JSPrismarine/JSPrismarine/commit/8c9cae7017880f17753060cb7fb517453b8f5f48) Thanks [@filiphsps](https://github.com/filiphsps)! - `JavaClient` sends its settings as it starts to configure, as a vanilla client does, with the `language` and `viewDistance` options it now takes, and answers the server's keep-alives while it configures.

- [#3909](https://github.com/JSPrismarine/JSPrismarine/pull/3909) [`1260927`](https://github.com/JSPrismarine/JSPrismarine/commit/1260927d6b141bfaa0efcc5e9fac79aaa3b4fa4b) Thanks [@filiphsps](https://github.com/filiphsps)! - `JavaClientOptions.skinParts` sets the skin parts the Java client's settings show. It defaults to all of them.

- [#3805](https://github.com/JSPrismarine/JSPrismarine/pull/3805) [`6580502`](https://github.com/JSPrismarine/JSPrismarine/commit/6580502b8aa1bab3091d98d581fd3501d5049b36) Thanks [@filiphsps](https://github.com/filiphsps)! - `@jsprismarine/client` gains `JavaClient`, a Java Edition client that pings a server, logs in, with encryption through a `joinSession` hook when the server is in online mode and compression when it turns it on, goes through the configuration and stays in play: it answers keep-alives, confirms teleports, acknowledges chunk batches, sends `Player Loaded`, chats and moves. Every packet it reads is reported with its fields through its `packet` event.

- [#3911](https://github.com/JSPrismarine/JSPrismarine/pull/3911) [`1cc1d32`](https://github.com/JSPrismarine/JSPrismarine/commit/1cc1d3239b3b8a6532d0cea065ed59c69f1c2448) Thanks [@filiphsps](https://github.com/filiphsps)! - A Java Edition player gets one resource pack per addon, each named and drawn in the pack list as its addon is, rather than one pack for every addon, and the custom items and blocks of every addon in one more pack, pushed last. The server pushes the packs bottom first, so the client stacks them in the Bedrock stack's order. When the addons change, only the changed packs, and those above them, are pushed again. The new `java-resource-pack-merge` setting merges the addons its glob patterns name into one pack, with the `name`, `description` and `icon` it gives. `@jsprismarine/client`'s Java client replaces a pack pushed again under the same id, as vanilla's does, and lists its packs bottom first.

- [#3867](https://github.com/JSPrismarine/JSPrismarine/pull/3867) [`2003938`](https://github.com/JSPrismarine/JSPrismarine/commit/2003938841c939febb173622050377f01a630255) Thanks [@filiphsps](https://github.com/filiphsps)! - Java Edition players get the installed addons' resource packs, converted into one Java resource pack. The server converts the packs once each time they change, keeps the result in `cache/java-packs/`, serves it from its own Java port by its SHA-1, and pushes it as a client configures; `texturepack-required` makes declining it end the join. A player in play gets a new pack when the addons change, and keeps the old one until the new one loaded. The new `java-resource-pack-url` setting serves the packs from a base URL instead, and the server offers a pack there once that URL serves it. `@jsprismarine/java-packs` exports `JAVA_PACK_CONVERTER_VERSION`. `@jsprismarine/client`'s `JavaClient` downloads, checks and loads a pushed pack, or declines it with `resourcePacks: 'decline'`.

- [#3926](https://github.com/JSPrismarine/JSPrismarine/pull/3926) [`1f9f2f0`](https://github.com/JSPrismarine/JSPrismarine/commit/1f9f2f0a4ed5e64afb86bc5f0d38f6c997c358f8) Thanks [@filiphsps](https://github.com/filiphsps)! - A Java player's swap hands key trades the stacks in their hand and off hand, through the new `swapHands` intent, and ends an item use in progress. `JavaClient` gains `swapHands`.
- Updated dependencies [[`44c0251`](https://github.com/JSPrismarine/JSPrismarine/commit/44c02515fa4810e75de3185001a8490aa7766ebd), [`c836dac`](https://github.com/JSPrismarine/JSPrismarine/commit/c836dac76a41e697fb7c8d1594224cdaf5cdbece), [`edb1160`](https://github.com/JSPrismarine/JSPrismarine/commit/edb116075c62fa251747acaf9d6db80bf1b448c4), [`3a7e94b`](https://github.com/JSPrismarine/JSPrismarine/commit/3a7e94b89acda05d76e99409711ea15afd122c0f), [`0f1eb3f`](https://github.com/JSPrismarine/JSPrismarine/commit/0f1eb3fa1dad48e5026873495ab499e4c00ab45c), [`307dd94`](https://github.com/JSPrismarine/JSPrismarine/commit/307dd9470ec76c787218175d980494c9e01bb840), [`88fc786`](https://github.com/JSPrismarine/JSPrismarine/commit/88fc78645d05b732a620dbfcc6ee2a106950c093), [`fe4031e`](https://github.com/JSPrismarine/JSPrismarine/commit/fe4031ed26211ecc141d48eb74a52f6720ec9fa6), [`6f393de`](https://github.com/JSPrismarine/JSPrismarine/commit/6f393de049a0fe6e7a5a579dfcf78b30e6c845d0), [`ddbf63c`](https://github.com/JSPrismarine/JSPrismarine/commit/ddbf63cd7d5c971e4ef224f11c72f5227acc5816), [`f71822e`](https://github.com/JSPrismarine/JSPrismarine/commit/f71822e9a631edf44c55b8fbe70dfc9a728e78cc), [`ffb86ad`](https://github.com/JSPrismarine/JSPrismarine/commit/ffb86ad9e67431eeb9f1568ea66758a5cbffd050), [`601fb0c`](https://github.com/JSPrismarine/JSPrismarine/commit/601fb0c48b05b83dd9ee708c332a4d38fc8af2f2), [`cf7fe3c`](https://github.com/JSPrismarine/JSPrismarine/commit/cf7fe3c485a52482dcdbda6da2f822749b256f36), [`67ad90b`](https://github.com/JSPrismarine/JSPrismarine/commit/67ad90b5d1d3275064cd961bf916b523465afacf), [`b7a8ed5`](https://github.com/JSPrismarine/JSPrismarine/commit/b7a8ed5021cec984a41d17ca2f7f3ebf793bfa24), [`3f3af95`](https://github.com/JSPrismarine/JSPrismarine/commit/3f3af95bcbd463f042fe84084270819f0be3ae1a), [`7756f1c`](https://github.com/JSPrismarine/JSPrismarine/commit/7756f1c349bb40b381252a231d6fd4b6518ae997), [`ce0f038`](https://github.com/JSPrismarine/JSPrismarine/commit/ce0f038e31a3976859d62295b8f04786cdbb0eb3), [`0e5b22c`](https://github.com/JSPrismarine/JSPrismarine/commit/0e5b22c636b959aa8453001dba1ec21ea2ff713a), [`6580502`](https://github.com/JSPrismarine/JSPrismarine/commit/6580502b8aa1bab3091d98d581fd3501d5049b36), [`fb0d529`](https://github.com/JSPrismarine/JSPrismarine/commit/fb0d52964af39a3c6c5584d2b9e80f080556e4a3), [`6f3e633`](https://github.com/JSPrismarine/JSPrismarine/commit/6f3e63315b67c32c85277f78e85823827f0e712e), [`0c693f1`](https://github.com/JSPrismarine/JSPrismarine/commit/0c693f1a06c619effafebbdd098434fdb03ba3b2), [`e738619`](https://github.com/JSPrismarine/JSPrismarine/commit/e7386193e311e332e78232b745374f84a5a3b050), [`d427087`](https://github.com/JSPrismarine/JSPrismarine/commit/d427087033fd94e064ea12effeb807aa662828dd), [`832bd7b`](https://github.com/JSPrismarine/JSPrismarine/commit/832bd7b2e1237f1cc98622cdcb1c21a3a6d37503), [`28dd8cb`](https://github.com/JSPrismarine/JSPrismarine/commit/28dd8cb856314f902ed2ba9fdc0eb065d9b6798f), [`cbb1544`](https://github.com/JSPrismarine/JSPrismarine/commit/cbb1544aefe806a236b467c2f04a350ba2dae8ae), [`68a0e1b`](https://github.com/JSPrismarine/JSPrismarine/commit/68a0e1b820981bab5d69830066d824ca937e1021), [`fb8b5ff`](https://github.com/JSPrismarine/JSPrismarine/commit/fb8b5ff02f653b533596761a0bb33eb9aa5e3a45), [`14aeb2c`](https://github.com/JSPrismarine/JSPrismarine/commit/14aeb2cf0b75913f02907de47112af392f517d53), [`49d3dfe`](https://github.com/JSPrismarine/JSPrismarine/commit/49d3dfe92043e9b898dea9cab420c01225746934), [`6f7d621`](https://github.com/JSPrismarine/JSPrismarine/commit/6f7d621d364ec15674a5e37acc7d4c5d816cd68b), [`de2af71`](https://github.com/JSPrismarine/JSPrismarine/commit/de2af71d8beb5e046d3f5d07f72c7e7efda32994), [`e9c2cd9`](https://github.com/JSPrismarine/JSPrismarine/commit/e9c2cd9bdbf83410eed9835d3dbde0b0e26efd73), [`5b2e879`](https://github.com/JSPrismarine/JSPrismarine/commit/5b2e8790d9c1a1e42225d379635c1230f1bf1873), [`c35144a`](https://github.com/JSPrismarine/JSPrismarine/commit/c35144acb33d5b1a6237c523595df8674e349a0f), [`5ea8cb6`](https://github.com/JSPrismarine/JSPrismarine/commit/5ea8cb61f8cf5cf43b1cd6b26d60654c6200e766), [`a84c67e`](https://github.com/JSPrismarine/JSPrismarine/commit/a84c67ee26588484835371597123eddb73d91b64), [`3a37b9f`](https://github.com/JSPrismarine/JSPrismarine/commit/3a37b9f8ca21e04478d2f8a099b25844b1858cba), [`edb0aca`](https://github.com/JSPrismarine/JSPrismarine/commit/edb0aca4ea9cf705456e84948490819691f2da5a), [`0cd4ddb`](https://github.com/JSPrismarine/JSPrismarine/commit/0cd4ddb62d4a05f212368dbca7f217a8bb3a7f08), [`fd07315`](https://github.com/JSPrismarine/JSPrismarine/commit/fd07315101923766c69a1f1fd2981de9afb9cf99), [`9bc0e3f`](https://github.com/JSPrismarine/JSPrismarine/commit/9bc0e3f68870d53e00f2509416c1a4901311ea1c), [`7a64eea`](https://github.com/JSPrismarine/JSPrismarine/commit/7a64eeae4b11f97d653db0b275bb7a051490966c), [`b3b5c78`](https://github.com/JSPrismarine/JSPrismarine/commit/b3b5c78ecb06c17026791d40b32beaf22ea45615), [`aa920be`](https://github.com/JSPrismarine/JSPrismarine/commit/aa920beaf6a2c993005cc25181e28e097955239c), [`9c50058`](https://github.com/JSPrismarine/JSPrismarine/commit/9c50058fda934215cd0dd084f215c2b5dba4d695), [`f4e9715`](https://github.com/JSPrismarine/JSPrismarine/commit/f4e9715448f756eb1af6384f4fe2a11854e0aa62), [`37722e2`](https://github.com/JSPrismarine/JSPrismarine/commit/37722e2d12c913328b9dfa9776e70b6300868d5e), [`33398ea`](https://github.com/JSPrismarine/JSPrismarine/commit/33398eab50aa3271f53d9bb2676efc190fac7e3b), [`c6bc3df`](https://github.com/JSPrismarine/JSPrismarine/commit/c6bc3dfa989de7c0257ea4d61549e607223e25cb), [`004b8b1`](https://github.com/JSPrismarine/JSPrismarine/commit/004b8b14bfbb69aaadadd47a0c4b4b36013ce785), [`b3ff0dd`](https://github.com/JSPrismarine/JSPrismarine/commit/b3ff0ddf00a72a3247dbd6d59423d910877517f5), [`868b213`](https://github.com/JSPrismarine/JSPrismarine/commit/868b2139d5448b69f71ccc24557f2b5da0c3b659), [`3080c0f`](https://github.com/JSPrismarine/JSPrismarine/commit/3080c0f9e854591991500c408533b2cf27272ddd), [`dfe4b85`](https://github.com/JSPrismarine/JSPrismarine/commit/dfe4b85f7b9c075988d0231f4fb48e572e332ce1)]:
  - @jsprismarine/errors@0.27.0
  - @jsprismarine/protocol@0.27.0
  - @jsprismarine/auth@0.27.0
  - @jsprismarine/logger@0.27.0
  - @jsprismarine/math@0.27.0
  - @jsprismarine/minecraft@0.27.0
  - @jsprismarine/nethernet@0.27.0
  - @jsprismarine/raknet@0.27.0

## 0.26.0

### Patch Changes

- [#3709](https://github.com/JSPrismarine/JSPrismarine/pull/3709) [`ec53015`](https://github.com/JSPrismarine/JSPrismarine/commit/ec53015a6a6466cc10c65f7ce3df31238b49ac7b) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update all non-major dependencies
- Updated dependencies [[`ec53015`](https://github.com/JSPrismarine/JSPrismarine/commit/ec53015a6a6466cc10c65f7ce3df31238b49ac7b), [`6b879ba`](https://github.com/JSPrismarine/JSPrismarine/commit/6b879ba04da81bbc81e3d9652c70c8699d91130f), [`0e3e886`](https://github.com/JSPrismarine/JSPrismarine/commit/0e3e8864d57489ad93922a285bb0f2b05aac5233)]:
  - @jsprismarine/auth@0.26.0
  - @jsprismarine/errors@0.26.0
  - @jsprismarine/logger@0.26.0
  - @jsprismarine/math@0.26.0
  - @jsprismarine/minecraft@0.26.0
  - @jsprismarine/nethernet@0.26.0
  - @jsprismarine/protocol@0.26.0
  - @jsprismarine/raknet@0.26.0

## 0.25.0

### Patch Changes

- [#3660](https://github.com/JSPrismarine/JSPrismarine/pull/3660) [`ee9993a`](https://github.com/JSPrismarine/JSPrismarine/commit/ee9993a8e4938e0c41ff0af0ecc714af747b560d) Thanks [@filiphsps](https://github.com/filiphsps)! - `NetworkPacket.getName()` is abstract, and every packet class returns its own name from it instead of the base class reading `this.constructor.name`. A packet class defined outside `@jsprismarine/protocol` must now implement `getName()`, returning the class name that keys its wire id in the packet tables, such as `'ShowCreditsPacket'`. `FieldNetworkPacket` is abstract too. `nbtToPlain` recognizes tag classes with `instanceof` rather than by their constructor.
- Updated dependencies [[`dda9dbe`](https://github.com/JSPrismarine/JSPrismarine/commit/dda9dbe5ebfdcdc338e37bf24ae8fe561c9308bb), [`2132959`](https://github.com/JSPrismarine/JSPrismarine/commit/2132959244601c90055b091a4273a008eadf0f3d), [`d4adb53`](https://github.com/JSPrismarine/JSPrismarine/commit/d4adb5381a368d2076a0648ce2522c12cf72ab48), [`27c272f`](https://github.com/JSPrismarine/JSPrismarine/commit/27c272f90af03738b7fd9778e2bddea955fe9cb6), [`d1e9714`](https://github.com/JSPrismarine/JSPrismarine/commit/d1e97142dcfdab12f895719eca9bcbee78346c9a), [`47aad59`](https://github.com/JSPrismarine/JSPrismarine/commit/47aad598440fd81e5177c60ffeb49972ce697960), [`fc513cf`](https://github.com/JSPrismarine/JSPrismarine/commit/fc513cf74a16caf6f9da30f3323b094c519d1043), [`253f214`](https://github.com/JSPrismarine/JSPrismarine/commit/253f214c096cad79e6f53cd8a88a828b262af315), [`c053dfc`](https://github.com/JSPrismarine/JSPrismarine/commit/c053dfcdd32006386469c31b8448cdfa33b9333f), [`239659a`](https://github.com/JSPrismarine/JSPrismarine/commit/239659a6927aa7f2b713ad994fe92fab0f2cece9), [`fea2fcd`](https://github.com/JSPrismarine/JSPrismarine/commit/fea2fcd1d4424bf4c766ba996e9eb0ceb742310a), [`055b1ca`](https://github.com/JSPrismarine/JSPrismarine/commit/055b1ca984f47515b42af6109ea88a7ec7b4d451), [`f76f4f2`](https://github.com/JSPrismarine/JSPrismarine/commit/f76f4f25eb0449327fcc06b46797588a0b6879ff), [`ee9993a`](https://github.com/JSPrismarine/JSPrismarine/commit/ee9993a8e4938e0c41ff0af0ecc714af747b560d), [`5eeed5b`](https://github.com/JSPrismarine/JSPrismarine/commit/5eeed5b4e108944f872456a1d5cbfd911c000e08), [`a074449`](https://github.com/JSPrismarine/JSPrismarine/commit/a07444994d141f6c90adafdc6aa268d4abb44c2b), [`c6fc056`](https://github.com/JSPrismarine/JSPrismarine/commit/c6fc056233588d453bcb33febae92189ecfc8b4b), [`fed6a7d`](https://github.com/JSPrismarine/JSPrismarine/commit/fed6a7d3cde57705f488e4b09f37ad98123e992b)]:
  - @jsprismarine/errors@0.25.0
  - @jsprismarine/protocol@0.25.0
  - @jsprismarine/nethernet@0.25.0
  - @jsprismarine/raknet@0.25.0
  - @jsprismarine/auth@0.25.0
  - @jsprismarine/logger@0.25.0
  - @jsprismarine/minecraft@0.25.0
  - @jsprismarine/math@0.25.0

## 0.24.0

### Patch Changes

- Updated dependencies [[`54ae4dd`](https://github.com/JSPrismarine/JSPrismarine/commit/54ae4dd998002a49935182a1c32a301a9c9a1c3a), [`1f3b347`](https://github.com/JSPrismarine/JSPrismarine/commit/1f3b347d94e934767993eb3506a412b01d334a0b), [`3c19f11`](https://github.com/JSPrismarine/JSPrismarine/commit/3c19f11b712b228563d7af7fc5f6df6995726fe3), [`fe04e1c`](https://github.com/JSPrismarine/JSPrismarine/commit/fe04e1cfd7e4a730b40314b74fd27715b6777901), [`f4eb592`](https://github.com/JSPrismarine/JSPrismarine/commit/f4eb5921862accbb5e07749c38bd1c63495587a0), [`a19ba96`](https://github.com/JSPrismarine/JSPrismarine/commit/a19ba968ae53bd5c34c9515227a9d08ff7c69e33), [`4217ca0`](https://github.com/JSPrismarine/JSPrismarine/commit/4217ca0439a40e20de7616bb1415205f60b7ee1c), [`f9d1f33`](https://github.com/JSPrismarine/JSPrismarine/commit/f9d1f3339168960f7c5f9c276035dd79f90aa824), [`a64ab41`](https://github.com/JSPrismarine/JSPrismarine/commit/a64ab41bf639ffb0144117810600a4abf306a850), [`f021344`](https://github.com/JSPrismarine/JSPrismarine/commit/f021344888b4127ed32d701d4646c90b2d5d5fb1), [`33f8188`](https://github.com/JSPrismarine/JSPrismarine/commit/33f8188ef5816664e754da4eab524732bff2de68), [`0e03436`](https://github.com/JSPrismarine/JSPrismarine/commit/0e03436fdb9afb2bf90a35885a45f7ac79605087), [`05f03f7`](https://github.com/JSPrismarine/JSPrismarine/commit/05f03f78e186000a5e76cc34894a61a384ca5333), [`02d9cb6`](https://github.com/JSPrismarine/JSPrismarine/commit/02d9cb69d53cf22a406dd86e95f08b2bbc48eb5c), [`a29ff83`](https://github.com/JSPrismarine/JSPrismarine/commit/a29ff83b2e5fb9d3cedabc980c4001c5baba4bb5), [`2272a78`](https://github.com/JSPrismarine/JSPrismarine/commit/2272a78ffd0754e8efff802bc7040cb17c7bdf7a), [`bcb6f22`](https://github.com/JSPrismarine/JSPrismarine/commit/bcb6f224d2c9063b19c0c08be23f00354f258ded), [`b30a127`](https://github.com/JSPrismarine/JSPrismarine/commit/b30a1272d2d0ebee7e6c73c69d6b2c87ba06e9fa), [`64126de`](https://github.com/JSPrismarine/JSPrismarine/commit/64126de681d7b3cfad3f415a3dfa3e5e50afa6ca), [`cce50d8`](https://github.com/JSPrismarine/JSPrismarine/commit/cce50d8d16917a3ad6843be08c35e15af5aab7c4)]:
  - @jsprismarine/errors@0.24.0
  - @jsprismarine/protocol@0.24.0
  - @jsprismarine/auth@0.24.0
  - @jsprismarine/raknet@0.24.0
  - @jsprismarine/logger@0.24.0
  - @jsprismarine/minecraft@0.24.0
  - @jsprismarine/nethernet@0.24.0
  - @jsprismarine/math@0.24.0

## 0.23.2

### Patch Changes

- Updated dependencies [[`8db0f69`](https://github.com/JSPrismarine/JSPrismarine/commit/8db0f69109c70f63f1ba1feacf3cabdf756d2317), [`5f48cd1`](https://github.com/JSPrismarine/JSPrismarine/commit/5f48cd10e4ca5b53ef19ebd214b70b1de18acca9)]:
  - @jsprismarine/protocol@0.23.2
  - @jsprismarine/errors@0.23.2
  - @jsprismarine/auth@0.23.2
  - @jsprismarine/logger@0.23.2
  - @jsprismarine/minecraft@0.23.2
  - @jsprismarine/nethernet@0.23.2
  - @jsprismarine/raknet@0.23.2
  - @jsprismarine/math@0.23.2

## 0.23.1

### Patch Changes

- [#3481](https://github.com/JSPrismarine/JSPrismarine/pull/3481) [`fd86ce8`](https://github.com/JSPrismarine/JSPrismarine/commit/fd86ce879e71bb55a64d0b7fd379a2016c8a3d9f) Thanks [@filiphsps](https://github.com/filiphsps)! - Export the types the public API already uses, so a consumer can name what a function takes or returns. Each package's entry point now exports the interfaces, type aliases and classes its exported signatures reference, and `@jsprismarine/prismarine` and `@jsprismarine/script-host` publish the modules that define them.
  
  `@jsprismarine/protocol` exports five wire types under new names, because the packet API already uses the plain names for other types: `ActorLinkFields`, `AbilityLayerFields`, `SerializedAbilitiesDataFields`, `GameRuleFields` and `UUIDValue`.
- Updated dependencies [[`fd86ce8`](https://github.com/JSPrismarine/JSPrismarine/commit/fd86ce879e71bb55a64d0b7fd379a2016c8a3d9f), [`8876fae`](https://github.com/JSPrismarine/JSPrismarine/commit/8876faec0d0cbd4232446e5081338461e420450e)]:
  - @jsprismarine/auth@0.23.1
  - @jsprismarine/errors@0.23.1
  - @jsprismarine/minecraft@0.23.1
  - @jsprismarine/protocol@0.23.1
  - @jsprismarine/raknet@0.23.1
  - @jsprismarine/logger@0.23.1
  - @jsprismarine/nethernet@0.23.1
  - @jsprismarine/math@0.23.1

## 0.23.0

### Minor Changes

- [#3241](https://github.com/JSPrismarine/JSPrismarine/pull/3241) [`b41035b`](https://github.com/JSPrismarine/JSPrismarine/commit/b41035be9b61570008b3405aa169418b19081915) Thanks [@filiphsps](https://github.com/filiphsps)! - Every error the packages throw is now defined in `@jsprismarine/errors`, with a stable code, a `docs` link to its entry in the new error reference at https://jsprismarine.dev/errors/, and the values its message was built from. Each error still extends the class it did, such as `TypeError` or `CorruptionError`, and keeps its message, with three exceptions: `getGametypeName` now names the game mode it refused, the NetherNet signaling server answers a bad join path with `Expected /v1/join/<networkId>`, since braces mark a value in a catalog message, and `SnbtSyntaxError` no longer carries an `offset`.
  
  The error classes a package used to export now come from its catalog in `@jsprismarine/errors`. Import `CorruptionError`, `DatabaseLockedError` and `UnsupportedVersionError` from `@jsprismarine/errors/leveldb`, `LoginRefused` from `@jsprismarine/errors/auth`, `ZipError`, `FilterParseError`, `JsonParseError` and `BrarchiveError` from `@jsprismarine/errors/packs`, and so on for `KernelError`, `ContentError`, `BlockError`, `StructureFormatError`, `SelectorSyntaxError`, `MolangSyntaxError`, `NumberProviderError`, `NativeLibraryError`, `NetherNetUnavailableError`, `UdpPortsError`, `JoinRefusedError`, `UsageError` and `ChunkReadOutOfWindowError`. `LoginRefused` keeps its `detail`, now read from its cause. `@jsprismarine/errors` drops its `Error` class, the `ErrorKind` enum and its six error classes; `getGametypeName` and `getGametypeId` throw `MinecraftErrors.GametypeInvalid`, and `PermissionManager.setOp` throws `PrismarineServerErrors.PlayerNotFound`. `NBTStreamReader.readLength` and `expectInput` take the error class to throw instead of a message, and `fail` in `@jsprismarine/features` takes the error to throw.

- [#3270](https://github.com/JSPrismarine/JSPrismarine/pull/3270) [`5d2fb0e`](https://github.com/JSPrismarine/JSPrismarine/commit/5d2fb0eb3730e59260a09e60c130e57e5fdb099c) Thanks [@filiphsps](https://github.com/filiphsps)! - Replace the `"./*"` pattern in each export map with an entry for each module another package or the docs import, as ADR 0010 asks. A deep import of any other module no longer resolves. Import it from the package root, or ask for the module to be exported.

- [#3342](https://github.com/JSPrismarine/JSPrismarine/pull/3342) [`aef478a`](https://github.com/JSPrismarine/JSPrismarine/commit/aef478a92f329bde9046fe616c9e50923f825dfd) Thanks [@filiphsps](https://github.com/filiphsps)! - `Logger.info`, `warn`, `verbose`, `debug` and `silly` take one message rather than `...message: string[]`, and RakNet's structural `Logger` type does the same. Many call sites still passed a second argument that was once a namespace, which the logger joined onto the text, so a line read `Stopping server, interrupt again to exit immediately Server/kill.`; those arguments are gone, and the compiler now refuses a new one. Join the parts yourself if you passed several. `configureSocketBuffers` drops its `context` parameter, which only fed those namespaces, and its error lines now say the size they asked for.

- [#3259](https://github.com/JSPrismarine/JSPrismarine/pull/3259) [`68d2ccb`](https://github.com/JSPrismarine/JSPrismarine/commit/68d2ccb6855fe6bb255e5a372e0c3ecbb1f52ac1) Thanks [@filiphsps](https://github.com/filiphsps)! - Speak the newest release by default, so the client now joins as Minecraft 1.26.60 on protocol 2225 instead of 1.26.51 on 2193. Pass `protocolVersion` to speak another.

### Patch Changes

- [`5093505`](https://github.com/JSPrismarine/JSPrismarine/commit/509350584cca407378cc451c8f95cd31c8c18367) Thanks [@filiphsps](https://github.com/filiphsps)! - `Client.disconnect()` closes the transport even after the server has ended the connection. It used to return early, which left the RakNet socket bound and its ticker running until the process exited.

- [`df4223f`](https://github.com/JSPrismarine/JSPrismarine/commit/df4223f0c8011317e0daa5714e0ca3c78558674b) Thanks [@filiphsps](https://github.com/filiphsps)! - Write each packet the client sends in the layout of the protocol it negotiated. Packets went out in protocol 2193's layout whatever the session spoke, so at 2225 an `AnimatePacket` arrived one byte short and the server dropped the swing. `ClientPacketRegistry.protocolVersion` is now public.
- Updated dependencies [[`60edd7a`](https://github.com/JSPrismarine/JSPrismarine/commit/60edd7a1234650367fe5c2406ee402641be33ed9), [`bf419b8`](https://github.com/JSPrismarine/JSPrismarine/commit/bf419b82bfea52c095ca09b02c1c4ac955ac1d0a), [`e78eae6`](https://github.com/JSPrismarine/JSPrismarine/commit/e78eae6383a9b067c358e993d83995c33bf9149b), [`5492046`](https://github.com/JSPrismarine/JSPrismarine/commit/5492046632172eb8d24f8ec5d1774634c2c8a392), [`c8e1685`](https://github.com/JSPrismarine/JSPrismarine/commit/c8e1685ae8316255d39674af9d00ac8d778f674d), [`b41035b`](https://github.com/JSPrismarine/JSPrismarine/commit/b41035be9b61570008b3405aa169418b19081915), [`b41035b`](https://github.com/JSPrismarine/JSPrismarine/commit/b41035be9b61570008b3405aa169418b19081915), [`4bda824`](https://github.com/JSPrismarine/JSPrismarine/commit/4bda8241a8631da2d205133c85fd361871d6cf61), [`7e2e6f3`](https://github.com/JSPrismarine/JSPrismarine/commit/7e2e6f3cff1f20a11a3f59aac94c68a33fa71a35), [`3e71a8d`](https://github.com/JSPrismarine/JSPrismarine/commit/3e71a8dd75bd0a97e0f8587666f60f160844ff0b), [`586269e`](https://github.com/JSPrismarine/JSPrismarine/commit/586269e324cddfe57caf4206f387895cda6d479f), [`5d2fb0e`](https://github.com/JSPrismarine/JSPrismarine/commit/5d2fb0eb3730e59260a09e60c130e57e5fdb099c), [`936970c`](https://github.com/JSPrismarine/JSPrismarine/commit/936970c04f98b392e4b753f3c89224da3d03cb49), [`1e0f824`](https://github.com/JSPrismarine/JSPrismarine/commit/1e0f8242677fe0c447be308520879162d716280a), [`57caf26`](https://github.com/JSPrismarine/JSPrismarine/commit/57caf2632f92e5da55ce6eedc4eb0be3d66190d4), [`4b590cf`](https://github.com/JSPrismarine/JSPrismarine/commit/4b590cf6c529d17d8df20d8eab9b2157dc213a19), [`dd4f1a5`](https://github.com/JSPrismarine/JSPrismarine/commit/dd4f1a5e2a966bf0ae5c04d385ea1a90841da782), [`349a814`](https://github.com/JSPrismarine/JSPrismarine/commit/349a81448bfc8be2f901efe14527b8c9334f11eb), [`51ba202`](https://github.com/JSPrismarine/JSPrismarine/commit/51ba202baff773329d73211062ceed830d253b4f), [`aef478a`](https://github.com/JSPrismarine/JSPrismarine/commit/aef478a92f329bde9046fe616c9e50923f825dfd), [`b29c5de`](https://github.com/JSPrismarine/JSPrismarine/commit/b29c5deca0848f515161b10344af46b7a2d8b430), [`56200a6`](https://github.com/JSPrismarine/JSPrismarine/commit/56200a61535d916f0c41a11d077752b194e4c08b), [`4e5fda1`](https://github.com/JSPrismarine/JSPrismarine/commit/4e5fda1307c47bdbecdffaf36a4e5883a68b1931), [`c500335`](https://github.com/JSPrismarine/JSPrismarine/commit/c5003358e3a7199593c6ddcdbe4bdf63f8c29fac), [`e090dd7`](https://github.com/JSPrismarine/JSPrismarine/commit/e090dd75379edbfc415d84925e48af29aaa4864e), [`6e758f9`](https://github.com/JSPrismarine/JSPrismarine/commit/6e758f9de80c357c12d992bf473f1bdac86fb274), [`cc1b92e`](https://github.com/JSPrismarine/JSPrismarine/commit/cc1b92e154a5e7ef0f67dc608a274d7cd2305ed5), [`98b006d`](https://github.com/JSPrismarine/JSPrismarine/commit/98b006d1ab878ac992bdaefc2dd5b158987db71e), [`095ba6a`](https://github.com/JSPrismarine/JSPrismarine/commit/095ba6af49729f5c1be92fa06617c39e16f35067), [`25e1f11`](https://github.com/JSPrismarine/JSPrismarine/commit/25e1f119c5537cc95c016b910a2e3f98d05f5469), [`93a1b61`](https://github.com/JSPrismarine/JSPrismarine/commit/93a1b610493f401c4ac62881f70b3dee8c882f33), [`e1c982e`](https://github.com/JSPrismarine/JSPrismarine/commit/e1c982eeed0dfd682b5680c45c69159e21fd9ec0), [`9579362`](https://github.com/JSPrismarine/JSPrismarine/commit/9579362b4070e246d6300d2f4e2dca2ab4715124), [`f18ef7c`](https://github.com/JSPrismarine/JSPrismarine/commit/f18ef7c595f58a267b5371baab96390d0282616d), [`cf88d2f`](https://github.com/JSPrismarine/JSPrismarine/commit/cf88d2f8c2184bd4e116db888d4528fa27f5338d), [`d6c69e4`](https://github.com/JSPrismarine/JSPrismarine/commit/d6c69e43051eb091f0b4a17c0f33799f5944caf3), [`0792e2a`](https://github.com/JSPrismarine/JSPrismarine/commit/0792e2a7e6e5e98729b80df412262fd549ea3cb9), [`1c3be54`](https://github.com/JSPrismarine/JSPrismarine/commit/1c3be5465a2865072ac0f16b4848ee0cd9b6b13a), [`db04d85`](https://github.com/JSPrismarine/JSPrismarine/commit/db04d8520c1d43b88196c14229f36f5c8e71f3c1)]:
  - @jsprismarine/errors@0.23.0
  - @jsprismarine/auth@0.23.0
  - @jsprismarine/minecraft@0.23.0
  - @jsprismarine/nethernet@0.23.0
  - @jsprismarine/protocol@0.23.0
  - @jsprismarine/raknet@0.23.0
  - @jsprismarine/logger@0.23.0
  - @jsprismarine/math@0.23.0

## 0.22.0

### Patch Changes

- [#3104](https://github.com/JSPrismarine/JSPrismarine/pull/3104) [`42d8273`](https://github.com/JSPrismarine/JSPrismarine/commit/42d8273ca5d12139b7614764d238469d53592875) Thanks [@filiphsps](https://github.com/filiphsps)! - `jsp-client bot` exits once it prints its report after SIGINT or SIGTERM, instead of waiting out its `--duration`. An interrupt during the ramp now stops the remaining bots from connecting and prints the report too, and a second signal after the run ends the process as usual.

- [#3104](https://github.com/JSPrismarine/JSPrismarine/pull/3104) [`0fb4089`](https://github.com/JSPrismarine/JSPrismarine/commit/0fb40897552edd6f549d70e958f3f030f99a6218) Thanks [@filiphsps](https://github.com/filiphsps)! - `ClientSession.send` sends packets that keep their body in fields, such as `AnimatePacket`, `EmotePacket` and `LevelSoundEventPacket`. It threw `Cannot serialize packet without data` for every one of them.

- [#3111](https://github.com/JSPrismarine/JSPrismarine/pull/3111) [`5b27434`](https://github.com/JSPrismarine/JSPrismarine/commit/5b27434a78665edde9971cd72611551e45e64dae) Thanks [@filiphsps](https://github.com/filiphsps)! - Add the wire layouts of Minecraft Preview protocol 2259 (1.26.70.24). `ResourcePackStack.includeEditorPacks` is now `editorPackTypes`, a set of `EditorPackType` flags written as a byte from 2259 and as a boolean before it. `CommandBlockUpdate`, `StructureBlockUpdate` and `Transfer` payloads gain the fields 2259 appended (`lastOutputIsRawMessage`, `keepStructureVoid`, `transferSettings`), which read as their defaults at older protocols. `NetworkSettings` accepts an optional `sctpRecoveryProfile`. `PlaySoundPacket`, `CommandOutputMessage`, the `Text` body, `ServerJoinInformation` and `PassengerOfBlock` gain optional members for their 2259 fields. A field spec can now name its layout per protocol version with `versioned()`. The client can speak 2259, and its capture and bring-up tools take `--network`.
- Updated dependencies [[`b3fa388`](https://github.com/JSPrismarine/JSPrismarine/commit/b3fa3886bf17dc1bd93f6d733eae384e0b664fbf), [`49c8e60`](https://github.com/JSPrismarine/JSPrismarine/commit/49c8e60a1de3b304a78f2010a849ac9b2d5c6bd9), [`bb1a6d8`](https://github.com/JSPrismarine/JSPrismarine/commit/bb1a6d8d827409951c56c2bc16302f5396e30042), [`45aac79`](https://github.com/JSPrismarine/JSPrismarine/commit/45aac797b6835465fc0e91eb956a2cf778e424e3), [`5d63108`](https://github.com/JSPrismarine/JSPrismarine/commit/5d63108845d1a218c3eca2c17ad3eb11224f54ab), [`c54e7dc`](https://github.com/JSPrismarine/JSPrismarine/commit/c54e7dcbff0c97136fbd7dbf3e6481cbeaf634e8), [`c7c7e05`](https://github.com/JSPrismarine/JSPrismarine/commit/c7c7e05ce1dc2cc87c3a282b7e619ca10bfdfd9b), [`5b27434`](https://github.com/JSPrismarine/JSPrismarine/commit/5b27434a78665edde9971cd72611551e45e64dae), [`96ac6ee`](https://github.com/JSPrismarine/JSPrismarine/commit/96ac6ee330cbb1d9a6c0148c8751871bf8a17b17), [`2a6f360`](https://github.com/JSPrismarine/JSPrismarine/commit/2a6f3603f15c76f87935cd32142af6dff197127d), [`ea15ac7`](https://github.com/JSPrismarine/JSPrismarine/commit/ea15ac79cd4c7fde87093c27e972bed763f1c2f1)]:
  - @jsprismarine/protocol@0.22.0
  - @jsprismarine/logger@0.22.0
  - @jsprismarine/minecraft@0.22.0
  - @jsprismarine/nethernet@0.22.0
  - @jsprismarine/auth@0.22.0
  - @jsprismarine/math@0.22.0
  - @jsprismarine/raknet@0.22.0

## 0.21.0

### Minor Changes

- [#2948](https://github.com/JSPrismarine/JSPrismarine/pull/2948) [`e9bb46f`](https://github.com/JSPrismarine/JSPrismarine/commit/e9bb46f18e9cb6082c8932045717d3f53bc05274) Thanks [@filiphsps](https://github.com/filiphsps)! - Register packet handlers on the client in the shape `@jsprismarine/protocol/handler/PacketHandler` shares with the server. `ClientSession.registerHandler(PacketClass, handler)` registers a handler under the packet class's name and returns a function that removes it. The handler's `handle(payload, context)` gets the payload that class decodes and a `ClientContext` from `net/ClientHandler` (the session's `send`, `sendImmediate`, `enableCompression` and `enableEncryption`, and a logger), and it runs only in the phases its `phases` lists. The session starts in the `login` phase, and `LoginSequence` moves it to `play` once it has answered the spawn; `getPhase()` and `setPhase()` read and change it. What a handler returns is counted by `isIdle()` and `settled()` until it settles, and a handler that fails is logged as a warning. `ClientPacketRegistry` holds the handlers (`registerHandler`, `dispatch`), and a `DecodedPacket` now carries the `packet` that decoded it.
  
  The login, the dimension change and the end credits answer through these handlers instead of listening to the session's `packet` event, so emitting `packet` on a session by hand no longer drives them. Their constructors no longer take a logger, because handlers log through their context: `new LoginSequence(session, auth, options)`, `new DimensionChange(session, runtimeEntityId)` and `new Credits(session, runtimeEntityId)`. The `packet` event stays for code that watches the packets a session reads.

- [#2948](https://github.com/JSPrismarine/JSPrismarine/pull/2948) [`57c10d9`](https://github.com/JSPrismarine/JSPrismarine/commit/57c10d9ec9fe4d8546111e2bfcea1a27520e809b) Thanks [@filiphsps](https://github.com/filiphsps)! - Remove `isPacket` and `ClientboundPacketData` from `net/ClientPacketRegistry`. They narrowed a decoded packet's `data` on its id alone, which was only right while each id was registered to the class whose payload the type listed. Register a handler with `ClientSession.registerHandler(PacketClass, handler)`, which types the payload from the class, or narrow with `decoded.packet instanceof PacketClass` and read `getPacketData()`. The `connect` command of the CLI prints chat through a handler now.

- [#2987](https://github.com/JSPrismarine/JSPrismarine/pull/2987) [`5540fdc`](https://github.com/JSPrismarine/JSPrismarine/commit/5540fdc76d631f026698649b5b93fa0c01d49ab6) Thanks [@filiphsps](https://github.com/filiphsps)! - NetherNet runs on our own implementation of the protocol over libdatachannel, the native WebRTC library in `@jsprismarine/native-network`, and no longer depends on the npm `nethernet` package, werift or `protodef`.
  
  `@jsprismarine/nethernet` adds `NetherNetServer`, `NetherNetClient`, `Connection` with NetherNet's segmentation, `LanDiscovery` and the discovery packet codecs, `SignalStructure` with `SignalType` and `ErrorCode`, and the `WebRtcDriver` interface with `loadNativeDriver`. `adaptPeerConnections` and `constrainIcePorts` are removed, and `tracePeerConnection` takes a driver peer. `HttpSignaling`'s answerer is a `NetherNetServer`.
  
  The server's start stops when the native library cannot load with NetherNet on, and says that `"enable-nethernet": false` runs it on RakNet alone. `jsp-client --latency` and `--loss` work over RakNet only until the client relay lands.

### Patch Changes

- [#2948](https://github.com/JSPrismarine/JSPrismarine/pull/2948) [`6b120a5`](https://github.com/JSPrismarine/JSPrismarine/commit/6b120a574d9a6c1b8da100519f5e0b406fa2bff2) Thanks [@filiphsps](https://github.com/filiphsps)! - Bots move with `PlayerAuthInputPacket`, one per tick, as a client of a supported protocol does, and no longer send `MovePlayerPacket`, which the server now drops. A bot adopts the position of a `MovePlayerPacket` in mode Teleport or Respawn that names its own runtime id, and its next input carries `HandledTeleport`, so a teleported bot no longer snaps back to where it was. Behaviors ask for the tick's input with the new `BehaviorContext.input`, `Bot.tick` is public so a test can step a bot, and `BotOptions` takes a `transport`.

- [#2948](https://github.com/JSPrismarine/JSPrismarine/pull/2948) [`b794eaf`](https://github.com/JSPrismarine/JSPrismarine/commit/b794eaf787e95b919b69b68abb7e164a6d8fa651) Thanks [@filiphsps](https://github.com/filiphsps)! - A bot runs one tick at a time. A behavior that waited past the tick interval let the next tick start beside it, so two ticks read the same tick number and sent two inputs with one number. A tick asked for while one runs now waits on it. An input whose send fails no longer loses its teleport acknowledgment: the next input carries it.

- [#3017](https://github.com/JSPrismarine/JSPrismarine/pull/3017) [`68f2478`](https://github.com/JSPrismarine/JSPrismarine/commit/68f2478f6bb0b4210d062f51acd9ef794cce5cdb) Thanks [@filiphsps](https://github.com/filiphsps)! - The client CLI removes terminal escape sequences and control characters from text a server sent before printing it: chat lines and their sender, the ping MOTD and version fields, the joined player's name, and failure reasons in a fleet report. A server could otherwise move the cursor, clear or retitle the terminal, or overwrite earlier output.

- [#2948](https://github.com/JSPrismarine/JSPrismarine/pull/2948) [`1062e7f`](https://github.com/JSPrismarine/JSPrismarine/commit/1062e7f3c725dd1a64c73a8b7b1a98e079f03c7f) Thanks [@filiphsps](https://github.com/filiphsps)! - A login that fails while its auth provider is still signing no longer keeps `ClientSession.settled()` waiting on that provider, and the provider's late answer sends no `Login` or handshake reply.

- [#3001](https://github.com/JSPrismarine/JSPrismarine/pull/3001) [`49df8f3`](https://github.com/JSPrismarine/JSPrismarine/commit/49df8f31877830afa912e656bbcc653135327d57) Thanks [@filiphsps](https://github.com/filiphsps)! - The client signs its NetherNet offer with its login's identity key whatever it logs in as. An offline client used to sign with a throwaway key, and Bedrock Dedicated Server 1.26.60 refused its login with `NotAuthenticated`, since that server accepts a login only on a connection whose offer the login's key signed. `netherNetIdentityOf` now always returns an identity.

- [#2987](https://github.com/JSPrismarine/JSPrismarine/pull/2987) [`02054ae`](https://github.com/JSPrismarine/JSPrismarine/commit/02054aebea2845e3a329dc33cd0a860524131c4d) Thanks [@filiphsps](https://github.com/filiphsps)! - `jsp-client --latency` and `--loss` work over NetherNet again. With either set, the client joins through a relay: its WebRTC binds to `127.0.0.1` and offers no candidates, and each of the server's candidates is rewritten to a loopback socket the relay forwards from, so every datagram crosses a Node.js socket the link conditions reach. Without them the client connects directly. `@jsprismarine/nethernet` adds `withoutCandidates` and `withRewrittenCandidates`.

- [#2948](https://github.com/JSPrismarine/JSPrismarine/pull/2948) [`6193365`](https://github.com/JSPrismarine/JSPrismarine/commit/619336588038e00aa5e3c98a1987825f66bcfeed) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `ClientSession.isIdle()` and `settled()`, which tell a harness running a client and a server in one process when the client has handled every batch it received and every send has reached the transport.

- [#2948](https://github.com/JSPrismarine/JSPrismarine/pull/2948) [`ff5e908`](https://github.com/JSPrismarine/JSPrismarine/commit/ff5e9086a43e4e7290c741301fbd6d8810f934fc) Thanks [@filiphsps](https://github.com/filiphsps)! - `ClientSession.isIdle` and `settled` now also wait for work a packet listener started and handed to
  the new `ClientSession.track`. The login, dimension change and credits listeners use it, so a client
  that is still signing its login or deriving its encryption key no longer reports itself idle to a
  harness that steps a server between ticks.

- [#2948](https://github.com/JSPrismarine/JSPrismarine/pull/2948) [`ce4370c`](https://github.com/JSPrismarine/JSPrismarine/commit/ce4370ce748cd2a122d75d0c674e2e8660d33175) Thanks [@filiphsps](https://github.com/filiphsps)! - Fix the published type declarations for TypeScript consumers that resolve with `NodeNext` or `Node16`. Each relative import in the declaration files now names its `.js` module, so the package root exports its members instead of resolving to nothing.

- [#2973](https://github.com/JSPrismarine/JSPrismarine/pull/2973) [`5ca8ea8`](https://github.com/JSPrismarine/JSPrismarine/commit/5ca8ea810ac561c9c35ff1648cdf49ffa922379e) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency vite to v8.3.8

- [#2986](https://github.com/JSPrismarine/JSPrismarine/pull/2986) [`d82f8b2`](https://github.com/JSPrismarine/JSPrismarine/commit/d82f8b218de94e51ae474d78a44960c93dd33964) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency glob to v14.0.5

- [#3022](https://github.com/JSPrismarine/JSPrismarine/pull/3022) [`e069aee`](https://github.com/JSPrismarine/JSPrismarine/commit/e069aeec377e288603352901756e024f8bf7610c) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency glob to v14.0.6

- [`326a529`](https://github.com/JSPrismarine/JSPrismarine/commit/326a52961dadacb9fc6ab488c4103e5a7deddd75) Thanks [@filiphsps](https://github.com/filiphsps)! - `conditionLink` takes a `sockets` filter. Sockets it leaves out send directly, draw no loss pick and are not counted, so a test can watch its own sockets while others in the process send.

- [`cdd1c4c`](https://github.com/JSPrismarine/JSPrismarine/commit/cdd1c4ca87301bbc0dd454cb0a8c7945c53876a8) Thanks [@filiphsps](https://github.com/filiphsps)! - NetherNet players on a long or lossy path no longer stall or disconnect after joining. NetherNet now runs on werift 0.27, which fixes SCTP stopping for good after a retransmission timeout and the slowdown on large send bursts. `adaptPeerConnections` keeps `nethernet`'s peer connections working on it. `jsp-client connect` and `bot` take `--network nethernet` to join over NetherNet, and `--latency` and `--loss` to simulate a slow path to the server.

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
- Updated dependencies [[`114fd2b`](https://github.com/JSPrismarine/JSPrismarine/commit/114fd2b891c6dde6145805382ce053448bc646dc), [`4618d1a`](https://github.com/JSPrismarine/JSPrismarine/commit/4618d1a3d00f9d65e8b74ecda0f4d0a8d42fb6bb), [`02054ae`](https://github.com/JSPrismarine/JSPrismarine/commit/02054aebea2845e3a329dc33cd0a860524131c4d), [`f64fee1`](https://github.com/JSPrismarine/JSPrismarine/commit/f64fee173c2ceec52534f2d3f1632ca6ae298797), [`ce4370c`](https://github.com/JSPrismarine/JSPrismarine/commit/ce4370ce748cd2a122d75d0c674e2e8660d33175), [`5ca8ea8`](https://github.com/JSPrismarine/JSPrismarine/commit/5ca8ea810ac561c9c35ff1648cdf49ffa922379e), [`d82f8b2`](https://github.com/JSPrismarine/JSPrismarine/commit/d82f8b218de94e51ae474d78a44960c93dd33964), [`e069aee`](https://github.com/JSPrismarine/JSPrismarine/commit/e069aeec377e288603352901756e024f8bf7610c), [`dfb4629`](https://github.com/JSPrismarine/JSPrismarine/commit/dfb46299c2cdc282c3f500a60a58ef2d8c039a2e), [`1aa2c75`](https://github.com/JSPrismarine/JSPrismarine/commit/1aa2c75624bf48fbae384e920ed9ae53b2cd346c), [`888c0d0`](https://github.com/JSPrismarine/JSPrismarine/commit/888c0d05b726d51dbe9d3fbb414b1f8b5df82f36), [`a2da3c6`](https://github.com/JSPrismarine/JSPrismarine/commit/a2da3c66fef11c13b6bd943ca1853b90f1a86ea3), [`7ad176f`](https://github.com/JSPrismarine/JSPrismarine/commit/7ad176f908b8c7946773fa9fa2a942f6ac3cbd45), [`9567c9c`](https://github.com/JSPrismarine/JSPrismarine/commit/9567c9c2c3ee49ef6ac385c1e5978555949188f6), [`a7c36a7`](https://github.com/JSPrismarine/JSPrismarine/commit/a7c36a726727b2e0ed83514a01f0d4681282b82c), [`cdd9d0a`](https://github.com/JSPrismarine/JSPrismarine/commit/cdd9d0a0167b7091f975dc4774e8f31b034101ef), [`ed7696e`](https://github.com/JSPrismarine/JSPrismarine/commit/ed7696e8695c1b32d30920c30520bbf38baeb535), [`57edf44`](https://github.com/JSPrismarine/JSPrismarine/commit/57edf445a62c1fedee877abb809608cf09be7917), [`6892f65`](https://github.com/JSPrismarine/JSPrismarine/commit/6892f65f65c3b30d4b8968c587581679bb68d436), [`ec6a3fc`](https://github.com/JSPrismarine/JSPrismarine/commit/ec6a3fc65784e52eacabe6079b562ba7c1c8a412), [`cdd1c4c`](https://github.com/JSPrismarine/JSPrismarine/commit/cdd1c4ca87301bbc0dd454cb0a8c7945c53876a8), [`ef55e7a`](https://github.com/JSPrismarine/JSPrismarine/commit/ef55e7ad8b49d9cf0770c6ab079fb5515664b676), [`1595118`](https://github.com/JSPrismarine/JSPrismarine/commit/1595118071ae6d52fcadc5d6cca38445d4a6a284), [`5540fdc`](https://github.com/JSPrismarine/JSPrismarine/commit/5540fdc76d631f026698649b5b93fa0c01d49ab6), [`ffcafa4`](https://github.com/JSPrismarine/JSPrismarine/commit/ffcafa4e8f555489e638afd66d975f9637ea7a20), [`37e1ad9`](https://github.com/JSPrismarine/JSPrismarine/commit/37e1ad9c7742c7f1fa2523ea607f3ec915fcd042), [`763c07d`](https://github.com/JSPrismarine/JSPrismarine/commit/763c07d5467a638658db0187110d2615160fdd19), [`c9a2433`](https://github.com/JSPrismarine/JSPrismarine/commit/c9a243311a38b4974aa28e2b52228e225838c112), [`d2e8075`](https://github.com/JSPrismarine/JSPrismarine/commit/d2e80757443cca0569efe15357866c01a8e8229b), [`a9f5a42`](https://github.com/JSPrismarine/JSPrismarine/commit/a9f5a42e0896d3189c99185e8c26683ba58e1b32), [`fc6c19c`](https://github.com/JSPrismarine/JSPrismarine/commit/fc6c19c34f7ba9af48c2aa0c8bf7d75b05788436)]:
  - @jsprismarine/protocol@0.21.0
  - @jsprismarine/nethernet@0.21.0
  - @jsprismarine/auth@0.21.0
  - @jsprismarine/logger@0.21.0
  - @jsprismarine/math@0.21.0
  - @jsprismarine/minecraft@0.21.0
  - @jsprismarine/raknet@0.21.0

## 0.20.0

### Patch Changes

- [#2944](https://github.com/JSPrismarine/JSPrismarine/pull/2944) [`4d61c8e`](https://github.com/JSPrismarine/JSPrismarine/commit/4d61c8e8ba6f79355f2f9aad39a7b15e94d2c419) Thanks [@filiphsps](https://github.com/filiphsps)! - The client can join servers over NetherNet, the WebRTC transport Bedrock Dedicated Server defaults to: pass `network: 'nethernet'` to `Client`. It joins by address the way the game does, probing `GET /v1/join`, posting a signed offer and checking the identity on the server's answer, then carries batches over the data channel. RakNet stays the default.

- [#2944](https://github.com/JSPrismarine/JSPrismarine/pull/2944) [`2f505cd`](https://github.com/JSPrismarine/JSPrismarine/commit/2f505cdb9140773af493c3f73890473556bed003) Thanks [@filiphsps](https://github.com/filiphsps)! - `@jsprismarine/auth` covers both ends of a Bedrock login. `XboxAuthProvider` signs in to Xbox Live through prismarine-auth, an optional peer dependency loaded only when a provider signs in, and presents the chain and multiplayer token Minecraft services issue for its key. `createAuthProvider` builds a provider by name, and `KeyedAuthProvider` is the base both providers share. A provider's `getMultiplayerToken()` returns its token, and `@jsprismarine/client` signs its NetherNet offer with it, as a signed-in game client does. The server's login verification moved into the package as `verifyLogin`, exported from `@jsprismarine/auth/server`, beside the values both ends agree on in `@jsprismarine/auth/protocol`.
  
  Every JWT and JWS is now signed, verified and decoded by `jose` rather than by hand or through fast-jwt, which no package depends on any more. `verifyLogin` fetches the issuer's keys through `jose`'s remote key set, and allows a minute of clock drift on a token's expiry as well as its start.
  
  Breaking: `@jsprismarine/prismarine/network/LoginVerifier` is removed; import `verifyLogin`, `LoginRefused`, `MojangKeys` and `useLoginKeys` from `@jsprismarine/auth/server`, and `TOKEN_ISSUER` from `@jsprismarine/auth/protocol`. `MojangKeys` takes a `fetch` implementation instead of a key set loader and a clock. `SessionEncryption.begin` returns a promise.
- Updated dependencies [[`7f8040c`](https://github.com/JSPrismarine/JSPrismarine/commit/7f8040c97c2d5b8de33303a9d5cfcf5c2c2c7ba9), [`e498e81`](https://github.com/JSPrismarine/JSPrismarine/commit/e498e81b74d4ca6ee2ea27dedc773c6b2fd37ab0), [`ab14f6b`](https://github.com/JSPrismarine/JSPrismarine/commit/ab14f6b7c3d74bf359196aa64f121844f5e243c4), [`5409d2e`](https://github.com/JSPrismarine/JSPrismarine/commit/5409d2e110332d3a721b0e9ee26e86d9bf3f1410), [`4871ae6`](https://github.com/JSPrismarine/JSPrismarine/commit/4871ae64bf290095e3af06a7d7e13206d2989d16), [`2f505cd`](https://github.com/JSPrismarine/JSPrismarine/commit/2f505cdb9140773af493c3f73890473556bed003)]:
  - @jsprismarine/protocol@0.20.0
  - @jsprismarine/nethernet@0.20.0
  - @jsprismarine/raknet@0.20.0
  - @jsprismarine/minecraft@0.20.0
  - @jsprismarine/auth@0.20.0
  - @jsprismarine/logger@0.20.0

## 0.19.2

### Patch Changes

- Updated dependencies [[`6940e89`](https://github.com/JSPrismarine/JSPrismarine/commit/6940e89cc065ec5076aebb2dbc373cf0bd1cb50e)]:
  - @jsprismarine/protocol@0.19.2
  - @jsprismarine/auth@0.19.2
  - @jsprismarine/logger@0.19.2
  - @jsprismarine/minecraft@0.19.2
  - @jsprismarine/raknet@0.19.2

## 0.19.1

### Patch Changes

- Updated dependencies []:
  - @jsprismarine/protocol@0.19.1
  - @jsprismarine/auth@0.19.1
  - @jsprismarine/logger@0.19.1
  - @jsprismarine/minecraft@0.19.1
  - @jsprismarine/raknet@0.19.1

## 0.19.0

### Patch Changes

- [`e785c39`](https://github.com/JSPrismarine/JSPrismarine/commit/e785c393143af8f1812350c7de218f809d6e5c8e) Thanks [@filiphsps](https://github.com/filiphsps)! - Point the Discord link in each package README at the project's current invite.
- Updated dependencies [[`a8cc6ff`](https://github.com/JSPrismarine/JSPrismarine/commit/a8cc6ff8eb12c9cdfd71507a88ded2197ea12b0f), [`e785c39`](https://github.com/JSPrismarine/JSPrismarine/commit/e785c393143af8f1812350c7de218f809d6e5c8e), [`31456fa`](https://github.com/JSPrismarine/JSPrismarine/commit/31456fab9fa2f0f0fbb5a12e84b1571ae5f2d0e9)]:
  - @jsprismarine/raknet@0.19.0
  - @jsprismarine/logger@0.19.0
  - @jsprismarine/protocol@0.19.0
  - @jsprismarine/minecraft@0.19.0
  - @jsprismarine/auth@0.19.0

## 0.18.0

### Patch Changes

- [#2890](https://github.com/JSPrismarine/JSPrismarine/pull/2890) [`2ed840e`](https://github.com/JSPrismarine/JSPrismarine/commit/2ed840e8fd0ec1651fbba1bdfb3e2ab728c8bfe1) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency glob to v13.0.7

- [#2893](https://github.com/JSPrismarine/JSPrismarine/pull/2893) [`2d468b0`](https://github.com/JSPrismarine/JSPrismarine/commit/2d468b068fa56b158a7fe43168368dbef0c49015) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency vite to v8.3.6

- [#2902](https://github.com/JSPrismarine/JSPrismarine/pull/2902) [`0a03bb6`](https://github.com/JSPrismarine/JSPrismarine/commit/0a03bb69b0c8b11d9432f8f306111b66d7ff3596) Thanks [@renovate](https://github.com/apps/renovate)! - chore(deps): update dependency glob to v14

- [`cd2a60d`](https://github.com/JSPrismarine/JSPrismarine/commit/cd2a60d428ee7f983601dc0fdf2638bdec7e4fe5) Thanks [@filiphsps](https://github.com/filiphsps)! - Name the built files `index.js` and so on instead of `index.es.js`. Every `exports`, `main`, `module` and `bin` path in the packages points at the new names, so a consumer that imports through a package name needs no change; one that reaches into `dist/` by file name has to drop the `.es`.
- Updated dependencies [[`8f946da`](https://github.com/JSPrismarine/JSPrismarine/commit/8f946da228aef4f47cf78f6cb579bf40438d7d3b), [`2ed840e`](https://github.com/JSPrismarine/JSPrismarine/commit/2ed840e8fd0ec1651fbba1bdfb3e2ab728c8bfe1), [`2d468b0`](https://github.com/JSPrismarine/JSPrismarine/commit/2d468b068fa56b158a7fe43168368dbef0c49015), [`0a03bb6`](https://github.com/JSPrismarine/JSPrismarine/commit/0a03bb69b0c8b11d9432f8f306111b66d7ff3596), [`cd2a60d`](https://github.com/JSPrismarine/JSPrismarine/commit/cd2a60d428ee7f983601dc0fdf2638bdec7e4fe5)]:
  - @jsprismarine/protocol@0.18.0
  - @jsprismarine/auth@0.18.0
  - @jsprismarine/logger@0.18.0
  - @jsprismarine/minecraft@0.18.0
  - @jsprismarine/raknet@0.18.0

## 0.17.0

### Minor Changes

- [#2661](https://github.com/JSPrismarine/JSPrismarine/pull/2661) [`9061024`](https://github.com/JSPrismarine/JSPrismarine/commit/9061024a45c9e8b00be4963b61406d7474f2f82d) Thanks [@filiphsps](https://github.com/filiphsps)! - Remove CommonJS package outputs

### Patch Changes

- Updated dependencies [[`183e92c`](https://github.com/JSPrismarine/JSPrismarine/commit/183e92c7f577bc34608555a13aaa88fd64f61530), [`1a9fad5`](https://github.com/JSPrismarine/JSPrismarine/commit/1a9fad5a52f9a21c4c43d34e85c3ec462c34573c), [`dcab390`](https://github.com/JSPrismarine/JSPrismarine/commit/dcab3900eb6a2b9dde2305407c7ce6e459b2c30e), [`09d523c`](https://github.com/JSPrismarine/JSPrismarine/commit/09d523c5fbd04af60800bee5ad2b12f2a7619e02), [`7238fbe`](https://github.com/JSPrismarine/JSPrismarine/commit/7238fbe48bf5853fc86e3f0bccb332050f1c717e), [`d499106`](https://github.com/JSPrismarine/JSPrismarine/commit/d49910658d7aa57fedfe32512977f79aa0023832), [`7e631e5`](https://github.com/JSPrismarine/JSPrismarine/commit/7e631e58adc3f67fc62bcdd0379c113a9fca97e1), [`ed5c149`](https://github.com/JSPrismarine/JSPrismarine/commit/ed5c1497c577dc3c01f0dc196c927743fac343bc), [`56f5028`](https://github.com/JSPrismarine/JSPrismarine/commit/56f5028e4a723c4e01b36f6eb293dcdc8cfaf805), [`8cced47`](https://github.com/JSPrismarine/JSPrismarine/commit/8cced47f85ef42f2758be9b45ec07374485bcc32), [`9061024`](https://github.com/JSPrismarine/JSPrismarine/commit/9061024a45c9e8b00be4963b61406d7474f2f82d), [`fa402ef`](https://github.com/JSPrismarine/JSPrismarine/commit/fa402ef47f444451ea3b4d687b5451e3e0decc05), [`4a977ec`](https://github.com/JSPrismarine/JSPrismarine/commit/4a977ec6ac873e0804783ec5ddee0f76ca5fe997), [`a31852f`](https://github.com/JSPrismarine/JSPrismarine/commit/a31852ffef421e2f267847a81102781165b407e0), [`3007468`](https://github.com/JSPrismarine/JSPrismarine/commit/300746857aedf99c2329414eb9da1e06fb8749a5), [`04f77b2`](https://github.com/JSPrismarine/JSPrismarine/commit/04f77b2085280aa4fe951da3e99243a6c8f79ece), [`b79f018`](https://github.com/JSPrismarine/JSPrismarine/commit/b79f018812a78f61fc9af2c29ec094c351c15a9e), [`075aef8`](https://github.com/JSPrismarine/JSPrismarine/commit/075aef899917c6cb480ed129d9157b21e86e67ca), [`1b01a18`](https://github.com/JSPrismarine/JSPrismarine/commit/1b01a18f03fb8f751011330535a7f20f0cf10369), [`0d60c16`](https://github.com/JSPrismarine/JSPrismarine/commit/0d60c161c06ca65e42ea0e694164956738cdc4c7), [`64b8573`](https://github.com/JSPrismarine/JSPrismarine/commit/64b8573fc7ad1f5a9c6dfa319433feab7804f250), [`487ac40`](https://github.com/JSPrismarine/JSPrismarine/commit/487ac401339e3c4be9fe643d35957ace011b3983), [`9770942`](https://github.com/JSPrismarine/JSPrismarine/commit/977094203278d4f13434bd487c069a986b565b75), [`e52ebdd`](https://github.com/JSPrismarine/JSPrismarine/commit/e52ebdd566403769c87a72281e60a9ed41d8b248), [`1dffdad`](https://github.com/JSPrismarine/JSPrismarine/commit/1dffdad407e75cfbb4ca2961bc4698ec2b304da8)]:
  - @jsprismarine/minecraft@0.17.0
  - @jsprismarine/protocol@0.17.0
  - @jsprismarine/raknet@0.17.0
  - @jsprismarine/logger@0.17.0
  - @jsprismarine/auth@0.17.0

## 0.16.0

### Patch Changes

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

- [#2656](https://github.com/JSPrismarine/JSPrismarine/pull/2656) [`4bba527`](https://github.com/JSPrismarine/JSPrismarine/commit/4bba527f02a27523ac0dbabb381dbd5005bea45b) Thanks [@filiphsps](https://github.com/filiphsps)! - Answer the server's `ShowCredits Start` with `Finished` at once, the skip, so a headless client
  leaving the End is not held on a credits screen it cannot roll. The client emits `credits` after
  the answer and decodes the packet through a typed `showCreditsPacket` codec.

- [#2656](https://github.com/JSPrismarine/JSPrismarine/pull/2656) [`f50ed35`](https://github.com/JSPrismarine/JSPrismarine/commit/f50ed35be58234e48d1bd7edcdc0eb55b949439a) Thanks [@filiphsps](https://github.com/filiphsps)! - Decode the dimension change sequence (`ChangeDimension`, `StopSound`, `NetworkChunkPublisherUpdate`, `PlayerAction`, `LevelChunk`, `MovePlayer`) and answer it. `DimensionChange` reports `StartLoadingScreen` with the server's id as the change arrives and `EndLoadingScreen` after the first chunk of the new dimension, so a portal trip on a server finishes. `Client` emits `dimensionChange` when the screen closes.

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
- Updated dependencies [[`30c3b75`](https://github.com/JSPrismarine/JSPrismarine/commit/30c3b757659005a41f24948cb22c1aad2d7c0a8d), [`94378af`](https://github.com/JSPrismarine/JSPrismarine/commit/94378afa7703ea12239c4837f8b18fbc4b5974cc), [`d4d0080`](https://github.com/JSPrismarine/JSPrismarine/commit/d4d00808c51e69517519dd35cc4071952387c88b), [`f5ea701`](https://github.com/JSPrismarine/JSPrismarine/commit/f5ea701bd7297d63eb524be1d4b76c07cf204569), [`d5dc760`](https://github.com/JSPrismarine/JSPrismarine/commit/d5dc760107a1dbc9c5ba9eb5fc9fb544d725c02d), [`c140ef6`](https://github.com/JSPrismarine/JSPrismarine/commit/c140ef6e3072eb97c7a8b123876ea08726ed9910), [`91a7a0b`](https://github.com/JSPrismarine/JSPrismarine/commit/91a7a0bfac2eac8c81961d5263e54b53dc0c3fc5), [`e0b6601`](https://github.com/JSPrismarine/JSPrismarine/commit/e0b6601c7d15192bf5067a4b6c0dd7aa6741e2f9), [`09979cd`](https://github.com/JSPrismarine/JSPrismarine/commit/09979cd9e3d6e3971f7d3e3d370f9a32473b8bf4), [`ff19749`](https://github.com/JSPrismarine/JSPrismarine/commit/ff19749df1f7e776064bd80a13547dcc9c421ac1), [`c9d1849`](https://github.com/JSPrismarine/JSPrismarine/commit/c9d1849bc559d8222140b20852f7af89074660d6), [`14ff23a`](https://github.com/JSPrismarine/JSPrismarine/commit/14ff23ad9b2df838457f98d58fcef567d7242d68), [`153ef65`](https://github.com/JSPrismarine/JSPrismarine/commit/153ef650f6a99338115fac97ce4face3a59ededf), [`0dac56a`](https://github.com/JSPrismarine/JSPrismarine/commit/0dac56a679dfcb3b0a2953e1bb451592833ec2a4), [`9ec832e`](https://github.com/JSPrismarine/JSPrismarine/commit/9ec832e9cb80462b10f2f9584af2e73bc327a498), [`5a0b34b`](https://github.com/JSPrismarine/JSPrismarine/commit/5a0b34b3da74e8c0d4d1e83ddab701563c9505ce), [`3d31eca`](https://github.com/JSPrismarine/JSPrismarine/commit/3d31ecaa4cb2b13394deacdfc3b95ae4eb0de51e), [`eee1692`](https://github.com/JSPrismarine/JSPrismarine/commit/eee1692f9692eb172a6ba6abbb64e46daa060a9c), [`2244da2`](https://github.com/JSPrismarine/JSPrismarine/commit/2244da2ab1a8f6b1f46d42a68de40af4e8023e2d), [`2f86764`](https://github.com/JSPrismarine/JSPrismarine/commit/2f86764d56a7e9ae5038854c27dd8fc9b3dfd0de), [`1606252`](https://github.com/JSPrismarine/JSPrismarine/commit/16062522d82a4d15282a6bdf4bb027394cacd3e6), [`2c459cd`](https://github.com/JSPrismarine/JSPrismarine/commit/2c459cd2ab8822f0364c1ce8e473cf0487b294a8), [`c776757`](https://github.com/JSPrismarine/JSPrismarine/commit/c77675747b1bb4ef14e48c28dda0865bdd232ad2), [`38422a0`](https://github.com/JSPrismarine/JSPrismarine/commit/38422a034cfdd5efd8956bbd4552830a103a8a18), [`5a0d8e1`](https://github.com/JSPrismarine/JSPrismarine/commit/5a0d8e1cc55a81414223aa2089fce8301776f8f7), [`56487c6`](https://github.com/JSPrismarine/JSPrismarine/commit/56487c6347873aedbc3c828b2e532ea13a10fb00), [`7af8680`](https://github.com/JSPrismarine/JSPrismarine/commit/7af86809e55ed550b22a4d04118e1532d729262d), [`0627e9b`](https://github.com/JSPrismarine/JSPrismarine/commit/0627e9be0fbf1813ed28999742165c4ed9ca3a4d), [`d1a241c`](https://github.com/JSPrismarine/JSPrismarine/commit/d1a241c40329c0cb5a1c7ad49c2896d89bdae2a1), [`b6b916f`](https://github.com/JSPrismarine/JSPrismarine/commit/b6b916fa7328a12b7467f9112791d3281cd43cfb), [`8687de7`](https://github.com/JSPrismarine/JSPrismarine/commit/8687de7e31ac990b5b0b79c0b9059db2c127d106), [`28b5c00`](https://github.com/JSPrismarine/JSPrismarine/commit/28b5c00af0d5377e7030e82d409b6def544619ba), [`ccfb982`](https://github.com/JSPrismarine/JSPrismarine/commit/ccfb982275c8bcfa98de89f61048daeff811819c), [`1150058`](https://github.com/JSPrismarine/JSPrismarine/commit/1150058a0dad77ee54871f7c4ba234ef3d8c79b8), [`fb2eeaa`](https://github.com/JSPrismarine/JSPrismarine/commit/fb2eeaa6c76b546d45742c3cca1800c512a04e63), [`01d95b3`](https://github.com/JSPrismarine/JSPrismarine/commit/01d95b3a07c6924cf90386536e6d4a69deaa407c), [`91bdbee`](https://github.com/JSPrismarine/JSPrismarine/commit/91bdbee54178fda1cfa835e4eda6a51f8ffa0c59), [`86526cc`](https://github.com/JSPrismarine/JSPrismarine/commit/86526cc6d8e3422b6154963f75715fc3f7fba376), [`f198a15`](https://github.com/JSPrismarine/JSPrismarine/commit/f198a156a8c307c941efd01a4bd4604eba0f5626), [`4c88047`](https://github.com/JSPrismarine/JSPrismarine/commit/4c88047abd9a979343d8f0ab9393dacd1a037275), [`3204465`](https://github.com/JSPrismarine/JSPrismarine/commit/320446537230cbe4830ff9ca0bffa05133cf0592), [`88db8cd`](https://github.com/JSPrismarine/JSPrismarine/commit/88db8cdc94238bbdec632ca8451d8f36bf4b2416), [`9611f5d`](https://github.com/JSPrismarine/JSPrismarine/commit/9611f5d1588935528a0fa5dbd95b8ab08498739a), [`e3a0042`](https://github.com/JSPrismarine/JSPrismarine/commit/e3a0042b06e7493219bd869523775a0f10423440), [`934b5d2`](https://github.com/JSPrismarine/JSPrismarine/commit/934b5d22e8c158cde43c80ea9df8d7589e8bcafa), [`88c985e`](https://github.com/JSPrismarine/JSPrismarine/commit/88c985edcb1666f9e15c79eb4c3ee2ee1f134e62), [`ab2abdd`](https://github.com/JSPrismarine/JSPrismarine/commit/ab2abddd4567a51630e851566dc55a226d0cbccd), [`b786016`](https://github.com/JSPrismarine/JSPrismarine/commit/b78601670a934710ae604a88a33e47aaaff408ab), [`7a20ad8`](https://github.com/JSPrismarine/JSPrismarine/commit/7a20ad80c99ab96a461e1a37c363cf1d64904d8e), [`fec76ec`](https://github.com/JSPrismarine/JSPrismarine/commit/fec76ec7039ebf9543a62cc4167732f16754927c), [`08de1ba`](https://github.com/JSPrismarine/JSPrismarine/commit/08de1bac21f3c5785a02649e4faa11d9a11f82b0), [`ef12ef8`](https://github.com/JSPrismarine/JSPrismarine/commit/ef12ef8dee0fb445a80811306d20c44aabeb237d), [`6b0d00b`](https://github.com/JSPrismarine/JSPrismarine/commit/6b0d00bd2876ba30c45e45aa8e1d31b535050f27), [`57e3422`](https://github.com/JSPrismarine/JSPrismarine/commit/57e34226bd0f570548282994e088db7213f7fdc8), [`1427d68`](https://github.com/JSPrismarine/JSPrismarine/commit/1427d68b60d21a54c1a077792f71be0eccdac36e), [`b46c7f5`](https://github.com/JSPrismarine/JSPrismarine/commit/b46c7f5886ad6ce3aa0468630995743af6dc4cfd), [`f3f9fc3`](https://github.com/JSPrismarine/JSPrismarine/commit/f3f9fc3e9918a58054715f1923ad7e88b1804d91), [`537865c`](https://github.com/JSPrismarine/JSPrismarine/commit/537865cfe62a996b4f17872021d86ae87373b786), [`a7192d2`](https://github.com/JSPrismarine/JSPrismarine/commit/a7192d24a34fc313bb255d8ff083a81515e567fb), [`3f5537f`](https://github.com/JSPrismarine/JSPrismarine/commit/3f5537fb7ff52b79b5a5211c96c1e38545e32f98), [`c889ff9`](https://github.com/JSPrismarine/JSPrismarine/commit/c889ff93e1ab889d16fe0b6ddf401693e1ef2837), [`9d93172`](https://github.com/JSPrismarine/JSPrismarine/commit/9d931725e8d48fab773c2fe9f659b2f3e1d26325), [`f82703f`](https://github.com/JSPrismarine/JSPrismarine/commit/f82703f58e970ee0dcfbcc71bf7070b43247cc93), [`5ada190`](https://github.com/JSPrismarine/JSPrismarine/commit/5ada190f45738827cd2b67328404ce49226aea56), [`220290c`](https://github.com/JSPrismarine/JSPrismarine/commit/220290cf27e6ffeea04c6e0fc2e4d2e124ab4341), [`707964d`](https://github.com/JSPrismarine/JSPrismarine/commit/707964d1a85072dbd157d74a63dd2471aafa8b8f), [`7bbe9d6`](https://github.com/JSPrismarine/JSPrismarine/commit/7bbe9d66c3bc2f032f0fbc98f4c10c1cfaabfc35), [`b6cdccf`](https://github.com/JSPrismarine/JSPrismarine/commit/b6cdccf53598c32a024a774033b6cc4b06fd3da8), [`703bf42`](https://github.com/JSPrismarine/JSPrismarine/commit/703bf42237b001abcacbbdfbd67d3a8ed9de555e), [`cf0908c`](https://github.com/JSPrismarine/JSPrismarine/commit/cf0908cb644c07241cb0cef6c8f4acf4282e7d59), [`f0584a3`](https://github.com/JSPrismarine/JSPrismarine/commit/f0584a381c6bab5c61e5aa2cd3782218bc8d74e7), [`4855bcc`](https://github.com/JSPrismarine/JSPrismarine/commit/4855bcc3a5fffef4b6a2e362415caa6f672126dd), [`1825a4c`](https://github.com/JSPrismarine/JSPrismarine/commit/1825a4cf5443453bf306e6282c31c80446fd59e5), [`587b01a`](https://github.com/JSPrismarine/JSPrismarine/commit/587b01a9e42381394bfc195c5a5597315145a1e8), [`f3501ba`](https://github.com/JSPrismarine/JSPrismarine/commit/f3501ba313b497cbd28fd465a962867a08738e32), [`5f838b2`](https://github.com/JSPrismarine/JSPrismarine/commit/5f838b2c01ab875611fefd411c05a18f3172f26a), [`f5c7d59`](https://github.com/JSPrismarine/JSPrismarine/commit/f5c7d591d3fe46e95c5058c2114c382ecc61784a), [`8086b8c`](https://github.com/JSPrismarine/JSPrismarine/commit/8086b8c5b689736084844b4ed11587df9d432fbf), [`62c83dd`](https://github.com/JSPrismarine/JSPrismarine/commit/62c83dda69b32e25c7d21207b30c3a07fde22609), [`f0294ef`](https://github.com/JSPrismarine/JSPrismarine/commit/f0294ef0b8e358f4fda308d7c8f1c901bf1bf3e7), [`e2fcf7a`](https://github.com/JSPrismarine/JSPrismarine/commit/e2fcf7afa78e58a5a768d0f42abc035e50389a33), [`c3277be`](https://github.com/JSPrismarine/JSPrismarine/commit/c3277be5928541348011c503daaf74c671050d20), [`61c3417`](https://github.com/JSPrismarine/JSPrismarine/commit/61c3417ea32f651a7add6275c6ef81fbbfda3611), [`18b2fa6`](https://github.com/JSPrismarine/JSPrismarine/commit/18b2fa6dfe248dc201e6d9a232413831dcaf7060), [`a0d4b3f`](https://github.com/JSPrismarine/JSPrismarine/commit/a0d4b3fc39cc6ad3637e7b81ad535ae5afd869fd), [`3cb7c4d`](https://github.com/JSPrismarine/JSPrismarine/commit/3cb7c4d773526e3bc45a7cb786a37b199cde00ad), [`168bbb6`](https://github.com/JSPrismarine/JSPrismarine/commit/168bbb6c45890879074549cab88cf987a5fef829), [`ef39583`](https://github.com/JSPrismarine/JSPrismarine/commit/ef395830d28b1b242b20a7246c8bb6ec781f5f4c), [`3549805`](https://github.com/JSPrismarine/JSPrismarine/commit/354980555c096e06c6a54c8d06a3710fa247a6b2), [`152ff12`](https://github.com/JSPrismarine/JSPrismarine/commit/152ff1277534718f1c46827040b5f9e18fd806d8), [`9847149`](https://github.com/JSPrismarine/JSPrismarine/commit/9847149ce4428d5a4c166f9ec4d87c78f7406d83), [`0e208a5`](https://github.com/JSPrismarine/JSPrismarine/commit/0e208a5c1b79d9d568083e6cc6f473c6df89b33b), [`439eb59`](https://github.com/JSPrismarine/JSPrismarine/commit/439eb59cfd5c5bea9050c4945b8a57f0038ecd66), [`8b1bf1b`](https://github.com/JSPrismarine/JSPrismarine/commit/8b1bf1b337e7cb9e1d8f61d8df8b42e2b2badcb6), [`1e7a45b`](https://github.com/JSPrismarine/JSPrismarine/commit/1e7a45b8f9209c7844a76693b019ddb040bdd475), [`eb85543`](https://github.com/JSPrismarine/JSPrismarine/commit/eb85543638be38c53b604d70e11358ba72c9f61f), [`25fcdf8`](https://github.com/JSPrismarine/JSPrismarine/commit/25fcdf8b3d3835ecb66c0d4effe0da1a80b95368), [`23450ee`](https://github.com/JSPrismarine/JSPrismarine/commit/23450ee6e61092c05e2cebeca492c95b28e8da0d), [`cd01052`](https://github.com/JSPrismarine/JSPrismarine/commit/cd01052548178421cd323b316d77d87374cee9dc), [`912f83e`](https://github.com/JSPrismarine/JSPrismarine/commit/912f83eb3dd233d756506e1d6a309ed780fde00a), [`d5056d3`](https://github.com/JSPrismarine/JSPrismarine/commit/d5056d3fe5f8d2be49f42d3d03edab591bedf55a), [`8128a63`](https://github.com/JSPrismarine/JSPrismarine/commit/8128a6344645e6798453b7c7eae77a69594e848c), [`8a368eb`](https://github.com/JSPrismarine/JSPrismarine/commit/8a368ebb1f02d851ba3f8585a37639b4a418d9c8), [`1b92d98`](https://github.com/JSPrismarine/JSPrismarine/commit/1b92d984399f419962640740bfd8f689a3c5c5d3), [`20a16d1`](https://github.com/JSPrismarine/JSPrismarine/commit/20a16d1aec16579eaf25b61f7eeffd261408ef3b)]:
  - @jsprismarine/protocol@0.16.0
  - @jsprismarine/minecraft@0.16.0
  - @jsprismarine/logger@0.16.0
  - @jsprismarine/raknet@0.16.0
  - @jsprismarine/auth@0.16.0

## 0.15.2

### Patch Changes

- Updated dependencies []:
  - @jsprismarine/auth@0.15.2
  - @jsprismarine/logger@0.15.2
  - @jsprismarine/minecraft@0.15.2
  - @jsprismarine/protocol@0.15.2
  - @jsprismarine/raknet@0.15.2

## 0.15.1

### Patch Changes

- Updated dependencies [[`24e9693`](https://github.com/JSPrismarine/JSPrismarine/commit/24e9693285faea53a54264af5233f1c54724aa46)]:
  - @jsprismarine/auth@0.15.1
  - @jsprismarine/logger@0.15.1
  - @jsprismarine/minecraft@0.15.1
  - @jsprismarine/protocol@0.15.1
  - @jsprismarine/raknet@0.15.1

## 0.15.0

### Minor Changes

- [`07dcd6b`](https://github.com/JSPrismarine/JSPrismarine/commit/07dcd6b97fe3f18b7e4359890f08b2497633c70c) Thanks [@filiphsps](https://github.com/filiphsps)! - `Event.isCanceled`, `BlockEntityRegistry.isModeled`, and `EntitySerializer.isModeled` replace their British spellings. Update imports and calls to the American names. `vanillaRecipes` also uses American spellings in its two generated recipe IDs; callers that store those IDs must update them.

- [`07dcd6b`](https://github.com/JSPrismarine/JSPrismarine/commit/07dcd6b97fe3f18b7e4359890f08b2497633c70c) Thanks [@filiphsps](https://github.com/filiphsps)! - The client package now exports `Behavior`, `BehaviorContext`, `BreakBehavior`, `ChatBehavior`, `LookBehavior`, `WalkBehavior`, `BEHAVIORS`, `BEHAVIOR_NAMES`, and `createBehaviors`. `BotOptions` and `FleetOptions` now use `behaviors`, and the CLI accepts `--behavior`. Update imports, options, and CLI invocations to these names.
  
  The Minecraft package renames `BlockSchemaCatalog` and its source module. Update direct subpath imports to the new module and type name.

### Patch Changes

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

- [#2589](https://github.com/JSPrismarine/JSPrismarine/pull/2589) [`733c0e1`](https://github.com/JSPrismarine/JSPrismarine/commit/733c0e1ed7bca0a47a4a1be9b13821413916a420) Thanks [@filiphsps](https://github.com/filiphsps)! - Add shared Yargs-based command-line parsing and shell completion to the server and client. The server accepts `--port`, and the development launcher forwards command-line arguments to it.

- [#2577](https://github.com/JSPrismarine/JSPrismarine/pull/2577) [`5cd4d0a`](https://github.com/JSPrismarine/JSPrismarine/commit/5cd4d0aaf1b101135135157e9f11c55c4c73a5f9) Thanks [@filiphsps](https://github.com/filiphsps)! - The client can log in. `@jsprismarine/client` connects to a Bedrock server, completes the handshake and stands in the world - proved by a test that boots a real `Server` in-process and joins it with nothing mocked in between.
  
  **`@jsprismarine/auth`, new.** The login identity: the JWT chain, the client data blob, and the P-384 key both are signed with. A package of its own because the proxy shares it - it needs to *verify* an incoming chain when acting as a server in online mode, which a client never does. A provider is chosen at the edge of the application, so which one is in play is a deployment decision rather than a build-time one. `OfflineAuthProvider` signs the single self-signed chain link a real client sends when it is not signed in, and generates its key per instance, because the key *is* the identity: five hundred bots under one name still need five hundred of them.
  
  The default skin is generated from flat color blocks laid over the regions the classic humanoid geometry samples. Mojang's textures cannot be redistributed and a client that refused to log in without one would be useless. It is also not optional in the way it looks: the server builds a `Skin` out of the client data and dereferences eighteen fields without checking any of them, so a client that omits one crashes the login handler rather than being refused.
  
  **Ten packets migrated to `NetworkPacket<T>`** - the ones a join cannot do without. `Login` is among them, and is encodable for the first time: `LoginPacket.encodePayload` had been a commented-out block with a hardcoded chain in it since it was written. `StartGame` is deliberately partial, reading the fields a client cannot function without and stopping; the rest is positional and would have to be modeled in full before any of it could be read. Stopping early is safe because a batch length-delimits each packet.
  
  **`@jsprismarine/client`, rebuilt.** It was a 230-line proof of concept that could not finish a handshake - it hardcoded RakNet protocol 10 against this repository's own 11, drove a *server* session by passing itself as `this as any`, and sent a Login that encoded nothing. It is now a transport seam, a packet registry with no `Server` in the signature, a batching session and a login state machine, and it depends on `@jsprismarine/protocol` rather than on the server.
  
  Three bugs found by pointing it at a real server:
  
  - **Inbound batches were dispatched out of order.** Decoding is asynchronous because inflating runs on libuv's thread pool, so a batch takes as long as its *size* says, and a large one was overtaken by every small one that arrived while it was still inflating. A 37 KiB `StartGame` surfacing after the `PlayStatus` that was meant to follow it is not a slow `StartGame`, it is a missing one - the login failed with "the server spawned us without ever sending StartGame" while the packet was still inflating. Inbound is now a chain, the receiving mirror of the one `MinecraftSession` already kept on the way out.
  - **`ResourcePackResponsePacket.encodePayload` could not be read by its own `decodePayload`**: a spare `writeUnsignedShortLE(0)` sat in front of the count. Latent while only the server handled this packet, which decodes and never writes one.
  - **`World.getPlayerData` raised "Player has no XUID"** for every unauthenticated player - a case `LoginHandler` explicitly permits, `savePlayerData` has always written a file for, and the very next line already had a fallback for. It logged as an error on every offline join. Reader and writer now share one key.

- [#2585](https://github.com/JSPrismarine/JSPrismarine/pull/2585) [`6bac604`](https://github.com/JSPrismarine/JSPrismarine/commit/6bac604599b909ba32f93fc855de11e88455d184) Thanks [@filiphsps](https://github.com/filiphsps)! - Replace `as` type assertions with inferred types, type guards and narrower parameter types across the packages.
  
  Most of the change is internal, but a few public signatures moved so the compiler can carry the type instead of a cast:
  
  - **brigadier.** `ArgumentType.parse` receives an `ArgumentParseContext<S>` (the dispatcher's context builder, which is what it always got at runtime) instead of a `CommandContext`. `ParseResults.getExceptions()` holds `Error` values, since argument parsers throw plain errors. `CommandContext.getLastChild()` no longer claims it can return `null`. `ArgumentType` and `ArgumentParseContext` are exported from the package root.
  - **protocol.** `DataItem` is built from one `DataItemEntry` whose `type` tag decides the type of `value`, and exposes `getId`, `getType` and `getValue`. `NetworkStructure.deserialize` now returns a real instance: it used to copy the prototype with `Object.assign`, which copies nothing, so a decoded `BlockPos` or `Vec3` had no `serialize` method and failed `instanceof`.
  - **raknet.** `ServerName` takes a `ServerNameSource` naming the two methods it reads instead of `any`.
  - **client.** `ClientPacketRegistry` exports an `isPacket(packet, id)` guard that narrows `DecodedPacket.data` by id. The handshake rejects a JWT claim that is present but not a string with the existing clear error instead of a later `TypeError`.
  - **minecraft.** `BlockSchemaProperty.type` is the union of the three NBT tags the palette uses, so a palette with a new tag fails type-checking instead of slipping through as a string.
  - **prismarine.** The command dispatcher is typed over `CommandExecutor`, with typed `literal`/`argument` builders and runtime-checked argument accessors; selectors and relative coordinates from the console fail with a clear error instead of a `TypeError`, and relative `~` coordinates, which threw on every use, now work. `Metadata` stores typed entries so a value that does not match its `FlagType` is a compile error. Several managers take the narrow slice of `Server` they use (`BanManager`, `BlockManager`, `PacketRegistry`, `RecipeManager`, `CreativeInventory`), so tests build plain doubles. A shorthand ambient module had typed every import from `@jsprismarine/bedrock-data` as `any` inside the package; it is gone, so the generated types reach the compiler.
  - **logger, nbt, leveldb.** No signature changes. `Logger.getNamespace` returns an empty string instead of throwing when `Error.stack` is undefined, and `NBTTagCompound` getters return the default for a tag of the wrong kind instead of throwing.

- [#2597](https://github.com/JSPrismarine/JSPrismarine/pull/2597) [`0dcba03`](https://github.com/JSPrismarine/JSPrismarine/commit/0dcba03a699f559fba5e70b3fe17892dda613b59) Thanks [@filiphsps](https://github.com/filiphsps)! - Update yargs to 18.2.0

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

- [#2579](https://github.com/JSPrismarine/JSPrismarine/pull/2579) [`ff8648e`](https://github.com/JSPrismarine/JSPrismarine/commit/ff8648e6f92e87f702a1fefc09d306db3307da8a) Thanks [@filiphsps](https://github.com/filiphsps)! - Build declaration files with TypeScript 7 through `tsc-ts`. JSON data exports are now typed structurally (`string`, `number`) instead of as literal values.

- [#2577](https://github.com/JSPrismarine/JSPrismarine/pull/2577) [`fae2f4f`](https://github.com/JSPrismarine/JSPrismarine/commit/fae2f4f9952bd5ede5c0bdceaca9bffb11195029) Thanks [@filiphsps](https://github.com/filiphsps)! - Make the server tick at a steady twenty ticks a second, and stop measuring time with a clock that can move underneath us.
  
  The tick loop corrected the same lateness twice. `executionTime` was measured from the _end_ of the previous tick, so it already contained that tick's sleep, and `MINECRAFT_TICK_TIME_MS - executionTime` was therefore a complete drift correction on its own. The comparison of `elapsedTime` against `expectedElapsedTime` that followed applied a second one, against the accumulated total. Two corrections for one error is a loop gain of two, and the loop oscillated exactly as that predicts: it alternated a near-zero gap with a near-hundred-millisecond one, averaging a perfectly correct twenty ticks a second while never actually holding fifty milliseconds. Measured against real timers, the interval had a standard deviation of 47 ms around a 50 ms target. Everything that leaves a tick as a batch — entity movement, chunk sends — went out in pairs separated by silence, which is not what a client interpolating between updates expects to receive.
  
  Each tick's deadline is now derived from one fixed origin, and the correction happens once. The same measurement gives a standard deviation of zero.
  
  Lateness beyond two seconds is now written off with a `Can't keep up!` warning rather than repaid in full. A ten second stall used to be owed back as two hundred consecutive zero-delay ticks, running the world at maximum speed and starving the event loop precisely when it was already in trouble. Shorter hitches are still made up, so a brief stall does not leave the world permanently running late.
  
  TPS is measured over a sliding one-second window instead of one that reset its own baseline whenever it crossed a second — the first reading after each reset covered a single tick and was noise reported as a rate. It is also no longer clamped to twenty: a loop making up lost time genuinely runs faster than that, and the clamp meant the one metric that should expose the fault reported perfect health throughout.
  
  The `tick` event is awaited. A plugin's tick handler now runs inside the tick like every other piece of tick work, instead of having its continuation land in the middle of some later tick and its rejection escape as an unhandled rejection.
  
  In RakNet, every deadline a session keeps — the retransmission timeout, the split reassembly timeout, the session timeout — and every round trip sample now comes from a monotonic clock. On `Date.now()` a forward step from an NTP correction or a suspend/resume expired all of them at once and folded a step-sized round trip into the RTT estimate; a backward step put them out of reach and stopped retransmission until real time caught up. Timestamps that travel on the wire still use `Date.now()`: they are values the peer echoes back, not durations we measure.
  
  `Session.update()` now takes that reading itself when given no argument, because a caller mixing the two clocks does not get a slightly wrong answer, it gets epoch milliseconds compared against process-relative ones — every deadline expired at once and the session timed out on its first idle pass. An argument is still accepted, for updating several sessions against one instant and for driving time forward in a test.
  
  The RakNet tick loop no longer stops when a session update throws. It scheduled its own next call as the last statement of the callback, so a single session raising an exception took acknowledgments, retransmissions and timeouts down permanently for every connection on the server. Each session is now isolated from the next and the loop reschedules from `finally`. It also subtracts the work it just did from the interval, so the polling rate no longer falls away as sessions are added — with three milliseconds of work per pass it had dropped from ~98 Hz to ~80 Hz.
  
  World auto-save ran once. `currentTick / 20 === 120` is true for exactly one value of the counter, so a world was saved two minutes after startup and then never again for the life of the process; it is a remainder now. `World.save` also handed an async callback to `forEach`, which discards the returned promise, so player writes were still in flight — and their failures unobserved — after `save` had resolved. A shutdown save could report success before a single player had reached disk.
- Updated dependencies [[`07dcd6b`](https://github.com/JSPrismarine/JSPrismarine/commit/07dcd6b97fe3f18b7e4359890f08b2497633c70c), [`74722e8`](https://github.com/JSPrismarine/JSPrismarine/commit/74722e8b07e5865ca42b04ff81503f2a0559bd0b), [`6b60a88`](https://github.com/JSPrismarine/JSPrismarine/commit/6b60a88e40ad9751ea177f4273779869486de7e0), [`5cd4d0a`](https://github.com/JSPrismarine/JSPrismarine/commit/5cd4d0aaf1b101135135157e9f11c55c4c73a5f9), [`b6c3d73`](https://github.com/JSPrismarine/JSPrismarine/commit/b6c3d73168fa0397205e20fcbf3cc19c4d0bac36), [`5cd4d0a`](https://github.com/JSPrismarine/JSPrismarine/commit/5cd4d0aaf1b101135135157e9f11c55c4c73a5f9), [`07dcd6b`](https://github.com/JSPrismarine/JSPrismarine/commit/07dcd6b97fe3f18b7e4359890f08b2497633c70c), [`6bac604`](https://github.com/JSPrismarine/JSPrismarine/commit/6bac604599b909ba32f93fc855de11e88455d184), [`95c1def`](https://github.com/JSPrismarine/JSPrismarine/commit/95c1defed96f389f944c2b61a70d4fe356d271c7), [`aeaf717`](https://github.com/JSPrismarine/JSPrismarine/commit/aeaf7171f271b7c6b03df42a6152d1f63b82826b), [`b176610`](https://github.com/JSPrismarine/JSPrismarine/commit/b176610cbad718b946e0144aec3fbe118a329eeb), [`44eacb3`](https://github.com/JSPrismarine/JSPrismarine/commit/44eacb30f3c214dbe3ac6179d0ad18df49d7ce36), [`513ded0`](https://github.com/JSPrismarine/JSPrismarine/commit/513ded056f2857f2206c9c12fe8b86923fa9ea56), [`d158cd1`](https://github.com/JSPrismarine/JSPrismarine/commit/d158cd1a9e9daabf3fc0f7c4d229ec1783fc1a1a), [`69c8c8b`](https://github.com/JSPrismarine/JSPrismarine/commit/69c8c8be34bea5b6b86e34e76702f82e912d09b5), [`45e2180`](https://github.com/JSPrismarine/JSPrismarine/commit/45e21809b6517e710b6d675375b35a1015d5d6dc), [`b60eb24`](https://github.com/JSPrismarine/JSPrismarine/commit/b60eb241bf2cb4efa47f802f67244644d079b290), [`252710e`](https://github.com/JSPrismarine/JSPrismarine/commit/252710ecac704f75053a3ab2998da56f6a74e5d3), [`ee36e67`](https://github.com/JSPrismarine/JSPrismarine/commit/ee36e67f668a141c8fea4e25c68acc67aab318f3), [`dc254e3`](https://github.com/JSPrismarine/JSPrismarine/commit/dc254e3444729fcec772e269741496ad24d0a4c2), [`36cce55`](https://github.com/JSPrismarine/JSPrismarine/commit/36cce5505a3b9498b12d6d6d676199d224559090), [`c6ae6ee`](https://github.com/JSPrismarine/JSPrismarine/commit/c6ae6ee9c4fba9ef58124d3d96b3c62713c51658), [`f7c3678`](https://github.com/JSPrismarine/JSPrismarine/commit/f7c3678c0ce868a4240a1c41e68ab2c9e06fa670), [`8f80b82`](https://github.com/JSPrismarine/JSPrismarine/commit/8f80b82f2d9f3e5ed58b3c72f9fbdd46be53f6dc), [`3d1383d`](https://github.com/JSPrismarine/JSPrismarine/commit/3d1383d3be610562d340519258d24c3792483f56), [`cebaebc`](https://github.com/JSPrismarine/JSPrismarine/commit/cebaebcb4d05adb428e749ab3492ae8c2b490eb3), [`8b69964`](https://github.com/JSPrismarine/JSPrismarine/commit/8b69964a6aa92258025e8a63df11d15e7c574b57), [`5803605`](https://github.com/JSPrismarine/JSPrismarine/commit/5803605491d65c38f335e7b32cb16503334b2af1), [`02be069`](https://github.com/JSPrismarine/JSPrismarine/commit/02be069794557206af5ede656b0ccba4894a9a75), [`242cd92`](https://github.com/JSPrismarine/JSPrismarine/commit/242cd92e03b3a7efb106bc9678c3d3677e6da889), [`1574fdb`](https://github.com/JSPrismarine/JSPrismarine/commit/1574fdb63320fc99e02cf2a4c80b8b12226a29e0), [`567faa0`](https://github.com/JSPrismarine/JSPrismarine/commit/567faa09375d9c9632ac893a7cb62ddca2d71b12), [`8535455`](https://github.com/JSPrismarine/JSPrismarine/commit/85354556a17db4908eccbf4d7aa6662324bd3b39), [`8eded3f`](https://github.com/JSPrismarine/JSPrismarine/commit/8eded3f230c4b8b707cb15047ac596fcfe264a65), [`fadb03d`](https://github.com/JSPrismarine/JSPrismarine/commit/fadb03d2b763c427686e926cc86eeb71ffbf8b9f), [`25bfb44`](https://github.com/JSPrismarine/JSPrismarine/commit/25bfb44acf70c2d3f1d7ab79c5c821ee355b78cb), [`377749c`](https://github.com/JSPrismarine/JSPrismarine/commit/377749cf41e27510fd2d2dd28311e2745ad11936), [`ebf5ed5`](https://github.com/JSPrismarine/JSPrismarine/commit/ebf5ed5475c44b1ddf41065acae664f8d1d5c8a9), [`601c5f8`](https://github.com/JSPrismarine/JSPrismarine/commit/601c5f8f3814455400c06b3bfd6392960ce1b203), [`576437e`](https://github.com/JSPrismarine/JSPrismarine/commit/576437ecff1a00d451b79a7d98f3553ccf222600), [`9d1b862`](https://github.com/JSPrismarine/JSPrismarine/commit/9d1b8623bcfe95396ae65b64b840fa7b25ac4ffc), [`2420ef3`](https://github.com/JSPrismarine/JSPrismarine/commit/2420ef3d6aa588ec09d635e4de06d2e65dd313fc), [`a844cb3`](https://github.com/JSPrismarine/JSPrismarine/commit/a844cb3e402095e24deece5e9c1e16ca3edf98a6), [`f74b8e1`](https://github.com/JSPrismarine/JSPrismarine/commit/f74b8e11788d3ef9eed1be2de8056f09bc28420e), [`277da2e`](https://github.com/JSPrismarine/JSPrismarine/commit/277da2ed6c76cb85b500863cd5243ebf935e5ba0), [`b78d24b`](https://github.com/JSPrismarine/JSPrismarine/commit/b78d24be2d037d03bad94c3bd5941f83c3eb2850), [`78f79e3`](https://github.com/JSPrismarine/JSPrismarine/commit/78f79e367d1affbf6da3593cd4e5c4b58892a61c), [`8ef0331`](https://github.com/JSPrismarine/JSPrismarine/commit/8ef0331839c6d0d4f25fbb5268e6249474474da3), [`de5a310`](https://github.com/JSPrismarine/JSPrismarine/commit/de5a310503c3050a4c39f489a7ee8dd02b881102), [`988e073`](https://github.com/JSPrismarine/JSPrismarine/commit/988e073a443a69d815549645889f638c973b37f1), [`35948e3`](https://github.com/JSPrismarine/JSPrismarine/commit/35948e3f020af2db2cf4de827e8b67defb0144b6), [`fbc2fdd`](https://github.com/JSPrismarine/JSPrismarine/commit/fbc2fdd0a2c1acd0a85e2c6d9da713f07fcc4ad9), [`cda08a0`](https://github.com/JSPrismarine/JSPrismarine/commit/cda08a0343ab6b072945b289c3e891ef698b9e9b), [`8c3d052`](https://github.com/JSPrismarine/JSPrismarine/commit/8c3d052c043b6d54c8d443a94fc13410a4d7ebe5), [`93b0c1a`](https://github.com/JSPrismarine/JSPrismarine/commit/93b0c1aae5ef1198187fd05ba4388bf4646cb40e), [`4905238`](https://github.com/JSPrismarine/JSPrismarine/commit/49052388894748c9d1acdf19f3927111678eb119), [`6c69430`](https://github.com/JSPrismarine/JSPrismarine/commit/6c6943009b0a483c9274c122e1f84ea5b8aba912), [`a8561c8`](https://github.com/JSPrismarine/JSPrismarine/commit/a8561c8014907284fcab23c24c5b1f1b7305d97e), [`a848770`](https://github.com/JSPrismarine/JSPrismarine/commit/a8487700bb0534a0a3b7415671a69edbb8628e3a), [`1cbf13d`](https://github.com/JSPrismarine/JSPrismarine/commit/1cbf13d6fbf30be2e747057cbe2805d286e8f6a6), [`fed1f50`](https://github.com/JSPrismarine/JSPrismarine/commit/fed1f50db5800ef6b8dea15e5a66263039c5c25d), [`688119a`](https://github.com/JSPrismarine/JSPrismarine/commit/688119aa7fde987dc8430003fc4975dc5a431b0b), [`e05ae9d`](https://github.com/JSPrismarine/JSPrismarine/commit/e05ae9d01e1ef72f3b77b22a45341205f9d118e0), [`f4f55c1`](https://github.com/JSPrismarine/JSPrismarine/commit/f4f55c1664bdff45e0d35c90f400b4bc3b3f6691), [`67883b8`](https://github.com/JSPrismarine/JSPrismarine/commit/67883b85f3524614cc257d0c80f7bc86fb1677c6), [`ab1c7b5`](https://github.com/JSPrismarine/JSPrismarine/commit/ab1c7b556dda4b6c1f6bb33b10f5339e5aab415a), [`743ff36`](https://github.com/JSPrismarine/JSPrismarine/commit/743ff360ae20b8f61f299ecfb5de66004aae694d), [`bb82cdb`](https://github.com/JSPrismarine/JSPrismarine/commit/bb82cdba221175a5e83592536b16d474902f9fb1), [`6b77308`](https://github.com/JSPrismarine/JSPrismarine/commit/6b773085d0cd87fd285949908efa68facce446fd), [`ebbe3f9`](https://github.com/JSPrismarine/JSPrismarine/commit/ebbe3f9476dde4f3282ff6ec5c6f9c24282e8571), [`a4fa498`](https://github.com/JSPrismarine/JSPrismarine/commit/a4fa498f84cf78da063928af6ab658a9c5993c22), [`fbe7f4b`](https://github.com/JSPrismarine/JSPrismarine/commit/fbe7f4b42c880929ad15f35c420f825e4d722e15), [`d85faf3`](https://github.com/JSPrismarine/JSPrismarine/commit/d85faf37fd9be0295931458c58c86f40750c7abb), [`d9b1496`](https://github.com/JSPrismarine/JSPrismarine/commit/d9b1496ad2144ec3d9ed0cf3f48e7f14005f5901), [`655dbd0`](https://github.com/JSPrismarine/JSPrismarine/commit/655dbd0f5c721a9325ad3144c1e245ce068ec423), [`78a5a6c`](https://github.com/JSPrismarine/JSPrismarine/commit/78a5a6c10d10a4f3bf27098d6093a9988736df40), [`f60310c`](https://github.com/JSPrismarine/JSPrismarine/commit/f60310c669ad1b212ff4ec1b3905f34c29d1083d), [`8b37263`](https://github.com/JSPrismarine/JSPrismarine/commit/8b37263e758c8f64a2328dc4f26103d0998990e9), [`a2d820c`](https://github.com/JSPrismarine/JSPrismarine/commit/a2d820c16b89fbfd81e272cd7a43c9a0d71e63e9), [`5fd1c5e`](https://github.com/JSPrismarine/JSPrismarine/commit/5fd1c5ed275a800446ee803e6145b26a626928ef), [`64e1df3`](https://github.com/JSPrismarine/JSPrismarine/commit/64e1df3061e97ef1e45932a830960825e276d1f9), [`0fcc990`](https://github.com/JSPrismarine/JSPrismarine/commit/0fcc9902098c8f825f95a8737b158e1a23d88250), [`5b96d5a`](https://github.com/JSPrismarine/JSPrismarine/commit/5b96d5ac59cfbc754a3977aeaaa57e9991a1404a), [`5940943`](https://github.com/JSPrismarine/JSPrismarine/commit/59409430950ae131ce1cdc5e15220bac176b4b62), [`52e4907`](https://github.com/JSPrismarine/JSPrismarine/commit/52e490722eb7c0d76c6342d3ac7ddc6fe88d91a2), [`650d0bf`](https://github.com/JSPrismarine/JSPrismarine/commit/650d0bf72f637e0972c287095eb74145ec8ed638), [`64cc66e`](https://github.com/JSPrismarine/JSPrismarine/commit/64cc66e90d5c29aa03016d66e6e393daec1f5063), [`1f304c1`](https://github.com/JSPrismarine/JSPrismarine/commit/1f304c13099487c5381a676929c8c7671bf4d560), [`09fa244`](https://github.com/JSPrismarine/JSPrismarine/commit/09fa2442ab5677d0ea64547b7260d386deb149f5), [`ff8648e`](https://github.com/JSPrismarine/JSPrismarine/commit/ff8648e6f92e87f702a1fefc09d306db3307da8a), [`e25f62b`](https://github.com/JSPrismarine/JSPrismarine/commit/e25f62bdba9c0c42193f1f368c69c22cf07e91de), [`2eda0da`](https://github.com/JSPrismarine/JSPrismarine/commit/2eda0da630ef2d917c6906dc79b1cc1266607dd9), [`cb93c6c`](https://github.com/JSPrismarine/JSPrismarine/commit/cb93c6c598798cf7d1d0b489c8c46e6c2e082e23), [`218a8a8`](https://github.com/JSPrismarine/JSPrismarine/commit/218a8a856e48d82f02b4c93f976939b900302dc7), [`8b66629`](https://github.com/JSPrismarine/JSPrismarine/commit/8b666295644f770b2e99c5e4b6839a79f9a0c4ab), [`a10d86a`](https://github.com/JSPrismarine/JSPrismarine/commit/a10d86aad180120f14dcf3fe0e5944c3dc373235), [`0f058dd`](https://github.com/JSPrismarine/JSPrismarine/commit/0f058dd7353e522b61ec1c45366c667bab12a389), [`c76286f`](https://github.com/JSPrismarine/JSPrismarine/commit/c76286f0101f6fad70f78023282271801880b394), [`5b57bc3`](https://github.com/JSPrismarine/JSPrismarine/commit/5b57bc3cac03393219507b3cbb700cae8b174d13), [`b20d325`](https://github.com/JSPrismarine/JSPrismarine/commit/b20d3256b5005a0b594d2a8d1abadc3142ef0503), [`fae2f4f`](https://github.com/JSPrismarine/JSPrismarine/commit/fae2f4f9952bd5ede5c0bdceaca9bffb11195029)]:
  - @jsprismarine/minecraft@0.15.0
  - @jsprismarine/protocol@0.15.0
  - @jsprismarine/raknet@0.15.0
  - @jsprismarine/auth@0.15.0
  - @jsprismarine/logger@0.15.0

## 0.14.2

### Patch Changes

- Updated dependencies [[`6b15f32`](https://github.com/JSPrismarine/JSPrismarine/commit/6b15f32341e8131b1c498013f2f951b774adff64)]:
  - @jsprismarine/prismarine@0.14.2
  - @jsprismarine/logger@0.14.2
  - @jsprismarine/raknet@0.14.2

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
    - @jsprismarine/logger@0.14.1
    - @jsprismarine/prismarine@0.14.1
    - @jsprismarine/raknet@0.14.1

## 0.14.0

### Minor Changes

- [`4364c2f`](https://github.com/JSPrismarine/JSPrismarine/commit/4364c2fee5b4cc8f8dce04ee3213db3f5a434e4a) Thanks [@filiphsps](https://github.com/filiphsps)! - Republish every package with its compiled `dist/` output. The previous stable release shipped without any built code — every tarball on npm contained only `package.json`, `README.md`, `CHANGELOG.md`, and `LICENSE` — because `pnpm run build` had been commented out of the release workflow at the time of the cut. The build step has since been restored; this minor bump forces a fresh stable publish so consumers actually receive the compiled code.

### Patch Changes

- Updated dependencies [[`4364c2f`](https://github.com/JSPrismarine/JSPrismarine/commit/4364c2fee5b4cc8f8dce04ee3213db3f5a434e4a), [`c572c06`](https://github.com/JSPrismarine/JSPrismarine/commit/c572c06c61f668cd7cfababb05e7adbc219876ca), [`3aa7813`](https://github.com/JSPrismarine/JSPrismarine/commit/3aa78132d3805cefe776d8de835b0b1081ca3095)]:
    - @jsprismarine/logger@0.14.0
    - @jsprismarine/prismarine@0.14.0
    - @jsprismarine/raknet@0.14.0

## 0.13.5

### Patch Changes

- [`5a9f6d3`](https://github.com/JSPrismarine/JSPrismarine/commit/5a9f6d3459722aa9fe2d18b225eb939a6ddbca51) Thanks [@filiphsps](https://github.com/filiphsps)! - Force-republish all packages at 0.13.4 to recover from a broken release pipeline.

    Previous attempts to publish 0.13.3 left the npm registry in an inconsistent state: a handful of packages (`brigadier`, `client`, `color-parser`, `errors`, `prismarine`, `raknet`) were pushed under the `unstable` dist-tag at the non-snapshot version `0.13.3`, while the rest failed mid-publish. Rather than try to repair 0.13.3 in place, we're skipping it entirely and resyncing every package on `latest` at 0.13.4.

- Updated dependencies [[`f8dddf8`](https://github.com/JSPrismarine/JSPrismarine/commit/f8dddf8bbd7e444248d82fa4179eacf538485100), [`5a9f6d3`](https://github.com/JSPrismarine/JSPrismarine/commit/5a9f6d3459722aa9fe2d18b225eb939a6ddbca51)]:
    - @jsprismarine/prismarine@0.13.5
    - @jsprismarine/logger@0.13.5
    - @jsprismarine/raknet@0.13.5

## 0.13.2

### Patch Changes

- Updated dependencies [[`ab719cb`](https://github.com/JSPrismarine/JSPrismarine/commit/ab719cb2a58f3b099a3017694ce4ce610bf5cf54)]:
    - @jsprismarine/prismarine@0.13.2
    - @jsprismarine/logger@0.13.2
    - @jsprismarine/raknet@0.13.2

## 0.13.1

### Patch Changes

- Updated dependencies []:
    - @jsprismarine/logger@0.13.1
    - @jsprismarine/prismarine@0.13.1
    - @jsprismarine/raknet@0.13.1

## 0.13.0

### Patch Changes

- Updated dependencies [[`ea1948a`](https://github.com/JSPrismarine/JSPrismarine/commit/ea1948a494893e0cb03774c5530971d20e7bfdaf)]:
    - @jsprismarine/prismarine@0.13.0
    - @jsprismarine/logger@0.13.0
    - @jsprismarine/raknet@0.13.0

## 0.12.1

### Patch Changes

- [`d32eb1d`](https://github.com/JSPrismarine/JSPrismarine/commit/d32eb1d812125a096cf33d4eea94c6a662c15b72) Thanks [@filiphsps](https://github.com/filiphsps)! - Fix types order in package.json.

- Updated dependencies [[`d32eb1d`](https://github.com/JSPrismarine/JSPrismarine/commit/d32eb1d812125a096cf33d4eea94c6a662c15b72), [`6bf4e8d`](https://github.com/JSPrismarine/JSPrismarine/commit/6bf4e8dcfb07d45c1c1a6ff32b4993b0f8f4f96e)]:
    - @jsprismarine/prismarine@0.12.1
    - @jsprismarine/logger@0.12.1
    - @jsprismarine/raknet@0.12.1

## 0.12.0

### Patch Changes

- Updated dependencies [[`0a8f8d7`](https://github.com/JSPrismarine/JSPrismarine/commit/0a8f8d7f2d8638f3da68abdbf65ba3c48dcda038), [`b025e15`](https://github.com/JSPrismarine/JSPrismarine/commit/b025e153f6777aaae672d8331926b2ac91e7e2e0), [`98ec1c5`](https://github.com/JSPrismarine/JSPrismarine/commit/98ec1c58363e95f04fec9c6118e637e21ad5fc1e), [`b025e15`](https://github.com/JSPrismarine/JSPrismarine/commit/b025e153f6777aaae672d8331926b2ac91e7e2e0), [`d761626`](https://github.com/JSPrismarine/JSPrismarine/commit/d761626b51b8a402b13d111e3dd25b560bfdf8fe)]:
    - @jsprismarine/prismarine@0.12.0
    - @jsprismarine/raknet@0.12.0
    - @jsprismarine/logger@0.12.0

## 0.11.1

### Patch Changes

- Updated dependencies [[`a79d837`](https://github.com/JSPrismarine/JSPrismarine/commit/a79d837e132bd2fbf1a91452b680341dafa76fe2)]:
    - @jsprismarine/prismarine@0.11.1
    - @jsprismarine/logger@0.11.1
    - @jsprismarine/raknet@0.11.1

## 0.11.0

### Patch Changes

- Updated dependencies [[`e962b51`](https://github.com/JSPrismarine/JSPrismarine/commit/e962b514e196511111877e9ad856a00291216c6e), [`3303be8`](https://github.com/JSPrismarine/JSPrismarine/commit/3303be822a8aff09142172e0796e66473dc2fef2), [`4b7f94d`](https://github.com/JSPrismarine/JSPrismarine/commit/4b7f94d805480a171728bc82829874c3d0258fc3), [`ad0e562`](https://github.com/JSPrismarine/JSPrismarine/commit/ad0e5623a34f0424bd520b68131b56e92dec1cea), [`51ba84e`](https://github.com/JSPrismarine/JSPrismarine/commit/51ba84e1fe3b7ad99a9fb07039048c9cab2075b6), [`4b7f94d`](https://github.com/JSPrismarine/JSPrismarine/commit/4b7f94d805480a171728bc82829874c3d0258fc3)]:
    - @jsprismarine/prismarine@0.11.0
    - @jsprismarine/logger@0.11.0
    - @jsprismarine/raknet@0.11.0

## 0.10.0

### Patch Changes

- [`e852e2b`](https://github.com/JSPrismarine/JSPrismarine/commit/e852e2b5beb6418d9aaae7574c21b1cfde048a0a) Thanks [@filiphsps](https://github.com/filiphsps)! - Bring tooling closer to supporting `composite: true`.

- Updated dependencies [[`99566e3`](https://github.com/JSPrismarine/JSPrismarine/commit/99566e363f4a726de5180f998e7fd2fd36cc5bf7), [`ef1e604`](https://github.com/JSPrismarine/JSPrismarine/commit/ef1e604cdcddc73ea8b23b545142592a90b34884), [`e852e2b`](https://github.com/JSPrismarine/JSPrismarine/commit/e852e2b5beb6418d9aaae7574c21b1cfde048a0a), [`306495d`](https://github.com/JSPrismarine/JSPrismarine/commit/306495dff6d34e8a1dca1187bf5e9a285325ec8f)]:
    - @jsprismarine/prismarine@0.10.0
    - @jsprismarine/logger@0.10.0
    - @jsprismarine/raknet@0.10.0

## 0.9.0

### Patch Changes

- Updated dependencies []:
    - @jsprismarine/prismarine@0.9.0
    - @jsprismarine/logger@0.9.0
    - @jsprismarine/raknet@0.9.0

## 0.8.0

### Minor Changes

- [`d8d45e8`](https://github.com/JSPrismarine/JSPrismarine/commit/d8d45e838af9e5a15269064c7cf24de87f10ab6a) Thanks [@filiphsps](https://github.com/filiphsps)! - - Update to latest bedrock edition.

### Patch Changes

- [`15b5fe1`](https://github.com/JSPrismarine/JSPrismarine/commit/15b5fe169a7917d199de273d1906a78c4b768cb7) Thanks [@filiphsps](https://github.com/filiphsps)! - - Replace `assert` with `with`.

- Updated dependencies [[`40af4b2`](https://github.com/JSPrismarine/JSPrismarine/commit/40af4b23802f74b2eecd34a4f05e90044d51fd56), [`15b5fe1`](https://github.com/JSPrismarine/JSPrismarine/commit/15b5fe169a7917d199de273d1906a78c4b768cb7), [`d8d45e8`](https://github.com/JSPrismarine/JSPrismarine/commit/d8d45e838af9e5a15269064c7cf24de87f10ab6a)]:
    - @jsprismarine/prismarine@0.8.0
    - @jsprismarine/logger@0.8.0
    - @jsprismarine/raknet@0.8.0

## 0.7.0

### Patch Changes

- Updated dependencies [[`142c6e1`](https://github.com/JSPrismarine/JSPrismarine/commit/142c6e1ca4f8961271d1c8caa8fbf0c71dc315b6), [`1e013a6`](https://github.com/JSPrismarine/JSPrismarine/commit/1e013a60b9987929b53b2cc1d333daf8b5d45196)]:
    - @jsprismarine/prismarine@0.7.0
    - @jsprismarine/logger@0.7.0
    - @jsprismarine/raknet@0.7.0

## 0.6.0

### Patch Changes

- Updated dependencies []:
    - @jsprismarine/logger@0.6.0
    - @jsprismarine/prismarine@0.6.0
    - @jsprismarine/raknet@0.6.0

## 0.5.0

### Patch Changes

- [#1486](https://github.com/JSPrismarine/JSPrismarine/pull/1486) [`02aaf4b`](https://github.com/JSPrismarine/JSPrismarine/commit/02aaf4b0082e76f4f438f59dacd373a04959df53) Thanks [@filiphsps](https://github.com/filiphsps)! - Upgrade `typescript` to `v5.5.2`.

- Updated dependencies [[`c8d976f`](https://github.com/JSPrismarine/JSPrismarine/commit/c8d976f627ef96deb9b2213561848f84214c07a1), [`02aaf4b`](https://github.com/JSPrismarine/JSPrismarine/commit/02aaf4b0082e76f4f438f59dacd373a04959df53), [`3a00892`](https://github.com/JSPrismarine/JSPrismarine/commit/3a00892ab6d8e0647c94da96bb85553f08a8484b)]:
    - @jsprismarine/prismarine@0.5.0
    - @jsprismarine/logger@0.5.0
    - @jsprismarine/raknet@0.5.0

## 0.4.5

### Patch Changes

- [#1460](https://github.com/JSPrismarine/JSPrismarine/pull/1460) [`07bc603`](https://github.com/JSPrismarine/JSPrismarine/commit/07bc603b887eb5cf0b69646bd7799abd035a21fe) Thanks [@filiphsps](https://github.com/filiphsps)! - Slightly revamp build system to allow for way better dev UX.

    Fix error getting thrown on first run due to missing the `level.json`
    file. We no longer try to read it if it doesn't exist.

    Fix logic error in `BatchPacket`'s `decodeHeader` resulting in invalid
    `pid` validation.

- [`204a9b4`](https://github.com/JSPrismarine/JSPrismarine/commit/204a9b4c142fe89d5d63e2f72ba3cb89f9b375e3) Thanks [@filiphsps](https://github.com/filiphsps)! - Upgrade turbo to v2.

- Updated dependencies [[`07bc603`](https://github.com/JSPrismarine/JSPrismarine/commit/07bc603b887eb5cf0b69646bd7799abd035a21fe), [`2d32a17`](https://github.com/JSPrismarine/JSPrismarine/commit/2d32a17c994a3cbd3d98d94dd0f33280a863c81a), [`204a9b4`](https://github.com/JSPrismarine/JSPrismarine/commit/204a9b4c142fe89d5d63e2f72ba3cb89f9b375e3)]:
    - @jsprismarine/prismarine@0.4.5
    - @jsprismarine/logger@0.4.5
    - @jsprismarine/raknet@0.4.5

## 0.4.4

### Patch Changes

- Updated dependencies [[`adffd12`](https://github.com/JSPrismarine/JSPrismarine/commit/adffd12b09d07dc878a2e01cd795c3056317946a), [`2b5bc2f`](https://github.com/JSPrismarine/JSPrismarine/commit/2b5bc2fbffe777c329fd5684e342050cd2e13c43), [`07bc6d0`](https://github.com/JSPrismarine/JSPrismarine/commit/07bc6d0920e48b2fa593b346ac73949517c0fb7a), [`4f8bf3f`](https://github.com/JSPrismarine/JSPrismarine/commit/4f8bf3f367d42dbd710cf353c075e25bcb5370f7), [`07bc6d0`](https://github.com/JSPrismarine/JSPrismarine/commit/07bc6d0920e48b2fa593b346ac73949517c0fb7a)]:
    - @jsprismarine/prismarine@0.4.4
    - @jsprismarine/raknet@0.4.4
    - @jsprismarine/logger@0.4.4

## 0.4.3

### Patch Changes

- Updated dependencies [[`b0a232b`](https://github.com/JSPrismarine/JSPrismarine/commit/b0a232b9be5d6456c33d5300582a0c7e33d76a6e)]:
    - @jsprismarine/prismarine@0.4.3
    - @jsprismarine/logger@0.4.3
    - @jsprismarine/raknet@0.4.3

## 0.4.2

### Patch Changes

- [#1315](https://github.com/JSPrismarine/JSPrismarine/pull/1315) [`941fb74`](https://github.com/JSPrismarine/JSPrismarine/commit/941fb74a7818afd21e87804f62e004cf8465e0c4) Thanks [@filiphsps](https://github.com/filiphsps)! - Add `@jsprismarine/logger` package.

- Updated dependencies [[`384f571`](https://github.com/JSPrismarine/JSPrismarine/commit/384f5716d593f2f3bac4a9521578d32107e671a8), [`7d7283b`](https://github.com/JSPrismarine/JSPrismarine/commit/7d7283ba87e6fc030d25be8a2a542745a5c94745), [`a66c1b9`](https://github.com/JSPrismarine/JSPrismarine/commit/a66c1b981698fa26570bb0fd9ebf667240a172b7), [`b54350e`](https://github.com/JSPrismarine/JSPrismarine/commit/b54350eb6341fc487b05781b149c148bae3a5f55), [`941fb74`](https://github.com/JSPrismarine/JSPrismarine/commit/941fb74a7818afd21e87804f62e004cf8465e0c4)]:
    - @jsprismarine/prismarine@0.4.2
    - @jsprismarine/logger@0.4.2
    - @jsprismarine/raknet@0.4.2

## 0.4.1

### Patch Changes

- Updated dependencies [[`44c25e1`](https://github.com/JSPrismarine/JSPrismarine/commit/44c25e132b55174a1e57aee9152e6fbb73c90cf6), [`8bc4525`](https://github.com/JSPrismarine/JSPrismarine/commit/8bc452534b5048b71a08e509d2823203bf07a407), [`e1ba6e7`](https://github.com/JSPrismarine/JSPrismarine/commit/e1ba6e71a2757cd6bba00c95d15d0d672c8cf476), [`69dae84`](https://github.com/JSPrismarine/JSPrismarine/commit/69dae84d2fde2bb754442f58a85dc4a865e28966)]:
    - @jsprismarine/prismarine@0.4.1
    - @jsprismarine/raknet@0.4.1

## 0.4.0

### Patch Changes

- [#1279](https://github.com/JSPrismarine/JSPrismarine/pull/1279) [`4ca96b5`](https://github.com/JSPrismarine/JSPrismarine/commit/4ca96b59696dbe67e39b7f46d85fe421a74d23d5) Thanks [@filiphsps](https://github.com/filiphsps)! - Add Codecov bundler plugin to vite.

- Updated dependencies [[`4ca96b5`](https://github.com/JSPrismarine/JSPrismarine/commit/4ca96b59696dbe67e39b7f46d85fe421a74d23d5), [`fad26e2`](https://github.com/JSPrismarine/JSPrismarine/commit/fad26e2affc095a94cfaed417891bbc9605af589), [`91b556d`](https://github.com/JSPrismarine/JSPrismarine/commit/91b556de0064b8e670ea46b61f0c51817ea7b425), [`c7965d4`](https://github.com/JSPrismarine/JSPrismarine/commit/c7965d446ce591b29e71a75bfed0ae6ca5ef91cb)]:
    - @jsprismarine/prismarine@0.4.0
    - @jsprismarine/raknet@0.4.0

## 0.3.0

### Patch Changes

- Updated dependencies []:
    - @jsprismarine/prismarine@0.3.0
    - @jsprismarine/raknet@0.3.0

## 0.2.0

### Patch Changes

- [#1259](https://github.com/JSPrismarine/JSPrismarine/pull/1259) [`c9d207f`](https://github.com/JSPrismarine/JSPrismarine/commit/c9d207f03417a8961557d569ec60b1091e9114c1) Thanks [@renovate](https://github.com/apps/renovate)! - Deps: Update dependency @types/node to v20.12.3.

- Updated dependencies [[`f7e0fc4`](https://github.com/JSPrismarine/JSPrismarine/commit/f7e0fc414117553581aa246eedd3861b2122eadf), [`c9d207f`](https://github.com/JSPrismarine/JSPrismarine/commit/c9d207f03417a8961557d569ec60b1091e9114c1), [`6477e70`](https://github.com/JSPrismarine/JSPrismarine/commit/6477e7079ef9f8eca981f4ab539b7045ee514e2f), [`6001709`](https://github.com/JSPrismarine/JSPrismarine/commit/6001709dcfddb12e6ddf0c8fe919cabacb5d6122)]:
    - @jsprismarine/prismarine@0.2.0
    - @jsprismarine/raknet@0.2.0

## 0.1.1

### Patch Changes

- [`80e23e1`](https://github.com/JSPrismarine/JSPrismarine/commit/80e23e17c0111eac2df98f73cdeec5730bd9abf5) Thanks [@filiphsps](https://github.com/filiphsps)! - Include CHANGELOG.md with releases.

- Updated dependencies [[`323a666`](https://github.com/JSPrismarine/JSPrismarine/commit/323a666b2d4b82e399ff21711ff8cc7ca6f520dd), [`491b688`](https://github.com/JSPrismarine/JSPrismarine/commit/491b688adc0c38426b767646b6cc748b8e774e30), [`20a8ea4`](https://github.com/JSPrismarine/JSPrismarine/commit/20a8ea47c25eaf21548f1994bf915c4c22a0f395), [`7073f41`](https://github.com/JSPrismarine/JSPrismarine/commit/7073f414487b7403765686b05d04f99c6878d88a), [`cdecbaa`](https://github.com/JSPrismarine/JSPrismarine/commit/cdecbaaf823a6f2db15e1793b50da9925deb3716), [`80e23e1`](https://github.com/JSPrismarine/JSPrismarine/commit/80e23e17c0111eac2df98f73cdeec5730bd9abf5), [`c6a627d`](https://github.com/JSPrismarine/JSPrismarine/commit/c6a627da60bae29bd0e6dfead9d44dddbeb0dafd)]:
    - @jsprismarine/prismarine@0.1.1
    - @jsprismarine/raknet@0.1.1

## 0.1.0

### Patch Changes

- [#1226](https://github.com/JSPrismarine/JSPrismarine/pull/1226) [`20b3cb1`](https://github.com/JSPrismarine/JSPrismarine/commit/20b3cb1ee1e2a2c5c45275f9c2a23c9c2507dcf5) Thanks [@filiphsps](https://github.com/filiphsps)! - - Migrated to vite.
    - The build system has been refactored to support both esm and cjs.
    - Releases are now managed by changeset.
- Updated dependencies [[`20b3cb1`](https://github.com/JSPrismarine/JSPrismarine/commit/20b3cb1ee1e2a2c5c45275f9c2a23c9c2507dcf5)]:
    - @jsprismarine/prismarine@0.1.0
    - @jsprismarine/raknet@0.1.0
