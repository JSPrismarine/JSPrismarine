---
'@jsprismarine/lighting': patch
'@jsprismarine/prismarine': patch
---

Sending a chunk to a Java player costs far less light work. The server read each chunk's light one block at a time, and every read settled the chunk and its eight neighbors, so one chunk paid that bookkeeping hundreds of thousands of times. `LightEngine.getSectionLight` reads a whole section's levels in one call, and the server settles the chunk once for each section it sends.
