---
'@jsprismarine/protocol': patch
'@jsprismarine/bedrock-data': patch
'@jsprismarine/client': patch
'@jsprismarine/minecraft': patch
'@jsprismarine/prismarine': patch
---

Protocol 2259 is Minecraft 1.26.70, a release rather than a preview. Its pin moves to Bedrock Dedicated Server 1.26.70.3, `ProtocolVersions.v2259` drops `preview`, and `wire/versions/v2259` no longer exports `preview`. `newestRelease` is now 2259, so the server advertises 1.26.70 and accepts it alone under the default `protocol-window` of 1, and `@jsprismarine/client` announces 2259 unless told otherwise. The world's tables still come from the default capture, 2225: `@jsprismarine/bedrock-data/sources` exports `defaultProtocolVersion`, and the server's canonical item table follows it rather than the newest release. A 1.26.70 session is sent its own block states: `@jsprismarine/minecraft` exports the 2259 block catalog at `generated/v2259/block-schemas`, and a state 1.26.70 added, such as a repeater's `locked` or the scaffolding's `bottom`, takes its default. A `Bot` takes a `protocolVersion` to speak. A Java preview now pairs with the newest pinned Bedrock protocol, so the 26.4 preview keeps its 2259 pair.
