---
'@jsprismarine/lighting': patch
'@jsprismarine/prismarine': minor
---

Sending a chunk to a Java player costs far less light work. The server read each chunk's light one block at a time, and every read settled the chunk and its eight neighbors, so one chunk paid that bookkeeping hundreds of thousands of times. `LightEngine.getSectionLight` reads a whole section's levels in one call, and the server settles the chunk once for each section it sends.

`JavaChunkLight`, from `@jsprismarine/prismarine/editions/java/javaChunk`, now reads a section at a time: `sky` and `block` take a chunk x, a section y and a chunk z, and return the section's 4096 levels, or `undefined` for a dark section. A caller that passed per-block functions to `JavaChunkTranslator.columnOf` returns a section's levels instead.
