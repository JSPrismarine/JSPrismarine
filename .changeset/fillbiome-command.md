---
'@jsprismarine/protocol': patch
'@jsprismarine/commands': patch
'@jsprismarine/prismarine': patch
---

`/fillbiome <from> <to> <biome> [replace <filter>]` runs in Java's command tree. It sets the biome of every block of the region, up to the 32768 blocks `/fill` may change, refuses a corner not loaded or outside the world, a biome or tag the server does not have and a fill that changes nothing with Java's messages, and reports how many blocks changed. A Java client that holds a changed chunk is sent its biomes as `Chunk Biomes`, which `@jsprismarine/protocol` now defines with `encodeSectionBiomes` and `decodeSectionBiomes`, and a Bedrock client is sent the chunk again. `WorldCommandHost` has a `fillBiome` verb, and `SessionPresenter` a `showBiomes` call.
