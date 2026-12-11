# Protocol 2225 to 2259 delta

Research note, 2026-11-15. Question: what changed on the wire between protocol 2225 (Minecraft 1.26.60 to 1.26.62, the newest release) and protocol 2259 (Minecraft Preview 1.26.70.24), and which of those changes the server's preview codec has to carry.

2259 is a preview protocol. The server negotiates it with a client that announces it and advertises 2225. The next preview or the 1.26.70 release replaces it. A gate is a lower bound, so every `SINCE_2259` layout carries over to that release unless the release moves the field again.

## How the delta was derived

Two primary sources, which agree everywhere they overlap:

1. **The schemas.** The v1.26.60 `metadata.zip` (sha256 `a030a45d…`) against the v1.26.70-preview.24 `metadata.zip` (sha256 `25894ed1d026410cf504b9cae9703068368424ca819c9af73d72c6fd9229ccc4`), compared field by field through `x-ordinal-index`. Every schema in the second declares `x-protocol-version` 2259.
2. **Mojang's [changelog](https://mojang.github.io/bedrock-protocol-docs/changelog/).** 1.26.61 and 1.26.62 list no packet changes. The preview chain runs 2225 → 2235 (preview.20) → 2238 (.21) → 2239 (.22) → 2250 (.23) → 2259 (.24), and summing its sections gives the delta below.

gophertunnel has no preview release to cross-check against.

The changelog adds two facts the schemas do not show. `Editor Pack Types` is a set of bit flags (0x1 core, 0x2 annotation), not a plain enum. Removing `IceBallBreak` from `LevelSoundEvent` moved the ids after it down by one.

## Packets

Removed: `AddVolumeEntityPacket` (0xa6), `RemoveVolumeEntityPacket` (0xa7). No id was renumbered.

Added, each with a packet class and a declarative layout in `wire/definitions/added2259.ts`:

| Id    | Packet                                      | Added in   |
| ----- | ------------------------------------------- | ---------- |
| 0x169 | ChatPacket                                  | preview.20 |
| 0x16a | ServerboundRequestOnlineMusicPlaybackPacket | preview.21 |
| 0x16b | ClientboundOnlineMusicPlaybackResponsePacket | preview.21 |
| 0x16c | PlayerToggleArmorVisibilityRequestPacket    | preview.23 |
| 0x16d | ClientboundMusicPlaybackFailurePacket       | preview.23 |
| 0x16e | VirtualContainerOpenPacket                  | preview.24 |
| 0x16f | VirtualContainerClosePacket                 | preview.24 |

## Layout changes the codec carries

| Packet or structure | Change | Join path |
| --- | --- | --- |
| NetworkSettings | `SCTP Recovery Profile` uint8 appended (Default 0, Fast 1, Balanced 2). A client rejects the packet without it. | yes |
| ResourcePackStack | `Include Editor Packs` bool replaced by `Editor Pack Types` uint8 flags, same position | yes |
| StartGame `server_config` | optional `managedChat` appended, one plain `Enabled` bool | yes |
| Text `MessageAndParams` | plain `Queue?` bool appended to the translate, popup and jukebox-popup variants | no |
| PlaySound (and the payload `ClientboundPlayAudioContent` embeds) | optional `Start Delay Seconds` float, then optional `Attach Options` (actor runtime id) | no |
| CommandOutput `CommandOutputMessage` | optional `Raw Message` string appended | no |
| CommandBlockUpdate | `Last Output Is Raw Message` bool appended | no |
| StructureBlockUpdate | `KeepStructureVoid` bool appended | no |
| Transfer | optional `Server Transfer Settings` appended, seven optional members | no |
| `PassengerOfBlockArguments` (AddActor, AddPlayer, SetPassengerOfBlock) | `BlockType` little-endian uint64 and `PackUUID` appended | no |

The changelog's preview.24 developer notes say `Attach Options` "replaced the `Entity To Attach To` field". No such field exists at 2225 or at 2259, so it was added and replaced within the preview chain. The 2259 schema is the source here.

## Reshaped structures

- `ClientboundDataStorePacket` and `ServerboundDataStorePacket`. The records were flattened to variable names (preview.23): `Variable Name` replaces the store name, property and path, and a change's value became the same three-way `Data` an update carries. The entries travel under `variableUpdates` and `variableUpdate` from 2259, beside the earlier keys, as the attribute-layer sync's two layouts do.
- `StringAttributeData`, a fourth alternative of the attribute oneOfs in `ClientboundAttributeLayerSyncPacket`. `ClientboundAttributeLayerSyncPacket` refuses to write one to a session before 2259.

## Verified but not implemented

- Enum renames with unchanged values, which need no code: `CraftReservedAction` → `CraftDiscPress` (18, payload unchanged), `InternalUpdate` → `SwapOffhand` (38 and 65), the reserved container names → `DiscPress*`. New members: `DisconnectFailReason` 151–159, `InputMode.GamePadAndMouse`, `ContainerEnumName.VirtualContainer` 71, `AudioContentPlaybackType.ConcurrentMusic`.
- `maxItems` limits added to `PlayerFog`, `EmoteList`, `ContainerRegistryCleanup` and `ServerboundDiagnostics`, which constrain values and leave the wire layout unchanged.

