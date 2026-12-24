---
'@jsprismarine/prismarine': patch
---

A chunk whose biomes are all too warm for ice no longer has the ground of a column looked up each time its precipitation comes up under a clear sky, when all the weather could do there is freeze water. The server works that out as a chunk starts to take random ticks, and again once its biomes are written. `ReadonlyChunkBiomes` gains `distinctIds()`, the biomes a chunk holds.
