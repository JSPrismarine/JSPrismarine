---
'@jsprismarine/bedrock-data': patch
---

The default capture is now BDS 1.26.70.3, protocol 2259. The unversioned exports, the `jsp/block_definitions` and `jsp/required_item_list` re-exports and the Script API tables in `scriptCatalog` carry 2259's data, and `bedrock-samples` moves to the v1.26.70.3 release tag. `v2193` and `v2225` keep publishing those protocols' own tables for older clients, and Java 26.4 now pairs with the default protocol, so its entry in `sources.json` no longer names one. `@jsprismarine/bedrock-data/sources` exports `defaultMinecraftVersion`, the game version of the default protocol's server, such as `1.26.70`.