## Transport

BDS 1.26.70.24 drops the `transport` and `server-portv6` settings and speaks only NetherNet. The capture and bring-up stage a server without the setting over NetherNet, advertising 127.0.0.1 and publishing TCP 19132 for signaling. `pnpm run bringup --protocol 2259` reaches spawn over that path.

## The 1.26.70 release against preview.24

Added 2026-12-09. Minecraft 1.26.70 shipped on 2026-12-08 on protocol 2259, the protocol preview.24 announced, so the codec stays 2259 and the preview pins move to the release builds.

The v1.26.70 `metadata.zip` (sha256 `ac0d80c26a5f610381503c50de500deb66ff00b8135b1c4ddf006d58883a6321`) holds the same 1036 schema files as the v1.26.70-preview.24 one, and every one declares `x-protocol-version` 2259. With the `x-minecraft-version` line removed, every file is byte-identical to its preview.24 counterpart. That line reads `1.26.70-beta.0` in the release, against `1.26.70-beta.24` in the preview. The two releases' `developer_notes.zip` archives unpack to identical files.

Mojang's changelog has a 1.26.70 section for protocol 2259 that sums the preview chain from 2225: the same seven added and two removed packets as the table above, and 26 changed packets, each of which this note already lists or records as a rename with unchanged values. gophertunnel's 1.26.70 commit (`50defa730e`, "Support for 1.26.70") reads 2259 with the same layout changes. It also notes two actor flags added in 1.26.70 that the schemas do not name; `ClientMovementPredictionSyncPacket` reads the flag bit set seven flags to a byte up to 19 bytes, which holds 133 flags, so they need no layout change.

No layout moved between preview.24 and the release, so the codec carries no change for it.


### The release server against the preview server

BDS 1.26.70.3 (sha256 `495b0440c31fe2eb721fe9a3c57144456dda202e70c464fac96dc501670560fb`, sha1 `ef67b36f5a8f19abbada97819e55cef71ebbfa3f`, matching Bedrock-OSS/BDS-Versions) replaces the 1.26.70.24 preview pin. `pnpm run bringup --protocol 2259` reaches spawn against it over NetherNet with the codec unchanged.

Two runs of the `packets` pass against it reproduced byte for byte. Against the preview capture:

- The item list, the biome definitions, the actor list and every wire payload the preview capture kept are unchanged. The actor list already names `minecraft:frostbite`, and the biome definitions already carry `ice_caves`.
- The block definitions differ in four blocks: `minecraft:calcite_pillar`, `minecraft:calcite_wall`, `minecraft:polished_calcite_wall` and `minecraft:polished_calcite_brick_wall` lose `requires_correct_tool_for_drops`.
- The jigsaw rules reproduced across the two runs and are committed, so a 2259 session is sent 2259's own rules.

The block palette, recaptured with the `palette` pass, matches the preview's block for block. The `dump` and `commands` passes, which the preview capture lacked, ran twice and reproduced; the `dump` pass needed its pack to ask for `@minecraft/server` `beta` rather than `2.12.0-beta`, since 1.26.70.3 ships 2.13.0-beta and refuses any other beta number.

The `exchanges` pass recaptured all 48 scenarios, and a second capture of each reproduced. Against the preview, two rows move `metadata.58` between the first `SetActorDataPacket`s of `chest-llama` and `ride-horse`, and `respawn` gains a second `RespawnPacket` with state 0 before state 1. The replay passes every row at every protocol but `v2259:respawn`, recorded as a defect against [#4249](https://github.com/JSPrismarine/JSPrismarine/issues/4249) until a native x86-64 capture shows whether the second packet is the release's or the emulated server's. One run cannot capture every scenario: the first chested-mount scenario after `dash-camel` never sees its mount take the chest ([#4250](https://github.com/JSPrismarine/JSPrismarine/issues/4250)), so the captures come from two runs split before `chest-donkey`.

On 2026-12-10, three native captures of `respawn` on a Linux x86-64 host, at load averages 1.5, 0.8 and 0.4, each sent one `RespawnPacket` with state 0 before state 1, as protocol 2225's pinned server does. The second packet came from the emulated server, and `respawn` was recaptured natively ([#4249](https://github.com/JSPrismarine/JSPrismarine/issues/4249)).

Later on 2026-12-10 that conclusion turned out wrong: a full native run in scenario order sent the second packet again. It came from the scenarios before `respawn`: the player slept in a bed in `sleep-through-night`, that bed was taken away, and `bed-by-day` clicked another in its place, which records where the player stands beside it, at (0, -59, 3). That bed was gone too when the player died, and every pinned server, 2193, 2225 and 2259 alike, then sent state 0 at that spot and again at the world spawn. Without the sleep, without the click, or with the click on the bed the player slept in, no spot was recorded and one packet was sent. The beds stood a block above the ground, since the capture client never falls; a bed on the ground gave one packet for the same steps ([#4328](https://github.com/JSPrismarine/JSPrismarine/issues/4328)). The bed scenarios now clear the spawn point, each scenario that needs it starts from a player that joined again, and `respawn-at-lost-bed` captures the two-packet case on purpose ([#4249](https://github.com/JSPrismarine/JSPrismarine/issues/4249)).
