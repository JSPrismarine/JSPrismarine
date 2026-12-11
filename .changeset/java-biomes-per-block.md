---
'@jsprismarine/protocol': patch
'@jsprismarine/prismarine': patch
---

A Java 26.4 client is sent a biome for every block of a chunk section, as 26.4 keeps them, rather than 26.3's 4 by 4 by 4 grid, which a 26.4 client misread in any section that held more than one biome. `biomesKind` takes the release's protocol number, and `JavaChunkTranslator` and `javaSectionKindsOf` take the release instead of its tables.
