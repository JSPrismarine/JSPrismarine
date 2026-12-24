---
'@jsprismarine/prismarine': patch
---

A chunk read from disk keeps the biomes of a mixed sub chunk packed as they were saved. Sending and saving the chunk again write those same words, where each used to pack the 4,096 biomes anew.
