---
'@jsprismarine/prismarine': patch
---

The world generator remembers which stored chunks are old generation in tiles of a byte per chunk rather than in a map keyed by strings. Generating a chunk asks about some 875 positions around it to find old terrain to blend with, and each question built a string key and looked it up; it now reads a byte, and a 19 by 19 scan looks up at most four tiles.
