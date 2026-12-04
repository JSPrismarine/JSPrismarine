---
'@jsprismarine/prismarine': patch
---

`/fill` and `/clone` over a region bigger than the block-modification limit now refuse in Java's words, `Too many blocks in the specified area (maximum 32768, specified 1030301)`, instead of a garbled "This server has no a region bigger than 32768 blocks, which this yet" sentence.
