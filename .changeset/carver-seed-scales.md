---
'@jsprismarine/worldgen': patch
---

`carveChunk` and `createCarverStarts` draw the two numbers that scale a carver's seed once for each carver of a world, where they drew them again for every source chunk. Every carver starts where it did.
