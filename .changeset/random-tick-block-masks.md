---
'@jsprismarine/prismarine': patch
---

A random tick draw that ticks nothing, which is most of them, reads no block. Each chunk section that takes random ticks keeps a mask of the blocks that do, one bit a block, and every block write updates it, so such a draw tests a bit or two where it decoded a palette slot and looked its block up. The chunks and sections to draw from stand side by side in one list that is kept from tick to tick. A chunk goes into it or out of it where it stands when the chunk or its light comes or goes, and a chunk is asked for its sections again only then, or when a section gets its first block that takes random ticks. The list has the storage of each section too, so a draw that does land on such a block reads it without looking up its chunk. The draws, their order and what they tick are unchanged.

`World.randomTickChunks` returns that list, a `RandomTickChunks`, where it returned an array of chunks, and `Chunk.getRandomTickSections` returns a `RandomTickSections`, where it returned section numbers. `sectionTakesRandomTicks` and the types `RandomTickChunk` and `RandomTickSectionOrigin` are gone.
