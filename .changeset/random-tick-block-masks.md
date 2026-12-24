---
'@jsprismarine/prismarine': patch
---

A random tick draw that ticks nothing, which is most of them, reads no block. Each chunk section that takes random ticks keeps a mask of the blocks that do, one bit a block, and every block write updates it, so such a draw tests one bit where it decoded a palette slot and looked its block up. The chunks and sections to draw from are kept from tick to tick, and listed again only when a chunk or its light comes or goes, or a section gets its first block that takes random ticks. The draws, their order and what they tick are unchanged.
